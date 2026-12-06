import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import EcoWardLogo from "@/components/EcoWardLogo";
import {
  buildEwasteModel,
  createSharedEwasteMaterials,
  type EwasteItemKind,
  type EwasteModelSpec,
} from "@/lib/ewasteModels";

const _targetPointer = new THREE.Vector2(0, 0);
const _raycaster = new THREE.Raycaster();
_raycaster.layers.set(1);
const _ndc = new THREE.Vector2();
const _dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const _planeHit = new THREE.Vector3();
const _dragOffset = new THREE.Vector3();
const _prevDragPos = new THREE.Vector3();
const _dragVel = new THREE.Vector3();
const _delta = new THREE.Vector3();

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

type SatelliteSeed = {
  id: string;
  kind: EwasteItemKind;
  home: [number, number, number];
  scale: number;
  speed: number;
};

const HERO_SATELLITES: SatelliteSeed[] = [
  { id: "hero-phone", kind: "smartphone", home: [-1.58, 0.85, 0.55], scale: 0.72, speed: 0.82 },
  { id: "hero-cpu", kind: "processor", home: [1.55, 0.78, 0.4], scale: 0.76, speed: 0.9 },
  { id: "hero-battery", kind: "battery", home: [-1.45, -0.92, 0.45], scale: 0.74, speed: 0.76 },
  { id: "hero-headphones", kind: "headphones", home: [1.46, -0.82, 0.52], scale: 0.72, speed: 0.68 },
  { id: "hero-usb", kind: "usbCable", home: [0.08, 1.38, 0.2], scale: 0.74, speed: 0.7 },
];

type SatelliteBody = {
  id: string;
  seed: SatelliteSeed;
  spec: EwasteModelSpec;
  group: THREE.Group;
  home: THREE.Vector3;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  scale: number;
  spinRemaining: number;
  phase: number;
};

