import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { MapPin, Navigation, X } from "lucide-react";
import MapLoader from "@/components/MapLoader";
import { AnimatedNumber, Reveal } from "@/components/ScrollReveal";
import {
  InteractiveTiltCard,
  MOTION_EASE,
  MagneticLink,
} from "@/components/MotionPrimitives";
import { DATA_CHANGE_EVENT, fetchBins, fetchCentres, fetchWards } from "@/lib/api";
import type { Centre, EwasteBin, Ward } from "@/lib/data";

type MapFilter = "all" | "bins" | "centres" | "needs_pickup";

export default function ExplorePage() {
  const [searchParams] = useSearchParams();
  const initialQuery = searchParams.get("q") || "";

  const [centres, setCentres] = useState<Centre[]>([]);
  const [bins, setBins] = useState<EwasteBin[]>([]);
  const [wards, setWards] = useState<Ward[]>([]);
  const [filter, setFilter] = useState<MapFilter>("all");
  const [query, setQuery] = useState(initialQuery);
  const [selectedWard, setSelectedWard] = useState<string>(initialQuery);
  const [selectedBinId, setSelectedBinId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const load = () => {
      Promise.all([fetchCentres(), fetchBins(), fetchWards()]).then(([c, b, w]) => {
        if (!active) return;
        setCentres(c);
        setBins(b);
        setWards(w);
      });
    };
    load();
    window.addEventListener(DATA_CHANGE_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(DATA_CHANGE_EVENT, load);
    };
  }, []);

  const highFillBinsCount = useMemo(
    () => bins.filter((b) => b.fill >= 80 || b.status === "needs_pickup").length,
    [bins]
  );

  const filteredBins = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bins.filter((b) => {
      const matchesWard =
        !selectedWard || b.wardName.toLowerCase() === selectedWard.toLowerCase();
      const matchesQuery =
        !q ||
        b.name.toLowerCase().includes(q) ||
        b.wardName.toLowerCase().includes(q) ||
        b.address.toLowerCase().includes(q);
      if (!matchesWard || !matchesQuery) return false;
      if (filter === "needs_pickup") return b.fill >= 80 || b.status === "needs_pickup";
      return filter === "all" || filter === "bins";
    });
  }, [bins, filter, query, selectedWard]);

  const filteredCentres = useMemo(() => {
    if (filter === "bins" || filter === "needs_pickup") return [];
    const q = query.trim().toLowerCase();
    return centres.filter(
      (c) =>
        !q || c.name.toLowerCase().includes(q) || c.address.toLowerCase().includes(q)
    );
  }, [centres, filter, query]);

  const selectedBin = useMemo(
    () => bins.find((b) => b.id === selectedBinId) ?? null,
    [bins, selectedBinId]
  );

  const activeWardRecord = useMemo(() => {
    if (!selectedWard) return null;
    return wards.find((w) => w.name.toLowerCase() === selectedWard.toLowerCase()) ?? null;
  }, [wards, selectedWard]);

  const focusTarget = useMemo(() => {
    if (!selectedWard || filteredBins.length === 0) return null;
    const avgLat = filteredBins.reduce((s, b) => s + b.lat, 0) / filteredBins.length;
    const avgLng = filteredBins.reduce((s, b) => s + b.lng, 0) / filteredBins.length;
    return { lat: avgLat, lng: avgLng, zoom: 13 };
  }, [selectedWard, filteredBins]);

  function handleSelectWard(name: string) {
    setSelectedBinId(null);
    setSelectedWard((prev) => {
      const next = prev.toLowerCase() === name.toLowerCase() ? "" : name;
      setQuery(next);
      return next;
    });
  }

  return (
    <div className="container">
      <div className="pagehead dashboard-header-row">
        <div>
          <span className="eyebrow">City Map</span>
          <h1>Find e-waste bins &amp; collection points</h1>
          <p className="muted">
            Click any bin pin, card, or ward to smoothly zoom in, inspect live fill capacity, and
            trace its nearest recycling centre.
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
        <div style={{ position: "relative", display: "inline-flex", alignItems: "center" }}>
          <input
            className="field"
            style={{ paddingRight: query ? 36 : 14 }}
            placeholder="Search ward, bin, or address…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (!e.target.value) setSelectedWard("");
            }}
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setQuery("");
                setSelectedWard("");
              }}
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
        {(
          [
            ["all", `All pins (${bins.length + centres.length})`],
            ["bins", `Bins (${bins.length})`],
            ["needs_pickup", `High fill (${highFillBinsCount})`],
            ["centres", `Centres (${centres.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`preset-btn ${filter === key ? "active" : ""}`}
            style={{ minHeight: 42, padding: "8px 14px" }}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {wards.length > 0 && (
        <div className="ward-quick-strip" role="group" aria-label="Quick ward zoom selector">
          <span className="small" style={{ color: "#98aea2", fontWeight: 700, marginRight: 4 }}>
            <Navigation size={13} style={{ display: "inline", marginRight: 5 }} />
            Focus ward:
          </span>
          {wards.slice(0, 8).map((w) => {
            const active = selectedWard.toLowerCase() === w.name.toLowerCase();
            return (
              <button
                key={w.id}
                type="button"
                className={`ward-switcher-btn ${active ? "active" : ""}`}
                onClick={() => handleSelectWard(w.name)}
              >
                {w.name}
              </button>
            );
          })}
          {selectedWard && (
            <button
              type="button"
              className="filter-chip-btn"
              onClick={() => {
                setSelectedWard("");
                setQuery("");
              }}
            >
              <span>Clear ward</span>
              <X size={12} />
            </button>
          )}
        </div>
      )}

      <MapLoader
        centres={filteredCentres}
        bins={filteredBins}
        showCentres={filter === "all" || filter === "centres"}
        showBins={filter !== "centres"}
        selectedBinId={selectedBinId}
        focusTarget={focusTarget}
        onSelectBin={(bin) => setSelectedBinId(bin.id)}
      />

      <div className="map-legend">
        <span>
          <i className="legend-dot green" /> &lt;50% active
        </span>
        <span>
          <i className="legend-dot amber" /> 50–79% filling
        </span>
        <span>
          <i className="legend-dot red" /> ≥80% needs pickup
        </span>
        <span>
          <i className="legend-dot forest" /> Collection centre
        </span>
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
            aria-label="Selected ward telemetry"
          >
            <div>
              <div className="small" style={{ color: "#6ee7b7", fontWeight: 700 }}>
                {activeWardRecord.corporation} · Ward #{activeWardRecord.id}
              </div>
              <h3 style={{ margin: "4px 0 2px", fontSize: 20 }}>{activeWardRecord.name}</h3>
              <span className="small">{activeWardRecord.area}</span>
            </div>

            <div className="ward-spotlight-metrics">
              <div>
                <span className="small">Mapped bins</span>
                <strong className="mono-num">
                  <AnimatedNumber value={activeWardRecord.bins} />
                </strong>
              </div>
              <div>
                <span className="small">Average fill</span>
                <strong className="mono-num">
                  <AnimatedNumber value={activeWardRecord.fill} suffix="%" />
                </strong>
              </div>
              <div>
                <span className="small">Centres</span>
                <strong className="mono-num">
                  <AnimatedNumber value={activeWardRecord.centres} />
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
                  setSelectedWard("");
                  setQuery("");
                }}
              >
                Show all wards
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
                    selectedBin.status === "needs_pickup" || selectedBin.fill >= 80
                      ? "red"
                      : selectedBin.fill >= 50
                        ? "yellow"
                        : ""
                  }`}
                >
                  <span className="mono-num">{selectedBin.fill}%</span> full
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

      {bins.length === 0 && centres.length === 0 && (
        <div className="notice" style={{ marginTop: 20 }}>
          No bins or collection centres have been mapped yet.{" "}
          <Link to="/admin" style={{ fontWeight: 700, textDecoration: "underline" }}>
            Open Admin console to add locations on the map →
          </Link>
        </div>
      )}

      <Reveal>
        <div className="section">
          <h2>E-waste bins ({filteredBins.length})</h2>
          <div key={`bins-${filter}`} className="panel-switch">
            {filteredBins.length === 0 ? (
              <p className="muted">No bins added or matching this filter yet.</p>
            ) : (
              <div className="grid3">
                {filteredBins.map((b) => {
                  const isSelected = selectedBinId === b.id;
                  return (
                    <InteractiveTiltCard
                      className={`card card-interactive ${isSelected ? "bin-card-selected" : ""}`}
                      key={b.id}
                      onClick={() => setSelectedBinId(b.id)}
                      style={{ cursor: "pointer" }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                        <span className="small" style={{ color: "#6ee7b7", fontWeight: 700 }}>
                          {b.wardName}
                        </span>
                        <span
                          className={`tag ${
                            b.status === "needs_pickup" || b.fill >= 80
                              ? "red"
                              : b.fill >= 50
                                ? "yellow"
                                : ""
                          }`}
                        >
                          <span className="mono-num">{b.fill}%</span> full
                        </span>
                      </div>

                      <h3 style={{ marginTop: 10 }}>{b.name}</h3>
                      <p>{b.address}</p>

                      <div className="progress">
                        <span
                          style={{
                            width: `${b.fill}%`,
                            background:
                              b.fill >= 80 ? "#f43f5e" : b.fill >= 50 ? "#f59e0b" : "#10b981",
                          }}
                        />
                      </div>

                      <div className="small" style={{ marginBottom: 14 }}>
                        {b.wasteTypes} · Updated by {b.updatedBy}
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
        </div>
      </Reveal>

      {filteredCentres.length > 0 && (
        <Reveal delayMs={60}>
          <div className="section" style={{ paddingTop: 10 }}>
            <h2>Collection point directory ({filteredCentres.length})</h2>

            <div key={`centres-${filter}`} className="grid3 panel-switch">
              {filteredCentres.map((c) => (
                <InteractiveTiltCard className="card card-interactive" key={c.id}>
                  <span className={`tag ${c.verified ? "" : "yellow"}`}>
                    {c.verified ? "Verified" : "Unverified"}
                  </span>

                  <h3>{c.name}</h3>

                  <p>{c.address}</p>

                  <span className="small">{c.type}</span>
                </InteractiveTiltCard>
              ))}
            </div>
          </div>
        </Reveal>
      )}
    </div>
  );
}
