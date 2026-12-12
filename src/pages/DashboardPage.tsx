import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { CalendarDays, Camera, LogOut, MapPin, Trophy, User } from "lucide-react";
import InteractiveDataDashboard from "@/components/InteractiveDataDashboard";
import { useAuth } from "@/components/AuthContext";
import { AnimatedNumber, Reveal } from "@/components/ScrollReveal";
import { InteractiveTiltCard, MOTION_SPRING } from "@/components/MotionPrimitives";
import {
  DATA_CHANGE_EVENT,
  fetchBins,
  fetchCentres,
  fetchPickups,
  fetchReports,
  fetchUserRewards,
  fetchWards,
  type RewardTransaction,
} from "@/lib/api";
import type { BinReport, Centre, EwasteBin, PickupBooking, Ward } from "@/lib/data";
import { showToast } from "@/lib/toast";

type DashboardView = "all" | "analytics" | "activity";

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const [wards, setWards] = useState<Ward[]>([]);
  const [bins, setBins] = useState<EwasteBin[]>([]);
  const [centres, setCentres] = useState<Centre[]>([]);
  const [reports, setReports] = useState<BinReport[]>([]);
  const [pickups, setPickups] = useState<PickupBooking[]>([]);
  const [rewardHistory, setRewardHistory] = useState<RewardTransaction[]>([]);
  const [activeView, setActiveView] = useState<DashboardView>("all");

  useEffect(() => {
    let active = true;
    const load = () => {
      Promise.all([
        fetchWards(),
        fetchBins(),
        fetchCentres(),
        fetchReports(),
        fetchPickups(),
        fetchUserRewards(),
      ]).then(([w, b, c, r, p, rewards]) => {
        if (!active) return;
        setWards(w);
        setBins(b);
        setCentres(c);
        setReports(r);
        setPickups(p);
        setRewardHistory(rewards);
      });
    };
    load();
    window.addEventListener(DATA_CHANGE_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(DATA_CHANGE_EVENT, load);
    };
  }, [user?.id]);

  async function handleSignOut() {
    await signOut();
    showToast("Signed out of your E-Waste Optimizer account.", "info");
    navigate("/", { replace: true });
  }

  const userReports = user
    ? reports.filter(
        (r) =>
          (r.userId && r.userId === String(user.id)) ||
          (r.reporterEmail && r.reporterEmail.toLowerCase() === user.email.toLowerCase())
      )
    : [];

  const userPickups = user
    ? pickups.filter(
        (p) =>
          (p.userId && p.userId === String(user.id)) ||
          (p.userEmail && p.userEmail.toLowerCase() === user.email.toLowerCase())
      )
    : [];

  const points = user?.points ?? 0;
  const milestoneLevel = Math.floor(points / 100) + 1;
  const milestoneProgress = points % 100;
  const pointsToNext = 100 - milestoneProgress;

  const initials =
    user?.fullName
      ?.split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("") || "EW";

  return (
    <div className="container">
      <div className="pagehead theme-sky dashboard-header-row">
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          {user?.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.fullName}
              referrerPolicy="no-referrer"
              style={{
                width: 50,
                height: 50,
                borderRadius: 14,
                objectFit: "cover",
                border: "1px solid rgba(110, 231, 183, 0.35)",
              }}
            />
          ) : (
            <div
              aria-hidden="true"
              style={{
                width: 50,
                height: 50,
                borderRadius: 14,
                display: "grid",
                placeItems: "center",
                fontWeight: 800,
                fontSize: 18,
                background: "rgba(16, 185, 129, 0.16)",
                border: "1px solid rgba(110, 231, 183, 0.35)",
                color: "#6ee7b7",
              }}
            >
              {initials}
            </div>
          )}

          <div>
            <span className="eyebrow sky">
              E-Waste Optimizer · {user?.role === "ADMIN" ? "Administrator" : "Resident"} Dashboard
            </span>
            <h1>Welcome, {user?.fullName || "Resident"}</h1>
            <p className="muted" style={{ margin: 0 }}>
              {user
                ? `${user.email}${user.wardName ? ` · ${user.wardName}` : ""}`
                : "Discover nearby e-waste recycling centres and schedule doorstep pickups."}
            </p>
          </div>
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <div className="dash-segmented" role="tablist" aria-label="Dashboard sections">
            {(
              [
                ["all", "Full dashboard"],
                ["analytics", "City analytics"],
                ["activity", "My activity"],
              ] as const
            ).map(([key, label]) => {
              const selected = activeView === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className={`dash-seg-btn ${selected ? "active" : ""}`}
                  style={{ position: "relative" }}
                  onClick={() => setActiveView(key)}
                >
                  {selected && (
                    <motion.span
                      layoutId="dash-tab-pill"
                      className="dash-seg-pill-bg"
                      transition={MOTION_SPRING}
                    />
                  )}
                  <span style={{ position: "relative", zIndex: 1 }}>{label}</span>
                </button>
              );
            })}
          </div>

          <Link className="btn light" to="/profile">
            <User size={15} />
            <span>Profile</span>
          </Link>

          {user?.role === "ADMIN" && (
            <Link className="btn" to="/admin">
              Admin Dashboard
            </Link>
          )}

          <button type="button" className="btn outline" onClick={handleSignOut}>
            <LogOut size={16} />
            <span>Sign out</span>
          </button>
        </div>
      </div>

      <div key={activeView} className="panel-switch">
        {(activeView === "all" || activeView === "analytics") && (
          <InteractiveDataDashboard
            wards={wards}
            bins={bins}
            centres={centres}
            reports={reports}
            pickups={pickups}
            user={user}
          />
        )}

        {(activeView === "all" || activeView === "activity") && (
          <>
            <Reveal variant="scale">
              <section className="section" style={{ paddingBottom: 16 }}>
                <div className="section-head" style={{ marginBottom: 18 }}>
                  <div>
                    <span className="eyebrow">Resident Activity</span>
                    <h2>Personal impact &amp; bookings</h2>
                  </div>
                  <div className="small" style={{ fontWeight: 700, color: "#6ee7b7" }}>
                    Level {milestoneLevel} · {pointsToNext} pts to next badge
                  </div>
                </div>

                <div className="stats" style={{ marginTop: 0 }}>
                  <InteractiveTiltCard className="stat stat-accent-emerald">
                    <div className="stat-top-bar" />
                    <span className="small">Eco points</span>
                    <strong className="mono-num">
                      <AnimatedNumber value={points} />
                    </strong>
                    <span className="small">Level {milestoneLevel} active</span>
                    <div className="progress" style={{ marginTop: 10, marginBottom: 0 }}>
                      <span style={{ width: `${milestoneProgress}%` }} />
                    </div>
                  </InteractiveTiltCard>
                  <InteractiveTiltCard className="stat stat-accent-teal">
                    <div className="stat-top-bar" />
                    <span className="small">My bin reports</span>
                    <strong className="mono-num">
                      <AnimatedNumber value={userReports.length} />
                    </strong>
                    <span className="small">Submitted reports</span>
                  </InteractiveTiltCard>
                  <InteractiveTiltCard className="stat stat-accent-sky">
                    <div className="stat-top-bar" />
                    <span className="small">My pickups</span>
                    <strong className="mono-num">
                      <AnimatedNumber value={userPickups.length} />
                    </strong>
                    <span className="small">Live booking status</span>
                  </InteractiveTiltCard>
                  <InteractiveTiltCard className="stat stat-accent-amber">
                    <div className="stat-top-bar" />
                    <span className="small">Verified awards</span>
                    <strong className="mono-num">
                      <AnimatedNumber value={rewardHistory.length} />
                    </strong>
                    <span className="small">Reward transactions</span>
                  </InteractiveTiltCard>
                </div>
              </section>
            </Reveal>

            <Reveal variant="left">
              <section className="section" style={{ paddingTop: 18, paddingBottom: 18 }}>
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
                    <Link to={url} key={title} style={{ display: "block" }}>
                      <InteractiveTiltCard className="card card-interactive">
                        <div className="feature-icon">
                          <Icon />
                        </div>
                        <h3>{title}</h3>
                        <span className="small" style={{ color: "#6ee7b7", fontWeight: 700 }}>
                          Open feature →
                        </span>
                      </InteractiveTiltCard>
                    </Link>
                  ))}
                </div>
              </section>
            </Reveal>

            <Reveal variant="curtain" delayMs={70}>
              <section className="section" style={{ paddingTop: 18 }}>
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
                            <tr key={String(p.id)}>
                              <td>
                                <b>{p.wasteCategory}</b>
                                <div className="small">
                                  {p.wardName}
                                  {p.corporation ? ` · ${p.corporation.replace(" City Corporation", "")}` : ""}
                                </div>
                                {p.lat != null && p.lng != null && (
                                  <div className="small mono-num" style={{ color: "#a3e635" }}>
                                    {p.lat.toFixed(4)}, {p.lng.toFixed(4)}
                                  </div>
                                )}
                              </td>
                              <td className="mono-num">
                                <div>{p.preferredDate}</div>
                                {p.preferredTimeSlot && (
                                  <div className="small">{p.preferredTimeSlot.split(" · ")[0]}</div>
                                )}
                              </td>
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
                            <tr key={String(r.id)}>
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
          </>
        )}
      </div>
    </div>
  );
}
