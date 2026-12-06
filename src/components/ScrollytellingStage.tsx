import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowRight, BarChart3, CalendarCheck, Cpu, MapPin } from "lucide-react";
import type { Stats } from "@/lib/api";
import { AnimatedNumber, useElementScrollProgress } from "@/components/ScrollReveal";

gsap.registerPlugin(ScrollTrigger);

type ChapterDef = {
  id: string;
  index: string;
  kicker: string;
  title: string;
  description: string;
  ctaLabel: string;
  ctaHref: string;
};

const CHAPTERS: ChapterDef[] = [
  {
    id: "locate",
    index: "01",
    kicker: "Spatial Discovery",
    title: "Locate verified bins & drop-off hubs",
    description:
      "Every ward pin and authorised recycling centre is mapped live across Bengaluru. Filter by fill urgency or search your street to find the nearest active bin.",
    ctaLabel: "Explore live map",
    ctaHref: "/explore",
  },
  {
    id: "report",
    index: "02",
    kicker: "Hardware Sensing & Decomposition",
    title: "Track bin fill levels before overflow hits",
    description:
      "Residents attach an inspection photo and adjust the fill gauge on site. Electronic assemblies are sorted cleanly before capacity crosses the dispatch threshold.",
    ctaLabel: "Report a bin",
    ctaHref: "/report",
  },
  {
    id: "dispatch",
    index: "03",
    kicker: "Dynamic Routing",
    title: "Convert retired devices into green grid capacity",
    description:
      "High-fill bins and doorstep pickup bookings feed straight into ward operations, tracing clean collection paths toward verified processing facilities.",
    ctaLabel: "Book doorstep pickup",
    ctaHref: "/pickup",
  },
  {
    id: "recover",
    index: "04",
    kicker: "Circular Impact",
    title: "Measure recovery & earn eco rewards",
    description:
      "Verified reports (+50 pts) and completed pickups (+100 pts) power the city leaderboard and live analytics command center across every ward.",
    ctaLabel: "Open data dashboard",
    ctaHref: "/dashboard",
  },
];

type ScrollytellingStageProps = {
  stats: Stats;
};

