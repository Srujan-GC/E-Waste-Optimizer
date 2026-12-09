import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Check, Copy, Download, Grid3X3 } from "lucide-react";
import EcoWardLogo, {
  BrandWordmark,
  buildBrandSvgMarkup,
  type BrandTone,
} from "@/components/EcoWardLogo";
import {
  InteractiveTiltCard,
  MagneticButton,
  MagneticLink,
  MotionTextReveal,
} from "@/components/MotionPrimitives";
import { showToast } from "@/lib/toast";

const BRAND_COLORS = [
  {
    name: "Obsidian Black",
    role: "Primary background & icon chassis",
    hex: "#070908",
    textColor: "#F8FAFC",
  },
  {
    name: "Electric Lime",
    role: "Rebirth prism & high-tech highlight",
    hex: "#A3E635",
    textColor: "#070908",
  },
  {
    name: "Metallic Silver",
    role: "Optical scanner bracket & primary type",
    hex: "#E2E8F0",
    textColor: "#070908",
  },
  {
    name: "Carbon Graphite",
    role: "Elevated panels & hardware surfaces",
    hex: "#111513",
    textColor: "#F8FAFC",
  },
  {
    name: "Pure White",
    role: "Light polarity & monochrome invert",
    hex: "#FFFFFF",
    textColor: "#070908",
  },
] as const;

