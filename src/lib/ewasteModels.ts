import * as THREE from "three";

export type EwasteItemKind =
  | "smartphone"
  | "monitor"
  | "circuitBoard"
  | "processor"
  | "keyboard"
  | "mouse"
  | "usbCable"
  | "battery"
  | "headphones"
  | "capacitor"
  | "gadget";

export type EwasteModelSpec = {
  kind: EwasteItemKind;
  label: string;
  materialNote: string;
  radius: number;
};

export const EWASTE_CATALOG: Record<EwasteItemKind, EwasteModelSpec> = {
  smartphone: {
    kind: "smartphone",
    label: "Discarded Smartphone",
    materialNote: "OLED glass · Cobalt lithium cell · Gold contacts",
    radius: 0.72,
  },
  monitor: {
    kind: "monitor",
    label: "Cracked Display Monitor",
    materialNote: "Anodized aluminum frame · Rare-earth backlight",
    radius: 0.88,
  },
  circuitBoard: {
    kind: "circuitBoard",
    label: "Logic Circuit Board",
    materialNote: "FR-4 substrate · Copper bus · Palladium ICs",
    radius: 0.82,
  },
  processor: {
    kind: "processor",
    label: "Multi-Core CPU",
    materialNote: "Nickel heatspreader · Gold pin array",
    radius: 0.64,
  },
  keyboard: {
    kind: "keyboard",
    label: "Mechanical Keyboard",
    materialNote: "Milled aluminum deck · Polymer keycaps",
    radius: 0.88,
  },
  mouse: {
    kind: "mouse",
    label: "Wireless Optical Mouse",
    materialNote: "Recyclable ABS shell · Precision optical sensor",
    radius: 0.62,
  },
  usbCable: {
    kind: "usbCable",
    label: "Coiled USB-C Cable",
    materialNote: "Braided copper core · Brushed steel shells",
    radius: 0.72,
  },
  battery: {
    kind: "battery",
    label: "Lithium-Ion Battery Pack",
    materialNote: "High-density cells · Priority safe recovery",
    radius: 0.68,
  },
  headphones: {
    kind: "headphones",
    label: "Over-Ear Headphones",
    materialNote: "Spring steel band · Neodymium acoustic drivers",
    radius: 0.78,
  },
  capacitor: {
    kind: "capacitor",
    label: "Power Capacitor Module",
    materialNote: "Aluminum electrolytic cans · Copper toroid",
    radius: 0.66,
  },
  gadget: {
    kind: "gadget",
    label: "Handheld Retro Console",
    materialNote: "Compact PCB · LCD panel · Alloy buttons",
    radius: 0.7,
  },
};

