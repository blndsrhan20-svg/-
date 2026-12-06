import * as THREE from 'three';
import { BUILDING_CATALOG } from '../data/catalog';
import { GRID_SIZE, PlacedStructure, TILE_SIZE } from '../types/game';

type VehicleKind = 'sedan' | 'taxi' | 'bus' | 'truck' | 'police' | 'armored';

interface VehicleAgent {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  policeRed?: THREE.MeshStandardMaterial;
  policeBlue?: THREE.MeshStandardMaterial;
  kind: VehicleKind;
  gx: number;
  gz: number;
  targetGx: number;
  targetGz: number;
  prevGx: number;
  prevGz: number;
  progress: number;
  speed: number;
  laneOffset: number;
  waitTimer: number;
  headlights: THREE.MeshStandardMaterial;
}

interface CitizenAgent {
  group: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  gx: number;
  gz: number;
  targetGx: number;
  targetGz: number;
  progress: number;
  speed: number;
  sideOffset: number;
  phase: number;
}

interface MonorailTrainAgent {
  group: THREE.Group;
  gx: number;
  gz: number;
  targetGx: number;
  targetGz: number;
  prevGx: number;
  prevGz: number;
  progress: number;
  speed: number;
}

interface AircraftAgent {
  group: THREE.Group;
  rotor?: THREE.Object3D;
  tailRotor?: THREE.Object3D;
  kind: 'plane' | 'heli' | 'balloon' | 'fighter';
  angle: number;
  radius: number;
  altitude: number;
  speed: number;
  centerX: number;
  centerZ: number;
}

interface BoatAgent {
  group: THREE.Group;
  baseX: number;
  zPos: number;
  speed: number;
  dir: number;
  isWarship?: boolean;
}

function gridToWorld(gx: number, gz: number): [number, number] {
  const half = (GRID_SIZE * TILE_SIZE) / 2;
  return [gx * TILE_SIZE - half + TILE_SIZE * 0.5, gz * TILE_SIZE - half + TILE_SIZE * 0.5];
}

// Shared wheel builder (rubber tire + metallic alloy hubcap)
function createWheelAssembly(radius = 0.085, width = 0.065): THREE.Group {
  const wg = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x15181e, roughness: 0.88, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.22, metalness: 0.88 });

  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 14);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);

  const rimGeo = new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.012, 10);
  rimGeo.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, rimMat);

  wg.add(tire, rim);
  return wg;
}

// Shared extruded car side-profile geometry for sedans, taxis, and police cruisers
const SEDAN_PROFILE_GEO = (() => {
  const s = new THREE.Shape();
  s.moveTo(-0.42, 0.06);
  s.lineTo(0.42, 0.06);
  s.lineTo(0.44, 0.16);
  s.lineTo(0.37, 0.22); // nose
  s.lineTo(0.18, 0.24); // hood
  s.lineTo(0.06, 0.37); // windshield slope
  s.lineTo(-0.18, 0.37); // roof
  s.lineTo(-0.34, 0.25); // rear window slope
  s.lineTo(-0.43, 0.23); // trunk deck
  s.lineTo(-0.44, 0.1);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.34,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  // Rotate so length is along +Z, width centered on X
  geo.rotateY(Math.PI / 2);
  geo.translate(-0.17, 0, 0);
  return geo;
})();

