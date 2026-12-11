#!/usr/bin/env node
/**
 * Database Export & Pre-Migration Backup Script (Node.js)
 * Creates a timestamped backup under backups/<timestamp>/ containing:
 *   - Raw pg_dump SQL dump (when pg_dump + DATABASE_URL are available)
 *   - Normalized JSON snapshot of all PostgreSQL tables (or public/data/*.json fallback)
 *   - Export manifest with exact source record counts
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
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (val !== "") process.env[key] = val;
    }
  }
}

async function main() {
  loadProjectEnv();
  const root = process.cwd();
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupDir = path.join(root, "backups", `export-${timestamp}`);
  fs.mkdirSync(backupDir, { recursive: true });

  const dbUrl = (process.env.DATABASE_URL || "").trim();
  const manifest = {
    exportedAt: new Date().toISOString(),
    sourceMode: dbUrl ? "postgresql" : "public_data_json",
    pgDumpCreated: false,
    counts: {},
  };

  if (dbUrl) {
    const dumpPath = path.join(backupDir, "postgres-backup.sql");
    const res = spawnSync("pg_dump", ["--no-owner", "--no-privileges", "-f", dumpPath, dbUrl], {
      encoding: "utf8",
    });
    if (res.status === 0 && fs.existsSync(dumpPath)) {
      manifest.pgDumpCreated = true;
      console.log(`[db:export] pg_dump saved to ${path.relative(root, dumpPath)}`);
    } else {
      console.log("[db:export] pg_dump not available or unreachable; exporting Prisma/JSON snapshot.");
    }

    try {
      const { PrismaClient } = await import("@prisma/client");
      const prisma = new PrismaClient();
      const tables = {
        users: await prisma.user.findMany({
          select: {
            id: true,
            name: true,
            email: true,
            emailVerified: true,
            image: true,
            phoneNumber: true,
            role: true,
            corporation: true,
            wardNumber: true,
            wardName: true,
            ecoPoints: true,
            provider: true,
            createdAt: true,
            updatedAt: true,
          },
        }),
        corporations: await prisma.corporation.findMany(),
        wards: await prisma.ward.findMany(),
        ewaste_bins: await prisma.ewasteBin.findMany(),
        bin_fill_readings: await prisma.binFillReading.findMany(),
        collection_centres: await prisma.collectionCentre.findMany(),
        authorized_recyclers: await prisma.authorizedRecycler.findMany(),
        dwcc_centres: await prisma.dwccCentre.findMany(),
        proposed_collection_points: await prisma.proposedCollectionPoint.findMany(),
        location_sources: await prisma.locationSource.findMany(),
        data_import_logs: await prisma.dataImportLog.findMany(),
        pickup_requests: await prisma.pickupRequest.findMany(),
        bin_reports: await prisma.binReport.findMany(),
        rewards: await prisma.rewardCatalog.findMany(),
        user_rewards: await prisma.userReward.findMany(),
        reward_transactions: await prisma.rewardTransaction.findMany(),
        admin_audit_logs: await prisma.adminAuditLog.findMany(),
      };
      for (const [name, rows] of Object.entries(tables)) {
        fs.writeFileSync(path.join(backupDir, `${name}.json`), JSON.stringify(rows, null, 2));
        manifest.counts[name] = rows.length;
      }
      await prisma.$disconnect();
    } catch {
      console.log("[db:export] PostgreSQL snapshot skipped; falling back to public/data/*.json export.");
    }
  }

  if (Object.keys(manifest.counts).length === 0) {
    const publicDir = path.join(root, "public", "data");
    const jsonMap = [
      ["wards", "gba-wards-2025.json"],
      ["ewaste_bins", "real-ewaste-bins.json"],
      ["bin_fill_readings", "bin-fill-readings.json"],
      ["collection_centres", "kspcb-collection-centres.json"],
      ["authorized_recyclers", "cpcb-recyclers-ka.json"],
      ["dwcc_centres", "dwcc-centres.json"],
      ["proposed_collection_points", "proposed-collection-points.json"],
      ["location_sources", "location-sources.json"],
      ["data_import_logs", "import-audit.json"],
    ];
    for (const [key, filename] of jsonMap) {
      const src = path.join(publicDir, filename);
      if (fs.existsSync(src)) {
        const parsed = JSON.parse(fs.readFileSync(src, "utf8"));
        fs.copyFileSync(src, path.join(backupDir, filename));
        manifest.counts[key] = Array.isArray(parsed) ? parsed.length : 0;
      }
    }
  }

  fs.writeFileSync(path.join(backupDir, "manifest.json"), JSON.stringify(manifest, null, 2));
  console.log(`[db:export] Backup complete: ${path.relative(root, backupDir)}`);
  console.log("[db:export] Counts:", JSON.stringify(manifest.counts));
}

main().catch((err) => {
  console.error("[db:export] Failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
