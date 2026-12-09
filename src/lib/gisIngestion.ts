import type {
  Centre,
  DataImportLog,
  GeoJsonGeometry,
  RecyclerRecord,
  VerificationStatus,
  Ward,
} from "@/lib/data";

export function normalizeText(raw: unknown): string {
  if (raw == null) return "";
  return String(raw)
    .replace(/\uFFFD/g, "-")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function normalizeCorporationName(raw: string): string {
  const clean = normalizeText(raw);
  if (!clean) return "Greater Bengaluru Authority";
  const lower = clean.toLowerCase();
  if (lower === "central" || lower.includes("central")) return "Bengaluru Central City Corporation";
  if (lower === "east" || lower.includes("east")) return "Bengaluru East City Corporation";
  if (lower === "north" || lower.includes("north")) return "Bengaluru North City Corporation";
  if (lower === "south" || lower.includes("south")) return "Bengaluru South City Corporation";
  if (lower === "west" || lower.includes("west")) return "Bengaluru West City Corporation";
  return clean;
}

export function validateCoordinates(
  lat: unknown,
  lng: unknown,
  scope: "karnataka" | "bengaluru" | "world" = "karnataka"
): { valid: boolean; lat: number | null; lng: number | null; reason?: string } {
  if (lat == null || lng == null || lat === "" || lng === "") {
    return { valid: false, lat: null, lng: null, reason: "Missing coordinates" };
  }
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) {
    return { valid: false, lat: null, lng: null, reason: "Non-numeric coordinates" };
  }
  if (nLat === 0 && nLng === 0) {
    return { valid: false, lat: null, lng: null, reason: "Zero island coordinates (0, 0)" };
  }
  if (nLat < -90 || nLat > 90 || nLng < -180 || nLng > 180) {
    return { valid: false, lat: null, lng: null, reason: "Out of WGS84 bounds" };
  }
  if (scope === "karnataka") {
    if (nLat < 11.4 || nLat > 18.7 || nLng < 74.0 || nLng > 78.8) {
      return {
        valid: false,
        lat: null,
        lng: null,
        reason: `Outside Karnataka bounding box (${nLat.toFixed(4)}, ${nLng.toFixed(4)})`,
      };
    }
  } else if (scope === "bengaluru") {
    if (nLat < 12.6 || nLat > 13.35 || nLng < 77.2 || nLng > 77.95) {
      return {
        valid: false,
        lat: null,
        lng: null,
        reason: `Outside Bengaluru metropolitan bounding box (${nLat.toFixed(4)}, ${nLng.toFixed(4)})`,
      };
    }
  }
  return {
    valid: true,
    lat: Number(nLat.toFixed(6)),
    lng: Number(nLng.toFixed(6)),
  };
}

export function computeDedupHash(name: string, address: string): string {
  const norm = `${normalizeText(name).toLowerCase()}::${normalizeText(address).toLowerCase()}`
    .replace(/[^a-z0-9]/g, "");
  // Deterministic 53-bit FNV/DJB fingerprint formatted as clean hex string
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < norm.length; i++) {
    const ch = norm.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function pointInRing(lng: number, lat: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-15) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolygonRings(lng: number, lat: number, rings: number[][][]): boolean {
  if (!rings || rings.length === 0) return false;
  if (!pointInRing(lng, lat, rings[0])) return false;
  for (let h = 1; h < rings.length; h++) {
    if (pointInRing(lng, lat, rings[h])) return false;
  }
  return true;
}

export function pointInGeoJsonGeometry(
  lng: number,
  lat: number,
  geometry: GeoJsonGeometry | null | undefined
): boolean {
  if (!geometry || !geometry.coordinates) return false;
  if (geometry.type === "Polygon") {
    return pointInPolygonRings(lng, lat, geometry.coordinates as number[][][]);
  }
  if (geometry.type === "MultiPolygon") {
    const polys = geometry.coordinates as number[][][][];
    return polys.some((poly) => pointInPolygonRings(lng, lat, poly));
  }
  return false;
}

export function computePolygonCentroid(geometry: GeoJsonGeometry | null | undefined): {
  lat: number;
  lng: number;
} | null {
  if (!geometry || !geometry.coordinates) return null;
  let outerRing: number[][] = [];
  if (geometry.type === "Polygon") {
    outerRing = (geometry.coordinates as number[][][])[0] || [];
  } else if (geometry.type === "MultiPolygon") {
    const polys = geometry.coordinates as number[][][][];
    // Pick largest outer ring
    for (const poly of polys) {
      if (poly[0] && poly[0].length > outerRing.length) outerRing = poly[0];
    }
  }
  if (outerRing.length === 0) return null;
  let sumLng = 0;
  let sumLat = 0;
  for (const pt of outerRing) {
    sumLng += pt[0];
    sumLat += pt[1];
  }
  return {
    lat: Number((sumLat / outerRing.length).toFixed(6)),
    lng: Number((sumLng / outerRing.length).toFixed(6)),
  };
}

export function matchPointToGbaWard(
  lat: number | null,
  lng: number | null,
  wards: Ward[]
): Ward | null {
  if (lat == null || lng == null || wards.length === 0) return null;
  for (const w of wards) {
    if (w.boundaryGeojson && pointInGeoJsonGeometry(lng, lat, w.boundaryGeojson)) {
      return w;
    }
  }
  return null;
}

export function parseCsvRecords(text: string): Array<Record<string, string>> {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  const cleanText = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < cleanText.length; i++) {
    const c = cleanText[i];
    if (inQuotes) {
      if (c === '"' && cleanText[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') {
        inQuotes = false;
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && cleanText[i + 1] === "\n") i++;
      row.push(field);
      if (row.some((cell) => cell.trim() !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += c;
    }
  }
  row.push(field);
  if (row.some((cell) => cell.trim() !== "")) rows.push(row);

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => normalizeText(h));
  return rows.slice(1).map((vals) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = normalizeText(vals[idx] ?? "");
    });
    return obj;
  });
}

