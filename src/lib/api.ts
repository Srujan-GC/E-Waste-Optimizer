import type {
  BinReport,
  BinStatus,
  Centre,
  EwasteBin,
  PickupBooking,
  PickupStatus,
  Ward,
} from "@/lib/data";

const API_BASE =
  (import.meta.env.VITE_API_URL as string | undefined)?.trim().replace(/\/$/, "") || "";
const isBackendConfigured = Boolean(API_BASE);

const TOKEN_KEY = "ecoward_token";
const USER_KEY = "ecoward_user";
const ACCOUNTS_KEY = "ecoward_accounts_v2";
const WARDS_STORAGE_KEY = "ecoward_wards_v2";
const BINS_STORAGE_KEY = "ecoward_bins_v2";
const CENTRES_STORAGE_KEY = "ecoward_centres_v2";
const REPORTS_STORAGE_KEY = "ecoward_reports_v2";
const PICKUPS_STORAGE_KEY = "ecoward_pickups_v2";

export const AUTH_CHANGE_EVENT = "ecoward-auth-change";
export const DATA_CHANGE_EVENT = "ecoward-data-change";

export type UserRole = "RESIDENT" | "ADMIN";

export type Stats = {
  wards: number;
  bins: number;
  centres: number;
  completedPickups: number;
};

export type LeaderboardEntry = {
  resident: string;
  ward: string;
  points: number;
};

export type AuthUser = {
  id: number;
  fullName: string;
  email: string;
  wardName?: string;
  points: number;
  role: UserRole;
  reportsCount?: number;
  pickupsCount?: number;
};

export type AuthResponse = {
  token: string;
  user: AuthUser;
};

type AccountRecord = {
  id: number;
  fullName: string;
  email: string;
  password: string;
  wardName: string;
  points: number;
  role: UserRole;
  reportsCount: number;
  pickupsCount: number;
};

export function isLiveBackendEnabled(): boolean {
  return isBackendConfigured;
}

function getStorage(rememberMe = true): Storage {
  return rememberMe ? localStorage : sessionStorage;
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
}

export function getStoredUser(): AuthUser | null {
  const raw = localStorage.getItem(USER_KEY) || sessionStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function saveSession(auth: AuthResponse, rememberMe = true): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);

  const storage = getStorage(rememberMe);
  storage.setItem(TOKEN_KEY, auth.token);
  storage.setItem(USER_KEY, JSON.stringify(auth.user));
  window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
}

export function clearSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);
  window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
}

