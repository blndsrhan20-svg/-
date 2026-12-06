import * as THREE from 'three';
import { BuildingTypeId, PlacedStructure, TILE_SIZE } from '../types/game';
import { ProceduralTexturePack } from './textures';

export interface AnimatedWorkerRefs {
  root: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
}

export interface AnimatedStructureRefs {
  craneBoom?: THREE.Object3D;
  risingCore?: THREE.Object3D;
  workers?: AnimatedWorkerRefs[];
  beaconLights?: THREE.Mesh[];
  windTurbines?: THREE.Object3D[];
  radarDish?: THREE.Object3D;
  ferrisWheel?: THREE.Object3D;
  fountainJet?: THREE.Object3D;
  trafficSignal?: THREE.MeshStandardMaterial;
  rocketMesh?: THREE.Object3D;
  nightMaterials: THREE.MeshStandardMaterial[];
}

function addShadow(mesh: THREE.Object3D, cast = true, receive = true) {
  mesh.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

// Multi-branch organic tree with bark trunk, branching canopy clusters & subtle height variation
function createRealisticTree(scale = 1, foliageHex = 0x2e7d32, isPalm = false): THREE.Group {
  const g = new THREE.Group();
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.92, metalness: 0.02 });

  if (isPalm) {
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05 * scale, 0.09 * scale, 0.95 * scale, 7),
      barkMat,
    );
    trunk.position.y = 0.47 * scale;
    trunk.rotation.z = 0.08;
    g.add(trunk);

    const frondMat = new THREE.MeshStandardMaterial({ color: foliageHex, roughness: 0.72 });
    for (let i = 0; i < 6; i++) {
      const frond = new THREE.Mesh(new THREE.BoxGeometry(0.14 * scale, 0.03 * scale, 0.62 * scale), frondMat);
      const ang = (i * Math.PI * 2) / 6;
      frond.position.set(
        Math.sin(ang) * 0.25 * scale - 0.03 * scale,
        0.92 * scale,
        Math.cos(ang) * 0.25 * scale,
      );
      frond.rotation.y = ang;
      frond.rotation.x = 0.38;
      g.add(frond);
    }
    return g;
  }

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055 * scale, 0.095 * scale, 0.52 * scale, 7),
    barkMat,
  );
  trunk.position.y = 0.26 * scale;
  g.add(trunk);

  const leafMat1 = new THREE.MeshStandardMaterial({ color: foliageHex, roughness: 0.82, metalness: 0.02 });
  const leafMat2 = new THREE.MeshStandardMaterial({
    color: new THREE.Color(foliageHex).offsetHSL(0.02, 0.04, 0.06),
    roughness: 0.8,
  });

  const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 * scale, 1), leafMat1);
  c1.position.set(0, 0.68 * scale, 0);
  c1.scale.set(1.1, 0.88, 1.05);

  const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24 * scale, 1), leafMat2);
  c2.position.set(0.15 * scale, 0.86 * scale, 0.08 * scale);

  const c3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22 * scale, 1), leafMat1);
  c3.position.set(-0.14 * scale, 0.62 * scale, -0.1 * scale);

  g.add(c1, c2, c3);
  return g;
}

// Articulated Construction Worker (helmet with brim, safety vest, trousers, boots, swinging arms & legs)
function createArticulatedWorker(vestColor = 0xf97316): AnimatedWorkerRefs {
  const root = new THREE.Group();
  const pantMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.8 });
  const vestMat = new THREE.MeshStandardMaterial({ color: vestColor, roughness: 0.55 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe8b896, roughness: 0.65 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.2 });

  const makeLeg = (x: number) => {
    const p = new THREE.Group();
    p.position.set(x, 0.2, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.12, 4, 6), pantMat);
    leg.position.y = -0.09;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.09), bootMat);
    boot.position.set(0, -0.18, 0.015);
    p.add(leg, boot);
    return p;
  };
  const leftLeg = makeLeg(-0.042);
  const rightLeg = makeLeg(0.042);
  root.add(leftLeg, rightLeg);

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.11), vestMat);
  vest.position.y = 0.31;
  const hiVisBand = new THREE.Mesh(
    new THREE.BoxGeometry(0.165, 0.04, 0.115),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.3 }),
  );
  hiVisBand.position.y = 0.28;
  root.add(vest, hiVisBand);

  const makeArm = (x: number) => {
    const p = new THREE.Group();
    p.position.set(x, 0.39, 0);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.12, 4, 6), vestMat);
    arm.position.y = -0.08;
    p.add(arm);
    return p;
  };
  const leftArm = makeArm(-0.1);
  const rightArm = makeArm(0.1);
  root.add(leftArm, rightArm);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 10), skinMat);
  head.position.y = 0.48;
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.066, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    helmetMat,
  );
  helmet.position.y = 0.49;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.014, 10), helmetMat);
  brim.position.set(0, 0.49, 0.012);
  root.add(head, helmet, brim);

  return { root, leftLeg, rightLeg, leftArm, rightArm };
}

function createPavedBase(color = 0x94a3b8, h = 0.12, map?: THREE.Texture): THREE.Mesh {
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(TILE_SIZE * 0.96, h, TILE_SIZE * 0.96),
    new THREE.MeshStandardMaterial({ map, color, roughness: 0.85, metalness: 0.05 }),
  );
  base.position.y = h * 0.5;
  return base;
}

function addContactShadow(group: THREE.Group, textures: ProceduralTexturePack, size = TILE_SIZE * 1.08) {
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  group.add(shadow);
}

// Animated Construction Site with Rising Floor Core + Walking Articulated Workers + Rotating Yellow Crane
export function createConstructionModel(
  targetLevel: number,
  textures: ProceduralTexturePack,
): { group: THREE.Group; refs: AnimatedStructureRefs } {
  const group = new THREE.Group();
  const refs: AnimatedStructureRefs = { nightMaterials: [], beaconLights: [], workers: [] };

  addContactShadow(group, textures);
  const pad = createPavedBase(0x64748b, 0.14, textures.stonePlazaMap);
  group.add(pad);

  const fenceMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5, metalness: 0.2 });
  const fenceSize = TILE_SIZE * 0.92;
  const f1 = new THREE.Mesh(new THREE.BoxGeometry(fenceSize, 0.18, 0.08), fenceMat);
  f1.position.set(0, 0.2, fenceSize * 0.48);
  const f2 = f1.clone();
  f2.position.z = -fenceSize * 0.48;
  group.add(f1, f2);

  const frameHeight = 1.6 + targetLevel * 0.9;
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.78 });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    map: textures.glassFacadeMap,
    roughness: 0.35,
    metalness: 0.45,
    transparent: true,
    opacity: 0.88,
  });

  const risingCore = new THREE.Group();
  risingCore.position.y = 0.14;
  const coreMesh = new THREE.Mesh(new THREE.BoxGeometry(1.78, frameHeight * 0.85, 1.78), coreMat);
  coreMesh.position.y = frameHeight * 0.425;
  risingCore.add(coreMesh);
  group.add(risingCore);
  refs.risingCore = risingCore;

  [
    [-0.98, -0.98],
    [0.98, -0.98],
    [-0.98, 0.98],
    [0.98, 0.98],
  ].forEach(([cx, cz]) => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.12, frameHeight, 0.12), steelMat);
    col.position.set(cx, frameHeight * 0.5 + 0.14, cz);
    group.add(col);
  });

  const floors = Math.max(2, targetLevel + 1);
  for (let f = 1; f <= floors; f++) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 2.1), steelMat);
    slab.position.y = 0.14 + (frameHeight / floors) * f;
    group.add(slab);
  }

  const w1 = createArticulatedWorker(0xf97316);
  w1.root.position.set(-1.35, 0.14, 1.25);
  const w2 = createArticulatedWorker(0x22c55e);
  w2.root.position.set(1.35, 0.14, 1.35);
  group.add(w1.root, w2.root);
  refs.workers!.push(w1, w2);

  // Yellow Tower Crane with operator cabin
  const craneYellow = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.55 });
  const mastH = frameHeight + 1.65;
  const mast = new THREE.Mesh(new THREE.BoxGeometry(0.24, mastH, 0.24), craneYellow);
  mast.position.set(1.28, mastH * 0.5 + 0.14, -1.15);
  group.add(mast);

  const boomPivot = new THREE.Group();
  boomPivot.position.set(1.28, mastH + 0.14, -1.15);

  const cab = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.38, 0.38),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.6 }),
  );
  cab.position.set(-0.22, 0.05, 0.16);
  boomPivot.add(cab);

  const jib = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 0.2), craneYellow);
  jib.position.set(-0.75, 0.12, 0);
  boomPivot.add(jib);

  const counterWeight = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.34, 0.38),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.3 }),
  );
  counterWeight.position.set(0.85, 0.08, 0);
  boomPivot.add(counterWeight);

  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.15, 6), steelMat);
  cable.position.set(-1.75, -0.5, 0);
  boomPivot.add(cable);

  const hookBlock = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.26), fenceMat);
  hookBlock.position.set(-1.75, -1.08, 0);
  boomPivot.add(hookBlock);

  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xff3b30,
    emissive: 0xff3b30,
    emissiveIntensity: 1.6,
  });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), beaconMat);
  beacon.position.set(0, 0.38, 0);
  boomPivot.add(beacon);
  refs.beaconLights!.push(beacon);

  group.add(boomPivot);
  refs.craneBoom = boomPivot;

  addShadow(group, true, true);
  return { group, refs };
}