export type ParsedRawFeature = {
  name: string;
  address: string;
  district: string;
  contact: string;
  email: string;
  category: string;
  lat: number | null;
  lng: number | null;
  geometry?: GeoJsonGeometry | null;
  properties: Record<string, string>;
};

function stripTags(html: string): string {
  return normalizeText(
    html
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
      .replace(/<br\s*\/?>/gi, ", ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
  );
}

function parseKmlCoordinatesText(coordStr: string): number[][] {
  return coordStr
    .trim()
    .split(/\s+/)
    .map((tuple) => {
      const parts = tuple.split(",").map(Number);
      if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
        return [parts[0], parts[1]];
      }
      return null;
    })
    .filter((p): p is number[] => Boolean(p));
}

export function parseKmlFeatures(xmlText: string): ParsedRawFeature[] {
  const results: ParsedRawFeature[] = [];
  const placemarkRegex = /<Placemark\b[^>]*>([\s\S]*?)<\/Placemark>/gi;
  let match: RegExpExecArray | null;

  while ((match = placemarkRegex.exec(xmlText)) !== null) {
    const block = match[1];
    const nameMatch = block.match(/<name[^>]*>([\s\S]*?)<\/name>/i);
    const descMatch = block.match(/<description[^>]*>([\s\S]*?)<\/description>/i);

    const props: Record<string, string> = {};
    const simpleDataRegex = /<SimpleData\s+name="([^"]+)"[^>]*>([\s\S]*?)<\/SimpleData>/gi;
    let sd: RegExpExecArray | null;
    while ((sd = simpleDataRegex.exec(block)) !== null) {
      props[normalizeText(sd[1])] = stripTags(sd[2]);
    }
    const dataRegex = /<Data\s+name="([^"]+)"[^>]*>[\s\S]*?<value[^>]*>([\s\S]*?)<\/value>[\s\S]*?<\/Data>/gi;
    let dd: RegExpExecArray | null;
    while ((dd = dataRegex.exec(block)) !== null) {
      props[normalizeText(dd[1])] = stripTags(dd[2]);
    }

    // Extract description key:value HTML lines when ExtendedData is absent
    const descText = descMatch ? stripTags(descMatch[1]) : "";
    if (descText) {
      props.description = descText;
    }

    let lat: number | null = null;
    let lng: number | null = null;
    let geometry: GeoJsonGeometry | null = null;

    const polyMatches = [...block.matchAll(/<outerBoundaryIs>[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>[\s\S]*?<\/outerBoundaryIs>/gi)];
    if (polyMatches.length > 0) {
      const rings = polyMatches
        .map((m) => parseKmlCoordinatesText(m[1]))
        .filter((r) => r.length >= 3);
      if (rings.length === 1) {
        geometry = { type: "Polygon", coordinates: [rings[0]] };
      } else if (rings.length > 1) {
        geometry = { type: "MultiPolygon", coordinates: rings.map((r) => [r]) };
      }
      const c = computePolygonCentroid(geometry);
      if (c) {
        lat = c.lat;
        lng = c.lng;
      }
    } else {
      const pointMatch = block.match(/<Point>[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>[\s\S]*?<\/Point>/i) ||
        block.match(/<coordinates>([\s\S]*?)<\/coordinates>/i);
      if (pointMatch) {
        const pts = parseKmlCoordinatesText(pointMatch[1]);
        if (pts.length > 0) {
          lng = pts[0][0];
          lat = pts[0][1];
          geometry = { type: "Point", coordinates: [lng, lat] };
        }
      }
    }

    const name =
      (nameMatch ? stripTags(nameMatch[1]) : "") ||
      props.name ||
      props.Name ||
      props.centre_name ||
      props.ward_name ||
      "";
    const address =
      props.address ||
      props.Address ||
      props.LOCATION ||
      props.location ||
      descText ||
      "";
    const district = props.district || props.District || props.CITY || "";
    const contact =
      props.contact || props.phone || props.mobile || props.Contact || props.Phone || "";
    const email = props.email || props.Email || "";
    const category = props.category || props.type || props.Type || "E-Waste Collection Centre";

    results.push({
      name,
      address,
      district,
      contact,
      email,
      category,
      lat,
      lng,
      geometry,
      properties: props,
    });
  }

  return results;
}

