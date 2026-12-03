import { useEffect, useState } from "react";
import { wards as defaultWards, centres as defaultCentres, stats as defaultStats } from "@/lib/data";
import { fetchCentres, fetchStats, fetchWards } from "@/lib/api";

export default function AdminPage() {
  const [wards, setWards] = useState(defaultWards);
  const [centres, setCentres] = useState(defaultCentres);
  const [stats, setStats] = useState(defaultStats);

  useEffect(() => {
    let active = true;
    fetchWards().then((w) => {
      if (active && w.length > 0) setWards(w);
    });
    fetchCentres().then((c) => {
      if (active && c.length > 0) setCentres(c);
    });
    fetchStats().then((s) => {
      if (active) setStats(s);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="container">
      <div className="pagehead">
        <span className="eyebrow">OPERATIONS</span>
        <h1>Admin overview</h1>
        <p className="muted">
          Read-only prototype analytics. Protect this route with server-side admin authorization
          before deployment.
        </p>
      </div>
      <div className="stats">
        <div className="stat">
          <span className="small">Ward records</span>
          <strong>{wards.length}</strong>
          <span className="small">Sample subset</span>
        </div>
        <div className="stat">
          <span className="small">Bin records</span>
          <strong>{stats.bins}</strong>
          <span className="small">Illustrative</span>
        </div>
        <div className="stat">
          <span className="small">Centre records</span>
          <strong>{centres.length}</strong>
          <span className="small">Demo locations</span>
        </div>
        <div className="stat">
          <span className="small">High fill wards</span>
          <strong>{wards.filter((w) => w.fill >= 80).length}</strong>
          <span className="small">Sample estimate ≥80%</span>
        </div>
      </div>
      <section className="section">
        <h2>Ward monitoring</h2>
        <div className="card">
          <table className="table">
            <thead>
              <tr>
                <th>Ward</th>
                <th>Corporation</th>
                <th>Demo fill</th>
                <th>Sample bins</th>
              </tr>
            </thead>
            <tbody>
              {wards.map((w) => (
                <tr key={w.id}>
                  <td>{w.name}</td>
                  <td>{w.corporation}</td>
                  <td>{w.fill}%</td>
                  <td>{w.bins}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
