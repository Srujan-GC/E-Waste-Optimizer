import { centres, stats, wards, type Centre, type Ward } from "@/lib/data";

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.trim().replace(/\/$/, "") || "";
const isBackendConfigured = Boolean(API_BASE);
const TOKEN_KEY = "ecoward_token";
const USER_KEY = "ecoward_user";

export type Stats = {
  wards: number;
  bins: number;
  centres: number;
  recycled: number;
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
  reportsCount?: number;
  pickupsCount?: number;
};

export type AuthResponse = {
  token: string;
  user: AuthUser;
};

export const fallbackLeaderboard: LeaderboardEntry[] = [
  { resident: "Aarav K.", ward: "Jayanagar", points: 1280 },
  { resident: "Meera S.", ward: "Indiranagar", points: 1120 },
  { resident: "Rohan P.", ward: "Koramangala", points: 940 },
  { resident: "Ananya R.", ward: "Whitefield", points: 820 },
  { resident: "You", ward: "Your ward", points: 150 },
];

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser(): AuthUser | null {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function saveSession(auth: AuthResponse): void {
  localStorage.setItem(TOKEN_KEY, auth.token);
  localStorage.setItem(USER_KEY, JSON.stringify(auth.user));
}

export function clearSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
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
      // keep default status message
    }
    throw new Error(message);
  }
  return (await response.json()) as T;
}

export async function fetchWards(): Promise<Ward[]> {
  if (!isBackendConfigured) return wards;
  try {
    return await apiFetch<Ward[]>("/wards");
  } catch {
    return wards;
  }
}

export async function fetchCentres(): Promise<Centre[]> {
  if (!isBackendConfigured) return centres;
  try {
    return await apiFetch<Centre[]>("/centres");
  } catch {
    return centres;
  }
}

export async function fetchStats(): Promise<Stats> {
  if (!isBackendConfigured) return stats;
  try {
    return await apiFetch<Stats>("/stats");
  } catch {
    return stats;
  }
}

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
  if (!isBackendConfigured) return fallbackLeaderboard;
  try {
    return await apiFetch<LeaderboardEntry[]>("/rewards/leaderboard");
  } catch {
    return fallbackLeaderboard;
  }
}

export async function submitBinReport(formData: FormData): Promise<string> {
  if (!isBackendConfigured) {
    return "Demo mode: report validated locally but not saved. Configure VITE_API_URL and start the Spring Boot backend to persist reports.";
  }
  try {
    const res = await apiFetch<{ message?: string }>("/reports", {
      method: "POST",
      body: formData,
    });
    return res.message || "Report submitted. Thank you for helping the community.";
  } catch (err) {
    if (err instanceof TypeError) {
      return "Demo mode: report validated locally but not saved. Start the Spring Boot backend on port 8080 to persist reports.";
    }
    return err instanceof Error ? err.message : "Could not submit report.";
  }
}

export type PickupPayload = {
  residentName: string;
  phone: string;
  address: string;
  wardName: string;
  wasteCategory: string;
  preferredDate: string;
  notes: string;
};

export async function submitPickupRequest(payload: PickupPayload): Promise<string> {
  if (!isBackendConfigured) {
    return "Demo mode: request checked but not saved. Configure VITE_API_URL and start the Spring Boot backend to store bookings.";
  }
  try {
    const res = await apiFetch<{ message?: string }>("/pickups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return res.message || "Pickup request submitted. The collection team will contact you.";
  } catch (err) {
    if (err instanceof TypeError) {
      return "Demo mode: request checked but not saved. Start the Spring Boot backend on port 8080 to store bookings.";
    }
    return err instanceof Error ? err.message : "Could not submit pickup request.";
  }
}

export async function loginResident(email: string, password: string): Promise<AuthResponse> {
  if (!isBackendConfigured) {
    throw new Error(
      "Demo mode: Spring Boot backend URL (VITE_API_URL) is not configured."
    );
  }
  try {
    const auth = await apiFetch<AuthResponse>("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    saveSession(auth);
    return auth;
  } catch (err) {
    if (err instanceof TypeError) {
      throw new Error(
        "Spring Boot backend is unreachable on port 8080. Start the backend server to sign in.",
        { cause: err }
      );
    }
    throw err;
  }
}

export async function registerResident(
  fullName: string,
  email: string,
  password: string
): Promise<AuthResponse> {
  if (!isBackendConfigured) {
    throw new Error(
      "Demo mode: Spring Boot backend URL (VITE_API_URL) is not configured."
    );
  }
  try {
    const auth = await apiFetch<AuthResponse>("/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fullName, email, password }),
    });
    saveSession(auth);
    return auth;
  } catch (err) {
    if (err instanceof TypeError) {
      throw new Error(
        "Spring Boot backend is unreachable on port 8080. Start the backend server to register.",
        { cause: err }
      );
    }
    throw err;
  }
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  if (!getToken()) return null;
  if (!isBackendConfigured) return getStoredUser();
  try {
    const user = await apiFetch<AuthUser>("/auth/me");
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    return user;
  } catch {
    return getStoredUser();
  }
}
