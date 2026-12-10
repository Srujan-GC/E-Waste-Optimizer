import path from "node:path";
import express, { type Request, type Response } from "express";
import { parseCookieHeader } from "@supabase/ssr";
import {
  createSupabaseRequestClient,
  createSupabaseServiceClient,
  isServerSupabaseConfigured,
  isServiceRoleConfigured,
} from "./src/lib/supabaseServer.ts";

const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION = process.env.NODE_ENV === "production";

function isTrustedOrigin(req: Request): boolean {
  const origin = req.get("origin");
  if (!origin) return true;
  const host = req.get("x-forwarded-host") || req.get("host");
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

async function resolveAuthenticatedUser(req: Request, res: Response) {
  const supabase = createSupabaseRequestClient(req, res);
  if (!supabase) {
    return { configured: false, supabase: null, user: null, profile: null };
  }

  const authHeader = req.get("authorization");
  const bearerToken =
    authHeader && authHeader.toLowerCase().startsWith("bearer ")
      ? authHeader.slice(7).trim()
      : "";

  const userResult = bearerToken
    ? await supabase.auth.getUser(bearerToken)
    : await supabase.auth.getUser();

  const authUser = userResult.data.user ?? null;
  if (!authUser) {
    return { configured: true, supabase, user: null, profile: null };
  }

  const reader = createSupabaseServiceClient() ?? supabase;
  const { data: profile } = await reader
    .from("profiles")
    .select("*")
    .eq("id", authUser.id)
    .maybeSingle();

  return { configured: true, supabase, user: authUser, profile };
}

async function createServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "1mb" }));

  // Basic origin CSRF check on mutating API calls
  app.use("/api", (req, res, next) => {
    if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method) && !isTrustedOrigin(req)) {
      res.status(403).json({ error: "Origin mismatch rejected." });
      return;
    }
    next();
  });

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      supabaseConfigured: isServerSupabaseConfigured(),
      serviceRoleConfigured: isServiceRoleConfigured(),
    });
  });

  app.get("/api/auth/me", async (req, res) => {
    try {
      const resolved = await resolveAuthenticatedUser(req, res);
      if (!resolved.configured) {
        res.status(503).json({ error: "Supabase credentials are not configured on the server." });
        return;
      }
      if (!resolved.user) {
        res.status(401).json({ error: "Not authenticated." });
        return;
      }
      const role =
        typeof resolved.profile?.role === "string" &&
        resolved.profile.role.toUpperCase() === "ADMIN"
          ? "ADMIN"
          : "RESIDENT";
      res.json({
        user: {
          id: resolved.user.id,
          email: resolved.user.email,
          role,
          profile: resolved.profile,
        },
      });
    } catch {
      res.status(500).json({ error: "Failed to verify current session." });
    }
  });

  app.get("/api/admin/status", async (req, res) => {
    try {
      const resolved = await resolveAuthenticatedUser(req, res);
      if (!resolved.configured) {
        res.status(503).json({ error: "Supabase credentials are not configured." });
        return;
      }
      if (!resolved.user) {
        res.status(401).json({ error: "Authentication required." });
        return;
      }
      const role =
        typeof resolved.profile?.role === "string" &&
        resolved.profile.role.toUpperCase() === "ADMIN"
          ? "ADMIN"
          : "RESIDENT";
      if (role !== "ADMIN") {
        res.status(403).json({ error: "Administrator privileges required." });
        return;
      }
      res.json({ authorized: true, role: "ADMIN", userId: resolved.user.id });
    } catch {
      res.status(500).json({ error: "Failed to check administrator authorization." });
    }
  });

  app.post("/api/auth/logout", async (req, res) => {
    try {
      const supabase = createSupabaseRequestClient(req, res);
      if (supabase) {
        await supabase.auth.signOut({ scope: "local" });
      }
      const cookies = parseCookieHeader(req.headers.cookie ?? "");
      for (const c of cookies) {
        if (c.name.startsWith("sb-")) {
          res.clearCookie(c.name, { path: "/" });
        }
      }
      res.json({ signedOut: true });
    } catch {
      res.status(500).json({ error: "Failed to clear server session." });
    }
  });

  app.post("/api/account/delete", async (req, res) => {
    try {
      const confirmation =
        typeof req.body?.confirmation === "string" ? req.body.confirmation.trim() : "";
      if (confirmation !== "DELETE MY ACCOUNT") {
        res.status(400).json({ error: 'Type "DELETE MY ACCOUNT" to confirm account deletion.' });
        return;
      }

      const resolved = await resolveAuthenticatedUser(req, res);
      if (!resolved.configured) {
        res.status(503).json({ error: "Supabase is not configured on the server." });
        return;
      }
      if (!resolved.user) {
        res.status(401).json({ error: "Sign in before deleting your account." });
        return;
      }

      const serviceClient = createSupabaseServiceClient();
      if (!serviceClient) {
        res.status(503).json({
          error:
            "Account deletion requires SUPABASE_SERVICE_ROLE_KEY to be set in server environment variables.",
        });
        return;
      }

      const userId = resolved.user.id;
      const { error: deleteErr } = await serviceClient.auth.admin.deleteUser(userId);
      if (deleteErr) {
        res.status(500).json({ error: deleteErr.message || "Could not delete account." });
        return;
      }

      const cookies = parseCookieHeader(req.headers.cookie ?? "");
      for (const c of cookies) {
        if (c.name.startsWith("sb-")) {
          res.clearCookie(c.name, { path: "/" });
        }
      }

      res.json({ deleted: true });
    } catch {
      res.status(500).json({ error: "Failed to delete account." });
    }
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(import.meta.dirname, "dist");
    app.use(express.static(distDir));
    app.get("*splat", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`E-Waste Finder server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
