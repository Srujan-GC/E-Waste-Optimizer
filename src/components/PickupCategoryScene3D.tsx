import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import EcoWardLogo from "@/components/EcoWardLogo";
import {
  buildEwasteModel,
  createSharedEwasteMaterials,
  type EwasteItemKind,
} from "@/lib/ewasteModels";

export type PickupCategoryKey =
  | "Small electronics"
  | "Computer / laptop"
  | "TV / monitor"
  | "Battery / cables"
  | "Mixed household e-waste";

type CategoryVisualConfig = {
  items: Array<{
    kind: EwasteItemKind;
    offset: [number, number, number];
    rotation: [number, number, number];
    scale: number;
  }>;
  accentHex: number;
  ringTilt: number;
};

const CATEGORY_VISUALS: Record<PickupCategoryKey, CategoryVisualConfig> = {
  "Small electronics": {
    items: [
      { kind: "smartphone", offset: [-0.46, 0.06, 0.16], rotation: [0.16, 0.35, -0.14], scale: 1.04 },
      { kind: "headphones", offset: [0.5, 0.04, -0.06], rotation: [0.12, -0.38, 0.12], scale: 0.96 },
      { kind: "gadget", offset: [0.02, -0.44, 0.34], rotation: [-0.24, 0.18, 0.06], scale: 0.72 },
    ],
    accentHex: 0x34d399,
    ringTilt: 0.28,
  },
  "Computer / laptop": {
    items: [
      { kind: "circuitBoard", offset: [-0.14, 0.18, 0.04], rotation: [0.22, -0.22, 0.08], scale: 1.08 },
      { kind: "processor", offset: [0.64, 0.3, 0.34], rotation: [-0.18, -0.42, 0.22], scale: 0.82 },
      { kind: "keyboard", offset: [-0.04, -0.5, 0.28], rotation: [-0.52, 0.12, -0.06], scale: 0.84 },
    ],
    accentHex: 0x22d3ee,
    ringTilt: -0.34,
  },
  "TV / monitor": {
    items: [
      { kind: "monitor", offset: [-0.06, 0.08, 0.02], rotation: [0.08, -0.26, 0.02], scale: 1.16 },
      { kind: "capacitor", offset: [0.74, -0.36, 0.36], rotation: [0.14, -0.45, -0.1], scale: 0.72 },
    ],
    accentHex: 0x38bdf8,
    ringTilt: 0.16,
  },
  "Battery / cables": {
    items: [
      { kind: "battery", offset: [-0.42, 0.08, 0.12], rotation: [0.14, 0.38, -0.18], scale: 1.14 },
      { kind: "usbCable", offset: [0.46, -0.04, 0.14], rotation: [0.22, -0.3, 0.14], scale: 1.08 },
    ],
    accentHex: 0xf59e0b,
    ringTilt: -0.22,
  },
  "Mixed household e-waste": {
    items: [
      { kind: "smartphone", offset: [-0.58, 0.24, 0.14], rotation: [0.18, 0.42, -0.16], scale: 0.86 },
      { kind: "circuitBoard", offset: [0.22, 0.2, -0.08], rotation: [0.22, -0.28, 0.1], scale: 0.88 },
      { kind: "battery", offset: [-0.36, -0.42, 0.32], rotation: [0.12, 0.24, 0.28], scale: 0.82 },
      { kind: "mouse", offset: [0.56, -0.36, 0.3], rotation: [-0.24, -0.36, -0.12], scale: 0.92 },
    ],
    accentHex: 0xa3e635,
    ringTilt: 0.42,
  },
};

