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
import { runFacilityIngestion } from "@/lib/gisIngestion";
import { mapAuthError, type AppRole } from "@/lib/authRules";

const API_BASE =
  (import.meta.env.VITE_API_URL as string | undefined)?.trim().replace(/\/$/, "") || "";

const CENTRES_CACHE_KEY = "ecoward_centres_session_v1";
const RECYCLERS_CACHE_KEY = "ecoward_recyclers_session_v1";
const IMPORT_LOGS_CACHE_KEY = "ecoward_import_logs_session_v1";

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

export type AdminOverviewStats = {
  totalUsers: number;
  adminUsers: number;
  totalBins: number;
  binsNeedingPickup: number;
  pendingReports: number;
  totalReports: number;
  totalPickups: number;
  pendingPickups: number;
  scheduledPickups: number;
  completedPickups: number;
  cancelledPickups: number;
  totalCentres: number;
  verifiedCentres: number;
  totalRecyclers: number;
  totalWards: number;
  totalDwccs: number;
  totalAuditLogs: number;
};

export type AdminUserSummary = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  wardName: string;
  corporation: string | null;
  ecoPoints: number;
  provider: string;
  emailVerified: boolean;
  pickupsCount: number;
  reportsCount: number;
  createdAt: string;
};

export type AdminAuditLogEntry = {
  id: string;
  adminUserId: string | null;
  adminName: string;
  adminEmail: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  details: Record<string, unknown> | null;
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

export type ServerHealthStatus = {
  ok: boolean;
  dbConfigured: boolean;
  dbStatus: string;
  dbMessage: string;
  googleOAuthConfigured: boolean;
  oauthStatus: string;
  oauthMessage: string;
  authConfigured: boolean;
  authMessage: string;
};

let gbaWardsCache: Ward[] | null = null;
let cpcbRecyclersCache: RecyclerRecord[] | null = null;
let kspcbCentresCache: Centre[] | null = null;
let realBinsCache: EwasteBin[] | null = null;

let memoryAuthUser: AuthUser | null = null;

export function purgeLegacyLocalAuthStorage(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem("ecoward_token");
    localStorage.removeItem("ecoward_user");
    localStorage.removeItem("ecoward_accounts_v2");
  } catch {
    // ignore storage errors
  }
}

purgeLegacyLocalAuthStorage();

export function isLiveBackendEnabled(): boolean {
  return true;
}

export function getToken(): string | null {
  return null;
}

export function getStoredUser(): AuthUser | null {
  return memoryAuthUser;
}

export function setMemoryAuthState(user: AuthUser | null): void {
  memoryAuthUser = user;
  purgeLegacyLocalAuthStorage();
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
  }
}

export async function clearSession(): Promise<void> {
  memoryAuthUser = null;
  purgeLegacyLocalAuthStorage();
  try {
    await fetch(`${API_BASE}/api/auth/logout`, {
      method: "POST",
      credentials: "include",
    });
  } catch {
    // ignore network cleanup failures
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
  }
}

function loadSessionList<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as T[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveSessionList<T>(key: string, items: T[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(items));
    window.dispatchEvent(new Event(DATA_CHANGE_EVENT));
  } catch {
    // ignore storage quota errors
  }
}

function notifyDataChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(DATA_CHANGE_EVENT));
  }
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
  const headers = new Headers(init?.headers);
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: "include",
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

export async function fetchServerHealth(): Promise<ServerHealthStatus> {
  try {
    return await apiFetch<ServerHealthStatus>("/api/health");
  } catch {
    return {
      ok: false,
      dbConfigured: false,
      dbStatus: "unreachable",
      dbMessage: "Could not reach backend health endpoint.",
      googleOAuthConfigured: false,
      oauthStatus: "missing",
      oauthMessage: "Backend unavailable.",
      authConfigured: false,
      authMessage: "Backend API is unreachable.",
    };
  }
}

// ---------- WARDS ----------

