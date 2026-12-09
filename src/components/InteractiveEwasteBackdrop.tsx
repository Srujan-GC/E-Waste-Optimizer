import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  buildEwasteModel,
  createSharedEwasteMaterials,
  type EwasteItemKind,
  type EwasteModelSpec,
} from "@/lib/ewasteModels";

export type BackdropMode = "home" | "dashboard" | "map" | "rewards" | "auth" | "action";

function resolveMode(pathname: string): BackdropMode {
  if (pathname === "/") return "home";
  if (
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/analytics") ||
    pathname.startsWith("/admin")
  ) {
    return "dashboard";
  }
  if (pathname.startsWith("/explore") || pathname.startsWith("/wards")) {
    return "map";
  }
  if (pathname.startsWith("/rewards")) {
    return "rewards";
  }
  if (pathname.startsWith("/login") || pathname.startsWith("/register")) {
    return "auth";
  }
  return "action";
}

type PlacementSeed = {
  id: string;
  kind: EwasteItemKind;
  // Normalized viewport offset (-1..1 X, -1..1 Y) and depth Z
  nx: number;
  ny: number;
  z: number;
  baseScale: number;
  speed: number;
  modes: BackdropMode[];
};

const PLACEMENTS: PlacementSeed[] = [
  {
    id: "bg-phone",
    kind: "smartphone",
    nx: -0.84,
    ny: 0.44,
    z: -0.8,
    baseScale: 0.72,
    speed: 0.68,
    modes: ["home", "dashboard", "map", "rewards", "auth", "action"],
  },
  {
    id: "bg-pcb",
    kind: "circuitBoard",
    nx: 0.85,
    ny: 0.48,
    z: -1.3,
    baseScale: 0.74,
    speed: 0.56,
    modes: ["home", "dashboard", "rewards", "auth", "action"],
  },
  {
    id: "bg-cpu",
    kind: "processor",
    nx: -0.88,
    ny: -0.38,
    z: -0.5,
    baseScale: 0.68,
    speed: 0.78,
    modes: ["home", "dashboard", "map", "action"],
  },
  {
    id: "bg-headphones",
    kind: "headphones",
    nx: 0.86,
    ny: -0.44,
    z: -0.9,
    baseScale: 0.74,
    speed: 0.6,
    modes: ["home", "rewards", "auth", "action"],
  },
  {
    id: "bg-battery",
    kind: "battery",
    nx: -0.58,
    ny: 0.74,
    z: -1.8,
    baseScale: 0.66,
    speed: 0.72,
    modes: ["home", "dashboard", "map", "rewards", "action"],
  },
  {
    id: "bg-usb",
    kind: "usbCable",
    nx: 0.62,
    ny: -0.74,
    z: -1.1,
    baseScale: 0.66,
    speed: 0.64,
    modes: ["home", "dashboard", "map", "auth", "action"],
  },
  {
    id: "bg-monitor",
    kind: "monitor",
    nx: 0.84,
    ny: 0.04,
    z: -2.2,
    baseScale: 0.72,
    speed: 0.46,
    modes: ["home", "dashboard"],
  },
  {
    id: "bg-keyboard",
    kind: "keyboard",
    nx: -0.84,
    ny: 0.04,
    z: -2.1,
    baseScale: 0.66,
    speed: 0.48,
    modes: ["home", "auth"],
  },
  {
    id: "bg-mouse",
    kind: "mouse",
    nx: 0.54,
    ny: 0.76,
    z: -1.5,
    baseScale: 0.62,
    speed: 0.74,
    modes: ["home", "map", "rewards"],
  },
  {
    id: "bg-capacitor",
    kind: "capacitor",
    nx: -0.52,
    ny: -0.74,
    z: -1.6,
    baseScale: 0.64,
    speed: 0.62,
    modes: ["home", "rewards", "action"],
  },
  {
    id: "bg-gadget",
    kind: "gadget",
    nx: 0.08,
    ny: -0.82,
    z: -2.0,
    baseScale: 0.62,
    speed: 0.54,
    modes: ["home", "rewards"],
  },
];

