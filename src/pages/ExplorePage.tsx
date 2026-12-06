import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { MapPin, X } from "lucide-react";
import MapLoader from "@/components/MapLoader";
import { Reveal } from "@/components/ScrollReveal";
import { DATA_CHANGE_EVENT, fetchBins, fetchCentres } from "@/lib/api";
import type { Centre, EwasteBin } from "@/lib/data";

type MapFilter = "all" | "bins" | "centres" | "needs_pickup";

export default function ExplorePage() {
  const [searchParams] = useSearchParams();
  const initialQuery = searchParams.get("q") || "";

  const [centres, setCentres] = useState<Centre[]>([]);
  const [bins, setBins] = useState<EwasteBin[]>([]);
  const [filter, setFilter] = useState<MapFilter>("all");
  const [query, setQuery] = useState(initialQuery);
  const [selectedBinId, setSelectedBinId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const load = () => {
      Promise.all([fetchCentres(), fetchBins()]).then(([c, b]) => {
        if (!active) return;
        setCentres(c);
        setBins(b);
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
      const matchesQuery =
        !q ||
        b.name.toLowerCase().includes(q) ||
        b.wardName.toLowerCase().includes(q) ||
        b.address.toLowerCase().includes(q);
      if (!matchesQuery) return false;
      if (filter === "needs_pickup") return b.fill >= 80 || b.status === "needs_pickup";
      return filter === "all" || filter === "bins";
    });
  }, [bins, filter, query]);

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

  return (
    <div className="container">
      <div className="pagehead dashboard-header-row">
        <div>
          <span className="eyebrow">CITY MAP</span>
          <h1>Find e-waste bins &amp; collection points</h1>
          <p className="muted">
            Click any bin pin or card to inspect its live fill level, report an update, or book a
            doorstep pickup in that ward.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link className="btn" to="/report">
            Report bin fill
          </Link>
          <Link className="btn light" to="/pickup">
            Book pickup
          </Link>
        </div>
      </div>

      <div className="toolbar" style={{ alignItems: "center" }}>
        <div style={{ position: "relative", display: "inline-flex", alignItems: "center" }}>
          <input
            className="field"
            style={{ paddingRight: query ? 36 : 14 }}
            placeholder="Search ward, bin, or address…"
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
                color: "#5c6c62",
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

      <MapLoader
        centres={filteredCentres}
        bins={filteredBins}
        showCentres={filter === "all" || filter === "centres"}
        showBins={filter !== "centres"}
        selectedBinId={selectedBinId}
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

      {selectedBin && (
        <div key={selectedBin.id} className="bin-inspector" role="region" aria-label="Selected bin details">
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <MapPin size={16} color="#14532d" />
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
        </div>
      )}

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
                    <div
                      className={`card card-interactive ${isSelected ? "bin-card-selected" : ""}`}
                      key={b.id}
                      onClick={() => setSelectedBinId(b.id)}
                      style={{ cursor: "pointer" }}
                    >
                      <span
                        className={`tag ${
                          b.status === "needs_pickup" || b.fill >= 80
                            ? "red"
                            : b.fill >= 50
                              ? "yellow"
                              : ""
                        }`}
                      >
                        {b.wardName} · <span className="mono-num">{b.fill}%</span> full
                      </span>

                      <h3>{b.name}</h3>
                      <p>{b.address}</p>

                      <div className="progress">
                        <span
                          style={{
                            width: `${b.fill}%`,
                            background:
                              b.fill >= 80 ? "#dc2626" : b.fill >= 50 ? "#d97706" : "#2e9b5b",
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
                    </div>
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
                <div className="card card-interactive" key={c.id}>
                  <span className={`tag ${c.verified ? "" : "yellow"}`}>
                    {c.verified ? "Verified" : "Unverified"}
                  </span>

                  <h3>{c.name}</h3>

                  <p>{c.address}</p>

                  <span className="small">{c.type}</span>
                </div>
              ))}
            </div>
          </div>
        </Reveal>
      )}
    </div>
  );
}