function createVehicleMesh(
  kind: VehicleKind,
  skin: 'classic' | 'luxury' | 'futuristic',
): {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  headlights: THREE.MeshStandardMaterial;
  policeRed?: THREE.MeshStandardMaterial;
  policeBlue?: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  const wheels: THREE.Object3D[] = [];

  const palette =
    skin === 'luxury'
      ? [0x111827, 0xc29b38, 0xf1f5f9, 0x7f1d1d, 0x1e3a5f]
      : skin === 'futuristic'
        ? [0x0284c7, 0x4f46e5, 0x059669, 0xe2e8f0]
        : [0x2563eb, 0xdc2626, 0xe2e8f0, 0x334155, 0x0d9488];

  const baseColor =
    kind === 'taxi'
      ? 0xf59e0b
      : kind === 'bus'
        ? 0x0284c7
        : kind === 'truck'
          ? 0xd97706
          : kind === 'police'
            ? 0x0f172a
            : palette[Math.floor(Math.random() * palette.length)];

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: baseColor,
    roughness: skin === 'luxury' ? 0.16 : 0.28,
    metalness: skin === 'futuristic' ? 0.65 : 0.4,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    metalness: 0.3,
    clearcoat: 1.0,
  });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.9 });
  const headlights = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfef08a,
    emissiveIntensity: 0.3,
  });
  const taillights = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xef4444,
    emissiveIntensity: 0.55,
  });

  if (kind === 'bus') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.44, 1.32), paintMat);
    body.position.y = 0.31;
    group.add(body);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.06, 1.24),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 }),
    );
    roof.position.y = 0.54;
    group.add(roof);

    // AC units on bus roof
    [-0.3, 0.25].forEach((az) => {
      const ac = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.26), chromeMat);
      ac.position.set(0, 0.59, az);
      group.add(ac);
    });

    // Panoramic window wrap
    const winBand = new THREE.Mesh(new THREE.BoxGeometry(0.495, 0.18, 1.16), glassMat);
    winBand.position.set(0, 0.38, 0.02);
    group.add(winBand);

    // Destination LED strip
    const dest = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.06, 0.03),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.9 }),
    );
    dest.position.set(0, 0.49, 0.66);
    group.add(dest);

    const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 1.36), chromeMat);
    bumper.position.y = 0.13;
    group.add(bumper);

    [
      [-0.24, 0.42],
      [0.24, 0.42],
      [-0.24, -0.38],
      [0.24, -0.38],
    ].forEach(([wx, wz]) => {
      const w = createWheelAssembly(0.1, 0.07);
      w.position.set(wx, 0.1, wz);
      group.add(w);
      wheels.push(w);
    });

    [-0.16, 0.16].forEach((hx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.03), headlights);
      hl.position.set(hx, 0.2, 0.67);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.03), taillights);
      tl.position.set(hx, 0.2, -0.67);
      group.add(hl, tl);
    });

    return { group, wheels, headlights };
  }

  if (kind === 'truck') {
    // Tractor cab
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.4, 0.44), paintMat);
    cab.position.set(0, 0.3, 0.38);
    group.add(cab);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.04), glassMat);
    windshield.position.set(0, 0.38, 0.59);
    group.add(windshield);

    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.04), chromeMat);
    grille.position.set(0, 0.22, 0.6);
    group.add(grille);

    // Exhaust stacks
    [-0.21, 0.21].forEach((ex) => {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.48, 8), chromeMat);
      stack.position.set(ex, 0.38, 0.18);
      group.add(stack);
    });

    // Cargo trailer
    const trailer = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.46, 0.84),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.42, metalness: 0.2 }),
    );
    trailer.position.set(0, 0.34, -0.26);
    group.add(trailer);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.49, 0.09, 0.8),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 }),
    );
    stripe.position.set(0, 0.34, -0.26);
    group.add(stripe);

    [
      [-0.23, 0.42],
      [0.23, 0.42],
      [-0.23, -0.15],
      [0.23, -0.15],
      [-0.23, -0.52],
      [0.23, -0.52],
    ].forEach(([wx, wz]) => {
      const w = createWheelAssembly(0.095, 0.07);
      w.position.set(wx, 0.095, wz);
      group.add(w);
      wheels.push(w);
    });

    [-0.16, 0.16].forEach((hx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.03), headlights);
      hl.position.set(hx, 0.2, 0.61);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.03), taillights);
      tl.position.set(hx, 0.18, -0.68);
      group.add(hl, tl);
    });

    return { group, wheels, headlights };
  }

  if (kind === 'armored') {
    const armorMat = new THREE.MeshStandardMaterial({ color: 0x4b5d3b, roughness: 0.65, metalness: 0.45 });
    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.96), armorMat);
    hull.position.y = 0.24;
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.14, 8), armorMat);
    turret.position.set(0, 0.44, -0.05);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 6), chromeMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.45, 0.2);
    group.add(hull, turret, barrel);

    [
      [-0.22, 0.3],
      [0.22, 0.3],
      [-0.22, -0.28],
      [0.22, -0.28],
    ].forEach(([wx, wz]) => {
      const w = createWheelAssembly(0.095, 0.07);
      w.position.set(wx, 0.095, wz);
      group.add(w);
      wheels.push(w);
    });
    return { group, wheels, headlights };
  }

  // Sculpted Sedan / Taxi / Police Cruiser
  const body = new THREE.Mesh(SEDAN_PROFILE_GEO, paintMat);
  body.position.y = 0.04;
  group.add(body);

  // Police white doors contrast
  if (kind === 'police') {
    const doors = new THREE.Mesh(
      new THREE.BoxGeometry(0.39, 0.14, 0.36),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.2 }),
    );
    doors.position.set(0, 0.19, -0.02);
    group.add(doors);
  }

  // Glossy window cabin glass wrap
  const windowBand = new THREE.Mesh(new THREE.BoxGeometry(0.355, 0.11, 0.36), glassMat);
  windowBand.position.set(0, 0.32, -0.04);
  group.add(windowBand);

  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.12, 0.14), glassMat);
  frontGlass.position.set(0, 0.31, 0.12);
  frontGlass.rotation.x = -0.62;
  group.add(frontGlass);

  // Chrome bumpers & front grille
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.03), chromeMat);
  grille.position.set(0, 0.18, 0.44);
  group.add(grille);

  // Side mirrors
  [-0.21, 0.21].forEach((mx) => {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.04), paintMat);
    mirror.position.set(mx, 0.27, 0.1);
    group.add(mirror);
  });

  // 4 realistic wheels with alloy rims
  [
    [-0.19, 0.26],
    [0.19, 0.26],
    [-0.19, -0.24],
    [0.19, -0.24],
  ].forEach(([wx, wz]) => {
    const w = createWheelAssembly(0.082, 0.06);
    w.position.set(wx, 0.082, wz);
    group.add(w);
    wheels.push(w);
  });

  // Headlights & Taillights
  [-0.13, 0.13].forEach((hx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.045, 0.03), headlights);
    hl.position.set(hx, 0.2, 0.44);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.03), taillights);
    tl.position.set(hx, 0.22, -0.44);
    group.add(hl, tl);
  });

  let policeRed: THREE.MeshStandardMaterial | undefined;
  let policeBlue: THREE.MeshStandardMaterial | undefined;

  if (kind === 'taxi') {
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.055, 0.07),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.9 }),
    );
    sign.position.set(0, 0.44, -0.04);
    group.add(sign);
  } else if (kind === 'police') {
    policeRed = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.4,
    });
    policeBlue = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x3b82f6,
      emissiveIntensity: 0.4,
    });
    const barL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.055, 0.08), policeRed);
    barL.position.set(-0.07, 0.44, -0.04);
    const barR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.055, 0.08), policeBlue);
    barR.position.set(0.07, 0.44, -0.04);
    group.add(barL, barR);
  }

  return { group, wheels, headlights, policeRed, policeBlue };
}

