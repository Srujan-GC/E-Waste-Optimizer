import {
  useCallback,
  useRef,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from "react";
import { motion, useReducedMotion, type HTMLMotionProps } from "framer-motion";
import { Link, type LinkProps } from "react-router-dom";
import EcoWardLogo from "@/components/EcoWardLogo";

export const MOTION_EASE = [0.16, 1, 0.3, 1] as const;

export const MOTION_SPRING = {
  type: "spring",
  stiffness: 340,
  damping: 28,
  mass: 0.7,
} as const;

type MotionTextRevealProps = {
  lines: Array<{ text: string; highlight?: boolean }>;
  className?: string;
  as?: "h1" | "h2" | "h3";
};

export function MotionTextReveal({
  lines,
  className = "",
  as = "h1",
}: MotionTextRevealProps) {
  const reduced = useReducedMotion();
  const Tag = motion[as];

  return (
    <Tag className={className}>
      {lines.map((line, i) => (
        <span key={line.text} className="motion-line-mask">
          <motion.span
            className={`motion-line-inner ${line.highlight ? "hero-highlight" : ""}`.trim()}
            initial={
              reduced
                ? { opacity: 1, y: 0 }
                : { opacity: 0, y: "105%", filter: "blur(6px)" }
            }
            animate={{ opacity: 1, y: "0%", filter: "blur(0px)" }}
            transition={{
              duration: 0.72,
              delay: i * 0.1,
              ease: MOTION_EASE,
            }}
          >
            {line.text}
          </motion.span>
        </span>
      ))}
    </Tag>
  );
}

type MagneticLinkProps = LinkProps & {
  children: ReactNode;
  className?: string;
  strength?: number;
};

export function MagneticLink({
  children,
  className = "btn",
  strength = 6,
  style,
  ...rest
}: MagneticLinkProps) {
  const ref = useRef<HTMLAnchorElement | null>(null);
  const reduced = useReducedMotion();

  const handleMove = useCallback(
    (e: MouseEvent<HTMLAnchorElement>) => {
      if (reduced || window.matchMedia("(pointer: coarse)").matches) return;
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const dx = ((e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2)) * strength;
      const dy = ((e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2)) * strength;
      el.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0)`;
    },
    [reduced, strength]
  );

  const handleLeave = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.transform = "";
  }, []);

  return (
    <Link
      ref={ref}
      className={`magnetic-control ${className}`.trim()}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={style}
      {...rest}
    >
      {children}
    </Link>
  );
}

type MagneticButtonProps = HTMLMotionProps<"button"> & {
  children: ReactNode;
  strength?: number;
};

export function MagneticButton({
  children,
  className = "btn",
  strength = 6,
  onMouseMove,
  onMouseLeave,
  ...rest
}: MagneticButtonProps) {
  const ref = useRef<HTMLButtonElement | null>(null);
  const reduced = useReducedMotion();

  const handleMove = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      onMouseMove?.(e);
      if (reduced || rest.disabled || window.matchMedia("(pointer: coarse)").matches) return;
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const dx = ((e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2)) * strength;
      const dy = ((e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2)) * strength;
      el.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0)`;
    },
    [onMouseMove, reduced, rest.disabled, strength]
  );

  const handleLeave = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      onMouseLeave?.(e);
      const el = ref.current;
      if (!el) return;
      el.style.transform = "";
    },
    [onMouseLeave]
  );

  return (
    <motion.button
      ref={ref}
      whileTap={reduced || rest.disabled ? undefined : { scale: 0.975 }}
      className={`magnetic-control ${className}`.trim()}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      {...rest}
    >
      {children}
    </motion.button>
  );
}

type InteractiveTiltCardProps = {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  onClick?: () => void;
  tiltDeg?: number;
};

export function InteractiveTiltCard({
  children,
  className = "card card-interactive",
  style,
  onClick,
  tiltDeg = 2.8,
}: InteractiveTiltCardProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const reduced = useReducedMotion();

  const handleMove = useCallback(
    (e: MouseEvent<HTMLDivElement>) => {
      if (reduced || window.matchMedia("(pointer: coarse)").matches) return;
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      const rx = (0.5 - py) * (tiltDeg * 2);
      const ry = (px - 0.5) * (tiltDeg * 2);
      el.style.setProperty("--mx", `${(e.clientX - rect.left).toFixed(1)}px`);
      el.style.setProperty("--my", `${(e.clientY - rect.top).toFixed(1)}px`);
      el.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translate3d(0, -3px, 0)`;
    },
    [reduced, tiltDeg]
  );

  const handleLeave = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.transform = "";
  }, []);

  return (
    <div
      ref={ref}
      onClick={onClick}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={`tilt-surface ${className}`.trim()}
      style={style}
    >
      {children}
    </div>
  );
}

export function EcosystemLoader({ label = "Loading E-Waste Optimizer…" }: { label?: string }) {
  return (
    <div className="eco-loader" role="status" aria-live="polite">
      <div className="eco-loader-ring" aria-hidden="true">
        <span />
        <EcoWardLogo size={24} variant="standalone" />
      </div>
      <span className="small">{label}</span>
    </div>
  );
}
