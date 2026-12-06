import { Link } from "react-router-dom";
import { BrandWordmark } from "@/components/EcoWardLogo";

export default function Footer() {
  return (
    <footer className="footer">
      <div
        className="container"
        style={{ display: "flex", justifyContent: "space-between", gap: 30, flexWrap: "wrap" }}
      >
        <div>
          <Link to="/brand" className="brand" aria-label="View E-Waste Optimizer brand identity">
            <BrandWordmark size="sm" variant="app-icon" />
          </Link>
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
          <p>
            <Link to="/brand">Brand identity</Link>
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
        <p>E-Waste Optimizer · Bengaluru circular electronics collection and ward monitoring.</p>
      </div>
    </footer>
  );
}
