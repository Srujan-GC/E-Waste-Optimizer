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
 * Precision geometric brand symbol for E-Waste Optimizer.
 * Combines rotational circular flow, orthogonal PCB trace terminals,
 * and a centered chamfered silicon optimization nexus.
 */
export default function EcoWardLogo({
  size = 38,
  variant = "badge",
  tone = "brand",
  className = "",
}: EcoWardLogoProps) {
  const rawId = useId().replace(/:/g, "");
  const bgId = `ewo-bg-${rawId}`;
  const rimId = `ewo-rim-${rawId}`;
  const arcTopId = `ewo-top-${rawId}`;
  const arcBotId = `ewo-bot-${rawId}`;
  const coreId = `ewo-core-${rawId}`;

  const isStandalone = variant === "standalone";
  const isHero = variant === "hero";
  const isLightVariant = variant === "light" || tone === "light-surface";
  const isMonoDark = tone === "mono-dark";
  const isMonoLight = tone === "mono-light";
  const isMono = isMonoDark || isMonoLight;

  const monoInk = isMonoDark ? "#090D0B" : "#FFFFFF";
  const arcTopStroke = isMono
    ? monoInk
    : isLightVariant
      ? "#059669"
      : `url(#${arcTopId})`;
  const arcBotStroke = isMono
    ? monoInk
    : isLightVariant
      ? "#0891B2"
      : `url(#${arcBotId})`;
  const coreFill = isMono
    ? monoInk
    : isLightVariant
      ? "#064E3B"
      : `url(#${coreId})`;
  const coreApertureFill = isMonoDark
    ? "#FFFFFF"
    : isMonoLight
      ? "#090D0B"
      : isLightVariant
        ? "#ECFDF5"
        : "#061A12";
  const nodeColor = isMono ? monoInk : isLightVariant ? "#059669" : "#22D3EE";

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
        <linearGradient id={bgId} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#071C14" />
          <stop offset="55%" stopColor="#05130D" />
          <stop offset="100%" stopColor="#0B291D" />
        </linearGradient>
        <linearGradient id={rimId} x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" stopOpacity="0.52" />
          <stop offset="52%" stopColor="#22D3EE" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#10B981" stopOpacity="0.18" />
        </linearGradient>
        <linearGradient id={arcTopId} x1="12" y1="12" x2="50" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6EE7B7" />
          <stop offset="55%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
        <linearGradient id={arcBotId} x1="14" y1="28" x2="52" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="55%" stopColor="#06B6D4" />
          <stop offset="100%" stopColor="#22D3EE" />
        </linearGradient>
        <linearGradient id={coreId} x1="23" y1="23" x2="41" y2="41" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A7F3D0" />
          <stop offset="50%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#22D3EE" />
        </linearGradient>
      </defs>

      {!isStandalone && (
        <rect
          x="2"
          y="2"
          width="60"
          height="60"
          rx={isHero ? 18 : 16}
          fill={isMono ? (isMonoDark ? "none" : "#090D0B") : isLightVariant ? "#F0FDF4" : `url(#${bgId})`}
          stroke={
            isMono
              ? monoInk
              : isLightVariant
                ? "rgba(5, 150, 105, 0.28)"
                : `url(#${rimId})`
          }
          strokeWidth={isMono ? "2.4" : "1.8"}
        />
      )}

      {/* Subtle technical datum ring inside container */}
      {!isStandalone && !isMono && (
        <circle
          cx="32"
          cy="32"
          r="23.5"
          stroke={isLightVariant ? "#059669" : "#6EE7B7"}
          strokeOpacity={isLightVariant ? "0.14" : "0.12"}
          strokeWidth="1"
          strokeDasharray="3 5"
        />
      )}

      {/* Upper-left orbital arc stepping cleanly into an orthogonal bus trace */}
      <path
        d="M49.2 21.8C45.6 15.8 39.2 12 31.8 12C20.9 12 12 20.9 12 31.8C12 33.4 12.2 34.8 12.5 35.8H22.2"
        stroke={arcTopStroke}
        strokeWidth="4.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Lower-right rotational counterpart closing the circular loop & trace bus */}
      <path
        d="M14.8 42.2C18.4 48.2 24.8 52 32.2 52C43.1 52 52 43.1 52 32.2C52 30.6 51.8 29.2 51.5 28.2H41.8"
        stroke={arcBotStroke}
        strokeWidth="4.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Precision terminal pads at circuit open-ends */}
      <circle cx="49.2" cy="21.8" r="2.1" fill={nodeColor} />
      <circle cx="14.8" cy="42.2" r="2.1" fill={isMono ? monoInk : isLightVariant ? "#059669" : "#34D399"} />

      {/* Central silicon optimization nexus */}
      <path
        d="M32 23.2L40.8 32L32 40.8L23.2 32Z"
        fill={coreFill}
      />
      <circle cx="32" cy="32" r="2.5" fill={coreApertureFill} />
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
  const iconSize = size === "lg" ? 48 : size === "sm" ? 30 : 38;
  const fontSize = size === "lg" ? 22 : size === "sm" ? 15 : 18;
  const tracking = size === "lg" ? "0.14em" : "0.11em";

  const textColor =
    tone === "light-surface" || tone === "mono-dark" ? "#090D0B" : "#F4F7F5";
  const subColor =
    tone === "light-surface" || tone === "mono-dark" ? "#475569" : "#98AEA2";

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
      <span style={{ display: "inline-flex", flexDirection: "column", gap: 2 }}>
        <span
          style={{
            fontFamily: '"Plus Jakarta Sans", sans-serif',
            fontWeight: 800,
            fontSize,
            letterSpacing: tracking,
            lineHeight: 1.05,
            color: textColor,
            textTransform: "uppercase",
          }}
        >
          E-WASTE{" "}
          <span
            style={{
              fontWeight: 600,
              color:
                tone === "mono-dark"
                  ? "#090D0B"
                  : tone === "mono-light"
                    ? "#FFFFFF"
                    : tone === "light-surface"
                      ? "#059669"
                      : "#34D399",
            }}
          >
            OPTIMIZER
          </span>
        </span>
        {subtitle && (
          <span
            style={{
              fontSize: 11,
              fontWeight: 600,
              letterSpacing: "0.06em",
              color: subColor,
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
}): string {
  const { includeWordmark, contained, tone } = options;
  const isMonoDark = tone === "mono-dark";
  const isMonoLight = tone === "mono-light";
  const isLightSurface = tone === "light-surface";
  const isMono = isMonoDark || isMonoLight;
  const monoInk = isMonoDark ? "#090D0B" : "#FFFFFF";

  const topStroke = isMono ? monoInk : isLightSurface ? "#059669" : "#10B981";
  const botStroke = isMono ? monoInk : isLightSurface ? "#0891B2" : "#22D3EE";
  const coreFill = isMono ? monoInk : isLightSurface ? "#064E3B" : "#34D399";
  const aperture = isMonoDark ? "#FFFFFF" : isMonoLight ? "#090D0B" : isLightSurface ? "#ECFDF5" : "#061A12";

  const containerRect = contained
    ? `<rect x="2" y="2" width="60" height="60" rx="16" fill="${
        isMono ? (isMonoDark ? "none" : "#090D0B") : isLightSurface ? "#ECFDF5" : "#071C14"
      }" stroke="${isMono ? monoInk : isLightSurface ? "#059669" : "#34D399"}" stroke-opacity="${
        isMono ? "1" : "0.45"
      }" stroke-width="2" />`
    : "";

  const symbolPaths = `
    ${containerRect}
    <path d="M49.2 21.8C45.6 15.8 39.2 12 31.8 12C20.9 12 12 20.9 12 31.8C12 33.4 12.2 34.8 12.5 35.8H22.2" stroke="${topStroke}" stroke-width="4.8" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M14.8 42.2C18.4 48.2 24.8 52 32.2 52C43.1 52 52 43.1 52 32.2C52 30.6 51.8 29.2 51.5 28.2H41.8" stroke="${botStroke}" stroke-width="4.8" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="49.2" cy="21.8" r="2.1" fill="${botStroke}"/>
    <circle cx="14.8" cy="42.2" r="2.1" fill="${topStroke}"/>
    <path d="M32 23.2L40.8 32L32 40.8L23.2 32Z" fill="${coreFill}"/>
    <circle cx="32" cy="32" r="2.5" fill="${aperture}"/>
  `;

  if (!includeWordmark) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 64 64" fill="none">${symbolPaths}</svg>`;
  }

  const textMain = isLightSurface || isMonoDark ? "#090D0B" : "#F4F7F5";
  const textAccent = isMono ? textMain : isLightSurface ? "#059669" : "#34D399";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="80" viewBox="0 0 420 80" fill="none">
    <g transform="translate(8, 8)">${symbolPaths}</g>
    <text x="88" y="47" font-family="'Plus Jakarta Sans', 'Segoe UI', sans-serif" font-size="22" font-weight="800" letter-spacing="2.4" fill="${textMain}">E-WASTE <tspan font-weight="600" fill="${textAccent}">OPTIMIZER</tspan></text>
  </svg>`;
}
