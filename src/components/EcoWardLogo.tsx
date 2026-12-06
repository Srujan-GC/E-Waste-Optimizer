import { useId } from "react";

type EcoWardLogoProps = {
  size?: number;
  variant?: "badge" | "hero" | "light";
  className?: string;
};

export default function EcoWardLogo({
  size = 38,
  variant = "badge",
  className = "",
}: EcoWardLogoProps) {
  const rawId = useId().replace(/:/g, "");
  const bgId = `ew-bg-${rawId}`;
  const rimId = `ew-rim-${rawId}`;
  const leafId = `ew-leaf-${rawId}`;
  const accentId = `ew-accent-${rawId}`;

  const isLight = variant === "light";
  const isHero = variant === "hero";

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
          <stop offset="0%" stopColor={isLight ? "#1b7f48" : "#0c381e"} />
          <stop offset="55%" stopColor={isLight ? "#145d35" : "#14532d"} />
          <stop offset="100%" stopColor={isLight ? "#0f4427" : "#187943"} />
        </linearGradient>
        <linearGradient id={rimId} x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#86efac" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#22c55e" stopOpacity="0.18" />
        </linearGradient>
        <linearGradient id={leafId} x1="20" y1="16" x2="46" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#bbf7d0" />
          <stop offset="52%" stopColor="#4ade80" />
          <stop offset="100%" stopColor="#16a34a" />
        </linearGradient>
        <linearGradient id={accentId} x1="24" y1="22" x2="42" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="100%" stopColor="#f59e0b" />
        </linearGradient>
      </defs>

      {/* Outer squircle badge */}
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx={isHero ? 18 : 16}
        fill={`url(#${bgId})`}
        stroke={`url(#${rimId})`}
        strokeWidth="2"
      />

      {/* Subtle architectural inner ring */}
      <circle
        cx="32"
        cy="32"
        r="21"
        stroke="#86efac"
        strokeOpacity="0.16"
        strokeWidth="1.25"
        strokeDasharray="4 4"
      />

      {/* Circular recycling orbit arcs */}
      <path
        d="M17.5 26.5C19.8 19.6 26.2 15 33.8 15.2C39.6 15.4 44.6 18.4 47.4 22.9"
        stroke="#86efac"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M44.6 24.1L48.3 23.6L48.7 19.8"
        stroke="#86efac"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      <path
        d="M46.5 37.5C44.2 44.4 37.8 49 30.2 48.8C24.4 48.6 19.4 45.6 16.6 41.1"
        stroke="#4ade80"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M19.4 39.9L15.7 40.4L15.3 44.2"
        stroke="#4ade80"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Botanical eco-leaf core */}
      <path
        d="M41.5 21.5C32.2 21.2 24.4 25.7 22.8 33.6C22.2 36.7 23.1 39.7 25.1 41.8C27.4 43.7 30.6 44.4 33.7 43.7C41.3 41.9 44.3 33.5 41.5 21.5Z"
        fill={`url(#${leafId})`}
      />

      {/* E-waste gold circuit trace stem & nodes inside the leaf */}
      <path
        d="M21 44.5L32.8 32.7M29.8 35.7L29.8 30.2M32.8 32.7L37.4 32.7"
        stroke="#0f3d21"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="33.5" cy="32" r="2.3" fill={`url(#${accentId})`} stroke="#0f3d21" strokeWidth="1.2" />
      <circle cx="29.8" cy="29.6" r="1.9" fill={`url(#${accentId})`} stroke="#0f3d21" strokeWidth="1.1" />
      <circle cx="38" cy="32.7" r="1.9" fill={`url(#${accentId})`} stroke="#0f3d21" strokeWidth="1.1" />
    </svg>
  );
}
