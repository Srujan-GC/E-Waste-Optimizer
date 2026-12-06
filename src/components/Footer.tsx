import { Link } from "react-router-dom";
import EcoWardLogo from "@/components/EcoWardLogo";

export default function Footer() {
  return (
    <footer className="footer">
      <div
        className="container"
        style={{ display: "flex", justifyContent: "space-between", gap: 30, flexWrap: "wrap" }}
      >
        <div>
          <div className="brand">
            <EcoWardLogo size={34} variant="light" />
            <span>EcoWard Bengaluru</span>
          </div>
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
        <p>EcoWard Bengaluru · Community e-waste collection and ward monitoring.</p>
      </div>
    </footer>
  );
}
