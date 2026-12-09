#!/usr/bin/env node
/**
 * Automated Geospatial & E-Waste Ingestion Pipeline for Bengaluru (GBA 2025 + CPCB + KSPCB)
 *
 * Usage:
 *   node scripts/ingest-bengaluru-data.mjs
 *   node scripts/ingest-bengaluru-data.mjs --centres-file /path/to/karnataka-ewaste-collection-centres.kml
 *   node scripts/ingest-bengaluru-data.mjs --skip-geocode
 *
 * Environment (optional Supabase batch push):
 *   SUPABASE_URL=https://xxx.supabase.co
 *   SUPABASE_SERVICE_ROLE_KEY=eyJ...
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "public", "data");
const CACHE_PATH = path.join(ROOT, "scripts", "nominatim-cache.json");

const GBA_SOURCE_PAGE = "https://data.opencity.in/dataset/gba-wards-delimitation-2025";
const GBA_GEOJSON_URL =
  "https://data.bharatlas.com/admin/wards-bengaluru-gba/wards_bengaluru_gba.a181f1d8.geojson";
const KSPCB_DATASET_PAGE =
  "https://data.opencity.in/dataset/karnataka-waste-collection-recycling-and-processing-centres";
const CPCB_API_URL =
  "https://eprewaste.cpcb.gov.in/E-Waste/getRecyclerRegistrationGrantedList?page=1&size=5000";
const CPCB_PORTAL_URL = "https://www.eprewaste.cpcb.gov.in/";

const args = process.argv.slice(2);
const skipGeocode = args.includes("--skip-geocode");
const centresFileIdx = args.indexOf("--centres-file");
const centresFileArg = centresFileIdx >= 0 ? args[centresFileIdx + 1] : null;

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function normalizeText(raw) {
  if (raw == null) return "";
  return String(raw)
    .replace(/\uFFFD/g, "-")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function normalizeCorp(raw) {
  const c = normalizeText(raw).toLowerCase();
  if (c.includes("central")) return "Bengaluru Central City Corporation";
  if (c.includes("east")) return "Bengaluru East City Corporation";
  if (c.includes("north")) return "Bengaluru North City Corporation";
  if (c.includes("south")) return "Bengaluru South City Corporation";
  if (c.includes("west")) return "Bengaluru West City Corporation";
  return normalizeText(raw) || "Greater Bengaluru Authority";
}

function dedupHash(name, address) {
  const canonical = `${normalizeText(name).toLowerCase()}::${normalizeText(address).toLowerCase()}`.replace(
    /[^a-z0-9]/g,
    ""
  );
  return crypto.createHash("sha256").update(canonical).digest("hex").slice(0, 16);
}

function simplifyRing(ring, tol = 0.00015) {
  if (!Array.isArray(ring) || ring.length <= 4) return ring;
  const out = [ring[0].map((v) => Number(v.toFixed(5)))];
  for (let i = 1; i < ring.length - 1; i++) {
    const pt = ring[i];
    const prev = out[out.length - 1];
    if (Math.abs(pt[0] - prev[0]) > tol || Math.abs(pt[1] - prev[1]) > tol) {
      out.push([Number(pt[0].toFixed(5)), Number(pt[1].toFixed(5))]);
    }
  }
  out.push(ring[ring.length - 1].map((v) => Number(v.toFixed(5))));
  return out.length >= 4 ? out : ring.map((p) => [Number(p[0].toFixed(5)), Number(p[1].toFixed(5))]);
}

function simplifyGeometry(geom) {
  if (!geom || !geom.coordinates) return geom;
  if (geom.type === "Polygon") {
    return {
      type: "Polygon",
      coordinates: geom.coordinates.map((r) => simplifyRing(r)),
    };
  }
  if (geom.type === "MultiPolygon") {
    return {
      type: "MultiPolygon",
      coordinates: geom.coordinates.map((poly) => poly.map((r) => simplifyRing(r))),
    };
  }
  return geom;
}

function computeCentroid(geom) {
  let ring = [];
  if (geom?.type === "Polygon") {
    ring = geom.coordinates[0] || [];
  } else if (geom?.type === "MultiPolygon") {
    for (const poly of geom.coordinates || []) {
      if (poly[0] && poly[0].length > ring.length) ring = poly[0];
    }
  }
  if (ring.length === 0) return { lat: 12.9716, lng: 77.5946 };
  let sumLng = 0;
  let sumLat = 0;
  for (const p of ring) {
    sumLng += p[0];
    sumLat += p[1];
  }
  return {
    lat: Number((sumLat / ring.length).toFixed(6)),
    lng: Number((sumLng / ring.length).toFixed(6)),
  };
}

function pointInRing(lng, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersect =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-15) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInGeometry(lng, lat, geom) {
  if (!geom || !geom.coordinates) return false;
  const checkPoly = (rings) => {
    if (!rings?.length || !pointInRing(lng, lat, rings[0])) return false;
    for (let i = 1; i < rings.length; i++) {
      if (pointInRing(lng, lat, rings[i])) return false;
    }
    return true;
  };
  if (geom.type === "Polygon") return checkPoly(geom.coordinates);
  if (geom.type === "MultiPolygon") return geom.coordinates.some((p) => checkPoly(p));
  return false;
}

function matchWard(lat, lng, wards) {
  if (lat == null || lng == null) return null;
  for (const w of wards) {
    if (pointInGeometry(lng, lat, w.boundaryGeojson)) return w;
  }
  return null;
}

function validateKarnatakaCoords(lat, lng) {
  if (lat == null || lng == null) return false;
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) return false;
  if (nLat === 0 && nLng === 0) return false;
  return nLat >= 11.4 && nLat <= 18.7 && nLng >= 74.0 && nLng <= 78.8;
}

function buildSearchLocality(address, district) {
  const clean = normalizeText(address);
  const lower = clean.toLowerCase();
  const knownAreas = [
    "Peenya Industrial Area",
    "Bommasandra Industrial Area",
    "Veerasandra Industrial Area",
    "Electronic City",
    "Nayandahalli",
    "Kumbalgodu",
    "Dabaspet",
    "Dobbaspet",
    "Bidadi Industrial Area",
    "Hoskote Industrial Area",
    "Harohalli Industrial Area",
    "Banashankari",
    "Kachohalli",
    "Mahadevakodigehalli",
    "Yelahanka",
    "Bommanahalli",
    "Singasandra",
    "Nagawara",
    "Jigani Industrial Area",
    "Whitefield",
    "Koramangala",
    "Indiranagar",
    "Vasanthanarasapura",
    "Narasapura",
    "Baikampady",
    "Hootagalli",
    "Belur Industrial Area",
    "Antharasanahalli",
  ];
  const matchedArea = knownAreas.find((a) =>
    lower.includes(a.toLowerCase().replace(" industrial area", ""))
  );
  const pinMatch = clean.match(/\b(56\d{4}|57\d{4}|58\d{4})\b/);
  const dist = normalizeText(district) || "Bengaluru";

  const candidates = [];
  if (matchedArea) candidates.push(`${matchedArea}, ${dist}, Karnataka, India`);
  if (pinMatch) candidates.push(`${pinMatch[1]}, Karnataka, India`);
  if (!matchedArea && !pinMatch && dist) candidates.push(`${dist}, Karnataka, India`);
  return candidates;
}

function loadNominatimCache() {
  if (!fs.existsSync(CACHE_PATH)) return {};
  try {
    return JSON.parse(fs.readFileSync(CACHE_PATH, "utf-8"));
  } catch {
    return {};
  }
}

function saveNominatimCache(cache) {
  fs.writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 2));
}

async function geocodeNominatim(queries, cache, cacheOnly = false) {
  for (const q of queries) {
    if (cache[q] !== undefined) {
      if (cache[q]) return { ...cache[q], query: q };
      continue;
    }
    if (cacheOnly) continue;
    await new Promise((r) => setTimeout(r, 1100));
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(q)}`;
      const res = await fetch(url, {
        headers: { "User-Agent": "E-Waste-Finder-Bengaluru-Research/1.0" },
      });
      if (!res.ok) {
        cache[q] = null;
        continue;
      }
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        const lat = Number(data[0].lat);
        const lng = Number(data[0].lon);
        if (validateKarnatakaCoords(lat, lng)) {
          cache[q] = {
            lat: Number(lat.toFixed(6)),
            lng: Number(lng.toFixed(6)),
            displayName: data[0].display_name,
          };
          saveNominatimCache(cache);
          return { ...cache[q], query: q };
        }
      }
      cache[q] = null;
      saveNominatimCache(cache);
    } catch {
      cache[q] = null;
    }
  }
  return null;
}

function parseKmlPoints(xmlText) {
  const results = [];
  const pmRegex = /<Placemark\b[^>]*>([\s\S]*?)<\/Placemark>/gi;
  let m;
  while ((m = pmRegex.exec(xmlText)) !== null) {
    const block = m[1];
    const nameMatch = block.match(/<name[^>]*>([\s\S]*?)<\/name>/i);
    const descMatch = block.match(/<description[^>]*>([\s\S]*?)<\/description>/i);
    const coordMatch = block.match(/<coordinates>([\s\S]*?)<\/coordinates>/i);
    const props = {};
    for (const sd of block.matchAll(/<SimpleData\s+name="([^"]+)"[^>]*>([\s\S]*?)<\/SimpleData>/gi)) {
      props[normalizeText(sd[1])] = normalizeText(sd[2]);
    }
    let lat = null;
    let lng = null;
    if (coordMatch) {
      const parts = coordMatch[1].trim().split(/\s+/)[0].split(",").map(Number);
      if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
        lng = parts[0];
        lat = parts[1];
      }
    }
    const strip = (s) =>
      normalizeText(String(s || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, " "));
    results.push({
      name: strip(nameMatch?.[1]) || props.name || props.Name || "",
      address: props.address || props.Address || strip(descMatch?.[1]) || "",
      district: props.district || props.District || "",
      contact: props.contact || props.phone || "",
      type: props.type || props.category || "KSPCB E-Waste Collection Centre",
      lat,
      lng,
    });
  }
  return results;
}

async function main() {
  ensureDir(OUT_DIR);
  const logs = [];
  const nowIso = new Date().toISOString();

  // -----------------------------------------------------------------------
  // 1. GBA 2025 369-WARD DELIMITATION
  // -----------------------------------------------------------------------
  console.log("1/3 Downloading GBA 2025 369-ward delimitation GeoJSON...");
  const gbaRes = await fetch(GBA_GEOJSON_URL);
  if (!gbaRes.ok) {
    throw new Error(`Failed downloading GBA wards GeoJSON (${gbaRes.status})`);
  }
  const gbaRaw = await gbaRes.json();
  const seenWards = new Set();
  const wards = [];
  let wardDuplicates = 0;
  let wardRejected = 0;

  for (const feat of gbaRaw.features || []) {
    const p = feat.properties || {};
    const wardNum = Number(p.ward_id);
    const wardName = normalizeText(p.ward_name);
    const corporation = normalizeCorp(p.Corporation || p.corporation);
    if (!Number.isFinite(wardNum) || !wardName || !feat.geometry) {
      wardRejected++;
      continue;
    }
    const uniqKey = `${corporation}::${wardNum}`;
    if (seenWards.has(uniqKey)) {
      wardDuplicates++;
      continue;
    }
    seenWards.add(uniqKey);

    const simplified = simplifyGeometry(feat.geometry);
    const centroid = computeCentroid(simplified);
    const division = normalizeText(p.RO_Division);
    const subdivision = normalizeText(p["ARO_ Sub Division"] || p.ARO_Sub_Division);
    const zone = normalizeText(p.zone_name || p.zone);
    const ac = normalizeText(p.Assembly || p.ac);
    const pop = Number(p.TOT_P);

    wards.push({
      id: wards.length + 1,
      wardNumber: wardNum,
      name: wardName,
      corporation,
      zone: zone || null,
      division: division || null,
      subdivision: subdivision || null,
      assemblyConstituency: ac || null,
      population: Number.isFinite(pop) ? Math.round(pop) : null,
      area: [zone, division, subdivision].filter(Boolean).join(" · "),
      centroidLat: centroid.lat,
      centroidLng: centroid.lng,
      boundaryGeojson: simplified,
      source: "Greater Bengaluru Authority (GBA) Delimitation 2025 / OpenCity (via Bharatlas CC0-1.0)",
      sourceUrl: GBA_SOURCE_PAGE,
      lastUpdated: nowIso,
      bins: 0,
      fill: 0,
      centres: 0,
      recyclersCount: 0,
    });
  }

  wards.sort((a, b) => a.wardNumber - b.wardNumber || a.corporation.localeCompare(b.corporation));
  fs.writeFileSync(path.join(OUT_DIR, "gba-wards-2025.json"), JSON.stringify(wards));
  console.log(`   Imported ${wards.length} GBA 2025 wards across 5 corporations.`);

  logs.push({
    id: `imp-wards-${Date.now()}`,
    datasetName: "GBA Wards Delimitation 2025 (369 Wards)",
    sourceUrl: GBA_SOURCE_PAGE,
    importDate: nowIso,
    recordsImported: wards.length,
    recordsUpdated: 0,
    recordsRejected: wardRejected,
    recordsDuplicate: wardDuplicates,
    importStatus: "success",
    errorDetails: null,
  });

  // -----------------------------------------------------------------------
  // 2. CPCB REGISTERED E-WASTE RECYCLERS (eprewaste.cpcb.gov.in)
  // -----------------------------------------------------------------------
  console.log("2/3 Fetching CPCB registered recyclers from eprewaste.cpcb.gov.in...");
  const cpcbRes = await fetch(CPCB_API_URL);
  if (!cpcbRes.ok) {
    throw new Error(`Failed fetching CPCB recyclers (${cpcbRes.status})`);
  }
  const cpcbJson = await cpcbRes.json();
  const allCpcb = Array.isArray(cpcbJson.content) ? cpcbJson.content : [];
  const kaCpcb = allCpcb.filter((r) => {
    const st = normalizeText(r.state).toLowerCase();
    const addr = normalizeText(r.address).toLowerCase();
    return st.includes("karnataka") || addr.includes("bengaluru") || addr.includes("bangalore");
  });

  const cache = loadNominatimCache();
  const seenRec = new Set();
  const recyclers = [];
  let recDuplicates = 0;
  let recRejected = 0;

  for (const row of kaCpcb) {
    const name = normalizeText(row.companyName);
    const addr = normalizeText(row.address);
    if (!name || !addr) {
      recRejected++;
      continue;
    }
    const hash = dedupHash(name, addr);
    if (seenRec.has(hash)) {
      recDuplicates++;
      continue;
    }
    seenRec.add(hash);

    const queries = buildSearchLocality(addr, row.district);
    let geo = null;
    if (queries.length > 0) {
      geo = await geocodeNominatim(queries, cache, skipGeocode);
    }

    const matchedWard = geo ? matchWard(geo.lat, geo.lng, wards) : null;
    if (matchedWard) matchedWard.recyclersCount += 1;

    recyclers.push({
      id: `cpcb-${hash}`,
      recyclerName: name,
      registeredAddress: addr,
      district: normalizeText(row.district) || null,
      state: normalizeText(row.state) || "KARNATAKA",
      latitude: geo ? geo.lat : null,
      longitude: geo ? geo.lng : null,
      wardId: matchedWard ? matchedWard.id : null,
      wardNumber: matchedWard ? matchedWard.wardNumber : null,
      wardName: matchedWard ? matchedWard.name : null,
      corporation: matchedWard ? matchedWard.corporation : null,
      authorizationNumber: normalizeText(row.epr) || null,
      installedCapacityMta:
        row.ctoUnderCapacity != null && Number.isFinite(Number(row.ctoUnderCapacity))
          ? Number(row.ctoUnderCapacity)
          : null,
      contactNumber: normalizeText(row.contact) || null,
      email: normalizeText(row.email) || null,
      registrationStatus: normalizeText(row.status) || "Approved by CPCB Authority",
      authorizationSource: "Central Pollution Control Board (CPCB) EPR E-Waste Portal",
      coordinateSource: geo
        ? `osm_nominatim_locality (${geo.query})`
        : "unverified_no_coordinates",
      sourceUrl: CPCB_PORTAL_URL,
      lastVerified: nowIso,
      dedupHash: hash,
    });
  }

  // Re-save wards with updated recyclersCount
  fs.writeFileSync(path.join(OUT_DIR, "gba-wards-2025.json"), JSON.stringify(wards));
  fs.writeFileSync(path.join(OUT_DIR, "cpcb-recyclers-ka.json"), JSON.stringify(recyclers, null, 2));

  const geolocatedCount = recyclers.filter((r) => r.latitude != null).length;
  console.log(
    `   Imported ${recyclers.length} official CPCB Karnataka recyclers (${geolocatedCount} geocoded via OSM Nominatim, ${recyclers.length - geolocatedCount} address-only).`
  );

  logs.push({
    id: `imp-cpcb-${Date.now()}`,
    datasetName: "CPCB Registered E-Waste Recyclers (Karnataka / Bengaluru)",
    sourceUrl: CPCB_PORTAL_URL,
    importDate: nowIso,
    recordsImported: recyclers.length,
    recordsUpdated: 0,
    recordsRejected: recRejected,
    recordsDuplicate: recDuplicates,
    importStatus: "success",
    errorDetails:
      geolocatedCount < recyclers.length
        ? `${recyclers.length - geolocatedCount} CPCB records retained with null coordinates because source dataset lacks lat/lng and OSM Nominatim returned no unambiguous industrial match.`
        : null,
  });

  // -----------------------------------------------------------------------
  // 3. KSPCB COLLECTION CENTRES (OpenCity Cloudflare-checked or local --centres-file)
  // -----------------------------------------------------------------------
  let collectionCentres = [];
  if (centresFileArg && fs.existsSync(centresFileArg)) {
    console.log(`3/3 Parsing KSPCB collection centres from ${centresFileArg}...`);
    const raw = fs.readFileSync(centresFileArg, "utf-8");
    const parsed = parseKmlPoints(raw);
    const seenCc = new Set();
    let ccRejected = 0;
    let ccDup = 0;
    for (const item of parsed) {
      if (!item.name || !validateKarnatakaCoords(item.lat, item.lng)) {
        ccRejected++;
        continue;
      }
      const hash = dedupHash(item.name, item.address || `${item.lat},${item.lng}`);
      if (seenCc.has(hash)) {
        ccDup++;
        continue;
      }
      seenCc.add(hash);
      const matchedWard = matchWard(item.lat, item.lng, wards);
      collectionCentres.push({
        id: `kspcb-${hash}`,
        name: item.name,
        address: item.address || "Address not provided in KSPCB KML",
        lat: Number(item.lat.toFixed(6)),
        lng: Number(item.lng.toFixed(6)),
        district: item.district || (matchedWard ? "Bengaluru Urban" : "Karnataka"),
        corporation: matchedWard ? matchedWard.corporation : null,
        wardId: matchedWard ? matchedWard.id : null,
        wardNumber: matchedWard ? matchedWard.wardNumber : null,
        wardName: matchedWard ? matchedWard.name : null,
        contactNumber: item.contact || null,
        type: item.type,
        verified: true,
        verificationStatus: "verified_government",
        facilityRole: "collection_centre",
        coordinateSource: "kspcb_kml_geometry",
        source: "KSPCB Karnataka E-Waste Collection Centres KML",
        sourceUrl: KSPCB_DATASET_PAGE,
        lastVerified: nowIso,
        dedupHash: hash,
      });
    }
    logs.push({
      id: `imp-kspcb-${Date.now()}`,
      datasetName: "Karnataka - E-Waste Collection Centres KML (KSPCB)",
      sourceUrl: KSPCB_DATASET_PAGE,
      importDate: nowIso,
      recordsImported: collectionCentres.length,
      recordsUpdated: 0,
      recordsRejected: ccRejected,
      recordsDuplicate: ccDup,
      importStatus: collectionCentres.length > 0 ? "success" : "failed",
      errorDetails: null,
    });
  } else {
    console.log("3/3 Probing OpenCity for KSPCB Collection Centres KML...");
    let probeStatus = 0;
    try {
      const probe = await fetch(KSPCB_DATASET_PAGE, {
        headers: { "User-Agent": "Mozilla/5.0" },
      });
      probeStatus = probe.status;
    } catch {
      probeStatus = 0;
    }
    const reason =
      probeStatus === 403
        ? "Automated HTTP download blocked by Cloudflare Turnstile (HTTP 403) on data.opencity.in. Download 'Karnataka - E-Waste Collection Centres KML' manually in a browser and import via Admin Console or --centres-file."
        : `Could not retrieve KML automatically (status ${probeStatus}). Use Admin Console upload or --centres-file.`;
    console.warn(`   Notice: ${reason}`);
    logs.push({
      id: `imp-kspcb-${Date.now()}`,
      datasetName: "Karnataka - E-Waste Collection Centres KML (KSPCB)",
      sourceUrl: KSPCB_DATASET_PAGE,
      importDate: nowIso,
      recordsImported: 0,
      recordsUpdated: 0,
      recordsRejected: 0,
      recordsDuplicate: 0,
      importStatus: "blocked",
      errorDetails: reason,
    });
  }

  fs.writeFileSync(
    path.join(OUT_DIR, "kspcb-collection-centres.json"),
    JSON.stringify(collectionCentres, null, 2)
  );
  fs.writeFileSync(path.join(OUT_DIR, "import-audit.json"), JSON.stringify(logs, null, 2));

  // -----------------------------------------------------------------------
  // 4. OPTIONAL SUPABASE BATCH UPSERT (when SUPABASE_URL & KEY exist)
  // -----------------------------------------------------------------------
  const sbUrl = process.env.SUPABASE_URL?.trim();
  const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (sbUrl && sbKey) {
    console.log("4/4 Pushing batches to Supabase PostgreSQL...");
    const { createClient } = await import("@supabase/supabase-js");
    const sb = createClient(sbUrl, sbKey, { auth: { persistSession: false } });

    const chunked = (arr, size = 50) => {
      const out = [];
      for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
      return out;
    };

    for (const batch of chunked(wards, 40)) {
      const payload = batch.map((w) => ({
        ward_number: w.wardNumber,
        ward_name: w.name,
        corporation: w.corporation,
        zone: w.zone,
        division: w.division,
        subdivision: w.subdivision,
        assembly_constituency: w.assemblyConstituency,
        population: w.population,
        boundary_geojson: w.boundaryGeojson,
        centroid_latitude: w.centroidLat,
        centroid_longitude: w.centroidLng,
        source: w.source,
        source_url: w.sourceUrl,
        last_updated: w.lastUpdated,
      }));
      const { error } = await sb
        .from("wards")
        .upsert(payload, { onConflict: "ward_number,corporation" });
      if (error) throw new Error(`Supabase wards upsert error: ${error.message}`);
    }

    for (const batch of chunked(recyclers, 50)) {
      const payload = batch.map((r) => ({
        recycler_name: r.recyclerName,
        registered_address: r.registeredAddress,
        district: r.district,
        state: r.state,
        latitude: r.latitude,
        longitude: r.longitude,
        installed_capacity_mta: r.installedCapacityMta,
        contact_number: r.contactNumber,
        email: r.email,
        registration_status: r.registrationStatus,
        authorization_source: r.authorizationSource,
        coordinate_source: r.coordinateSource,
        source_url: r.sourceUrl,
        last_verified: r.lastVerified,
        dedup_hash: r.dedupHash,
      }));
      const { error } = await sb
        .from("recyclers")
        .upsert(payload, { onConflict: "dedup_hash" });
      if (error) throw new Error(`Supabase recyclers upsert error: ${error.message}`);
    }

    if (collectionCentres.length > 0) {
      for (const batch of chunked(collectionCentres, 50)) {
        const payload = batch.map((c) => ({
          centre_name: c.name,
          address: c.address,
          latitude: c.lat,
          longitude: c.lng,
          district: c.district,
          corporation: c.corporation,
          contact_number: c.contactNumber,
          centre_type: c.type,
          verification_status: c.verificationStatus,
          coordinate_source: c.coordinateSource,
          source: c.source,
          source_url: c.sourceUrl,
          last_verified: c.lastVerified,
          dedup_hash: c.dedupHash,
        }));
        const { error } = await sb
          .from("collection_centres")
          .upsert(payload, { onConflict: "dedup_hash" });
        if (error) throw new Error(`Supabase collection_centres upsert error: ${error.message}`);
      }
    }

    await sb.from("data_import_logs").insert(
      logs.map((l) => ({
        dataset_name: l.datasetName,
        source_url: l.sourceUrl,
        import_date: l.importDate,
        records_imported: l.recordsImported,
        records_updated: l.recordsUpdated,
        records_rejected: l.recordsRejected,
        records_duplicate: l.recordsDuplicate,
        import_status: l.importStatus,
        error_details: l.errorDetails,
      }))
    );

    const { count: wardCount } = await sb.from("wards").select("id", { count: "exact", head: true });
    const { count: recCount } = await sb.from("recyclers").select("id", { count: "exact", head: true });
    console.log(`   Verified Supabase rows -> wards: ${wardCount}, recyclers: ${recCount}`);
  } else {
    console.log("4/4 SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set; verified JSON datasets saved to public/data/.");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
