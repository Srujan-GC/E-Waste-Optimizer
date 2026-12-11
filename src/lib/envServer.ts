import fs from "node:fs";
import path from "node:path";

let envLoaded = false;

/**
 * Loads `.env` and `.env.local` for Express / CLI / Prisma Node scripts.
 * Existing shell environment variables take precedence; `.env.local` overrides `.env`.
 */
export function ensureServerEnvLoaded(): void {
  if (envLoaded) return;
  envLoaded = true;

  const initialKeys = new Set(
    Object.entries(process.env)
      .filter(([, value]) => typeof value === "string" && value.trim().length > 0)
      .map(([key]) => key)
  );

  for (const filename of [".env", ".env.local"]) {
    const filePath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(filePath)) continue;
    try {
      const content = fs.readFileSync(filePath, "utf8");
      for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith("#")) continue;
        const cleaned = line.startsWith("export ") ? line.slice(7).trim() : line;
        const eqIdx = cleaned.indexOf("=");
        if (eqIdx <= 0) continue;
        const key = cleaned.slice(0, eqIdx).trim();
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) || initialKeys.has(key)) continue;
        let value = cleaned.slice(eqIdx + 1).trim();
        if (
          (value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))
        ) {
          value = value.slice(1, -1);
        }
        process.env[key] = value;
      }
    } catch {
      // Ignore unreadable env files safely
    }
  }
}

export function getDatabaseConfigStatus() {
  ensureServerEnvLoaded();
  const raw = (process.env.DATABASE_URL || "").trim();
  if (!raw) {
    return {
      configured: false,
      status: "missing" as const,
      message: "DATABASE_URL is not configured in .env.local.",
    };
  }
  const lower = raw.toLowerCase();
  if (
    lower.includes("your_password") ||
    lower.includes("<password>") ||
    lower.includes("placeholder")
  ) {
    return {
      configured: false,
      status: "placeholder" as const,
      message: "Replace placeholder credentials in DATABASE_URL before connecting.",
    };
  }
  if (!/^postgres(ql)?:\/\//i.test(raw)) {
    return {
      configured: false,
      status: "invalid_url" as const,
      message: "DATABASE_URL must begin with postgresql:// or postgres://.",
    };
  }
  return {
    configured: true,
    status: "ready" as const,
    message: "PostgreSQL DATABASE_URL configured.",
  };
}

export function getGoogleOAuthConfigStatus() {
  ensureServerEnvLoaded();
  const clientId = (process.env.GOOGLE_CLIENT_ID || "").trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || "").trim();
  if (!clientId || !clientSecret) {
    return {
      configured: false,
      status: "missing" as const,
      message:
        "Google OAuth credentials (GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET) are not configured yet in .env.local.",
    };
  }
  if (
    clientId.toLowerCase().includes("your_") ||
    clientSecret.toLowerCase().includes("your_")
  ) {
    return {
      configured: false,
      status: "placeholder" as const,
      message:
        "Replace placeholder GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET values in .env.local.",
    };
  }
  return {
    configured: true,
    status: "ready" as const,
    message: "Google OAuth 2.0 configured.",
  };
}