const _targetColor = new THREE.Color();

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

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    grad.addColorStop(0, "rgba(0, 0, 0, 0.52)");
    grad.addColorStop(0.55, "rgba(0, 0, 0, 0.18)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

type AssemblyEntry = {
  category: PickupCategoryKey;
  root: THREE.Group;
  children: THREE.Group[];
  scale: number;
  targetScale: number;
  spinOffset: number;
};

export default function PickupCategoryScene3D({
  category,
}: {
  category: PickupCategoryKey;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const categoryRef = useRef<PickupCategoryKey>(category);
  const switchAssemblyRef = useRef<((next: PickupCategoryKey) => void) | null>(null);
  const triggerSpinRef = useRef<(() => void) | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    categoryRef.current = category;
    switchAssemblyRef.current?.(category);
  }, [category]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      const isSoftwareGl = detectSoftwareGl();
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: "high-performance",
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setClearColor(0x000000, 0);

      const width = container.clientWidth || 420;
      const height = container.clientHeight || 320;
      renderer.setSize(width, height, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      renderer.domElement.style.display = "block";
      renderer.domElement.style.touchAction = "pan-y";
      container.innerHTML = "";
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 60);
      camera.position.set(0, 0.24, 5.2);

      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      pmremGenerator.dispose();

      // Warm/cool 3-point studio rig
      const hemiLight = new THREE.HemisphereLight(0xbbf7d0, 0x05110b, 0.92);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfffbeb, 2.25);
      keyLight.position.set(3.8, 5.2, 4.6);
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(
        CATEGORY_VISUALS[categoryRef.current].accentHex,
        2.0
      );
      rimLight.position.set(-4.4, -1.8, -3.5);
      scene.add(rimLight);

      const fillPoint = new THREE.PointLight(
        CATEGORY_VISUALS[categoryRef.current].accentHex,
        1.8,
        8,
        2
      );
      fillPoint.position.set(0.4, 0.4, 2.2);
      scene.add(fillPoint);

      const sharedMats = createSharedEwasteMaterials(
        Math.min(4, renderer.capabilities.getMaxAnisotropy())
      );

      // Grounding pedestal ring + soft radial contact shadow
      const shadowTex = createContactShadowTexture();
      const shadowGeo = new THREE.PlaneGeometry(3.2, 3.2);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.y = -1.16;
      scene.add(shadowPlane);

      const ringOuterGeo = new THREE.TorusGeometry(1.38, 0.014, 12, 84);
      const ringOuterMat = new THREE.MeshStandardMaterial({
        color: CATEGORY_VISUALS[categoryRef.current].accentHex,
        emissive: CATEGORY_VISUALS[categoryRef.current].accentHex,
        emissiveIntensity: 0.55,
        roughness: 0.25,
        metalness: 0.65,
      });
      const ringOuter = new THREE.Mesh(ringOuterGeo, ringOuterMat);
      ringOuter.rotation.set(Math.PI / 2.25, 0.2, 0);
      ringOuter.position.y = -0.14;
      scene.add(ringOuter);

      const ringInnerGeo = new THREE.TorusGeometry(1.04, 0.01, 10, 64);
      const ringInnerMat = new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        roughness: 0.22,
        metalness: 0.9,
      });
      const ringInner = new THREE.Mesh(ringInnerGeo, ringInnerMat);
      ringInner.rotation.set(-Math.PI / 2.4, -0.25, 0);
      ringInner.position.y = -0.14;
      scene.add(ringInner);

      // Subtle ambient recovery dust
      const pCount = isSoftwareGl ? 20 : 34;
      const pPos = new Float32Array(pCount * 3);
      for (let i = 0; i < pCount; i += 1) {
        const angle = (i / pCount) * Math.PI * 2;
        const r = 1.15 + (i % 4) * 0.26;
        pPos[i * 3] = Math.cos(angle) * r;
        pPos[i * 3 + 1] = ((i % 7) - 3) * 0.28;
        pPos[i * 3 + 2] = Math.sin(angle) * r * 0.65;
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
      const pMat = new THREE.PointsMaterial({
        color: 0xa7f3d0,
        size: 0.038,
        transparent: true,
        opacity: 0.68,
      });
      const particles = new THREE.Points(pGeo, pMat);
      scene.add(particles);

      const disposables: Array<{ dispose: () => void }> = [
        envRT,
        sharedMats,
        shadowTex,
        shadowGeo,
        shadowMat,
        ringOuterGeo,
        ringOuterMat,
        ringInnerGeo,
        ringInnerMat,
        pGeo,
        pMat,
      ];

      // Build one assembly per category upfront so switching is instant & leak-free
      const assemblies = new Map<PickupCategoryKey, AssemblyEntry>();
      (Object.keys(CATEGORY_VISUALS) as PickupCategoryKey[]).forEach((cat) => {
        const cfg = CATEGORY_VISUALS[cat];
        const root = new THREE.Group();
        const children: THREE.Group[] = [];
        cfg.items.forEach((item) => {
          const meshGroup = buildEwasteModel(item.kind, sharedMats);
          meshGroup.position.set(item.offset[0], item.offset[1], item.offset[2]);
          meshGroup.rotation.set(item.rotation[0], item.rotation[1], item.rotation[2]);
          meshGroup.scale.setScalar(item.scale);
          meshGroup.userData.baseY = item.offset[1];
          meshGroup.userData.baseRotY = item.rotation[1];
          root.add(meshGroup);
          children.push(meshGroup);
        });
        const isInitial = cat === categoryRef.current;
        root.visible = isInitial;
        root.scale.setScalar(isInitial ? 1 : 0.02);
        scene.add(root);
        assemblies.set(cat, {
          category: cat,
          root,
          children,
          scale: isInitial ? 1 : 0.02,
          targetScale: isInitial ? 1 : 0.02,
          spinOffset: 0,
        });
      });

      let dragRotX = 0;
      let dragRotY = 0;
      let velRotX = 0;
      let velRotY = 0;
      let isDragging = false;
      let lastPointerX = 0;
      let lastPointerY = 0;
      let spinImpulse = 0;

      switchAssemblyRef.current = (nextCat: PickupCategoryKey) => {
        assemblies.forEach((entry, key) => {
          if (key === nextCat) {
            entry.root.visible = true;
            entry.targetScale = 1;
            entry.spinOffset = -Math.PI * 0.75;
          } else {
            entry.targetScale = 0.02;
          }
        });
      };

      triggerSpinRef.current = () => {
        spinImpulse += Math.PI * 2;
      };

      const canvasEl = renderer.domElement;

      const onPointerDown = (e: PointerEvent) => {
        isDragging = true;
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;
        velRotX = 0;
        velRotY = 0;
        canvasEl.style.cursor = "grabbing";
        try {
          canvasEl.setPointerCapture(e.pointerId);
        } catch {
          // Ignore synthetic pointer errors
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        if (!isDragging) return;
        const dx = e.clientX - lastPointerX;
        const dy = e.clientY - lastPointerY;
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;
        velRotY = dx * 0.011;
        velRotX = dy * 0.008;
        dragRotY += velRotY;
        dragRotX = THREE.MathUtils.clamp(dragRotX + velRotX, -0.55, 0.55);
      };

      const onPointerUp = (e: PointerEvent) => {
        if (!isDragging) return;
        isDragging = false;
        canvasEl.style.cursor = "grab";
        try {
          if (canvasEl.hasPointerCapture(e.pointerId)) {
            canvasEl.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore
        }
      };

      const onDoubleClick = () => {
        spinImpulse += Math.PI * 2;
      };

      const onContextLost = (e: Event) => {
        e.preventDefault();
        running = false;
      };

      const onContextRestored = () => {
        running = !document.hidden;
        if (running && frameId === 0) {
          clock.getDelta();
          tick();
        }
      };

      const onResize = () => {
        if (!renderer || !container) return;
        const w = container.clientWidth || 420;
        const h = container.clientHeight || 320;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      };

      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let visibleInViewport = true;
      let running = !document.hidden;
      let frameId = 0;
      const clock = new THREE.Clock();

      const observer = new IntersectionObserver(
        (entries) => {
          visibleInViewport = entries[0]?.isIntersecting ?? true;
        },
        { threshold: 0.05 }
      );
      observer.observe(container);

      const onVisibility = () => {
        running = !document.hidden;
        if (running && frameId === 0) {
          clock.getDelta();
          tick();
        }
      };

      function afterDraw(cb: () => void) {
        if (!renderer) return;
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync === "function") {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (state === gl.UNSIGNALED) {
              frameId = window.setTimeout(poll, 6);
            } else {
              if (sync) gl.deleteSync(sync);
              frameId = window.setTimeout(cb, 80);
            }
          };
          frameId = window.setTimeout(poll, 6);
        } else {
          frameId = window.setTimeout(cb, 80);
        }
      }

      const tick = () => {
        if (!renderer || !running) {
          frameId = 0;
          return;
        }
        const delta = Math.min(0.05, clock.getDelta());
        const elapsed = clock.getElapsedTime();

        if (visibleInViewport) {
          const speed = reducedMotion ? 0.12 : 1;
          const activeCfg = CATEGORY_VISUALS[categoryRef.current];

          // Smooth accent color & ring tilt transition on category change
          _targetColor.setHex(activeCfg.accentHex);
          rimLight.color.lerp(_targetColor, 1 - Math.exp(-6 * delta));
          fillPoint.color.lerp(_targetColor, 1 - Math.exp(-6 * delta));
          ringOuterMat.color.lerp(_targetColor, 1 - Math.exp(-6 * delta));
          ringOuterMat.emissive.lerp(_targetColor, 1 - Math.exp(-6 * delta));
          pMat.color.lerp(_targetColor, 1 - Math.exp(-5 * delta));

          ringOuter.rotation.y = THREE.MathUtils.damp(
            ringOuter.rotation.y,
            activeCfg.ringTilt,
            5,
            delta
          );
          ringOuter.rotation.z = elapsed * 0.25 * speed;
          ringInner.rotation.z = -elapsed * 0.34 * speed;
          particles.rotation.y = elapsed * 0.16 * speed;

          if (!isDragging) {
            dragRotY += velRotY;
            dragRotX = THREE.MathUtils.clamp(dragRotX + velRotX, -0.55, 0.55);
            velRotY *= Math.exp(-5 * delta);
            velRotX *= Math.exp(-5 * delta);
            dragRotX = THREE.MathUtils.damp(dragRotX, 0, 2.2, delta);
          }

          if (spinImpulse > 0.01) {
            const step = Math.min(spinImpulse, spinImpulse * 7 * delta + 0.04);
            dragRotY += step;
            spinImpulse -= step;
          } else {
            spinImpulse = 0;
          }

          assemblies.forEach((entry) => {
            entry.scale = THREE.MathUtils.damp(entry.scale, entry.targetScale, 9, delta);
            entry.spinOffset = THREE.MathUtils.damp(entry.spinOffset, 0, 7, delta);

            if (entry.targetScale < 0.1 && entry.scale < 0.04) {
              entry.root.visible = false;
              return;
            }

            entry.root.scale.setScalar(entry.scale);
            entry.root.rotation.y =
              (reducedMotion ? 0 : elapsed * 0.34) + dragRotY + entry.spinOffset;
            entry.root.rotation.x = dragRotX;

            entry.children.forEach((child, idx) => {
              const baseY = (child.userData.baseY as number) || 0;
              const baseRotY = (child.userData.baseRotY as number) || 0;
              if (!reducedMotion) {
                child.position.y = baseY + Math.sin(elapsed * 1.45 + idx * 1.6) * 0.055;
                child.rotation.y = baseRotY + Math.sin(elapsed * 0.7 + idx) * 0.14;
              }
            });
          });

          renderer.render(scene, camera);
        }

        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = window.requestAnimationFrame(tick);
        }
      };

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      canvasEl.style.cursor = "grab";
      canvasEl.addEventListener("pointerdown", onPointerDown);
      canvasEl.addEventListener("pointermove", onPointerMove);
      canvasEl.addEventListener("pointerup", onPointerUp);
      canvasEl.addEventListener("pointercancel", onPointerUp);
      canvasEl.addEventListener("dblclick", onDoubleClick);
      canvasEl.addEventListener("webglcontextlost", onContextLost);
      canvasEl.addEventListener("webglcontextrestored", onContextRestored);
      window.addEventListener("resize", onResize, { passive: true });
      document.addEventListener("visibilitychange", onVisibility);

      tick();

      return () => {
        running = false;
        window.cancelAnimationFrame(frameId);
        window.clearTimeout(frameId);
        observer.disconnect();
        canvasEl.removeEventListener("pointerdown", onPointerDown);
        canvasEl.removeEventListener("pointermove", onPointerMove);
        canvasEl.removeEventListener("pointerup", onPointerUp);
        canvasEl.removeEventListener("pointercancel", onPointerUp);
        canvasEl.removeEventListener("dblclick", onDoubleClick);
        canvasEl.removeEventListener("webglcontextlost", onContextLost);
        canvasEl.removeEventListener("webglcontextrestored", onContextRestored);
        window.removeEventListener("resize", onResize);
        document.removeEventListener("visibilitychange", onVisibility);
        disposables.forEach((d) => d.dispose());
        renderer?.dispose();
      };
    } catch {
      window.requestAnimationFrame(() => setWebglFailed(true));
      renderer?.dispose();
    }
  }, []);

  if (webglFailed) {
    return (
      <div className="pickup-3d-fallback" aria-hidden="true">
        <EcoWardLogo size={104} variant="hero" />
      </div>
    );
  }

  return (
    <div className="pickup-3d-stage">
      <div ref={mountRef} className="pickup-3d-canvas" aria-label={`3D model preview for ${category}`} />
      <div className="pickup-3d-toolbar">
        <span className="small">Drag to inspect · Double-click to spin</span>
        <button
          type="button"
          className="preset-btn"
          onClick={() => triggerSpinRef.current?.()}
        >
          Rotate 360°
        </button>
      </div>
    </div>
  );
}