export async function fetchWards(): Promise<Ward[]> {
  try {
    const rows = await apiFetch<Ward[]>("/api/wards");
    if (rows.length > 0) {
      gbaWardsCache = rows;
      return rows;
    }
  } catch {
    // Fall back to static GBA boundary JSON
  }
  if (gbaWardsCache) return gbaWardsCache;
  const staticWards = await fetchJsonAsset<Ward[]>("/data/gba-wards-2025.json", []);
  gbaWardsCache = staticWards;
  return staticWards;
}

export async function createWard(input: {
  name: string;
  corporation: string;
  area: string;
  wardNumber?: number;
}): Promise<Ward[]> {
  await apiFetch<Ward>("/api/admin/wards", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  gbaWardsCache = null;
  notifyDataChanged();
  return fetchWards();
}

export async function deleteWard(id: number): Promise<Ward[]> {
  await apiFetch<void>(`/api/admin/wards/${id}`, { method: "DELETE" });
  gbaWardsCache = null;
  notifyDataChanged();
  return fetchWards();
}

// ---------- COLLECTION CENTRES, RECYCLERS & DWCCs ----------

export async function fetchCentres(): Promise<Centre[]> {
  try {
    const rows = await apiFetch<Centre[]>("/api/centres");
    if (rows.length > 0) {
      kspcbCentresCache = rows;
      return rows;
    }
  } catch {
    // Fall back to verified KSPCB asset
  }
  if (kspcbCentresCache) return kspcbCentresCache;
  const staticCentres = await fetchJsonAsset<Centre[]>("/data/kspcb-collection-centres.json", []);
  const sessionAdded = loadSessionList<Centre>(CENTRES_CACHE_KEY);
  kspcbCentresCache = [...staticCentres, ...sessionAdded];
  return kspcbCentresCache;
}

export async function fetchRecyclers(): Promise<RecyclerRecord[]> {
  try {
    const rows = await apiFetch<RecyclerRecord[]>("/api/recyclers");
    if (rows.length > 0) {
      cpcbRecyclersCache = rows;
      return rows;
    }
  } catch {
    // Fall back to verified CPCB asset
  }
  if (cpcbRecyclersCache) return cpcbRecyclersCache;
  const staticRecyclers = await fetchJsonAsset<RecyclerRecord[]>("/data/cpcb-recyclers-ka.json", []);
  const sessionAdded = loadSessionList<RecyclerRecord>(RECYCLERS_CACHE_KEY);
  cpcbRecyclersCache = [...staticRecyclers, ...sessionAdded];
  return cpcbRecyclersCache;
}

export async function fetchDwccs(): Promise<DwccCentre[]> {
  try {
    const rows = await apiFetch<DwccCentre[]>("/api/dwccs");
    if (rows.length > 0) return rows;
  } catch {
    // Fall back to static DWCC asset
  }
  return fetchJsonAsset<DwccCentre[]>("/data/dwcc-centres.json", []);
}

export async function fetchLocationSources(): Promise<LocationSource[]> {
  try {
    const rows = await apiFetch<LocationSource[]>("/api/location-sources");
    if (rows.length > 0) return rows;
  } catch {
    // Fall back to static location sources asset
  }
  return fetchJsonAsset<LocationSource[]>("/data/location-sources.json", []);
}

export async function fetchProposedPoints(): Promise<ProposedCollectionPoint[]> {
  try {
    const rows = await apiFetch<ProposedCollectionPoint[]>("/api/proposed-points");
    if (rows.length > 0) return rows;
  } catch {
    // Fall back to static proposals asset
  }
  return fetchJsonAsset<ProposedCollectionPoint[]>("/data/proposed-collection-points.json", []);
}

export async function fetchImportLogs(): Promise<DataImportLog[]> {
  try {
    const rows = await apiFetch<DataImportLog[]>("/api/import-logs");
    if (rows.length > 0) return rows;
  } catch {
    // Fall back to static audit JSON
  }
  const baseLogs = await fetchJsonAsset<DataImportLog[]>("/data/import-audit.json", []);
  const localLogs = loadSessionList<DataImportLog>(IMPORT_LOGS_CACHE_KEY);
  return [...localLogs, ...baseLogs].sort(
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
    fetchWards(),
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
    saveSessionList(RECYCLERS_CACHE_KEY, result.nextRecyclers);
  } else {
    saveSessionList(CENTRES_CACHE_KEY, result.nextCentres);
  }

  const prevLogs = loadSessionList<DataImportLog>(IMPORT_LOGS_CACHE_KEY);
  saveSessionList(IMPORT_LOGS_CACHE_KEY, [result.logEntry, ...prevLogs]);

  try {
    await apiFetch("/api/admin/import-logs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(result.logEntry),
    });
  } catch {
    // Keep UI ingestion report visible even if DB is read-only/unconfigured
  }

  return result;
}