export default function ScrollytellingStage({ stats }: ScrollytellingStageProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const stageCardRef = useRef<HTMLDivElement | null>(null);
  const chapterRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [manualOverride, setManualOverride] = useState<number | null>(null);
  const [simulatedFill, setSimulatedFill] = useState(76);
  const scrollProgress = useElementScrollProgress(sectionRef);

  // GSAP ScrollTrigger subtle depth & scale choreography on the sticky visual stage
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const section = sectionRef.current;
    const stageCard = stageCardRef.current;
    if (!section || !stageCard) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        stageCard,
        { scale: 0.97, opacity: 0.9 },
        {
          scale: 1,
          opacity: 1,
          ease: "none",
          scrollTrigger: {
            trigger: section,
            start: "top 80%",
            end: "top 25%",
            scrub: true,
          },
        }
      );
    }, sectionRef);

    return () => ctx.revert();
  }, []);

  useEffect(() => {
    let rafId = 0;

    const updateActiveChapter = () => {
      rafId = 0;
      const focalY = window.innerHeight * 0.44;
      let bestIdx = 0;
      let bestDistance = Number.POSITIVE_INFINITY;

      chapterRefs.current.forEach((el, idx) => {
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const center = rect.top + rect.height / 2;
        const dist = Math.abs(center - focalY);
        if (dist < bestDistance) {
          bestDistance = dist;
          bestIdx = idx;
        }
      });

      setActiveIndex(bestIdx);
    };

    const onScroll = () => {
      setManualOverride(null);
      if (rafId === 0) {
        rafId = window.requestAnimationFrame(updateActiveChapter);
      }
    };

    const id = window.requestAnimationFrame(updateActiveChapter);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(id);
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const currentIdx = manualOverride ?? activeIndex;
  const activeChapter = CHAPTERS[currentIdx];

  const handleSelectChapter = (idx: number) => {
    setManualOverride(idx);
    const target = chapterRefs.current[idx];
    if (target) {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({
        behavior: reduced ? "auto" : "smooth",
        block: "center",
      });
    }
  };

  // Continuous scroll-linked visual metrics
  const disassemblyRatio = useMemo(() => {
    if (currentIdx === 0) return 0;
    if (currentIdx === 1) {
      return Math.min(1, Math.max(0.15, (scrollProgress - 0.14) / 0.28));
    }
    return 1;
  }, [currentIdx, scrollProgress]);

  const routeDrawRatio = useMemo(() => {
    if (currentIdx < 2) return 0.25;
    if (currentIdx === 2) {
      return Math.min(1, Math.max(0.18, (scrollProgress - 0.35) / 0.35));
    }
    return 1;
  }, [currentIdx, scrollProgress]);

  const routeLength = 340;
  const routeDashOffset = routeLength * (1 - routeDrawRatio);

  const ringProgress = useMemo(() => {
    if (currentIdx === 3) {
      return Math.min(1, Math.max(0.55, (scrollProgress - 0.55) / 0.38));
    }
    return 0.78;
  }, [currentIdx, scrollProgress]);

  const dynamicBinFill =
    currentIdx === 1
      ? Math.round(32 + Math.min(1, Math.max(0, (scrollProgress - 0.12) / 0.32)) * 58)
      : simulatedFill;

  const activeBinColor =
    dynamicBinFill >= 80 ? "#fb7185" : dynamicBinFill >= 50 ? "#fbbf24" : "#34d399";

  return (
    <section ref={sectionRef} className="scrolly-band" aria-label="E-waste lifecycle story">
      <div className="container">
        <div className="scrolly-head">
          <div>
            <span className="eyebrow">Circular Workflow</span>
            <h2 style={{ margin: "10px 0 6px", fontSize: 32, letterSpacing: "-0.9px" }}>
              How every drop-off powers the city grid
            </h2>
            <p className="muted" style={{ margin: 0, maxWidth: "60ch" }}>
              Scroll through each stage or click a chapter to inspect the interactive recovery sequence.
            </p>
          </div>
          <div className="scrolly-progress-meta">
            <span className="mono-num">
              Stage {activeChapter.index} / 04
            </span>
            <div className="scrolly-rail-mini" aria-hidden="true">
              <span style={{ transform: `scaleX(${Math.max(0.12, scrollProgress)})` }} />
            </div>
          </div>
        </div>

        <div className="scrolly-grid">
          <div className="scrolly-chapters">
            {CHAPTERS.map((ch, idx) => {
              const isActive = idx === currentIdx;
              return (
                <button
                  key={ch.id}
                  ref={(el) => {
                    chapterRefs.current[idx] = el;
                  }}
                  type="button"
                  onClick={() => handleSelectChapter(idx)}
                  className={`scrolly-chapter ${isActive ? "active" : ""}`}
                >
                  <div className="scrolly-chapter-index">
                    <span>
                      {ch.index}. {ch.kicker}
                    </span>
                    <span className="mono-num" style={{ color: isActive ? "#34d399" : "#6b8274" }}>
                      {isActive ? "Focused" : "View"}
                    </span>
                  </div>
                  <h3>{ch.title}</h3>
                  <p>{ch.description}</p>
                  <div className="scrolly-chapter-foot">
                    <span>Open workflow</span>
                    <Link
                      to={ch.ctaHref}
                      onClick={(e) => e.stopPropagation()}
                      style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "#6ee7b7" }}
                    >
                      {ch.ctaLabel} <ArrowRight size={14} />
                    </Link>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="scrolly-sticky">
            <div ref={stageCardRef} className="scrolly-stage-card">
              <div className="scrolly-stage-head">
                <div>
                  <span className="scrolly-stage-kicker">
                    Chapter {activeChapter.index} · {activeChapter.kicker}
                  </span>
                  <h3 className="scrolly-stage-title">{activeChapter.title}</h3>
                </div>
                <div className="scrolly-stage-tabs" role="tablist" aria-label="Workflow stages">
                  {CHAPTERS.map((ch, idx) => (
                    <button
                      key={ch.id}
                      type="button"
                      role="tab"
                      aria-selected={idx === currentIdx}
                      onClick={() => handleSelectChapter(idx)}
                      className={`scrolly-stage-tab ${idx === currentIdx ? "active" : ""}`}
                    >
                      {ch.index}
                    </button>
                  ))}
                </div>
              </div>

              <div key={activeChapter.id} className="scrolly-visual-frame">
                {currentIdx === 0 && (
                  <div style={{ width: "100%", display: "grid", placeItems: "center", gap: 14 }}>
                    <svg
                      viewBox="0 0 360 220"
                      style={{ width: "100%", maxWidth: 360, height: 210 }}
                      aria-hidden="true"
                    >
                      <defs>
                        <radialGradient id="radarGlow" cx="50%" cy="50%" r="50%">
                          <stop offset="0%" stopColor="#34d399" stopOpacity="0.3" />
                          <stop offset="100%" stopColor="#34d399" stopOpacity="0" />
                        </radialGradient>
                      </defs>
                      <circle cx="180" cy="110" r="92" fill="url(#radarGlow)" />
                      <circle
                        cx="180"
                        cy="110"
                        r="86"
                        fill="none"
                        stroke="rgba(167,243,208,0.22)"
                        strokeWidth="1.2"
                      />
                      <circle
                        cx="180"
                        cy="110"
                        r="56"
                        fill="none"
                        stroke="rgba(167,243,208,0.28)"
                        strokeDasharray="4 4"
                        strokeWidth="1.2"
                      />
                      <circle
                        cx="180"
                        cy="110"
                        r="26"
                        fill="none"
                        stroke="rgba(167,243,208,0.4)"
                        strokeWidth="1.2"
                      />
                      <g className="radar-ring" style={{ transformOrigin: "180px 110px" }}>
                        <path
                          d="M 180 110 L 180 24 A 86 86 0 0 1 254 67 Z"
                          fill="rgba(52, 211, 153, 0.22)"
                        />
                        <line
                          x1="180"
                          y1="110"
                          x2="180"
                          y2="24"
                          stroke="#6ee7b7"
                          strokeWidth="2"
                        />
                      </g>
                      <circle cx="180" cy="110" r="6" fill="#6ee7b7" />
                      <circle cx="128" cy="76" r="5" fill="#fbbf24" />
                      <circle cx="236" cy="86" r="5" fill="#38bdf8" />
                      <circle cx="212" cy="156" r="6" fill="#fb7185" />
                      <circle cx="142" cy="148" r="4.5" fill="#6ee7b7" />
                    </svg>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        fontSize: 13,
                        color: "#cde8da",
                      }}
                    >
                      <MapPin size={15} color="#6ee7b7" />
                      <span>
                        Interactive map tracks{" "}
                        <strong className="mono-num">{stats.bins}</strong> mapped bins &amp;{" "}
                        <strong className="mono-num">{stats.centres}</strong> centres
                      </span>
                    </div>
                  </div>
                )}

                {currentIdx === 1 && (
                  <div style={{ width: "100%", display: "grid", placeItems: "center", gap: 16 }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 24,
                        flexWrap: "wrap",
                        justifyContent: "center",
                      }}
                    >
                      {/* Scroll-driven exploded electronics stack + live fill vessel */}
                      <svg viewBox="0 0 160 185" width="148" height="174" aria-hidden="true">
                        {/* Exploded silicon layer */}
                        <g
                          style={{
                            transform: `translate3d(0, ${-disassemblyRatio * 10}px, 0)`,
                            transition: "transform 0.2s ease",
                          }}
                        >
                          <rect
                            x="36"
                            y="8"
                            width="88"
                            height="12"
                            rx="5"
                            fill="rgba(163, 230, 53, 0.28)"
                            stroke="#a3e635"
                            strokeWidth="1.2"
                          />
                        </g>
                        <rect
                          x="26"
                          y="26"
                          width="108"
                          height="144"
                          rx="16"
                          fill="rgba(255,255,255,0.06)"
                          stroke="rgba(255,255,255,0.28)"
                          strokeWidth="2"
                        />
                        <clipPath id="binChamberClip">
                          <rect x="30" y="30" width="100" height="136" rx="12" />
                        </clipPath>
                        <g clipPath="url(#binChamberClip)">
                          <rect
                            className="bin-wave-fill"
                            x="30"
                            y={30 + 136 * (1 - dynamicBinFill / 100)}
                            width="100"
                            height={136 * (dynamicBinFill / 100)}
                            fill={activeBinColor}
                            fillOpacity="0.82"
                          />
                        </g>
                        <text
                          x="80"
                          y="104"
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize="24"
                          fontWeight="800"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {dynamicBinFill}%
                        </text>
                      </svg>

                      <div style={{ maxWidth: 235, display: "grid", gap: 10 }}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: "#99f6e4", fontWeight: 700 }}>
                          <Cpu size={14} />
                          <span>
                            {dynamicBinFill >= 80
                              ? "Dispatch threshold reached"
                              : dynamicBinFill >= 50
                                ? "Approaching pickup capacity"
                                : "Nominal storage capacity"}
                          </span>
                        </div>
                        <p style={{ margin: 0, fontSize: 13, color: "#d4ebde", lineHeight: 1.55 }}>
                          Fill level responds dynamically as you scroll through this stage or test
                          the sensor slider below.
                        </p>
                        <label
                          style={{ fontSize: 12, color: "#a9d5c2", display: "grid", gap: 6 }}
                        >
                          <span>Test gauge sensitivity: {simulatedFill}%</span>
                          <input
                            type="range"
                            min={10}
                            max={100}
                            value={simulatedFill}
                            onChange={(e) => setSimulatedFill(Number(e.target.value))}
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                )}

                {currentIdx === 2 && (
                  <div style={{ width: "100%", display: "grid", placeItems: "center", gap: 12 }}>
                    <svg
                      viewBox="0 0 380 205"
                      style={{ width: "100%", maxWidth: 380, height: 196 }}
                      aria-hidden="true"
                    >
                      <path
                        d="M 38 156 C 102 156, 118 54, 190 56 C 260 58, 252 142, 338 82"
                        fill="none"
                        stroke="rgba(255,255,255,0.16)"
                        strokeWidth="5"
                        strokeLinecap="round"
                        strokeDasharray="6 8"
                      />
                      <path
                        d="M 38 156 C 102 156, 118 54, 190 56 C 260 58, 252 142, 338 82"
                        fill="none"
                        stroke="#34d399"
                        strokeWidth="5"
                        strokeLinecap="round"
                        strokeDasharray={routeLength}
                        strokeDashoffset={routeDashOffset}
                        style={{ transition: "stroke-dashoffset 0.14s linear" }}
                      />
                      <circle cx="38" cy="156" r="10" fill="#0d9488" stroke="#ffffff" strokeWidth="2.5" />
                      <text x="38" y="182" textAnchor="middle" fill="#cde8da" fontSize="11">
                        Hub
                      </text>
                      <circle
                        cx="190"
                        cy="56"
                        r="11"
                        fill={routeDrawRatio > 0.45 ? "#fbbf24" : "#335c4e"}
                        stroke="#ffffff"
                        strokeWidth="2.5"
                      />
                      <text x="190" y="34" textAnchor="middle" fill="#fde68a" fontSize="11">
                        High-Fill Bin
                      </text>
                      <circle
                        cx="338"
                        cy="82"
                        r="11"
                        fill={routeDrawRatio > 0.88 ? "#38bdf8" : "#335c4e"}
                        stroke="#ffffff"
                        strokeWidth="2.5"
                      />
                      <text x="338" y="108" textAnchor="middle" fill="#bae6fd" fontSize="11">
                        Facility
                      </text>
                    </svg>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        fontSize: 13,
                        color: "#cde8da",
                      }}
                    >
                      <CalendarCheck size={15} color="#6ee7b7" />
                      <span>
                        Route progress{" "}
                        <strong className="mono-num">{Math.round(routeDrawRatio * 100)}%</strong>{" "}
                        traced by scroll position
                      </span>
                    </div>
                  </div>
                )}

                {currentIdx === 3 && (
                  <div style={{ width: "100%", display: "grid", placeItems: "center", gap: 14 }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 28,
                        flexWrap: "wrap",
                        justifyContent: "center",
                      }}
                    >
                      <svg viewBox="0 0 180 180" width="168" height="168" aria-hidden="true">
                        <circle
                          cx="90"
                          cy="90"
                          r="70"
                          fill="none"
                          stroke="rgba(255,255,255,0.12)"
                          strokeWidth="12"
                        />
                        <circle
                          cx="90"
                          cy="90"
                          r="70"
                          fill="none"
                          stroke="#34d399"
                          strokeWidth="12"
                          strokeLinecap="round"
                          strokeDasharray={440}
                          strokeDashoffset={440 * (1 - 0.86 * ringProgress)}
                          transform="rotate(-90 90 90)"
                          style={{ transition: "stroke-dashoffset 0.28s ease" }}
                        />
                        <circle
                          cx="90"
                          cy="90"
                          r="50"
                          fill="none"
                          stroke="rgba(255,255,255,0.10)"
                          strokeWidth="10"
                        />
                        <circle
                          cx="90"
                          cy="90"
                          r="50"
                          fill="none"
                          stroke="#38bdf8"
                          strokeWidth="10"
                          strokeLinecap="round"
                          strokeDasharray={314}
                          strokeDashoffset={314 * (1 - 0.72 * ringProgress)}
                          transform="rotate(-90 90 90)"
                          style={{ transition: "stroke-dashoffset 0.28s ease" }}
                        />
                        <text
                          x="90"
                          y="87"
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize="20"
                          fontWeight="800"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          +100
                        </text>
                        <text x="90" y="106" textAnchor="middle" fill="#a9d5c2" fontSize="11">
                          PTS / PICKUP
                        </text>
                      </svg>
                      <div style={{ display: "grid", gap: 8, fontSize: 13, color: "#d7eee1" }}>
                        <div>
                          <strong style={{ color: "#6ee7b7" }}>+50 pts</strong> · Verified bin
                          fill report
                        </div>
                        <div>
                          <strong style={{ color: "#7dd3fc" }}>+100 pts</strong> · Completed
                          doorstep pickup
                        </div>
                        <div style={{ marginTop: 4 }}>
                          <Link className="btn light" to="/dashboard">
                            <BarChart3 size={15} />
                            <span>Inspect analytics dashboard</span>
                          </Link>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="scrolly-stage-metrics">
                <div className="scrolly-metric-cell">
                  <span>Registered wards</span>
                  <strong>
                    <AnimatedNumber value={stats.wards} />
                  </strong>
                </div>
                <div className="scrolly-metric-cell">
                  <span>Active e-waste bins</span>
                  <strong>
                    <AnimatedNumber value={stats.bins} />
                  </strong>
                </div>
                <div className="scrolly-metric-cell">
                  <span>Completed pickups</span>
                  <strong>
                    <AnimatedNumber value={stats.completedPickups} />
                  </strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
