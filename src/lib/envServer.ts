import fs from "node:fs";
import path from "node:path";
import { validateDatabaseEnv, validateGoogleOAuthEnv } from "./authRules.ts";

let envLoaded = false;

/**
 * Loads `.env` and `.env.local` for Express / CLI / Prisma Node scripts.
 * Precedence: shell environment > `.env.local` > `.env`.
 * Empty values never clobber non-empty variables from lower-precedence files.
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
        if (value !== "") {
          process.env[key] = value;
        } else if (process.env[key] === undefined) {
          process.env[key] = "";
        }
      }
    } catch {
      // Ignore unreadable env files safely
    }
  }
}

export function getDatabaseConfigStatus() {
  ensureServerEnvLoaded();
  return validateDatabaseEnv(process.env.DATABASE_URL);
}

export function getGoogleOAuthConfigStatus() {
  ensureServerEnvLoaded();
  return validateGoogleOAuthEnv(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET
  );
}
