import { useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { LogOut, Menu, User, X } from "lucide-react";
import EcoWardLogo from "@/components/EcoWardLogo";
import { useAuth } from "@/components/AuthContext";
import { showToast } from "@/lib/toast";

export default function Nav() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  async function handleSignOut() {
    setMenuOpen(false);
    await signOut();
    showToast("Signed out of E-Waste Optimizer.", "info");
    navigate("/", { replace: true });
  }

  const primaryHref = user ? (user.role === "ADMIN" ? "/admin" : "/dashboard") : "/login";
  const primaryLabel = user ? (user.role === "ADMIN" ? "Admin Dashboard" : "My dashboard") : "Sign in";

  return (
    <div className={`nav-wrap ${scrolled ? "scrolled" : ""}`}>
      <header className="container nav">
        <Link className="brand" to="/" aria-label="E-Waste Optimizer home" onClick={() => setMenuOpen(false)}>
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
          {user?.role === "ADMIN" && (
            <NavLink
              to="/admin"
              className={({ isActive }) => `navlink ${isActive ? "active" : ""}`}
            >
              Admin
            </NavLink>
          )}
        </nav>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
          {user && (
            <Link
              className="btn light"
              to="/profile"
              title="Manage profile & account"
              style={{ padding: "8px 12px" }}
            >
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.fullName}
                  referrerPolicy="no-referrer"
                  style={{ width: 20, height: 20, borderRadius: "50%", objectFit: "cover" }}
                />
              ) : (
                <User size={15} />
              )}
              <span>{user.fullName.split(" ")[0]}</span>
            </Link>
          )}
          <Link className="btn" to={primaryHref}>
            {primaryLabel}
          </Link>
          {user && (
            <button
              type="button"
              className="btn outline"
              aria-label="Sign out"
              title="Sign out"
              onClick={handleSignOut}
              style={{ padding: "8px 11px" }}
            >
              <LogOut size={15} />
            </button>
          )}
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
        <NavLink to="/my-pickups" onClick={() => setMenuOpen(false)}>
          My pickups
        </NavLink>
        <NavLink to="/rewards" onClick={() => setMenuOpen(false)}>
          Rewards
        </NavLink>
        <NavLink to="/dashboard" onClick={() => setMenuOpen(false)}>
          My dashboard
        </NavLink>
        {user ? (
          <>
            {user.role === "ADMIN" && (
              <NavLink to="/admin" onClick={() => setMenuOpen(false)}>
                Admin Dashboard
              </NavLink>
            )}
            <NavLink to="/profile" onClick={() => setMenuOpen(false)}>
              My profile ({user.fullName.split(" ")[0]})
            </NavLink>
            <button
              type="button"
              onClick={handleSignOut}
              style={{
                background: "transparent",
                border: 0,
                color: "#fda4af",
                textAlign: "left",
                padding: "10px 0",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Sign out
            </button>
          </>
        ) : (
          <NavLink to="/login" onClick={() => setMenuOpen(false)}>
            Sign in
          </NavLink>
        )}
      </nav>
    </div>
  );
}
