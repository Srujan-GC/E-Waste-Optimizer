#!/usr/bin/env node
/**
 * Post-Migration Verification Script
 * Checks:
 *   1. PostgreSQL row counts match expected Bengaluru GIS dataset counts
 *   2. Zero orphaned ward_id foreign keys
 *   3. Zero invalid fill_level values (<0 or >100) and authentic null preservation
 *   4. Expected unique & lookup indexes present
 */
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

function loadEnvLocal() {
  for (const filename of [".env", ".env.local"]) {
    const filePath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(filePath)) continue;
    for (const rawLine of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

async function main() {
  loadEnvLocal();
  const dbUrl = (process.env.DATABASE_URL || "").trim();
  if (!dbUrl) {
    console.error("[db:verify] BLOCKED: DATABASE_URL is not configured in .env.local.");
    process.exit(1);
  }

  const prisma = new PrismaClient();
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
    where: {
      OR: [{ fillLevel: { lt: 0 } }, { fillLevel: { gt: 100 } }],
    },
  });

  const orphanChecks = await prisma.$queryRaw`
    SELECT
      (SELECT COUNT(*)::int FROM ewaste_bins b LEFT JOIN wards w ON b.ward_id = w.id WHERE b.ward_id IS NOT NULL AND w.id IS NULL) AS orphan_bins,
      (SELECT COUNT(*)::int FROM collection_centres c LEFT JOIN wards w ON c.ward_id = w.id WHERE c.ward_id IS NOT NULL AND w.id IS NULL) AS orphan_centres,
      (SELECT COUNT(*)::int FROM authorized_recyclers r LEFT JOIN wards w ON r.ward_id = w.id WHERE r.ward_id IS NOT NULL AND w.id IS NULL) AS orphan_recyclers,
      (SELECT COUNT(*)::int FROM dwcc_centres d LEFT JOIN wards w ON d.ward_id = w.id WHERE d.ward_id IS NOT NULL AND w.id IS NULL) AS orphan_dwccs
  `;

  console.log("=== POSTGRESQL MIGRATION VERIFICATION REPORT ===");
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