export default function HeroScene3D({ scrollFactor = 0 }: { scrollFactor?: number }) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef(scrollFactor);
  const [webglFailed, setWebglFailed] = useState(false);
  const [activeItem, setActiveItem] = useState<{
    label: string;
    materialNote: string;
  } | null>(null);

  useEffect(() => {
    scrollRef.current = scrollFactor;
  }, [scrollFactor]);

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

      const width = container.clientWidth || 460;
      const height = container.clientHeight || 460;
      renderer.setSize(width, height, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      renderer.domElement.style.display = "block";
      renderer.domElement.style.touchAction = "pan-y";
      container.innerHTML = "";
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
      camera.position.set(0, 0.18, 7.6);

      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      pmremGenerator.dispose();

      // Warm/cool 3-point lighting rig
      const hemiLight = new THREE.HemisphereLight(0xa7f3d0, 0x05110b, 0.9);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfffbeb, 2.2);
      keyLight.position.set(4.5, 6, 5.5);
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x34d399, 1.9);
      rimLight.position.set(-5, -2.5, -4);
      scene.add(rimLight);

      const pointCore = new THREE.PointLight(0x22d3ee, 2.0, 9, 2);
      pointCore.position.set(0, 0.3, 2.2);
      scene.add(pointCore);

      const sharedMats = createSharedEwasteMaterials(
        Math.min(4, renderer.capabilities.getMaxAnisotropy())
      );

      const disposables: Array<{ dispose: () => void }> = [envRT, sharedMats];

      // Centerpiece interactive Circuit Board + Orbital Recovery Rings
      const coreGroup = new THREE.Group();
      const coreBoard = buildEwasteModel("circuitBoard", sharedMats);
      coreBoard.scale.setScalar(1.38);
      coreBoard.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.userData.heroBodyId = "hero-core";
        }
      });
      coreGroup.add(coreBoard);

      const outerOrbitGeo = new THREE.TorusGeometry(1.75, 0.02, 12, 76);
      const innerOrbitGeo = new THREE.TorusGeometry(1.38, 0.016, 12, 64);
      const nodeGeo = new THREE.OctahedronGeometry(0.09, 0);
      disposables.push(outerOrbitGeo, innerOrbitGeo, nodeGeo);

      const outerOrbit = new THREE.Mesh(outerOrbitGeo, sharedMats.emeraldAccent);
      outerOrbit.rotation.set(Math.PI / 3.2, 0.25, 0);
      coreGroup.add(outerOrbit);

      const innerOrbit = new THREE.Mesh(innerOrbitGeo, sharedMats.copperGold);
      innerOrbit.rotation.set(-Math.PI / 3.8, -0.45, 0.2);
      coreGroup.add(innerOrbit);

      const orbitalNodes: THREE.Mesh[] = [];
      for (let i = 0; i < 4; i += 1) {
        const node = new THREE.Mesh(
          nodeGeo,
          i % 2 === 0 ? sharedMats.cyanAccent : sharedMats.emeraldAccent
        );
        coreGroup.add(node);
        orbitalNodes.push(node);
      }

      scene.add(coreGroup);

      // Orbiting draggable hero e-waste pieces
      const satellites: SatelliteBody[] = HERO_SATELLITES.map((seed, idx) => {
        const group = buildEwasteModel(seed.kind, sharedMats);
        const spec = group.userData.ewasteSpec as EwasteModelSpec;
        group.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.userData.heroBodyId = seed.id;
          }
        });
        const home = new THREE.Vector3(seed.home[0], seed.home[1], seed.home[2]);
        group.position.copy(home);
        group.scale.setScalar(seed.scale);
        scene.add(group);
        return {
          id: seed.id,
          seed,
          spec,
          group,
          home,
          pos: home.clone(),
          vel: new THREE.Vector3(),
          scale: seed.scale,
          spinRemaining: 0,
          phase: idx * 1.4,
        };
      });

      const coreSpec: EwasteModelSpec = {
        kind: "circuitBoard",
        label: "Core System Motherboard",
        materialNote: "Gold edge bus · Emerald FR-4 · Silicon processor",
        radius: 1.2,
      };
      const corePos = new THREE.Vector3(0, 0, 0);
      const coreVel = new THREE.Vector3();
      let coreScale = 1;
      let coreSpinRemaining = 0;

      // Subtle rising recovery particles
      const particleTotal = isSoftwareGl ? 28 : 48;
      const positions = new Float32Array(particleTotal * 3);
      for (let i = 0; i < particleTotal; i += 1) {
        const angle = (i / particleTotal) * Math.PI * 2;
        const radius = 1.65 + (i % 5) * 0.34;
        positions[i * 3] = Math.cos(angle) * radius;
        positions[i * 3 + 1] = ((i % 9) - 4) * 0.38;
        positions[i * 3 + 2] = Math.sin(angle) * radius * 0.55;
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const pMat = new THREE.PointsMaterial({
        color: 0x6ee7b7,
        size: 0.048,
        transparent: true,
        opacity: 0.72,
      });
      disposables.push(pGeo, pMat);
      const particleCloud = new THREE.Points(pGeo, pMat);
      scene.add(particleCloud);

      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let visibleInViewport = true;
      let running = !document.hidden;
      let frameId = 0;
      const clock = new THREE.Clock();

      let hoveredId: string | null = null;
      let draggingId: string | null = null;
      let pointerDownX = 0;
      let pointerDownY = 0;
      let pointerMoved = false;

      const updateNdc = (clientX: number, clientY: number) => {
        const rect = container.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        _targetPointer.set(
          THREE.MathUtils.clamp(_ndc.x, -1, 1),
          THREE.MathUtils.clamp(-_ndc.y, -1, 1)
        );
      };

      const pickHeroBody = (): string | null => {
        _raycaster.setFromCamera(_ndc, camera);
        const targets: THREE.Object3D[] = [
          coreBoard,
          ...satellites.map((s) => s.group),
        ];
        const hits = _raycaster.intersectObjects(targets, true);
        if (hits.length === 0) return null;
        return (hits[0].object.userData.heroBodyId as string | undefined) ?? null;
      };

      const getBodyPosition = (id: string): THREE.Vector3 => {
        if (id === "hero-core") return corePos;
        return satellites.find((s) => s.id === id)?.pos ?? corePos;
      };

      const getBodySpec = (id: string): EwasteModelSpec => {
        if (id === "hero-core") return coreSpec;
        return satellites.find((s) => s.id === id)?.spec ?? coreSpec;
      };

      const canvasEl = renderer.domElement;

      const onPointerMove = (e: PointerEvent) => {
        updateNdc(e.clientX, e.clientY);

        if (draggingId) {
          if (Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY) > 5) {
            pointerMoved = true;
          }
          _raycaster.setFromCamera(_ndc, camera);
          if (_raycaster.ray.intersectPlane(_dragPlane, _planeHit)) {
            const targetPos = getBodyPosition(draggingId);
            _prevDragPos.copy(targetPos);
            targetPos.copy(_planeHit).add(_dragOffset);
            targetPos.x = THREE.MathUtils.clamp(targetPos.x, -2.5, 2.5);
            targetPos.y = THREE.MathUtils.clamp(targetPos.y, -1.75, 1.75);
            _dragVel.subVectors(targetPos, _prevDragPos).multiplyScalar(32);
          }
          return;
        }

        const hitId = pickHeroBody();
        if (hitId !== hoveredId) {
          hoveredId = hitId;
          canvasEl.style.cursor = hoveredId ? "grab" : "";
        }
      };

      const onPointerDown = (e: PointerEvent) => {
        updateNdc(e.clientX, e.clientY);
        const hitId = pickHeroBody();
        if (!hitId) {
          setActiveItem(null);
          return;
        }

        pointerDownX = e.clientX;
        pointerDownY = e.clientY;
        pointerMoved = false;
        draggingId = hitId;
        hoveredId = hitId;

        const targetPos = getBodyPosition(hitId);
        _dragPlane.setFromNormalAndCoplanarPoint(
          camera.getWorldDirection(_delta).negate(),
          targetPos
        );
        _raycaster.setFromCamera(_ndc, camera);
        if (_raycaster.ray.intersectPlane(_dragPlane, _planeHit)) {
          _dragOffset.subVectors(targetPos, _planeHit);
        } else {
          _dragOffset.set(0, 0, 0);
        }
        _dragVel.set(0, 0, 0);
        canvasEl.style.cursor = "grabbing";
        try {
          canvasEl.setPointerCapture(e.pointerId);
        } catch {
          // Ignore pointer capture errors on synthetic events
        }
      };

      const onPointerUp = (e: PointerEvent) => {
        if (!draggingId) return;
        const releasedId = draggingId;
        if (releasedId === "hero-core") {
          coreVel.copy(_dragVel).clampLength(0, 12);
        } else {
          const sat = satellites.find((s) => s.id === releasedId);
          if (sat) sat.vel.copy(_dragVel).clampLength(0, 14);
        }

        if (!pointerMoved) {
          const spec = getBodySpec(releasedId);
          setActiveItem({ label: spec.label, materialNote: spec.materialNote });
        }

        draggingId = null;
        canvasEl.style.cursor = hoveredId ? "grab" : "";
        try {
          if (canvasEl.hasPointerCapture(e.pointerId)) {
            canvasEl.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore
        }
      };

      const onDoubleClick = (e: MouseEvent) => {
        updateNdc(e.clientX, e.clientY);
        const hitId = pickHeroBody();
        if (!hitId) return;
        if (hitId === "hero-core") {
          coreSpinRemaining += Math.PI * 2;
        } else {
          const sat = satellites.find((s) => s.id === hitId);
          if (sat) sat.spinRemaining += Math.PI * 2;
        }
        const spec = getBodySpec(hitId);
        setActiveItem({ label: spec.label, materialNote: spec.materialNote });
      };

      const onPointerLeave = () => {
        _targetPointer.set(0, 0);
        if (!draggingId) {
          hoveredId = null;
          canvasEl.style.cursor = "";
        }
      };

      const onResize = () => {
        if (!renderer || !container) return;
        const w = container.clientWidth || 460;
        const h = container.clientHeight || 460;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      };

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
          const speed = reducedMotion ? 0.1 : 1;
          const scrollOffset = scrollRef.current;

          // Centerpiece Core PCB physics & rotation
          if (draggingId !== "hero-core") {
            const ty = Math.sin(elapsed * 0.9 * speed) * 0.08;
            coreVel.x += (0 - corePos.x) * 3.2 * delta;
            coreVel.y += (ty - corePos.y) * 3.2 * delta;
            coreVel.z += (0 - corePos.z) * 3.2 * delta;
            coreVel.multiplyScalar(Math.exp(-4.2 * delta));
            corePos.addScaledVector(coreVel, delta);
          }
          coreGroup.position.copy(corePos);

          const isCoreDragged = draggingId === "hero-core";
          const isCoreHovered = hoveredId === "hero-core";
          coreScale = THREE.MathUtils.damp(
            coreScale,
            isCoreDragged ? 1.12 : isCoreHovered ? 1.07 : 1,
            8,
            delta
          );
          coreGroup.scale.setScalar(coreScale);

          coreGroup.rotation.y = THREE.MathUtils.damp(
            coreGroup.rotation.y,
            _targetPointer.x * 0.25 +
              Math.sin(elapsed * 0.35 * speed) * 0.22 +
              scrollOffset * 0.85,
            4.5,
            delta
          );
          coreGroup.rotation.x = THREE.MathUtils.damp(
            coreGroup.rotation.x,
            -_targetPointer.y * 0.18 + 0.14 - scrollOffset * 0.22,
            4.5,
            delta
          );

          if (coreSpinRemaining > 0.01) {
            const step = Math.min(coreSpinRemaining, coreSpinRemaining * 7 * delta + 0.05);
            coreBoard.rotation.y += step;
            coreSpinRemaining -= step;
          } else {
            coreSpinRemaining = 0;
          }

          outerOrbit.rotation.z = elapsed * 0.28 * speed;
          innerOrbit.rotation.z = -elapsed * 0.36 * speed;
          particleCloud.rotation.y = elapsed * 0.14 * speed;

          for (let i = 0; i < orbitalNodes.length; i += 1) {
            const a = elapsed * (0.65 * speed) + (i * Math.PI) / 2;
            orbitalNodes[i].position.set(
              Math.cos(a) * 1.75,
              Math.sin(a) * 0.72,
              Math.sin(a) * 1.1
            );
            orbitalNodes[i].rotation.y = a * 2;
          }

          // Orbiting e-waste hardware physics & smooth spring return
          for (let i = 0; i < satellites.length; i += 1) {
            const sat = satellites[i];
            const isDragged = draggingId === sat.id;
            const isHovered = hoveredId === sat.id;

            if (!isDragged) {
              const floatX = reducedMotion
                ? 0
                : Math.sin(elapsed * sat.seed.speed + sat.phase) * 0.14;
              const floatY = reducedMotion
                ? 0
                : Math.cos(elapsed * sat.seed.speed * 1.1 + sat.phase) * 0.16 -
                  scrollOffset * (0.3 + i * 0.08);
              const floatZ = reducedMotion
                ? 0
                : Math.sin(elapsed * 0.5 + sat.phase) * 0.12;

              sat.vel.x += (sat.home.x + floatX - sat.pos.x) * 2.8 * delta;
              sat.vel.y += (sat.home.y + floatY - sat.pos.y) * 2.8 * delta;
              sat.vel.z += (sat.home.z + floatZ - sat.pos.z) * 2.8 * delta;

              // Repulsion against core and sibling items
              _delta.subVectors(sat.pos, corePos);
              const dCore = _delta.length();
              if (dCore > 0.001 && dCore < 1.25) {
                sat.vel.add(_delta.normalize().multiplyScalar((1.25 - dCore) * 5 * delta));
              }

              for (let j = i + 1; j < satellites.length; j += 1) {
                const other = satellites[j];
                _delta.subVectors(sat.pos, other.pos);
                const dist = _delta.length();
                if (dist > 0.001 && dist < 0.95) {
                  const push = (0.95 - dist) * 4 * delta;
                  _delta.normalize().multiplyScalar(push);
                  sat.vel.add(_delta);
                  other.vel.sub(_delta);
                }
              }

              sat.vel.multiplyScalar(Math.exp(-3.8 * delta));
              sat.pos.addScaledVector(sat.vel, delta);
            }

            sat.group.position.copy(sat.pos);
            if (!reducedMotion) {
              sat.group.rotation.y += (0.34 + i * 0.06) * delta * speed;
              sat.group.rotation.x = Math.sin(elapsed * 0.6 + sat.phase) * 0.24;
            }
            if (sat.spinRemaining > 0.01) {
              const step = Math.min(sat.spinRemaining, sat.spinRemaining * 7.5 * delta + 0.05);
              sat.group.rotation.y += step;
              sat.spinRemaining -= step;
            } else {
              sat.spinRemaining = 0;
            }

            const targetScale =
              sat.seed.scale * (isDragged ? 1.24 : isHovered ? 1.16 : 1);
            sat.scale = THREE.MathUtils.damp(sat.scale, targetScale, 8, delta);
            sat.group.scale.setScalar(sat.scale);
          }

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

      canvasEl.addEventListener("pointermove", onPointerMove, { passive: true });
      canvasEl.addEventListener("pointerdown", onPointerDown);
      canvasEl.addEventListener("pointerup", onPointerUp);
      canvasEl.addEventListener("pointercancel", onPointerUp);
      canvasEl.addEventListener("dblclick", onDoubleClick);
      canvasEl.addEventListener("pointerleave", onPointerLeave);
      window.addEventListener("resize", onResize, { passive: true });
      document.addEventListener("visibilitychange", onVisibility);

      tick();

      return () => {
        running = false;
        window.cancelAnimationFrame(frameId);
        window.clearTimeout(frameId);
        observer.disconnect();
        canvasEl.removeEventListener("pointermove", onPointerMove);
        canvasEl.removeEventListener("pointerdown", onPointerDown);
        canvasEl.removeEventListener("pointerup", onPointerUp);
        canvasEl.removeEventListener("pointercancel", onPointerUp);
        canvasEl.removeEventListener("dblclick", onDoubleClick);
        canvasEl.removeEventListener("pointerleave", onPointerLeave);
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
      <div className="hero-3d-fallback" aria-hidden="true">
        <EcoWardLogo size={136} variant="hero" />
      </div>
    );
  }

  return (
    <>
      <div ref={mountRef} className="hero-3d-canvas" />
      {activeItem && (
        <div className="hero-3d-inspector" role="status">
          <b>{activeItem.label}</b>
          <span>{activeItem.materialNote}</span>
        </div>
      )}
    </>
  );
}