function createMonorailTrainMesh(): THREE.Group {
  const g = new THREE.Group();
  const shellMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.18,
    metalness: 0.45,
    clearcoat: 0.85,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.08, clearcoat: 1 });
  const neonMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.85,
  });

  // Main streamlined cabin
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.38, 1.85), shellMat);
  body.position.y = 0.24;
  g.add(body);

  // Aerodynamic nose & tail cones
  [0.92, -0.92].forEach((nz) => {
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 10), shellMat);
    nose.scale.set(1.0, 0.72, 1.35);
    nose.position.set(0, 0.22, nz);
    g.add(nose);
  });

  const windows = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 1.78), glassMat);
  windows.position.y = 0.29;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.57, 0.07, 2.0), neonMat);
  stripe.position.y = 0.15;
  const headGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.08, 0.06),
    new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 1.4 }),
  );
  headGlow.position.set(0, 0.18, 1.24);
  g.add(windows, stripe, headGlow);

  return g;
}

// Articulated 10-part Walking Human Citizen
function createCitizenMesh(): {
  group: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
} {
  const g = new THREE.Group();
  const coatColors = [0x1d4ed8, 0xb91c1c, 0x047857, 0xd97706, 0x6d28d9, 0x334155, 0x0f766e, 0xe2e8f0];
  const pantColors = [0x1e293b, 0x334155, 0x292524, 0x172554];
  const skinTones = [0xf5d0b5, 0xe8b896, 0xc68b59, 0x8d5524];
  const hairColors = [0x1c1917, 0x451a03, 0x78350f, 0xd97706, 0x94a3b8];

  const coatMat = new THREE.MeshStandardMaterial({
    color: coatColors[Math.floor(Math.random() * coatColors.length)],
    roughness: 0.72,
  });
  const pantMat = new THREE.MeshStandardMaterial({
    color: pantColors[Math.floor(Math.random() * pantColors.length)],
    roughness: 0.85,
  });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65 });
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinTones[Math.floor(Math.random() * skinTones.length)],
    roughness: 0.6,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: hairColors[Math.floor(Math.random() * hairColors.length)],
    roughness: 0.8,
  });

  // Hip-pivoted Left & Right Legs with shoes
  const makeLeg = (xOff: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOff, 0.24, 0);
    const legMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.14, 4, 6), pantMat);
    legMesh.position.y = -0.1;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.04, 0.095), shoeMat);
    shoe.position.set(0, -0.22, 0.018);
    pivot.add(legMesh, shoe);
    return pivot;
  };
  const leftLeg = makeLeg(-0.042);
  const rightLeg = makeLeg(0.042);
  g.add(leftLeg, rightLeg);

  // Shaped Torso + Waist
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.15, 4, 8), coatMat);
  torso.scale.set(1.15, 1.0, 0.75);
  torso.position.y = 0.36;
  g.add(torso);

  // Shoulder-pivoted Left & Right Arms + Hands
  const makeArm = (xOff: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOff, 0.44, 0);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.13, 4, 6), coatMat);
    arm.position.y = -0.08;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), skinMat);
    hand.position.y = -0.17;
    pivot.add(arm, hand);
    return pivot;
  };
  const leftArm = makeArm(-0.095);
  const rightArm = makeArm(0.095);
  g.add(leftArm, rightArm);

  // Optional briefcase on ~30% of pedestrians
  if (Math.random() > 0.7) {
    const bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, 0.09, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.6 }),
    );
    bag.position.set(0.015, -0.2, 0);
    rightArm.add(bag);
  }

  // Head + Hair Cap
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 10), skinMat);
  head.position.y = 0.54;
  g.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.059, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat,
  );
  hair.position.y = 0.545;
  hair.rotation.x = -0.18;
  g.add(hair);

  return { group: g, leftLeg, rightLeg, leftArm, rightArm };
}