function loadAccounts(): AccountRecord[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AccountRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveAccounts(accounts: AccountRecord[]): void {
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

function syncCurrentSessionFromAccount(account: AccountRecord) {
  const current = getStoredUser();
  if (!current || current.email.toLowerCase() !== account.email.toLowerCase()) return;
  const updated: AuthUser = {
    id: account.id,
    fullName: account.fullName,
    email: account.email,
    wardName: account.wardName,
    points: account.points,
    role: account.role,
    reportsCount: account.reportsCount,
    pickupsCount: account.pickupsCount,
  };
  const storage = localStorage.getItem(TOKEN_KEY) ? localStorage : sessionStorage;
  storage.setItem(USER_KEY, JSON.stringify(updated));
  window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
}

function awardPointsToEmail(email: string | undefined, deltaPoints: number) {
  if (!email || deltaPoints === 0) return;
  const accounts = loadAccounts();
  let modified: AccountRecord | null = null;
  const next = accounts.map((acc) => {
    if (acc.email.toLowerCase() !== email.toLowerCase()) return acc;
    modified = { ...acc, points: Math.max(0, acc.points + deltaPoints) };
    return modified;
  });
  saveAccounts(next);
  if (modified) syncCurrentSessionFromAccount(modified);
}

function incrementAccountActivity(
  email: string | undefined,
  deltaReports: number,
  deltaPickups: number
) {
  if (!email) return;
  const accounts = loadAccounts();
  let modified: AccountRecord | null = null;
  const next = accounts.map((acc) => {
    if (acc.email.toLowerCase() !== email.toLowerCase()) return acc;
    modified = {
      ...acc,
      reportsCount: acc.reportsCount + deltaReports,
      pickupsCount: acc.pickupsCount + deltaPickups,
    };
    return modified;
  });
  saveAccounts(next);
  if (modified) syncCurrentSessionFromAccount(modified);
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

// ---------- WARDS ----------

export async function fetchWards(): Promise<Ward[]> {
  if (!isBackendConfigured) {
    const storedWards = loadLocalList<Ward>(WARDS_STORAGE_KEY);
    const currentBins = loadLocalList<EwasteBin>(BINS_STORAGE_KEY);
    const currentCentres = loadLocalList<Centre>(CENTRES_STORAGE_KEY);
    return storedWards.map((w) => {
      const wardBins = currentBins.filter(
        (b) => b.wardName.trim().toLowerCase() === w.name.trim().toLowerCase()
      );
      const wardCentres = currentCentres.filter(
        (c) => c.address.toLowerCase().includes(w.name.trim().toLowerCase())
      );
      const avgFill =
        wardBins.length > 0
          ? Math.round(wardBins.reduce((acc, b) => acc + b.fill, 0) / wardBins.length)
          : 0;
      return {
        ...w,
        bins: wardBins.length,
        centres: wardCentres.length,
        fill: avgFill,
      };
    });
  }
  return apiFetch<Ward[]>("/wards");
}

export async function createWard(input: {
  name: string;
  corporation: string;
  area: string;
}): Promise<Ward[]> {
  if (!isBackendConfigured) {
    const existing = loadLocalList<Ward>(WARDS_STORAGE_KEY);
    const created: Ward = {
      id: Date.now(),
      name: input.name.trim(),
      corporation: input.corporation.trim(),
      area: input.area.trim(),
      bins: 0,
      fill: 0,
      centres: 0,
    };
    saveLocalList(WARDS_STORAGE_KEY, [...existing, created]);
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
    const next = loadLocalList<Ward>(WARDS_STORAGE_KEY).filter((w) => w.id !== id);
    saveLocalList(WARDS_STORAGE_KEY, next);
    return fetchWards();
  }
  await apiFetch<void>(`/admin/wards/${id}`, { method: "DELETE" });
  return fetchWards();
}

// ---------- COLLECTION CENTRES ----------

export async function fetchCentres(): Promise<Centre[]> {
  if (!isBackendConfigured) return loadLocalList<Centre>(CENTRES_STORAGE_KEY);
  return apiFetch<Centre[]>("/centres");
}

export async function createCentre(payload: Omit<Centre, "id">): Promise<Centre[]> {
  if (!isBackendConfigured) {
    const list = loadLocalList<Centre>(CENTRES_STORAGE_KEY);
    const created: Centre = { ...payload, id: Date.now() };
    const next = [created, ...list];
    saveLocalList(CENTRES_STORAGE_KEY, next);
    return next;
  }
  await apiFetch<Centre>("/admin/centres", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return fetchCentres();
}

export async function toggleCentreVerified(id: number): Promise<Centre[]> {
  if (!isBackendConfigured) {
    const list = loadLocalList<Centre>(CENTRES_STORAGE_KEY).map((c) =>
      c.id === id ? { ...c, verified: !c.verified } : c
    );
    saveLocalList(CENTRES_STORAGE_KEY, list);
    return list;
  }
  await apiFetch<Centre>(`/admin/centres/${id}/toggle-verified`, { method: "PATCH" });
  return fetchCentres();
}

export async function deleteCentre(id: number): Promise<Centre[]> {
  if (!isBackendConfigured) {
    const list = loadLocalList<Centre>(CENTRES_STORAGE_KEY).filter((c) => c.id !== id);
    saveLocalList(CENTRES_STORAGE_KEY, list);
    return list;
  }
  await apiFetch<void>(`/admin/centres/${id}`, { method: "DELETE" });
  return fetchCentres();
}

// ---------- E-WASTE BINS ----------

export async function fetchBins(): Promise<EwasteBin[]> {
  if (!isBackendConfigured) return loadLocalList<EwasteBin>(BINS_STORAGE_KEY);
  return apiFetch<EwasteBin[]>("/bins");
}

export type CreateBinInput = {
  name: string;
  wardName: string;
  address: string;
  lat: number;
  lng: number;
  fill: number;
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
      lastUpdated: now,
      updatedBy: getStoredUser()?.fullName || "Admin",
    };
    const next = [created, ...list];
    saveLocalList(BINS_STORAGE_KEY, next);
    return next;
  }
  await apiFetch<EwasteBin>("/bins", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return fetchBins();
}

export async function updateBin(
  id: number,
  patch: Partial<Omit<EwasteBin, "id">>
): Promise<EwasteBin[]> {
  const now = new Date().toISOString();
  if (!isBackendConfigured) {
    const list = loadLocalList<EwasteBin>(BINS_STORAGE_KEY).map((b) => {
      if (b.id !== id) return b;
      const nextFill = patch.fill ?? b.fill;
      const autoStatus: BinStatus =
        patch.status ??
        (nextFill >= 80
          ? "needs_pickup"
          : b.status === "maintenance"
            ? "maintenance"
            : "active");
      return {
        ...b,
        ...patch,
        fill: nextFill,
        status: autoStatus,
        lastUpdated: now,
        updatedBy: patch.updatedBy || getStoredUser()?.fullName || "Admin",
      };
    });
    saveLocalList(BINS_STORAGE_KEY, list);
    return list;
  }
  await apiFetch<EwasteBin>(`/bins/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  return fetchBins();
}

export async function deleteBin(id: number): Promise<EwasteBin[]> {
  if (!isBackendConfigured) {
    const list = loadLocalList<EwasteBin>(BINS_STORAGE_KEY).filter((b) => b.id !== id);
    saveLocalList(BINS_STORAGE_KEY, list);
    return list;
  }
  await apiFetch<void>(`/bins/${id}`, { method: "DELETE" });
  return fetchBins();
}

// ---------- STATS & LEADERBOARD ----------

export async function fetchStats(): Promise<Stats> {
  if (!isBackendConfigured) {
    const currentWards = loadLocalList<Ward>(WARDS_STORAGE_KEY);
    const currentBins = loadLocalList<EwasteBin>(BINS_STORAGE_KEY);
    const currentCentres = loadLocalList<Centre>(CENTRES_STORAGE_KEY);
    const currentPickups = loadLocalList<PickupBooking>(PICKUPS_STORAGE_KEY);
    return {
      wards: currentWards.length,
      bins: currentBins.length,
      centres: currentCentres.length,
      completedPickups: currentPickups.filter((p) => p.status === "completed").length,
    };
  }
  return apiFetch<Stats>("/stats");
}

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
  if (!isBackendConfigured) {
    return loadAccounts()
      .filter((a) => a.role === "RESIDENT")
      .sort((a, b) => b.points - a.points)
      .slice(0, 10)
      .map((a) => ({
        resident: a.fullName,
        ward: a.wardName || "Bengaluru",
        points: a.points,
      }));
  }
  return apiFetch<LeaderboardEntry[]>("/rewards/leaderboard");
}

// ---------- REPORTS ----------

export async function fetchReports(): Promise<BinReport[]> {
  if (!isBackendConfigured) return loadLocalList<BinReport>(REPORTS_STORAGE_KEY);
  return apiFetch<BinReport[]>("/admin/reports");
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
    const binId = rawBinId ? Number(rawBinId) : null;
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
    saveLocalList(REPORTS_STORAGE_KEY, [created, ...existing]);

    if (binId) {
      const binsList = loadLocalList<EwasteBin>(BINS_STORAGE_KEY).map((b) =>
        b.id === binId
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

    incrementAccountActivity(currentUser?.email, 1, 0);
    return "Report submitted and saved. It is now visible to the Admin team.";
  }

  const res = await apiFetch<{ message?: string }>("/reports", {
    method: "POST",
    body: formData,
  });
  return res.message || "Report submitted. Thank you for helping the community.";
}

export async function updateReportStatus(
  reportId: number,
  reviewStatus: BinReport["reviewStatus"],
  applyToBin = false
): Promise<BinReport[]> {
  if (!isBackendConfigured) {
    const reports = loadLocalList<BinReport>(REPORTS_STORAGE_KEY);
    const target = reports.find((r) => r.id === reportId);
    const wasAlreadyVerified = target?.reviewStatus === "verified";

    const next = reports.map((r) => (r.id === reportId ? { ...r, reviewStatus } : r));
    saveLocalList(REPORTS_STORAGE_KEY, next);

    if (reviewStatus === "verified" && !wasAlreadyVerified) {
      awardPointsToEmail(target?.reporterEmail, 50);
    }

    if (applyToBin && target?.binId) {
      await updateBin(target.binId, {
        fill: target.reportedFill,
        status: target.reportedFill >= 80 ? "needs_pickup" : "active",
        updatedBy: "Admin (verified report)",
      });
    }
    return next;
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
  wardName: string;
  wasteCategory: string;
  preferredDate: string;
  notes: string;
};

export async function fetchPickups(): Promise<PickupBooking[]> {
  if (!isBackendConfigured) return loadLocalList<PickupBooking>(PICKUPS_STORAGE_KEY);
  return apiFetch<PickupBooking[]>("/admin/pickups");
}

export async function submitPickupRequest(payload: PickupPayload): Promise<string> {
  const currentUser = getStoredUser();
  if (!isBackendConfigured) {
    const existing = loadLocalList<PickupBooking>(PICKUPS_STORAGE_KEY);
    const created: PickupBooking = {
      id: Date.now(),
      ...payload,
      userEmail: currentUser?.email,
      status: "pending",
      createdAt: new Date().toISOString(),
    };
    saveLocalList(PICKUPS_STORAGE_KEY, [created, ...existing]);
    incrementAccountActivity(currentUser?.email, 0, 1);
    return "Pickup request saved. Track your booking status on your dashboard.";
  }

  const res = await apiFetch<{ message?: string }>("/pickups", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...payload, userEmail: currentUser?.email }),
  });
  return res.message || "Pickup request submitted. The collection team will contact you.";
}

export async function updatePickupStatus(
  pickupId: number,
  status: PickupStatus
): Promise<PickupBooking[]> {
  if (!isBackendConfigured) {
    const pickups = loadLocalList<PickupBooking>(PICKUPS_STORAGE_KEY);
    const target = pickups.find((p) => p.id === pickupId);
    const wasCompleted = target?.status === "completed";

    const next = pickups.map((p) => (p.id === pickupId ? { ...p, status } : p));
    saveLocalList(PICKUPS_STORAGE_KEY, next);

    if (status === "completed" && !wasCompleted) {
      awardPointsToEmail(target?.userEmail, 100);
    }
    return next;
  }
  await apiFetch<PickupBooking>(`/admin/pickups/${pickupId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
  return fetchPickups();
}

// ---------- AUTHENTICATION & ADMIN SETUP ----------

export async function hasAdminAccount(): Promise<boolean> {
  if (!isBackendConfigured) {
    return loadAccounts().some((a) => a.role === "ADMIN");
  }
  try {
    const res = await apiFetch<{ exists: boolean }>("/auth/admin-exists");
    return res.exists;
  } catch {
    return true;
  }
}

export async function setupFirstAdmin(
  fullName: string,
  email: string,
  password: string,
  wardName = "Bengaluru Central"
): Promise<AuthResponse> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!isBackendConfigured) {
    const accounts = loadAccounts();
    if (accounts.some((a) => a.role === "ADMIN")) {
      throw new Error("An admin account already exists. Please sign in.");
    }
    if (accounts.some((a) => a.email.toLowerCase() === normalizedEmail)) {
      throw new Error("An account with this email already exists.");
    }
    const created: AccountRecord = {
      id: Date.now(),
      fullName: fullName.trim(),
      email: normalizedEmail,
      password,
      wardName,
      points: 0,
      role: "ADMIN",
      reportsCount: 0,
      pickupsCount: 0,
    };
    saveAccounts([...accounts, created]);
    const auth: AuthResponse = {
      token: `token-${created.id}-${Date.now()}`,
      user: {
        id: created.id,
        fullName: created.fullName,
        email: created.email,
        wardName: created.wardName,
        points: 0,
        role: "ADMIN",
        reportsCount: 0,
        pickupsCount: 0,
      },
    };
    saveSession(auth, true);
    return auth;
  }
  const auth = await apiFetch<AuthResponse>("/auth/setup-admin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fullName, email: normalizedEmail, password, wardName }),
  });
  saveSession(auth, true);
  return auth;
}

export async function loginResident(
  email: string,
  password: string,
  rememberMe = true
): Promise<AuthResponse> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!isBackendConfigured) {
    const accounts = loadAccounts();
    const match = accounts.find((a) => a.email.toLowerCase() === normalizedEmail);
    if (!match || match.password !== password) {
      throw new Error("Invalid email or password.");
    }
    const auth: AuthResponse = {
      token: `token-${match.id}-${Date.now()}`,
      user: {
        id: match.id,
        fullName: match.fullName,
        email: match.email,
        wardName: match.wardName,
        points: match.points,
        role: match.role,
        reportsCount: match.reportsCount,
        pickupsCount: match.pickupsCount,
      },
    };
    saveSession(auth, rememberMe);
    return auth;
  }
  const auth = await apiFetch<AuthResponse>("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: normalizedEmail, password }),
  });
  saveSession(auth, rememberMe);
  return auth;
}

