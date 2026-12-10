import type {
  BinReport,
  BinStatus,
  Centre,
  DataImportLog,
  DwccCentre,
  EwasteBin,
  LocationSource,
  PickupBooking,
  PickupStatus,
  ProposedCollectionPoint,
  RecyclerRecord,
  Ward,
} from "@/lib/data";
import { matchPointToGbaWard, runFacilityIngestion } from "@/lib/gisIngestion";
import {
  extractUserProfileFields,
  mapAuthError,
  type AppRole,
} from "@/lib/authRules";
import {
  getSupabaseClient,
  isSupabaseConfigured,
  purgeLegacyLocalAuthStorage,
} from "@/lib/supabase";

const API_BASE =
  (import.meta.env.VITE_API_URL as string | undefined)?.trim().replace(/\/$/, "") || "";
const isBackendConfigured = Boolean(API_BASE);

const WARDS_CUSTOM_KEY = "ecoward_wards_custom_v3";
const BINS_STORAGE_KEY = "ecoward_bins_v2";
const CENTRES_STORAGE_KEY = "ecoward_centres_v3";
const RECYCLERS_STORAGE_KEY = "ecoward_recyclers_v3";
const IMPORT_LOGS_STORAGE_KEY = "ecoward_import_logs_v3";
const REPORTS_STORAGE_KEY = "ecoward_reports_v2";
const PICKUPS_STORAGE_KEY = "ecoward_pickups_v2";

export const AUTH_CHANGE_EVENT = "ecoward-auth-change";
export const DATA_CHANGE_EVENT = "ecoward-data-change";

export type UserRole = AppRole;

export type Stats = {
  wards: number;
  bins: number;
  centres: number;
  recyclers: number;
  completedPickups: number;
};

export type LeaderboardEntry = {
  resident: string;
  ward: string;
  points: number;
};

export type RewardTransaction = {
  id: string;
  points: number;
  reason: string;
  verified: boolean;
  createdAt: string;
};

export type AuthUser = {
  id: string | number;
  fullName: string;
  email: string;
  avatarUrl?: string | null;
  phoneNumber?: string;
  wardName?: string;
  wardNumber?: number | null;
  corporation?: string | null;
  points: number;
  role: UserRole;
  emailVerified?: boolean;
  provider?: string;
  createdAt?: string;
  updatedAt?: string;
  reportsCount?: number;
  pickupsCount?: number;
};

export type AuthResponse = {
  token: string;
  user: AuthUser;
  requiresEmailVerification?: boolean;
};

// In-memory cache for large GeoJSON GBA ward dataset (avoids overflowing 5MB localStorage quota)
let gbaWardsCache: Ward[] | null = null;
let cpcbRecyclersCache: RecyclerRecord[] | null = null;
let kspcbCentresCache: Centre[] | null = null;
let realBinsCache: EwasteBin[] | null = null;
let auditLogsCache: DataImportLog[] | null = null;

// In-memory authenticated user snapshot (never stored in localStorage)
let memoryAuthUser: AuthUser | null = null;
let memoryAccessToken: string | null = null;

// Clean any legacy plaintext auth keys on module load
purgeLegacyLocalAuthStorage();

export function isLiveBackendEnabled(): boolean {
  return isBackendConfigured || isSupabaseConfigured();
}

export function getToken(): string | null {
  return memoryAccessToken;
}

export function getStoredUser(): AuthUser | null {
  return memoryAuthUser;
}

export function setMemoryAuthState(user: AuthUser | null, token: string | null = null): void {
  memoryAuthUser = user;
  memoryAccessToken = token;
  purgeLegacyLocalAuthStorage();
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
  }
}

export async function clearSession(): Promise<void> {
  memoryAuthUser = null;
  memoryAccessToken = null;
  purgeLegacyLocalAuthStorage();
  const sb = getSupabaseClient();
  if (sb) {
    try {
      await sb.auth.signOut({ scope: "local" });
    } catch {
      // continue cleanup
    }
  }
  try {
    await fetch("/api/auth/logout", { method: "POST" });
  } catch {
    // non-fatal if static preview
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
  }
}

function loadLocalList<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as T[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalList<T>(key: string, items: T[]): void {
  localStorage.setItem(key, JSON.stringify(items));
  window.dispatchEvent(new Event(DATA_CHANGE_EVENT));
}

async function fetchJsonAsset<T>(assetPath: string, fallback: T): Promise<T> {
  try {
    const res = await fetch(assetPath);
    if (!res.ok) return fallback;
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getToken();
  const headers = new Headers(init?.headers);
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  });
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const data = (await response.json()) as { message?: string; error?: string };
      message = data.message || data.error || message;
    } catch {
      // keep status message
    }
    throw new Error(message);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

// ---------- OFFICIAL BENGALURU DATA LOADERS (GBA 2025 + CPCB + KSPCB) ----------

async function loadBaseGbaWards(): Promise<Ward[]> {
  if (gbaWardsCache) return gbaWardsCache;

  const sb = getSupabaseClient();
  if (sb) {
    const { data, error } = await sb
      .from("wards")
      .select("*")
      .order("ward_number", { ascending: true });
    if (!error && data && data.length > 0) {
      gbaWardsCache = data.map((row: Record<string, unknown>) => ({
        id: Number(row.id),
        wardNumber: Number(row.ward_number),
        name: String(row.ward_name),
        corporation: String(row.corporation),
        zone: row.zone ? String(row.zone) : undefined,
        division: row.division ? String(row.division) : undefined,
        subdivision: row.subdivision ? String(row.subdivision) : undefined,
        assemblyConstituency: row.assembly_constituency
          ? String(row.assembly_constituency)
          : undefined,
        population: row.population != null ? Number(row.population) : null,
        area: [row.zone, row.division, row.subdivision].filter(Boolean).join(" · "),
        centroidLat: Number(row.centroid_latitude),
        centroidLng: Number(row.centroid_longitude),
        boundaryGeojson: (row.boundary_geojson as Ward["boundaryGeojson"]) ?? null,
        source: String(row.source || "GBA 2025"),
        sourceUrl: row.source_url ? String(row.source_url) : undefined,
        lastUpdated: row.last_updated ? String(row.last_updated) : undefined,
        bins: 0,
        fill: 0,
        centres: 0,
        recyclersCount: 0,
      }));
      return gbaWardsCache;
    }
  }

  const staticWards = await fetchJsonAsset<Ward[]>("/data/gba-wards-2025.json", []);
  gbaWardsCache = staticWards;
  return staticWards;
}