function createAircraftMesh(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.2,
    metalness: 0.35,
    clearcoat: 0.7,
  });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3, metalness: 0.55 });
  const darkGlass = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.8 });

  // Tapered fuselage + rounded nose cone
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.14, 2.2, 14), whiteMat);
  body.rotation.x = Math.PI / 2;
  g.add(body);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), whiteMat);
  nose.scale.set(1, 0.9, 1.8);
  nose.position.z = 1.1;
  g.add(nose);

  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.18), darkGlass);
  cockpit.position.set(0, 0.1, 1.12);
  g.add(cockpit);

  // Swept wings + twin jet engines
  [-1, 1].forEach((side) => {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.05, 0.44), whiteMat);
    wing.position.set(side * 0.72, -0.02, -0.02);
    wing.rotation.y = side * -0.25;
    g.add(wing);

    const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.09, 0.38, 10), accentMat);
    eng.rotation.x = Math.PI / 2;
    eng.position.set(side * 0.55, -0.12, 0.1);
    g.add(eng);

    const nav = new THREE.Mesh(
      new THREE.SphereGeometry(0.04, 6, 6),
      new THREE.MeshStandardMaterial({
        color: side < 0 ? 0xef4444 : 0x22c55e,
        emissive: side < 0 ? 0xef4444 : 0x22c55e,
        emissiveIntensity: 1.6,
      }),
    );
    nav.position.set(side * 1.38, 0.0, -0.18);
    g.add(nav);
  });

  // Tail fin & horizontal stabilizers
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.58, 0.38), accentMat);
  tailFin.position.set(0, 0.28, -0.92);
  tailFin.rotation.x = -0.25;
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.04, 0.24), whiteMat);
  hStab.position.set(0, 0.05, -0.95);
  g.add(tailFin, hStab);

  return g;
}

function createFighterJetMesh(): THREE.Group {
  const g = new THREE.Group();
  const stealthMat = new THREE.MeshPhysicalMaterial({
    color: 0x334155,
    roughness: 0.24,
    metalness: 0.78,
    clearcoat: 0.65,
  });
  const canopyMat = new THREE.MeshPhysicalMaterial({ color: 0xf59e0b, roughness: 0.1, metalness: 0.8 });
  const afterburnerMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 2.0,
  });

  const fuselage = new THREE.Mesh(new THREE.ConeGeometry(0.22, 2.1, 6), stealthMat);
  fuselage.rotation.x = Math.PI / 2;
  g.add(fuselage);

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.42), canopyMat);
  canopy.position.set(0, 0.12, 0.35);
  g.add(canopy);

  const deltaWing = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.04, 0.72), stealthMat);
  deltaWing.position.set(0, -0.02, -0.15);
  g.add(deltaWing);

  [-0.18, 0.18].forEach((tx) => {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.38, 0.32), stealthMat);
    fin.position.set(tx, 0.16, -0.72);
    fin.rotation.z = tx < 0 ? 0.28 : -0.28;
    const burn = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), afterburnerMat);
    burn.position.set(tx * 0.55, 0, -1.05);
    g.add(fin, burn);
  });

  return g;
}

function createHelicopterMesh(): { group: THREE.Group; rotor: THREE.Object3D; tailRotor: THREE.Object3D } {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xdc2626,
    roughness: 0.25,
    metalness: 0.45,
    clearcoat: 0.8,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.08, clearcoat: 1 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.7 });

  const fuselage = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 12), bodyMat);
  fuselage.scale.set(0.85, 0.78, 1.55);
  g.add(fuselage);

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.31, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), glassMat);
  canopy.rotation.x = Math.PI * 0.38;
  canopy.position.set(0, 0.08, 0.22);
  g.add(canopy);

  // Landing skids
  [-0.26, 0.26].forEach((sx) => {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.05, 6), metalMat);
    skid.rotation.x = Math.PI / 2;
    skid.position.set(sx, -0.34, 0.05);
    g.add(skid);
  });

  const tailBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, 1.0, 8), bodyMat);
  tailBoom.rotation.x = Math.PI / 2;
  tailBoom.position.z = -0.85;
  g.add(tailBoom);

  const rotor = new THREE.Group();
  rotor.position.y = 0.34;
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.5 });
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.025, 0.09), bladeMat);
  const b2 = b1.clone();
  b2.rotation.y = Math.PI / 2;
  rotor.add(b1, b2);
  g.add(rotor);

  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.07, 0.04, -1.32);
  const tb1 = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.38, 0.045), bladeMat);
  const tb2 = tb1.clone();
  tb2.rotation.x = Math.PI / 2;
  tailRotor.add(tb1, tb2);
  g.add(tailRotor);

  return { group: g, rotor, tailRotor };
}

function createBalloonMesh(colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const points = [
    new THREE.Vector2(0.24, 0),
    new THREE.Vector2(0.65, 0.45),
    new THREE.Vector2(1.05, 1.15),
    new THREE.Vector2(0.95, 1.75),
    new THREE.Vector2(0.45, 2.2),
    new THREE.Vector2(0.0, 2.3),
  ];
  const envGeo = new THREE.LatheGeometry(points, 18);
  const envelope = new THREE.Mesh(
    envGeo,
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.55 }),
  );
  envelope.position.y = 0.65;
  g.add(envelope);

  const stripe = new THREE.Mesh(
    new THREE.TorusGeometry(1.04, 0.07, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.5 }),
  );
  stripe.rotation.x = Math.PI / 2;
  stripe.position.y = 1.82;
  g.add(stripe);

  const basket = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.36, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.88 }),
  );
  basket.position.y = 0.18;
  g.add(basket);

  // Ropes
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1 });
  [
    [-0.18, -0.18],
    [0.18, -0.18],
    [-0.18, 0.18],
    [0.18, 0.18],
  ].forEach(([rx, rz]) => {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.45, 4), ropeMat);
    r.position.set(rx, 0.48, rz);
    g.add(r);
  });

  return g;
}

