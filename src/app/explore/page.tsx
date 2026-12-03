import MapLoader from "@/components/MapLoader";
import { centres } from "@/lib/data";

export default function Explore() {
  return (
    <div className="container">
      <div className="pagehead">
        <span className="eyebrow">CITY MAP</span>

        <h1>Find e-waste collection points</h1>

        <p className="muted">
          Explore sample locations around Bengaluru.
          Confirm authorization and operating hours before visiting.
        </p>
      </div>

      <MapLoader />

      <div className="section">
        <h2>Collection point directory</h2>

        <div className="grid3">
          {centres.map((c) => (
            <div className="card" key={c.id}>
              <span className="tag yellow">
                Demo · unverified
              </span>

              <h3>{c.name}</h3>

              <p>{c.address}</p>

              <span className="small">{c.type}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
