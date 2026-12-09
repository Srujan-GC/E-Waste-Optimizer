import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import EcoWardLogo from "@/components/EcoWardLogo";
import { buildEwasteModel, createSharedEwasteMaterials, type EwasteItemKind } from "@/lib/ewasteModels";

export type SmartBinItemInfo = {
  id: string;
  kind: EwasteItemKind;
  name: string;
  category: string;
  material: string;
  ecoMessage: string;
};

export type SmartBinStatus =
  | "READY FOR NEXT ITEM"
  | "ITEM SELECTED"
  | "APPROACHING INTAKE"
  | "OPENING SMART LID"
  | "RECYCLING IN PROGRESS"
  | "CYCLE COMPLETE";

export type SmartBinSceneProps = {
  recycledCount: number;
  resetSignal: number;
  onSelectItem: (item: SmartBinItemInfo | null) => void;
  onStatusChange: (status: SmartBinStatus) => void;
  onRecycleComplete: (item: SmartBinItemInfo) => void;
};

type ItemCatalogSeed = Omit<SmartBinItemInfo, "id"> & {
  home: [number, number, number];
  scale: number;
  floatSpeed: number;
  rotSpeed: number;
};

const ALL_ITEM_SEEDS: ItemCatalogSeed[] = [
  {
    kind: "smartphone",
    name: "SMARTPHONE",
    category: "Electronic Waste",
    material: "Glass, aluminum chassis, lithium battery and gold connectors.",
    ecoMessage:
      "Recycling recovers precious metals and keeps cobalt and lead out of Bengaluru soil.",
    home: [-2.18, 1.05, 0.45],
    scale: 0.72,
    floatSpeed: 0.85,
    rotSpeed: 0.36,
  },
  {
    kind: "circuitBoard",
    name: "CIRCUIT BOARD",
    category: "Electronic Components",
    material: "Copper traces, FR-4 fiberglass substrate and silicon ICs.",
    ecoMessage:
      "Dedicated PCB recovery extracts high-purity copper, tin and palladium without toxic fumes.",
    home: [2.15, 0.96, 0.4],
    scale: 0.7,
    floatSpeed: 0.72,
    rotSpeed: 0.3,
  },
  {
    kind: "battery",
    name: "BATTERY",
    category: "Battery Waste",
    material: "Lithium-ion cells, separator membranes and nickel contacts.",
    ecoMessage:
      "Safe cell isolation prevents thermal fires in collection trucks and recovers reusable lithium.",
    home: [-2.12, -0.82, 0.55],
    scale: 0.76,
    floatSpeed: 0.92,
    rotSpeed: 0.42,
  },
  {
    kind: "headphones",
    name: "HEADPHONES",
    category: "Audio Electronics",
    material: "Spring steel headband, copper voice coils and neodymium magnets.",
    ecoMessage:
      "Rare-earth speaker magnets and braided copper wiring can be refined for new clean-tech hardware.",
    home: [2.12, -0.78, 0.52],
    scale: 0.72,
    floatSpeed: 0.76,
    rotSpeed: 0.33,
  },
  {
    kind: "processor",
    name: "PROCESSOR",
    category: "Electronic Components",
    material: "Nickel heatspreader, silicon die and gold-plated contact array.",
    ecoMessage:
      "Modern CPUs concentrate dense micro-alloys that drastically cut virgin mining demand when recycled.",
    home: [-1.42, 1.72, 0.25],
    scale: 0.7,
    floatSpeed: 0.82,
    rotSpeed: 0.4,
  },
  {
    kind: "usbCable",
    name: "USB CABLE",
    category: "Cables & Connectors",
    material: "Braided copper conductors, shielded sleeves and alloy plugs.",
    ecoMessage:
      "Stripping and granulating discarded cables returns pure copper directly into electrical grids.",
    home: [1.46, 1.68, 0.28],
    scale: 0.72,
    floatSpeed: 0.78,
    rotSpeed: 0.34,
  },
  {
    kind: "mouse",
    name: "COMPUTER MOUSE",
    category: "Computer Peripherals",
    material: "Recyclable ABS shell, optical sensor diode and micro-switches.",
    ecoMessage:
      "Sorted peripheral polymers and optical boards keep non-biodegradable plastics out of landfills.",
    home: [-1.52, -1.55, 0.42],
    scale: 0.78,
    floatSpeed: 0.88,
    rotSpeed: 0.38,
  },
  {
    kind: "gadget",
    name: "BROKEN DEVICE",
    category: "Consumer Electronics",
    material: "Compact LCD screen, alloy controls and embedded logic board.",
    ecoMessage:
      "Even damaged handhelds hold recoverable indium glass and circuit metals inside intact frames.",
    home: [1.56, -1.52, 0.38],
    scale: 0.7,
    floatSpeed: 0.7,
    rotSpeed: 0.32,
  },
];

type FloatingItemBody = {
  id: string;
  seedIndex: number;
  info: SmartBinItemInfo;
  group: THREE.Group;
  halo: THREE.Mesh;
  home: THREE.Vector3;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  baseScale: number;
  currentScale: number;
  phase: number;
  floatSpeed: number;
  rotSpeed: number;
  state: "floating" | "absorbing" | "respawning";
  absorbProgress: number;
  absorbStart: THREE.Vector3;
  respawnTimer: number;
};

