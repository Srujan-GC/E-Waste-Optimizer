import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { FILL_UNAVAILABLE_LABEL, formatFillLabel } from "./data";
import {
  computeDedupHash,
  haversineDistanceKm,
  normalizeCorporationName,
  validateCoordinates,
} from "./gisIngestion";

test("formatFillLabel honestly marks missing/unmeasured fill telemetry", () => {
  assert.equal(formatFillLabel(null), FILL_UNAVAILABLE_LABEL);
  assert.equal(formatFillLabel(undefined), FILL_UNAVAILABLE_LABEL);
  assert.equal(formatFillLabel(Number.NaN), FILL_UNAVAILABLE_LABEL);
  assert.equal(formatFillLabel(0), "0%");
  assert.equal(formatFillLabel(82.4), "82%");
});

test("validateCoordinates rejects (0,0), missing values, and out-of-bounds coordinates", () => {
  assert.equal(validateCoordinates(0, 0, "bengaluru").valid, false);
  assert.equal(validateCoordinates(null, 77.5946, "bengaluru").valid, false);
  assert.equal(validateCoordinates(28.6139, 77.209, "bengaluru").valid, false); // New Delhi
  assert.equal(validateCoordinates(12.9716, 77.5946, "bengaluru").valid, true);
});

test("computeDedupHash produces stable deterministic fingerprints", () => {
  const h1 = computeDedupHash("Croma Jayanagar 4th Block", "11th Main Road, Bengaluru 560011");
  const h2 = computeDedupHash("croma jayanagar 4th block", "11th Main Road, Bengaluru 560011");
  assert.equal(h1, h2);
  assert.equal(h1.length, 16);
});

test("normalizeCorporationName standardizes the 5 GBA 2025 City Corporations", () => {
  assert.equal(normalizeCorporationName("east"), "Bengaluru East City Corporation");
  assert.equal(normalizeCorporationName("South"), "Bengaluru South City Corporation");
  assert.equal(normalizeCorporationName("Central"), "Bengaluru Central City Corporation");
});

test("haversineDistanceKm accurately measures Jayanagar to Indiranagar distance", () => {
  const km = haversineDistanceKm(12.929932, 77.586043, 12.970548, 77.641009);
  assert.ok(km > 6 && km < 9, `Expected ~7.5 km, got ${km}`);
});

test("generated real Bengaluru datasets contain zero fabricated telemetry", () => {
  const publicDataDir = path.join(process.cwd(), "public", "data");
  const wards = JSON.parse(fs.readFileSync(path.join(publicDataDir, "gba-wards-2025.json"), "utf8"));
  const bins = JSON.parse(fs.readFileSync(path.join(publicDataDir, "real-ewaste-bins.json"), "utf8"));
  const dwccs = JSON.parse(fs.readFileSync(path.join(publicDataDir, "dwcc-centres.json"), "utf8"));
  const recyclers = JSON.parse(fs.readFileSync(path.join(publicDataDir, "cpcb-recyclers-ka.json"), "utf8"));
  const readings = JSON.parse(fs.readFileSync(path.join(publicDataDir, "bin-fill-readings.json"), "utf8"));

  assert.equal(wards.length, 369);
  assert.equal(recyclers.length, 51);
  assert.equal(dwccs.length, 12);
  assert.equal(bins.length, 21);
  assert.equal(readings.length, 0);

  for (const bin of bins) {
    assert.equal(bin.fill, null, `Bin ${bin.binCode} should have null fill until measured`);
  }
});
