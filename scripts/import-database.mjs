#!/usr/bin/env node
/**
 * Idempotent PostgreSQL Migration & Seed Importer (Prisma ORM)
 *
 * Imports verified Bengaluru GIS datasets into PostgreSQL without duplicating rows,
 * preserving IDs, timestamps, null telemetry (never coercing null fill to 0%), and ward FKs:
 *   - 5 GBA 2025 City Corporations
 *   - 369 GBA 2025 Wards
 *   - 21 E-Waste Bins
 *   - 0 Bin Fill Readings (unless genuine sensor/inspection records exist)
 *   - 7 Collection Centres
 *   - 51 Authorized Recyclers
 *   - 12 BBMP DWCC Centres
 *   - 6 Proposed Collection Points
 *   - 6 Location Sources
 *   - Data Import Logs + Default Reward Catalog Milestones
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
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

function readPublicJson(filename) {
  const full = path.join(process.cwd(), "public", "data", filename);
  if (!fs.existsSync(full)) return [];
  return JSON.parse(fs.readFileSync(full, "utf8"));
}

function makeHash(name, address) {
  const canonical = `${String(name || "").toLowerCase()}::${String(address || "").toLowerCase()}`.replace(
    /[^a-z0-9]/g,
    ""
  );
  return crypto.createHash("sha256").update(canonical).digest("hex").slice(0, 16);
}

function toDateOrNull(val) {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

function toOperationalStatus(raw) {
  if (raw === "operational" || raw === "awaiting_verification" || raw === "inactive" || raw === "maintenance") {
    return raw;
  }
  return "awaiting_verification";
}

function toVerificationStatus(raw) {
  if (
    raw === "VERIFIED" ||
    raw === "ADDRESS_IDENTIFIED" ||
    raw === "PENDING_VERIFICATION" ||
    raw === "HISTORICAL" ||
    raw === "INACTIVE"
  ) {
    return raw;
  }
  return "PENDING_VERIFICATION";
}

async function main() {
  loadEnvLocal();
  const dbUrl = (process.env.DATABASE_URL || "").trim();
  if (!dbUrl) {
    console.error("[db:import] DATABASE_URL is not configured in .env.local. Aborting.");
    process.exit(1);
  }

  const prisma = new PrismaClient();
  const wardsJson = readPublicJson("gba-wards-2025.json");
  const binsJson = readPublicJson("real-ewaste-bins.json");
  const centresJson = readPublicJson("kspcb-collection-centres.json");
  const recyclersJson = readPublicJson("cpcb-recyclers-ka.json");
  const dwccsJson = readPublicJson("dwcc-centres.json");
  const proposedJson = readPublicJson("proposed-collection-points.json");
  const sourcesJson = readPublicJson("location-sources.json");
  const auditJson = readPublicJson("import-audit.json");
  const readingsJson = readPublicJson("bin-fill-readings.json");

  console.log("[db:import] Starting idempotent PostgreSQL import...");

  // 1. Corporations
  const corpNames = Array.from(new Set(wardsJson.map((w) => String(w.corporation).trim()).filter(Boolean)));
  const corpIdByName = new Map();
  for (const corpName of corpNames) {
    const code = corpName
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
    const saved = await prisma.corporation.upsert({
      where: { name: corpName },
      update: {},
      create: {
        code,
        name: corpName,
      },
    });
    corpIdByName.set(corpName, saved.id);
  }

  // 2. Wards (preserving GBA 2025 IDs)
  const wardIdByNumberCorp = new Map();
  const wardIdByName = new Map();
  for (const w of wardsJson) {
    const wardNumber = Number(w.wardNumber ?? w.id);
    const corpName = String(w.corporation);
    const corpId = corpIdByName.get(corpName) ?? null;

    const existing = await prisma.ward.findUnique({
      where: {
        wardNumber_corporation: {
          wardNumber,
          corporation: corpName,
        },
      },
    });

    const dataPayload = {
      wardNumber,
      wardName: String(w.name),
      corporationId: corpId,
      corporation: corpName,
      zone: w.zone ?? null,
      division: w.division ?? null,
      subdivision: w.subdivision ?? null,
      assemblyConstituency: w.assemblyConstituency ?? null,
      population: w.population != null ? Number(w.population) : null,
      area: w.area ?? null,
      boundaryGeojson: w.boundaryGeojson ?? { type: "Polygon", coordinates: [] },
      centroidLatitude: Number(w.centroidLat),
      centroidLongitude: Number(w.centroidLng),
      source: String(w.source || "Greater Bengaluru Authority (GBA) Delimitation 2025 / OpenCity"),
      sourceUrl: String(w.sourceUrl || "https://data.opencity.in/dataset/gba-wards-delimitation-2025"),
      lastUpdated: toDateOrNull(w.lastUpdated) || new Date(),
      confirmedPublicBins: Number(w.bins || 0),
      historicalBinsCount: Number(w.historicalBins || 0),
      verifiedCentresCount: Number(w.centres || 0),
      recyclersCount: Number(w.recyclersCount || 0),
      dwccCount: Number(w.dwccCount || 0),
      proposedCount: Number(w.proposedCount || 0),
      hasVerifiedPublicBin: Boolean(w.hasVerifiedPublicBin),
    };

    const row = existing
      ? await prisma.ward.update({ where: { id: existing.id }, data: dataPayload })
      : await prisma.ward.create({
          data: {
            id: Number(w.id),
            ...dataPayload,
          },
        });

    wardIdByNumberCorp.set(`${corpName}::${wardNumber}`, row.id);
    wardIdByName.set(String(w.name).trim().toLowerCase(), row.id);
  }

  // Sync PostgreSQL serial sequences after explicit ID inserts
  await prisma.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('wards', 'id'), COALESCE((SELECT MAX(id) FROM wards), 1));`
  );
  await prisma.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('corporations', 'id'), COALESCE((SELECT MAX(id) FROM corporations), 1));`
  );

  // Helper to resolve FK ward_id safely
  const resolveWardId = (record) => {
    if (record.wardId != null && Number.isFinite(Number(record.wardId))) {
      return Number(record.wardId);
    }
    if (record.corporation && record.wardNumber != null) {
      const k = `${record.corporation}::${record.wardNumber}`;
      if (wardIdByNumberCorp.has(k)) return wardIdByNumberCorp.get(k);
    }
    if (record.wardName) {
      const k = String(record.wardName).trim().toLowerCase();
      if (wardIdByName.has(k)) return wardIdByName.get(k);
    }
    return null;
  };

  // 3. E-Waste Bins (preserving null telemetry!)
  for (const b of binsJson) {
    const hash = b.dedupHash || makeHash(b.name, b.address);
    const wardId = resolveWardId(b);
    await prisma.ewasteBin.upsert({
      where: { dedupHash: hash },
      update: {
        binCode: b.binCode ?? null,
        binName: String(b.name),
        wardId,
        wardNumber: b.wardNumber ?? null,
        wardName: String(b.wardName || "Bengaluru"),
        corporation: b.corporation ?? null,
        address: String(b.address || ""),
        locality: b.locality ?? null,
        pincode: b.pincode ?? null,
        latitude: b.lat != null ? Number(b.lat) : null,
        longitude: b.lng != null ? Number(b.lng) : null,
        fillLevel: b.fill != null && Number.isFinite(Number(b.fill)) ? Number(b.fill) : null,
        status: String(b.status || "active"),
        operationalStatus: toOperationalStatus(b.operationalStatus),
        verificationStatus: toVerificationStatus(b.verificationStatus),
        category: String(b.category || "Public E-Waste Drop Box"),
        wasteTypes: String(b.wasteTypes || "Mixed household e-waste"),
        installationDate: toDateOrNull(b.installationDate),
        measurementType: b.measurementType ?? null,
        sensorId: b.sensorId ?? null,
        measuredAt: toDateOrNull(b.measuredAt),
        dataSource: String(b.dataSource || "Verified Bengaluru Registry"),
        sourceUrl: b.sourceUrl ?? null,
        lastVerified: toDateOrNull(b.lastVerified),
        confidence: String(b.confidence || "medium"),
        notes: b.notes ?? null,
        lastUpdated: toDateOrNull(b.lastUpdated) || new Date(),
        updatedBy: String(b.updatedBy || "Verified Real-Data Pipeline"),
      },
      create: {
        binCode: b.binCode ?? null,
        binName: String(b.name),
        wardId,
        wardNumber: b.wardNumber ?? null,
        wardName: String(b.wardName || "Bengaluru"),
        corporation: b.corporation ?? null,
        address: String(b.address || ""),
        locality: b.locality ?? null,
        pincode: b.pincode ?? null,
        latitude: b.lat != null ? Number(b.lat) : null,
        longitude: b.lng != null ? Number(b.lng) : null,
        fillLevel: b.fill != null && Number.isFinite(Number(b.fill)) ? Number(b.fill) : null,
        status: String(b.status || "active"),
        operationalStatus: toOperationalStatus(b.operationalStatus),
        verificationStatus: toVerificationStatus(b.verificationStatus),
        category: String(b.category || "Public E-Waste Drop Box"),
        wasteTypes: String(b.wasteTypes || "Mixed household e-waste"),
        installationDate: toDateOrNull(b.installationDate),
        measurementType: b.measurementType ?? null,
        sensorId: b.sensorId ?? null,
        measuredAt: toDateOrNull(b.measuredAt),
        dataSource: String(b.dataSource || "Verified Bengaluru Registry"),
        sourceUrl: b.sourceUrl ?? null,
        lastVerified: toDateOrNull(b.lastVerified),
        confidence: String(b.confidence || "medium"),
        notes: b.notes ?? null,
        dedupHash: hash,
        lastUpdated: toDateOrNull(b.lastUpdated) || new Date(),
        updatedBy: String(b.updatedBy || "Verified Real-Data Pipeline"),
      },
    });
  }

  // 4. Genuine Fill Readings (only if source has genuine readings; 0 by default)
  for (const r of readingsJson) {
    if (!r.binCode) continue;
    const bin = await prisma.ewasteBin.findUnique({ where: { binCode: String(r.binCode) } });
    if (!bin) continue;
    await prisma.binFillReading.create({
      data: {
        binId: bin.id,
        binCode: String(r.binCode),
        fillPercentage: Number(r.fillPercentage),
        measurementType: String(r.measurementType || "admin_inspection"),
        sensorId: r.sensorId ?? null,
        measuredAt: toDateOrNull(r.measuredAt) || new Date(),
        dataSource: String(r.dataSource || "Verified Telemetry"),
        verifiedBy: r.verifiedBy ?? null,
        verifiedAt: toDateOrNull(r.verifiedAt),
        confidence: String(r.confidence || "high"),
        notes: r.notes ?? null,
      },
    });
  }

  // 5. Collection Centres
  for (const c of centresJson) {
    const hash = c.dedupHash || makeHash(c.name, c.address);
    const wardId = resolveWardId(c);
    await prisma.collectionCentre.upsert({
      where: { dedupHash: hash },
      update: {
        centreName: String(c.name),
        address: String(c.address || ""),
        locality: c.locality ?? null,
        pincode: c.pincode ?? null,
        latitude: c.lat != null ? Number(c.lat) : null,
        longitude: c.lng != null ? Number(c.lng) : null,
        district: c.district ?? null,
        corporation: c.corporation ?? null,
        wardId,
        wardNumber: c.wardNumber ?? null,
        wardName: c.wardName ?? null,
        contactNumber: c.contactNumber ?? null,
        email: c.email ?? null,
        centreType: String(c.type || "E-Waste Collection Centre"),
        verificationStatus: String(c.verificationStatus || "verified_government"),
        operationalStatus: String(c.operationalStatus || "operational"),
        coordinateSource: String(c.coordinateSource || "dataset_geometry"),
        source: String(c.source || "KSPCB / Official Registry"),
        sourceUrl: c.sourceUrl ?? null,
        lastVerified: toDateOrNull(c.lastVerified),
        confidence: String(c.confidence || "high"),
        notes: c.notes ?? null,
      },
      create: {
        centreName: String(c.name),
        address: String(c.address || ""),
        locality: c.locality ?? null,
        pincode: c.pincode ?? null,
        latitude: c.lat != null ? Number(c.lat) : null,
        longitude: c.lng != null ? Number(c.lng) : null,
        district: c.district ?? null,
        corporation: c.corporation ?? null,
        wardId,
        wardNumber: c.wardNumber ?? null,
        wardName: c.wardName ?? null,
        contactNumber: c.contactNumber ?? null,
        email: c.email ?? null,
        centreType: String(c.type || "E-Waste Collection Centre"),
        verificationStatus: String(c.verificationStatus || "verified_government"),
        operationalStatus: String(c.operationalStatus || "operational"),
        coordinateSource: String(c.coordinateSource || "dataset_geometry"),
        source: String(c.source || "KSPCB / Official Registry"),
        sourceUrl: c.sourceUrl ?? null,
        lastVerified: toDateOrNull(c.lastVerified),
        confidence: String(c.confidence || "high"),
        notes: c.notes ?? null,
        dedupHash: hash,
      },
    });
  }

  // 6. Authorized Recyclers
  for (const r of recyclersJson) {
    const hash = r.dedupHash || makeHash(r.recyclerName, r.registeredAddress);
    const wardId = resolveWardId(r);
    await prisma.authorizedRecycler.upsert({
      where: { dedupHash: hash },
      update: {
        recyclerCode: r.recyclerCode ?? null,
        recyclerName: String(r.recyclerName),
        registeredAddress: String(r.registeredAddress || ""),
        locality: r.locality ?? null,
        pincode: r.pincode ?? null,
        district: r.district ?? null,
        state: String(r.state || "KARNATAKA"),
        latitude: r.latitude != null ? Number(r.latitude) : null,
        longitude: r.longitude != null ? Number(r.longitude) : null,
        wardId,
        wardNumber: r.wardNumber ?? null,
        wardName: r.wardName ?? null,
        corporation: r.corporation ?? null,
        authorizationNumber: r.authorizationNumber ?? null,
        installedCapacityMta: r.installedCapacityMta != null ? Number(r.installedCapacityMta) : null,
        contactNumber: r.contactNumber ?? null,
        email: r.email ?? null,
        registrationStatus: String(r.registrationStatus || "Approved by CPCB Authority"),
        verificationStatus: String(r.verificationStatus || "VERIFIED"),
        authorizationSource: String(r.authorizationSource || "CPCB EPR E-Waste Portal"),
        coordinateSource: String(r.coordinateSource || "unverified_no_coordinates"),
        sourceUrl: String(r.sourceUrl || "https://www.eprewaste.cpcb.gov.in/"),
        lastVerified: toDateOrNull(r.lastVerified),
        confidence: String(r.confidence || "high"),
      },
      create: {
        recyclerCode: r.recyclerCode ?? null,
        recyclerName: String(r.recyclerName),
        registeredAddress: String(r.registeredAddress || ""),
        locality: r.locality ?? null,
        pincode: r.pincode ?? null,
        district: r.district ?? null,
        state: String(r.state || "KARNATAKA"),
        latitude: r.latitude != null ? Number(r.latitude) : null,
        longitude: r.longitude != null ? Number(r.longitude) : null,
        wardId,
        wardNumber: r.wardNumber ?? null,
        wardName: r.wardName ?? null,
        corporation: r.corporation ?? null,
        authorizationNumber: r.authorizationNumber ?? null,
        installedCapacityMta: r.installedCapacityMta != null ? Number(r.installedCapacityMta) : null,
        contactNumber: r.contactNumber ?? null,
        email: r.email ?? null,
        registrationStatus: String(r.registrationStatus || "Approved by CPCB Authority"),
        verificationStatus: String(r.verificationStatus || "VERIFIED"),
        authorizationSource: String(r.authorizationSource || "CPCB EPR E-Waste Portal"),
        coordinateSource: String(r.coordinateSource || "unverified_no_coordinates"),
        sourceUrl: String(r.sourceUrl || "https://www.eprewaste.cpcb.gov.in/"),
        lastVerified: toDateOrNull(r.lastVerified),
        confidence: String(r.confidence || "high"),
        dedupHash: hash,
      },
    });
  }

  // 7. DWCC Centres
  for (const d of dwccsJson) {
    const hash = d.dedupHash || makeHash(d.name, d.address);
    const wardId = resolveWardId(d);
    await prisma.dwccCentre.upsert({
      where: { dedupHash: hash },
      update: {
        dwccCode: d.dwccCode ?? null,
        centreName: String(d.name),
        address: String(d.address || ""),
        locality: d.locality ?? null,
        pincode: d.pincode ?? null,
        latitude: d.lat != null ? Number(d.lat) : null,
        longitude: d.lng != null ? Number(d.lng) : null,
        wardId,
        wardNumber: d.wardNumber ?? null,
        wardName: d.wardName ?? null,
        corporation: d.corporation ?? null,
        constituency: d.constituency ?? null,
        acceptsEwaste: Boolean(d.acceptsEwaste),
        ewasteRoutingNote: d.ewasteRoutingNote ?? null,
        operationalStatus: toOperationalStatus(d.operationalStatus),
        verificationStatus: toVerificationStatus(d.verificationStatus),
        operatorName: d.operatorName ?? null,
        contactNumber: d.contactNumber ?? null,
        dataSource: String(d.dataSource || "BBMP DWCC Directory"),
        sourceUrl: d.sourceUrl ?? null,
        lastVerified: toDateOrNull(d.lastVerified),
        confidence: String(d.confidence || "medium"),
        notes: d.notes ?? null,
      },
      create: {
        dwccCode: d.dwccCode ?? null,
        centreName: String(d.name),
        address: String(d.address || ""),
        locality: d.locality ?? null,
        pincode: d.pincode ?? null,
        latitude: d.lat != null ? Number(d.lat) : null,
        longitude: d.lng != null ? Number(d.lng) : null,
        wardId,
        wardNumber: d.wardNumber ?? null,
        wardName: d.wardName ?? null,
        corporation: d.corporation ?? null,
        constituency: d.constituency ?? null,
        acceptsEwaste: Boolean(d.acceptsEwaste),
        ewasteRoutingNote: d.ewasteRoutingNote ?? null,
        operationalStatus: toOperationalStatus(d.operationalStatus),
        verificationStatus: toVerificationStatus(d.verificationStatus),
        operatorName: d.operatorName ?? null,
        contactNumber: d.contactNumber ?? null,
        dataSource: String(d.dataSource || "BBMP DWCC Directory"),
        sourceUrl: d.sourceUrl ?? null,
        lastVerified: toDateOrNull(d.lastVerified),
        confidence: String(d.confidence || "medium"),
        notes: d.notes ?? null,
        dedupHash: hash,
      },
    });
  }

  // 8. Proposed Collection Points
  for (const p of proposedJson) {
    const proposalCode = p.proposalCode || String(p.id);
    const wardId = resolveWardId(p);
    await prisma.proposedCollectionPoint.upsert({
      where: { proposalCode },
      update: {
        pointName: String(p.pointName),
        proposedAddress: p.proposedAddress ?? null,
        locality: p.locality ?? null,
        pincode: p.pincode ?? null,
        latitude: p.lat != null ? Number(p.lat) : null,
        longitude: p.lng != null ? Number(p.lng) : null,
        wardId,
        wardNumber: p.wardNumber ?? null,
        wardName: p.wardName ?? null,
        corporation: p.corporation ?? null,
        category: String(p.category || "Proposed Public E-Waste Drop Box"),
        rationale: p.rationale ?? null,
        status: String(p.status || "proposed"),
        dataSource: String(p.dataSource || "Ward Coverage Gap Analysis"),
        sourceUrl: p.sourceUrl ?? null,
        proposedBy: p.proposedBy ?? null,
      },
      create: {
        proposalCode,
        pointName: String(p.pointName),
        proposedAddress: p.proposedAddress ?? null,
        locality: p.locality ?? null,
        pincode: p.pincode ?? null,
        latitude: p.lat != null ? Number(p.lat) : null,
        longitude: p.lng != null ? Number(p.lng) : null,
        wardId,
        wardNumber: p.wardNumber ?? null,
        wardName: p.wardName ?? null,
        corporation: p.corporation ?? null,
        category: String(p.category || "Proposed Public E-Waste Drop Box"),
        rationale: p.rationale ?? null,
        status: String(p.status || "proposed"),
        dataSource: String(p.dataSource || "Ward Coverage Gap Analysis"),
        sourceUrl: p.sourceUrl ?? null,
        proposedBy: p.proposedBy ?? null,
      },
    });
  }

  // 9. Location Sources
  for (const s of sourcesJson) {
    await prisma.locationSource.upsert({
      where: { sourceKey: String(s.sourceKey) },
      update: {
        sourceName: String(s.sourceName),
        publisher: String(s.publisher),
        sourceType: String(s.sourceType),
        sourceUrl: s.sourceUrl ?? null,
        accessStatus: String(s.accessStatus || "accessible"),
        recordsCount: Number(s.recordsCount || 0),
        verificationNotes: s.verificationNotes ?? null,
        lastCheckedAt: toDateOrNull(s.lastCheckedAt) || new Date(),
      },
      create: {
        sourceKey: String(s.sourceKey),
        sourceName: String(s.sourceName),
        publisher: String(s.publisher),
        sourceType: String(s.sourceType),
        sourceUrl: s.sourceUrl ?? null,
        accessStatus: String(s.accessStatus || "accessible"),
        recordsCount: Number(s.recordsCount || 0),
        verificationNotes: s.verificationNotes ?? null,
        lastCheckedAt: toDateOrNull(s.lastCheckedAt) || new Date(),
      },
    });
  }

  // 10. Import Audit Logs (insert if none present yet)
  const existingLogs = await prisma.dataImportLog.count();
  if (existingLogs === 0 && auditJson.length > 0) {
    for (const l of auditJson) {
      await prisma.dataImportLog.create({
        data: {
          datasetName: String(l.datasetName),
          sourceUrl: l.sourceUrl ?? null,
          importDate: toDateOrNull(l.importDate) || new Date(),
          recordsImported: Number(l.recordsImported || 0),
          recordsUpdated: Number(l.recordsUpdated || 0),
          recordsRejected: Number(l.recordsRejected || 0),
          recordsDuplicate: Number(l.recordsDuplicate || 0),
          importStatus: String(l.importStatus || "success"),
          errorDetails: l.errorDetails ?? null,
        },
      });
    }
  }

  // 11. Reward Catalog Milestones (idempotent)
  const defaultRewards = [
    {
      code: "ECO-BADGE-STARTER",
      title: "Bengaluru E-Waste Steward Certificate",
      description: "Digital civic appreciation badge for reaching 100 verified eco points.",
      pointsCost: 100,
      category: "Civic Recognition",
    },
    {
      code: "ECO-SAPLING-DRIVE",
      title: "Ward Tree Sapling Sponsorship",
      description: "Sponsor one native Bengaluru sapling planted with ward civic volunteers.",
      pointsCost: 250,
      category: "Green Bengaluru",
    },
    {
      code: "ECO-REPAIR-KIT",
      title: "Precision Electronics Repair Toolkit Voucher",
      description: "Extend device lifespans with a screwdriver & cable care kit voucher.",
      pointsCost: 500,
      category: "Circular Economy",
    },
  ];
  for (const reward of defaultRewards) {
    await prisma.rewardCatalog.upsert({
      where: { code: reward.code },
      update: {
        title: reward.title,
        description: reward.description,
        pointsCost: reward.pointsCost,
        category: reward.category,
      },
      create: reward,
    });
  }

  const summary = {
    corporations: await prisma.corporation.count(),
    wards: await prisma.ward.count(),
    ewasteBins: await prisma.ewasteBin.count(),
    binFillReadings: await prisma.binFillReading.count(),
    collectionCentres: await prisma.collectionCentre.count(),
    authorizedRecyclers: await prisma.authorizedRecycler.count(),
    dwccCentres: await prisma.dwccCentre.count(),
    proposedPoints: await prisma.proposedCollectionPoint.count(),
    locationSources: await prisma.locationSource.count(),
    importLogs: await prisma.dataImportLog.count(),
    rewardsCatalog: await prisma.rewardCatalog.count(),
  };

  console.log("[db:import] Completed PostgreSQL import:");
  console.log(JSON.stringify(summary, null, 2));

  await prisma.$disconnect();
}

main().catch((err) => {
  console.error("[db:import] Failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
