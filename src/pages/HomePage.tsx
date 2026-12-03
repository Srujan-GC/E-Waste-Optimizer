import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, MapPin, Camera, CalendarCheck, Trophy, Recycle, Leaf, ShieldCheck } from "lucide-react";
import { stats as defaultStats, wards as defaultWards } from "@/lib/data";
import { fetchStats, fetchWards } from "@/lib/api";

export default function HomePage() {
  const [stats, setStats] = useState(defaultStats);
  const [wards, setWards] = useState(defaultWards);

  useEffect(() => {
    let active = true;
    fetchStats().then((s) => {
      if (active) setStats(s);
    });
    fetchWards().then((w) => {
      if (active && w.length > 0) setWards(w);
    });
    return () => {
      active = false;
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
              Find responsible e-waste drop-off points, report bin status and arrange a convenient
              pickup — all in one place.
            </p>
            <div className="hero-actions">
              <Link className="btn" to="/explore">
                Find a collection point <ArrowRight size={17} />
              </Link>
              <Link className="btn light" to="/report">
                Report a bin
              </Link>
            </div>
            <div className="small" style={{ marginTop: 18 }}>
              ♻ A smarter, cleaner city starts with one responsible action.
            </div>
          </div>
          <div className="hero-art">
            <div className="art-circle" />
            <div className="big-leaf">♻️</div>
            <div className="art-card one">
              <span className="tag">CITY SNAPSHOT</span>
              <h3 style={{ fontSize: 27, margin: "12px 0 4px" }}>{stats.wards} wards</h3>
              <span className="small">Ward directory prototype</span>
            </div>
            <div className="art-card two">
              <b>Make it count 🌱</b>
              <p className="small">Report a bin, recycle responsibly and earn points.</p>
              <span className="tag">+50 ECO POINTS</span>
            </div>
          </div>
        </div>
      </section>
      <section className="container">
        <div className="stats">
          {(
            [
              ["Ward directory", stats.wards],
              ["Demo bin records", stats.bins],
              ["Centre records", stats.centres],
              ["Sample recycled (kg)", stats.recycled],
            ] as const
          ).map(([l, v]) => (
            <div className="stat" key={l}>
              <span className="small">{l}</span>
              <strong>{v}</strong>
              <span className="small">Prototype figures · not live data</span>
            </div>
          ))}
        </div>
      </section>
      <section className="section container">
        <div className="section-head">
          <div>
            <span className="eyebrow">HOW IT WORKS</span>
            <h2>From e-waste to a better city</h2>
            <p className="muted">Simple tools that help residents take the right next step.</p>
          </div>
          <Link className="btn light" to="/explore">
            Explore platform <ArrowRight size={16} />
          </Link>
        </div>
        <div className="grid3">
          {(
            [
              [
                MapPin,
                "Find nearby",
                "Explore collection locations on a city map and browse ward-level information.",
              ],
              [
                Camera,
                "Report a bin",
                "Share a photo and a fill-level estimate so the community can keep information fresh.",
              ],
              [
                CalendarCheck,
                "Book a pickup",
                "Send a collection request and track its progress from your dashboard.",
              ],
              [
                Trophy,
                "Earn rewards",
                "Collect points for verified recycling activity and celebrate your impact.",
              ],
              [
                Recycle,
                "Track impact",
                "See sample city insights and ward-level recycling activity.",
              ],
              [
                ShieldCheck,
                "Recycle responsibly",
                "Check authorization details before handing over electronic waste.",
              ],
            ] as const
          ).map(([Icon, title, desc]) => (
            <div className="card" key={title}>
              <div className="feature-icon">
                <Icon size={22} />
              </div>
              <h3>{title}</h3>
              <p>{desc}</p>
            </div>
          ))}
        </div>
      </section>
      <section className="section" style={{ background: "#edf6ef" }}>
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">START LOCAL</span>
              <h2>Explore Bengaluru wards</h2>
              <p className="muted">
                A starter directory with sample ward records. Replace with official ward GIS data.
              </p>
            </div>
            <Link className="btn" to="/wards">
              View all wards <ArrowRight size={16} />
            </Link>
          </div>
          <div className="grid3">
            {wards.slice(0, 3).map((w) => (
              <div className="card" key={w.id}>
                <span className="tag">{w.corporation}</span>
                <h3>{w.name}</h3>
                <p>
                  {w.bins} sample bins · {w.centres} sample centres
                </p>
                <div className="progress">
                  <span style={{ width: w.fill + "%" }} />
                </div>
                <span className="small">Estimated demo fill level: {w.fill}%</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