const BOAT_HULL_GEO = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, 1.0);
  s.lineTo(0.45, 0.35);
  s.lineTo(0.45, -0.95);
  s.lineTo(-0.45, -0.95);
  s.lineTo(-0.45, 0.35);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.32,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0.32, 0);
  return geo;
})();

function createBoatMesh(isCargo: boolean, isWarship = false): THREE.Group {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(
    BOAT_HULL_GEO,
    new THREE.MeshStandardMaterial({
      color: isWarship ? 0x64748b : isCargo ? 0x1e3a8a : 0xf8fafc,
      roughness: 0.35,
      metalness: isWarship ? 0.65 : 0.25,
    }),
  );
  if (isWarship) hull.scale.set(1.05, 1.0, 1.65);
  else if (isCargo) hull.scale.set(1.25, 1.1, 1.45);
  else hull.scale.set(0.65, 0.75, 0.72);
  g.add(hull);

  if (isWarship) {
    const superStr = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.52, 0.95),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.6 }),
    );
    superStr.position.set(0, 0.56, -0.15);
    const turret = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 0.18, 8),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7 }),
    );
    turret.position.set(0, 0.46, 0.78);
    g.add(superStr, turret);
  } else if (isCargo) {
    const bridge = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.58, 0.52),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }),
    );
    bridge.position.set(0, 0.6, -0.82);
    g.add(bridge);

    const cColors = [0xf97316, 0x10b981, 0x0284c7, 0xef4444];
    for (let i = 0; i < 4; i++) {
      const c = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.34, 0.62),
        new THREE.MeshStandardMaterial({ color: cColors[i], roughness: 0.55 }),
      );
      c.position.set(i % 2 === 0 ? -0.22 : 0.22, 0.52 + Math.floor(i / 2) * 0.34, 0.25);
      g.add(c);
    }
  } else {
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.26, 0.58),
      new THREE.MeshPhysicalMaterial({ color: 0x0284c7, roughness: 0.15, clearcoat: 0.8 }),
    );
    cabin.position.set(0, 0.36, -0.05);
    g.add(cabin);
  }
  return g;
}

export class TrafficAndCitizenSystem {
  public root = new THREE.Group();
  private vehicles: VehicleAgent[] = [];
  private citizens: CitizenAgent[] = [];
  private monorailTrains: MonorailTrainAgent[] = [];
  private aircraft: AircraftAgent[] = [];
  private boats: BoatAgent[] = [];

  private roadMap = new Map<string, PlacedStructure>();
  private roadTiles: PlacedStructure[] = [];
  private monorailMap = new Map<string, PlacedStructure>();
  private monorailTiles: PlacedStructure[] = [];

  private currentSkin: 'classic' | 'luxury' | 'futuristic' = 'classic';
  private _pos = new THREE.Vector3();

  constructor() {
    const balloonColors = [0xf43f5e, 0xfacc15, 0x38bdf8];
    for (let i = 0; i < 2; i++) {
      const b = createBalloonMesh(balloonColors[i % balloonColors.length]);
      this.root.add(b);
      this.aircraft.push({
        group: b,
        kind: 'balloon',
        angle: i * 3.1,
        radius: 26 + i * 10,
        altitude: 16 + i * 4,
        speed: 0.065,
        centerX: 0,
        centerZ: -4,
      });
    }

    for (let i = 0; i < 3; i++) {
      const boat = createBoatMesh(i === 0);
      this.root.add(boat);
      this.boats.push({
        group: boat,
        baseX: i === 0 ? -46 : 18,
        zPos: -32 + i * 24,
        speed: i === 0 ? 1.8 : 1.25,
        dir: i % 2 === 0 ? 1 : -1,
      });
    }
  }

