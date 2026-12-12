import { useId } from "react";

export type EcoWardLogoVariant = "standalone" | "badge" | "hero" | "light" | "app-icon";
export type BrandTone = "brand" | "light-surface" | "mono-dark" | "mono-light";

type EcoWardLogoProps = {
  size?: number;
  variant?: EcoWardLogoVariant;
  tone?: BrandTone;
  className?: string;
};

/**
 * Precision Geometric Aperture & Microchip Core Emblem for E-Waste Optimizer.
 * Built on a mathematically balanced 64x64 grid with uniform 5.3px channels
 * and C1-continuous circular arc geometry:
 * 1. Discovery — symmetrical pair of optical viewfinder brackets
 * 2. Electronics — smooth rounded microchip E-trace + corner via nodes
 * 3. Rebirth — luminous electric-lime energized core bar
 */
export default function EcoWardLogo({
  size = 38,
  variant = "badge",
  tone = "brand",
  className = "",
}: EcoWardLogoProps) {
  const rawId = useId().replace(/:/g, "");
  const bgId = `ewf-bg-${rawId}`;
  const rimId = `ewf-rim-${rawId}`;
  const silverId = `ewf-silver-${rawId}`;
  const limeId = `ewf-lime-${rawId}`;
  const coreGlowId = `ewf-glow-${rawId}`;

  const isStandalone = variant === "standalone";
  const isHero = variant === "hero";
  const isLightVariant = variant === "light" || tone === "light-surface";
  const isMonoDark = tone === "mono-dark";
  const isMonoLight = tone === "mono-light";
  const isMono = isMonoDark || isMonoLight;

  const monoInk = isMonoDark ? "#070908" : "#FFFFFF";
  const silverStroke = isMono
    ? monoInk
    : isLightVariant
      ? "#0F172A"
      : `url(#${silverId})`;
  const limeFill = isMono
    ? monoInk
    : isLightVariant
      ? "#4D7C0F"
      : `url(#${limeId})`;
  const limeNodeInk = isMono
    ? monoInk
    : isLightVariant
      ? "#65A30D"
      : "#A3E635";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`ecoward-emblem ${className}`.trim()}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={bgId} cx="30%" cy="22%" r="82%">
          <stop offset="0%" stopColor="#141916" />
          <stop offset="52%" stopColor="#070908" />
          <stop offset="100%" stopColor="#030404" />
        </radialGradient>
        <linearGradient id={rimId} x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E2E8F0" stopOpacity="0.32" />
          <stop offset="50%" stopColor="#A3E635" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#94A3B8" stopOpacity="0.14" />
        </linearGradient>
        <linearGradient id={silverId} x1="12" y1="12" x2="50" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#E2E8F0" />
          <stop offset="100%" stopColor="#CBD5E1" />
        </linearGradient>
        <linearGradient id={limeId} x1="29" y1="32" x2="42" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#84CC16" />
          <stop offset="55%" stopColor="#A3E635" />
          <stop offset="100%" stopColor="#D9F99D" />
        </linearGradient>
        <radialGradient id={coreGlowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#A3E635" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#A3E635" stopOpacity="0" />
        </radialGradient>
      </defs>

      {!isStandalone && (
        <rect
          x="2"
          y="2"
          width="60"
          height="60"
          rx={isHero ? 16 : 15}
          fill={
            isMono
              ? isMonoDark
                ? "none"
                : "#070908"
              : isLightVariant
                ? "#F8FAFC"
                : `url(#${bgId})`
          }
          stroke={
            isMono
              ? monoInk
              : isLightVariant
                ? "rgba(15, 23, 42, 0.2)"
                : `url(#${rimId})`
          }
          strokeWidth={isMono ? "2.4" : "1.6"}
        />
      )}

      {/* Subtle ambient core glow on dark brand surface */}
      {!isMono && !isLightVariant && (
        <circle cx="35.5" cy="32" r="14" fill={`url(#${coreGlowId})`} />
      )}

      {/* 1. DISCOVERY: Symmetrical smooth circular-arc optical scanner brackets */}
      <path
        d="M 14 34 V 21 A 7 7 0 0 1 21 14 H 34"
        stroke={silverStroke}
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 50 30 V 43 A 7 7 0 0 1 43 50 H 30"
        stroke={silverStroke}
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* 2. ELECTRONICS: Precision PCB micro-via nodes aligned to grid */}
      <circle cx="43.5" cy="14" r="2.5" fill={limeNodeInk} />
      <circle cx="20.5" cy="50" r="2.5" fill={limeNodeInk} />

      {/* 3. MONOGRAM & REBIRTH: Smooth continuous E-chassis + energized lime core */}
      <path
        d="M 39.5 23.5 H 28 A 4.5 4.5 0 0 0 23.5 28 V 36 A 4.5 4.5 0 0 0 28 40.5 H 39.5"
        stroke={silverStroke}
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="29.5" y="29.8" width="12.1" height="4.4" rx="2.2" fill={limeFill} />
    </svg>
  );
}

type BrandWordmarkProps = {
  size?: "sm" | "md" | "lg";
  tone?: BrandTone;
  variant?: EcoWardLogoVariant;
  subtitle?: string;
};