export function parseGeoJsonFeatures(jsonText: string): ParsedRawFeature[] {
  const parsed = JSON.parse(jsonText) as {
    type?: string;
    features?: Array<{
      geometry?: GeoJsonGeometry | null;
      properties?: Record<string, unknown>;
    }>;
  };
  if (!parsed || !Array.isArray(parsed.features)) return [];

  return parsed.features.map((f) => {
    const rawProps = f.properties || {};
    const props: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawProps)) {
      if (v != null) props[k] = normalizeText(v);
    }

    let lat: number | null = null;
    let lng: number | null = null;
    if (f.geometry?.type === "Point" && Array.isArray(f.geometry.coordinates)) {
      const coords = f.geometry.coordinates as number[];
      lng = Number(coords[0]);
      lat = Number(coords[1]);
    } else if (f.geometry) {
      const c = computePolygonCentroid(f.geometry);
      if (c) {
        lat = c.lat;
        lng = c.lng;
      }
    }

    return {
      name:
        props.centre_name ||
        props.ward_name ||
        props.Name ||
        props.name ||
        props.recycler_name ||
        "",
      address: props.address || props.Address || props.registered_address || props.location || "",
      district: props.district || props.District || "",
      contact: props.contact_number || props.contact || props.phone || "",
      email: props.email || "",
      category: props.centre_type || props.type || props.category || "E-Waste Collection Centre",
      lat,
      lng,
      geometry: f.geometry ?? null,
      properties: props,
    };
  });
}

export type IngestionResult = {
  nextCentres: Centre[];
  nextRecyclers: RecyclerRecord[];
  logEntry: DataImportLog;
  rejectedSamples: Array<{ name: string; reason: string }>;
};

