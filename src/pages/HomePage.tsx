import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CalendarCheck,
  Camera,
  Leaf,
  MapPin,
  Recycle,
  ShieldCheck,
  Trophy,
} from "lucide-react";
import { DATA_CHANGE_EVENT, fetchStats, fetchWards, type Stats } from "@/lib/api";
import type { Ward } from "@/lib/data";
import EcoWardLogo from "@/components/EcoWardLogo";
import { Reveal } from "@/components/ScrollReveal";

export default function HomePage() {
  const [stats, setStats] = useState<Stats>({
    wards: 0,
    bins: 0,
    centres: 0,
    completedPickups: 0,
  });
  const [wards, setWards] = useState<Ward[]>([]);

  useEffect(() => {
    let active = true;
    const load = () => {
      Promise.all([fetchStats(), fetchWards()]).then(([s, w]) => {
        if (!active) return;
        setStats(s);
        setWards(w);
      });
    };
    load();
    window.addEventListener(DATA_CHANGE_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(DATA_CHANGE_EVENT, load);
    };
  }, []);

  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <span className="eyebrow">
              <Leaf size={14} /> SMARTER RECYCLING FOR BENGALURU
            </span>
            <h1>
              Give your old electronics a <span style={{ color: "#16834a" }}>better future.</span>
            </h1>
            <p>
              Find responsible e-waste drop-off points, report live bin fill levels and arrange a
              convenient doorstep pickup — all in one place.
            </p>
            <div className="hero-actions">
              <Link className="btn" to="/explore">
                Find a collection point <ArrowRight size={17} />
              </Link>
              <Link className="btn light" to="/report">
                Report bin fill
              </Link>
              <Link className="btn outline" to="/pickup">
                Book pickup
              </Link>
            </div>
            <div className="small" style={{ marginTop: 18 }}>
              A smarter, cleaner city starts with one responsible action.
            </div>
          </div>
          <div className="hero-art">
            <div className="art-circle" />
            <div className="big-leaf" aria-hidden="true">
              <EcoWardLogo size={126} variant="hero" />
            </div>
            <Link to="/explore" className="art-card one">
              <span className="tag">CITY NETWORK</span>
              <h3 style={{ fontSize: 27, margin: "12px 0 4px" }} className="mono-num">
                {stats.wards} {stats.wards === 1 ? "ward" : "wards"}
              </h3>
              <span className="small">
                {stats.bins} active {stats.bins === 1 ? "bin" : "bins"} mapped →
              </span>
            </Link>
            <Link to="/rewards" className="art-card two">
              <b>Make it count</b>
              <p className="small" style={{ margin: "6px 0 10px" }}>
                Verify a bin report or complete a pickup to climb the leaderboard.
              </p>
              <span className="tag">+50 / +100 PTS</span>
            </Link>
          </div>
        </div>
      </section>

      <section className="container">
        <div className="stats">
          {(
            [
              ["Registered wards", stats.wards, "/wards"],
              ["E-waste bins", stats.bins, "/explore"],
              ["Collection centres", stats.centres, "/explore"],
              ["Completed pickups", stats.completedPickups, "/pickup"],
            ] as const
          ).map(([label, value, href], index) => (
            <Reveal key={label} delayMs={index * 60}>
              <Link className="stat card-interactive" style={{ display: "block" }} to={href}>
                <span className="small">{label}</span>
                <strong className="mono-num">{value}</strong>
                <span className="small">View live details →</span>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="section container">
        <Reveal>
          <div className="section-head">
            <div>
              <span className="eyebrow">HOW IT WORKS</span>
              <h2>From e-waste to a better city</h2>
              <p className="muted">Choose an operation below to jump straight into action.</p>
            </div>
            <Link className="btn light" to="/explore">
              Open interactive map <ArrowRight size={16} />
            </Link>
          </div>
        </Reveal>
        <div className="grid3">
          {(
            [
              [
                MapPin,
                "Find nearby",
                "Explore mapped bins and collection centres across Bengaluru wards.",
                "/explore",
                "Open city map →",
              ],
              [
                Camera,
                "Report a bin",
                "Share a photo and slide the fill gauge so collection teams can dispatch quickly.",
                "/report",
                "Report fill level →",
              ],
              [
                CalendarCheck,
                "Book a pickup",
                "Schedule doorstep e-waste collection and track live status updates.",
                "/pickup",
                "Schedule pickup →",
              ],
              [
                Trophy,
                "Earn rewards",
                "Collect eco points for verified bin reports and completed pickups.",
                "/rewards",
                "View leaderboard →",
              ],
              [
                Recycle,
                "Track ward fill",
                "Inspect live bin density and average fill across registered Bengaluru wards.",
                "/wards",
                "Browse wards →",
              ],
              [
                ShieldCheck,
                "Manage operations",
                "Pin new bins on the map, review reports, and verify centres in Admin.",
                "/admin",
                "Open Admin console →",
              ],
            ] as const
          ).map(([Icon, title, desc, href, cta], index) => (
            <Reveal key={title} delayMs={index * 65}>
              <Link className="card card-interactive" style={{ display: "block", height: "100%" }} to={href}>
                <div className="feature-icon">
                  <Icon size={22} />
                </div>
                <h3>{title}</h3>
                <p>{desc}</p>
                <span className="small" style={{ color: "#14532d", fontWeight: 700 }}>
                  {cta}
                </span>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="section" style={{ background: "#edf6ef" }}>
        <div className="container">
          <Reveal>
            <div className="section-head">
              <div>
                <span className="eyebrow">START LOCAL</span>
                <h2>Explore Bengaluru wards</h2>
                <p className="muted">
                  Live ward directory populated by administrators and community bin updates.
                </p>
              </div>
              <Link className="btn" to="/wards">
                View all wards <ArrowRight size={16} />
              </Link>
            </div>
          </Reveal>
          {wards.length === 0 ? (
            <Reveal delayMs={80}>
              <div className="card">
                <h3>No wards added yet</h3>
                <p>
                  Open the Admin console to register Bengaluru wards, pin e-waste bins on the map,
                  and add collection centres.
                </p>
                <div style={{ marginTop: 14 }}>
                  <Link className="btn light" to="/admin">
                    Open Admin setup →
                  </Link>
                </div>
              </div>
            </Reveal>
          ) : (
            <div className="grid3">
              {wards.slice(0, 3).map((w, index) => (
                <Reveal key={w.id} delayMs={index * 70}>
                  <Link
                    className="card card-interactive"
                    style={{ display: "block", height: "100%" }}
                    to={`/explore?q=${encodeURIComponent(w.name)}`}
                  >
                    <span className="tag">{w.corporation}</span>
                    <h3>{w.name}</h3>
                    <p>
                      {w.bins} {w.bins === 1 ? "bin" : "bins"} · {w.centres}{" "}
                      {w.centres === 1 ? "centre" : "centres"}
                    </p>
                    <div className="progress">
                      <span
                        style={{
                          width: w.fill + "%",
                          background:
                            w.fill >= 80 ? "#dc2626" : w.fill >= 50 ? "#d97706" : "#2e9b5b",
                        }}
                      />
                    </div>
                    <span className="small">Average bin fill level: {w.fill}% · Inspect →</span>
                  </Link>
                </Reveal>
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