export type SharedEwasteMaterials = {
  darkChassis: THREE.MeshPhysicalMaterial;
  brushedSilver: THREE.MeshStandardMaterial;
  pcbForest: THREE.MeshPhysicalMaterial;
  crackedScreen: THREE.MeshPhysicalMaterial;
  matteSilicon: THREE.MeshStandardMaterial;
  copperGold: THREE.MeshStandardMaterial;
  emeraldAccent: THREE.MeshStandardMaterial;
  cyanAccent: THREE.MeshStandardMaterial;
  charcoalPolymer: THREE.MeshStandardMaterial;
  hitProxy: THREE.MeshBasicMaterial;
  textures: THREE.Texture[];
  geometries: THREE.BufferGeometry[];
  dispose: () => void;
};

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const shape = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const cr = Math.min(r, hw * 0.48, hh * 0.48);
  shape.moveTo(-hw + cr, -hh);
  shape.lineTo(hw - cr, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  shape.lineTo(hw, hh - cr);
  shape.quadraticCurveTo(hw, hh, hw - cr, hh);
  shape.lineTo(-hw + cr, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  shape.lineTo(-hw, -hh + cr);
  shape.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return shape;
}

function createCrackedGlassTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 256, 512);
    grad.addColorStop(0, "#05140f");
    grad.addColorStop(0.5, "#081c16");
    grad.addColorStop(1, "#030b08");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 512);

    // Subtle glass sheen diagonal band
    ctx.fillStyle = "rgba(148, 210, 189, 0.08)";
    ctx.beginPath();
    ctx.moveTo(0, 80);
    ctx.lineTo(256, 200);
    ctx.lineTo(256, 275);
    ctx.lineTo(0, 155);
    ctx.closePath();
    ctx.fill();

    // Fine fracture lines radiating from corner impact
    ctx.strokeStyle = "rgba(167, 243, 208, 0.36)";
    ctx.lineWidth = 1.4;
    const rays = [
      [28, 86, 134, 178, 218, 224],
      [28, 86, 98, 240, 146, 370],
      [28, 86, 180, 102, 242, 134],
      [28, 86, 48, 210, 24, 340],
      [134, 178, 172, 290, 210, 412],
    ];
    for (const r of rays) {
      ctx.beginPath();
      ctx.moveTo(r[0], r[1]);
      ctx.lineTo(r[2], r[3]);
      ctx.lineTo(r[4], r[5]);
      ctx.stroke();
    }

    // Minimal diagnostic circuit ring on screen
    ctx.strokeStyle = "rgba(34, 211, 238, 0.25)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(128, 260, 46, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createPcbTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#062e1f";
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = "rgba(52, 211, 153, 0.38)";
    ctx.lineWidth = 2;
    for (let i = 20; i < 240; i += 22) {
      ctx.beginPath();
      ctx.moveTo(14, i);
      ctx.lineTo(92, i);
      ctx.lineTo(124, i + 14);
      ctx.lineTo(240, i + 14);
      ctx.stroke();

      ctx.fillStyle = "rgba(245, 158, 11, 0.72)";
      ctx.beginPath();
      ctx.arc(236, i + 14, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createSharedEwasteMaterials(
  maxAnisotropy: number
): SharedEwasteMaterials {
  const crackedTex = createCrackedGlassTexture(maxAnisotropy);
  const pcbTex = createPcbTexture(maxAnisotropy);

  const darkChassis = new THREE.MeshPhysicalMaterial({
    color: 0x18221e,
    roughness: 0.28,
    metalness: 0.86,
    clearcoat: 0.45,
    clearcoatRoughness: 0.2,
  });

  const brushedSilver = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.92,
  });

  const pcbForest = new THREE.MeshPhysicalMaterial({
    color: 0x0a422c,
    map: pcbTex,
    roughness: 0.4,
    metalness: 0.22,
    clearcoat: 0.65,
    clearcoatRoughness: 0.2,
  });

  const crackedScreen = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: crackedTex,
    roughness: 0.09,
    metalness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const matteSilicon = new THREE.MeshStandardMaterial({
    color: 0x0f1614,
    roughness: 0.56,
    metalness: 0.24,
  });

  const copperGold = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.2,
    metalness: 0.95,
  });

  const emeraldAccent = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 0.65,
    roughness: 0.28,
    metalness: 0.45,
  });

  const cyanAccent = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x0891b2,
    emissiveIntensity: 0.55,
    roughness: 0.26,
    metalness: 0.4,
  });

  const charcoalPolymer = new THREE.MeshStandardMaterial({
    color: 0x1e2925,
    roughness: 0.64,
    metalness: 0.12,
  });

  const hitProxy = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const textures = [crackedTex, pcbTex];
  const geometries: THREE.BufferGeometry[] = [];

  return {
    darkChassis,
    brushedSilver,
    pcbForest,
    crackedScreen,
    matteSilicon,
    copperGold,
    emeraldAccent,
    cyanAccent,
    charcoalPolymer,
    hitProxy,
    textures,
    geometries,
    dispose() {
      textures.forEach((t) => t.dispose());
      geometries.forEach((g) => g.dispose());
      darkChassis.dispose();
      brushedSilver.dispose();
      pcbForest.dispose();
      crackedScreen.dispose();
      matteSilicon.dispose();
      copperGold.dispose();
      emeraldAccent.dispose();
      cyanAccent.dispose();
      charcoalPolymer.dispose();
      hitProxy.dispose();
    },
  };
}

function trackGeo<T extends THREE.BufferGeometry>(
  mats: SharedEwasteMaterials,
  geo: T
): T {
  mats.geometries.push(geo);
  return geo;
}