// Interactive UI zones that must NEVER be hijacked by background object dragging
const BLOCKED_UI_SELECTOR =
  "a, button, input, select, textarea, label, option, [role='button'], [role='tab'], [role='slider'], [contenteditable='true'], .gm-style, .map-shell, .recharts-wrapper, .nav-wrap, .mobile-drawer, .toast-host, .dash-control-deck, .form-card, .auth-card, .table, .card, .stat, .ward-card, .art-card, .brand-plate, .brand-swatch-card, .scrolly-stage-card, .scrolly-chapter, .bin-inspector, .ward-spotlight-panel, .hero-art-3d";

function isBlockedUiTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest(BLOCKED_UI_SELECTOR));
}

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement("canvas");
    const gl = probeCanvas.getContext("webgl2") || probeCanvas.getContext("webgl");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

type BodyState = {
  id: string;
  seed: PlacementSeed;
  spec: EwasteModelSpec;
  group: THREE.Group;
  homePos: THREE.Vector3;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rotSpeed: THREE.Vector3;
  phase: number;
  scale: number;
  spinRemaining: number;
  dragTiltX: number;
  dragTiltY: number;
  activeInMode: boolean;
};

// Pre-allocated math helpers for zero-GC 60fps ticks
const _raycaster = new THREE.Raycaster();
_raycaster.layers.set(1);
const _ndc = new THREE.Vector2();
const _smoothPointer = new THREE.Vector2();
const _dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const _planeHit = new THREE.Vector3();
const _dragOffset = new THREE.Vector3();
const _prevDragPos = new THREE.Vector3();
const _dragVelocity = new THREE.Vector3();
const _deltaVec = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _cursorWorld = new THREE.Vector3();