export async function createCentre(payload: Omit<Centre, "id">): Promise<Centre[]> {
  await apiFetch<Centre>("/api/admin/centres", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  kspcbCentresCache = null;
  notifyDataChanged();
  return fetchCentres();
}

export async function toggleCentreVerified(id: number | string): Promise<Centre[]> {
  await apiFetch<Centre>(`/api/admin/centres/${id}/toggle-verified`, { method: "PATCH" });
  kspcbCentresCache = null;
  notifyDataChanged();
  return fetchCentres();
}

export async function deleteCentre(id: number | string): Promise<Centre[]> {
  await apiFetch<void>(`/api/admin/centres/${id}`, { method: "DELETE" });
  kspcbCentresCache = null;
  notifyDataChanged();
  return fetchCentres();
}

// ---------- E-WASTE BINS ----------

export async function fetchBins(): Promise<EwasteBin[]> {
  try {
    const rows = await apiFetch<EwasteBin[]>("/api/bins");
    if (rows.length > 0) {
      realBinsCache = rows;
      return rows;
    }
  } catch {
    // Fall back to static real Bengaluru bins JSON
  }
  if (realBinsCache) return realBinsCache;
  const staticBins = await fetchJsonAsset<EwasteBin[]>("/data/real-ewaste-bins.json", []);
  realBinsCache = staticBins;
  return staticBins;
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
  await apiFetch<EwasteBin>("/api/bins", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  realBinsCache = null;
  notifyDataChanged();
  return fetchBins();
}

export async function updateBin(
  id: number | string,
  patch: Partial<Omit<EwasteBin, "id">>
): Promise<EwasteBin[]> {
  await apiFetch<EwasteBin>(`/api/bins/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  realBinsCache = null;
  notifyDataChanged();
  return fetchBins();
}

export async function deleteBin(id: number | string): Promise<EwasteBin[]> {
  await apiFetch<void>(`/api/bins/${id}`, { method: "DELETE" });
  realBinsCache = null;
  notifyDataChanged();
  return fetchBins();
}

// ---------- STATS & LEADERBOARD ----------

export async function fetchStats(): Promise<Stats> {
  try {
    return await apiFetch<Stats>("/api/stats");
  } catch {
    const [currentWards, currentBins, currentCentres, currentRecyclers] = await Promise.all([
      fetchWards(),
      fetchBins(),
      fetchCentres(),
      fetchRecyclers(),
    ]);
    return {
      wards: currentWards.length,
      bins: currentBins.length,
      centres: currentCentres.length,
      recyclers: currentRecyclers.length,
      completedPickups: 0,
    };
  }
}

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
  try {
    return await apiFetch<LeaderboardEntry[]>("/api/rewards/leaderboard");
  } catch {
    return [];
  }
}

export async function fetchUserRewards(): Promise<RewardTransaction[]> {
  try {
    return await apiFetch<RewardTransaction[]>("/api/rewards");
  } catch {
    return [];
  }
}

// ---------- REPORTS ----------

export async function fetchReports(): Promise<BinReport[]> {
  try {
    return await apiFetch<BinReport[]>("/api/reports");
  } catch {
    return [];
  }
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
  const rawBinId = formData.get("binId");
  const binId = rawBinId ? String(rawBinId) : null;
  const wardName = String(formData.get("wardName") || "").trim();
  const binLocation = String(formData.get("binLocation") || "").trim();
  const reportedFill = Number(formData.get("reportedFill") || 50);
  const wasteType = String(formData.get("wasteType") || "Mixed e-waste");
  const notes = String(formData.get("notes") || "").trim();
  const photo = formData.get("photo") as File | null;
  const photoDataUrl =
    photo && photo.size > 0 && photo.size < 1_500_000 ? await readFileAsDataUrl(photo) : null;

  const res = await apiFetch<{ id: string; message?: string }>("/api/reports", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      binId,
      wardName,
      binLocation,
      reportedFill,
      wasteType,
      notes,
      photoDataUrl,
    }),
  });
  notifyDataChanged();
  return res.message || "Report submitted and saved to PostgreSQL for administrator review.";
}

export async function updateReportStatus(
  reportId: number | string,
  reviewStatus: BinReport["reviewStatus"],
  applyToBin = false,
  decision?: "approved" | "rejected" | "resolved"
): Promise<BinReport[]> {
  await apiFetch<BinReport>(`/api/admin/reports/${reportId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reviewStatus, applyToBin, decision }),
  });
  realBinsCache = null;
  notifyDataChanged();
  return fetchAdminReports();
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
  try {
    return await apiFetch<PickupBooking[]>("/api/pickups");
  } catch {
    return [];
  }
}