  public syncWithCity(
    structures: PlacedStructure[],
    population: number,
    skin: 'classic' | 'luxury' | 'futuristic',
  ) {
    const skinChanged = skin !== this.currentSkin;
    this.currentSkin = skin;

    this.roadMap.clear();
    this.roadTiles = [];
    this.monorailMap.clear();
    this.monorailTiles = [];

    let hasAirport = false;
    let hasHeliport = false;
    let hasPolice = false;
    let hasBusTransit = false;
    let hasIndustry = false;
    let hasAirBase = false;
    let hasNavalBase = false;
    let hasBarracks = false;

    for (const s of structures) {
      const def = BUILDING_CATALOG[s.typeId];
      if (s.typeId === 'monorail') {
        this.monorailMap.set(`${s.gx},${s.gz}`, s);
        this.monorailTiles.push(s);
        continue;
      }
      if (def.isRoad && s.typeId !== 'parking') {
        this.roadMap.set(`${s.gx},${s.gz}`, s);
        this.roadTiles.push(s);
      }
      if (s.typeId === 'airport' && !s.constructing) hasAirport = true;
      if ((s.typeId === 'heliport' || s.typeId === 'hospital' || s.level >= 5) && !s.constructing) hasHeliport = true;
      if (s.typeId === 'police' && !s.constructing) hasPolice = true;
      if (s.typeId === 'transit' && !s.constructing) hasBusTransit = true;
      if ((s.typeId === 'factory_light' || s.typeId === 'factory_tech') && !s.constructing) hasIndustry = true;
      if (s.typeId === 'air_base' && !s.constructing) hasAirBase = true;
      if (s.typeId === 'naval_base' && !s.constructing) hasNavalBase = true;
      if ((s.typeId === 'barracks' || s.typeId === 'military_hq') && !s.constructing) hasBarracks = true;
    }

    if (skinChanged) {
      this.vehicles.forEach((v) => this.root.remove(v.group));
      this.vehicles = [];
    }

    const desiredVehicles =
      this.roadTiles.length === 0
        ? 0
        : Math.min(42, Math.max(4, Math.floor(this.roadTiles.length * 0.78) + Math.floor(population / 95)));

    while (this.vehicles.length < desiredVehicles && this.roadTiles.length > 0) {
      const tile = this.roadTiles[Math.floor(Math.random() * this.roadTiles.length)];
      const roll = Math.random();
      let kind: VehicleKind = 'sedan';
      if (hasBarracks && roll > 0.91) kind = 'armored';
      else if (hasPolice && roll > 0.85) kind = 'police';
      else if (hasBusTransit && roll > 0.72) kind = 'bus';
      else if (hasIndustry && roll > 0.58) kind = 'truck';
      else if (roll > 0.4) kind = 'taxi';

      const built = createVehicleMesh(kind, this.currentSkin);
      const next = this.pickNextFromMap(this.roadMap, tile.gx, tile.gz, -1, -1);
      const [wx, wz] = gridToWorld(tile.gx, tile.gz);
      built.group.position.set(wx, 0.1, wz);
      this.root.add(built.group);

      this.vehicles.push({
        group: built.group,
        wheels: built.wheels,
        policeRed: built.policeRed,
        policeBlue: built.policeBlue,
        kind,
        gx: tile.gx,
        gz: tile.gz,
        targetGx: next.gx,
        targetGz: next.gz,
        prevGx: tile.gx,
        prevGz: tile.gz,
        progress: Math.random(),
        speed: kind === 'truck' || kind === 'bus' ? 1.25 : 1.7 + Math.random() * 0.55,
        laneOffset: 0.46,
        waitTimer: 0,
        headlights: built.headlights,
      });
    }

    while (this.vehicles.length > desiredVehicles) {
      const v = this.vehicles.pop()!;
      this.root.remove(v.group);
    }

    const desiredCitizens =
      this.roadTiles.length === 0 ? 0 : Math.min(48, Math.max(8, Math.floor(population / 28)));

    while (this.citizens.length < desiredCitizens && this.roadTiles.length > 0) {
      const tile = this.roadTiles[Math.floor(Math.random() * this.roadTiles.length)];
      const next = this.pickNextFromMap(this.roadMap, tile.gx, tile.gz, -1, -1);
      const cMesh = createCitizenMesh();
      this.root.add(cMesh.group);
      this.citizens.push({
        group: cMesh.group,
        leftLeg: cMesh.leftLeg,
        rightLeg: cMesh.rightLeg,
        leftArm: cMesh.leftArm,
        rightArm: cMesh.rightArm,
        gx: tile.gx,
        gz: tile.gz,
        targetGx: next.gx,
        targetGz: next.gz,
        progress: Math.random(),
        speed: 0.58 + Math.random() * 0.35,
        sideOffset: (Math.random() > 0.5 ? 1 : -1) * 1.44,
        phase: Math.random() * Math.PI * 2,
      });
    }

    while (this.citizens.length > desiredCitizens) {
      const c = this.citizens.pop()!;
      this.root.remove(c.group);
    }

    const desiredTrains =
      this.monorailTiles.length >= 2 ? Math.min(3, Math.floor(this.monorailTiles.length / 3) + 1) : 0;
    while (this.monorailTrains.length < desiredTrains && this.monorailTiles.length > 0) {
      const tile = this.monorailTiles[Math.floor(Math.random() * this.monorailTiles.length)];
      const next = this.pickNextFromMap(this.monorailMap, tile.gx, tile.gz, -1, -1);
      const group = createMonorailTrainMesh();
      this.root.add(group);
      this.monorailTrains.push({
        group,
        gx: tile.gx,
        gz: tile.gz,
        targetGx: next.gx,
        targetGz: next.gz,
        prevGx: tile.gx,
        prevGz: tile.gz,
        progress: Math.random(),
        speed: 2.8,
      });
    }
    while (this.monorailTrains.length > desiredTrains) {
      const t = this.monorailTrains.pop()!;
      this.root.remove(t.group);
    }

    const hasPlane = this.aircraft.some((a) => a.kind === 'plane');
    if (hasAirport && !hasPlane) {
      for (let i = 0; i < 2; i++) {
        const plane = createAircraftMesh();
        this.root.add(plane);
        this.aircraft.push({
          group: plane,
          kind: 'plane',
          angle: i * Math.PI,
          radius: 30 + i * 8,
          altitude: 16 + i * 3,
          speed: 0.28,
          centerX: 0,
          centerZ: 0,
        });
      }
    } else if (!hasAirport && hasPlane) {
      this.aircraft = this.aircraft.filter((a) => {
        if (a.kind === 'plane') {
          this.root.remove(a.group);
          return false;
        }
        return true;
      });
    }

    const hasHeli = this.aircraft.some((a) => a.kind === 'heli');
    if (hasHeliport && !hasHeli) {
      const { group, rotor, tailRotor } = createHelicopterMesh();
      this.root.add(group);
      this.aircraft.push({
        group,
        rotor,
        tailRotor,
        kind: 'heli',
        angle: 0.5,
        radius: 16,
        altitude: 11,
        speed: 0.36,
        centerX: 0,
        centerZ: 0,
      });
    } else if (!hasHeliport && hasHeli) {
      this.aircraft = this.aircraft.filter((a) => {
        if (a.kind === 'heli') {
          this.root.remove(a.group);
          return false;
        }
        return true;
      });
    }

    const hasFighters = this.aircraft.some((a) => a.kind === 'fighter');
    if (hasAirBase && !hasFighters) {
      for (let i = 0; i < 2; i++) {
        const jet = createFighterJetMesh();
        this.root.add(jet);
        this.aircraft.push({
          group: jet,
          kind: 'fighter',
          angle: i * 2.5,
          radius: 24 + i * 7,
          altitude: 14 + i * 2.5,
          speed: 0.62,
          centerX: 0,
          centerZ: 0,
        });
      }
    } else if (!hasAirBase && hasFighters) {
      this.aircraft = this.aircraft.filter((a) => {
        if (a.kind === 'fighter') {
          this.root.remove(a.group);
          return false;
        }
        return true;
      });
    }

    const hasWarship = this.boats.some((b) => b.isWarship);
    if (hasNavalBase && !hasWarship) {
      const warship = createBoatMesh(false, true);
      this.root.add(warship);
      this.boats.push({
        group: warship,
        baseX: -46,
        zPos: -10,
        speed: 2.1,
        dir: 1,
        isWarship: true,
      });
    } else if (!hasNavalBase && hasWarship) {
      this.boats = this.boats.filter((b) => {
        if (b.isWarship) {
          this.root.remove(b.group);
          return false;
        }
        return true;
      });
    }
  }