export default function InteractiveEwasteBackdrop({ pathname }: { pathname: string }) {
  const mode = useMemo(() => resolveMode(pathname), [pathname]);
  const modeRef = useRef<BackdropMode>(mode);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelRef = useRef<HTMLDivElement | null>(null);
  const [selectedInfo, setSelectedInfo] = useState<{
    id: string;
    label: string;
    materialNote: string;
  } | null>(null);
  const selectedIdRef = useRef<string | null>(null);
  const [webglReady, setWebglReady] = useState(true);

  useEffect(() => {
    modeRef.current = mode;
    selectedIdRef.current = null;
    const raf = window.requestAnimationFrame(() => setSelectedInfo(null));
    return () => window.cancelAnimationFrame(raf);
  }, [mode]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let renderer: THREE.WebGLRenderer | null = null;
    let frameId = 0;
    let disposed = false;

    try {
      const isSoftwareGl = detectSoftwareGl();
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: "high-performance",
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setClearColor(0x000000, 0);

      let width = window.innerWidth;
      let height = window.innerHeight;
      renderer.setSize(width, height, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      renderer.domElement.style.display = "block";
      container.innerHTML = "";
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.fog = new THREE.FogExp2(0x040806, 0.045);

      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 45);
      camera.position.set(0, 0, 9.8);

      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      pmremGenerator.dispose();

      // Studio lighting rig tuned for forest-emerald / silver / glass contrast
      const hemiLight = new THREE.HemisphereLight(0xa7f3d0, 0x030805, 0.9);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.9);
      keyLight.position.set(5, 6, 7);
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x10b981, 1.8);
      rimLight.position.set(-6, -3, -3);
      scene.add(rimLight);

      const accentLight = new THREE.PointLight(0x22d3ee, 1.4, 14, 1.8);
      accentLight.position.set(0, 0, 5.2);
      scene.add(accentLight);

      const mats = createSharedEwasteMaterials(
        Math.min(4, renderer.capabilities.getMaxAnisotropy())
      );

      // Build floating bodies
      const bodies: BodyState[] = PLACEMENTS.map((seed, index) => {
        const group = buildEwasteModel(seed.kind, mats);
        const spec = group.userData.ewasteSpec as EwasteModelSpec;
        group.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.userData.bodyId = seed.id;
          }
        });
        scene.add(group);

        return {
          id: seed.id,
          seed,
          spec,
          group,
          homePos: new THREE.Vector3(),
          pos: new THREE.Vector3(),
          vel: new THREE.Vector3(),
          rotSpeed: new THREE.Vector3(
            0.14 + (index % 3) * 0.05,
            0.2 + (index % 4) * 0.04,
            0.09 + (index % 2) * 0.04
          ),
          phase: index * 1.15,
          scale: seed.baseScale,
          spinRemaining: 0,
          dragTiltX: 0,
          dragTiltY: 0,
          activeInMode: true,
        };
      });

      const computeFrustumBounds = (zDepth: number) => {
        const dist = camera.position.z - zDepth;
        const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * dist;
        const halfW = halfH * camera.aspect;
        return { halfW, halfH };
      };

      const syncHomePositions = (snapImmediately: boolean) => {
        const isMobile = width < 768;
        const currentMode = modeRef.current;
        const maxActive = isMobile
          ? currentMode === "map"
            ? 3
            : 5
          : currentMode === "home"
            ? PLACEMENTS.length
            : currentMode === "map"
              ? 5
              : 7;

        let activeUsed = 0;
        for (const b of bodies) {
          const allowedInMode = b.seed.modes.includes(currentMode);
          const visible = allowedInMode && activeUsed < maxActive;
          b.activeInMode = visible;
          b.group.visible = visible;
          if (!visible) continue;
          activeUsed += 1;

          const { halfW, halfH } = computeFrustumBounds(b.seed.z);
          const edgeBoost = currentMode === "home" ? 0.88 : 0.94;
          const mobileCompress = isMobile ? 0.82 : 1;
          b.homePos.set(
            b.seed.nx * halfW * edgeBoost * mobileCompress,
            b.seed.ny * halfH * 0.82,
            b.seed.z
          );
          if (snapImmediately) {
            b.pos.copy(b.homePos);
            b.group.position.copy(b.pos);
          }
        }
      };

      syncHomePositions(true);

      let hoveredId: string | null = null;
      let draggingId: string | null = null;
      let activePointerId: number | null = null;
      let pointerDownX = 0;
      let pointerDownY = 0;
      let pointerDownBodyId: string | null = null;
      let pointerMoved = false;
      let lastRaycastMs = 0;

      const updateNdc = (clientX: number, clientY: number) => {
        _ndc.x = (clientX / width) * 2 - 1;
        _ndc.y = -(clientY / height) * 2 + 1;
      };

      const pickBodyAtPointer = (): BodyState | null => {
        _raycaster.setFromCamera(_ndc, camera);
        const targets: THREE.Object3D[] = [];
        for (const b of bodies) {
          if (b.activeInMode) targets.push(b.group);
        }
        const hits = _raycaster.intersectObjects(targets, true);
        if (hits.length === 0) return null;
        const hitId = hits[0].object.userData.bodyId as string | undefined;
        if (!hitId) return null;
        return bodies.find((b) => b.id === hitId) ?? null;
      };

      const onPointerMove = (e: PointerEvent) => {
        updateNdc(e.clientX, e.clientY);

        if (draggingId) {
          const body = bodies.find((b) => b.id === draggingId);
          if (!body) return;
          const distTravel = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
          if (distTravel > 6) pointerMoved = true;

          _raycaster.setFromCamera(_ndc, camera);
          if (_raycaster.ray.intersectPlane(_dragPlane, _planeHit)) {
            _prevDragPos.copy(body.pos);
            body.pos.copy(_planeHit).add(_dragOffset);
            // Clamp within comfortable viewport bounds
            const { halfW, halfH } = computeFrustumBounds(body.pos.z);
            body.pos.x = THREE.MathUtils.clamp(body.pos.x, -halfW * 0.96, halfW * 0.96);
            body.pos.y = THREE.MathUtils.clamp(body.pos.y, -halfH * 0.92, halfH * 0.92);
            _dragVelocity.subVectors(body.pos, _prevDragPos).multiplyScalar(32);
            body.dragTiltY = THREE.MathUtils.clamp(_dragVelocity.x * 0.08, -0.55, 0.55);
            body.dragTiltX = THREE.MathUtils.clamp(-_dragVelocity.y * 0.08, -0.55, 0.55);
          }
          return;
        }

        if (isBlockedUiTarget(e.target)) {
          if (hoveredId !== null) {
            hoveredId = null;
            if (document.body.style.cursor === "grab") {
              document.body.style.cursor = "";
            }
          }
          return;
        }

        const now = performance.now();
        if (now - lastRaycastMs < 34) return;
        lastRaycastMs = now;

        const hit = pickBodyAtPointer();
        const nextHover = hit ? hit.id : null;
        if (nextHover !== hoveredId) {
          hoveredId = nextHover;
          document.body.style.cursor = hoveredId ? "grab" : "";
        }
      };

      const onPointerDown = (e: PointerEvent) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        if (isBlockedUiTarget(e.target)) return;

        updateNdc(e.clientX, e.clientY);
        const hit = pickBodyAtPointer();
        if (!hit) {
          if (selectedIdRef.current) {
            selectedIdRef.current = null;
            setSelectedInfo(null);
          }
          return;
        }

        pointerDownX = e.clientX;
        pointerDownY = e.clientY;
        pointerDownBodyId = hit.id;
        pointerMoved = false;
        draggingId = hit.id;
        activePointerId = e.pointerId;
        hoveredId = hit.id;

        _dragPlane.setFromNormalAndCoplanarPoint(
          camera.getWorldDirection(_deltaVec).negate(),
          hit.pos
        );
        _raycaster.setFromCamera(_ndc, camera);
        if (_raycaster.ray.intersectPlane(_dragPlane, _planeHit)) {
          _dragOffset.subVectors(hit.pos, _planeHit);
        } else {
          _dragOffset.set(0, 0, 0);
        }
        _dragVelocity.set(0, 0, 0);

        document.body.style.cursor = "grabbing";
        document.body.classList.add("ewaste-dragging-active");
      };

      const endDrag = (e: PointerEvent) => {
        if (activePointerId !== null && e.pointerId !== activePointerId) return;
        if (draggingId) {
          const body = bodies.find((b) => b.id === draggingId);
          if (body) {
            // Apply smooth release inertia capped to prevent chaotic rebounds
            body.vel.copy(_dragVelocity).clampLength(0, 14);
            if (!pointerMoved && pointerDownBodyId === body.id) {
              if (selectedIdRef.current === body.id) {
                selectedIdRef.current = null;
                setSelectedInfo(null);
              } else {
                selectedIdRef.current = body.id;
                setSelectedInfo({
                  id: body.id,
                  label: body.spec.label,
                  materialNote: body.spec.materialNote,
                });
              }
            }
          }
        }
        draggingId = null;
        activePointerId = null;
        pointerDownBodyId = null;
        document.body.classList.remove("ewaste-dragging-active");
        document.body.style.cursor = hoveredId ? "grab" : "";
      };

      const onDoubleClick = (e: MouseEvent) => {
        if (isBlockedUiTarget(e.target)) return;
        updateNdc(e.clientX, e.clientY);
        const hit = pickBodyAtPointer();
        if (hit) {
          hit.spinRemaining += Math.PI * 2;
          selectedIdRef.current = hit.id;
          setSelectedInfo({
            id: hit.id,
            label: hit.spec.label,
            materialNote: hit.spec.materialNote,
          });
        }
      };

      const onResize = () => {
        if (!renderer) return;
        width = window.innerWidth;
        height = window.innerHeight;
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height, false);
        syncHomePositions(false);
      };

      let running = !document.hidden;
      const onVisibility = () => {
        running = !document.hidden;
        if (running && frameId === 0) {
          lastTickMs = performance.now();
          scheduleNext();
        } else if (!running && frameId !== 0) {
          window.cancelAnimationFrame(frameId);
          window.clearTimeout(frameId);
          frameId = 0;
        }
      };

      const afterDraw = (cb: () => void) => {
        if (!renderer) return;
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || typeof gl.fenceSync !== "function") {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      };

      let lastTickMs = performance.now();
      let elapsed = 0;
      let prevMode: BackdropMode = modeRef.current;

      const tick = () => {
        if (disposed || !renderer || !running) return;
        if (modeRef.current !== prevMode) {
          prevMode = modeRef.current;
          syncHomePositions(false);
        }

        const now = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTickMs) / 1000));
        lastTickMs = now;
        if (!reducedMotion) {
          elapsed += dt;
        }

        // Smooth camera parallax reacting to pointer position & scroll depth
        _smoothPointer.x = THREE.MathUtils.damp(_smoothPointer.x, _ndc.x, 4.5, dt);
        _smoothPointer.y = THREE.MathUtils.damp(_smoothPointer.y, _ndc.y, 4.5, dt);
        camera.position.x = THREE.MathUtils.damp(
          camera.position.x,
          _smoothPointer.x * 0.42,
          3.6,
          dt
        );
        camera.position.y = THREE.MathUtils.damp(
          camera.position.y,
          _smoothPointer.y * 0.24,
          3.6,
          dt
        );
        camera.lookAt(0, 0, 0);

        const scrollShift = Math.min(1.1, window.scrollY * 0.00055);
        const modeScaleFactor =
          modeRef.current === "home" ? 1 : modeRef.current === "map" ? 0.72 : 0.84;

        // World cursor point for subtle magnetic attraction
        _cursorWorld.set(_smoothPointer.x * 6.2, _smoothPointer.y * 3.6, 0);

        // Physics + soft separation + spring return
        for (let i = 0; i < bodies.length; i += 1) {
          const b = bodies[i];
          if (!b.activeInMode) continue;

          const isDragged = draggingId === b.id;
          const isHovered = hoveredId === b.id;
          const isSelected = selectedIdRef.current === b.id;

          if (!isDragged) {
            // Organic multi-axis float target around home position
            const driftX = reducedMotion
              ? 0
              : Math.sin(elapsed * b.seed.speed * 0.75 + b.phase) * 0.24;
            const driftY = reducedMotion
              ? 0
              : Math.cos(elapsed * b.seed.speed * 0.9 + b.phase * 1.3) * 0.26 -
                scrollShift * (0.28 + (i % 3) * 0.12);
            const driftZ = reducedMotion
              ? 0
              : Math.sin(elapsed * b.seed.speed * 0.55 + b.phase) * 0.16;

            // Gentle spring attraction back toward ambient float path
            const targetX = b.homePos.x + driftX;
            const targetY = b.homePos.y + driftY;
            const targetZ = b.homePos.z + driftZ;

            b.vel.x += (targetX - b.pos.x) * 2.1 * dt;
            b.vel.y += (targetY - b.pos.y) * 2.1 * dt;
            b.vel.z += (targetZ - b.pos.z) * 2.1 * dt;

            // Subtle magnetic attraction toward cursor when hovering near
            if (isHovered && !reducedMotion) {
              b.vel.x += (_cursorWorld.x - b.pos.x) * 1.8 * dt;
              b.vel.y += (_cursorWorld.y - b.pos.y) * 1.8 * dt;
            }

            // Soft object-to-object separation so items avoid overlapping excessively
            for (let j = i + 1; j < bodies.length; j += 1) {
              const other = bodies[j];
              if (!other.activeInMode) continue;
              _deltaVec.subVectors(b.pos, other.pos);
              const dist = _deltaVec.length();
              const minSep = (b.spec.radius + other.spec.radius) * 0.85;
              if (dist > 0.001 && dist < minSep) {
                const push = ((minSep - dist) / minSep) * 4.2 * dt;
                _deltaVec.normalize().multiplyScalar(push);
                b.vel.add(_deltaVec);
                other.vel.sub(_deltaVec);
              }
            }

            // Fluid damping for silky inertia glide
            const damp = Math.exp(-3.4 * dt);
            b.vel.multiplyScalar(damp);
            b.pos.addScaledVector(b.vel, dt);

            b.dragTiltX = THREE.MathUtils.damp(b.dragTiltX, 0, 5, dt);
            b.dragTiltY = THREE.MathUtils.damp(b.dragTiltY, 0, 5, dt);
          }

          b.group.position.copy(b.pos);

          // Rotation & double-click 360 spin
          if (!reducedMotion) {
            b.group.rotation.x += b.rotSpeed.x * dt * 0.45;
            b.group.rotation.y += b.rotSpeed.y * dt * 0.55;
            b.group.rotation.z += b.rotSpeed.z * dt * 0.35;
          }

          if (b.spinRemaining > 0.01) {
            const stepSpin = Math.min(b.spinRemaining, b.spinRemaining * 7.5 * dt + 0.05);
            b.group.rotation.y += stepSpin;
            b.spinRemaining -= stepSpin;
          } else {
            b.spinRemaining = 0;
          }

          if (isDragged) {
            b.group.rotation.x += (b.dragTiltX - b.group.rotation.x * 0.08) * 6 * dt;
            b.group.rotation.z += (b.dragTiltY - b.group.rotation.z * 0.08) * 6 * dt;
          }

          // Smooth scale on hover/grab/select
          const targetScale =
            b.seed.baseScale *
            modeScaleFactor *
            (isDragged ? 1.24 : isHovered ? 1.16 : isSelected ? 1.12 : 1);
          b.scale = THREE.MathUtils.damp(b.scale, targetScale, 8, dt);
          b.group.scale.setScalar(b.scale);

          // Update floating inspection HUD label position without React re-renders
          if (isSelected && labelRef.current) {
            _projVec.copy(b.pos).project(camera);
            const sx = ((_projVec.x + 1) * 0.5) * width;
            const sy = ((-_projVec.y + 1) * 0.5) * height - 56;
            const clampedX = THREE.MathUtils.clamp(sx, 120, width - 120);
            const clampedY = THREE.MathUtils.clamp(sy, 84, height - 64);
            labelRef.current.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0) translate(-50%, -100%)`;
          }
        }

        // Accent light tracks hovered or dragged object subtly
        const focusBody =
          (draggingId && bodies.find((b) => b.id === draggingId)) ||
          (hoveredId && bodies.find((b) => b.id === hoveredId));
        if (focusBody) {
          accentLight.position.x = THREE.MathUtils.damp(
            accentLight.position.x,
            focusBody.pos.x,
            6,
            dt
          );
          accentLight.position.y = THREE.MathUtils.damp(
            accentLight.position.y,
            focusBody.pos.y,
            6,
            dt
          );
          accentLight.intensity = THREE.MathUtils.damp(accentLight.intensity, 2.8, 6, dt);
        } else {
          accentLight.intensity = THREE.MathUtils.damp(accentLight.intensity, 1.35, 4, dt);
        }

        renderer.render(scene, camera);

        if (isSoftwareGl) afterDraw(tick);
        else frameId = window.requestAnimationFrame(tick);
      };

      const scheduleNext = () => {
        if (isSoftwareGl) afterDraw(tick);
        else frameId = window.requestAnimationFrame(tick);
      };

      if (running) {
        if (reducedMotion) {
          // Draw once in static mode
          for (const b of bodies) {
            if (b.activeInMode) {
              b.group.scale.setScalar(b.seed.baseScale);
            }
          }
          renderer.render(scene, camera);
        } else {
          scheduleNext();
        }
      }

      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape" && selectedIdRef.current) {
          selectedIdRef.current = null;
          setSelectedInfo(null);
        }
      };

      window.addEventListener("pointermove", onPointerMove, { passive: true });
      window.addEventListener("pointerdown", onPointerDown);
      window.addEventListener("pointerup", endDrag);
      window.addEventListener("pointercancel", endDrag);
      window.addEventListener("dblclick", onDoubleClick);
      window.addEventListener("keydown", onKeyDown);
      window.addEventListener("resize", onResize, { passive: true });
      document.addEventListener("visibilitychange", onVisibility);

      return () => {
        disposed = true;
        if (frameId !== 0) {
          window.cancelAnimationFrame(frameId);
          window.clearTimeout(frameId);
        }
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerdown", onPointerDown);
        window.removeEventListener("pointerup", endDrag);
        window.removeEventListener("pointercancel", endDrag);
        window.removeEventListener("dblclick", onDoubleClick);
        window.removeEventListener("keydown", onKeyDown);
        window.removeEventListener("resize", onResize);
        document.removeEventListener("visibilitychange", onVisibility);
        document.body.classList.remove("ewaste-dragging-active");
        document.body.style.cursor = "";
        envRT.dispose();
        mats.dispose();
        renderer?.dispose();
      };
    } catch {
      window.requestAnimationFrame(() => setWebglReady(false));
      return () => {
        renderer?.dispose();
      };
    }
  }, []);

  return (
    <div className={`ambient-stage ambient-stage--${mode}`} aria-hidden="true">
      <div className="ambient-aurora-field">
        <div className="ambient-orb ambient-orb--one" />
        <div className="ambient-orb ambient-orb--two" />
        <div className="ambient-orb ambient-orb--three" />
      </div>

      <div className="ambient-grid" />

      {webglReady && <div ref={mountRef} className="ewaste-bg-canvas" />}

      {selectedInfo && (
        <div ref={labelRef} className="ewaste-hud-tag" role="status">
          <div className="ewaste-hud-title">{selectedInfo.label}</div>
          <div className="ewaste-hud-sub">{selectedInfo.materialNote}</div>
        </div>
      )}

      <div className="ambient-vignette" />
    </div>
  );
}