async function loadBaseRecyclers(): Promise<RecyclerRecord[]> {
  if (cpcbRecyclersCache) return cpcbRecyclersCache;

  const sb = getSupabaseClient();
  if (sb) {
    const { data, error } = await sb.from("recyclers").select("*").order("recycler_name");
    if (!error && data && data.length > 0) {
      cpcbRecyclersCache = data.map((r: Record<string, unknown>) => ({
        id: String(r.id),
        recyclerName: String(r.recycler_name),
        registeredAddress: String(r.registered_address),
        district: r.district ? String(r.district) : null,
        state: String(r.state || "KARNATAKA"),
        latitude: r.latitude != null ? Number(r.latitude) : null,
        longitude: r.longitude != null ? Number(r.longitude) : null,
        wardId: r.ward_id != null ? Number(r.ward_id) : null,
        authorizationNumber: r.authorization_number ? String(r.authorization_number) : null,
        installedCapacityMta:
          r.installed_capacity_mta != null ? Number(r.installed_capacity_mta) : null,
        contactNumber: r.contact_number ? String(r.contact_number) : null,
        email: r.email ? String(r.email) : null,
        registrationStatus: String(r.registration_status || "Approved by CPCB Authority"),
        authorizationSource: String(r.authorization_source || "CPCB EPR E-Waste Portal"),
        coordinateSource: String(r.coordinate_source || "unverified_no_coordinates"),
        sourceUrl: String(r.source_url || "https://www.eprewaste.cpcb.gov.in/"),
        lastVerified: r.last_verified ? String(r.last_verified) : null,
        dedupHash: String(r.dedup_hash || ""),
      }));
      return cpcbRecyclersCache;
    }
  }

  const staticRecyclers = await fetchJsonAsset<RecyclerRecord[]>(
    "/data/cpcb-recyclers-ka.json",
    []
  );
  cpcbRecyclersCache = staticRecyclers;
  return staticRecyclers;
}

async function loadBaseCentres(): Promise<Centre[]> {
  if (kspcbCentresCache) return kspcbCentresCache;

  const sb = getSupabaseClient();
  if (sb) {
    const { data, error } = await sb.from("collection_centres").select("*").order("centre_name");
    if (!error && data && data.length > 0) {
      kspcbCentresCache = data.map((c: Record<string, unknown>) => ({
        id: String(c.id),
        name: String(c.centre_name),
        address: String(c.address),
        lat: c.latitude != null ? Number(c.latitude) : null,
        lng: c.longitude != null ? Number(c.longitude) : null,
        district: c.district ? String(c.district) : null,
        corporation: c.corporation ? String(c.corporation) : null,
        wardId: c.ward_id != null ? Number(c.ward_id) : null,
        contactNumber: c.contact_number ? String(c.contact_number) : null,
        type: String(c.centre_type || "E-Waste Collection Centre"),
        verified:
          c.verification_status === "verified_government" ||
          c.verification_status === "verified_cpcb",
        verificationStatus:
          (c.verification_status as Centre["verificationStatus"]) || "pending_verification",
        facilityRole:
          c.verification_status === "unverified_listing"
            ? "unverified_business"
            : "collection_centre",
        coordinateSource: c.coordinate_source ? String(c.coordinate_source) : undefined,
        source: c.source ? String(c.source) : undefined,
        sourceUrl: c.source_url ? String(c.source_url) : undefined,
        lastVerified: c.last_verified ? String(c.last_verified) : null,
        dedupHash: c.dedup_hash ? String(c.dedup_hash) : undefined,
      }));
      return kspcbCentresCache;
    }
  }

  const staticCentres = await fetchJsonAsset<Centre[]>("/data/kspcb-collection-centres.json", []);
  kspcbCentresCache = staticCentres;
  return staticCentres;
}

// ---------- WARDS ----------

export async function fetchWards(): Promise<Ward[]> {
  if (isBackendConfigured) {
    return apiFetch<Ward[]>("/wards");
  }

  const [baseWards, currentBins, currentCentres, currentRecyclers] = await Promise.all([
    loadBaseGbaWards(),
    fetchBins(),
    fetchCentres(),
    fetchRecyclers(),
  ]);

  const customWards = loadLocalList<Ward>(WARDS_CUSTOM_KEY);
  const allWards = [...baseWards, ...customWards];

  return allWards.map((w) => {
    const wardBins = currentBins.filter(
      (b) => b.wardName.trim().toLowerCase() === w.name.trim().toLowerCase()
    );
    const wardCentres = currentCentres.filter(
      (c) =>
        (c.wardId != null && c.wardId === w.id) ||
        (c.wardName && c.wardName.trim().toLowerCase() === w.name.trim().toLowerCase()) ||
        c.address.toLowerCase().includes(w.name.trim().toLowerCase())
    );
    const wardRecyclers = currentRecyclers.filter(
      (r) =>
        (r.wardId != null && r.wardId === w.id) ||
        (r.wardName && r.wardName.trim().toLowerCase() === w.name.trim().toLowerCase())
    );
    const measuredBins = wardBins.filter((b) => b.fill != null && Number.isFinite(b.fill));
    const avgFill =
      measuredBins.length > 0
        ? Math.round(
            measuredBins.reduce((acc, b) => acc + (b.fill ?? 0), 0) / measuredBins.length
          )
        : null;
    return {
      ...w,
      bins: wardBins.length,
      centres: wardCentres.length,
      recyclersCount: wardRecyclers.length,
      fill: avgFill,
    };
  });
}

