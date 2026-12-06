import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Reveal } from "@/components/ScrollReveal";
import { DATA_CHANGE_EVENT, fetchWards } from "@/lib/api";
import type { Ward } from "@/lib/data";

type WardSort = "fill" | "bins" | "name";

export default function WardsPage() {
  const [wards, setWards] = useState<Ward[]>([]);
  const [q, setQ] = useState("");
  const [corp, setCorp] = useState("All corporations");
  const [sortBy, setSortBy] = useState<WardSort>("fill");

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
    () => ["All corporations", ...Array.from(new Set(wards.map((w) => w.corporation)))],
    [wards]
  );

  const shown = useMemo(() => {
    const filtered = wards.filter(
      (w) =>
        (w.name.toLowerCase().includes(q.toLowerCase()) || String(w.id).includes(q)) &&
        (corp === "All corporations" || w.corporation === corp)
    );
    return [...filtered].sort((a, b) => {
      if (sortBy === "bins") return b.bins - a.bins;
      if (sortBy === "name") return a.name.localeCompare(b.name);
      return b.fill - a.fill;
    });
  }, [wards, q, corp, sortBy]);

  return (
    <div className="container">
      <div className="pagehead">
        <span className="eyebrow">WARD DIRECTORY</span>
        <h1>Bengaluru city wards</h1>
        <p className="muted">
          Live directory of registered wards, active e-waste bins, and collection centres. Click a
          ward to inspect its pins on the map.
        </p>
      </div>
      <div className="toolbar" style={{ alignItems: "center" }}>
        <input
          className="field"
          placeholder="Search ward name or number…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select className="field" value={corp} onChange={(e) => setCorp(e.target.value)}>
          {corps.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select
          className="field"
          aria-label="Sort wards"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as WardSort)}
        >
          <option value="fill">Sort: Highest fill</option>
          <option value="bins">Sort: Most bins</option>
          <option value="name">Sort: A–Z</option>
        </select>
      </div>
      {wards.length === 0 ? (
        <div className="card">
          <h3>No wards registered yet</h3>
          <p className="muted">
            Administrators can add Bengaluru wards from the Admin console so residents can browse
            coverage and bin fill levels by ward.
          </p>
          <div style={{ marginTop: 14 }}>
            <Link className="btn light" to="/admin">
              Add wards in Admin console →
            </Link>
          </div>
        </div>
      ) : (
        <Reveal>
          <div key={`${corp}-${sortBy}`} className="ward-grid panel-switch">
            {shown.map((w) => (
              <Link
                to={`/explore?q=${encodeURIComponent(w.name)}`}
                className="ward-card"
                key={w.id}
              >
                <span className="tag">{w.corporation}</span>
                <h3 style={{ marginTop: 12 }}>{w.name}</h3>
                <p className="small">
                  Ward #{w.id} · {w.area}
                </p>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                  <b>Average bin fill</b>
                  <b className="mono-num">{w.fill}%</b>
                </div>
                <div className="progress">
                  <span
                    style={{
                      width: w.fill + "%",
                      background: w.fill >= 80 ? "#dc2626" : w.fill >= 50 ? "#d97706" : "#2e9b5b",
                    }}
                  />
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <p className="small" style={{ margin: 0 }}>
                    {w.bins} {w.bins === 1 ? "bin" : "bins"} · {w.centres}{" "}
                    {w.centres === 1 ? "centre" : "centres"}
                  </p>
                  <span className="small" style={{ color: "#14532d", fontWeight: 700 }}>
                    Inspect map →
                  </span>
                </div>
              </Link>
            ))}
          </div>
          {shown.length === 0 && <p>No matching wards found.</p>}
        </Reveal>
      )}
    </div>
  );
}