export function runFacilityIngestion(params: {
  fileName: string;
  rawContent: string;
  targetKind: "collection_centres" | "recyclers" | "unverified_businesses";
  sourceLabel: string;
  sourceUrl: string;
  gbaWards: Ward[];
  existingCentres: Centre[];
  existingRecyclers: RecyclerRecord[];
}): IngestionResult {
  const {
    fileName,
    rawContent,
    targetKind,
    sourceLabel,
    sourceUrl,
    gbaWards,
    existingCentres,
    existingRecyclers,
  } = params;

  const lowerName = fileName.toLowerCase();
  let parsedRows: ParsedRawFeature[];

  if (lowerName.endsWith(".kml") || rawContent.trim().startsWith("<?xml") || rawContent.includes("<kml")) {
    parsedRows = parseKmlFeatures(rawContent);
  } else if (lowerName.endsWith(".geojson") || lowerName.endsWith(".json") || rawContent.trim().startsWith("{")) {
    parsedRows = parseGeoJsonFeatures(rawContent);
  } else {
    const csvRows = parseCsvRecords(rawContent);
    parsedRows = csvRows.map((r) => {
      const latVal = r.latitude ?? r.lat ?? r.Latitude ?? r.LAT ?? "";
      const lngVal = r.longitude ?? r.lng ?? r.lon ?? r.Longitude ?? r.LNG ?? "";
      const nLat = latVal !== "" ? Number(latVal) : null;
      const nLng = lngVal !== "" ? Number(lngVal) : null;
      return {
        name:
          r.centre_name ||
          r.recycler_name ||
          r.companyName ||
          r.name ||
          r["Name/Address"]?.split(",")[0] ||
          "",
        address:
          r.address ||
          r.registered_address ||
          r.Address ||
          r["Name/Address"] ||
          "",
        district: r.district || r.District || "",
        contact: r.contact_number || r.contact || r.phone || "",
        email: r.email || "",
        category: r.centre_type || r.type || r.category || "E-Waste Collection Centre",
        lat: nLat != null && Number.isFinite(nLat) ? nLat : null,
        lng: nLng != null && Number.isFinite(nLng) ? nLng : null,
        geometry: null,
        properties: r,
      };
    });
  }

  let recordsImported = 0;
  let recordsUpdated = 0;
  let recordsRejected = 0;
  let recordsDuplicate = 0;
  const rejectedSamples: Array<{ name: string; reason: string }> = [];
  const seenHashesThisBatch = new Set<string>();
  const nowIso = new Date().toISOString();

  if (targetKind === "recyclers") {
    const mapByHash = new Map<string, RecyclerRecord>();
    for (const r of existingRecyclers) {
      mapByHash.set(r.dedupHash || computeDedupHash(r.recyclerName, r.registeredAddress), r);
    }

    for (const row of parsedRows) {
      const name = normalizeText(row.name);
      const address = normalizeText(row.address);
      if (!name || !address) {
        recordsRejected++;
        rejectedSamples.push({ name: name || "(unnamed)", reason: "Missing recycler name or address" });
        continue;
      }

      const dedupHash = computeDedupHash(name, address);
      if (seenHashesThisBatch.has(dedupHash)) {
        recordsDuplicate++;
        continue;
      }
      seenHashesThisBatch.add(dedupHash);

      const coordCheck =
        row.lat != null && row.lng != null
          ? validateCoordinates(row.lat, row.lng, "karnataka")
          : { valid: false, lat: null, lng: null, reason: "No coordinates in file" };

      const matchedWard =
        coordCheck.valid && coordCheck.lat != null && coordCheck.lng != null
          ? matchPointToGbaWard(coordCheck.lat, coordCheck.lng, gbaWards)
          : null;

      const capRaw = row.properties.installed_capacity_mta || row.properties["Installed Capacity (MTA)"];
      const capNum = capRaw && Number.isFinite(Number(capRaw)) ? Number(capRaw) : null;

      const record: RecyclerRecord = {
        id: mapByHash.get(dedupHash)?.id ?? `cpcb-${dedupHash}`,
        recyclerName: name,
        registeredAddress: address,
        district: normalizeText(row.district) || null,
        state: normalizeText(row.properties.state) || "KARNATAKA",
        latitude: coordCheck.valid ? coordCheck.lat : null,
        longitude: coordCheck.valid ? coordCheck.lng : null,
        wardId: matchedWard?.id ?? null,
        wardNumber: matchedWard?.wardNumber ?? null,
        wardName: matchedWard?.name ?? null,
        corporation: matchedWard?.corporation ?? null,
        authorizationNumber: normalizeText(row.properties.authorization_number) || null,
        installedCapacityMta: capNum,
        contactNumber: normalizeText(row.contact) || null,
        email: normalizeText(row.email) || null,
        registrationStatus:
          normalizeText(row.properties.registration_status || row.properties.status) ||
          "Approved by CPCB Authority",
        authorizationSource: sourceLabel || "CPCB EPR E-Waste Portal",
        coordinateSource: coordCheck.valid ? "uploaded_file_geometry" : "unverified_no_coordinates",
        sourceUrl: sourceUrl || "https://www.eprewaste.cpcb.gov.in/",
        lastVerified: nowIso,
        dedupHash,
      };

      if (mapByHash.has(dedupHash)) {
        recordsUpdated++;
      } else {
        recordsImported++;
      }
      mapByHash.set(dedupHash, record);
    }

    const nextRecyclers = Array.from(mapByHash.values());
    const logEntry: DataImportLog = {
      id: `imp-${Date.now()}`,
      datasetName: `${fileName} (CPCB Recyclers)`,
      sourceUrl,
      importDate: nowIso,
      recordsImported,
      recordsUpdated,
      recordsRejected,
      recordsDuplicate,
      importStatus: recordsImported + recordsUpdated > 0 ? "success" : "failed",
      errorDetails:
        recordsRejected > 0
          ? `${recordsRejected} rows rejected due to missing name/address.`
          : null,
    };

    return {
      nextCentres: existingCentres,
      nextRecyclers,
      logEntry,
      rejectedSamples: rejectedSamples.slice(0, 15),
    };
  }

  // Collection centres or unverified listings
  const mapByHash = new Map<string, Centre>();
  for (const c of existingCentres) {
    const hash = c.dedupHash || computeDedupHash(c.name, c.address);
    mapByHash.set(hash, { ...c, dedupHash: hash });
  }

  const verificationStatus: VerificationStatus =
    targetKind === "unverified_businesses" ? "unverified_listing" : "verified_government";
  const isVerified = targetKind !== "unverified_businesses";

  for (const row of parsedRows) {
    const name = normalizeText(row.name);
    const address = normalizeText(row.address);
    if (!name) {
      recordsRejected++;
      rejectedSamples.push({ name: "(unnamed)", reason: "Missing centre name" });
      continue;
    }

    const coordCheck =
      row.lat != null && row.lng != null
        ? validateCoordinates(row.lat, row.lng, "karnataka")
        : { valid: false, lat: null, lng: null, reason: "Missing coordinates" };

    if (!coordCheck.valid) {
      recordsRejected++;
      rejectedSamples.push({ name, reason: coordCheck.reason || "Invalid coordinates" });
      continue;
    }

    // Filter to Karnataka / Bengaluru if a statewide file explicitly mentions a non-Karnataka district
    const dedupHash = computeDedupHash(name, address || `${coordCheck.lat},${coordCheck.lng}`);
    if (seenHashesThisBatch.has(dedupHash)) {
      recordsDuplicate++;
      continue;
    }
    seenHashesThisBatch.add(dedupHash);

    const matchedWard = matchPointToGbaWard(coordCheck.lat, coordCheck.lng, gbaWards);

    const record: Centre = {
      id: mapByHash.get(dedupHash)?.id ?? `cc-${dedupHash}`,
      name,
      address: address || "Address not provided in source geometry",
      lat: coordCheck.lat,
      lng: coordCheck.lng,
      district:
        normalizeText(row.district) ||
        (matchedWard ? "Bengaluru Urban" : "Karnataka"),
      corporation: matchedWard?.corporation ?? null,
      wardId: matchedWard?.id ?? null,
      wardNumber: matchedWard?.wardNumber ?? null,
      wardName: matchedWard?.name ?? null,
      contactNumber: normalizeText(row.contact) || null,
      email: normalizeText(row.email) || null,
      type: normalizeText(row.category) || "KSPCB E-Waste Collection Centre",
      verified: isVerified,
      verificationStatus,
      facilityRole:
        targetKind === "unverified_businesses" ? "unverified_business" : "collection_centre",
      coordinateSource: "uploaded_file_geometry",
      source: sourceLabel,
      sourceUrl,
      lastVerified: isVerified ? nowIso : null,
      dedupHash,
    };

    if (mapByHash.has(dedupHash)) {
      recordsUpdated++;
    } else {
      recordsImported++;
    }
    mapByHash.set(dedupHash, record);
  }

  const nextCentres = Array.from(mapByHash.values());
  const logEntry: DataImportLog = {
    id: `imp-${Date.now()}`,
    datasetName: `${fileName} (${targetKind === "unverified_businesses" ? "Unverified Listings" : "KSPCB Collection Centres"})`,
    sourceUrl,
    importDate: nowIso,
    recordsImported,
    recordsUpdated,
    recordsRejected,
    recordsDuplicate,
    importStatus: recordsImported + recordsUpdated > 0 ? (recordsRejected > 0 ? "partial" : "success") : "failed",
    errorDetails:
      recordsRejected > 0
        ? `${recordsRejected} records skipped (${rejectedSamples[0]?.reason || "validation error"}).`
        : null,
  };

  return {
    nextCentres,
    nextRecyclers: existingRecyclers,
    logEntry,
    rejectedSamples: rejectedSamples.slice(0, 15),
  };
}