export function BrandWordmark({
  size = "md",
  tone = "brand",
  variant = "standalone",
  subtitle,
}: BrandWordmarkProps) {
  const iconSize = size === "lg" ? 50 : size === "sm" ? 30 : 38;
  const fontSize = size === "lg" ? 22 : size === "sm" ? 15 : 18;
  const tracking = size === "lg" ? "0.14em" : "0.11em";

  const textColor =
    tone === "light-surface" || tone === "mono-dark" ? "#070908" : "#F8FAFC";
  const accentColor =
    tone === "mono-dark"
      ? "#070908"
      : tone === "mono-light"
        ? "#FFFFFF"
        : tone === "light-surface"
          ? "#4D7C0F"
          : "#A3E635";
  const subColor =
    tone === "light-surface" || tone === "mono-dark" ? "#475569" : "#94A3B8";

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: size === "lg" ? 14 : 11,
        whiteSpace: "nowrap",
      }}
    >
      <EcoWardLogo size={iconSize} variant={variant} tone={tone} />
      <span style={{ display: "inline-flex", flexDirection: "column", gap: 3 }}>
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: size === "lg" ? 8 : 6,
            fontFamily: '"Plus Jakarta Sans", sans-serif',
            fontWeight: 800,
            fontSize,
            letterSpacing: tracking,
            lineHeight: 1.04,
            color: textColor,
            textTransform: "uppercase",
          }}
        >
          <span>E</span>
          <span
            aria-hidden="true"
            style={{
              display: "inline-block",
              width: size === "sm" ? 5 : 7,
              height: 2.5,
              borderRadius: 2,
              backgroundColor: accentColor,
            }}
          />
          <span>WASTE</span>
          <span style={{ fontWeight: 700, color: accentColor }}>FINDER</span>
        </span>
        {subtitle && (
          <span
            style={{
              fontFamily: '"JetBrains Mono", monospace',
              fontSize: size === "lg" ? 11 : 9.5,
              fontWeight: 600,
              letterSpacing: "0.12em",
              color: subColor,
              textTransform: "uppercase",
            }}
          >
            {subtitle}
          </span>
        )}
      </span>
    </span>
  );
}

/**
 * Generates clean standalone vector SVG markup for asset export & inspection.
 */
export function buildBrandSvgMarkup(options: {
  includeWordmark: boolean;
  contained: boolean;
  tone: BrandTone;
  includeTagline?: boolean;
}): string {
  const { includeWordmark, contained, tone, includeTagline = false } = options;
  const isMonoDark = tone === "mono-dark";
  const isMonoLight = tone === "mono-light";
  const isLightSurface = tone === "light-surface";
  const isMono = isMonoDark || isMonoLight;
  const monoInk = isMonoDark ? "#070908" : "#FFFFFF";

  const strokeInk = isMono ? monoInk : isLightSurface ? "#0F172A" : "#E2E8F0";
  const limeInk = isMono ? monoInk : isLightSurface ? "#4D7C0F" : "#A3E635";

  const containerRect = contained
    ? `<rect x="2" y="2" width="60" height="60" rx="15" fill="${
        isMono ? (isMonoDark ? "none" : "#070908") : isLightSurface ? "#F8FAFC" : "#070908"
      }" stroke="${isMono ? monoInk : isLightSurface ? "rgba(15,23,42,0.2)" : "rgba(226,232,240,0.28)"}" stroke-width="1.8" />`
    : "";

  const symbolPaths = `
    ${containerRect}
    <path d="M 14 34 V 21 A 7 7 0 0 1 21 14 H 34" stroke="${strokeInk}" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M 50 30 V 43 A 7 7 0 0 1 43 50 H 30" stroke="${strokeInk}" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <circle cx="43.5" cy="14" r="2.5" fill="${limeInk}"/>
    <circle cx="20.5" cy="50" r="2.5" fill="${limeInk}"/>
    <path d="M 39.5 23.5 H 28 A 4.5 4.5 0 0 0 23.5 28 V 36 A 4.5 4.5 0 0 0 28 40.5 H 39.5" stroke="${strokeInk}" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <rect x="29.5" y="29.8" width="12.1" height="4.4" rx="2.2" fill="${limeInk}"/>
  `;

  if (!includeWordmark) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 64 64" fill="none">${symbolPaths}</svg>`;
  }

  const textMain = isLightSurface || isMonoDark ? "#070908" : "#F8FAFC";
  const textAccent = isMono ? textMain : isLightSurface ? "#4D7C0F" : "#A3E635";
  const subColor = isLightSurface || isMonoDark ? "#475569" : "#94A3B8";
  const svgH = includeTagline ? 94 : 80;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="430" height="${svgH}" viewBox="0 0 430 ${svgH}" fill="none">
    <g transform="translate(8, ${includeTagline ? 14 : 8})">${symbolPaths}</g>
    <text x="88" y="${includeTagline ? 46 : 47}" font-family="'Plus Jakarta Sans', 'Segoe UI', sans-serif" font-size="22" font-weight="800" letter-spacing="2.6" fill="${textMain}">E-WASTE <tspan font-weight="700" fill="${textAccent}">FINDER</tspan></text>
    ${
      includeTagline
        ? `<text x="89" y="67" font-family="'JetBrains Mono', monospace" font-size="10.5" font-weight="600" letter-spacing="1.6" fill="${subColor}">FIND. RECYCLE. MAKE A DIFFERENCE.</text>`
        : ""
    }
  </svg>`;
}
