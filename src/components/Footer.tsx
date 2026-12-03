import { Link } from "react-router-dom";

export default function Footer() {
  return (
    <footer className="footer">
      <div
        className="container"
        style={{ display: "flex", justifyContent: "space-between", gap: 30, flexWrap: "wrap" }}
      >
        <div>
          <div className="brand">♻ EcoWard Bengaluru</div>
          <p>Making responsible e-waste disposal easier, ward by ward.</p>
        </div>
        <div>
          <b>Explore</b>
          <p>
            <Link to="/explore">Find a collection point</Link>
          </p>
          <p>
            <Link to="/wards">Browse wards</Link>
          </p>
        </div>
        <div>
          <b>Take action</b>
          <p>
            <Link to="/report">Report a bin</Link>
          </p>
          <p>
            <Link to="/pickup">Schedule pickup</Link>
          </p>
        </div>
      </div>
      <div className="container">
        <p>Student project prototype · Data shown in demo mode must be verified before public use.</p>
      </div>
    </footer>
  );
}
