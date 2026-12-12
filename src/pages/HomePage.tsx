import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowRight, BarChart3 } from "lucide-react";
import { DATA_CHANGE_EVENT, fetchStats, fetchWards, type Stats } from "@/lib/api";
import { type Ward, formatFillLabel } from "@/lib/data";
import EcoWardLogo from "@/components/EcoWardLogo";
import { AnimatedNumber, Reveal } from "@/components/ScrollReveal";
import {
  InteractiveTiltCard,
  MagneticLink,
  MotionTextReveal,
} from "@/components/MotionPrimitives";
import ScrollytellingStage from "@/components/ScrollytellingStage";

gsap.registerPlugin(ScrollTrigger);

const HeroScene3D = lazy(() => import("@/components/HeroScene3D"));

export default function HomePage() {
  const [stats, setStats] = useState<Stats>({
    wards: 0,
    bins: 0,
    centres: 0,
    recyclers: 0,
    completedPickups: 0,
  });
  const [wards, setWards] = useState<Ward[]>([]);
  const [heroScrollFactor, setHeroScrollFactor] = useState(0);

  const heroSectionRef = useRef<HTMLElement | null>(null);
  const heroCopyRef = useRef<HTMLDivElement | null>(null);
  const heroArtRef = useRef<HTMLDivElement | null>(null);
  const heroCardOneRef = useRef<HTMLAnchorElement | null>(null);
  const heroCardTwoRef = useRef<HTMLAnchorElement | null>(null);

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

  // GSAP ScrollTrigger hero depth parallax + 3D assembly scroll scrub
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const section = heroSectionRef.current;
    if (!section) return;

    const ctx = gsap.context(() => {
      if (heroCopyRef.current) {
        gsap.to(heroCopyRef.current, {
          y: -18,
          ease: "none",
          scrollTrigger: {
            trigger: section,
            start: "top top",
            end: "bottom top",
            scrub: true,
          },
        });
      }

      if (heroArtRef.current) {
        gsap.to(heroArtRef.current, {
          y: 26,
          ease: "none",
          scrollTrigger: {
            trigger: section,
            start: "top top",
            end: "bottom top",
            scrub: true,
            onUpdate: (self) => {
              setHeroScrollFactor(Number(self.progress.toFixed(3)));
            },
          },
        });
      }

      if (heroCardOneRef.current) {
        gsap.to(heroCardOneRef.current, {
          y: -24,
          ease: "none",
          scrollTrigger: {
            trigger: section,
            start: "top top",
            end: "bottom top",
            scrub: true,
          },
        });
      }

      if (heroCardTwoRef.current) {
        gsap.to(heroCardTwoRef.current, {
          y: 22,
          ease: "none",
          scrollTrigger: {
            trigger: section,
            start: "top top",
            end: "bottom top",
            scrub: true,
          },
        });
      }
    }, heroSectionRef);

    return () => ctx.revert();
  }, []);

  return (
    <>
      <section ref={heroSectionRef} className="hero hero-cinematic">
        {/* Subtle animated SVG telemetry waveform behind hero */}
        <svg className="hero-telemetry-wave" viewBox="0 0 1440 320" aria-hidden="true">
          <path
            className="hero-wave-path"
            d="M0 240 C 220 180, 420 290, 680 190 C 920 100, 1180 250, 1440 140"
            fill="none"
            stroke="rgba(52, 211, 153, 0.16)"
            strokeWidth="1.5"
          />
          <path
            className="hero-wave-path hero-wave-path--delayed"
            d="M0 270 C 280 210, 520 300, 790 210 C 1060 120, 1260 270, 1440 190"
            fill="none"
            stroke="rgba(163, 230, 53, 0.12)"
            strokeWidth="1.2"
          />
        </svg>

        <div className="container hero-grid">
          <div ref={heroCopyRef} className="hero-copy-col">
            <span className="eyebrow">
              <EcoWardLogo size={16} variant="standalone" /> E-Waste Optimizer · Find. Recycle. Make a Difference.
            </span>

            <MotionTextReveal
              as="h1"
              className="hero-display-headline"
              lines={[
                { text: "THE FUTURE" },
                { text: "IS NOT WASTE.", highlight: true },
              ]}
            />

            <p>
              Discover nearby e-waste recycling centres, report electronic waste, schedule pickups,
              and contribute to a cleaner Bengaluru.
            </p>

            <div className="hero-actions">
              <MagneticLink className="btn" to="/explore">
                <span>Find a collection point</span>
                <ArrowRight size={17} />
              </MagneticLink>
              <MagneticLink className="btn light" to="/dashboard">
                <BarChart3 size={16} />
                <span>Open data dashboard</span>
              </MagneticLink>
              <MagneticLink className="btn outline" to="/report">
                <span>Report bin fill</span>
              </MagneticLink>
            </div>

            <div className="hero-submeta small">
              <span>Live municipal mapping</span>
              <span aria-hidden="true">·</span>
              <span>Community fill verification</span>
              <span aria-hidden="true">·</span>
              <Link to="/brand" style={{ color: "#6ee7b7" }}>
                Brand identity system →
              </Link>
            </div>

            <p className="hero-drag-hint small">
              Grab an object. Move it. Explore the future of responsible recycling.
            </p>
          </div>

          <div ref={heroArtRef} className="hero-art hero-art-3d">
            <Suspense
              fallback={
                <div className="hero-3d-fallback" aria-hidden="true">
                  <EcoWardLogo size={136} variant="hero" />
                </div>
              }
            >
              <HeroScene3D scrollFactor={heroScrollFactor} />
            </Suspense>

            <Link ref={heroCardOneRef} to="/explore" className="art-card one">
              <span className="small" style={{ color: "#6ee7b7", fontWeight: 700 }}>
                City Network
              </span>
              <h3 style={{ fontSize: 27, margin: "6px 0 4px" }} className="mono-num">
                <AnimatedNumber value={stats.wards} />{" "}
                {stats.wards === 1 ? "ward" : "wards"}
              </h3>
              <span className="small">
                {stats.bins} active {stats.bins === 1 ? "bin" : "bins"} mapped →
              </span>
            </Link>

            <Link ref={heroCardTwoRef} to="/rewards" className="art-card two">
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <b>Eco Verification</b>
                <span className="mono-num small" style={{ color: "#a3e635", fontWeight: 700 }}>
                  +50 / +100 pts
                </span>
              </div>
              <p className="small" style={{ margin: "6px 0 0" }}>
                Verified reports and completed pickups climb the community leaderboard.
              </p>
            </Link>
          </div>
        </div>

        <a href="#network-metrics" className="hero-scroll-cue" aria-label="Scroll to explore live metrics">
          <span className="small">Scroll to explore</span>
          <span className="hero-scroll-line" aria-hidden="true">
            <i />
          </span>
        </a>
      </section>

      <section id="network-metrics" className="container" style={{ paddingBottom: 46 }}>
        <div className="stats">
          {(
            [
              ["Official GBA wards", stats.wards, "/wards", "stat-accent-emerald"],
              ["CPCB recyclers", stats.recyclers, "/explore?layer=recyclers", "stat-accent-sky"],
              ["E-waste bins", stats.bins, "/explore", "stat-accent-teal"],
              ["Completed pickups", stats.completedPickups, "/pickup", "stat-accent-amber"],
            ] as const
          ).map(([label, value, href, accentClass], index) => (
            <Reveal
              key={label}
              variant={index % 2 === 0 ? "scale" : "up"}
              delayMs={index * 65}
            >
              <Link style={{ display: "block" }} to={href}>
                <InteractiveTiltCard className={`stat card-interactive ${accentClass}`}>
                  <div className="stat-top-bar" />
                  <span className="small">{label}</span>
                  <strong className="mono-num">
                    <AnimatedNumber value={value} />
                  </strong>
                  <span className="small" style={{ color: "#6ee7b7" }}>
                    View live details →
                  </span>
                </InteractiveTiltCard>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>

      <ScrollytellingStage stats={stats} />

      <section className="section">
        <div className="container">
          <Reveal variant="curtain">
            <div className="section-head">
              <div>
                <span className="eyebrow sky">Start Local</span>
                <h2>Explore Bengaluru wards</h2>
                <p className="muted">
                  Live ward directory populated by administrators and community bin updates.
                </p>
              </div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <MagneticLink className="btn light" to="/dashboard">
                  <BarChart3 size={16} />
                  <span>Open data dashboard</span>
                </MagneticLink>
                <MagneticLink className="btn" to="/wards">
                  <span>View all wards</span>
                  <ArrowRight size={16} />
                </MagneticLink>
              </div>
            </div>
          </Reveal>
          {wards.length === 0 ? (
            <Reveal variant="scale" delayMs={80}>
              <div className="card">
                <h3>No wards added yet</h3>
                <p>
                  Open the Admin console to register Bengaluru wards, pin e-waste bins on the map,
                  and add collection centres.
                </p>
                <div style={{ marginTop: 14, display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <MagneticLink className="btn light" to="/admin">
                    Open Admin setup →
                  </MagneticLink>
                  <MagneticLink className="btn outline" to="/dashboard">
                    Explore analytics dashboard →
                  </MagneticLink>
                </div>
              </div>
            </Reveal>
          ) : (
            <div className="grid3">
              {wards.slice(0, 3).map((w, index) => (
                <Reveal
                  key={w.id}
                  variant={index === 0 ? "left" : index === 2 ? "right" : "scale"}
                  delayMs={index * 75}
                >
                  <Link
                    style={{ display: "block", height: "100%" }}
                    to={`/explore?q=${encodeURIComponent(w.name)}`}
                  >
                    <InteractiveTiltCard className="card card-interactive" style={{ height: "100%" }}>
                      <div className="small" style={{ color: "#6ee7b7", fontWeight: 700 }}>
                        {w.corporation} · GBA Ward #{w.wardNumber ?? w.id}
                      </div>
                      <h3 style={{ marginTop: 8 }}>{w.name}</h3>
                      <p>
                        {w.recyclersCount ?? 0} CPCB recyclers · {w.centres}{" "}
                        {w.centres === 1 ? "centre" : "centres"} · {w.bins}{" "}
                        {w.bins === 1 ? "bin" : "bins"}
                      </p>
                      <div className="progress">
                        <span
                          style={{
                            width: (w.fill ?? 0) + "%",
                            background:
                              w.fill == null
                                ? "#64748b"
                                : w.fill >= 80
                                  ? "#f43f5e"
                                  : w.fill >= 50
                                    ? "#f59e0b"
                                    : "#10b981",
                          }}
                        />
                      </div>
                      <span className="small" style={{ color: "#6ee7b7" }}>
                        Average bin fill level: {formatFillLabel(w.fill)} · Inspect →
                      </span>
                    </InteractiveTiltCard>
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