type BurstParticle = {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
};

const _ndc = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();
_raycaster.layers.set(1);
const _dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const _planeHit = new THREE.Vector3();
const _dragOffset = new THREE.Vector3();
const _prevDragPos = new THREE.Vector3();
const _dragVel = new THREE.Vector3();
const _delta = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _cursorWorld = new THREE.Vector3();
const _intakeWorld = new THREE.Vector3(0, 0.74, 0.14);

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

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const cr = Math.min(r, hw * 0.45, hh * 0.45);
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  s.lineTo(hw, hh - cr);
  s.quadraticCurveTo(hw, hh, hw - cr, hh);
  s.lineTo(-hw + cr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  s.lineTo(-hw, -hh + cr);
  s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return s;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 14, 128, 128, 122);
    grad.addColorStop(0, "rgba(0, 0, 0, 0.68)");
    grad.addColorStop(0.5, "rgba(0, 0, 0, 0.28)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRecyclingEmblemTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    const scale = 4; // maps 64x64 viewBox cleanly to 256x256
    ctx.save();
    ctx.scale(scale, scale);

    // Soft ambient core glow
    const glowGrad = ctx.createRadialGradient(35.5, 32, 1, 35.5, 32, 14);
    glowGrad.addColorStop(0, "rgba(163, 230, 53, 0.28)");
    glowGrad.addColorStop(1, "rgba(163, 230, 53, 0)");
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(35.5, 32, 14, 0, Math.PI * 2);
    ctx.fill();

    // Symmetrical optical scanner brackets
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 4.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.beginPath();
    ctx.moveTo(14, 34);
    ctx.lineTo(14, 21);
    ctx.arcTo(14, 14, 21, 14, 7);
    ctx.lineTo(34, 14);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(50, 30);
    ctx.lineTo(50, 43);
    ctx.arcTo(50, 50, 43, 50, 7);
    ctx.lineTo(30, 50);
    ctx.stroke();

    // Corner micro-via nodes
    ctx.fillStyle = "#a3e635";
    ctx.beginPath();
    ctx.arc(43.5, 14, 2.5, 0, Math.PI * 2);
    ctx.arc(20.5, 50, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Smooth continuous inner E-chassis
    ctx.beginPath();
    ctx.moveTo(39.5, 23.5);
    ctx.lineTo(28, 23.5);
    ctx.arcTo(23.5, 23.5, 23.5, 28, 4.5);
    ctx.lineTo(23.5, 36);
    ctx.arcTo(23.5, 40.5, 28, 40.5, 4.5);
    ctx.lineTo(39.5, 40.5);
    ctx.stroke();

    // Energized electric-lime core pill
    const limeGrad = ctx.createLinearGradient(29, 32, 42, 32);
    limeGrad.addColorStop(0, "#84cc16");
    limeGrad.addColorStop(0.55, "#a3e635");
    limeGrad.addColorStop(1, "#d9f99d");
    ctx.fillStyle = limeGrad;
    ctx.beginPath();
    ctx.roundRect(29.5, 29.8, 12.1, 4.4, 2.2);
    ctx.fill();

    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function drawSmartScreen(
  ctx: CanvasRenderingContext2D,
  count: number,
  status: SmartBinStatus
) {
  const w = 512;
  const h = 512;
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#05140e");
  bg.addColorStop(1, "#020806");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle circuit grid background
  ctx.strokeStyle = "rgba(52, 211, 153, 0.08)";
  ctx.lineWidth = 2;
  for (let x = 32; x < w; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 32; y < h; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Border frame
  ctx.strokeStyle = "rgba(52, 211, 153, 0.36)";
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, w - 36, h - 36);

  // Header
  ctx.fillStyle = "#6ee7b7";
  ctx.font = "700 22px Plus Jakarta Sans, sans-serif";
  ctx.fillText("SMART RECYCLING SYSTEM", 44, 68);

  ctx.fillStyle = "#a3e635";
  ctx.font = "700 20px JetBrains Mono, monospace";
  ctx.fillText("SMART BIN ACTIVE", 44, 106);

  // Divider
  ctx.fillStyle = "rgba(110, 231, 183, 0.2)";
  ctx.fillRect(44, 128, w - 88, 2);

  // Counter block
  ctx.fillStyle = "#9abaa8";
  ctx.font = "600 20px Plus Jakarta Sans, sans-serif";
  ctx.fillText("RECYCLED ITEMS:", 44, 182);

  ctx.fillStyle = "#f8faf9";
  ctx.font = "800 104px JetBrains Mono, monospace";
  ctx.fillText(String(Math.round(count)).padStart(2, "0"), 44, 294);

  // Next milestone progress
  const nextGoal = count < 1 ? 1 : count < 5 ? 5 : 10;
  const pct = Math.min(1, count / nextGoal);

  ctx.fillStyle = "#9abaa8";
  ctx.font = "600 18px Plus Jakarta Sans, sans-serif";
  ctx.fillText(
    count >= 10 ? "GREEN CHAMPION UNLOCKED" : `MILESTONE PROGRESS (${Math.round(count)}/${nextGoal})`,
    44,
    346
  );

  ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
  ctx.fillRect(44, 366, w - 88, 16);
  const barGrad = ctx.createLinearGradient(44, 0, w - 44, 0);
  barGrad.addColorStop(0, "#10b981");
  barGrad.addColorStop(1, "#a3e635");
  ctx.fillStyle = barGrad;
  ctx.fillRect(44, 366, Math.max(12, (w - 88) * pct), 16);

  // Status block
  ctx.fillStyle = "rgba(16, 185, 129, 0.14)";
  ctx.fillRect(44, 412, w - 88, 58);
  ctx.strokeStyle = "rgba(52, 211, 153, 0.35)";
  ctx.lineWidth = 2;
  ctx.strokeRect(44, 412, w - 88, 58);

  ctx.fillStyle = "#ecfdf5";
  ctx.font = "700 19px JetBrains Mono, monospace";
  ctx.fillText(`STATUS: ${status}`, 62, 448);
}

export default function SmartBinScene3D({
  recycledCount,
  resetSignal,
  onSelectItem,
  onStatusChange,
  onRecycleComplete,
}: SmartBinSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const countRef = useRef(recycledCount);
  const callbacksRef = useRef({
    onSelectItem,
    onStatusChange,
    onRecycleComplete,
  });
  const resetActionRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    callbacksRef.current = { onSelectItem, onStatusChange, onRecycleComplete };
  }, [onSelectItem, onStatusChange, onRecycleComplete]);

  useEffect(() => {
    countRef.current = recycledCount;
  }, [recycledCount]);

  useEffect(() => {
    if (resetSignal > 0) {
      resetActionRef.current?.();
    }
  }, [resetSignal]);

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
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      const width = container.clientWidth || 540;
      const height = container.clientHeight || 480;
      renderer.setSize(width, height, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      renderer.domElement.style.display = "block";
      renderer.domElement.style.touchAction = "none";
      container.innerHTML = "";
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.fog = new THREE.FogExp2(0x050c08, 0.032);

      const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 80);
      camera.position.set(0, 0.52, 7.35);
      camera.lookAt(0, 0.02, 0);

      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      pmremGenerator.dispose();

      // Studio 3-point lighting rig + reactive ambient pulse light
      const hemiLight = new THREE.HemisphereLight(0xbbf7d0, 0x05110b, 0.9);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfffbeb, 2.35);
      keyLight.position.set(4.5, 6.8, 5.2);
      if (!isSoftwareGl) {
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(1024, 1024);
        keyLight.shadow.camera.left = -4;
        keyLight.shadow.camera.right = 4;
        keyLight.shadow.camera.top = 4;
        keyLight.shadow.camera.bottom = -4;
        keyLight.shadow.bias = -0.0005;
        keyLight.shadow.normalBias = 0.02;
      }
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x34d399, 2.0);
      rimLight.position.set(-5, 2.5, -4);
      scene.add(rimLight);

      const intakeLight = new THREE.PointLight(0x34d399, 0.8, 4.5, 2);
      intakeLight.position.set(0, 0.85, 0.25);
      scene.add(intakeLight);

      const sharedMats = createSharedEwasteMaterials(
        Math.min(4, renderer.capabilities.getMaxAnisotropy())
      );

      const disposables: Array<{ dispose: () => void }> = [envRT, sharedMats];

      // Smart Bin Materials
      const binEmeraldMetal = new THREE.MeshPhysicalMaterial({
        color: 0x09523c,
        roughness: 0.24,
        metalness: 0.82,
        clearcoat: 0.85,
        clearcoatRoughness: 0.16,
      });
      const binTrimSilver = new THREE.MeshStandardMaterial({
        color: 0xd1dbd6,
        roughness: 0.2,
        metalness: 0.94,
      });
      const binDarkGlass = new THREE.MeshPhysicalMaterial({
        color: 0x050b08,
        roughness: 0.08,
        metalness: 0.15,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
      });
      const binInnerVoid = new THREE.MeshStandardMaterial({
        color: 0x020604,
        roughness: 0.9,
        metalness: 0.1,
      });
      const binIntakeLedMat = new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: 0x10b981,
        emissiveIntensity: 0.85,
        roughness: 0.25,
        metalness: 0.4,
      });

      const screenCanvas = document.createElement("canvas");
      screenCanvas.width = 512;
      screenCanvas.height = 512;
      const screenCtx = screenCanvas.getContext("2d");
      if (screenCtx) {
        drawSmartScreen(screenCtx, countRef.current, "READY FOR NEXT ITEM");
      }
      const screenTex = new THREE.CanvasTexture(screenCanvas);
      screenTex.colorSpace = THREE.SRGBColorSpace;
      screenTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      const screenMat = new THREE.MeshStandardMaterial({
        map: screenTex,
        emissiveMap: screenTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.72,
        roughness: 0.14,
        metalness: 0.1,
      });

      const emblemTex = createRecyclingEmblemTexture(
        Math.min(4, renderer.capabilities.getMaxAnisotropy())
      );
      const emblemMat = new THREE.MeshBasicMaterial({
        map: emblemTex,
        transparent: true,
        opacity: 0.95,
      });

      const shadowTex = createContactShadowTexture();
      const shadowGeo = new THREE.PlaneGeometry(3.4, 3.4);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      });

      disposables.push(
        binEmeraldMetal,
        binTrimSilver,
        binDarkGlass,
        binInnerVoid,
        binIntakeLedMat,
        screenTex,
        screenMat,
        emblemTex,
        emblemMat,
        shadowTex,
        shadowGeo,
        shadowMat
      );

      // Assemble 12+ Part Futuristic Smart Recycling Bin
      const binGroup = new THREE.Group();
      binGroup.position.set(0, -0.32, 0);

      const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
      contactShadow.rotation.x = -Math.PI / 2;
      contactShadow.position.y = -1.26;
      binGroup.add(contactShadow);

      // 1. Plinth base
      const plinthGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(1.58, 1.24, 0.24), {
        depth: 0.12,
        bevelEnabled: true,
        bevelSize: 0.03,
        bevelThickness: 0.03,
        bevelSegments: 3,
      });
      plinthGeo.center();
      const plinth = new THREE.Mesh(plinthGeo, binDarkGlass);
      plinth.rotation.x = Math.PI / 2;
      plinth.position.y = -1.14;
      binGroup.add(plinth);

      // 2. Emerald main chassis body
      const bodyGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(1.38, 1.06, 0.22), {
        depth: 1.88,
        bevelEnabled: true,
        bevelSize: 0.045,
        bevelThickness: 0.045,
        bevelSegments: 4,
      });
      bodyGeo.center();
      const bodyMesh = new THREE.Mesh(bodyGeo, binEmeraldMetal);
      bodyMesh.rotation.x = Math.PI / 2;
      bodyMesh.position.y = -0.14;
      bodyMesh.castShadow = !isSoftwareGl;
      bodyMesh.receiveShadow = !isSoftwareGl;
      binGroup.add(bodyMesh);

      // 3. Brushed silver side architectural ribs
      const ribGeo = new THREE.BoxGeometry(0.06, 1.84, 0.22);
      const leftRib = new THREE.Mesh(ribGeo, binTrimSilver);
      leftRib.position.set(-0.73, -0.14, 0);
      const rightRib = new THREE.Mesh(ribGeo, binTrimSilver);
      rightRib.position.set(0.73, -0.14, 0);
      binGroup.add(leftRib, rightRib);

      // 4. Front dark glass interface bezel
      const glassBezelGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(1.02, 1.38, 0.12), {
        depth: 0.05,
        bevelEnabled: true,
        bevelSize: 0.015,
        bevelThickness: 0.015,
        bevelSegments: 3,
      });
      glassBezelGeo.center();
      const glassBezel = new THREE.Mesh(glassBezelGeo, binDarkGlass);
      glassBezel.position.set(0, -0.14, 0.56);
      binGroup.add(glassBezel);

      // 5. Front Smart Digital OLED Screen
      const screenGeo = new THREE.PlaneGeometry(0.84, 0.84);
      const screenMesh = new THREE.Mesh(screenGeo, screenMat);
      screenMesh.position.set(0, -0.02, 0.606);
      binGroup.add(screenMesh);

      // 6. Glowing circular emblem beneath OLED
      const emblemGeo = new THREE.PlaneGeometry(0.32, 0.32);
      const emblemMesh = new THREE.Mesh(emblemGeo, emblemMat);
      emblemMesh.position.set(-0.22, -0.62, 0.606);
      binGroup.add(emblemMesh);

      // 7. Three subtle front LED telemetry bars
      const ledGeo = new THREE.BoxGeometry(0.1, 0.024, 0.02);
      const ledMeshes: THREE.Mesh[] = [];
      for (let i = 0; i < 3; i += 1) {
        const led = new THREE.Mesh(ledGeo, binIntakeLedMat);
        led.position.set(0.1 + i * 0.13, -0.62, 0.606);
        binGroup.add(led);
        ledMeshes.push(led);
      }

      // 8. Top collar frame + glowing intake ring + dark chute well
      const collarGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(1.44, 1.12, 0.22), {
        depth: 0.12,
        bevelEnabled: true,
        bevelSize: 0.025,
        bevelThickness: 0.025,
        bevelSegments: 3,
      });
      collarGeo.center();
      const collar = new THREE.Mesh(collarGeo, binTrimSilver);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.86;
      binGroup.add(collar);

      const chuteGeo = new THREE.BoxGeometry(0.96, 0.14, 0.72);
      const chuteWell = new THREE.Mesh(chuteGeo, binInnerVoid);
      chuteWell.position.set(0, 0.88, 0);
      binGroup.add(chuteWell);

      const intakeLedRimGeo = new THREE.TorusGeometry(0.46, 0.018, 12, 48);
      const intakeLedRim = new THREE.Mesh(intakeLedRimGeo, binIntakeLedMat);
      intakeLedRim.rotation.x = Math.PI / 2;
      intakeLedRim.scale.set(1.12, 0.86, 1);
      intakeLedRim.position.set(0, 0.94, 0);
      binGroup.add(intakeLedRim);

      // 9. Motorized Articulated Lid hinged at rear (-Z)
      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, 0.96, -0.52);

      const lidCapGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(1.4, 1.08, 0.22), {
        depth: 0.1,
        bevelEnabled: true,
        bevelSize: 0.03,
        bevelThickness: 0.03,
        bevelSegments: 4,
      });
      lidCapGeo.center();
      const lidCap = new THREE.Mesh(lidCapGeo, binEmeraldMetal);
      lidCap.rotation.x = Math.PI / 2;
      lidCap.position.set(0, 0.06, 0.52);
      lidPivot.add(lidCap);

      const lidSensorGeo = new THREE.BoxGeometry(0.48, 0.03, 0.08);
      const lidSensor = new THREE.Mesh(lidSensorGeo, binIntakeLedMat);
      lidSensor.position.set(0, 0.13, 0.94);
      lidPivot.add(lidSensor);

      binGroup.add(lidPivot);

      // 10. Expanding pulse ring on successful recycle
      const pulseRingGeo = new THREE.TorusGeometry(0.75, 0.025, 10, 64);
      const pulseRingMat = new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0,
      });
      const pulseRing = new THREE.Mesh(pulseRingGeo, pulseRingMat);
      pulseRing.rotation.x = Math.PI / 2;
      pulseRing.position.set(0, 0.94, 0);
      binGroup.add(pulseRing);

      // 11. Subtle vertical light rays inside intake when recycling
      const rayConeGeo = new THREE.CylinderGeometry(0.44, 0.28, 1.25, 24, 1, true);
      const rayConeMat = new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const rayCone = new THREE.Mesh(rayConeGeo, rayConeMat);
      rayCone.position.set(0, 1.48, 0);
      binGroup.add(rayCone);

      scene.add(binGroup);

      disposables.push(
        plinthGeo,
        bodyGeo,
        ribGeo,
        glassBezelGeo,
        screenGeo,
        emblemGeo,
        ledGeo,
        collarGeo,
        chuteGeo,
        intakeLedRimGeo,
        lidCapGeo,
        lidSensorGeo,
        pulseRingGeo,
        pulseRingMat,
        rayConeGeo,
        rayConeMat
      );

      // Emerald burst particles for Step 4 recycling effect
      const burstMat = new THREE.MeshBasicMaterial({
        color: 0xa7f3d0,
        transparent: true,
        opacity: 0.9,
      });
      const burstGeo = new THREE.OctahedronGeometry(0.055, 0);
      disposables.push(burstMat, burstGeo);
      const burstParticles: BurstParticle[] = [];

      const spawnRecycleBurst = () => {
        const count = isSoftwareGl ? 14 : 26;
        for (let i = 0; i < count; i += 1) {
          const mesh = new THREE.Mesh(burstGeo, burstMat);
          const angle = (i / count) * Math.PI * 2 + Math.random() * 0.35;
          const speed = 0.8 + Math.random() * 1.4;
          const startPos = new THREE.Vector3(
            Math.cos(angle) * 0.24,
            0.78,
            Math.sin(angle) * 0.2
          );
          mesh.position.copy(startPos);
          scene.add(mesh);
          burstParticles.push({
            mesh,
            pos: startPos,
            vel: new THREE.Vector3(
              Math.cos(angle) * speed * 0.65,
              1.6 + Math.random() * 1.5,
              Math.sin(angle) * speed * 0.65
            ),
            life: 0,
            maxLife: 0.8 + Math.random() * 0.4,
          });
        }
      };

      // Responsive item count: 8 desktop, 6 tablet, 5 mobile
      const isMobile = width < 540;
      const isTablet = width >= 540 && width < 820;
      const itemCount = isMobile ? 5 : isTablet ? 6 : ALL_ITEM_SEEDS.length;
      const activeSeeds = ALL_ITEM_SEEDS.slice(0, itemCount);

      const haloGeo = new THREE.RingGeometry(0.55, 0.65, 32);
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      disposables.push(haloGeo, haloMat);

      const items: FloatingItemBody[] = activeSeeds.map((seed, idx) => {
        const scaleFactor = isMobile ? 0.72 : isTablet ? 0.85 : 1;
        const xSpread = isMobile ? 0.68 : isTablet ? 0.84 : 1;
        const home = new THREE.Vector3(
          seed.home[0] * xSpread,
          seed.home[1],
          seed.home[2]
        );
        const group = buildEwasteModel(seed.kind, sharedMats);
        const id = `bin-item-${idx}-${seed.kind}`;
        group.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.userData.smartItemId = id;
            obj.castShadow = !isSoftwareGl;
          }
        });
        group.position.copy(home);
        group.scale.setScalar(seed.scale * scaleFactor);

        const halo = new THREE.Mesh(haloGeo, haloMat.clone());
        halo.position.z = -0.12;
        group.add(halo);
        disposables.push(halo.material);

        scene.add(group);
        return {
          id,
          seedIndex: idx,
          info: {
            id,
            kind: seed.kind,
            name: seed.name,
            category: seed.category,
            material: seed.material,
            ecoMessage: seed.ecoMessage,
          },
          group,
          halo,
          home,
          pos: home.clone(),
          vel: new THREE.Vector3(),
          baseScale: seed.scale * scaleFactor,
          currentScale: seed.scale * scaleFactor,
          phase: idx * 1.15,
          floatSpeed: seed.floatSpeed,
          rotSpeed: seed.rotSpeed,
          state: "floating",
          absorbProgress: 0,
          absorbStart: new THREE.Vector3(),
          respawnTimer: 0,
        };
      });

      // Reset handler
      resetActionRef.current = () => {
        items.forEach((item) => {
          item.state = "floating";
          item.absorbProgress = 0;
          item.respawnTimer = 0;
          item.pos.copy(item.home);
          item.vel.set(0, 0, 0);
          item.currentScale = 0.04;
          item.group.visible = true;
        });
        currentStatus = "READY FOR NEXT ITEM";
        screenDirty = true;
        callbacksRef.current.onStatusChange("READY FOR NEXT ITEM");
        callbacksRef.current.onSelectItem(null);
      };

      // State for interactive pointer & bin animation
      let hoveredId: string | null = null;
      let draggingId: string | null = null;
      let currentStatus: SmartBinStatus = "READY FOR NEXT ITEM";
      let screenDirty = false;
      let displayedCount = countRef.current;
      let lidAngle = 0;
      let pulseStrength = 0;
      let lightBurst = 0;

      const setBinStatus = (next: SmartBinStatus) => {
        if (currentStatus !== next) {
          currentStatus = next;
          screenDirty = true;
          callbacksRef.current.onStatusChange(next);
        }
      };

      const updateNdc = (clientX: number, clientY: number) => {
        const rect = container.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        _raycaster.setFromCamera(_ndc, camera);
        _dragPlane.setFromNormalAndCoplanarPoint(
          camera.getWorldDirection(_camDir).negate(),
          _intakeWorld
        );
        _raycaster.ray.intersectPlane(_dragPlane, _cursorWorld);
      };

      const pickItem = (): string | null => {
        _raycaster.setFromCamera(_ndc, camera);
        const activeTargets = items
          .filter((i) => i.state === "floating")
          .map((i) => i.group);
        const hits = _raycaster.intersectObjects(activeTargets, true);
        if (hits.length === 0) return null;
        return (hits[0].object.userData.smartItemId as string | undefined) ?? null;
      };

      const canvasEl = renderer.domElement;

      const onPointerMove = (e: PointerEvent) => {
        updateNdc(e.clientX, e.clientY);

        if (draggingId) {
          const item = items.find((i) => i.id === draggingId);
          if (!item) return;
          _raycaster.setFromCamera(_ndc, camera);
          if (_raycaster.ray.intersectPlane(_dragPlane, _planeHit)) {
            _prevDragPos.copy(item.pos);
            item.pos.copy(_planeHit).add(_dragOffset);
            item.pos.x = THREE.MathUtils.clamp(item.pos.x, -2.9, 2.9);
            item.pos.y = THREE.MathUtils.clamp(item.pos.y, -1.9, 2.05);
            item.pos.z = 1.15;
            _dragVel.subVectors(item.pos, _prevDragPos).multiplyScalar(28);
          }
          const distToDrop = Math.hypot(
            item.pos.x - _intakeWorld.x,
            item.pos.y - _intakeWorld.y
          );
          setBinStatus(distToDrop < 1.38 ? "APPROACHING INTAKE" : "ITEM SELECTED");
          return;
        }

        const hitId = pickItem();
        if (hitId !== hoveredId) {
          hoveredId = hitId;
          canvasEl.style.cursor = hoveredId ? "grab" : "";
        }
      };

      const onPointerDown = (e: PointerEvent) => {
        updateNdc(e.clientX, e.clientY);
        const hitId = pickItem();
        if (!hitId) {
          callbacksRef.current.onSelectItem(null);
          return;
        }
        const item = items.find((i) => i.id === hitId);
        if (!item) return;

        draggingId = hitId;
        hoveredId = hitId;
        callbacksRef.current.onSelectItem(item.info);
        setBinStatus("ITEM SELECTED");

        _dragPlane.setFromNormalAndCoplanarPoint(
          camera.getWorldDirection(_camDir).negate(),
          new THREE.Vector3(0, 0, 1.15)
        );
        _raycaster.setFromCamera(_ndc, camera);
        if (_raycaster.ray.intersectPlane(_dragPlane, _planeHit)) {
          _dragOffset.subVectors(item.pos, _planeHit);
        } else {
          _dragOffset.set(0, 0, 0);
        }
        _dragVel.set(0, 0, 0);
        canvasEl.style.cursor = "grabbing";
        try {
          canvasEl.setPointerCapture(e.pointerId);
        } catch {
          // Ignore synthetic events
        }
      };

      const onPointerUp = (e: PointerEvent) => {
        if (!draggingId) return;
        const item = items.find((i) => i.id === draggingId);
        draggingId = null;
        canvasEl.style.cursor = hoveredId ? "grab" : "";
        try {
          if (canvasEl.hasPointerCapture(e.pointerId)) {
            canvasEl.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore
        }

        if (!item) return;

        // Step 1: Drop-zone detection above Smart Bin intake
        const distToDrop = Math.hypot(
          item.pos.x - _intakeWorld.x,
          item.pos.y - _intakeWorld.y
        );
        if (distToDrop < 1.32) {
          item.state = "absorbing";
          item.absorbProgress = 0;
          item.absorbStart.copy(item.pos);
          setBinStatus("OPENING SMART LID");
        } else {
          item.vel.copy(_dragVel).clampLength(0, 14);
          setBinStatus("READY FOR NEXT ITEM");
        }
      };

      const onPointerLeave = () => {
        if (!draggingId) {
          hoveredId = null;
          canvasEl.style.cursor = "";
        }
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
        const w = container.clientWidth || 540;
        const h = container.clientHeight || 480;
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
          const speed = reducedMotion ? 0.1 : 1;

          // Smooth camera micro-parallax with pointer
          camera.position.x = THREE.MathUtils.damp(
            camera.position.x,
            _ndc.x * 0.24,
            3.5,
            delta
          );
          camera.position.y = THREE.MathUtils.damp(
            camera.position.y,
            0.52 + _ndc.y * 0.14,
            3.5,
            delta
          );
          camera.lookAt(0, 0.02, 0);

          // Check whether any item is approaching or absorbing to open bin lid
          let targetLidAngle = 0;
          let intakeGlowTarget = 0.85;

          const dragged = draggingId ? items.find((i) => i.id === draggingId) : undefined;
          if (dragged) {
            const dist = Math.hypot(
              dragged.pos.x - _intakeWorld.x,
              dragged.pos.y - _intakeWorld.y
            );
            if (dist < 1.65) {
              const proximity = THREE.MathUtils.clamp((1.65 - dist) / 0.85, 0, 1);
              targetLidAngle = Math.max(targetLidAngle, -proximity * 1.15);
              intakeGlowTarget = 1.4 + proximity * 1.8;
            }
          }

          let anyAbsorbing = false;
          for (let i = 0; i < items.length; i += 1) {
            const item = items[i];

            if (item.state === "absorbing") {
              anyAbsorbing = true;
              item.absorbProgress += delta * 1.55;
              const p = Math.min(1, item.absorbProgress);
              targetLidAngle = -1.24;
              intakeGlowTarget = 3.4;

              if (p < 0.3) {
                setBinStatus("OPENING SMART LID");
              } else {
                setBinStatus("RECYCLING IN PROGRESS");
              }

              // Smooth curved pull into bin intake well + scale down
              const ease = 1 - Math.pow(1 - p, 3);
              item.pos.lerpVectors(item.absorbStart, _intakeWorld, ease);
              item.pos.y += Math.sin(p * Math.PI) * 0.55;
              item.pos.y -= Math.max(0, p - 0.55) * 1.05;
              item.group.position.copy(item.pos);
              item.group.rotation.y += delta * 6.5;
              item.group.rotation.x += delta * 3.5;

              const absorbScale = item.baseScale * (1 - Math.pow(p, 1.5) * 0.96);
              item.group.scale.setScalar(Math.max(0.02, absorbScale));
              (item.halo.material as THREE.MeshBasicMaterial).opacity = 0;

              if (p >= 1) {
                // Step 4 & 6 & 7: Particle burst, pulse, counter increment
                item.state = "respawning";
                item.respawnTimer = 2.4;
                item.group.visible = false;
                pulseStrength = 1;
                lightBurst = 1;
                spawnRecycleBurst();
                setBinStatus("CYCLE COMPLETE");
                callbacksRef.current.onRecycleComplete(item.info);
              }
              continue;
            }

            if (item.state === "respawning") {
              item.respawnTimer -= delta;
              if (item.respawnTimer <= 0) {
                item.state = "floating";
                item.pos.copy(item.home);
                item.vel.set(0, 0, 0);
                item.currentScale = 0.04;
                item.group.visible = true;
                if (!anyAbsorbing && !draggingId) {
                  setBinStatus("READY FOR NEXT ITEM");
                }
              }
              continue;
            }

            // Floating state
            const isDragged = draggingId === item.id;
            const isHovered = hoveredId === item.id;

            if (!isDragged) {
              const floatX = reducedMotion
                ? 0
                : Math.sin(elapsed * item.floatSpeed + item.phase) * 0.14;
              const floatY = reducedMotion
                ? 0
                : Math.cos(elapsed * item.floatSpeed * 1.15 + item.phase) * 0.16;
              const floatZ = reducedMotion
                ? 0
                : Math.sin(elapsed * 0.6 + item.phase) * 0.1;

              item.vel.x += (item.home.x + floatX - item.pos.x) * 2.8 * delta;
              item.vel.y += (item.home.y + floatY - item.pos.y) * 2.8 * delta;
              item.vel.z += (item.home.z + floatZ - item.pos.z) * 2.8 * delta;

              // Subtle cursor proximity reaction
              _delta.subVectors(item.pos, _cursorWorld);
              const cursorDist = _delta.length();
              if (cursorDist > 0.001 && cursorDist < 1.15) {
                item.vel.add(_delta.normalize().multiplyScalar((1.15 - cursorDist) * 1.1 * delta));
              }

              item.vel.multiplyScalar(Math.exp(-3.8 * delta));
              item.pos.addScaledVector(item.vel, delta);
            }

            item.group.position.copy(item.pos);

            // Rotation & hover tilt
            if (isDragged) {
              item.group.rotation.z = THREE.MathUtils.damp(
                item.group.rotation.z,
                THREE.MathUtils.clamp(-_dragVel.x * 0.045, -0.35, 0.35),
                8,
                delta
              );
              item.group.rotation.x = THREE.MathUtils.damp(
                item.group.rotation.x,
                THREE.MathUtils.clamp(_dragVel.y * 0.035, -0.3, 0.3),
                8,
                delta
              );
              item.group.rotation.y += delta * 1.1;
            } else {
              item.group.rotation.y +=
                (item.rotSpeed + (isHovered ? 0.65 : 0)) * delta * speed;
              item.group.rotation.x = THREE.MathUtils.damp(
                item.group.rotation.x,
                Math.sin(elapsed * 0.55 + item.phase) * 0.18,
                5,
                delta
              );
              item.group.rotation.z = THREE.MathUtils.damp(item.group.rotation.z, 0, 5, delta);
            }

            const targetScale =
              item.baseScale * (isDragged ? 1.24 : isHovered ? 1.16 : 1);
            item.currentScale = THREE.MathUtils.damp(item.currentScale, targetScale, 9, delta);
            item.group.scale.setScalar(item.currentScale);

            const haloMatInst = item.halo.material as THREE.MeshBasicMaterial;
            const haloTarget = isDragged ? 0.62 : isHovered ? 0.44 : 0;
            haloMatInst.opacity = THREE.MathUtils.damp(haloMatInst.opacity, haloTarget, 10, delta);
            item.halo.lookAt(camera.position);
          }

          // Smooth mechanical lid rotation
          lidAngle = THREE.MathUtils.damp(lidAngle, targetLidAngle, 8.5, delta);
          lidPivot.rotation.x = lidAngle;

          // Intake glow & reactive background lighting
          intakeLight.intensity = THREE.MathUtils.damp(
            intakeLight.intensity,
            intakeGlowTarget + lightBurst * 2.8,
            7,
            delta
          );
          rimLight.intensity = THREE.MathUtils.damp(
            rimLight.intensity,
            2.0 + lightBurst * 1.6,
            6,
            delta
          );
          binIntakeLedMat.emissiveIntensity = THREE.MathUtils.damp(
            binIntakeLedMat.emissiveIntensity,
            0.85 + lightBurst * 1.5 + (anyAbsorbing ? 0.9 : 0),
            8,
            delta
          );
          lightBurst = THREE.MathUtils.damp(lightBurst, 0, 4, delta);

          // Pulse ring & light rays animation
          if (pulseStrength > 0.01) {
            pulseStrength = Math.max(0, pulseStrength - delta * 1.2);
            const prog = 1 - pulseStrength;
            pulseRing.scale.setScalar(1 + prog * 1.35);
            pulseRingMat.opacity = pulseStrength * 0.75;
            rayConeMat.opacity = pulseStrength * 0.34;
            rayCone.scale.set(1, 0.8 + prog * 0.5, 1);
          } else {
            pulseRingMat.opacity = 0;
            rayConeMat.opacity = 0;
          }

          // Update LED sequential blink
          ledMeshes.forEach((led, idx) => {
            const s = 0.85 + Math.sin(elapsed * 2.5 - idx * 0.8) * 0.15;
            led.scale.setScalar(s);
          });

          // Update emerald burst particles
          for (let i = burstParticles.length - 1; i >= 0; i -= 1) {
            const bp = burstParticles[i];
            bp.life += delta;
            if (bp.life >= bp.maxLife) {
              scene.remove(bp.mesh);
              burstParticles.splice(i, 1);
              continue;
            }
            bp.vel.y -= 2.4 * delta;
            bp.pos.addScaledVector(bp.vel, delta);
            bp.mesh.position.copy(bp.pos);
            bp.mesh.rotation.x += delta * 5;
            bp.mesh.rotation.y += delta * 4;
            const s = 1 - bp.life / bp.maxLife;
            bp.mesh.scale.setScalar(Math.max(0.05, s));
          }

          // Animate OLED digital screen counter smoothly
          if (Math.abs(displayedCount - countRef.current) > 0.02) {
            displayedCount = THREE.MathUtils.damp(displayedCount, countRef.current, 10, delta);
            screenDirty = true;
          } else if (displayedCount !== countRef.current) {
            displayedCount = countRef.current;
            screenDirty = true;
          }

          if (screenDirty && screenCtx) {
            drawSmartScreen(screenCtx, displayedCount, currentStatus);
            screenTex.needsUpdate = true;
            screenDirty = false;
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

      canvasEl.addEventListener("pointermove", onPointerMove);
      canvasEl.addEventListener("pointerdown", onPointerDown);
      canvasEl.addEventListener("pointerup", onPointerUp);
      canvasEl.addEventListener("pointercancel", onPointerUp);
      canvasEl.addEventListener("pointerleave", onPointerLeave);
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
        canvasEl.removeEventListener("pointermove", onPointerMove);
        canvasEl.removeEventListener("pointerdown", onPointerDown);
        canvasEl.removeEventListener("pointerup", onPointerUp);
        canvasEl.removeEventListener("pointercancel", onPointerUp);
        canvasEl.removeEventListener("pointerleave", onPointerLeave);
        canvasEl.removeEventListener("webglcontextlost", onContextLost);
        canvasEl.removeEventListener("webglcontextrestored", onContextRestored);
        window.removeEventListener("resize", onResize);
        document.removeEventListener("visibilitychange", onVisibility);
        burstParticles.forEach((bp) => scene.remove(bp.mesh));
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
      <div className="smart-bin-fallback" aria-hidden="true">
        <EcoWardLogo size={112} variant="hero" />
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="smart-bin-canvas"
      aria-label="Interactive 3D Smart E-Waste Recycling Bin scene"
    />
  );
}
