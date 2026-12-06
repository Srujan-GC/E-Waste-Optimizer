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
    name: "Deep Midnight Green",
    role: "Primary canvas & app icon base",
    hex: "#061A12",
    textColor: "#ECFDF5",
  },
  {
    name: "Electric Emerald",
    role: "Primary action & orbital energy",
    hex: "#10B981",
    textColor: "#04120B",
  },
  {
    name: "Subtle Cyan",
    role: "Intelligence nexus & data accent",
    hex: "#22D3EE",
    textColor: "#04120B",
  },
  {
    name: "Obsidian Graphite",
    role: "Structural surfaces & dark elevation",
    hex: "#111915",
    textColor: "#F4F7F5",
  },
  {
    name: "Metallic Silver",
    role: "Neutral light surfaces & precision type",
    hex: "#E2E8F0",
    textColor: "#090D0B",
  },
] as const;

export default function BrandPage() {
  const [showGrid, setShowGrid] = useState(false);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  const downloadSvg = (
    filename: string,
    options: { includeWordmark: boolean; contained: boolean; tone: BrandTone }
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
              { text: "E-WASTE OPTIMIZER" },
              { text: "Visual Identity & Mark", highlight: true },
            ]}
          />
          <p className="muted">
            Precision geometric symbolism uniting continuous circular recovery, orthogonal PCB
            circuit routing, and a central silicon optimization nexus.
          </p>
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <button
            type="button"
            className={`filter-collapse-trigger ${showGrid ? "active" : ""}`}
            onClick={() => setShowGrid((prev) => !prev)}
            aria-pressed={showGrid}
          >
            <Grid3X3 size={15} color="#34d399" />
            <span>{showGrid ? "Hide geometry grid" : "Show geometry grid"}</span>
          </button>
          <MagneticButton
            type="button"
            className="btn"
            onClick={() =>
              downloadSvg("ewaste-optimizer-primary-dark.svg", {
                includeWordmark: true,
                contained: false,
                tone: "brand",
              })
            }
          >
            <Download size={15} />
            <span>Export primary SVG</span>
          </MagneticButton>
        </div>
      </div>

      {/* 1. Primary Logo: Light Surface vs Dark Surface */}
      <section className="section" style={{ paddingTop: 36, paddingBottom: 24 }}>
        <div className="section-head">
          <div>
            <span className="eyebrow">01. Primary Lockups</span>
            <h2>Dark &amp; light surface polarity</h2>
          </div>
          <span className="small muted">Icon + E-WASTE OPTIMIZER custom wordmark</span>
        </div>

        <div className="brand-showcase-split">
          {/* Dark Background Primary */}
          <InteractiveTiltCard className="brand-plate brand-plate--dark">
            <div className="brand-plate-head">
              <span className="small">Dark Background · Midnight Obsidian</span>
              <button
                type="button"
                className="preset-btn"
                onClick={() =>
                  downloadSvg("ewaste-optimizer-dark.svg", {
                    includeWordmark: true,
                    contained: false,
                    tone: "brand",
                  })
                }
              >
                <Download size={13} /> SVG
              </button>
            </div>
            <div className={`brand-stage ${showGrid ? "has-grid" : ""}`}>
              <BrandWordmark size="lg" tone="brand" variant="standalone" />
            </div>
          </InteractiveTiltCard>

          {/* Clean Neutral Light Background Primary */}
          <InteractiveTiltCard className="brand-plate brand-plate--light">
            <div className="brand-plate-head">
              <span className="small" style={{ color: "#334155" }}>
                Light Background · Clean Neutral Porcelain
              </span>
              <button
                type="button"
                className="preset-btn brand-btn-light-surface"
                onClick={() =>
                  downloadSvg("ewaste-optimizer-light.svg", {
                    includeWordmark: true,
                    contained: false,
                    tone: "light-surface",
                  })
                }
              >
                <Download size={13} /> SVG
              </button>
            </div>
            <div className={`brand-stage ${showGrid ? "has-grid-light" : ""}`}>
              <BrandWordmark size="lg" tone="light-surface" variant="standalone" />
            </div>
          </InteractiveTiltCard>
        </div>
      </section>

      {/* 2. Standalone Icon, App Icon & Optical Scale */}
      <section className="section" style={{ paddingTop: 22, paddingBottom: 24 }}>
        <div className="section-head">
          <div>
            <span className="eyebrow sky">02. Symbol Architecture</span>
            <h2>Standalone mark, app icon &amp; optical scaling</h2>
          </div>
        </div>

        <div className="grid3">
          {/* Standalone Icon + Multi-size test */}
          <InteractiveTiltCard className="card card-interactive">
            <div className="brand-plate-head" style={{ marginBottom: 16 }}>
              <b>Standalone Symbol</b>
              <button
                type="button"
                className="preset-btn"
                onClick={() =>
                  downloadSvg("ewaste-optimizer-symbol.svg", {
                    includeWordmark: false,
                    contained: false,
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
                <EcoWardLogo size={40} variant="standalone" />
                <span className="mono-num small">40px</span>
              </div>
              <div>
                <EcoWardLogo size={28} variant="standalone" />
                <span className="mono-num small">28px</span>
              </div>
              <div>
                <EcoWardLogo size={16} variant="standalone" />
                <span className="mono-num small">16px</span>
              </div>
            </div>
          </InteractiveTiltCard>

          {/* App Icon Preview (Dark + Light squircle) */}
          <InteractiveTiltCard className="card card-interactive">
            <div className="brand-plate-head" style={{ marginBottom: 16 }}>
              <b>App Icon System</b>
              <button
                type="button"
                className="preset-btn"
                onClick={() =>
                  downloadSvg("ewaste-optimizer-app-icon.svg", {
                    includeWordmark: false,
                    contained: true,
                    tone: "brand",
                  })
                }
              >
                <Download size={13} /> SVG
              </button>
            </div>
            <div className="brand-appicon-row">
              <div className="brand-appicon-cell">
                <EcoWardLogo size={84} variant="app-icon" tone="brand" />
                <span className="small">Midnight Emerald</span>
              </div>
              <div className="brand-appicon-cell">
                <EcoWardLogo size={84} variant="app-icon" tone="light-surface" />
                <span className="small">Porcelain Mint</span>
              </div>
            </div>
            <p className="small muted" style={{ marginTop: 14, marginBottom: 0 }}>
              Calibrated for iOS/Android launchers, desktop PWAs, and 16px browser favicons.
            </p>
          </InteractiveTiltCard>

          {/* Monochrome Pair */}
          <InteractiveTiltCard className="card card-interactive">
            <div className="brand-plate-head" style={{ marginBottom: 16 }}>
              <b>Monochrome System</b>
              <button
                type="button"
                className="preset-btn"
                onClick={() =>
                  downloadSvg("ewaste-optimizer-mono-black.svg", {
                    includeWordmark: false,
                    contained: false,
                    tone: "mono-dark",
                  })
                }
              >
                <Download size={13} /> SVG
              </button>
            </div>
            <div className="brand-mono-split">
              <div className="brand-mono-tile brand-mono-tile--white">
                <EcoWardLogo size={48} variant="standalone" tone="mono-dark" />
                <span className="small" style={{ color: "#090D0B", fontWeight: 700 }}>
                  Pure Black
                </span>
              </div>
              <div className="brand-mono-tile brand-mono-tile--black">
                <EcoWardLogo size={48} variant="standalone" tone="mono-light" />
                <span className="small" style={{ color: "#FFFFFF", fontWeight: 700 }}>
                  Pure White
                </span>
              </div>
            </div>
            <p className="small muted" style={{ marginTop: 14, marginBottom: 0 }}>
              Zero-gradient fallback for hardware embossing, invoices, and single-ink print.
            </p>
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
            <span className="small" style={{ color: "#6ee7b7", fontWeight: 700 }}>
              Wordmark &amp; Display Face
            </span>
            <h3 style={{ fontSize: 28, letterSpacing: "0.08em", margin: "10px 0 6px" }}>
              PLUS JAKARTA SANS
            </h3>
            <p className="muted" style={{ margin: 0 }}>
              Geometric uppercase wordmark set at <span className="mono-num">800/600</span> weight
              split with balanced <span className="mono-num">+0.11em</span> tracking for global
              hardware-software authority.
            </p>
          </div>
          <div className="card">
            <span className="small" style={{ color: "#7dd3fc", fontWeight: 700 }}>
              UI Body &amp; Telemetry Pairing
            </span>
            <h3 style={{ fontSize: 28, letterSpacing: "-0.02em", margin: "10px 0 6px" }}>
              Manrope · JetBrains Mono
            </h3>
            <p className="muted" style={{ margin: 0 }}>
              Clean neo-grotesque body copy paired strictly with tabular monospace telemetry indices{" "}
              <span className="mono-num">0123456789%</span> across maps and live dashboards.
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
