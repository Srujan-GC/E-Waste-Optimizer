import { useEffect, useMemo, useState } from "react";
import { wards as defaultWards } from "@/lib/data";
import { fetchWards } from "@/lib/api";

export default function WardsPage() {
  const [wards, setWards] = useState(defaultWards);
  const [q, setQ] = useState("");
  const [corp, setCorp] = useState("All corporations");

  useEffect(() => {
    let active = true;
    fetchWards().then((data) => {
      if (active && data.length > 0) setWards(data);
    });
    return () => {
      active = false;
    };
  }, []);

  const corps = useMemo(
    () => ["All corporations", ...Array.from(new Set(wards.map((w) => w.corporation)))],
    [wards]
  );

  const shown = useMemo(
    () =>
      wards.filter(
        (w) =>
          (w.name.toLowerCase().includes(q.toLowerCase()) || String(w.id).includes(q)) &&
          (corp === "All corporations" || w.corporation === corp)
      ),
    [wards, q, corp]
  );

  return (
    <div className="container">
      <div className="pagehead">
        <span className="eyebrow">WARD DIRECTORY</span>
        <h1>Bengaluru city wards</h1>
        <p className="muted">
          Starter sample data only. Import the latest official GBA ward dataset for the complete
          and accurate directory.
        </p>
      </div>
      <div className="toolbar">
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
      </div>
      <div className="ward-grid">
        {shown.map((w) => (
          <div className="ward-card" key={w.id}>
            <span className="tag">{w.corporation}</span>
            <h3 style={{ marginTop: 12 }}>{w.name}</h3>
            <p className="small">
              Ward record #{w.id} · {w.area}
            </p>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
              <b>Sample bin fill</b>
              <b>{w.fill}%</b>
            </div>
            <div className="progress">
              <span
                style={{
                  width: w.fill + "%",
                  background: w.fill > 80 ? "#d97706" : "#2e9b5b",
                }}
              />
            </div>
            <p className="small">
              {w.bins} demo bins · {w.centres} demo centres
            </p>
          </div>
        ))}
      </div>
      {shown.length === 0 && <p>No matching wards found.</p>}
    </div>
  );
}
