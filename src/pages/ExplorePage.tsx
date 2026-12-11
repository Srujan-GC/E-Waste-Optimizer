import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Compass,
  ExternalLink,
  Layers,
  LocateFixed,
  MapPin,
  Navigation,
  RotateCw,
  ShieldCheck,
  X,
} from "lucide-react";
import MapLoader from "@/components/MapLoader";
import { AnimatedNumber, Reveal } from "@/components/ScrollReveal";
import {
  InteractiveTiltCard,
  MOTION_EASE,
  MagneticLink,
} from "@/components/MotionPrimitives";
import {
  DATA_CHANGE_EVENT,
  fetchBins,
  fetchCentres,
  fetchDwccs,
  fetchRecyclers,
  fetchWards,
} from "@/lib/api";
import {
  requestCurrentBrowserPosition,
  type GeolocationFailure,
} from "@/lib/browserGeolocation";
import {
  type Centre,
  type DwccCentre,
  type EwasteBin,
  type RecyclerRecord,
  type Ward,
  formatFillLabel,
} from "@/lib/data";
import { buildGoogleMapsDirectionsUrl } from "@/lib/googleGeocoding";
import { haversineDistanceKm } from "@/lib/gisIngestion";

type MapFilter = "all" | "recyclers" | "dwcc" | "centres" | "unverified" | "bins" | "needs_pickup";

type NearestItem = {
  kind: "recycler" | "centre" | "dwcc";
  id: string | number;
  name: string;
  address: string;
  lat: number;
  lng: number;
  distanceKm: number;
  badgeLabel: string;
  wardLabel?: string;
  verified: boolean;
  acceptsEwaste?: boolean;
};

