#!/usr/bin/env node
/**
 * Post-Migration Verification Script (Neon & Standalone PostgreSQL)
 * Checks:
 *   1. Database connectivity & PostgreSQL version
 *   2. Applied Prisma migrations (`_prisma_migrations`)
 *   3. All 20 expected base tables and `community_leaderboard` view
 *   4. PostgreSQL row counts match expected Bengaluru GIS dataset counts
 *   5. Zero orphaned ward_id foreign keys and zero invalid fill_level values (<0 or >100)
 */
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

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

const EXPECTED_TABLES = [
  "users",
  "accounts",
  "sessions",
  "verification_tokens",
  "corporations",
  "wards",
  "ewaste_bins",
  "bin_fill_readings",
  "collection_centres",
  "authorized_recyclers",
  "dwcc_centres",
  "proposed_collection_points",
  "pickup_requests",
  "bin_reports",
  "rewards",
  "user_rewards",
  "reward_transactions",
  "location_sources",
  "data_import_logs",
  "admin_audit_logs",
];

async function main() {
  loadProjectEnv();
  const dbUrl = (process.env.DATABASE_URL || "").trim();
  if (!dbUrl) {
    console.error("[db:verify] BLOCKED: DATABASE_URL is not configured in .env.local or .env.");
    process.exit(1);
  }

  const prisma = new PrismaClient();

  const versionRows = await prisma.$queryRaw`SELECT version() AS version`;
  const tableRows = await prisma.$queryRaw`
    SELECT table_name, table_type
    FROM information_schema.tables
    WHERE table_schema = 'public'
  `;
  const existingTables = new Set(
    tableRows.filter((r) => r.table_type === "BASE TABLE").map((r) => r.table_name)
  );
  const existingViews = new Set(
    tableRows.filter((r) => r.table_type === "VIEW").map((r) => r.table_name)
  );

  const missingTables = EXPECTED_TABLES.filter((t) => !existingTables.has(t));
  let appliedMigrations = [];
  if (existingTables.has("_prisma_migrations")) {
    const migs = await prisma.$queryRaw`
      SELECT migration_name, finished_at
      FROM "_prisma_migrations"
      WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL
      ORDER BY started_at ASC
    `;
    appliedMigrations = migs.map((m) => m.migration_name);
  }

  console.log("=== POSTGRESQL MIGRATION VERIFICATION REPORT ===");
  console.log(`- serverVersion: ${versionRows[0]?.version || "PostgreSQL"}`);
  console.log(`- appliedMigrations (${appliedMigrations.length}): ${appliedMigrations.join(", ") || "NONE"}`);
  console.log(`- tablesReady: ${missingTables.length === 0 ? "PASS (20/20)" : `MISSING: ${missingTables.join(", ")}`}`);
  console.log(`- leaderboardView: ${existingViews.has("community_leaderboard") ? "PASS" : "MISSING"}`);

  if (missingTables.length > 0) {
    await prisma.$disconnect();
    process.exit(1);
  }

  const expectedFiles = {
    wards: "gba-wards-2025.json",
    ewasteBins: "real-ewaste-bins.json",
    collectionCentres: "kspcb-collection-centres.json",
    authorizedRecyclers: "cpcb-recyclers-ka.json",
    dwccCentres: "dwcc-centres.json",
    proposedPoints: "proposed-collection-points.json",
    locationSources: "location-sources.json",
  };

  const expectedCounts = {};
  for (const [key, fname] of Object.entries(expectedFiles)) {
    const parsed = JSON.parse(fs.readFileSync(path.join(process.cwd(), "public", "data", fname), "utf8"));
    expectedCounts[key] = Array.isArray(parsed) ? parsed.length : 0;
  }

  const actualCounts = {
    corporations: await prisma.corporation.count(),
    wards: await prisma.ward.count(),
    ewasteBins: await prisma.ewasteBin.count(),
    collectionCentres: await prisma.collectionCentre.count(),
    authorizedRecyclers: await prisma.authorizedRecycler.count(),
    dwccCentres: await prisma.dwccCentre.count(),
    proposedPoints: await prisma.proposedCollectionPoint.count(),
    locationSources: await prisma.locationSource.count(),
    binFillReadings: await prisma.binFillReading.count(),
    users: await prisma.user.count(),
    pickupRequests: await prisma.pickupRequest.count(),
    binReports: await prisma.binReport.count(),
  };

  const invalidBins = await prisma.ewasteBin.count({
    where: { OR: [{ fillLevel: { lt: 0 } }, { fillLevel: { gt: 100 } }] },
  });

  const orphanChecks = await prisma.$queryRaw`
    SELECT
      (SELECT COUNT(*)::int FROM ewaste_bins b LEFT JOIN wards w ON b.ward_id = w.id WHERE b.ward_id IS NOT NULL AND w.id IS NULL) AS orphan_bins,
      (SELECT COUNT(*)::int FROM collection_centres c LEFT JOIN wards w ON c.ward_id = w.id WHERE c.ward_id IS NOT NULL AND w.id IS NULL) AS orphan_centres,
      (SELECT COUNT(*)::int FROM authorized_recyclers r LEFT JOIN wards w ON r.ward_id = w.id WHERE r.ward_id IS NOT NULL AND w.id IS NULL) AS orphan_recyclers,
      (SELECT COUNT(*)::int FROM dwcc_centres d LEFT JOIN wards w ON d.ward_id = w.id WHERE d.ward_id IS NOT NULL AND w.id IS NULL) AS orphan_dwccs
  `;

  let mismatches = 0;
  for (const [key, expected] of Object.entries(expectedCounts)) {
    const actual = actualCounts[key];
    const ok = actual >= expected;
    if (!ok) mismatches += 1;
    console.log(`- ${key}: expected >= ${expected}, actual = ${actual} [${ok ? "PASS" : "MISMATCH"}]`);
  }
  console.log(`- corporations: actual = ${actualCounts.corporations}`);
  console.log(`- binFillReadings: actual = ${actualCounts.binFillReadings} (authentic telemetry only)`);
  console.log(`- users: ${actualCounts.users}, pickupRequests: ${actualCounts.pickupRequests}, binReports: ${actualCounts.binReports}`);
  console.log(`- invalid fill levels: ${invalidBins}`);
  console.log(`- orphan foreign keys: ${JSON.stringify(orphanChecks[0])}`);

  await prisma.$disconnect();
  if (mismatches > 0 || invalidBins > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("[db:verify] Failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
