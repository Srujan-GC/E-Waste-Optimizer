import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CalendarDays, Camera, LogOut, MapPin, Trophy } from "lucide-react";
import { Reveal } from "@/components/ScrollReveal";
import {
  AUTH_CHANGE_EVENT,
  DATA_CHANGE_EVENT,
  clearSession,
  fetchBins,
  fetchCurrentUser,
  fetchPickups,
  fetchReports,
  type AuthUser,
} from "@/lib/api";
import type { BinReport, PickupBooking } from "@/lib/data";
import { showToast } from "@/lib/toast";

export default function DashboardPage() {
  const navigate = useNavigate();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [reports, setReports] = useState<BinReport[]>([]);
  const [pickups, setPickups] = useState<PickupBooking[]>([]);
  const [binCount, setBinCount] = useState(0);

  useEffect(() => {
    let active = true;
    const load = () => {
      Promise.all([fetchCurrentUser(), fetchReports(), fetchPickups(), fetchBins()]).then(
        ([u, r, p, b]) => {
          if (!active) return;
          setUser(u);
          setReports(r);
          setPickups(p);
          setBinCount(b.length);
        }
      );
    };
    load();
    window.addEventListener(AUTH_CHANGE_EVENT, load);
    window.addEventListener(DATA_CHANGE_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(AUTH_CHANGE_EVENT, load);
      window.removeEventListener(DATA_CHANGE_EVENT, load);
    };
  }, []);

  function handleSignOut() {
    clearSession();
    setUser(null);
    showToast("Signed out of your EcoWard account.", "info");
    navigate("/login");
  }

  const userReports = user
    ? reports.filter(
        (r) => r.reporterEmail && r.reporterEmail.toLowerCase() === user.email.toLowerCase()
      )
    : reports.filter((r) => !r.reporterEmail);

  const userPickups = user
    ? pickups.filter(
        (p) => p.userEmail && p.userEmail.toLowerCase() === user.email.toLowerCase()
      )
    : pickups.filter((p) => !p.userEmail);

  const points = user?.points ?? 0;
  const milestoneLevel = Math.floor(points / 100) + 1;
  const milestoneProgress = points % 100;
  const pointsToNext = 100 - milestoneProgress;

  return (
    <div className="container">
      <div className="pagehead dashboard-header-row">
        <div>
          <span className="eyebrow">RESIDENT OVERVIEW</span>
          <h1>{user ? `Welcome back, ${user.fullName}` : "Your eco dashboard"}</h1>
          <p className="muted">
            {user
              ? `${user.email}${user.wardName ? ` · ${user.wardName} ward` : ""}`
              : "Sign in to link bin reports, pickup bookings, and eco points to your account."}
          </p>
        </div>

        {user ? (
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {user.role === "ADMIN" && (
              <Link className="btn light" to="/admin">
                Open Admin console
              </Link>
            )}
            <button type="button" className="btn outline" onClick={handleSignOut}>
              <LogOut size={16} />
              <span>Sign out</span>
            </button>
          </div>
        ) : (
          <Link className="btn" to="/login">
            Sign in
          </Link>
        )}
      </div>

      <div className="stats">
        <div className="stat">
          <span className="small">Eco points</span>
          <strong className="mono-num">{points}</strong>
          <span className="small">
            {user ? `Level ${milestoneLevel} · ${pointsToNext} pts to next badge` : "Sign in to earn eco points"}
          </span>
          {user && (
            <div className="progress" style={{ marginTop: 10, marginBottom: 0 }}>
              <span style={{ width: `${milestoneProgress}%` }} />
            </div>
          )}
        </div>
        <div className="stat">
          <span className="small">Bin reports</span>
          <strong className="mono-num">{userReports.length}</strong>
          <span className="small">Submitted reports</span>
        </div>
        <div className="stat">
          <span className="small">Pickups booked</span>
          <strong className="mono-num">{userPickups.length}</strong>
          <span className="small">Live booking status</span>
        </div>
        <div className="stat">
          <span className="small">Mapped bins</span>
          <strong className="mono-num">{binCount}</strong>
          <span className="small">Active locations</span>
        </div>
      </div>

      <Reveal>
        <section className="section" style={{ paddingBottom: 20 }}>
          <h2>Quick actions</h2>
          <div className="grid3">
            {(
              [
                [MapPin, "Explore bin map", "/explore"],
                [Camera, "Report bin fill level", "/report"],
                [CalendarDays, "Book a pickup", "/pickup"],
                [Trophy, "View rewards", "/rewards"],
              ] as const
            ).map(([Icon, title, url]) => (
              <Link to={url} className="card card-interactive" key={title}>
                <div className="feature-icon">
                  <Icon />
                </div>
                <h3>{title}</h3>
                <span className="small" style={{ color: "#14532d", fontWeight: 700 }}>
                  Open feature →
                </span>
              </Link>
            ))}
          </div>
        </section>
      </Reveal>

      <Reveal delayMs={70}>
        <section className="section" style={{ paddingTop: 24 }}>
        <div className="admin-gate-grid">
          <div className="card" style={{ overflowX: "auto" }}>
            <div className="admin-panel-head">
              <h2 style={{ margin: 0, fontSize: 22 }}>Pickup bookings</h2>
              <Link className="auth-link-btn" to="/pickup">
                + Book new pickup
              </Link>
            </div>
            {userPickups.length === 0 ? (
              <p className="muted">No pickups booked yet.</p>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Ward &amp; Category</th>
                    <th>Preferred Date</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {userPickups.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <b>{p.wasteCategory}</b>
                        <div className="small">{p.wardName}</div>
                      </td>
                      <td className="mono-num">{p.preferredDate}</td>
                      <td>
                        <span
                          className={`tag ${
                            p.status === "pending"
                              ? "yellow"
                              : p.status === "cancelled"
                                ? "red"
                                : ""
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="card" style={{ overflowX: "auto" }}>
            <div className="admin-panel-head">
              <h2 style={{ margin: 0, fontSize: 22 }}>Submitted bin reports</h2>
              <Link className="auth-link-btn" to="/report">
                + Report bin
              </Link>
            </div>
            {userReports.length === 0 ? (
              <p className="muted">No bin reports submitted yet.</p>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Location</th>
                    <th>Fill</th>
                    <th>Review</th>
                  </tr>
                </thead>
                <tbody>
                  {userReports.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <b>{r.binLocation}</b>
                        <div className="small">{r.wardName}</div>
                      </td>
                      <td className="mono-num">
                        <b>{r.reportedFill}%</b>
                      </td>
                      <td>
                        <span
                          className={`tag ${
                            r.reviewStatus === "pending" ? "yellow" : ""
                          }`}
                        >
                          {r.reviewStatus}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
        </section>
      </Reveal>
    </div>
  );
}
