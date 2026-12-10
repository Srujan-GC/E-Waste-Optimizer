import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatedNumber, Reveal } from "@/components/ScrollReveal";
import { InteractiveTiltCard } from "@/components/MotionPrimitives";
import { DATA_CHANGE_EVENT, fetchWards } from "@/lib/api";
import { type Ward, formatFillLabel } from "@/lib/data";

type WardSort = "number" | "name" | "facilities" | "fill";
const PAGE_SIZE = 36;

export default function WardsPage() {
  const [wards, setWards] = useState<Ward[]>([]);
  const [q, setQ] = useState("");
  const [corp, setCorp] = useState("All corporations");
  const [sortBy, setSortBy] = useState<WardSort>("number");
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  useEffect(() => {
    let active = true;
    const load = () => {
      fetchWards().then((data) => {
        if (active) setWards(data);
      });
    };
    load();
    window.addEventListener(DATA_CHANGE_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(DATA_CHANGE_EVENT, load);
    };
  }, []);

  const corps = useMemo(
    () => [
      "All corporations",
      ...Array.from(new Set(wards.map((w) => w.corporation).filter(Boolean))).sort(),
    ],
    [wards]
  );

  const corpCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const w of wards) {
      counts.set(w.corporation, (counts.get(w.corporation) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [wards]);

  const shown = useMemo(() => {
    const query = q.trim().toLowerCase();
    const filtered = wards.filter((w) => {
      const numStr = String(w.wardNumber ?? w.id);
      const matchesQuery =
        !query ||
        w.name.toLowerCase().includes(query) ||
        numStr.includes(query) ||
        w.area.toLowerCase().includes(query) ||
        (w.zone?.toLowerCase().includes(query) ?? false) ||
        (w.division?.toLowerCase().includes(query) ?? false);
      const matchesCorp = corp === "All corporations" || w.corporation === corp;
      return matchesQuery && matchesCorp;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "name") return a.name.localeCompare(b.name);
      if (sortBy === "facilities") {
        const facA = (a.recyclersCount ?? 0) + a.centres + a.bins;
        const facB = (b.recyclersCount ?? 0) + b.centres + b.bins;
        return facB - facA || (a.wardNumber ?? a.id) - (b.wardNumber ?? b.id);
      }
      if (sortBy === "fill") {
        return (b.fill ?? -1) - (a.fill ?? -1) || (a.wardNumber ?? a.id) - (b.wardNumber ?? b.id);
      }
      return (a.wardNumber ?? a.id) - (b.wardNumber ?? b.id);
    });
  }, [wards, q, corp, sortBy]);

  const visibleWards = useMemo(() => shown.slice(0, visibleLimit), [shown, visibleLimit]);

  return (
    <div className="container">
      <div className="pagehead">
        <span className="eyebrow">GBA 2025 Ward Directory</span>
        <h1>Greater Bengaluru Authority (369 Wards)</h1>
        <p className="muted">
          Official 2025 Greater Bengaluru Authority delimitation across 5 city corporations with
          ward numbers, zones, divisions, and linked CPCB recyclers &amp; collection centres.
        </p>
      </div>

      {corpCounts.length > 0 && (
        <div className="stats" style={{ marginTop: 22, marginBottom: 14 }}>
          <div className="stat stat-accent-emerald">
            <div className="stat-top-bar" />
            <span className="small">Total GBA 2025 Wards</span>
            <strong className="mono-num">
              <AnimatedNumber value={wards.length} />
            </strong>
            <span className="small">{corpCounts.length} city corporations</span>
          </div>
          {corpCounts.slice(0, 3).map(([name, count], idx) => (
            <div
              key={name}
              className={`stat ${
                idx === 0 ? "stat-accent-teal" : idx === 1 ? "stat-accent-sky" : "stat-accent-amber"
              }`}
            >
              <div className="stat-top-bar" />
              <span className="small">{name.replace(" City Corporation", "")}</span>
              <strong className="mono-num">
                <AnimatedNumber value={count} />
              </strong>
              <span className="small">Notified GBA wards</span>
            </div>
          ))}
        </div>
      )}

      <div className="toolbar" style={{ alignItems: "center" }}>
        <input
          className="field"
          style={{ flex: "1 1 240px" }}
          placeholder="Search ward name, ward number, zone, or locality…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setVisibleLimit(PAGE_SIZE);
          }}
        />
        <select
          className="field"
          aria-label="Filter by City Corporation"
          value={corp}
          onChange={(e) => {
            setCorp(e.target.value);
            setVisibleLimit(PAGE_SIZE);
          }}
        >
          {corps.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          className="field"
          aria-label="Sort wards"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as WardSort)}
        >
          <option value="number">Sort: Ward # (1–369)</option>
          <option value="name">Sort: A–Z</option>
          <option value="facilities">Sort: Most facilities</option>
          <option value="fill">Sort: Highest bin fill</option>
        </select>
      </div>

      {wards.length === 0 ? (
        <div className="card">
          <h3>No wards registered yet</h3>
          <p className="muted">
            Administrators can add or import Bengaluru wards from the Admin console.
          </p>
          <div style={{ marginTop: 14 }}>
            <Link className="btn light" to="/admin">
              Open Admin console →
            </Link>
          </div>
        </div>
      ) : (
        <Reveal>
          <div className="small" style={{ marginBottom: 14, color: "#98aea2" }}>
            Showing <strong className="mono-num">{visibleWards.length}</strong> of{" "}
            <strong className="mono-num">{shown.length}</strong> matching GBA wards
          </div>

          <div key={`${corp}-${sortBy}-${visibleLimit}`} className="ward-grid panel-switch">
            {visibleWards.map((w) => {
              const wardNo = w.wardNumber ?? w.id;
              const recyclersCount = w.recyclersCount ?? 0;
              return (
                <Link
                  to={`/explore?ward=${encodeURIComponent(String(wardNo))}`}
                  key={w.id}
                  style={{ display: "block" }}
                >
                  <InteractiveTiltCard className="ward-card" style={{ height: "100%" }}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 8,
                        alignItems: "center",
                      }}
                    >
                      <span className="small" style={{ color: "#6ee7b7", fontWeight: 700 }}>
                        Ward #{wardNo}
                      </span>
                      <span className="small" style={{ color: "#98aea2" }}>
                        {w.corporation.replace(" City Corporation", "")}
                      </span>
                    </div>

                    <h3 style={{ marginTop: 8 }}>{w.name}</h3>
                    <p className="small" style={{ marginBottom: 8 }}>
                      {[w.zone, w.division, w.subdivision].filter(Boolean).join(" · ") || w.area}
                    </p>

                    {w.population != null && (
                      <div className="small" style={{ marginBottom: 8, color: "#cbd5e1" }}>
                        Population (delimitation):{" "}
                        <span className="mono-num">{w.population.toLocaleString()}</span>
                      </div>
                    )}

                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                      <span>Operational bin fill</span>
                      <b className="mono-num">
                        {w.fill != null ? (
                          <AnimatedNumber value={w.fill} suffix="%" />
                        ) : (
                          <span style={{ fontSize: 11.5, color: "#98aea2" }}>{formatFillLabel(w.fill)}</span>
                        )}
                      </b>
                    </div>
                    <div className="progress">
                      <span
                        style={{
                          width: (w.fill ?? 0) + "%",
                          background:
                            w.fill == null
                              ? "#64748b"
                              : w.fill >= 80
                                ? "#f43f5e"
                                : w.fill >= 50
                                  ? "#f59e0b"
                                  : "#10b981",
                        }}
                      />
                    </div>

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                        flexWrap: "wrap",
                      }}
                    >
                      <p className="small" style={{ margin: 0 }}>
                        <span className="mono-num">{recyclersCount}</span> recyclers ·{" "}
                        <span className="mono-num">{w.centres}</span> centres ·{" "}
                        <span className="mono-num">{w.bins}</span> bins
                      </p>
                      <span className="small" style={{ color: "#6ee7b7", fontWeight: 700 }}>
                        Inspect boundary →
                      </span>
                    </div>
                  </InteractiveTiltCard>
                </Link>
              );
            })}
          </div>

          {shown.length === 0 && <p className="muted">No matching GBA wards found.</p>}

          {visibleWards.length < shown.length && (
            <div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: 26 }}>
              <button
                type="button"
                className="btn light"
                onClick={() => setVisibleLimit((v) => v + PAGE_SIZE)}
              >
                Load {Math.min(PAGE_SIZE, shown.length - visibleWards.length)} more wards
              </button>
              <button
                type="button"
                className="btn outline"
                onClick={() => setVisibleLimit(shown.length)}
              >
                Show all ({shown.length})
              </button>
            </div>
          )}
        </Reveal>
      )}

      <div className="gis-disclaimer-bar">
        <strong>Official Delimitation Separation:</strong> This directory reflects the notified
        Greater Bengaluru Authority (GBA) 2025 369-ward structure (Central, East, North, South,
        West City Corporations). Historical BBMP 198/225/243 ward structures are stored separately
        in the archive schema (`legacy_bbmp_wards`) and are not mixed into current GBA wards.
      </div>
    </div>
  );
}