export async function createWard(input: {
  name: string;
  corporation: string;
  area: string;
  wardNumber?: number;
}): Promise<Ward[]> {
  if (!isBackendConfigured) {
    const existing = loadLocalList<Ward>(WARDS_CUSTOM_KEY);
    const created: Ward = {
      id: Date.now(),
      wardNumber: input.wardNumber,
      name: input.name.trim(),
      corporation: input.corporation.trim(),
      area: input.area.trim(),
      source: "Administrator Manual Entry",
      lastUpdated: new Date().toISOString(),
      bins: 0,
      fill: 0,
      centres: 0,
      recyclersCount: 0,
    };
    saveLocalList(WARDS_CUSTOM_KEY, [...existing, created]);
    return fetchWards();
  }
  await apiFetch<Ward>("/admin/wards", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return fetchWards();
}

export async function deleteWard(id: number): Promise<Ward[]> {
  if (!isBackendConfigured) {
    const next = loadLocalList<Ward>(WARDS_CUSTOM_KEY).filter((w) => w.id !== id);
    saveLocalList(WARDS_CUSTOM_KEY, next);
    return fetchWards();
  }
  await apiFetch<void>(`/admin/wards/${id}`, { method: "DELETE" });
  return fetchWards();
}

// ---------- COLLECTION CENTRES & RECYCLERS ----------

export async function fetchCentres(): Promise<Centre[]> {
  if (isBackendConfigured) return apiFetch<Centre[]>("/centres");

  const [baseCentres, localCentres] = await Promise.all([
    loadBaseCentres(),
    Promise.resolve(loadLocalList<Centre>(CENTRES_STORAGE_KEY)),
  ]);

  const map = new Map<string, Centre>();
  for (const c of baseCentres) {
    map.set(c.dedupHash || String(c.id), c);
  }
  for (const c of localCentres) {
    map.set(c.dedupHash || String(c.id), c);
  }
  return Array.from(map.values());
}

export async function fetchRecyclers(): Promise<RecyclerRecord[]> {
  if (isBackendConfigured) {
    try {
      return await apiFetch<RecyclerRecord[]>("/recyclers");
    } catch {
      return loadBaseRecyclers();
    }
  }
  const [baseRecyclers, localRecyclers] = await Promise.all([
    loadBaseRecyclers(),
    Promise.resolve(loadLocalList<RecyclerRecord>(RECYCLERS_STORAGE_KEY)),
  ]);
  const map = new Map<string, RecyclerRecord>();
  for (const r of baseRecyclers) {
    map.set(r.dedupHash || String(r.id), r);
  }
  for (const r of localRecyclers) {
    map.set(r.dedupHash || String(r.id), r);
  }
  return Array.from(map.values());
}

export async function fetchDwccs(): Promise<DwccCentre[]> {
  const sb = getSupabaseClient();
  if (sb) {
    const { data, error } = await sb.from("dwcc_centres").select("*").order("name");
    if (!error && data && data.length > 0) {
      return data.map((d: Record<string, unknown>) => ({
        id: String(d.id),
        dwccCode: String(d.dwcc_code || d.id),
        name: String(d.name),
        address: String(d.address || ""),
        locality: d.locality ? String(d.locality) : null,
        pincode: d.pincode ? String(d.pincode) : null,
        lat: d.latitude != null ? Number(d.latitude) : null,
        lng: d.longitude != null ? Number(d.longitude) : null,
        wardId: d.ward_id != null ? Number(d.ward_id) : null,
        wardNumber: d.ward_number != null ? Number(d.ward_number) : null,
        wardName: d.ward_name ? String(d.ward_name) : null,
        corporation: d.corporation ? String(d.corporation) : null,
        constituency: d.constituency ? String(d.constituency) : null,
        acceptsEwaste: Boolean(d.accepts_ewaste),
        ewasteRoutingNote: d.ewaste_routing_note ? String(d.ewaste_routing_note) : null,
        operationalStatus: (d.operational_status as DwccCentre["operationalStatus"]) || "operational",
        verificationStatus: (d.verification_status as DwccCentre["verificationStatus"]) || "VERIFIED",
        operatorName: d.operator_name ? String(d.operator_name) : null,
        contactNumber: d.contact_number ? String(d.contact_number) : null,
        dataSource: String(d.data_source || "BBMP DWCC Directory"),
        sourceUrl: d.source_url ? String(d.source_url) : null,
        lastVerified: d.last_verified ? String(d.last_verified) : null,
        confidence: (d.confidence as DwccCentre["confidence"]) || "high",
        notes: d.notes ? String(d.notes) : null,
        dedupHash: String(d.dedup_hash || d.id),
      }));
    }
  }
  return fetchJsonAsset<DwccCentre[]>("/data/dwcc-centres.json", []);
}

export async function fetchLocationSources(): Promise<LocationSource[]> {
  const sb = getSupabaseClient();
  if (sb) {
    const { data, error } = await sb.from("location_sources").select("*").order("source_name");
    if (!error && data && data.length > 0) {
      return data.map((s: Record<string, unknown>) => ({
        id: String(s.id),
        sourceKey: String(s.source_key),
        sourceName: String(s.source_name),
        publisher: String(s.publisher),
        sourceType: String(s.source_type),
        sourceUrl: String(s.source_url),
        accessStatus: s.access_status as LocationSource["accessStatus"],
        recordsCount: Number(s.records_count || 0),
        verificationNotes: String(s.verification_notes || ""),
        lastCheckedAt: String(s.last_checked_at || new Date().toISOString()),
      }));
    }
  }
  return fetchJsonAsset<LocationSource[]>("/data/location-sources.json", []);
}

export async function fetchProposedPoints(): Promise<ProposedCollectionPoint[]> {
  const sb = getSupabaseClient();
  if (sb) {
    const { data, error } = await sb.from("proposed_collection_points").select("*").order("created_at", { ascending: false });
    if (!error && data && data.length > 0) {
      return data.map((p: Record<string, unknown>) => ({
        id: String(p.id),
        proposalCode: String(p.proposal_code),
        pointName: String(p.point_name),
        proposedAddress: String(p.proposed_address),
        locality: p.locality ? String(p.locality) : null,
        pincode: p.pincode ? String(p.pincode) : null,
        lat: p.latitude != null ? Number(p.latitude) : null,
        lng: p.longitude != null ? Number(p.longitude) : null,
        wardId: p.ward_id != null ? Number(p.ward_id) : null,
        wardNumber: p.ward_number != null ? Number(p.ward_number) : null,
        wardName: p.ward_name ? String(p.ward_name) : null,
        corporation: p.corporation ? String(p.corporation) : null,
        category: String(p.category || "Transit Hub"),
        rationale: String(p.rationale || ""),
        status: p.status as ProposedCollectionPoint["status"],
        dataSource: String(p.data_source || "Civic GIS Proposal"),
        sourceUrl: p.source_url ? String(p.source_url) : null,
        proposedBy: p.proposed_by ? String(p.proposed_by) : null,
        createdAt: String(p.created_at || new Date().toISOString()),
      }));
    }
  }
  return fetchJsonAsset<ProposedCollectionPoint[]>("/data/proposed-collection-points.json", []);
}

export async function fetchImportLogs(): Promise<DataImportLog[]> {
  if (!auditLogsCache) {
    const sb = getSupabaseClient();
    if (sb) {
      const { data } = await sb
        .from("data_import_logs")
        .select("*")
        .order("import_date", { ascending: false });
      if (data && data.length > 0) {
        auditLogsCache = data.map((d: Record<string, unknown>) => ({
          id: String(d.id),
          datasetName: String(d.dataset_name),
          sourceUrl: String(d.source_url || ""),
          importDate: String(d.import_date),
          recordsImported: Number(d.records_imported || 0),
          recordsUpdated: Number(d.records_updated || 0),
          recordsRejected: Number(d.records_rejected || 0),
          recordsDuplicate: Number(d.records_duplicate || 0),
          importStatus: d.import_status as DataImportLog["importStatus"],
          errorDetails: d.error_details ? String(d.error_details) : null,
        }));
      }
    }
    if (!auditLogsCache) {
      auditLogsCache = await fetchJsonAsset<DataImportLog[]>("/data/import-audit.json", []);
    }
  }
  const localLogs = loadLocalList<DataImportLog>(IMPORT_LOGS_STORAGE_KEY);
  return [...localLogs, ...auditLogsCache].sort(
    (a, b) => new Date(b.importDate).getTime() - new Date(a.importDate).getTime()
  );
}

export async function importGisDataset(params: {
  fileName: string;
  rawContent: string;
  targetKind: "collection_centres" | "recyclers" | "unverified_businesses";
  sourceLabel: string;
  sourceUrl: string;
}) {
  const [gbaWards, existingCentres, existingRecyclers] = await Promise.all([
    loadBaseGbaWards(),
    fetchCentres(),
    fetchRecyclers(),
  ]);

  const result = runFacilityIngestion({
    ...params,
    gbaWards,
    existingCentres,
    existingRecyclers,
  });

  if (params.targetKind === "recyclers") {
    saveLocalList(RECYCLERS_STORAGE_KEY, result.nextRecyclers);
  } else {
    saveLocalList(CENTRES_STORAGE_KEY, result.nextCentres);
  }

  const prevLogs = loadLocalList<DataImportLog>(IMPORT_LOGS_STORAGE_KEY);
  saveLocalList(IMPORT_LOGS_STORAGE_KEY, [result.logEntry, ...prevLogs]);

  // Also sync to Supabase if configured with write access
  const sb = getSupabaseClient();
  if (sb) {
    try {
      await sb.from("data_import_logs").insert({
        dataset_name: result.logEntry.datasetName,
        source_url: result.logEntry.sourceUrl,
        import_date: result.logEntry.importDate,
        records_imported: result.logEntry.recordsImported,
        records_updated: result.logEntry.recordsUpdated,
        records_rejected: result.logEntry.recordsRejected,
        records_duplicate: result.logEntry.recordsDuplicate,
        import_status: result.logEntry.importStatus,
        error_details: result.logEntry.errorDetails,
      });
    } catch {
      // RLS may block browser anon writes; local session remains updated cleanly
    }
  }

  return result;
}

export async function createCentre(payload: Omit<Centre, "id">): Promise<Centre[]> {
  if (!isBackendConfigured) {
    const gbaWards = await loadBaseGbaWards();
    const matchedWard =
      payload.lat != null && payload.lng != null
        ? matchPointToGbaWard(payload.lat, payload.lng, gbaWards)
        : null;
    const list = loadLocalList<Centre>(CENTRES_STORAGE_KEY);
    const verificationStatus = payload.verified
      ? payload.verificationStatus || "verified_government"
      : "unverified_listing";
    const created: Centre = {
      ...payload,
      id: Date.now(),
      wardId: matchedWard?.id ?? payload.wardId ?? null,
      wardNumber: matchedWard?.wardNumber ?? null,
      wardName: matchedWard?.name ?? null,
      corporation: matchedWard?.corporation ?? payload.corporation ?? null,
      verificationStatus,
      facilityRole: payload.verified ? "collection_centre" : "unverified_business",
      source: payload.source || "Admin Manual Entry",
      lastVerified: payload.verified ? new Date().toISOString() : null,
    };
    const next = [created, ...list];
    saveLocalList(CENTRES_STORAGE_KEY, next);
    return fetchCentres();
  }
  await apiFetch<Centre>("/admin/centres", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return fetchCentres();
}

export async function toggleCentreVerified(id: number | string): Promise<Centre[]> {
  if (!isBackendConfigured) {
    const all = await fetchCentres();
    const list = all.map((c) => {
      if (String(c.id) !== String(id)) return c;
      const nextVerified = !c.verified;
      return {
        ...c,
        verified: nextVerified,
        verificationStatus: (nextVerified
          ? "verified_government"
          : "unverified_listing") as Centre["verificationStatus"],
        facilityRole: (nextVerified
          ? "collection_centre"
          : "unverified_business") as Centre["facilityRole"],
        lastVerified: nextVerified ? new Date().toISOString() : null,
      };
    });
    saveLocalList(CENTRES_STORAGE_KEY, list);
    return list;
  }
  await apiFetch<Centre>(`/admin/centres/${id}/toggle-verified`, { method: "PATCH" });
  return fetchCentres();
}

export async function deleteCentre(id: number | string): Promise<Centre[]> {
  if (!isBackendConfigured) {
    const list = loadLocalList<Centre>(CENTRES_STORAGE_KEY).filter(
      (c) => String(c.id) !== String(id)
    );
    saveLocalList(CENTRES_STORAGE_KEY, list);
    return fetchCentres();
  }
  await apiFetch<void>(`/admin/centres/${id}`, { method: "DELETE" });
  return fetchCentres();
}

// ---------- E-WASTE BINS ----------

async function loadBaseBins(): Promise<EwasteBin[]> {
  if (realBinsCache) return realBinsCache;

  const sb = getSupabaseClient();
  if (sb) {
    const { data, error } = await sb.from("ewaste_bins").select("*").order("id");
    if (!error && data && data.length > 0) {
      realBinsCache = data.map((b: Record<string, unknown>) => ({
        id: String(b.id),
        binCode: b.bin_code ? String(b.bin_code) : null,
        name: String(b.bin_name),
        wardId: b.ward_id != null ? Number(b.ward_id) : null,
        wardNumber: b.ward_number != null ? Number(b.ward_number) : null,
        wardName: String(b.ward_name || "Bengaluru"),
        corporation: b.corporation ? String(b.corporation) : null,
        address: String(b.address || ""),
        locality: b.locality ? String(b.locality) : null,
        pincode: b.pincode ? String(b.pincode) : null,
        lat: b.latitude != null ? Number(b.latitude) : null,
        lng: b.longitude != null ? Number(b.longitude) : null,
        fill: b.fill_level != null ? Number(b.fill_level) : null,
        status: (b.status as BinStatus) || "active",
        operationalStatus: (b.operational_status as EwasteBin["operationalStatus"]) || "operational",
        verificationStatus: (b.verification_status as EwasteBin["verificationStatus"]) || "VERIFIED",
        category: b.category ? String(b.category) : undefined,
        wasteTypes: String(b.waste_types || "Mixed household e-waste"),
        installationDate: b.installation_date ? String(b.installation_date) : null,
        measurementType: (b.measurement_type as EwasteBin["measurementType"]) || null,
        sensorId: b.sensor_id ? String(b.sensor_id) : null,
        measuredAt: b.measured_at ? String(b.measured_at) : null,
        dataSource: String(b.data_source || "Verified Bengaluru Registry"),
        sourceUrl: b.source_url ? String(b.source_url) : null,
        lastVerified: b.last_verified ? String(b.last_verified) : null,
        confidence: (b.confidence as EwasteBin["confidence"]) || "medium",
        notes: b.notes ? String(b.notes) : null,
        dedupHash: b.dedup_hash ? String(b.dedup_hash) : undefined,
        lastUpdated: String(b.last_updated || new Date().toISOString()),
        updatedBy: String(b.updated_by || "Verified Real-Data Pipeline"),
      }));
      return realBinsCache;
    }
  }

  const staticBins = await fetchJsonAsset<EwasteBin[]>("/data/real-ewaste-bins.json", []);
  realBinsCache = staticBins;
  return staticBins;
}

export async function fetchBins(): Promise<EwasteBin[]> {
  if (isBackendConfigured) return apiFetch<EwasteBin[]>("/bins");

  const [baseBins, localBins] = await Promise.all([
    loadBaseBins(),
    Promise.resolve(loadLocalList<EwasteBin>(BINS_STORAGE_KEY)),
  ]);

  const map = new Map<string, EwasteBin>();
  for (const b of baseBins) {
    map.set(String(b.id), b);
  }
  for (const b of localBins) {
    map.set(String(b.id), b);
  }
  return Array.from(map.values());
}

export type CreateBinInput = {
  name: string;
  wardName: string;
  address: string;
  lat: number;
  lng: number;
  fill: number | null;
  status: BinStatus;
  wasteTypes: string;
};

export async function createBin(input: CreateBinInput): Promise<EwasteBin[]> {
  const now = new Date().toISOString();
  if (!isBackendConfigured) {
    const list = loadLocalList<EwasteBin>(BINS_STORAGE_KEY);
    const created: EwasteBin = {
      id: Date.now(),
      ...input,
      operationalStatus: input.status === "maintenance" ? "maintenance" : "operational",
      verificationStatus: "VERIFIED",
      dataSource: "Admin Map Entry",
      measurementType: input.fill != null ? "admin_inspection" : null,
      measuredAt: input.fill != null ? now : null,
      lastVerified: now,
      confidence: "high",
      lastUpdated: now,
      updatedBy: getStoredUser()?.fullName || "Admin",
    };
    const next = [created, ...list];
    saveLocalList(BINS_STORAGE_KEY, next);
    return fetchBins();
  }
  await apiFetch<EwasteBin>("/bins", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return fetchBins();
}

export async function updateBin(
  id: number | string,
  patch: Partial<Omit<EwasteBin, "id">>
): Promise<EwasteBin[]> {
  const now = new Date().toISOString();
  if (!isBackendConfigured) {
    const allBins = await fetchBins();
    const target = allBins.find((b) => String(b.id) === String(id));
    if (!target) return allBins;

    const nextFill = patch.fill !== undefined ? patch.fill : target.fill;
    const autoStatus: BinStatus =
      patch.status ??
      (nextFill != null && nextFill >= 80
        ? "needs_pickup"
        : target.status === "maintenance"
          ? "maintenance"
          : "active");

    const updated: EwasteBin = {
      ...target,
      ...patch,
      fill: nextFill,
      status: autoStatus,
      measurementType: nextFill != null ? "admin_inspection" : target.measurementType ?? null,
      measuredAt: nextFill != null ? now : target.measuredAt ?? null,
      lastUpdated: now,
      updatedBy: patch.updatedBy || getStoredUser()?.fullName || "Admin",
    };

    const localList = loadLocalList<EwasteBin>(BINS_STORAGE_KEY);
    const existsInLocal = localList.some((b) => String(b.id) === String(id));
    const nextLocal = existsInLocal
      ? localList.map((b) => (String(b.id) === String(id) ? updated : b))
      : [updated, ...localList];
    saveLocalList(BINS_STORAGE_KEY, nextLocal);
    return fetchBins();
  }
  await apiFetch<EwasteBin>(`/bins/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  return fetchBins();
}

export async function deleteBin(id: number | string): Promise<EwasteBin[]> {
  if (!isBackendConfigured) {
    const list = loadLocalList<EwasteBin>(BINS_STORAGE_KEY).filter(
      (b) => String(b.id) !== String(id)
    );
    saveLocalList(BINS_STORAGE_KEY, list);
    return fetchBins();
  }
  await apiFetch<void>(`/bins/${id}`, { method: "DELETE" });
  return fetchBins();
}

// ---------- STATS & LEADERBOARD ----------

export async function fetchStats(): Promise<Stats> {
  if (!isBackendConfigured) {
    const [currentWards, currentBins, currentCentres, currentRecyclers] = await Promise.all([
      loadBaseGbaWards(),
      fetchBins(),
      fetchCentres(),
      fetchRecyclers(),
    ]);
    const customWards = loadLocalList<Ward>(WARDS_CUSTOM_KEY);
    const currentPickups = loadLocalList<PickupBooking>(PICKUPS_STORAGE_KEY);
    return {
      wards: currentWards.length + customWards.length,
      bins: currentBins.length,
      centres: currentCentres.length,
      recyclers: currentRecyclers.length,
      completedPickups: currentPickups.filter((p) => p.status === "completed").length,
    };
  }
  return apiFetch<Stats>("/stats");
}

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
  if (isBackendConfigured) {
    return apiFetch<LeaderboardEntry[]>("/rewards/leaderboard");
  }
  const sb = getSupabaseClient();
  if (sb) {
    try {
      const { data, error } = await sb
        .from("community_leaderboard")
        .select("resident, ward, points")
        .order("points", { ascending: false })
        .limit(20);
      if (!error && data) {
        return data.map((row: Record<string, unknown>) => ({
          resident: String(row.resident || "Bengaluru Resident"),
          ward: String(row.ward || "Bengaluru"),
          points: Number(row.points || 0),
        }));
      }
    } catch {
      // return empty if view unavailable yet
    }
  }
  return [];
}

export async function fetchUserRewards(): Promise<RewardTransaction[]> {
  const sb = getSupabaseClient();
  if (!sb) return [];
  try {
    const { data: userRes } = await sb.auth.getUser();
    if (!userRes.user) return [];
    const { data, error } = await sb
      .from("rewards")
      .select("id, points, reason, verified, created_at")
      .eq("user_id", userRes.user.id)
      .order("created_at", { ascending: false });
    if (error || !data) return [];
    return data.map((r: Record<string, unknown>) => ({
      id: String(r.id),
      points: Number(r.points || 0),
      reason: String(r.reason || "Eco contribution"),
      verified: Boolean(r.verified),
      createdAt: String(r.created_at || new Date().toISOString()),
    }));
  } catch {
    return [];
  }
}

// ---------- REPORTS ----------

export async function fetchReports(): Promise<BinReport[]> {
  if (isBackendConfigured) {
    return apiFetch<BinReport[]>("/admin/reports");
  }
  const localReports = loadLocalList<BinReport>(REPORTS_STORAGE_KEY);
  const sb = getSupabaseClient();
  if (sb) {
    try {
      const { data: sessionData } = await sb.auth.getSession();
      if (sessionData.session) {
        const { data, error } = await sb
          .from("bin_reports")
          .select("*")
          .order("created_at", { ascending: false });
        if (!error && data) {
          const remote: BinReport[] = data.map((row: Record<string, unknown>) => ({
            id: String(row.id),
            userId: row.user_id ? String(row.user_id) : null,
            binId: row.bin_id ? String(row.bin_id) : null,
            wardName: String(row.ward_name || ""),
            binLocation: String(row.bin_location || ""),
            reportedFill: Number(row.reported_fill ?? 0),
            wasteType: String(row.waste_type || "Mixed e-waste"),
            notes: row.notes ? String(row.notes) : "",
            photoDataUrl: row.photo_url ? String(row.photo_url) : null,
            reporterEmail: row.reporter_email ? String(row.reporter_email) : undefined,
            reviewStatus: (row.review_status as BinReport["reviewStatus"]) || "pending",
            createdAt: String(row.created_at || new Date().toISOString()),
          }));
          const seen = new Set(remote.map((r) => String(r.id)));
          return [...remote, ...localReports.filter((l) => !seen.has(String(l.id)))];
        }
      }
    } catch {
      // fall through cleanly
    }
  }
  return localReports;
}

function readFileAsDataUrl(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

export async function submitBinReport(formData: FormData): Promise<string> {
  const currentUser = getStoredUser();
  if (currentUser && !formData.get("reporterEmail")) {
    formData.append("reporterEmail", currentUser.email);
  }

  if (!isBackendConfigured) {
    const rawBinId = formData.get("binId");
    const binId = rawBinId ? String(rawBinId) : null;
    const wardName = String(formData.get("wardName") || "").trim();
    const binLocation = String(formData.get("binLocation") || "").trim();
    const reportedFill = Number(formData.get("reportedFill") || 50);
    const wasteType = String(formData.get("wasteType") || "Mixed e-waste");
    const notes = String(formData.get("notes") || "").trim();
    const photo = formData.get("photo") as File | null;
    const photoDataUrl =
      photo && photo.size > 0 && photo.size < 1_500_000
        ? await readFileAsDataUrl(photo)
        : null;

    const existing = loadLocalList<BinReport>(REPORTS_STORAGE_KEY);
    const created: BinReport = {
      id: Date.now(),
      userId: currentUser ? String(currentUser.id) : null,
      binId,
      wardName,
      binLocation,
      reportedFill,
      wasteType,
      notes,
      photoDataUrl,
      reporterEmail: currentUser?.email,
      reviewStatus: "pending",
      createdAt: new Date().toISOString(),
    };

    const sb = getSupabaseClient();
    if (sb) {
      const { data: userRes } = await sb.auth.getUser();
      if (userRes.user) {
        const { data: inserted, error } = await sb
          .from("bin_reports")
          .insert({
            user_id: userRes.user.id,
            reporter_email: currentUser?.email || userRes.user.email,
            bin_id: binId,
            ward_name: wardName,
            bin_location: binLocation,
            reported_fill: reportedFill,
            waste_type: wasteType,
            photo_url: photoDataUrl,
            notes,
            review_status: "pending",
          })
          .select("id")
          .single();
        if (!error && inserted?.id) {
          created.id = String(inserted.id);
        }
      }
    }

    saveLocalList(REPORTS_STORAGE_KEY, [created, ...existing]);

    if (binId) {
      const binsList = loadLocalList<EwasteBin>(BINS_STORAGE_KEY).map((b) =>
        String(b.id) === String(binId)
          ? {
              ...b,
              fill: reportedFill,
              status: (reportedFill >= 80 ? "needs_pickup" : b.status) as BinStatus,
              lastUpdated: new Date().toISOString(),
              updatedBy: currentUser?.fullName || "Resident report",
            }
          : b
      );
      saveLocalList(BINS_STORAGE_KEY, binsList);
    }

    return "Report submitted and saved. It is now visible to the Admin team.";
  }

  const res = await apiFetch<{ message?: string }>("/reports", {
    method: "POST",
    body: formData,
  });
  return res.message || "Report submitted. Thank you for helping the community.";
}

export async function updateReportStatus(
  reportId: number | string,
  reviewStatus: BinReport["reviewStatus"],
  applyToBin = false
): Promise<BinReport[]> {
  if (!isBackendConfigured) {
    const reports = await fetchReports();
    const target = reports.find((r) => String(r.id) === String(reportId));

    const sb = getSupabaseClient();
    if (sb && typeof reportId === "string" && reportId.includes("-")) {
      const { error } = await sb.rpc("admin_verify_report_and_award", {
        p_report_id: reportId,
        p_review_status: reviewStatus,
      });
      if (error) {
        throw new Error(error.message || "Only administrators can verify reports.");
      }
    }

    const next = loadLocalList<BinReport>(REPORTS_STORAGE_KEY).map((r) =>
      String(r.id) === String(reportId) ? { ...r, reviewStatus } : r
    );
    saveLocalList(REPORTS_STORAGE_KEY, next);

    if (applyToBin && target?.binId) {
      await updateBin(target.binId, {
        fill: target.reportedFill,
        status: target.reportedFill >= 80 ? "needs_pickup" : "active",
        updatedBy: "Admin (verified report)",
      });
    }
    return fetchReports();
  }
  await apiFetch<BinReport>(`/admin/reports/${reportId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reviewStatus, applyToBin }),
  });
  return fetchReports();
}

// ---------- PICKUPS ----------

export type PickupPayload = {
  residentName: string;
  phone: string;
  address: string;
  lat?: number | null;
  lng?: number | null;
  wardId?: number | null;
  wardName: string;
  corporation?: string | null;
  wasteCategory: string;
  preferredDate: string;
  preferredTimeSlot?: string;
  notes: string;
};

export async function fetchPickups(): Promise<PickupBooking[]> {
  if (isBackendConfigured) {
    return apiFetch<PickupBooking[]>("/admin/pickups");
  }

  const localPickups = loadLocalList<PickupBooking>(PICKUPS_STORAGE_KEY);
  const sb = getSupabaseClient();
  if (sb) {
    try {
      const { data: sessionData } = await sb.auth.getSession();
      if (sessionData.session) {
        const { data, error } = await sb
          .from("pickup_requests")
          .select("*")
          .order("created_at", { ascending: false });
        if (!error && data && data.length > 0) {
          const remoteRows: PickupBooking[] = data.map((row: Record<string, unknown>) => ({
            id: String(row.id),
            userId: row.user_id ? String(row.user_id) : null,
            residentName: String(row.resident_name || ""),
            phone: String(row.phone || ""),
            address: String(row.address || ""),
            lat: row.latitude != null ? Number(row.latitude) : null,
            lng: row.longitude != null ? Number(row.longitude) : null,
            wardId: row.ward_id != null ? Number(row.ward_id) : null,
            wardName: String(row.ward_name || ""),
            corporation: row.corporation ? String(row.corporation) : null,
            wasteCategory: String(row.waste_category || "Small electronics"),
            preferredDate: String(row.preferred_date || ""),
            preferredTimeSlot: row.preferred_time_slot ? String(row.preferred_time_slot) : undefined,
            notes: row.notes ? String(row.notes) : "",
            userEmail: row.user_email ? String(row.user_email) : undefined,
            status: (row.status as PickupStatus) || "pending",
            createdAt: String(row.created_at || new Date().toISOString()),
          }));
          const seen = new Set(remoteRows.map((r) => String(r.id)));
          return [
            ...remoteRows,
            ...localPickups.filter((l) => !seen.has(String(l.id))),
          ];
        }
      }
    } catch {
      // Fall back cleanly to local storage when unauthenticated or offline
    }
  }
  return localPickups;
}

export async function submitPickupRequest(payload: PickupPayload): Promise<string> {
  const currentUser = getStoredUser();

  let validatedLat: number | null = payload.lat ?? null;
  let validatedLng: number | null = payload.lng ?? null;
  let resolvedWardId: number | null = payload.wardId ?? null;
  let resolvedWardName = payload.wardName.trim();
  let resolvedCorporation: string | null = payload.corporation ?? null;

  if (validatedLat != null || validatedLng != null) {
    if (
      validatedLat == null ||
      validatedLng == null ||
      !Number.isFinite(validatedLat) ||
      !Number.isFinite(validatedLng) ||
      validatedLat < -90 ||
      validatedLat > 90 ||
      validatedLng < -180 ||
      validatedLng > 180 ||
      (validatedLat === 0 && validatedLng === 0)
    ) {
      throw new Error("Invalid pickup coordinates provided.");
    }
    validatedLat = Number(validatedLat.toFixed(6));
    validatedLng = Number(validatedLng.toFixed(6));

    const gbaWards = await loadBaseGbaWards();
    const matched = matchPointToGbaWard(validatedLat, validatedLng, gbaWards);
    if (matched) {
      resolvedWardId = matched.id;
      resolvedWardName = matched.name;
      resolvedCorporation = matched.corporation;
    }
  }

  if (!isBackendConfigured) {
    const existing = loadLocalList<PickupBooking>(PICKUPS_STORAGE_KEY);
    const created: PickupBooking = {
      id: Date.now(),
      userId: currentUser ? String(currentUser.id) : null,
      residentName: payload.residentName.trim(),
      phone: payload.phone.trim(),
      address: payload.address.trim(),
      lat: validatedLat,
      lng: validatedLng,
      wardId: resolvedWardId,
      wardName: resolvedWardName || "Outside GBA 2025 Boundary",
      corporation: resolvedCorporation,
      wasteCategory: payload.wasteCategory,
      preferredDate: payload.preferredDate,
      preferredTimeSlot: payload.preferredTimeSlot,
      notes: payload.notes.trim(),
      userEmail: currentUser?.email,
      status: "pending",
      createdAt: new Date().toISOString(),
    };

    const sb = getSupabaseClient();
    if (sb) {
      try {
        const { data: sessionData } = await sb.auth.getSession();
        if (sessionData.session?.user) {
          const { data: inserted, error } = await sb
            .from("pickup_requests")
            .insert({
              user_id: sessionData.session.user.id,
              user_email: currentUser?.email || sessionData.session.user.email,
              resident_name: created.residentName,
              phone: created.phone,
              address: created.address,
              latitude: created.lat,
              longitude: created.lng,
              ward_id: created.wardId,
              ward_name: created.wardName,
              corporation: created.corporation,
              waste_category: created.wasteCategory,
              preferred_date: created.preferredDate || null,
              preferred_time_slot: created.preferredTimeSlot || null,
              notes: created.notes,
              status: "pending",
            })
            .select("id")
            .single();
          if (!error && inserted?.id) {
            created.id = String(inserted.id);
          }
        }
      } catch {
        // Persist locally when Supabase auth session is unavailable
      }
    }

    saveLocalList(PICKUPS_STORAGE_KEY, [created, ...existing]);
    return "Pickup request confirmed and saved. Track your booking status on your dashboard.";
  }

  const res = await apiFetch<{ message?: string }>("/pickups", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...payload,
      lat: validatedLat,
      lng: validatedLng,
      wardId: resolvedWardId,
      wardName: resolvedWardName,
      corporation: resolvedCorporation,
      userEmail: currentUser?.email,
    }),
  });
  return res.message || "Pickup request submitted. The collection team will contact you.";
}