export function buildEwasteModel(
  kind: EwasteItemKind,
  mats: SharedEwasteMaterials
): THREE.Group {
  const group = new THREE.Group();
  const spec = EWASTE_CATALOG[kind];

  switch (kind) {
    case "smartphone": {
      const bodyGeo = trackGeo(
        mats,
        new THREE.ExtrudeGeometry(createRoundedRectShape(0.62, 1.18, 0.08), {
          depth: 0.07,
          bevelEnabled: true,
          bevelSize: 0.015,
          bevelThickness: 0.015,
          bevelSegments: 2,
        })
      );
      bodyGeo.center();
      const chassis = new THREE.Mesh(bodyGeo, mats.brushedSilver);
      group.add(chassis);

      const glassGeo = trackGeo(
        mats,
        new THREE.ExtrudeGeometry(createRoundedRectShape(0.55, 1.09, 0.06), {
          depth: 0.018,
          bevelEnabled: false,
        })
      );
      glassGeo.center();
      const screen = new THREE.Mesh(glassGeo, mats.crackedScreen);
      screen.position.z = 0.048;
      group.add(screen);

      // Rear camera island
      const islandGeo = trackGeo(
        mats,
        new THREE.ExtrudeGeometry(createRoundedRectShape(0.22, 0.25, 0.04), {
          depth: 0.03,
          bevelEnabled: true,
          bevelSize: 0.006,
          bevelThickness: 0.006,
          bevelSegments: 2,
        })
      );
      islandGeo.center();
      const island = new THREE.Mesh(islandGeo, mats.darkChassis);
      island.position.set(-0.14, 0.36, -0.055);
      group.add(island);

      const lensGeo = trackGeo(mats, new THREE.CylinderGeometry(0.042, 0.042, 0.024, 16));
      const lensA = new THREE.Mesh(lensGeo, mats.matteSilicon);
      lensA.rotation.x = Math.PI / 2;
      lensA.position.set(-0.14, 0.42, -0.072);
      const lensB = lensA.clone();
      lensB.position.set(-0.14, 0.3, -0.072);
      group.add(lensA, lensB);

      const portGeo = trackGeo(mats, new THREE.BoxGeometry(0.14, 0.025, 0.03));
      const port = new THREE.Mesh(portGeo, mats.copperGold);
      port.position.set(0, -0.6, 0);
      group.add(port);
      break;
    }

    case "monitor": {
      const bezelGeo = trackGeo(
        mats,
        new THREE.ExtrudeGeometry(createRoundedRectShape(1.36, 0.86, 0.05), {
          depth: 0.06,
          bevelEnabled: true,
          bevelSize: 0.014,
          bevelThickness: 0.014,
          bevelSegments: 2,
        })
      );
      bezelGeo.center();
      const bezel = new THREE.Mesh(bezelGeo, mats.darkChassis);
      bezel.position.y = 0.12;
      group.add(bezel);

      const panelGeo = trackGeo(mats, new THREE.PlaneGeometry(1.24, 0.74));
      const panel = new THREE.Mesh(panelGeo, mats.crackedScreen);
      panel.position.set(0, 0.12, 0.048);
      group.add(panel);

      const neckGeo = trackGeo(mats, new THREE.BoxGeometry(0.16, 0.44, 0.06));
      const neck = new THREE.Mesh(neckGeo, mats.brushedSilver);
      neck.position.set(0, -0.34, -0.06);
      neck.rotation.x = 0.14;
      group.add(neck);

      const footGeo = trackGeo(
        mats,
        new THREE.ExtrudeGeometry(createRoundedRectShape(0.64, 0.34, 0.04), {
          depth: 0.028,
          bevelEnabled: true,
          bevelSize: 0.008,
          bevelThickness: 0.008,
          bevelSegments: 2,
        })
      );
      footGeo.center();
      const foot = new THREE.Mesh(footGeo, mats.brushedSilver);
      foot.rotation.x = Math.PI / 2;
      foot.position.set(0, -0.56, 0.04);
      group.add(foot);
      break;
    }

    case "circuitBoard": {
      const boardGeo = trackGeo(
        mats,
        new THREE.ExtrudeGeometry(createRoundedRectShape(1.22, 0.9, 0.07), {
          depth: 0.055,
          bevelEnabled: true,
          bevelSize: 0.012,
          bevelThickness: 0.012,
          bevelSegments: 2,
        })
      );
      boardGeo.center();
      const board = new THREE.Mesh(boardGeo, mats.pcbForest);
      group.add(board);

      const chipGeo = trackGeo(mats, new THREE.BoxGeometry(0.36, 0.36, 0.06));
      const chip = new THREE.Mesh(chipGeo, mats.matteSilicon);
      chip.position.set(-0.08, 0.04, 0.058);
      group.add(chip);

      const coreGeo = trackGeo(mats, new THREE.BoxGeometry(0.14, 0.14, 0.02));
      const core = new THREE.Mesh(coreGeo, mats.emeraldAccent);
      core.position.set(-0.08, 0.04, 0.092);
      group.add(core);

      const capGeo = trackGeo(mats, new THREE.CylinderGeometry(0.075, 0.075, 0.18, 16));
      const capA = new THREE.Mesh(capGeo, mats.brushedSilver);
      capA.rotation.x = Math.PI / 2;
      capA.position.set(0.36, 0.22, 0.11);
      const capB = capA.clone();
      capB.position.set(0.36, -0.02, 0.11);
      group.add(capA, capB);

      const edgeGeo = trackGeo(mats, new THREE.BoxGeometry(0.64, 0.07, 0.06));
      const edge = new THREE.Mesh(edgeGeo, mats.copperGold);
      edge.position.set(-0.1, -0.45, 0);
      group.add(edge);
      break;
    }

    case "processor": {
      const subGeo = trackGeo(
        mats,
        new THREE.ExtrudeGeometry(createRoundedRectShape(0.84, 0.84, 0.05), {
          depth: 0.045,
          bevelEnabled: true,
          bevelSize: 0.008,
          bevelThickness: 0.008,
          bevelSegments: 2,
        })
      );
      subGeo.center();
      const substrate = new THREE.Mesh(subGeo, mats.pcbForest);
      group.add(substrate);

      const ihsGeo = trackGeo(
        mats,
        new THREE.ExtrudeGeometry(createRoundedRectShape(0.64, 0.64, 0.06), {
          depth: 0.06,
          bevelEnabled: true,
          bevelSize: 0.015,
          bevelThickness: 0.015,
          bevelSegments: 2,
        })
      );
      ihsGeo.center();
      const ihs = new THREE.Mesh(ihsGeo, mats.brushedSilver);
      ihs.position.z = 0.055;
      group.add(ihs);

      const dieGeo = trackGeo(mats, new THREE.BoxGeometry(0.24, 0.24, 0.02));
      const die = new THREE.Mesh(dieGeo, mats.cyanAccent);
      die.position.z = 0.095;
      group.add(die);

      // Gold bottom contact pad cluster
      const padGeo = trackGeo(mats, new THREE.BoxGeometry(0.66, 0.66, 0.02));
      const pads = new THREE.Mesh(padGeo, mats.copperGold);
      pads.position.z = -0.036;
      group.add(pads);
      break;
    }

    case "keyboard": {
      const deckGeo = trackGeo(
        mats,
        new THREE.ExtrudeGeometry(createRoundedRectShape(1.48, 0.56, 0.05), {
          depth: 0.08,
          bevelEnabled: true,
          bevelSize: 0.014,
          bevelThickness: 0.014,
          bevelSegments: 2,
        })
      );
      deckGeo.center();
      const deck = new THREE.Mesh(deckGeo, mats.brushedSilver);
      group.add(deck);

      const keyGeo = trackGeo(mats, new THREE.BoxGeometry(0.11, 0.1, 0.05));
      for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < 8; col += 1) {
          const isAccent = (row === 2 && col === 0) || (row === 0 && col === 4);
          const key = new THREE.Mesh(
            keyGeo,
            isAccent ? mats.emeraldAccent : mats.matteSilicon
          );
          key.position.set(-0.56 + col * 0.16, -0.14 + row * 0.14, 0.068);
          group.add(key);
        }
      }
      const spaceGeo = trackGeo(mats, new THREE.BoxGeometry(0.56, 0.1, 0.05));
      const spacebar = new THREE.Mesh(spaceGeo, mats.charcoalPolymer);
      spacebar.position.set(0, -0.14, 0.068);
      group.add(spacebar);
      break;
    }

    case "mouse": {
      const bodyGeo = trackGeo(mats, new THREE.SphereGeometry(0.38, 22, 16));
      bodyGeo.scale(0.84, 1.32, 0.54);
      const body = new THREE.Mesh(bodyGeo, mats.charcoalPolymer);
      group.add(body);

      const trimGeo = trackGeo(mats, new THREE.BoxGeometry(0.03, 0.52, 0.16));
      const trim = new THREE.Mesh(trimGeo, mats.brushedSilver);
      trim.position.set(0, 0.18, 0.14);
      group.add(trim);

      const wheelGeo = trackGeo(mats, new THREE.CylinderGeometry(0.07, 0.07, 0.06, 16));
      const wheel = new THREE.Mesh(wheelGeo, mats.emeraldAccent);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(0, 0.24, 0.19);
      group.add(wheel);

      const sensorGeo = trackGeo(mats, new THREE.CylinderGeometry(0.055, 0.055, 0.03, 14));
      const sensor = new THREE.Mesh(sensorGeo, mats.cyanAccent);
      sensor.rotation.x = Math.PI / 2;
      sensor.position.set(0, -0.06, -0.2);
      group.add(sensor);
      break;
    }

    case "usbCable": {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.56, -0.24, 0.04),
        new THREE.Vector3(-0.34, 0.24, -0.1),
        new THREE.Vector3(0.04, 0.34, 0.12),
        new THREE.Vector3(0.32, -0.16, 0.08),
        new THREE.Vector3(0.58, 0.14, -0.04),
      ]);
      const cableGeo = trackGeo(mats, new THREE.TubeGeometry(curve, 36, 0.038, 10, false));
      const cable = new THREE.Mesh(cableGeo, mats.charcoalPolymer);
      group.add(cable);

      // Connector housings + metal tips
      const plugGeo = trackGeo(mats, new THREE.BoxGeometry(0.14, 0.18, 0.09));
      const tipGeo = trackGeo(mats, new THREE.BoxGeometry(0.09, 0.12, 0.045));

      const plugA = new THREE.Mesh(plugGeo, mats.darkChassis);
      plugA.position.set(-0.58, -0.28, 0.04);
      plugA.rotation.z = 0.45;
      const tipA = new THREE.Mesh(tipGeo, mats.brushedSilver);
      tipA.position.set(-0.64, -0.39, 0.04);
      tipA.rotation.z = 0.45;

      const plugB = new THREE.Mesh(plugGeo, mats.darkChassis);
      plugB.position.set(0.6, 0.18, -0.04);
      plugB.rotation.z = -0.5;
      const tipB = new THREE.Mesh(tipGeo, mats.copperGold);
      tipB.position.set(0.66, 0.28, -0.04);
      tipB.rotation.z = -0.5;

      group.add(plugA, tipA, plugB, tipB);
      break;
    }

    case "battery": {
      const cellGeo = trackGeo(mats, new THREE.CylinderGeometry(0.15, 0.15, 0.84, 20));
      const cellA = new THREE.Mesh(cellGeo, mats.emeraldAccent);
      cellA.position.set(-0.16, 0, 0);
      const cellB = new THREE.Mesh(cellGeo, mats.darkChassis);
      cellB.position.set(0.16, 0, 0);
      group.add(cellA, cellB);

      const capGeo = trackGeo(mats, new THREE.CylinderGeometry(0.12, 0.12, 0.06, 18));
      const topA = new THREE.Mesh(capGeo, mats.brushedSilver);
      topA.position.set(-0.16, 0.44, 0);
      const topB = new THREE.Mesh(capGeo, mats.copperGold);
      topB.position.set(0.16, 0.44, 0);
      group.add(topA, topB);

      const bridgeGeo = trackGeo(mats, new THREE.BoxGeometry(0.58, 0.1, 0.22));
      const bridge = new THREE.Mesh(bridgeGeo, mats.brushedSilver);
      bridge.position.set(0, -0.42, 0);
      group.add(bridge);
      break;
    }

    case "headphones": {
      const arcCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.46, -0.04, 0),
        new THREE.Vector3(-0.4, 0.44, 0),
        new THREE.Vector3(0, 0.62, 0),
        new THREE.Vector3(0.4, 0.44, 0),
        new THREE.Vector3(0.46, -0.04, 0),
      ]);
      const bandGeo = trackGeo(mats, new THREE.TubeGeometry(arcCurve, 28, 0.055, 10, false));
      const band = new THREE.Mesh(bandGeo, mats.brushedSilver);
      group.add(band);

      const cupGeo = trackGeo(mats, new THREE.CylinderGeometry(0.24, 0.24, 0.18, 22));
      const cupL = new THREE.Mesh(cupGeo, mats.darkChassis);
      cupL.rotation.z = Math.PI / 2;
      cupL.position.set(-0.48, -0.22, 0);

      const cupR = new THREE.Mesh(cupGeo, mats.darkChassis);
      cupR.rotation.z = Math.PI / 2;
      cupR.position.set(0.48, -0.22, 0);

      const ringGeo = trackGeo(mats, new THREE.TorusGeometry(0.17, 0.022, 10, 24));
      const ringL = new THREE.Mesh(ringGeo, mats.emeraldAccent);
      ringL.rotation.y = Math.PI / 2;
      ringL.position.set(-0.575, -0.22, 0);
      const ringR = ringL.clone();
      ringR.position.set(0.575, -0.22, 0);

      group.add(cupL, cupR, ringL, ringR);
      break;
    }

    case "capacitor": {
      const baseGeo = trackGeo(
        mats,
        new THREE.ExtrudeGeometry(createRoundedRectShape(0.88, 0.64, 0.06), {
          depth: 0.06,
          bevelEnabled: true,
          bevelSize: 0.01,
          bevelThickness: 0.01,
          bevelSegments: 2,
        })
      );
      baseGeo.center();
      const base = new THREE.Mesh(baseGeo, mats.pcbForest);
      base.rotation.x = -Math.PI / 2;
      base.position.y = -0.24;
      group.add(base);

      const canGeo = trackGeo(mats, new THREE.CylinderGeometry(0.14, 0.14, 0.44, 18));
      const canA = new THREE.Mesh(canGeo, mats.brushedSilver);
      canA.position.set(-0.2, 0, -0.06);
      const canB = new THREE.Mesh(canGeo, mats.darkChassis);
      canB.position.set(0.18, -0.03, -0.06);
      group.add(canA, canB);

      const coilGeo = trackGeo(mats, new THREE.TorusGeometry(0.13, 0.048, 12, 22));
      const coil = new THREE.Mesh(coilGeo, mats.copperGold);
      coil.position.set(0.02, -0.07, 0.2);
      group.add(coil);
      break;
    }

    case "gadget": {
      const shellGeo = trackGeo(
        mats,
        new THREE.ExtrudeGeometry(createRoundedRectShape(1.1, 0.64, 0.09), {
          depth: 0.11,
          bevelEnabled: true,
          bevelSize: 0.018,
          bevelThickness: 0.018,
          bevelSegments: 2,
        })
      );
      shellGeo.center();
      const shell = new THREE.Mesh(shellGeo, mats.charcoalPolymer);
      group.add(shell);

      const screenGeo = trackGeo(mats, new THREE.PlaneGeometry(0.54, 0.42));
      const screen = new THREE.Mesh(screenGeo, mats.crackedScreen);
      screen.position.set(0, 0, 0.075);
      group.add(screen);

      const btnGeo = trackGeo(mats, new THREE.CylinderGeometry(0.045, 0.045, 0.03, 14));
      const btnA = new THREE.Mesh(btnGeo, mats.emeraldAccent);
      btnA.rotation.x = Math.PI / 2;
      btnA.position.set(0.39, 0.06, 0.075);
      const btnB = new THREE.Mesh(btnGeo, mats.cyanAccent);
      btnB.rotation.x = Math.PI / 2;
      btnB.position.set(0.39, -0.08, 0.075);

      const dpadGeo = trackGeo(mats, new THREE.BoxGeometry(0.15, 0.05, 0.03));
      const dpadH = new THREE.Mesh(dpadGeo, mats.brushedSilver);
      dpadH.position.set(-0.39, 0, 0.075);
      const dpadV = dpadH.clone();
      dpadV.rotation.z = Math.PI / 2;
      group.add(btnA, btnB, dpadH, dpadV);
      break;
    }
  }

  // Invisible forgiving hit sphere on raycast layer 1 for effortless grabbing
  const hitGeo = trackGeo(mats, new THREE.SphereGeometry(spec.radius, 12, 10));
  const hitMesh = new THREE.Mesh(hitGeo, mats.hitProxy);
  hitMesh.layers.set(1);
  hitMesh.userData.ewasteRoot = group;
  group.add(hitMesh);

  group.userData.ewasteSpec = spec;
  return group;
}