export function createRoadModel(
  typeId: BuildingTypeId,
  rotation: number,
  textures: ProceduralTexturePack,
  hasNeighbors: { n: boolean; s: boolean; e: boolean; w: boolean },
): { group: THREE.Group; refs: AnimatedStructureRefs } {
  const group = new THREE.Group();
  const refs: AnimatedStructureRefs = { nightMaterials: [] };

  const asphaltMat = new THREE.MeshStandardMaterial({
    map: textures.asphaltMap,
    color: 0x3b4252,
    roughness: 0.85,
    metalness: 0.06,
  });
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: textures.stonePlazaMap,
    color: 0xdbe2ea,
    roughness: 0.78,
    metalness: 0.05,
  });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5, metalness: 0.05 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5, metalness: 0.1 });

  if (typeId === 'monorail') {
    const railMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.55 });
    const glowStrip = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.8,
    });
    refs.nightMaterials.push(glowStrip);

    const footing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.2, 0.95), sidewalkMat);
    footing.position.y = 0.1;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.85, 12), sidewalkMat);
    pillar.position.y = 0.98;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.24, 0.98), railMat);
    cap.position.y = 1.92;
    group.add(footing, pillar, cap);

    const anyN = hasNeighbors.n || hasNeighbors.s || hasNeighbors.e || hasNeighbors.w;
    const n = anyN ? hasNeighbors.n : true;
    const s = anyN ? hasNeighbors.s : true;
    const e = anyN ? hasNeighbors.e : false;
    const w = anyN ? hasNeighbors.w : false;

    if (n || s) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.28, TILE_SIZE), railMat);
      beam.position.y = 2.08;
      const neon = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.06, TILE_SIZE), glowStrip);
      neon.position.y = 2.02;
      group.add(beam, neon);
    }
    if (e || w) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE, 0.28, 0.76), railMat);
      beam.position.y = 2.08;
      const neon = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE, 0.06, 0.8), glowStrip);
      neon.position.y = 2.02;
      group.add(beam, neon);
    }

    addShadow(group, true, true);
    return { group, refs };
  }

  if (typeId === 'bridge') {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE, 0.28, TILE_SIZE * 0.8), asphaltMat);
    deck.position.y = 0.68;
    group.add(deck);

    const railMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.75 });
    const rail1 = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE, 0.24, 0.1), railMat);
    rail1.position.set(0, 0.92, TILE_SIZE * 0.37);
    const rail2 = rail1.clone();
    rail2.position.z = -TILE_SIZE * 0.37;
    group.add(rail1, rail2);

    const pylonMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.32, metalness: 0.62 });
    [-1.4, 1.4].forEach((px) => {
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.5, 0.22), pylonMat);
      p1.position.set(px, 1.25, TILE_SIZE * 0.37);
      const p2 = p1.clone();
      p2.position.z = -TILE_SIZE * 0.37;
      group.add(p1, p2);
    });

    const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.48, 1.25, 10), sidewalkMat);
    pier.position.set(0, 0.1, 0);
    group.add(pier);

    const line = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE * 0.84, 0.03, 0.1), yellowMat);
    line.position.y = 0.83;
    group.add(line);

    group.rotation.y = (rotation * Math.PI) / 2;
    addShadow(group, true, true);
    return { group, refs };
  }

  if (typeId === 'tunnel') {
    const roadBase = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE, 0.14, TILE_SIZE * 0.74), asphaltMat);
    roadBase.position.y = 0.08;
    group.add(roadBase);

    const archMat = new THREE.MeshStandardMaterial({
      map: textures.mountainRockMap,
      color: 0x64748b,
      roughness: 0.85,
      metalness: 0.08,
    });
    const wallL = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE * 0.95, 1.38, 0.36), archMat);
    wallL.position.set(0, 0.69, TILE_SIZE * 0.36);
    const wallR = wallL.clone();
    wallR.position.z = -TILE_SIZE * 0.36;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE * 0.95, 0.42, TILE_SIZE * 0.94), archMat);
    roof.position.set(0, 1.48, 0);
    group.add(wallL, wallR, roof);

    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfbbf24,
      emissiveIntensity: 1.1,
    });
    const strip = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE * 0.85, 0.08, 0.18), glowMat);
    strip.position.set(0, 1.24, 0);
    group.add(strip);
    refs.nightMaterials.push(glowMat);

    group.rotation.y = (rotation * Math.PI) / 2;
    addShadow(group, true, true);
    return { group, refs };
  }

  if (typeId === 'parking') {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE * 0.96, 0.12, TILE_SIZE * 0.96), asphaltMat);
    pad.position.y = 0.06;
    group.add(pad);

    for (let i = -1; i <= 1; i++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 1.1), stripeMat);
      s.position.set(i * 0.9, 0.13, -1.0);
      group.add(s);
      const s2 = s.clone();
      s2.position.z = 1.0;
      group.add(s2);
    }

    const booth = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.68, 0.85),
      new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.4, metalness: 0.3 }),
    );
    booth.position.set(-1.25, 0.44, 0);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.1, 1.05), sidewalkMat);
    roof.position.set(-1.25, 0.8, 0);
    group.add(booth, roof);
    group.rotation.y = (rotation * Math.PI) / 2;
    addShadow(group, true, true);
    return { group, refs };
  }

  // Standard roads with granite curbed sidewalks + crosswalks + realistic streetlamps
  const roadWidth =
    typeId === 'highway' ? TILE_SIZE * 0.82 : typeId === 'avenue' ? TILE_SIZE * 0.72 : TILE_SIZE * 0.56;
  const swBase = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE, 0.09, TILE_SIZE), sidewalkMat);
  swBase.position.y = 0.045;
  group.add(swBase);

  const center = new THREE.Mesh(new THREE.BoxGeometry(roadWidth, 0.11, roadWidth), asphaltMat);
  center.position.y = 0.058;
  group.add(center);

  const armLen = (TILE_SIZE - roadWidth) * 0.5 + 0.06;
  const armOffset = roadWidth * 0.5 + armLen * 0.5 - 0.02;

  const anyNeighbor = hasNeighbors.n || hasNeighbors.s || hasNeighbors.e || hasNeighbors.w;
  const n = anyNeighbor ? hasNeighbors.n : true;
  const s = anyNeighbor ? hasNeighbors.s : true;
  const e = anyNeighbor ? hasNeighbors.e : false;
  const w = anyNeighbor ? hasNeighbors.w : false;
  const connCount = Number(n) + Number(s) + Number(e) + Number(w);

  const addCrosswalk = (x: number, z: number, vertical: boolean) => {
    for (let k = -2; k <= 2; k++) {
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(vertical ? 0.16 : 0.42, 0.02, vertical ? 0.42 : 0.16),
        stripeMat,
      );
      bar.position.set(x + (vertical ? k * 0.34 : 0), 0.118, z + (vertical ? 0 : k * 0.34));
      group.add(bar);
    }
  };

  if (n) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(roadWidth, 0.11, armLen), asphaltMat);
    arm.position.set(0, 0.058, -armOffset);
    group.add(arm);
    const mark = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.02, TILE_SIZE * 0.28),
      typeId === 'highway' || typeId === 'avenue' ? yellowMat : stripeMat,
    );
    mark.position.set(0, 0.116, -TILE_SIZE * 0.32);
    group.add(mark);
    if (connCount >= 3) addCrosswalk(0, -roadWidth * 0.54, true);
  }
  if (s) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(roadWidth, 0.11, armLen), asphaltMat);
    arm.position.set(0, 0.058, armOffset);
    group.add(arm);
    const mark = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.02, TILE_SIZE * 0.28),
      typeId === 'highway' || typeId === 'avenue' ? yellowMat : stripeMat,
    );
    mark.position.set(0, 0.116, TILE_SIZE * 0.32);
    group.add(mark);
    if (connCount >= 3) addCrosswalk(0, roadWidth * 0.54, true);
  }
  if (e) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(armLen, 0.11, roadWidth), asphaltMat);
    arm.position.set(armOffset, 0.058, 0);
    group.add(arm);
    const mark = new THREE.Mesh(
      new THREE.BoxGeometry(TILE_SIZE * 0.28, 0.02, 0.1),
      typeId === 'highway' || typeId === 'avenue' ? yellowMat : stripeMat,
    );
    mark.position.set(TILE_SIZE * 0.32, 0.116, 0);
    group.add(mark);
    if (connCount >= 3) addCrosswalk(roadWidth * 0.54, 0, false);
  }
  if (w) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(armLen, 0.11, roadWidth), asphaltMat);
    arm.position.set(-armOffset, 0.058, 0);
    group.add(arm);
    const mark = new THREE.Mesh(
      new THREE.BoxGeometry(TILE_SIZE * 0.28, 0.02, 0.1),
      typeId === 'highway' || typeId === 'avenue' ? yellowMat : stripeMat,
    );
    mark.position.set(-TILE_SIZE * 0.32, 0.116, 0);
    group.add(mark);
    if (connCount >= 3) addCrosswalk(-roadWidth * 0.54, 0, false);
  }

  const lampPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.055, 0.92, 8),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.75 }),
  );
  lampPole.position.set(TILE_SIZE * 0.42, 0.48, TILE_SIZE * 0.42);
  group.add(lampPole);

  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfde047,
    emissiveIntensity: 0.15,
  });
  const lampHead = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 0.12), lampBulbMat);
  lampHead.position.set(TILE_SIZE * 0.36, 0.94, TILE_SIZE * 0.42);
  group.add(lampHead);
  refs.nightMaterials.push(lampBulbMat);

  if (connCount >= 3) {
    const signalMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 1.2,
    });
    const signalBox = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.32, 0.15), signalMat);
    signalBox.position.set(-TILE_SIZE * 0.39, 0.86, -TILE_SIZE * 0.39);
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.045, 0.82, 8),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.4 }),
    );
    post.position.set(-TILE_SIZE * 0.39, 0.44, -TILE_SIZE * 0.39);
    group.add(post, signalBox);
    refs.trafficSignal = signalMat;
  } else if (typeId === 'avenue') {
    const t1 = createRealisticTree(0.58, 0x2e7d32);
    t1.position.set(-TILE_SIZE * 0.42, 0.09, -TILE_SIZE * 0.42);
    group.add(t1);
  }

  addShadow(group, false, true);
  return { group, refs };
}

