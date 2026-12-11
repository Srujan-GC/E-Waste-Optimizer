#!/usr/bin/env node
/**
 * Cross-platform Prisma CLI Wrapper for Neon & Standalone PostgreSQL
 *
 * Ensures Prisma CLI commands (`migrate deploy`, `migrate status`, `validate`, `generate`)
 * load environment variables with precedence: shell > `.env.local` > `.env`.
 * Empty lines in `.env.local` never overwrite non-empty values in `.env` or shell.
 *
 * For Neon PostgreSQL: if `DIRECT_URL` or `DATABASE_URL_UNPOOLED` is provided,
 * migration/introspection commands automatically use the direct connection string
 * while keeping `url = env("DATABASE_URL")` in `prisma/schema.prisma`.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

function loadProjectEnv() {
  const initialKeys = new Set(
    Object.entries(process.env)
      .filter(([, value]) => typeof value === "string" && value.trim().length > 0)
      .map(([key]) => key)
  );

  for (const filename of [".env", ".env.local"]) {
    const filePath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(filePath)) continue;
    for (const rawLine of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const cleaned = line.startsWith("export ") ? line.slice(7).trim() : line;
      const eq = cleaned.indexOf("=");
      if (eq <= 0) continue;
      const key = cleaned.slice(0, eq).trim();
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) || initialKeys.has(key)) continue;
      let val = cleaned.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (val !== "") {
        process.env[key] = val;
      }
    }
  }
}

loadProjectEnv();

const args = process.argv.slice(2);
if (args.length === 0) {
  console.error("Usage: node scripts/prisma-cli.mjs <prisma-subcommand> [...args]");
  process.exit(1);
}

const isSchemaCommand = args[0] === "migrate" || args[0] === "db";
if (isSchemaCommand) {
  const directOverride = (
    process.env.DIRECT_URL ||
    process.env.DATABASE_URL_UNPOOLED ||
    ""
  ).trim();
  if (directOverride) {
    process.env.DATABASE_URL = directOverride;
  } else {
    const currentUrl = (process.env.DATABASE_URL || "").trim();
    if (currentUrl.includes("neon.tech") && currentUrl.includes("-pooler.")) {
      console.warn(
        "[prisma-cli] Pooled Neon hostname (-pooler) detected in DATABASE_URL. " +
          "If `migrate deploy` cannot acquire an advisory lock, use your Neon direct connection string or set DATABASE_URL_UNPOOLED."
      );
    }
  }
}

if (args[0] === "migrate" && (!process.env.DATABASE_URL || !process.env.DATABASE_URL.trim())) {
  console.error(
    "[prisma-cli] DATABASE_URL is not configured in .env.local or .env. Set your Neon PostgreSQL connection string first."
  );
  process.exit(1);
}

const prismaEntry = path.resolve(process.cwd(), "node_modules", "prisma", "build", "index.js");
if (!fs.existsSync(prismaEntry)) {
  console.error("[prisma-cli] Local Prisma CLI entry not found. Run `npm install` first.");
  process.exit(1);
}

const result = spawnSync(process.execPath, [prismaEntry, ...args], {
  stdio: "inherit",
  env: process.env,
});

process.exit(result.status ?? 1);