export async function updatePickupStatus(
  pickupId: number | string,
  status: PickupStatus
): Promise<PickupBooking[]> {
  if (!isBackendConfigured) {
    const pickups = loadLocalList<PickupBooking>(PICKUPS_STORAGE_KEY);
    const next = pickups.map((p) =>
      String(p.id) === String(pickupId) ? { ...p, status } : p
    );
    saveLocalList(PICKUPS_STORAGE_KEY, next);

    const sb = getSupabaseClient();
    if (sb && typeof pickupId === "string" && pickupId.includes("-")) {
      const { error } = await sb.rpc("admin_update_pickup_and_award", {
        p_pickup_id: pickupId,
        p_status: status,
      });
      if (error) {
        throw new Error(error.message || "Only administrators can update pickup status.");
      }
    }
    return fetchPickups();
  }
  await apiFetch<PickupBooking>(`/admin/pickups/${pickupId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
  return fetchPickups();
}

// ---------- SUPABASE AUTHENTICATION & PROFILE SYNC ----------

async function fetchProfileRow(userId: string): Promise<Record<string, unknown> | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;
  const { data, error } = await sb
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();
  if (error || !data) return null;
  return data as Record<string, unknown>;
}

export async function ensureSupabaseProfile(authUser: {
  id: string;
  email?: string | null;
  email_confirmed_at?: string | null;
  created_at?: string | null;
  app_metadata?: Record<string, unknown> | null;
  user_metadata?: Record<string, unknown> | null;
}): Promise<AuthUser> {
  const sb = getSupabaseClient();
  let profileRow = await fetchProfileRow(authUser.id);

  // Backfill profile if trigger hasn't inserted yet (only permits RESIDENT role, enforced by RLS)
  if (!profileRow && sb) {
    const meta = authUser.user_metadata ?? {};
    const derivedName = String(
      meta.full_name || meta.name || (authUser.email ? authUser.email.split("@")[0] : "Bengaluru Resident")
    ).trim();
    const derivedAvatar =
      typeof (meta.avatar_url ?? meta.picture) === "string"
        ? String(meta.avatar_url ?? meta.picture)
        : null;
    await sb.from("profiles").upsert(
      {
        id: authUser.id,
        email: (authUser.email || "").toLowerCase(),
        full_name: derivedName,
        avatar_url: derivedAvatar,
        ward_name: meta.ward_name ? String(meta.ward_name) : "Bengaluru",
        role: "RESIDENT",
        points: 0,
      },
      { onConflict: "id", ignoreDuplicates: true }
    );
    profileRow = await fetchProfileRow(authUser.id);
  }

  const normalized = extractUserProfileFields(authUser, profileRow);
  return {
    id: normalized.id,
    fullName: normalized.fullName,
    email: normalized.email,
    avatarUrl: normalized.avatarUrl,
    phoneNumber: normalized.phoneNumber,
    wardName: normalized.wardName,
    wardNumber: normalized.wardNumber,
    corporation: normalized.corporation,
    points: normalized.points,
    role: normalized.role,
    emailVerified: normalized.emailVerified,
    provider: normalized.provider,
    createdAt: normalized.createdAt,
    updatedAt: normalized.updatedAt,
  };
}

export async function loginResident(
  email: string,
  password: string
): Promise<AuthResponse> {
  const normalizedEmail = email.trim().toLowerCase();
  if (isBackendConfigured) {
    const auth = await apiFetch<AuthResponse>("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: normalizedEmail, password }),
    });
    setMemoryAuthState(auth.user, auth.token);
    return auth;
  }

  const sb = getSupabaseClient();
  if (!sb) {
    throw new Error(
      "Supabase authentication is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to connect."
    );
  }

  const { data, error } = await sb.auth.signInWithPassword({
    email: normalizedEmail,
    password,
  });

  if (error || !data.user || !data.session) {
    throw new Error(mapAuthError(error?.message || "Invalid login credentials").message);
  }

  const user = await ensureSupabaseProfile(data.user);
  setMemoryAuthState(user, data.session.access_token);
  return { token: data.session.access_token, user };
}

export async function registerResident(
  fullName: string,
  email: string,
  password: string,
  wardName = "Bengaluru",
  corporation?: string | null
): Promise<AuthResponse> {
  const normalizedEmail = email.trim().toLowerCase();
  if (isBackendConfigured) {
    const auth = await apiFetch<AuthResponse>("/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName,
        email: normalizedEmail,
        password,
        wardName: wardName.trim() || "Bengaluru",
      }),
    });
    setMemoryAuthState(auth.user, auth.token);
    return auth;
  }

  const sb = getSupabaseClient();
  if (!sb) {
    throw new Error(
      "Supabase authentication is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to connect."
    );
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const { data, error } = await sb.auth.signUp({
    email: normalizedEmail,
    password,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=/dashboard`,
      data: {
        full_name: fullName.trim(),
        ward_name: wardName.trim() || "Bengaluru",
        corporation: corporation || null,
      },
    },
  });

  if (error) {
    throw new Error(mapAuthError(error.message).message);
  }

  // Supabase returns empty identities array if user already exists and email confirmation is enabled
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    throw new Error("An account with this email already exists. Please sign in or reset your password.");
  }

  if (!data.user) {
    throw new Error("Could not complete registration. Please try again.");
  }

  if (!data.session) {
    return {
      token: "",
      requiresEmailVerification: true,
      user: {
        id: data.user.id,
        fullName: fullName.trim(),
        email: normalizedEmail,
        wardName: wardName.trim() || "Bengaluru",
        corporation: corporation || null,
        points: 0,
        role: "RESIDENT",
        emailVerified: false,
      },
    };
  }

  const user = await ensureSupabaseProfile(data.user);
  setMemoryAuthState(user, data.session.access_token);
  return { token: data.session.access_token, user, requiresEmailVerification: false };
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  if (isBackendConfigured && memoryAccessToken) {
    try {
      const user = await apiFetch<AuthUser>("/auth/me");
      setMemoryAuthState(user, memoryAccessToken);
      return user;
    } catch {
      return memoryAuthUser;
    }
  }

  const sb = getSupabaseClient();
  if (!sb) return null;

  try {
    const [{ data: sessionData }, { data: userData, error }] = await Promise.all([
      sb.auth.getSession(),
      sb.auth.getUser(),
    ]);
    if (error || !userData.user || !sessionData.session) {
      setMemoryAuthState(null, null);
      return null;
    }
    const profileUser = await ensureSupabaseProfile(userData.user);
    setMemoryAuthState(profileUser, sessionData.session.access_token);
    return profileUser;
  } catch {
    return null;
  }
}