export function createBuildingModel(
  structure: PlacedStructure,
  textures: ProceduralTexturePack,
): { group: THREE.Group; refs: AnimatedStructureRefs } {
  const { typeId, level } = structure;
  const group = new THREE.Group();
  const refs: AnimatedStructureRefs = { nightMaterials: [], beaconLights: [], windTurbines: [] };

  addContactShadow(group, textures);

  const glassMat = new THREE.MeshPhysicalMaterial({
    map: textures.glassFacadeMap,
    emissiveMap: textures.glassFacadeEmissive,
    roughnessMap: textures.glassRoughnessMap,
    emissive: new THREE.Color(0xfff1c9),
    emissiveIntensity: 0.0,
    roughness: 0.25,
    metalness: 0.65,
    clearcoat: 0.85,
    clearcoatRoughness: 0.15,
  });
  const resMat = new THREE.MeshStandardMaterial({
    map: textures.residentialWallMap,
    emissiveMap: textures.residentialEmissive,
    emissive: new THREE.Color(0xffe09a),
    emissiveIntensity: 0.0,
    roughness: 0.76,
    metalness: 0.06,
  });
  const brickMat = new THREE.MeshStandardMaterial({
    map: textures.brickWallMap,
    roughness: 0.85,
    metalness: 0.04,
  });
  refs.nightMaterials.push(glassMat, resMat);

  const concreteMat = new THREE.MeshStandardMaterial({
    map: textures.stonePlazaMap,
    color: 0xd1d5db,
    roughness: 0.8,
    metalness: 0.05,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.32, metalness: 0.82 });
  const goldTrimMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.22, metalness: 0.88 });

  const isGreenPlot = typeId === 'park' || typeId === 'house' || typeId === 'villa';
  const pad = createPavedBase(
    isGreenPlot ? 0x629e4c : 0xa3b0bf,
    0.1,
    isGreenPlot ? textures.grassMap : textures.stonePlazaMap,
  );
  group.add(pad);

  const addRooftopHVAC = (topY: number, width: number) => {
    const unit1 = new THREE.Mesh(new THREE.BoxGeometry(width * 0.24, 0.22, width * 0.24), darkMetalMat);
    unit1.position.set(-width * 0.22, topY + 0.11, -width * 0.2);
    const unit2 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.24, 10), concreteMat);
    unit2.position.set(width * 0.22, topY + 0.12, width * 0.2);
    group.add(unit1, unit2);
  };

  const addSkyscraperCrown = (topY: number, width: number, withHelipad: boolean) => {
    const crown = new THREE.Mesh(new THREE.BoxGeometry(width * 0.78, 0.42, width * 0.78), darkMetalMat);
    crown.position.y = topY + 0.21;
    group.add(crown);

    const parapet = new THREE.Mesh(new THREE.BoxGeometry(width * 0.92, 0.14, width * 0.92), concreteMat);
    parapet.position.y = topY + 0.07;
    group.add(parapet);

    if (withHelipad) {
      const heliDeck = new THREE.Mesh(
        new THREE.CylinderGeometry(width * 0.32, width * 0.34, 0.12, 18),
        new THREE.MeshStandardMaterial({ map: textures.helipadMap, roughness: 0.6, metalness: 0.15 }),
      );
      heliDeck.position.y = topY + 0.48;
      group.add(heliDeck);
    } else {
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.11, 1.45, 10), darkMetalMat);
      spire.position.y = topY + 1.1;
      group.add(spire);
      const beaconMat = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xef4444,
        emissiveIntensity: 1.5,
      });
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), beaconMat);
      tip.position.y = topY + 1.82;
      group.add(tip);
      refs.beaconLights!.push(tip);
    }
  };

  // === RESIDENTIAL ===
  if (typeId === 'twin_towers') {
    const podium = new THREE.Mesh(new THREE.BoxGeometry(3.45, 1.05, 3.25), concreteMat);
    podium.position.y = 0.62;
    group.add(podium);

    // Entrance glass canopy
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 0.65), darkMetalMat);
    canopy.position.set(0, 0.75, 1.75);
    group.add(canopy);

    const h = 4.6 + level * 0.85;
    [-0.9, 0.9].forEach((tx) => {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(1.18, h, 1.48), glassMat);
      tower.position.set(tx, 1.14 + h * 0.5, 0);
      group.add(tower);
      // Structural corner mullions
      [-0.58, 0.58].forEach((mx) => {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.09, h + 0.1, 1.54), darkMetalMat);
        rib.position.set(tx + mx, 1.14 + h * 0.5, 0);
        group.add(rib);
      });
      addSkyscraperCrown(1.14 + h, 1.18, tx > 0);
    });

    const skybridge = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.55, 0.9), glassMat);
    skybridge.position.set(0, 1.14 + h * 0.65, 0);
    group.add(skybridge);
  } else if (typeId === 'house' || typeId === 'villa' || typeId === 'apartment' || typeId === 'res_skyscraper') {
    const baseLevelOffset =
      typeId === 'house' ? 0 : typeId === 'villa' ? 1 : typeId === 'apartment' ? 2 : 3;
    const visualTier = Math.min(5, level + Math.floor(baseLevelOffset * 0.6));

    if (visualTier === 1) {
      // Realistic family home with brick lower wall, pitched tiled roof, front porch columns & garage driveway
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.95, 1.1, 1.75), brickMat);
      body.position.set(-0.2, 0.65, -0.1);
      group.add(body);

      const garage = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.85, 1.15),
        new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.75 }),
      );
      garage.position.set(0.95, 0.52, 0.1);
      group.add(garage);

      const garageDoor = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.62, 0.06),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5 }),
      );
      garageDoor.position.set(0.95, 0.42, 0.68);
      group.add(garageDoor);

      const driveway = new THREE.Mesh(
        new THREE.BoxGeometry(0.82, 0.04, 1.05),
        new THREE.MeshStandardMaterial({ map: textures.asphaltMap, color: 0x475569, roughness: 0.85 }),
      );
      driveway.position.set(0.95, 0.12, 1.25);
      group.add(driveway);

      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(1.62, 0.88, 4),
        new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.75 }),
      );
      roof.position.set(-0.2, 1.62, -0.1);
      roof.rotation.y = Math.PI / 4;
      group.add(roof);

      const porchRoof = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.08, 0.55),
        new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.7 }),
      );
      porchRoof.position.set(-0.2, 0.92, 0.95);
      group.add(porchRoof);

      [-0.6, 0.2].forEach((px) => {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 8), concreteMat);
        col.position.set(px, 0.5, 1.15);
        group.add(col);
      });

      const winMat = new THREE.MeshStandardMaterial({
        color: 0x93c5fd,
        emissive: 0xffdf8e,
        emissiveIntensity: 0.0,
        roughness: 0.18,
        metalness: 0.55,
      });
      refs.nightMaterials.push(winMat);
      [-0.75, 0.35].forEach((wx) => {
        const w = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.06), winMat);
        w.position.set(wx, 0.72, 0.79);
        group.add(w);
      });

      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.24), brickMat);
      chimney.position.set(-0.75, 1.75, -0.45);
      group.add(chimney);

      const tree = createRealisticTree(0.9, 0x2e8b57);
      tree.position.set(-1.38, 0.1, 1.05);
      group.add(tree);
    } else if (visualTier === 2) {
      // Luxury modern cantilevered villa with stone terrace, pool, glass railings & palm trees
      const main = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.38, 1.88), resMat);
      main.position.set(-0.22, 0.79, -0.25);
      group.add(main);

      const upper = new THREE.Mesh(
        new THREE.BoxGeometry(1.62, 1.02, 1.48),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.62, metalness: 0.1 }),
      );
      upper.position.set(-0.38, 1.98, -0.35);
      group.add(upper);

      const glassBalcony = new THREE.Mesh(
        new THREE.BoxGeometry(1.66, 0.22, 0.06),
        new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, roughness: 0.1, transparent: true, opacity: 0.55 }),
      );
      glassBalcony.position.set(-0.38, 1.56, 0.65);
      group.add(glassBalcony);

      const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.12, 1.62), darkMetalMat);
      roofTrim.position.set(-0.38, 2.52, -0.35);
      group.add(roofTrim);

      const poolRim = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.1, 1.05), concreteMat);
      poolRim.position.set(0.85, 0.14, 1.02);
      const pool = new THREE.Mesh(
        new THREE.BoxGeometry(1.25, 0.12, 0.85),
        new THREE.MeshPhysicalMaterial({ color: 0x06b6d4, roughness: 0.08, clearcoat: 0.9 }),
      );
      pool.position.set(0.85, 0.15, 1.02);
      group.add(poolRim, pool);

      const tree = createRealisticTree(1.0, 0x16a34a, true);
      tree.position.set(-1.42, 0.1, 1.15);
      group.add(tree);
    } else if (visualTier === 3) {
      // Mid-rise apartment with protruding 3D balconies, entrance awning & rooftop HVAC
      const podium = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.85, 3.05), concreteMat);
      podium.position.y = 0.52;
      group.add(podium);

      const bodyH = 2.5 + level * 0.45;
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.35, bodyH, 2.35), resMat);
      body.position.y = 0.95 + bodyH * 0.5;
      group.add(body);

      for (let b = 0; b < 3; b++) {
        const y = 1.45 + b * (bodyH * 0.28);
        const band = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.12, 2.58), concreteMat);
        band.position.y = y;
        group.add(band);

        // Protruding balconies on front & back
        [-0.55, 0.55].forEach((bx) => {
          const bal = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.2, 0.35), darkMetalMat);
          bal.position.set(bx, y + 0.12, 1.25);
          group.add(bal);
        });
      }

      const roofGarden = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 0.14, 1.9),
        new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.85 }),
      );
      roofGarden.position.y = 0.95 + bodyH + 0.07;
      group.add(roofGarden);
      addRooftopHVAC(0.95 + bodyH + 0.14, 1.8);
    } else if (visualTier === 4) {
      const podium = new THREE.Mesh(new THREE.BoxGeometry(3.25, 1.05, 3.25), darkMetalMat);
      podium.position.y = 0.62;
      group.add(podium);

      const lowerH = 3.3 + level * 0.4;
      const lower = new THREE.Mesh(new THREE.BoxGeometry(2.52, lowerH, 2.52), glassMat);
      lower.position.y = 1.15 + lowerH * 0.5;
      group.add(lower);

      const upperH = 2.1 + level * 0.35;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(1.88, upperH, 1.88), resMat);
      upper.position.y = 1.15 + lowerH + upperH * 0.5;
      group.add(upper);

      addSkyscraperCrown(1.15 + lowerH + upperH, 1.88, false);
    } else {
      const podium = new THREE.Mesh(new THREE.BoxGeometry(3.35, 1.1, 3.35), concreteMat);
      podium.position.y = 0.65;
      group.add(podium);

      const shaftH = 5.5 + level * 0.78;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.28, 1.56, shaftH, 16), glassMat);
      shaft.position.y = 1.2 + shaftH * 0.5;
      group.add(shaft);

      for (let i = 0; i < 4; i++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, shaftH + 0.3, 3.08), darkMetalMat);
        fin.position.y = 1.2 + shaftH * 0.5;
        fin.rotation.y = (i * Math.PI) / 4;
        group.add(fin);
      }

      const greenTerrace = new THREE.Mesh(
        new THREE.CylinderGeometry(1.42, 1.42, 0.2, 16),
        new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.85 }),
      );
      greenTerrace.position.y = 1.2 + shaftH + 0.08;
      group.add(greenTerrace);

      addSkyscraperCrown(1.2 + shaftH + 0.15, 2.5, true);
    }
  }

  // === COMMERCIAL ===
  else if (typeId === 'grand_mall') {
    const hall = new THREE.Mesh(new THREE.BoxGeometry(3.5, 1.4 + level * 0.3, 3.2), glassMat);
    hall.position.y = 0.8 + level * 0.15;
    group.add(hall);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1.22, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        roughness: 0.1,
        metalness: 0.4,
        clearcoat: 1,
        transparent: true,
        opacity: 0.82,
      }),
    );
    dome.position.y = 1.5 + level * 0.3;
    group.add(dome);

    const neonMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xf43f5e,
      emissiveIntensity: 0.9,
    });
    const neonSign = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.28, 0.18), neonMat);
    neonSign.position.set(0, 1.45, 1.64);
    group.add(neonSign);
    refs.nightMaterials.push(neonMat);
  } else if (typeId === 'cafe' || typeId === 'market' || typeId === 'hotel') {
    const hScale = 0.8 + level * 0.55;
    if (typeId === 'cafe' && level <= 2) {
      const shop = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.3 * hScale, 2.2), brickMat);
      shop.position.y = 0.1 + 0.65 * hScale;
      group.add(shop);

      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(2.5, 0.22, 0.78),
        new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.65 }),
      );
      awning.position.set(0, 0.95, 1.28);
      awning.rotation.x = 0.25;
      group.add(awning);

      [-0.75, 0.75].forEach((tx) => {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 6), darkMetalMat);
        pole.position.set(tx, 0.48, 1.45);
        const umb = new THREE.Mesh(
          new THREE.ConeGeometry(0.42, 0.25, 10),
          new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.65 }),
        );
        umb.position.set(tx, 0.88, 1.45);
        group.add(pole, umb);
      });
    } else {
      const podium = new THREE.Mesh(
        new THREE.BoxGeometry(3.25, 1.05, 3.25),
        new THREE.MeshStandardMaterial({
          color: typeId === 'hotel' ? 0xd97706 : 0xe2e8f0,
          roughness: 0.35,
          metalness: 0.45,
        }),
      );
      podium.position.y = 0.62;
      group.add(podium);

      const towerH = (typeId === 'hotel' ? 3.2 : 2.2) + level * 0.85;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(2.38, towerH, 2.38), glassMat);
      tower.position.y = 1.15 + towerH * 0.5;
      group.add(tower);

      const signColor = typeId === 'hotel' ? 0xf59e0b : 0x0ea5e9;
      const signBand = new THREE.Mesh(
        new THREE.BoxGeometry(2.5, 0.28, 2.5),
        new THREE.MeshStandardMaterial({ color: signColor, emissive: signColor, emissiveIntensity: 0.45 }),
      );
      signBand.position.y = 1.15 + towerH - 0.35;
      group.add(signBand);
      refs.nightMaterials.push(signBand.material as THREE.MeshStandardMaterial);

      if (level >= 4) {
        addSkyscraperCrown(1.15 + towerH, 2.35, typeId === 'hotel');
      } else {
        addRooftopHVAC(1.15 + towerH, 2.2);
      }
    }
  }

  // === INDUSTRIAL & SEAPORT ===
  else if (typeId === 'seaport') {
    const dock = new THREE.Mesh(new THREE.BoxGeometry(3.75, 0.44, 3.55), concreteMat);
    dock.position.y = 0.32;
    group.add(dock);

    const cColors = [0xef4444, 0x3b82f6, 0xf59e0b, 0x10b981];
    for (let i = 0; i < 4; i++) {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.48, 0.48),
        new THREE.MeshStandardMaterial({ color: cColors[i], roughness: 0.5 }),
      );
      box.position.set(-0.9 + (i % 2) * 1.1, 0.78 + Math.floor(i / 2) * 0.48, -0.8);
      group.add(box);
    }

    const craneMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.65 });
    const leg1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.3, 0.18), craneMat);
    leg1.position.set(-1.1, 1.65, 0.9);
    const leg2 = leg1.clone();
    leg2.position.x = 1.1;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.24, 0.62), craneMat);
    beam.position.set(0, 2.8, 0.9);
    group.add(leg1, leg2, beam);
  } else if (typeId === 'factory_light' || typeId === 'factory_tech') {
    const hallMat =
      typeId === 'factory_tech'
        ? new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.55 })
        : brickMat;
    const h = 1.25 + level * 0.42;
    const hall = new THREE.Mesh(new THREE.BoxGeometry(3.1, h, 2.5), hallMat);
    hall.position.set(0, 0.1 + h * 0.5, 0.2);
    group.add(hall);

    for (let i = -1; i <= 1; i++) {
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.35, 2.3),
        typeId === 'factory_tech'
          ? new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.18, metalness: 0.75 })
          : darkMetalMat,
      );
      roof.position.set(i * 0.95, 0.1 + h + 0.16, 0.2);
      group.add(roof);
    }

    const stackCount = level >= 3 ? 2 : 1;
    for (let s = 0; s < stackCount; s++) {
      const stack = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.28, 1.65 + level * 0.35, 12),
        darkMetalMat,
      );
      stack.position.set(-0.9 + s * 0.85, 0.92 + level * 0.18, -0.95);
      group.add(stack);
    }
  }

  // === SERVICES & INFRASTRUCTURE ===
  else if (typeId === 'wind_farm') {
    [-0.9, 0.9].forEach((wx, idx) => {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.075, 0.15, 2.95 + level * 0.3, 12),
        concreteMat,
      );
      pole.position.set(wx, 1.52 + level * 0.15, idx === 0 ? -0.6 : 0.6);
      group.add(pole);

      const nacelle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.46), concreteMat);
      nacelle.position.set(wx, 2.98 + level * 0.3, (idx === 0 ? -0.6 : 0.6) - 0.05);
      group.add(nacelle);

      const rotor = new THREE.Group();
      rotor.position.set(wx, 2.98 + level * 0.3, (idx === 0 ? -0.6 : 0.6) + 0.2);
      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.18, 0.04), concreteMat);
        blade.position.y = 0.58;
        const arm = new THREE.Group();
        arm.rotation.z = (b * Math.PI * 2) / 3;
        arm.add(blade);
        rotor.add(arm);
      }
      group.add(rotor);
      refs.windTurbines!.push(rotor);
    });
  } else if (typeId === 'power' || typeId === 'solar_nexus') {
    if (typeId === 'solar_nexus') {
      const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.65, 3.2), concreteMat);
      base.position.y = 0.42;
      group.add(base);

      const panelMat = new THREE.MeshPhysicalMaterial({
        color: 0x0369a1,
        roughness: 0.12,
        metalness: 0.8,
        clearcoat: 0.8,
      });
      [-0.85, 0.85].forEach((px) => {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 2.4), panelMat);
        panel.position.set(px, 0.95, 0);
        panel.rotation.x = 0.28;
        group.add(panel);
      });

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 2.6, 10), concreteMat);
      pole.position.set(0, 1.7, -1.0);
      group.add(pole);

      const rotor = new THREE.Group();
      rotor.position.set(0, 2.95, -0.88);
      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.05, 0.04), concreteMat);
        blade.position.y = 0.52;
        const arm = new THREE.Group();
        arm.rotation.z = (b * Math.PI * 2) / 3;
        arm.add(blade);
        rotor.add(arm);
      }
      group.add(rotor);
      refs.windTurbines!.push(rotor);
    } else {
      const turbineHall = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.15, 1.6), darkMetalMat);
      turbineHall.position.set(0, 0.68, 0.75);
      group.add(turbineHall);

      const points = [
        new THREE.Vector2(0.56, 0),
        new THREE.Vector2(0.42, 0.9),
        new THREE.Vector2(0.36, 1.6),
        new THREE.Vector2(0.46, 2.15 + level * 0.25),
      ];
      const towerGeo = new THREE.LatheGeometry(points, 20);
      [-0.85, 0.85].forEach((tx) => {
        const tower = new THREE.Mesh(towerGeo, concreteMat);
        tower.position.set(tx, 0.1, -0.75);
        group.add(tower);
      });
    }
  } else if (typeId === 'water_plant' || typeId === 'sewage') {
    const mainBldg = new THREE.Mesh(
      new THREE.BoxGeometry(2.9, 0.95 + level * 0.2, 1.3),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55, metalness: 0.2 }),
    );
    mainBldg.position.set(0, 0.58, -0.95);
    group.add(mainBldg);

    const waterMat = new THREE.MeshPhysicalMaterial({
      color: typeId === 'water_plant' ? 0x06b6d4 : 0x14b8a6,
      roughness: 0.08,
      clearcoat: 0.9,
    });
    [-0.85, 0.85].forEach((bx) => {
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.8, 0.42, 22), concreteMat);
      rim.position.set(bx, 0.31, 0.75);
      group.add(rim);

      const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.44, 22), waterMat);
      basin.position.set(bx, 0.32, 0.75);
      group.add(basin);
    });
  } else if (typeId === 'waste') {
    const depot = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 1.15, 2.1),
      new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.65, metalness: 0.2 }),
    );
    depot.position.set(0, 0.68, -0.35);
    group.add(depot);
    [-0.9, 0, 0.9].forEach((bx, idx) => {
      const bin = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.48, 0.85),
        new THREE.MeshStandardMaterial({ color: [0x22c55e, 0x3b82f6, 0xf59e0b][idx], roughness: 0.5 }),
      );
      bin.position.set(bx, 0.34, 1.15);
      group.add(bin);
    });
  } else if (typeId === 'internet') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 2.2), darkMetalMat);
    base.position.y = 0.5;
    group.add(base);

    const mastH = 2.8 + level * 0.65;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.38, mastH, 12), concreteMat);
    mast.position.y = 0.9 + mastH * 0.5;
    group.add(mast);

    const dish = new THREE.Mesh(
      new THREE.SphereGeometry(0.58, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.45),
      new THREE.MeshStandardMaterial({
        color: 0x6366f1,
        roughness: 0.22,
        metalness: 0.75,
        side: THREE.DoubleSide,
      }),
    );
    dish.position.y = 0.9 + mastH + 0.15;
    dish.rotation.x = Math.PI * 0.35;
    group.add(dish);
    refs.radarDish = dish;
  } else if (typeId === 'police' || typeId === 'fire' || typeId === 'hospital') {
    const colorMap: Record<string, number> = {
      police: 0x1d4ed8,
      fire: 0xdc2626,
      hospital: 0xf8fafc,
    };
    const accent = typeId === 'police' ? 0x3b82f6 : typeId === 'fire' ? 0xef4444 : 0xe11d48;
    const h = (typeId === 'hospital' ? 2.15 : 1.38) + level * 0.55;

    const main = new THREE.Mesh(
      new THREE.BoxGeometry(3.05, h, 2.65),
      new THREE.MeshStandardMaterial({ color: colorMap[typeId], roughness: 0.45, metalness: 0.2 }),
    );
    main.position.y = 0.1 + h * 0.5;
    group.add(main);

    const band = new THREE.Mesh(
      new THREE.BoxGeometry(3.12, 0.24, 2.72),
      new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.45 }),
    );
    band.position.y = 0.1 + h - 0.25;
    group.add(band);
    refs.nightMaterials.push(band.material as THREE.MeshStandardMaterial);

    if (typeId === 'hospital') {
      const heli = new THREE.Mesh(
        new THREE.CylinderGeometry(0.75, 0.78, 0.12, 20),
        new THREE.MeshStandardMaterial({ map: textures.helipadMap, roughness: 0.6 }),
      );
      heli.position.y = 0.1 + h + 0.08;
      group.add(heli);
    } else {
      const siren = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 12, 10),
        new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 1.6 }),
      );
      siren.position.y = 0.1 + h + 0.2;
      group.add(siren);
      refs.beaconLights!.push(siren);
    }
  } else if (typeId === 'school') {
    const campus = new THREE.Mesh(new THREE.BoxGeometry(3.1, 1.2 + level * 0.4, 2.2), resMat);
    campus.position.y = 0.7 + level * 0.2;
    group.add(campus);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.78, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshStandardMaterial({ color: 0x7c3aed, roughness: 0.3, metalness: 0.5 }),
    );
    dome.position.y = 1.3 + level * 0.4;
    group.add(dome);

    const tree = createRealisticTree(0.9, 0x22c55e);
    tree.position.set(1.3, 0.1, 1.35);
    group.add(tree);
  } else if (typeId === 'transit') {
    const hall = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.6, 1.4 + level * 0.3, 16, 1, false, 0, Math.PI),
      new THREE.MeshPhysicalMaterial({ color: 0x0284c7, roughness: 0.18, metalness: 0.5, clearcoat: 0.8 }),
    );
    hall.rotation.z = Math.PI / 2;
    hall.rotation.y = Math.PI / 2;
    hall.position.y = 0.12;
    group.add(hall);

    const platform = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.18, 1.8), concreteMat);
    platform.position.y = 0.19;
    group.add(platform);
  } else if (typeId === 'heliport') {
    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(1.35, 1.45, 0.28, 24),
      new THREE.MeshStandardMaterial({ map: textures.helipadMap, roughness: 0.55 }),
    );
    deck.position.set(0.3, 0.24, 0.2);
    group.add(deck);

    const control = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.2 + level * 0.2, 1.1), glassMat);
    control.position.set(-1.15, 0.7 + level * 0.1, -1.05);
    group.add(control);
  } else if (typeId === 'airport') {
    const runway = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.14, 1.5),
      new THREE.MeshStandardMaterial({ map: textures.asphaltMap, color: 0x1e293b, roughness: 0.78 }),
    );
    runway.position.set(0, 0.12, 1.0);
    group.add(runway);

    const terminal = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.1 + level * 0.3, 1.3), glassMat);
    terminal.position.set(0, 0.65 + level * 0.15, -1.0);
    group.add(terminal);

    const towerShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.32, 2.4 + level * 0.4, 14),
      concreteMat,
    );
    towerShaft.position.set(1.35, 1.3 + level * 0.2, -1.1);
    group.add(towerShaft);

    const cab = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.38, 0.52, 14), glassMat);
    cab.position.set(1.35, 2.65 + level * 0.4, -1.1);
    group.add(cab);

    const fuselage = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 1.4, 12),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.4 }),
    );
    fuselage.rotation.z = Math.PI / 2;
    fuselage.position.set(-0.6, 0.38, 1.0);
    group.add(fuselage);

    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.04, 1.35),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35, metalness: 0.5 }),
    );
    wing.position.set(-0.55, 0.36, 1.0);
    group.add(wing);
  }

  // === PARKS & LANDMARKS ===
  else if (typeId === 'park') {
    const path = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 0.65), concreteMat);
    path.position.y = 0.07;
    const path2 = path.clone();
    path2.rotation.y = Math.PI / 2;
    group.add(path, path2);

    const fountainRim = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.8, 0.28, 20), concreteMat);
    fountainRim.position.y = 0.24;
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(0.6, 0.6, 0.3, 20),
      new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, roughness: 0.08, clearcoat: 0.9 }),
    );
    water.position.y = 0.25;
    group.add(fountainRim, water);

    const jet = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.85, 10),
      new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.8, roughness: 0.1 }),
    );
    jet.position.y = 0.68;
    group.add(jet);
    refs.fountainJet = jet;

    [
      [-1.25, -1.25],
      [1.25, -1.25],
      [-1.25, 1.25],
      [1.25, 1.25],
    ].forEach(([tx, tz], idx) => {
      const tree = createRealisticTree(0.9 + level * 0.08, idx % 2 === 0 ? 0x22c55e : 0x15803d);
      tree.position.set(tx, 0.1, tz);
      group.add(tree);
    });
  } else if (typeId === 'ferris_wheel') {
    const supportMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.32, metalness: 0.65 });
    const leg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 2.6, 10), supportMat);
    leg1.position.set(-0.55, 1.25, 0.55);
    leg1.rotation.z = -0.25;
    const leg2 = leg1.clone();
    leg2.position.x = 0.55;
    leg2.rotation.z = 0.25;
    const leg3 = leg1.clone();
    leg3.position.z = -0.55;
    const leg4 = leg2.clone();
    leg4.position.z = -0.55;
    group.add(leg1, leg2, leg3, leg4);

    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(0, 2.35, 0);

    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xec4899,
      emissive: 0xec4899,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      metalness: 0.6,
    });
    refs.nightMaterials.push(rimMat);

    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.07, 10, 32), rimMat);
    ring1.position.z = 0.24;
    const ring2 = ring1.clone();
    ring2.position.z = -0.24;
    wheelGroup.add(ring1, ring2);

    const podColors = [0x38bdf8, 0xfacc15, 0x22c55e, 0xf43f5e, 0xa855f7, 0xf97316];
    for (let i = 0; i < 10; i++) {
      const ang = (i * Math.PI * 2) / 10;
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 2.95, 6), supportMat);
      spoke.rotation.z = ang;
      wheelGroup.add(spoke);

      const pod = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.28, 0.42),
        new THREE.MeshStandardMaterial({
          color: podColors[i % podColors.length],
          emissive: podColors[i % podColors.length],
          emissiveIntensity: 0.45,
        }),
      );
      pod.position.set(Math.cos(ang) * 1.48, Math.sin(ang) * 1.48, 0);
      wheelGroup.add(pod);
    }

    group.add(wheelGroup);
    refs.ferrisWheel = wheelGroup;
  } else if (typeId === 'stadium') {
    const pitch = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 0.16, 1.65),
      new THREE.MeshStandardMaterial({ map: textures.stadiumPitchMap, roughness: 0.85 }),
    );
    pitch.position.y = 0.18;
    group.add(pitch);

    const bowl = new THREE.Mesh(
      new THREE.TorusGeometry(1.42, 0.38, 12, 32),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.52, metalness: 0.25 }),
    );
    bowl.rotation.x = Math.PI / 2;
    bowl.scale.set(1.15, 0.9, 1.15 + level * 0.12);
    bowl.position.y = 0.44;
    group.add(bowl);

    const floodMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfef08a,
      emissiveIntensity: 0.6,
    });
    refs.nightMaterials.push(floodMat);
    [
      [-1.45, -1.25],
      [1.45, -1.25],
      [-1.45, 1.25],
      [1.45, 1.25],
    ].forEach(([lx, lz]) => {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.55, 8), darkMetalMat);
      mast.position.set(lx, 0.88, lz);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.16), floodMat);
      lamp.position.set(lx, 1.66, lz);
      group.add(mast, lamp);
    });
  } else if (typeId === 'heritage_palace') {
    const palaceBase = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 1.38 + level * 0.2, 3.0),
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.65 }),
    );
    palaceBase.position.y = 0.79 + level * 0.1;
    group.add(palaceBase);

    const centralDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.88, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
      goldTrimMat,
    );
    centralDome.position.y = 1.48 + level * 0.2;
    group.add(centralDome);

    [
      [-1.3, -1.2],
      [1.3, -1.2],
      [-1.3, 1.2],
      [1.3, 1.2],
    ].forEach(([mx, mz]) => {
      const minaret = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.18, 2.45 + level * 0.25, 12),
        concreteMat,
      );
      minaret.position.set(mx, 1.32 + level * 0.12, mz);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.45, 12), goldTrimMat);
      cap.position.set(mx, 2.64 + level * 0.25, mz);
      group.add(minaret, cap);
    });
  } else if (typeId === 'space_center') {
    const padDeck = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.46, 3.45), darkMetalMat);
    padDeck.position.y = 0.33;
    group.add(padDeck);

    const gantry = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.6 + level * 0.4, 0.55), fenceColorMat());
    gantry.position.set(-0.95, 2.1 + level * 0.2, -0.7);
    group.add(gantry);

    const rocket = new THREE.Group();
    rocket.position.set(0.25, 0.55, 0.25);
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.34, 2.85 + level * 0.35, 16),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.22, metalness: 0.4 }),
    );
    body.position.y = 1.42 + level * 0.18;
    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.78, 16),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 }),
    );
    nose.position.y = 3.2 + level * 0.35;
    [-0.38, 0.38].forEach((bx) => {
      const booster = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.85, 10), concreteMat);
      booster.position.set(bx, 0.92, 0);
      rocket.add(booster);
    });
    rocket.add(body, nose);
    group.add(rocket);
    refs.rocketMesh = rocket;
  } else if (typeId === 'empire_tower') {
    const podium = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.2, 3.4), darkMetalMat);
    podium.position.y = 0.7;
    group.add(podium);

    const tier1 = new THREE.Mesh(new THREE.BoxGeometry(2.5, 3.4 + level * 0.5, 2.5), glassMat);
    tier1.position.y = 1.3 + (3.4 + level * 0.5) * 0.5;
    group.add(tier1);

    const tier2H = 2.6 + level * 0.5;
    const tier2 = new THREE.Mesh(new THREE.BoxGeometry(1.75, tier2H, 1.75), goldTrimMat);
    tier2.position.y = 1.3 + (3.4 + level * 0.5) + tier2H * 0.5;
    group.add(tier2);

    addSkyscraperCrown(1.3 + (3.4 + level * 0.5) + tier2H, 1.72, false);
  } else if (typeId === 'luxury_resort') {
    const resortBase = new THREE.Mesh(
      new THREE.BoxGeometry(3.45, 0.25, 3.45),
      new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.85 }),
    );
    resortBase.position.y = 0.18;
    group.add(resortBase);

    const hotelWing = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 1.55 + level * 0.5, 1.2),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }),
    );
    hotelWing.position.set(0, 0.92 + level * 0.25, -0.75);
    group.add(hotelWing);

    const pool = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.12, 1.15),
      new THREE.MeshPhysicalMaterial({ color: 0x06b6d4, roughness: 0.08, clearcoat: 0.9 }),
    );
    pool.position.set(0, 0.32, 0.85);
    group.add(pool);

    [-1.35, 1.35].forEach((px) => {
      const palm = createRealisticTree(0.95, 0x16a34a, true);
      palm.position.set(px, 0.25, 1.2);
      group.add(palm);
    });
  } else if (typeId === 'military_hq') {
    // Reinforced pentagonal command citadel + tactical radar + national flagpoles
    const bunker = new THREE.Mesh(
      new THREE.CylinderGeometry(1.65, 1.85, 1.15 + level * 0.25, 6),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65, metalness: 0.35 }),
    );
    bunker.position.y = 0.68 + level * 0.12;
    group.add(bunker);

    const warGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.25, 0.45, 6),
      new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        emissive: 0xb91c1c,
        emissiveIntensity: 0.45,
        roughness: 0.2,
        metalness: 0.6,
      }),
    );
    warGlass.position.y = 1.42 + level * 0.25;
    group.add(warGlass);
    refs.nightMaterials.push(warGlass.material as THREE.MeshStandardMaterial);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 1.45, 8), darkMetalMat);
    mast.position.y = 2.25 + level * 0.25;
    group.add(mast);

    const dish = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45),
      goldTrimMat,
    );
    dish.position.y = 2.95 + level * 0.25;
    dish.rotation.x = Math.PI * 0.35;
    group.add(dish);
    refs.radarDish = dish;

    [-1.35, 1.35].forEach((fx) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.35, 6), darkMetalMat);
      pole.position.set(fx, 0.78, 1.45);
      const flag = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.26, 0.03),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 }),
      );
      flag.position.set(fx + 0.22, 1.28, 1.45);
      group.add(pole, flag);
    });
  } else if (typeId === 'barracks') {
    // Camouflage armored hangars + watchtower + 2 parked main battle tanks
    const oliveMat = new THREE.MeshStandardMaterial({ color: 0x4d5e38, roughness: 0.78, metalness: 0.2 });
    const tankMat = new THREE.MeshStandardMaterial({ color: 0x3f4d2d, roughness: 0.58, metalness: 0.45 });

    const hangar = new THREE.Mesh(new THREE.BoxGeometry(2.85, 1.05 + level * 0.2, 1.5), oliveMat);
    hangar.position.set(-0.2, 0.62 + level * 0.1, -0.75);
    group.add(hangar);

    const watchTower = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.9 + level * 0.25, 0.62), concreteMat);
    watchTower.position.set(1.4, 1.05 + level * 0.12, -1.1);
    group.add(watchTower);

    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.4 }),
    );
    beacon.position.set(1.4, 2.08 + level * 0.25, -1.1);
    group.add(beacon);
    refs.beaconLights!.push(beacon);

    // Two parked armored tanks
    [-0.75, 0.65].forEach((tx) => {
      const hull = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.32, 1.05), tankMat);
      hull.position.set(tx, 0.28, 0.9);
      const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.22, 8), tankMat);
      turret.position.set(tx, 0.52, 0.85);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.72, 6), darkMetalMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(tx, 0.54, 1.28);
      group.add(hull, turret, barrel);
    });
  } else if (typeId === 'air_base') {
    // Military runway + reinforced aircraft shelters + 2 parked stealth fighter jets
    const tarmac = new THREE.Mesh(
      new THREE.BoxGeometry(3.75, 0.14, 1.65),
      new THREE.MeshStandardMaterial({ map: textures.asphaltMap, color: 0x1e293b, roughness: 0.75 }),
    );
    tarmac.position.set(0, 0.13, 0.85);
    group.add(tarmac);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.02, 0.1),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 }),
    );
    stripe.position.set(0, 0.21, 0.85);
    group.add(stripe);

    const shelterMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.7, metalness: 0.35 });
    [-0.95, 0.45].forEach((sx) => {
      const shelter = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.72, 1.2, 12, 1, false, 0, Math.PI),
        shelterMat,
      );
      shelter.rotation.z = Math.PI / 2;
      shelter.rotation.y = Math.PI / 2;
      shelter.position.set(sx, 0.14, -1.05);
      group.add(shelter);
    });

    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.2 + level * 0.25, 0.6), darkMetalMat);
    tower.position.set(1.45, 1.2 + level * 0.12, -1.15);
    group.add(tower);

    // Parked Fighter Jets
    const jetMat = new THREE.MeshPhysicalMaterial({ color: 0x334155, roughness: 0.28, metalness: 0.75, clearcoat: 0.6 });
    [-0.85, 0.65].forEach((jx) => {
      const fBody = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.15, 6), jetMat);
      fBody.rotation.x = Math.PI / 2;
      fBody.position.set(jx, 0.32, 0.85);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.04, 0.42), jetMat);
      wing.position.set(jx, 0.3, 0.75);
      group.add(fBody, wing);
    });
  } else if (typeId === 'naval_base') {
    // Heavy coastal naval quay + radar tower + grey guided-missile destroyer warship
    const pier = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.42, 1.75), concreteMat);
    pier.position.set(0, 0.3, -0.85);
    group.add(pier);

    const depot = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.95 + level * 0.2, 1.1), darkMetalMat);
    depot.position.set(-0.35, 0.95 + level * 0.1, -0.95);
    group.add(depot);

    const shipHull = new THREE.Mesh(
      new THREE.BoxGeometry(3.15, 0.38, 0.78),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.45, metalness: 0.65 }),
    );
    shipHull.position.set(0, 0.26, 0.85);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.58, 0.56), darkMetalMat);
    bridge.position.set(-0.35, 0.68, 0.85);
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.2, 8), darkMetalMat);
    turret.position.set(0.85, 0.55, 0.85);
    const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.48, 6), darkMetalMat);
    gun.rotation.z = Math.PI / 2;
    gun.position.set(1.12, 0.58, 0.85);
    group.add(shipHull, bridge, turret, gun);
  } else if (typeId === 'missile_silo') {
    // Blast-hardened octagon bunker + upright ballistic missile + red beacons
    const padSil = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.8, 0.45, 8), concreteMat);
    padSil.position.y = 0.32;
    group.add(padSil);

    const pitRim = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.28, 12), darkMetalMat);
    pitRim.position.y = 0.62;
    group.add(pitRim);

    const missileGroup = new THREE.Group();
    missileGroup.position.y = 0.7;
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.28, 2.35 + level * 0.3, 14),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.5 }),
    );
    body.position.y = 1.15 + level * 0.15;
    const warhead = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.68, 14),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 }),
    );
    warhead.position.y = 2.65 + level * 0.3;
    missileGroup.add(body, warhead);
    group.add(missileGroup);
    refs.rocketMesh = missileGroup;

    [
      [-1.25, -1.25],
      [1.25, -1.25],
      [-1.25, 1.25],
      [1.25, 1.25],
    ].forEach(([bx, bz]) => {
      const b = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.6 }),
      );
      b.position.set(bx, 0.62, bz);
      group.add(b);
      refs.beaconLights!.push(b);
    });
  } else if (typeId === 'radar_defense') {
    // Rotating phased-array air defense radar + 4 angled SAM launch tubes
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.5, 0.75, 8), darkMetalMat);
    base.position.y = 0.48;
    group.add(base);

    const radarPivot = new THREE.Group();
    radarPivot.position.set(-0.45, 1.35, 0);
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 0.75, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x7c3aed, roughness: 0.25, metalness: 0.75 }),
    );
    panel.rotation.x = -0.3;
    radarPivot.add(panel);
    group.add(radarPivot);
    refs.radarDish = radarPivot;

    const samRack = new THREE.Group();
    samRack.position.set(0.75, 1.05, 0.35);
    samRack.rotation.x = -0.55;
    [-0.18, 0.18].forEach((tx) => {
      [-0.14, 0.14].forEach((ty) => {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.95, 8), concreteMat);
        tube.position.set(tx, ty, 0);
        samRack.add(tube);
      });
    });
    group.add(samRack);
  }

  group.rotation.y = (structure.rotation * Math.PI) / 2;
  addShadow(group, true, true);
  return { group, refs };
}

function fenceColorMat() {
  return new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45, metalness: 0.45 });
}
