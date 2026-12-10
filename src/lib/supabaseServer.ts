import { createServerClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Request, Response } from "express";

function readServerSupabaseEnv() {
  const url = (
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    ""
  ).trim();
  const anonKey = (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY ||
    ""
  ).trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  return { url, anonKey, serviceRoleKey };
}

export function isServerSupabaseConfigured(): boolean {
  const { url, anonKey } = readServerSupabaseEnv();
  return Boolean(url && anonKey);
}

export function isServiceRoleConfigured(): boolean {
  const { url, serviceRoleKey } = readServerSupabaseEnv();
  return Boolean(url && serviceRoleKey);
}

export function createSupabaseRequestClient(req: Request, res: Response): SupabaseClient | null {
  const { url, anonKey } = readServerSupabaseEnv();
  if (!url || !anonKey) return null;

  const isHttps =
    req.protocol === "https" ||
    req.get("x-forwarded-proto") === "https";

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return parseCookieHeader(req.headers.cookie ?? "").map((cookie) => ({
          name: cookie.name,
          value: cookie.value ?? "",
        }));
      },
      setAll(cookiesToSet) {
        const serialized = cookiesToSet.map(({ name, value, options }) =>
          serializeCookieHeader(name, value, {
            ...options,
            path: "/",
            httpOnly: options?.httpOnly ?? true,
            secure: isHttps,
            sameSite: isHttps ? "none" : "lax",
          })
        );
        if (serialized.length > 0) {
          res.append("Set-Cookie", serialized);
        }
      },
    },
  });
}

export function createSupabaseServiceClient(): SupabaseClient | null {
  const { url, serviceRoleKey } = readServerSupabaseEnv();
  if (!url || !serviceRoleKey) return null;
  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