export default function BrandPage() {
  const [showGrid, setShowGrid] = useState(false);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  const downloadSvg = (
    filename: string,
    options: {
      includeWordmark: boolean;
      contained: boolean;
      tone: BrandTone;
      includeTagline?: boolean;
    }
  ) => {
    const markup = buildBrandSvgMarkup(options);
    const blob = new Blob([markup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Downloaded ${filename}`, "success");
  };

  const copyColor = async (hex: string, name: string) => {
    try {
      await navigator.clipboard.writeText(hex);
      setCopiedHex(hex);
      showToast(`Copied ${name} (${hex})`, "info");
      window.setTimeout(() => setCopiedHex((curr) => (curr === hex ? null : curr)), 1800);
    } catch {
      showToast(`${name}: ${hex}`, "info");
    }
  };

  return (
    <div className="container" style={{ paddingBottom: 40 }}>
      <div className="pagehead dashboard-header-row">
        <div>
          <span className="eyebrow">Brand Identity System</span>
          <MotionTextReveal
            as="h1"
            lines={[
              { text: "E-WASTE FINDER" },
              { text: "Electronics · Discovery · Rebirth", highlight: true },
            ]}
          />
          <p className="muted">
            Find. Recycle. Make a Difference. Built on a symmetrical circular-arc optical scanner
            aperture (Discovery), smooth PCB micro-via nodes and rounded E-chassis (Electronics),
            and an energized electric-lime core bar (Rebirth).
          </p>
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <button
            type="button"
            className={`filter-collapse-trigger ${showGrid ? "active" : ""}`}
            onClick={() => setShowGrid((prev) => !prev)}
            aria-pressed={showGrid}
          >
            <Grid3X3 size={15} color="#a3e635" />
            <span>{showGrid ? "Hide geometry grid" : "Show geometry grid"}</span>
          </button>
          <MagneticButton
            type="button"
            className="btn"
            onClick={() =>
              downloadSvg("ewaste-finder-primary-dark.svg", {
                includeWordmark: true,
                contained: true,
                tone: "brand",
                includeTagline: true,
              })
            }
          >
            <Download size={15} />
            <span>Export primary SVG</span>
          </MagneticButton>
        </div>
      </div>

      {/* 1. Primary Horizontal Logo: Dark vs Light Surface */}
      <section className="section" style={{ paddingTop: 36, paddingBottom: 24 }}>
        <div className="section-head">
          <div>
            <span className="eyebrow">01. Primary Horizontal Lockup</span>
            <h2>Dark &amp; light surface polarity</h2>
          </div>
          <span className="small muted">Symbol + engineered E-WASTE FINDER wordmark + tagline</span>
        </div>

        <div className="brand-showcase-split">
          <InteractiveTiltCard className="brand-plate brand-plate--dark">
            <div className="brand-plate-head">
              <span className="small">Dark Background · Obsidian Black (#070908)</span>
              <button
                type="button"
                className="preset-btn"
                onClick={() =>
                  downloadSvg("ewaste-finder-horizontal-dark.svg", {
                    includeWordmark: true,
                    contained: true,
                    tone: "brand",
                    includeTagline: true,
                  })
                }
              >
                <Download size={13} /> SVG
              </button>
            </div>
            <div className={`brand-stage ${showGrid ? "has-grid" : ""}`}>
              <BrandWordmark
                size="lg"
                tone="brand"
                variant="app-icon"
                subtitle="FIND. RECYCLE. MAKE A DIFFERENCE."
              />
            </div>
          </InteractiveTiltCard>

          <InteractiveTiltCard className="brand-plate brand-plate--light">
            <div className="brand-plate-head">
              <span className="small" style={{ color: "#334155" }}>
                Light Background · Clean Pure Surface
              </span>
              <button
                type="button"
                className="preset-btn brand-btn-light-surface"
                onClick={() =>
                  downloadSvg("ewaste-finder-horizontal-light.svg", {
                    includeWordmark: true,
                    contained: true,
                    tone: "light-surface",
                    includeTagline: true,
                  })
                }
              >
                <Download size={13} /> SVG
              </button>
            </div>
            <div className={`brand-stage ${showGrid ? "has-grid-light" : ""}`}>
              <BrandWordmark
                size="lg"
                tone="light-surface"
                variant="app-icon"
                subtitle="FIND. RECYCLE. MAKE A DIFFERENCE."
              />
            </div>
          </InteractiveTiltCard>
        </div>
      </section>

      {/* 2. Standalone Symbol, Compact Navbar & App Icon / Favicon */}
      <section className="section" style={{ paddingTop: 22, paddingBottom: 24 }}>
        <div className="section-head">
          <div>
            <span className="eyebrow sky">02. Mark &amp; Compact Navigation</span>
            <h2>Favicon, navbar lockup &amp; monochrome documents</h2>
          </div>
        </div>

        <div className="grid3">
          {/* Standalone Symbol & Favicon Scaling */}
          <InteractiveTiltCard className="card card-interactive">
            <div className="brand-plate-head" style={{ marginBottom: 16 }}>
              <b>Standalone &amp; Favicon</b>
              <button
                type="button"
                className="preset-btn"
                onClick={() =>
                  downloadSvg("ewaste-finder-favicon.svg", {
                    includeWordmark: false,
                    contained: true,
                    tone: "brand",
                  })
                }
              >
                <Download size={13} /> SVG
              </button>
            </div>
            <div className={`brand-symbol-stage ${showGrid ? "has-grid" : ""}`}>
              <EcoWardLogo size={96} variant="standalone" />
            </div>
            <div className="brand-scale-strip" aria-label="Optical scale sizes">
              <div>
                <EcoWardLogo size={40} variant="app-icon" />
                <span className="mono-num small">40px App</span>
              </div>
              <div>
                <EcoWardLogo size={28} variant="standalone" />
                <span className="mono-num small">28px UI</span>
              </div>
              <div>
                <EcoWardLogo size={16} variant="app-icon" />
                <span className="mono-num small">16px Fav</span>
              </div>
            </div>
          </InteractiveTiltCard>

          {/* Compact Navbar Lockup + Dark/Light Icon */}
          <InteractiveTiltCard className="card card-interactive">
            <div className="brand-plate-head" style={{ marginBottom: 16 }}>
              <b>Compact Navbar Lockup</b>
              <button
                type="button"
                className="preset-btn"
                onClick={() =>
                  downloadSvg("ewaste-finder-navbar.svg", {
                    includeWordmark: true,
                    contained: true,
                    tone: "brand",
                  })
                }
              >
                <Download size={13} /> SVG
              </button>
            </div>
            <div
              style={{
                padding: "14px 16px",
                borderRadius: 12,
                background: "#070908",
                border: "1px solid rgba(226, 232, 240, 0.16)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 14,
              }}
            >
              <BrandWordmark size="sm" tone="brand" variant="app-icon" />
              <span className="mono-num small" style={{ color: "#a3e635" }}>
                32px
              </span>
            </div>
            <div className="brand-appicon-row">
              <div className="brand-appicon-cell">
                <EcoWardLogo size={72} variant="app-icon" tone="brand" />
                <span className="small">Obsidian Icon</span>
              </div>
              <div className="brand-appicon-cell" style={{ background: "#f8fafc", color: "#070908" }}>
                <EcoWardLogo size={72} variant="app-icon" tone="light-surface" />
                <span className="small" style={{ color: "#070908", fontWeight: 700 }}>
                  Light Icon
                </span>
              </div>
            </div>
          </InteractiveTiltCard>

          {/* Monochrome Pure Black & Pure White for Academic Papers & Print */}
          <InteractiveTiltCard className="card card-interactive">
            <div className="brand-plate-head" style={{ marginBottom: 16 }}>
              <b>Monochrome (Papers / Print)</b>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  className="preset-btn"
                  onClick={() =>
                    downloadSvg("ewaste-finder-mono-black.svg", {
                      includeWordmark: true,
                      contained: false,
                      tone: "mono-dark",
                      includeTagline: true,
                    })
                  }
                >
                  <Download size={12} /> Black
                </button>
                <button
                  type="button"
                  className="preset-btn"
                  onClick={() =>
                    downloadSvg("ewaste-finder-mono-white.svg", {
                      includeWordmark: true,
                      contained: false,
                      tone: "mono-light",
                      includeTagline: true,
                    })
                  }
                >
                  <Download size={12} /> White
                </button>
              </div>
            </div>
            <div style={{ display: "grid", gap: 12 }}>
              <div className="brand-mono-tile brand-mono-tile--white" style={{ padding: "18px 16px" }}>
                <BrandWordmark size="sm" variant="standalone" tone="mono-dark" />
                <span className="small" style={{ color: "#070908", fontWeight: 700 }}>
                  Pure Black · Academic &amp; Light Documents
                </span>
              </div>
              <div className="brand-mono-tile brand-mono-tile--black" style={{ padding: "18px 16px" }}>
                <BrandWordmark size="sm" variant="standalone" tone="mono-light" />
                <span className="small" style={{ color: "#FFFFFF", fontWeight: 700 }}>
                  Pure White · Dark Media &amp; Hardware Etch
                </span>
              </div>
            </div>
          </InteractiveTiltCard>
        </div>
      </section>

      {/* 3. Color Palette & Typography Pairing */}
      <section className="section" style={{ paddingTop: 22 }}>
        <div className="section-head">
          <div>
            <span className="eyebrow amber">03. Color &amp; Type</span>
            <h2>Palette tokens &amp; typographic hierarchy</h2>
          </div>
        </div>

        <div className="brand-palette-grid">
          {BRAND_COLORS.map((c) => {
            const isCopied = copiedHex === c.hex;
            return (
              <button
                key={c.hex}
                type="button"
                className="brand-swatch-card"
                onClick={() => copyColor(c.hex, c.name)}
              >
                <div
                  className="brand-swatch-fill"
                  style={{ backgroundColor: c.hex, color: c.textColor }}
                >
                  <span className="mono-num">{c.hex}</span>
                  {isCopied ? <Check size={14} /> : <Copy size={14} />}
                </div>
                <div className="brand-swatch-meta">
                  <b>{c.name}</b>
                  <span className="small muted">{c.role}</span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="brand-type-grid">
          <div className="card">
            <span className="small" style={{ color: "#a3e635", fontWeight: 700 }}>
              Wordmark &amp; Display Face
            </span>
            <h3 style={{ fontSize: 28, letterSpacing: "0.08em", margin: "10px 0 6px" }}>
              PLUS JAKARTA SANS
            </h3>
            <p className="muted" style={{ margin: 0 }}>
              Geometric uppercase wordmark set at <span className="mono-num">800/700</span> weight
              with rounded electric-lime capsule divider and <span className="mono-num">+0.14em</span>{" "}
              tracking for refined hardware-software authority.
            </p>
          </div>
          <div className="card">
            <span className="small" style={{ color: "#e2e8f0", fontWeight: 700 }}>
              Tagline &amp; Telemetry Face
            </span>
            <h3 style={{ fontSize: 28, letterSpacing: "-0.02em", margin: "10px 0 6px" }}>
              Manrope · JetBrains Mono
            </h3>
            <p className="muted" style={{ margin: 0 }}>
              Clean neo-grotesque body copy paired with uppercase{" "}
              <span className="mono-num">FIND. RECYCLE. MAKE A DIFFERENCE.</span> monospace
              telemetry styling.
            </p>
          </div>
        </div>

        <div style={{ marginTop: 28, display: "flex", gap: 12, flexWrap: "wrap" }}>
          <MagneticLink className="btn light" to="/">
            <ArrowLeft size={16} />
            <span>Back to platform</span>
          </MagneticLink>
          <Link className="btn outline" to="/explore">
            Open live city map
          </Link>
        </div>
      </section>
    </div>
  );
}
