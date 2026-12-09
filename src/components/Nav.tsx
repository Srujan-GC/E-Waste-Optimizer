import { useEffect, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { Menu, X } from "lucide-react";
import EcoWardLogo from "@/components/EcoWardLogo";
import { AUTH_CHANGE_EVENT, getStoredUser } from "@/lib/api";

export default function Nav() {
  const [user, setUser] = useState(() => getStoredUser());
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const syncAuth = () => setUser(getStoredUser());
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener(AUTH_CHANGE_EVENT, syncAuth);
    window.addEventListener("storage", syncAuth);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener(AUTH_CHANGE_EVENT, syncAuth);
      window.removeEventListener("storage", syncAuth);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  const primaryHref = user ? (user.role === "ADMIN" ? "/admin" : "/dashboard") : "/login";
  const primaryLabel = user ? (user.role === "ADMIN" ? "Admin console" : "My dashboard") : "Sign in";

  return (
    <div className={`nav-wrap ${scrolled ? "scrolled" : ""}`}>
      <header className="container nav">
        <Link className="brand" to="/" aria-label="E-Waste Finder home" onClick={() => setMenuOpen(false)}>
          <EcoWardLogo size={32} variant="app-icon" className="brandmark-svg" />
          <span className="brand-wordmark-text">
            <span>E</span>
            <span className="brand-wordmark-dash" aria-hidden="true" />
            <span>WASTE</span>
            <span className="brand-wordmark-accent">FINDER</span>
          </span>
        </Link>
        <nav className="navlinks" aria-label="Primary navigation">
          <NavLink
            to="/explore"
            className={({ isActive }) => `navlink ${isActive ? "active" : ""}`}
          >
            Explore map
          </NavLink>
          <NavLink
            to="/wards"
            className={({ isActive }) => `navlink ${isActive ? "active" : ""}`}
          >
            Wards
          </NavLink>
          <NavLink
            to="/dashboard"
            className={({ isActive }) => `navlink ${isActive ? "active" : ""}`}
          >
            Dashboard
          </NavLink>
          <NavLink
            to="/report"
            className={({ isActive }) => `navlink ${isActive ? "active" : ""}`}
          >
            Report bin
          </NavLink>
          <NavLink
            to="/pickup"
            className={({ isActive }) => `navlink ${isActive ? "active" : ""}`}
          >
            Pickup
          </NavLink>
          <NavLink
            to="/rewards"
            className={({ isActive }) => `navlink ${isActive ? "active" : ""}`}
          >
            Rewards
          </NavLink>
          <NavLink
            to="/admin"
            className={({ isActive }) => `navlink ${isActive ? "active" : ""}`}
          >
            Admin
          </NavLink>
        </nav>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
          <Link className="btn" to={primaryHref}>
            {primaryLabel}
          </Link>
          <button
            type="button"
            className="mobile-menu-btn"
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </header>

      <nav className={`mobile-drawer ${menuOpen ? "open" : ""}`} aria-label="Mobile navigation">
        <NavLink to="/explore" onClick={() => setMenuOpen(false)}>
          Explore map
        </NavLink>
        <NavLink to="/wards" onClick={() => setMenuOpen(false)}>
          City wards
        </NavLink>
        <NavLink to="/report" onClick={() => setMenuOpen(false)}>
          Report bin
        </NavLink>
        <NavLink to="/pickup" onClick={() => setMenuOpen(false)}>
          Pickup
        </NavLink>
        <NavLink to="/rewards" onClick={() => setMenuOpen(false)}>
          Rewards
        </NavLink>
        <NavLink to="/dashboard" onClick={() => setMenuOpen(false)}>
          My dashboard
        </NavLink>
        <NavLink to="/admin" onClick={() => setMenuOpen(false)}>
          Admin console
        </NavLink>
        <NavLink to="/brand" onClick={() => setMenuOpen(false)}>
          Brand identity
        </NavLink>
        <NavLink to="/login" onClick={() => setMenuOpen(false)}>
          {user ? "Switch account" : "Sign in"}
        </NavLink>
      </nav>
    </div>
  );
}
