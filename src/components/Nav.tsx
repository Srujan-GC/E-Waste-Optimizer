import { Link } from "react-router-dom";
import { Leaf, Menu } from "lucide-react";

export default function Nav() {
  return (
    <header className="container nav">
      <Link className="brand" to="/">
        <span className="brandmark">
          <Leaf size={21} />
        </span>
        EcoWard
      </Link>
      <nav className="navlinks">
        <Link to="/explore">Explore map</Link>
        <Link to="/wards">City wards</Link>
        <Link to="/report">Report bin</Link>
        <Link to="/pickup">Pickup</Link>
        <Link to="/rewards">Rewards</Link>
      </nav>
      <Link className="btn" to="/dashboard">
        My dashboard
      </Link>
      <Menu className="mobile-menu" />
    </header>
  );
}
