import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL =
  (import.meta.env.NEXT_PUBLIC_SUPABASE_URL as string | undefined)?.trim() ||
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ||
  "";

const SUPABASE_ANON_KEY =
  (import.meta.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  (import.meta.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY as string | undefined)?.trim() ||
  "";

let cachedClient: SupabaseClient | null = null;

export function getSupabaseConfig(): { url: string; anonKey: string; configured: boolean } {
  return {
    url: SUPABASE_URL,
    anonKey: SUPABASE_ANON_KEY,
    configured: Boolean(SUPABASE_URL && SUPABASE_ANON_KEY),
  };
}

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

export function getCookieOptions() {
  const isBrowser = typeof window !== "undefined";
  const isHttps = isBrowser && window.location.protocol === "https:";
  const inIframe = isBrowser && window.self !== window.top;
  return {
    path: "/",
    // Inside HTTPS iframes (e.g. preview frames), SameSite=None + Secure is required so PKCE cookies persist.
    // On plain HTTP localhost, SameSite=Lax + Secure=false allows cookies to work normally.
    sameSite: (isHttps && inIframe ? "none" : "lax") as "none" | "lax",
    secure: isHttps,
  };
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        flowType: "pkce",
        detectSessionInUrl: true,
        autoRefreshToken: true,
      },
      cookieOptions: getCookieOptions(),
      isSingleton: true,
    });
  }
  return cachedClient;
}

/**
 * Removes any legacy plaintext/localStorage auth artifacts so tokens or passwords
 * are never stored in localStorage.
 */
export function purgeLegacyLocalAuthStorage(): void {
  if (typeof window === "undefined") return;
  const legacyKeys = ["ecoward_token", "ecoward_user", "ecoward_accounts_v2"];
  for (const key of legacyKeys) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore storage errors
    }
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // ignore storage errors
    }
  }
}