  private pickNextFromMap(
    map: Map<string, PlacedStructure>,
    gx: number,
    gz: number,
    prevGx: number,
    prevGz: number,
  ): { gx: number; gz: number } {
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    const candidates: { gx: number; gz: number }[] = [];
    for (const [dx, dz] of dirs) {
      const nx = gx + dx;
      const nz = gz + dz;
      if (map.has(`${nx},${nz}`)) {
        candidates.push({ gx: nx, gz: nz });
      }
    }
    if (candidates.length === 0) return { gx, gz };
    const forward = candidates.filter((c) => c.gx !== prevGx || c.gz !== prevGz);
    const pool = forward.length > 0 ? forward : candidates;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  public update(dt: number, isNight: boolean, simSpeed: number, elapsed: number) {
    if (simSpeed === 0) return;
    const stepDt = dt * Math.min(simSpeed, 2.5);
    const sirenFlash = Math.sin(elapsed * 14) > 0;

    // Road Vehicles with spinning wheels & police sirens
    for (const v of this.vehicles) {
      v.headlights.emissiveIntensity = isNight ? 2.0 : 0.18;
      if (v.policeRed && v.policeBlue) {
        v.policeRed.emissiveIntensity = sirenFlash ? 2.2 : 0.15;
        v.policeBlue.emissiveIntensity = sirenFlash ? 0.15 : 2.2;
      }

      if (!this.roadMap.has(`${v.gx},${v.gz}`) || !this.roadMap.has(`${v.targetGx},${v.targetGz}`)) {
        if (this.roadTiles.length > 0) {
          const tile = this.roadTiles[Math.floor(Math.random() * this.roadTiles.length)];
          v.gx = tile.gx;
          v.gz = tile.gz;
          const next = this.pickNextFromMap(this.roadMap, tile.gx, tile.gz, -1, -1);
          v.targetGx = next.gx;
          v.targetGz = next.gz;
          v.progress = 0;
        }
        continue;
      }

      if (v.waitTimer > 0) {
        v.waitTimer -= stepDt;
        continue;
      }

      v.progress += (v.speed * stepDt) / TILE_SIZE;
      for (const w of v.wheels) {
        w.rotation.x += v.speed * stepDt * 8;
      }

      if (v.progress >= 1) {
        v.progress -= 1;
        v.prevGx = v.gx;
        v.prevGz = v.gz;
        v.gx = v.targetGx;
        v.gz = v.targetGz;
        const next = this.pickNextFromMap(this.roadMap, v.gx, v.gz, v.prevGx, v.prevGz);
        v.targetGx = next.gx;
        v.targetGz = next.gz;
        if (Math.random() < 0.15) v.waitTimer = 0.4;
      }

      const [sx, sz] = gridToWorld(v.gx, v.gz);
      const [tx, tz] = gridToWorld(v.targetGx, v.targetGz);
      const dx = tx - sx;
      const dz = tz - sz;
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len;
      const nz = dx / len;

      const curTile = this.roadMap.get(`${v.gx},${v.gz}`);
      const nextTile = this.roadMap.get(`${v.targetGx},${v.targetGz}`);
      const bridgeY = curTile?.typeId === 'bridge' || nextTile?.typeId === 'bridge' ? 0.84 : 0.11;

      this._pos.set(
        sx + dx * v.progress + nx * v.laneOffset,
        bridgeY,
        sz + dz * v.progress + nz * v.laneOffset,
      );
      v.group.position.copy(this._pos);
      if (len > 0.01) {
        v.group.rotation.y = Math.atan2(dx, dz);
      }
    }

    // Monorail Trains
    for (const t of this.monorailTrains) {
      if (!this.monorailMap.has(`${t.gx},${t.gz}`) || !this.monorailMap.has(`${t.targetGx},${t.targetGz}`)) {
        if (this.monorailTiles.length > 0) {
          const tile = this.monorailTiles[Math.floor(Math.random() * this.monorailTiles.length)];
          t.gx = tile.gx;
          t.gz = tile.gz;
          const next = this.pickNextFromMap(this.monorailMap, tile.gx, tile.gz, -1, -1);
          t.targetGx = next.gx;
          t.targetGz = next.gz;
          t.progress = 0;
        }
        continue;
      }
      t.progress += (t.speed * stepDt) / TILE_SIZE;
      if (t.progress >= 1) {
        t.progress -= 1;
        t.prevGx = t.gx;
        t.prevGz = t.gz;
        t.gx = t.targetGx;
        t.gz = t.targetGz;
        const next = this.pickNextFromMap(this.monorailMap, t.gx, t.gz, t.prevGx, t.prevGz);
        t.targetGx = next.gx;
        t.targetGz = next.gz;
      }
      const [sx, sz] = gridToWorld(t.gx, t.gz);
      const [tx, tz] = gridToWorld(t.targetGx, t.targetGz);
      const dx = tx - sx;
      const dz = tz - sz;
      t.group.position.set(sx + dx * t.progress, 2.24, sz + dz * t.progress);
      if (Math.hypot(dx, dz) > 0.01) {
        t.group.rotation.y = Math.atan2(dx, dz);
      }
    }

    // Articulated Citizens with natural walking gait
    for (const c of this.citizens) {
      if (!this.roadMap.has(`${c.gx},${c.gz}`)) continue;
      c.progress += (c.speed * stepDt) / TILE_SIZE;
      c.phase += stepDt * 11;
      if (c.progress >= 1) {
        c.progress -= 1;
        const prevX = c.gx;
        const prevZ = c.gz;
        c.gx = c.targetGx;
        c.gz = c.targetGz;
        const next = this.pickNextFromMap(this.roadMap, c.gx, c.gz, prevX, prevZ);
        c.targetGx = next.gx;
        c.targetGz = next.gz;
      }

      const [sx, sz] = gridToWorld(c.gx, c.gz);
      const [tx, tz] = gridToWorld(c.targetGx, c.targetGz);
      const dx = tx - sx;
      const dz = tz - sz;
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len;
      const nz = dx / len;

      const stride = Math.sin(c.phase);
      c.leftLeg.rotation.x = stride * 0.55;
      c.rightLeg.rotation.x = -stride * 0.55;
      c.leftArm.rotation.x = -stride * 0.45;
      c.rightArm.rotation.x = stride * 0.45;

      const bob = Math.abs(stride) * 0.028;
      c.group.position.set(
        sx + dx * c.progress + nx * c.sideOffset,
        0.09 + bob,
        sz + dz * c.progress + nz * c.sideOffset,
      );
      if (len > 0.01) {
        c.group.rotation.y = Math.atan2(dx, dz);
      }
    }

    // Aircraft
    for (const a of this.aircraft) {
      a.angle += a.speed * stepDt;
      const ax = a.centerX + Math.cos(a.angle) * a.radius;
      const az = a.centerZ + Math.sin(a.angle) * a.radius;
      const bob = a.kind === 'balloon' ? Math.sin(elapsed * 1.1 + a.angle) * 0.85 : 0;
      a.group.position.set(ax, a.altitude + bob, az);
      if (a.kind !== 'balloon') {
        a.group.rotation.y = -a.angle;
        a.group.rotation.z = a.kind === 'plane' ? 0.18 : 0.06;
      } else {
        a.group.rotation.y += stepDt * 0.25;
      }
      if (a.rotor) {
        a.rotor.rotation.y += dt * 24;
      }
      if (a.tailRotor) {
        a.tailRotor.rotation.x += dt * 28;
      }
    }

    // Boats
    for (const b of this.boats) {
      b.zPos += b.speed * b.dir * stepDt;
      if (b.zPos > 44) b.dir = -1;
      if (b.zPos < -40) b.dir = 1;
      const bobY = -0.06 + Math.sin(elapsed * 2.2 + b.zPos) * 0.04;
      b.group.position.set(b.baseX + Math.sin(b.zPos * 0.12) * 1.4, bobY, b.zPos);
      b.group.rotation.y = b.dir > 0 ? 0 : Math.PI;
    }
  }
}