export async function registerResident(
  fullName: string,
  email: string,
  password: string,
  wardName = ""
): Promise<AuthResponse> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!isBackendConfigured) {
    const accounts = loadAccounts();
    if (accounts.some((a) => a.email.toLowerCase() === normalizedEmail)) {
      throw new Error("An account with this email already exists.");
    }
    const created: AccountRecord = {
      id: Date.now(),
      fullName: fullName.trim(),
      email: normalizedEmail,
      password,
      wardName: wardName.trim() || "Bengaluru",
      points: 0,
      role: "RESIDENT",
      reportsCount: 0,
      pickupsCount: 0,
    };
    saveAccounts([...accounts, created]);
    const auth: AuthResponse = {
      token: `token-${created.id}-${Date.now()}`,
      user: {
        id: created.id,
        fullName: created.fullName,
        email: created.email,
        wardName: created.wardName,
        points: 0,
        role: "RESIDENT",
        reportsCount: 0,
        pickupsCount: 0,
      },
    };
    saveSession(auth, true);
    return auth;
  }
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
  saveSession(auth, true);
  return auth;
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  if (!getToken()) return null;
  if (!isBackendConfigured) return getStoredUser();
  try {
    const user = await apiFetch<AuthUser>("/auth/me");
    const storage = localStorage.getItem(TOKEN_KEY) ? localStorage : sessionStorage;
    storage.setItem(USER_KEY, JSON.stringify(user));
    return user;
  } catch {
    return getStoredUser();
  }
}