export async function submitPickupRequest(payload: PickupPayload): Promise<string> {
  const res = await apiFetch<{ id: string; message?: string }>("/api/pickups", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  notifyDataChanged();
  return res.message || "Pickup request confirmed and saved in PostgreSQL.";
}

export async function updatePickupStatus(
  pickupId: number | string,
  status: PickupStatus
): Promise<PickupBooking[]> {
  await apiFetch<PickupBooking>(`/api/admin/pickups/${pickupId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
  notifyDataChanged();
  return fetchAdminPickups();
}

// ---------- ADMIN CONSOLE DATA FETCHERS ----------

export async function fetchAdminOverview(): Promise<AdminOverviewStats | null> {
  try {
    return await apiFetch<AdminOverviewStats>("/api/admin/overview");
  } catch {
    return null;
  }
}

export async function fetchAdminUsers(): Promise<AdminUserSummary[]> {
  try {
    return await apiFetch<AdminUserSummary[]>("/api/admin/users");
  } catch {
    return [];
  }
}

export async function fetchAdminAuditLogs(): Promise<AdminAuditLogEntry[]> {
  try {
    return await apiFetch<AdminAuditLogEntry[]>("/api/admin/audit-logs");
  } catch {
    return [];
  }
}

export async function fetchAdminReports(): Promise<BinReport[]> {
  try {
    return await apiFetch<BinReport[]>("/api/admin/reports");
  } catch {
    return [];
  }
}

export async function fetchAdminPickups(): Promise<PickupBooking[]> {
  try {
    return await apiFetch<PickupBooking[]>("/api/admin/pickups");
  } catch {
    return [];
  }
}

// ---------- POSTGRESQL AUTHENTICATION & PROFILE SYNC ----------

export async function loginResident(email: string, password: string): Promise<AuthResponse> {
  try {
    const data = await apiFetch<{ user: AuthUser }>("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        password,
      }),
    });
    setMemoryAuthState(data.user);
    return { token: "", user: data.user };
  } catch (err) {
    throw new Error(mapAuthError(err).message, { cause: err });
  }
}

export async function registerResident(
  fullName: string,
  email: string,
  password: string,
  wardName = "Bengaluru",
  corporation?: string | null
): Promise<AuthResponse> {
  try {
    const data = await apiFetch<{ user: AuthUser; requiresEmailVerification?: boolean }>(
      "/api/auth/register",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
          password,
          wardName: wardName.trim() || "Bengaluru",
          corporation: corporation ?? null,
        }),
      }
    );
    setMemoryAuthState(data.user);
    return {
      token: "",
      user: data.user,
      requiresEmailVerification: Boolean(data.requiresEmailVerification),
    };
  } catch (err) {
    throw new Error(mapAuthError(err).message, { cause: err });
  }
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  try {
    const data = await apiFetch<{ user: AuthUser }>("/api/auth/me");
    setMemoryAuthState(data.user);
    return data.user;
  } catch {
    setMemoryAuthState(null);
    return null;
  }
}