export default function ExplorePage() {
  const [searchParams] = useSearchParams();
  const initialQuery = searchParams.get("q") || "";
  const initialWardParam = searchParams.get("ward") || "";
  const initialLayer = (searchParams.get("layer") as MapFilter) || "all";

  const [centres, setCentres] = useState<Centre[]>([]);
  const [recyclers, setRecyclers] = useState<RecyclerRecord[]>([]);
  const [dwccs, setDwccs] = useState<DwccCentre[]>([]);
  const [bins, setBins] = useState<EwasteBin[]>([]);
  const [wards, setWards] = useState<Ward[]>([]);

  const [filter, setFilter] = useState<MapFilter>(
    ["all", "recyclers", "dwcc", "centres", "unverified", "bins", "needs_pickup"].includes(initialLayer)
      ? initialLayer
      : "all"
  );
  const [query, setQuery] = useState(initialQuery);
  const [corpFilter, setCorpFilter] = useState("All corporations");
  const [selectedWardName, setSelectedWardName] = useState<string>(initialQuery);
  const [showWardBoundaries, setShowWardBoundaries] = useState(true);
  const [selectedBinId, setSelectedBinId] = useState<number | string | null>(null);
  const [manualFocus, setManualFocus] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    key?: number;
  } | null>(null);

  // Explicit user-triggered geolocation state (never runs automatically on load)
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [geoLabel, setGeoLabel] = useState("");
  const [geoFailure, setGeoFailure] = useState<GeolocationFailure | null>(null);
  const [geoBusy, setGeoBusy] = useState(false);
  const geoInFlightRef = useRef(false);
  const focusNonceRef = useRef(0);

  useEffect(() => {
    let active = true;
    const load = () => {
      Promise.all([fetchCentres(), fetchRecyclers(), fetchBins(), fetchWards(), fetchDwccs()]).then(
        ([c, r, b, w, d]) => {
          if (!active) return;
          setCentres(c);
          setRecyclers(r);
          setBins(b);
          setWards(w);
          setDwccs(d);
          if (initialWardParam) {
            const matched = w.find(
              (ward) =>
                String(ward.wardNumber) === initialWardParam ||
                ward.name.toLowerCase() === initialWardParam.toLowerCase()
            );
            if (matched) {
              setSelectedWardName(matched.name);
              setCorpFilter(matched.corporation);
            }
          }
        }
      );
    };
    load();
    window.addEventListener(DATA_CHANGE_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(DATA_CHANGE_EVENT, load);
    };
  }, [initialWardParam]);

  const corporations = useMemo(
    () => [
      "All corporations",
      ...Array.from(new Set(wards.map((w) => w.corporation).filter(Boolean))).sort(),
    ],
    [wards]
  );

  const wardsInCorp = useMemo(() => {
    const base =
      corpFilter === "All corporations"
        ? wards
        : wards.filter((w) => w.corporation === corpFilter);
    return [...base].sort((a, b) => (a.wardNumber ?? a.id) - (b.wardNumber ?? b.id));
  }, [wards, corpFilter]);

  const activeWardRecord = useMemo(() => {
    if (!selectedWardName) return null;
    return (
      wards.find((w) => w.name.toLowerCase() === selectedWardName.toLowerCase()) ?? null
    );
  }, [wards, selectedWardName]);

  const highFillBinsCount = useMemo(
    () => bins.filter((b) => (b.fill != null && b.fill >= 80) || b.status === "needs_pickup").length,
    [bins]
  );

  const verifiedCentres = useMemo(
    () => centres.filter((c) => c.verified && c.verificationStatus !== "unverified_listing"),
    [centres]
  );
  const unverifiedCentres = useMemo(
    () => centres.filter((c) => !c.verified || c.verificationStatus === "unverified_listing"),
    [centres]
  );

  const filteredWardsForMap = useMemo(() => {
    if (corpFilter === "All corporations") return wards;
    return wards.filter((w) => w.corporation === corpFilter);
  }, [wards, corpFilter]);

  const filteredBins = useMemo(() => {
    if (
      filter === "centres" ||
      filter === "recyclers" ||
      filter === "dwcc" ||
      filter === "unverified"
    ) {
      return [];
    }
    const q = query.trim().toLowerCase();
    return bins.filter((b) => {
      const matchesWard =
        !selectedWardName || b.wardName.toLowerCase() === selectedWardName.toLowerCase();
      const matchesQuery =
        !q ||
        b.name.toLowerCase().includes(q) ||
        b.wardName.toLowerCase().includes(q) ||
        b.address.toLowerCase().includes(q);
      if (!matchesWard || !matchesQuery) return false;
      if (filter === "needs_pickup") {
        return (b.fill != null && b.fill >= 80) || b.status === "needs_pickup";
      }
      return true;
    });
  }, [bins, filter, query, selectedWardName]);

  const filteredCentres = useMemo(() => {
    if (
      filter === "bins" ||
      filter === "needs_pickup" ||
      filter === "recyclers" ||
      filter === "dwcc"
    ) {
      return [];
    }
    const q = query.trim().toLowerCase();
    return centres.filter((c) => {
      if (filter === "centres" && (!c.verified || c.verificationStatus === "unverified_listing")) {
        return false;
      }
      if (
        filter === "unverified" &&
        c.verified &&
        c.verificationStatus !== "unverified_listing"
      ) {
        return false;
      }
      if (
        corpFilter !== "All corporations" &&
        c.corporation &&
        c.corporation !== corpFilter
      ) {
        return false;
      }
      if (
        selectedWardName &&
        c.wardName &&
        c.wardName.toLowerCase() !== selectedWardName.toLowerCase() &&
        !c.address.toLowerCase().includes(selectedWardName.toLowerCase())
      ) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q) ||
        (c.wardName?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [centres, filter, query, corpFilter, selectedWardName]);

  const filteredDwccs = useMemo(() => {
    if (filter !== "all" && filter !== "dwcc") return [];
    const q = query.trim().toLowerCase();
    return dwccs.filter((d) => {
      if (corpFilter !== "All corporations" && d.corporation && d.corporation !== corpFilter) {
        return false;
      }
      if (
        selectedWardName &&
        d.wardName &&
        d.wardName.toLowerCase() !== selectedWardName.toLowerCase() &&
        !d.address.toLowerCase().includes(selectedWardName.toLowerCase())
      ) {
        return false;
      }
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.address.toLowerCase().includes(q) ||
        (d.wardName?.toLowerCase().includes(q) ?? false) ||
        (d.locality?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [dwccs, filter, query, corpFilter, selectedWardName]);

  const filteredRecyclers = useMemo(() => {
    if (
      filter === "bins" ||
      filter === "needs_pickup" ||
      filter === "centres" ||
      filter === "dwcc" ||
      filter === "unverified"
    ) {
      return [];
    }
    const q = query.trim().toLowerCase();
    return recyclers.filter((r) => {
      if (
        corpFilter !== "All corporations" &&
        r.corporation !== corpFilter
      ) {
        return false;
      }
      if (selectedWardName) {
        const matchesWard =
          r.wardName?.toLowerCase() === selectedWardName.toLowerCase() ||
          r.registeredAddress.toLowerCase().includes(selectedWardName.toLowerCase());
        if (!matchesWard) return false;
      }
      if (!q) return true;
      return (
        r.recyclerName.toLowerCase().includes(q) ||
        r.registeredAddress.toLowerCase().includes(q) ||
        (r.district?.toLowerCase().includes(q) ?? false) ||
        (r.wardName?.toLowerCase().includes(q) ?? false) ||
        (r.authorizationNumber?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [recyclers, filter, query, corpFilter, selectedWardName]);

  const geocodedFilteredRecyclers = useMemo(
    () => filteredRecyclers.filter((r) => r.latitude != null && r.longitude != null),
    [filteredRecyclers]
  );

  const addressOnlyRecyclers = useMemo(
    () => filteredRecyclers.filter((r) => r.latitude == null || r.longitude == null),
    [filteredRecyclers]
  );

  const selectedBin = useMemo(
    () => bins.find((b) => selectedBinId != null && String(b.id) === String(selectedBinId)) ?? null,
    [bins, selectedBinId]
  );

  const focusTarget = useMemo(() => {
    if (manualFocus) return manualFocus;
    if (activeWardRecord?.centroidLat && activeWardRecord?.centroidLng) {
      return { lat: activeWardRecord.centroidLat, lng: activeWardRecord.centroidLng, zoom: 13 };
    }
    const geocodedBins = filteredBins.filter(
      (b): b is EwasteBin & { lat: number; lng: number } => b.lat != null && b.lng != null
    );
    if (selectedWardName && geocodedBins.length > 0) {
      const avgLat = geocodedBins.reduce((s, b) => s + b.lat, 0) / geocodedBins.length;
      const avgLng = geocodedBins.reduce((s, b) => s + b.lng, 0) / geocodedBins.length;
      return { lat: avgLat, lng: avgLng, zoom: 13 };
    }
    return null;
  }, [manualFocus, activeWardRecord, selectedWardName, filteredBins]);

  // Nearest verified facilities calculation (only runs when user explicitly provides/picks a reference point)
  const nearestFacilities = useMemo<NearestItem[]>(() => {
    if (!userLocation) return [];
    const items: NearestItem[] = [];

    for (const c of verifiedCentres) {
      if (c.lat == null || c.lng == null) continue;
      items.push({
        kind: "centre",
        id: c.id,
        name: c.name,
        address: c.address,
        lat: c.lat,
        lng: c.lng,
        distanceKm: haversineDistanceKm(userLocation.lat, userLocation.lng, c.lat, c.lng),
        badgeLabel: "KSPCB Collection Centre",
        wardLabel: c.wardName ? `GBA Ward ${c.wardNumber ?? ""} ${c.wardName}`.trim() : undefined,
        verified: true,
      });
    }

    for (const r of recyclers) {
      if (r.latitude == null || r.longitude == null) continue;
      items.push({
        kind: "recycler",
        id: r.id,
        name: r.recyclerName,
        address: r.registeredAddress,
        lat: r.latitude,
        lng: r.longitude,
        distanceKm: haversineDistanceKm(
          userLocation.lat,
          userLocation.lng,
          r.latitude,
          r.longitude
        ),
        badgeLabel: "CPCB Registered Recycler",
        wardLabel: r.wardName
          ? `GBA Ward #${r.wardNumber ?? ""} ${r.wardName}`.trim()
          : r.district || undefined,
        verified: true,
      });
    }

    for (const d of dwccs) {
      if (!d.acceptsEwaste || d.lat == null || d.lng == null) continue;
      items.push({
        kind: "dwcc",
        id: d.id,
        name: d.name,
        address: d.address,
        lat: d.lat,
        lng: d.lng,
        distanceKm: haversineDistanceKm(userLocation.lat, userLocation.lng, d.lat, d.lng),
        badgeLabel: "BBMP DWCC · E-Waste Drop-Off",
        wardLabel: d.wardName ? `GBA Ward #${d.wardNumber ?? ""} ${d.wardName}`.trim() : undefined,
        verified: true,
        acceptsEwaste: d.acceptsEwaste,
      });
    }

    return items.sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 6);
  }, [userLocation, verifiedCentres, recyclers, dwccs]);

  async function handleRequestGps() {
    if (geoInFlightRef.current) return;
    geoInFlightRef.current = true;
    setGeoFailure(null);
    setGeoBusy(true);
    try {
      const result = await requestCurrentBrowserPosition();
      if (result.ok) {
        const coords = {
          lat: Number(result.lat.toFixed(5)),
          lng: Number(result.lng.toFixed(5)),
        };
        setUserLocation(coords);
        setGeoLabel("Your current GPS coordinates");
        setManualFocus({ ...coords, zoom: 14, key: ++focusNonceRef.current });
      } else {
        setGeoFailure(result.failure);
      }
    } finally {
      geoInFlightRef.current = false;
      setGeoBusy(false);
    }
  }

  function handleSelectWard(ward: Ward | null) {
    setSelectedBinId(null);
    setManualFocus(null);
    if (!ward) {
      setSelectedWardName("");
      return;
    }
    setSelectedWardName((prev) =>
      prev.toLowerCase() === ward.name.toLowerCase() ? "" : ward.name
    );
  }

  const mappedRecyclerCount = useMemo(
    () => recyclers.filter((r) => r.latitude != null && r.longitude != null).length,
    [recyclers]
  );

  return (
    <div className="container">
      <div className="pagehead dashboard-header-row">
        <div>
          <span className="eyebrow">Verified Bengaluru GIS Map</span>
          <h1>Find e-waste recyclers, centres &amp; GBA wards</h1>
          <p className="muted">
            Interactive map displaying all{" "}
            <strong style={{ color: "#6ee7b7" }}>{wards.length}</strong> official Greater Bengaluru
            Authority (GBA 2025) ward boundaries,{" "}
            <strong style={{ color: "#7dd3fc" }}>{recyclers.length}</strong> CPCB-approved
            Karnataka recyclers, and verified KSPCB collection facilities.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <MagneticLink className="btn" to="/report">
            Report bin fill
          </MagneticLink>
          <MagneticLink className="btn light" to="/pickup">
            Book pickup
          </MagneticLink>
        </div>
      </div>

      <div className="toolbar" style={{ alignItems: "center" }}>
        <div style={{ position: "relative", display: "inline-flex", alignItems: "center", flex: "1 1 230px" }}>
          <input
            className="field"
            style={{ width: "100%", paddingRight: query ? 36 : 14 }}
            placeholder="Search ward, locality, CPCB recycler, or pincode…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setQuery("")}
              style={{
                position: "absolute",
                right: 10,
                border: 0,
                background: "transparent",
                cursor: "pointer",
                color: "#98aea2",
                display: "grid",
                placeItems: "center",
              }}
            >
              <X size={15} />
            </button>
          )}
        </div>

        <select
          className="field"
          aria-label="Filter by GBA City Corporation"
          value={corpFilter}
          onChange={(e) => {
            setCorpFilter(e.target.value);
            setSelectedWardName("");
            setManualFocus(null);
          }}
        >
          {corporations.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          className="field"
          aria-label="Jump to GBA Ward"
          value={selectedWardName}
          onChange={(e) => {
            setManualFocus(null);
            setSelectedWardName(e.target.value);
          }}
        >
          <option value="">All GBA wards ({wardsInCorp.length})</option>
          {wardsInCorp.map((w) => (
            <option key={w.id} value={w.name}>
              #{w.wardNumber ?? w.id} · {w.name}
            </option>
          ))}
        </select>

        <button
          type="button"
          className={`preset-btn ${showWardBoundaries ? "active" : ""}`}
          style={{ minHeight: 42, padding: "8px 14px", gap: 6 }}
          onClick={() => setShowWardBoundaries((v) => !v)}
        >
          <Layers size={14} />
          <span>Ward polygons ({wards.length})</span>
        </button>
      </div>

      <div className="toolbar" style={{ marginTop: -8, marginBottom: 18 }}>
        {(
          [
            [
              "all",
              `All mapped (${
                bins.filter((b) => b.lat != null).length +
                mappedRecyclerCount +
                centres.filter((c) => c.lat != null).length +
                dwccs.filter((d) => d.lat != null).length
              })`,
            ],
            ["bins", `Real Bins (${bins.length})`],
            ["recyclers", `CPCB Recyclers (${recyclers.length})`],
            ["centres", `Collection Centres (${verifiedCentres.length})`],
            ["dwcc", `BBMP DWCC (${dwccs.length})`],
            ["unverified", `Unverified (${unverifiedCentres.length})`],
            ["needs_pickup", `High fill (${highFillBinsCount})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`preset-btn ${filter === key ? "active" : ""}`}
            style={{ minHeight: 38, padding: "7px 13px" }}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}

        {(selectedWardName || corpFilter !== "All corporations" || query) && (
          <button
            type="button"
            className="filter-chip-btn"
            onClick={() => {
              setSelectedWardName("");
              setCorpFilter("All corporations");
              setQuery("");
              setManualFocus(null);
            }}
          >
            <span>Reset map filters</span>
            <X size={12} />
          </button>
        )}
      </div>

      <MapLoader
        wards={filteredWardsForMap}
        showWardBoundaries={showWardBoundaries}
        selectedWardId={activeWardRecord?.id ?? null}
        onSelectWard={handleSelectWard}
        centres={filteredCentres}
        recyclers={geocodedFilteredRecyclers}
        dwccs={filteredDwccs}
        bins={filteredBins}
        showCentres={filter === "all" || filter === "centres" || filter === "unverified"}
        showRecyclers={filter === "all" || filter === "recyclers"}
        showDwccs={filter === "all" || filter === "dwcc"}
        showBins={filter === "all" || filter === "bins" || filter === "needs_pickup"}
        userLocation={userLocation}
        selectedBinId={selectedBinId}
        focusTarget={focusTarget}
        onSelectBin={(bin) => setSelectedBinId(bin.id)}
        enablePlaceSearch={true}
        searchPlaceholder="Search Bengaluru locality…"
        onPlaceSelect={(place) => {
          setUserLocation({ lat: place.lat, lng: place.lng });
          setGeoLabel(place.address || place.name || "Searched place");
          setManualFocus({ lat: place.lat, lng: place.lng, zoom: 14 });
        }}
      />

      <div className="map-legend">
        <span>
          <i className="legend-dot green" /> Verified e-waste bin (Green)
        </span>
        <span>
          <i className="legend-dot sky" /> CPCB authorized recycler (Blue · {geocodedFilteredRecyclers.length})
        </span>
        <span>
          <i className="legend-dot orange" /> BBMP DWCC centre (Orange · {filteredDwccs.filter((d) => d.lat != null).length})
        </span>
        <span>
          <i className="legend-dot purple" /> Collection centre (Purple · {verifiedCentres.length})
        </span>
        <span>
          <i className="legend-dot grey" /> Historical / Unverified (Grey)
        </span>
        <span>
          <i className="legend-dot red" /> Inactive / ≥80% Pickup (Red)
        </span>
      </div>

      {/* Nearest Verified Collection & Recycler Finder */}
      <div className="nearest-finder-panel" role="region" aria-label="Nearest facility finder">
        <div className="nearest-finder-head">
          <div>
            <div className="eyebrow sky" style={{ marginBottom: 4 }}>
              <Compass size={13} /> Collection Centre &amp; Recycler Finder
            </div>
            <h2 style={{ margin: 0, fontSize: 19 }}>
              Find closest verified e-waste facility by distance
            </h2>
            <p className="small" style={{ margin: "4px 0 0" }}>
              {geoLabel
                ? `Measuring straight-line Haversine distance from: ${geoLabel}`
                : "Click below to locate your device (permission requested only on click) or measure from a GBA ward centroid."}
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn"
              onClick={handleRequestGps}
              disabled={geoBusy}
            >
              <LocateFixed size={15} />
              <span>{geoBusy ? "Locating…" : "Use my GPS location"}</span>
            </button>
            {activeWardRecord?.centroidLat && activeWardRecord?.centroidLng ? (
              <button
                type="button"
                className="btn light"
                onClick={() => {
                  const coords = {
                    lat: activeWardRecord.centroidLat!,
                    lng: activeWardRecord.centroidLng!,
                  };
                  setUserLocation(coords);
                  setGeoLabel(`GBA Ward #${activeWardRecord.wardNumber ?? activeWardRecord.id} (${activeWardRecord.name})`);
                  setGeoFailure(null);
                }}
              >
                <Navigation size={15} />
                <span>Use selected ward centre</span>
              </button>
            ) : (
              <button
                type="button"
                className="btn outline"
                onClick={() => {
                  const coords = { lat: 12.9767, lng: 77.5713 };
                  setUserLocation(coords);
                  setGeoLabel("Bengaluru City Centre (Majestic 12.9767, 77.5713)");
                  setManualFocus({ ...coords, zoom: 12, key: ++focusNonceRef.current });
                  setGeoFailure(null);
                }}
              >
                <Navigation size={15} />
                <span>Use Bengaluru centre</span>
              </button>
            )}
          </div>
        </div>

        {geoFailure && (
          <div className="notice" role="status" style={{ margin: 0 }}>
            <strong style={{ display: "block", marginBottom: 4 }}>{geoFailure.title}</strong>
            <div>{geoFailure.message}</div>
            {geoFailure.instructions && (
              <div className="small" style={{ marginTop: 6, color: "#dce9e1" }}>
                {geoFailure.instructions}
              </div>
            )}
            {(geoFailure.canRetry || geoFailure.canOpenStandaloneTab) && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
                {geoFailure.canRetry && (
                  <button
                    type="button"
                    className="btn outline"
                    style={{ minHeight: 34, padding: "6px 12px", fontSize: 12.5 }}
                    onClick={() => void handleRequestGps()}
                    disabled={geoBusy}
                  >
                    <RotateCw size={13} />
                    <span>{geoBusy ? "Retrying…" : "Try Again"}</span>
                  </button>
                )}
                {geoFailure.canOpenStandaloneTab && typeof window !== "undefined" && (
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn outline"
                    style={{ minHeight: 34, padding: "6px 12px", fontSize: 12.5 }}
                  >
                    <ExternalLink size={13} />
                    <span>Open in new tab</span>
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        {userLocation && nearestFacilities.length > 0 && (
          <div className="nearest-results-grid">
            {nearestFacilities.map((item) => (
              <div key={`${item.kind}-${item.id}`} className="nearest-result-item">
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                  <span
                    className={`tag ${
                      item.kind === "recycler"
                        ? "sky"
                        : item.kind === "dwcc"
                          ? "yellow"
                          : ""
                    }`}
                  >
                    {item.badgeLabel}
                  </span>
                  <strong className="mono-num" style={{ color: "#a3e635", fontSize: 13 }}>
                    {item.distanceKm.toFixed(1)} km
                  </strong>
                </div>
                <strong style={{ fontSize: 14, lineHeight: 1.35 }}>{item.name}</strong>
                <span className="small" style={{ lineHeight: 1.4 }}>{item.address}</span>
                {item.wardLabel && (
                  <span className="small" style={{ color: "#6ee7b7" }}>{item.wardLabel}</span>
                )}
                <div style={{ display: "flex", gap: 10, marginTop: 4, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="preset-btn"
                    onClick={() => setManualFocus({ lat: item.lat, lng: item.lng, zoom: 15 })}
                  >
                    Focus pin
                  </button>
                  <a
                    className="preset-btn"
                    href={buildGoogleMapsDirectionsUrl(item.lat, item.lng, userLocation)}
                    target="_blank"
                    rel="noreferrer"
                    style={{ gap: 5 }}
                  >
                    <span>Directions</span>
                    <ExternalLink size={12} />
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <AnimatePresence>
        {activeWardRecord && (
          <motion.div
            key={`ward-panel-${activeWardRecord.id}`}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.28, ease: MOTION_EASE }}
            className="ward-spotlight-panel"
            role="region"
            aria-label="Selected GBA ward telemetry"
          >
            <div>
              <div className="small" style={{ color: "#6ee7b7", fontWeight: 700 }}>
                {activeWardRecord.corporation} · GBA Ward #{activeWardRecord.wardNumber ?? activeWardRecord.id}
              </div>
              <h3 style={{ margin: "4px 0 4px", fontSize: 21 }}>{activeWardRecord.name}</h3>
              <span className="small">
                {[activeWardRecord.zone, activeWardRecord.division, activeWardRecord.subdivision]
                  .filter(Boolean)
                  .join(" · ") || activeWardRecord.area}
                {activeWardRecord.population
                  ? ` · Est. Pop: ${activeWardRecord.population.toLocaleString()}`
                  : ""}
              </span>
            </div>

            <div className="ward-spotlight-metrics">
              <div>
                <span className="small">CPCB recyclers</span>
                <strong className="mono-num">
                  <AnimatedNumber value={activeWardRecord.recyclersCount ?? 0} />
                </strong>
              </div>
              <div>
                <span className="small">Collection centres</span>
                <strong className="mono-num">
                  <AnimatedNumber value={activeWardRecord.centres} />
                </strong>
              </div>
              <div>
                <span className="small">Mapped bins</span>
                <strong className="mono-num">
                  <AnimatedNumber value={activeWardRecord.bins} />
                </strong>
              </div>
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Link
                className="btn light"
                to={`/pickup?ward=${encodeURIComponent(activeWardRecord.name)}`}
              >
                Book pickup in ward
              </Link>
              <button
                type="button"
                className="preset-btn"
                onClick={() => {
                  setSelectedWardName("");
                  setManualFocus(null);
                }}
              >
                Clear ward selection
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {selectedBin && (
          <motion.div
            key={selectedBin.id}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.24, ease: MOTION_EASE }}
            className="bin-inspector"
            role="region"
            aria-label="Selected bin details"
          >
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                <MapPin size={16} color="#34d399" />
                <strong style={{ fontSize: 16 }}>{selectedBin.name}</strong>
                <span
                  className={`tag ${
                    selectedBin.status === "needs_pickup" || (selectedBin.fill != null && selectedBin.fill >= 80)
                      ? "red"
                      : selectedBin.fill != null && selectedBin.fill >= 50
                        ? "yellow"
                        : ""
                  }`}
                >
                  <span className="mono-num">{formatFillLabel(selectedBin.fill)}</span>
                </span>
              </div>
              <div className="small">
                {selectedBin.wardName} · {selectedBin.address} · {selectedBin.wasteTypes}
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <Link className="btn" to={`/report?binId=${selectedBin.id}`}>
                Report fill level
              </Link>
              <Link
                className="btn light"
                to={`/pickup?ward=${encodeURIComponent(selectedBin.wardName)}`}
              >
                Book pickup
              </Link>
              <button
                type="button"
                className="preset-btn"
                onClick={() => setSelectedBinId(null)}
              >
                Close
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* CPCB Registered E-Waste Recyclers Section */}
      {(filter === "all" || filter === "recyclers") && (
        <Reveal>
          <div className="section">
            <div className="section-head" style={{ marginBottom: 18 }}>
              <div>
                <span className="eyebrow sky">CPCB Official EPR Portal</span>
                <h2 style={{ marginBottom: 4 }}>
                  Authorized Karnataka &amp; Bengaluru Recyclers ({filteredRecyclers.length})
                </h2>
                <p className="muted" style={{ margin: 0, fontSize: 14 }}>
                  Approved recycler records ingested live from{" "}
                  <a
                    href="https://www.eprewaste.cpcb.gov.in/"
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: "#7dd3fc", textDecoration: "underline" }}
                  >
                    eprewaste.cpcb.gov.in
                  </a>
                  . Coordinates geocoded via OpenStreetMap Nominatim; unlocated facilities are listed
                  honestly as address-only.
                </p>
              </div>
            </div>

            {filteredRecyclers.length === 0 ? (
              <p className="muted">No CPCB recyclers match the active filters.</p>
            ) : (
              <>
                <div className="grid3">
                  {geocodedFilteredRecyclers.map((r) => (
                    <InteractiveTiltCard className="card card-interactive" key={String(r.id)}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                        <span className="tag sky">
                          <ShieldCheck size={12} /> CPCB Approved
                        </span>
                        <span className="small" style={{ color: "#98aea2" }}>
                          {r.wardName
                            ? `Ward #${r.wardNumber ?? ""} · ${r.wardName}`
                            : r.district || "Karnataka"}
                        </span>
                      </div>
                      <h3 style={{ marginTop: 12, fontSize: 16 }}>{r.recyclerName}</h3>
                      <p style={{ fontSize: 13 }}>{r.registeredAddress}</p>
                      <div className="small" style={{ marginBottom: 12 }}>
                        Coords: {r.coordinateSource === "osm_nominatim_geocoded" ? "OSM Geocoded" : r.coordinateSource}
                        {r.installedCapacityMta != null ? ` · ${r.installedCapacityMta} MTA` : ""}
                      </div>
                      {r.latitude != null && r.longitude != null && (
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                          <button
                            type="button"
                            className="preset-btn"
                            onClick={() =>
                              setManualFocus({ lat: r.latitude!, lng: r.longitude!, zoom: 15 })
                            }
                          >
                            Locate on map
                          </button>
                          <a
                            className="preset-btn"
                            href={buildGoogleMapsDirectionsUrl(r.latitude, r.longitude, userLocation)}
                            target="_blank"
                            rel="noreferrer"
                            style={{ gap: 5 }}
                          >
                            <span>Directions</span>
                            <ExternalLink size={12} />
                          </a>
                        </div>
                      )}
                    </InteractiveTiltCard>
                  ))}
                </div>

                {addressOnlyRecyclers.length > 0 && (
                  <div className="notice" style={{ marginTop: 18 }}>
                    <strong>
                      Address-only CPCB recyclers ({addressOnlyRecyclers.length} without verified map
                      coordinates):
                    </strong>{" "}
                    {addressOnlyRecyclers.map((r) => (
                      <div key={String(r.id)} style={{ marginTop: 6 }}>
                        <b>{r.recyclerName}</b> — {r.registeredAddress}{" "}
                        <span className="tag yellow" style={{ marginLeft: 6 }}>
                          Address-only · No verified coordinates
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </Reveal>
      )}

      {/* KSPCB Collection Centres & Unverified Listings */}
      {(filter === "all" || filter === "centres" || filter === "unverified") && (
        <Reveal delayMs={40}>
          <div className="section" style={{ paddingTop: 10 }}>
            <h2>KSPCB Collection Centres &amp; Drop-off Directory ({filteredCentres.length})</h2>
            {centres.length === 0 ? (
              <div className="notice">
                <strong>0 KSPCB collection centre records loaded yet:</strong> OpenCity&apos;s{" "}
                <em>Karnataka - E-Waste Collection Centres KML</em> endpoint is protected by
                Cloudflare Turnstile (HTTP 403 for automated requests). Download the KML in your
                browser from{" "}
                <a
                  href="https://data.opencity.in/dataset/karnataka-waste-collection-recycling-and-processing-centres"
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: "#fde68a", textDecoration: "underline", fontWeight: 700 }}
                >
                  OpenCity KSPCB Dataset
                </a>{" "}
                and upload it via{" "}
                <Link to="/admin" style={{ fontWeight: 700, textDecoration: "underline" }}>
                  Admin Console → Data Import &amp; Logs →
                </Link>
              </div>
            ) : filteredCentres.length === 0 ? (
              <p className="muted">No collection centres match this filter.</p>
            ) : (
              <div className="grid3">
                {filteredCentres.map((c) => (
                  <InteractiveTiltCard className="card card-interactive" key={String(c.id)}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                      <span className={`tag ${c.verified ? "" : "yellow"}`}>
                        {c.verified ? "Verified Government / KSPCB" : "Unverified Listing"}
                      </span>
                      {c.lat == null || c.lng == null ? (
                        <span className="small">Address-only</span>
                      ) : (
                        <span className="small">
                          {c.wardName ? `Ward #${c.wardNumber ?? ""} ${c.wardName}` : c.district || "Karnataka"}
                        </span>
                      )}
                    </div>
                    <h3 style={{ marginTop: 12 }}>{c.name}</h3>
                    <p>{c.address}</p>
                    <div className="small" style={{ marginBottom: 10 }}>
                      {c.type}
                      {c.source ? ` · ${c.source}` : ""}
                    </div>
                    {c.lat != null && c.lng != null && (
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="preset-btn"
                          onClick={() => setManualFocus({ lat: c.lat!, lng: c.lng!, zoom: 15 })}
                        >
                          Focus pin
                        </button>
                        <a
                          className="preset-btn"
                          href={buildGoogleMapsDirectionsUrl(c.lat, c.lng, userLocation)}
                          target="_blank"
                          rel="noreferrer"
                          style={{ gap: 5 }}
                        >
                          <span>Directions</span>
                          <ExternalLink size={12} />
                        </a>
                      </div>
                    )}
                  </InteractiveTiltCard>
                ))}
              </div>
            )}
          </div>
        </Reveal>
      )}

      {/* BBMP Dry Waste Collection Centres (DWCC) */}
      {(filter === "all" || filter === "dwcc") && (
        <Reveal delayMs={45}>
          <div className="section" style={{ paddingTop: 10 }}>
            <h2>BBMP Dry Waste Collection Centres · DWCC ({filteredDwccs.length})</h2>
            <p className="muted" style={{ marginTop: 0, marginBottom: 16, fontSize: 14 }}>
              Verified municipal DWCC facilities across Bengaluru. Centres accepting e-waste are
              explicitly badged; dry-waste-only nodes include municipal e-waste routing guidance.
            </p>
            {filteredDwccs.length === 0 ? (
              <p className="muted">No BBMP DWCC facilities match the active filters.</p>
            ) : (
              <div className="grid3">
                {filteredDwccs.map((d) => (
                  <InteractiveTiltCard className="card card-interactive" key={d.id}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                      <span
                        className={`tag ${d.acceptsEwaste ? "" : "yellow"}`}
                        style={d.acceptsEwaste ? { borderColor: "rgba(249, 115, 22, 0.5)", color: "#fdba74" } : undefined}
                      >
                        {d.acceptsEwaste ? "BBMP DWCC · Accepts E-Waste" : "BBMP DWCC · Dry Waste Only"}
                      </span>
                      <span className="small">
                        {d.wardName
                          ? `Ward #${d.wardNumber ?? ""} · ${d.wardName}`
                          : d.locality || "Bengaluru"}
                      </span>
                    </div>
                    <h3 style={{ marginTop: 12, fontSize: 16 }}>{d.name}</h3>
                    <p style={{ fontSize: 13 }}>{d.address}</p>
                    {d.ewasteRoutingNote && (
                      <div className="small" style={{ color: "#fdba74", marginBottom: 8 }}>
                        {d.ewasteRoutingNote}
                      </div>
                    )}
                    <div className="small" style={{ marginBottom: 10 }}>
                      {d.operatorName ? `Operator: ${d.operatorName} · ` : ""}
                      {d.dataSource}
                    </div>
                    {d.lat != null && d.lng != null && (
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="preset-btn"
                          onClick={() => setManualFocus({ lat: d.lat!, lng: d.lng!, zoom: 15 })}
                        >
                          Focus pin
                        </button>
                        <a
                          className="preset-btn"
                          href={buildGoogleMapsDirectionsUrl(d.lat, d.lng, userLocation)}
                          target="_blank"
                          rel="noreferrer"
                          style={{ gap: 5 }}
                        >
                          <span>Directions</span>
                          <ExternalLink size={12} />
                        </a>
                      </div>
                    )}
                  </InteractiveTiltCard>
                ))}
              </div>
            )}
          </div>
        </Reveal>
      )}

      {/* Community / Real Bengaluru E-Waste Bins */}
      {(filter === "all" || filter === "bins" || filter === "needs_pickup") && (
        <Reveal delayMs={60}>
          <div className="section" style={{ paddingTop: 10 }}>
            <h2>Real Bengaluru E-Waste Bins ({filteredBins.length})</h2>
            {filteredBins.length === 0 ? (
              <p className="muted">
                No real Bengaluru e-waste bin records match the active filter.
              </p>
            ) : (
              <div className="grid3">
                {filteredBins.map((b) => {
                  const isSelected =
                    selectedBinId != null && String(selectedBinId) === String(b.id);
                  const isHistorical = b.verificationStatus === "HISTORICAL";
                  return (
                    <InteractiveTiltCard
                      className={`card card-interactive ${isSelected ? "bin-card-selected" : ""}`}
                      key={String(b.id)}
                      onClick={() => setSelectedBinId(b.id)}
                      style={{ cursor: "pointer" }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                        <span className="small" style={{ color: "#6ee7b7", fontWeight: 700 }}>
                          {b.wardName}
                          {b.verificationStatus === "HISTORICAL" ? " · Historical" : ""}
                        </span>
                        <span
                          className={`tag ${
                            b.status === "needs_pickup" || (b.fill != null && b.fill >= 80)
                              ? "red"
                              : b.fill != null && b.fill >= 50
                                ? "yellow"
                                : isHistorical
                                  ? "yellow"
                                  : ""
                          }`}
                        >
                          <span className="mono-num">
                            {b.fill != null ? `${b.fill}%` : "Awaiting measurement"}
                          </span>
                        </span>
                      </div>
                      <h3 style={{ marginTop: 10 }}>{b.name}</h3>
                      <p>{b.address}</p>
                      <div className="progress">
                        <span
                          style={{
                            width: b.fill != null ? `${b.fill}%` : "0%",
                            background:
                              b.fill != null
                                ? b.fill >= 80
                                  ? "#f43f5e"
                                  : b.fill >= 50
                                    ? "#f59e0b"
                                    : "#10b981"
                                : "#64748b",
                          }}
                        />
                      </div>
                      <div className="small" style={{ marginBottom: 14 }}>
                        {b.wasteTypes} · Source: {b.dataSource}
                      </div>
                      <div
                        style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Link
                          className="btn light"
                          style={{ padding: "8px 12px", fontSize: 13 }}
                          to={`/report?binId=${b.id}`}
                        >
                          Report fill
                        </Link>
                        <Link
                          className="btn outline"
                          style={{ padding: "8px 12px", fontSize: 13 }}
                          to={`/pickup?ward=${encodeURIComponent(b.wardName)}`}
                        >
                          Book pickup
                        </Link>
                      </div>
                    </InteractiveTiltCard>
                  );
                })}
              </div>
            )}
          </div>
        </Reveal>
      )}

      <div className="gis-disclaimer-bar">
        <strong>Data Transparency &amp; Verification Notice:</strong> Ward boundaries represent the
        official Greater Bengaluru Authority (GBA) 2025 369-ward delimitation across 5 city
        corporations (OpenCity / Bharatlas CC0-1.0) and are kept strictly separate from older BBMP
        boundaries. Authorized recyclers are sourced from the CPCB EPR E-Waste Portal (51
        Karnataka records; 50 geocoded via OSM Nominatim, 1 address-only). Publicly documented
        Bengaluru drop-off bins (Croma active network + historical bE-Responsible civic bins),
        KSPCB collection centres, and BBMP DWCCs are verified against official directories. Fill
        levels remain null (&ldquo;Fill level unavailable – awaiting measurement&rdquo;) until
        verified physical measurements or approved resident reports are logged.
      </div>
    </div>
  );
}
