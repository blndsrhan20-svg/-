import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BUILDING_CATALOG, INITIAL_DISTRICTS } from '../data/catalog';
import { canPlaceOnTile, getTerrainForBiome, isTileUnlocked } from '../simulation/citySim';
import {
  ActiveToolMode,
  BiomeId,
  GRID_SIZE,
  PlacedStructure,
  TILE_SIZE,
  WeatherType,
} from '../types/game';
import {
  AnimatedStructureRefs,
  createBuildingModel,
  createConstructionModel,
  createRoadModel,
} from './buildingModels';
import { createProceduralTextures, ProceduralTexturePack } from './textures';
import { TrafficAndCitizenSystem } from './trafficAndCitizens';

export type CameraPreset = 'overview' | 'closeup' | 'topdown';

interface CityEngineCallbacks {
  onTileTap: (gx: number, gz: number, structureUid: string | null) => void;
  onHoverTileChange?: (gx: number | null, gz: number | null) => void;
}

interface StructureRenderEntry {
  key: string;
  mesh: THREE.Group;
  refs: AnimatedStructureRefs;
  spawnScale: number;
  buildProgress: number;
}

interface ParticleBurst {
  points: THREE.Points;
  velocities: Float32Array;
  age: number;
  maxAge: number;
}

interface ActiveMissile {
  mesh: THREE.Group;
  start: THREE.Vector3;
  end: THREE.Vector3;
  age: number;
  duration: number;
}

function gridToWorld(gx: number, gz: number): [number, number] {
  const half = (GRID_SIZE * TILE_SIZE) / 2;
  return [gx * TILE_SIZE - half + TILE_SIZE * 0.5, gz * TILE_SIZE - half + TILE_SIZE * 0.5];
}

function worldToGrid(wx: number, wz: number): [number, number] {
  const half = (GRID_SIZE * TILE_SIZE) / 2;
  const gx = Math.floor((wx + half) / TILE_SIZE);
  const gz = Math.floor((wz + half) / TILE_SIZE);
  return [gx, gz];
}

export class CityEngine {
  private container: HTMLElement;
  private callbacks: CityEngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private textures: ProceduralTexturePack;

  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fog: THREE.FogExp2;

  private terrainGroup = new THREE.Group();
  private structuresGroup = new THREE.Group();
  private structureEntries = new Map<string, StructureRenderEntry>();
  private lockedOverlays = new Map<string, THREE.Mesh>();
  private gridHelper: THREE.GridHelper;
  private waterMesh: THREE.Mesh | null = null;
  private cloudGroups: THREE.Group[] = [];
  private starPoints: THREE.Points | null = null;
  private currentBiome: BiomeId | null = null;

  private hoverPreviewGroup = new THREE.Group();
  private hoverValidMat: THREE.MeshBasicMaterial;
  private hoverInvalidMat: THREE.MeshBasicMaterial;
  private hoverCursorMesh: THREE.Mesh;
  private selectionRing: THREE.Mesh;

  private weatherPoints: THREE.Points | null = null;
  private weatherVelocities: Float32Array | null = null;
  private currentWeather: WeatherType = 'clear';
  private lightningTimer = 0;
  private bursts: ParticleBurst[] = [];
  private activeMissiles: ActiveMissile[] = [];

  private trafficSystem = new TrafficAndCitizenSystem();

  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  private latestStructures: PlacedStructure[] = [];
  private latestUnlockedIds: string[] = ['core'];
  private latestTool: ActiveToolMode = { kind: 'inspect' };
  private latestSelectedUid: string | null = null;
  private latestTimeOfDay = 11.0;
  private latestSimSpeed = 1;
  private titleAutoOrbit = true;

  private camTransition: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private pointerDownPos = { x: 0, y: 0 };
  private lastHoverCheck = 0;
  private _tmpVec3 = new THREE.Vector3();
  private _skyColor = new THREE.Color();
  private _fogColor = new THREE.Color();

  constructor(container: HTMLElement, callbacks: CityEngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return false;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87ceeb);
    this.fog = new THREE.FogExp2(0x87ceeb, 0.004);
    this.scene.fog = this.fog;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    const aspect = (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(44, aspect, 0.5, 460);
    this.camera.position.set(40, 32, 44);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.44;
    this.controls.minPolarAngle = 0.18;
    this.controls.minDistance = 14;
    this.controls.maxDistance = 120;
    this.controls.target.set(0, 0, 0);
    this.controls.addEventListener('start', () => {
      this.camTransition = null;
    });

    this.hemiLight = new THREE.HemisphereLight(0xbbe6ff, 0x4f6d3a, 0.88);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4d6, 1.9);
    this.sunLight.position.set(45, 65, 35);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    const d = 56;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 190;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
    this.rimLight.position.set(-48, 28, -44);
    this.scene.add(this.rimLight);

    this.scene.add(this.terrainGroup);
    this.rebuildTerrainForBiome('valley');

    this.gridHelper = new THREE.GridHelper(GRID_SIZE * TILE_SIZE, GRID_SIZE, 0xffffff, 0xffffff);
    this.gridHelper.position.y = 0.04;
    const gridMat = this.gridHelper.material as THREE.Material;
    gridMat.transparent = true;
    gridMat.opacity = 0.12;
    this.scene.add(this.gridHelper);

    this.scene.add(this.structuresGroup);
    this.scene.add(this.trafficSystem.root);

    this.hoverValidMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });
    this.hoverInvalidMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.hoverCursorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(TILE_SIZE * 0.96, 0.2, TILE_SIZE * 0.96),
      this.hoverValidMat,
    );
    this.hoverCursorMesh.position.y = 0.12;
    this.hoverPreviewGroup.add(this.hoverCursorMesh);
    this.hoverPreviewGroup.visible = false;
    this.scene.add(this.hoverPreviewGroup);

    this.selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(TILE_SIZE * 0.44, TILE_SIZE * 0.54, 4),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
      }),
    );
    this.selectionRing.rotation.x = -Math.PI / 2;
    this.selectionRing.rotation.z = Math.PI / 4;
    this.selectionRing.position.y = 0.16;
    this.selectionRing.visible = false;
    this.scene.add(this.selectionRing);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.tick();
  }

  private createSculptedMountainMesh(
    seed: number,
    baseRadius: number,
    height: number,
    biome: BiomeId,
    rockMat: THREE.MeshStandardMaterial,
  ): THREE.Mesh {
    const segs = 12;
    const geo = new THREE.ConeGeometry(baseRadius, height, segs, 6);
    geo.translate(0, height * 0.5, 0);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const foothillCol = new THREE.Color(
      biome === 'desert' ? 0xd9a05b : biome === 'arctic' ? 0x94a3b8 : 0x4b6b3c,
    );
    const cliffCol = new THREE.Color(biome === 'desert' ? 0x9a4c22 : 0x566170);
    const snowCol = new THREE.Color(0xf4f8fc);
    const tmpCol = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      const normY = THREE.MathUtils.clamp(y / height, 0, 1);

      if (normY > 0.04 && normY < 0.99) {
        const ang = Math.atan2(z, x);
        const ridge =
          Math.sin(ang * 3 + seed * 5.2) * 0.24 +
          Math.cos(ang * 5 - seed * 3.1) * 0.14 +
          Math.sin(normY * 9 + seed * 7) * 0.1;
        const radialScale = 1 + ridge * (1 - normY * 0.45);
        x *= radialScale;
        z *= radialScale;
        y += Math.sin(ang * 2 + seed * 9) * height * 0.06 * normY;
        pos.setXYZ(i, x, y, z);
      }

      if (normY < 0.28) {
        tmpCol.copy(foothillCol).lerp(cliffCol, normY / 0.28);
      } else if (biome !== 'desert' && (normY > 0.68 || (biome === 'arctic' && normY > 0.48))) {
        const t = biome === 'arctic' ? (normY - 0.48) / 0.35 : (normY - 0.68) / 0.22;
        tmpCol.copy(cliffCol).lerp(snowCol, THREE.MathUtils.clamp(t, 0, 1));
      } else {
        tmpCol.copy(cliffCol);
      }

      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, rockMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  private rebuildTerrainForBiome(biome: BiomeId) {
    if (this.currentBiome === biome) return;
    this.currentBiome = biome;

    while (this.terrainGroup.children.length > 0) {
      const child = this.terrainGroup.children[0];
      this.terrainGroup.remove(child);
    }
    this.lockedOverlays.clear();
    this.waterMesh = null;
    this.cloudGroups = [];
    this.starPoints = null;

    const terrainMap = getTerrainForBiome(biome);
    const outerColor =
      biome === 'arctic' ? 0xdbeafe : biome === 'desert' ? 0xe7c68b : biome === 'tropical' ? 0x4d9444 : 0x558b42;

    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(360, 360),
      new THREE.MeshStandardMaterial({
        map: biome === 'valley' || biome === 'tropical' ? this.textures.grassMap : null,
        color: outerColor,
        roughness: 0.92,
        metalness: 0.02,
      }),
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.14;
    outerGround.receiveShadow = true;
    this.terrainGroup.add(outerGround);

    const tileGeo = new THREE.BoxGeometry(TILE_SIZE, 0.2, TILE_SIZE);
    const tileMat = new THREE.MeshStandardMaterial({
      map: biome === 'valley' || biome === 'tropical' ? this.textures.grassMap : undefined,
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.02,
    });

    const tileMatrices: THREE.Matrix4[] = [];
    const tileColors: THREE.Color[] = [];
    const dummy = new THREE.Object3D();

    const forestPositions: { gx: number; gz: number }[] = [];
    const rockMat = new THREE.MeshStandardMaterial({
      map: this.textures.mountainRockMap,
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.04,
      flatShading: true,
    });
    const boulderMat = new THREE.MeshStandardMaterial({
      color: biome === 'desert' ? 0x92400e : 0x64748b,
      roughness: 0.9,
      flatShading: true,
    });

    for (let gz = 0; gz < GRID_SIZE; gz++) {
      for (let gx = 0; gx < GRID_SIZE; gx++) {
        const terrain = terrainMap[gz][gx];
        const [wx, wz] = gridToWorld(gx, gz);

        if (terrain === 'river' || terrain === 'water') {
          const bed = new THREE.Mesh(
            new THREE.BoxGeometry(TILE_SIZE, 0.3, TILE_SIZE),
            new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.9 }),
          );
          bed.position.set(wx, -0.35, wz);
          this.terrainGroup.add(bed);
          continue;
        }

        dummy.position.set(wx, -0.08, wz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        tileMatrices.push(dummy.matrix.clone());

        const checker = (gx + gz) % 2 === 0 ? 1.0 : 0.95;
        const baseHex =
          terrain === 'beach'
            ? 0xe6cf9a
            : terrain === 'snow'
              ? 0xe2eef8
              : terrain === 'sand'
                ? 0xdfb878
                : biome === 'tropical'
                  ? 0x72c25e
                  : 0x82b86a;
        tileColors.push(new THREE.Color(baseHex).multiplyScalar(checker));

        if (terrain === 'forest') {
          forestPositions.push({ gx, gz });
        }

        if (terrain === 'mountain') {
          const seed = Math.abs(Math.sin(gx * 19.3 + gz * 7.1));
          const h = 3.5 + seed * 4.2;
          const mainPeak = this.createSculptedMountainMesh(seed, TILE_SIZE * 0.72, h, biome, rockMat);
          mainPeak.position.set(wx, 0, wz);
          mainPeak.rotation.y = seed * Math.PI * 2;
          this.terrainGroup.add(mainPeak);

          // Secondary shoulder ridge + foothill boulder for natural silhouette
          const subPeak = this.createSculptedMountainMesh(
            seed + 1.4,
            TILE_SIZE * 0.45,
            h * 0.62,
            biome,
            rockMat,
          );
          subPeak.position.set(wx + (seed - 0.5) * 1.4, 0, wz + (0.5 - seed) * 1.2);
          this.terrainGroup.add(subPeak);

          const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45 + seed * 0.25, 0), boulderMat);
          boulder.position.set(wx - 1.1, 0.2, wz + 1.1);
          boulder.scale.set(1.2, 0.75, 1.0);
          boulder.castShadow = true;
          this.terrainGroup.add(boulder);
        }
      }
    }

    const instTiles = new THREE.InstancedMesh(tileGeo, tileMat, tileMatrices.length);
    instTiles.receiveShadow = true;
    tileMatrices.forEach((m, i) => {
      instTiles.setMatrixAt(i, m);
      instTiles.setColorAt(i, tileColors[i]);
    });
    instTiles.instanceMatrix.needsUpdate = true;
    if (instTiles.instanceColor) instTiles.instanceColor.needsUpdate = true;
    instTiles.computeBoundingSphere();
    this.terrainGroup.add(instTiles);

    // Sculpted Panoramic Mountain Range along the Horizon
    for (let i = 0; i < 28; i++) {
      const x = -125 + i * 9.2;
      const seed = Math.abs(Math.sin(i * 2.31));
      const h = 12 + seed * 15;
      const peak = this.createSculptedMountainMesh(seed + i, 9.5 + (i % 3) * 2.5, h, biome, rockMat);
      peak.position.set(x, -0.2, -62 - (i % 2) * 9);
      peak.rotation.y = i * 0.8;
      this.terrainGroup.add(peak);
    }

    // Realistic Reflective Water Surface
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: biome === 'tropical' ? 0x06b6d4 : 0x0284c7,
      normalMap: this.textures.waterNormalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.08,
      metalness: 0.25,
      clearcoat: 0.95,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.88,
    });
    const waterSurface = new THREE.Mesh(new THREE.PlaneGeometry(360, 360), waterMat);
    waterSurface.rotation.x = -Math.PI / 2;
    waterSurface.position.y = -0.14;
    waterSurface.receiveShadow = true;
    this.terrainGroup.add(waterSurface);
    this.waterMesh = waterSurface;

    // Two-Part Instanced Organic Trees (Bark Trunks + Textured Foliage Crowns)
    const treeCount = forestPositions.length * 3 + 55;
    const trunkGeo = new THREE.CylinderGeometry(0.08, 0.14, 0.85, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.92 });
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    trunkInst.castShadow = true;
    trunkInst.receiveShadow = true;

    const crownGeo = new THREE.DodecahedronGeometry(0.62, 1);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 });
    const treeInst = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
    treeInst.castShadow = true;
    treeInst.receiveShadow = true;

    let idx = 0;
    forestPositions.forEach(({ gx, gz }) => {
      const [wx, wz] = gridToWorld(gx, gz);
      const offsets = [
        [-0.95, 0.7],
        [0.9, -0.65],
        [0.15, 0.95],
      ];
      offsets.forEach(([ox, oz], t) => {
        const s = 0.78 + Math.random() * 0.45;
        dummy.position.set(wx + ox, 0.42 * s, wz + oz);
        dummy.scale.set(s, s, s);
        dummy.rotation.y = Math.random() * Math.PI;
        dummy.updateMatrix();
        trunkInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(wx + ox, 1.05 * s, wz + oz);
        dummy.scale.set(s * 1.1, s * 1.15, s * 1.1);
        dummy.updateMatrix();
        treeInst.setMatrixAt(idx, dummy.matrix);

        const col =
          biome === 'arctic'
            ? 0x2d6a6a
            : biome === 'desert'
              ? 0x65a30d
              : t === 0
                ? 0x2e7d32
                : t === 1
                  ? 0x3b8c3b
                  : 0x15803d;
        treeInst.setColorAt(idx, new THREE.Color(col));
        idx++;
      });
    });

    for (; idx < treeCount; idx++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 54 + Math.random() * 28;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      const s = 1.05 + Math.random() * 0.85;

      dummy.position.set(x, 0.42 * s, z);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(x, 1.05 * s, z);
      dummy.scale.set(s * 1.1, s * 1.15, s * 1.1);
      dummy.updateMatrix();
      treeInst.setMatrixAt(idx, dummy.matrix);
      treeInst.setColorAt(idx, new THREE.Color(biome === 'desert' ? 0x4d7c0f : 0x276749));
    }

    trunkInst.instanceMatrix.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    treeInst.instanceMatrix.needsUpdate = true;
    if (treeInst.instanceColor) treeInst.instanceColor.needsUpdate = true;
    treeInst.computeBoundingSphere();
    this.terrainGroup.add(trunkInst, treeInst);

    // Drifting Volumetric 3D Cloud Clusters
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.88,
    });
    for (let c = 0; c < 12; c++) {
      const cg = new THREE.Group();
      const puffs = 3 + (c % 3);
      for (let p = 0; p < puffs; p++) {
        const puff = new THREE.Mesh(
          new THREE.DodecahedronGeometry(2.4 + (p % 2) * 1.1, 1),
          cloudMat,
        );
        puff.position.set((p - 1) * 2.2, Math.sin(p) * 0.5, (p % 2) * 0.8);
        puff.scale.set(1.4, 0.65, 1.1);
        cg.add(puff);
      }
      cg.position.set(-80 + c * 15, 29 + (c % 4) * 3.5, -55 + (c % 5) * 24);
      this.terrainGroup.add(cg);
      this.cloudGroups.push(cg);
    }

    // Night Starfield Dome
    const starCount = 360;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.42;
      const r = 155;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xf8fafc,
      size: 0.85,
      transparent: true,
      opacity: 0,
    });
    this.starPoints = new THREE.Points(starGeo, starMat);
    this.terrainGroup.add(this.starPoints);

    // Locked District Overlays
    INITIAL_DISTRICTS.forEach((d) => {
      if (d.id === 'core') return;
      const w = (d.maxX - d.minX + 1) * TILE_SIZE;
      const h = (d.maxZ - d.minZ + 1) * TILE_SIZE;
      const [x0, z0] = gridToWorld(d.minX, d.minZ);
      const [x1, z1] = gridToWorld(d.maxX, d.maxZ);
      const cx = (x0 + x1) * 0.5;
      const cz = (z0 + z1) * 0.5;

      const overlay = new THREE.Mesh(
        new THREE.PlaneGeometry(w - 0.3, h - 0.3),
        new THREE.MeshBasicMaterial({
          color: 0x0f172a,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
        }),
      );
      overlay.rotation.x = -Math.PI / 2;
      overlay.position.set(cx, 0.08, cz);
      this.terrainGroup.add(overlay);
      this.lockedOverlays.set(d.id, overlay);
    });
  }

  public spawnBurst(gx: number, gz: number, colorHex = 0xfacc15) {
    const [wx, wz] = gridToWorld(gx, gz);
    const count = 26;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = wx + (Math.random() - 0.5) * 1.4;
      positions[i * 3 + 1] = 0.6 + Math.random() * 1.2;
      positions[i * 3 + 2] = wz + (Math.random() - 0.5) * 1.4;
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.2 + Math.random() * 3.5;
      velocities[i * 3] = Math.cos(ang) * spd;
      velocities[i * 3 + 1] = 3.5 + Math.random() * 4.5;
      velocities[i * 3 + 2] = Math.sin(ang) * spd;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: colorHex,
      size: 0.42,
      transparent: true,
      opacity: 1,
    });
    const points = new THREE.Points(geo, mat);
    this.scene.add(points);
    this.bursts.push({ points, velocities, age: 0, maxAge: 0.95 });
  }

  public triggerCombatStrikeEffects(missilesCount: number, jetsCount: number) {
    const launchSource = this.latestStructures.find(
      (s) => s.typeId === 'missile_silo' || s.typeId === 'military_hq' || s.typeId === 'air_base',
    );
    const [sx, sz] = launchSource ? gridToWorld(launchSource.gx, launchSource.gz) : [0, 0];
    const salvoCount = Math.min(6, Math.max(2, missilesCount + Math.ceil(jetsCount / 2)));

    for (let i = 0; i < salvoCount; i++) {
      const mGroup = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.ConeGeometry(0.22, 1.15, 8),
        new THREE.MeshStandardMaterial({
          color: 0xf8fafc,
          emissive: 0xf97316,
          emissiveIntensity: 0.9,
        }),
      );
      body.rotation.x = Math.PI / 2;
      const flame = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
      );
      flame.position.z = -0.6;
      mGroup.add(body, flame);

      const angle = (i / salvoCount) * Math.PI * 1.4 - 0.7;
      const start = new THREE.Vector3(sx + (Math.random() - 0.5) * 3, 1.4, sz + (Math.random() - 0.5) * 3);
      const end = new THREE.Vector3(
        Math.cos(angle) * 58,
        1.0,
        -48 + (Math.random() - 0.5) * 18,
      );
      mGroup.position.copy(start);
      this.scene.add(mGroup);

      this.activeMissiles.push({
        mesh: mGroup,
        start,
        end,
        age: -i * 0.22,
        duration: 1.55,
      });
    }
    this.spawnBurst(launchSource ? launchSource.gx : 11, launchSource ? launchSource.gz : 15, 0xf97316);
  }

  public setTitleMode(active: boolean) {
    this.titleAutoOrbit = active;
  }

  public setCameraPreset(preset: CameraPreset) {
    if (preset === 'overview') {
      this.camTransition = {
        pos: new THREE.Vector3(40, 32, 44),
        target: new THREE.Vector3(0, 0, 0),
      };
    } else if (preset === 'closeup') {
      this.camTransition = {
        pos: new THREE.Vector3(16, 13, 22),
        target: new THREE.Vector3(0, 2, 12),
      };
    } else {
      this.camTransition = {
        pos: new THREE.Vector3(0, 72, 12),
        target: new THREE.Vector3(0, 0, 0),
      };
    }
  }

  public focusOnTile(gx: number, gz: number) {
    const [wx, wz] = gridToWorld(gx, gz);
    this.camTransition = {
      pos: new THREE.Vector3(wx + 18, 18, wz + 20),
      target: new THREE.Vector3(wx, 1, wz),
    };
  }

  public syncState(params: {
    biome: BiomeId;
    structures: PlacedStructure[];
    unlockedDistrictIds: string[];
    tool: ActiveToolMode;
    selectedUid: string | null;
    timeOfDay: number;
    weather: WeatherType;
    simSpeed: number;
    population: number;
    vehicleSkin: 'classic' | 'luxury' | 'futuristic';
  }) {
    if (params.biome !== this.currentBiome) {
      this.rebuildTerrainForBiome(params.biome);
      // Clear cached structure meshes so switching cities cleanly re-renders
      this.structureEntries.forEach((entry) => this.structuresGroup.remove(entry.mesh));
      this.structureEntries.clear();
    }

    this.latestStructures = params.structures;
    this.latestUnlockedIds = params.unlockedDistrictIds;
    this.latestTool = params.tool;
    this.latestSelectedUid = params.selectedUid;
    this.latestTimeOfDay = params.timeOfDay;
    this.latestSimSpeed = params.simSpeed;

    const gridMat = this.gridHelper.material as THREE.Material;
    gridMat.opacity = params.tool.kind === 'inspect' ? 0.08 : 0.24;

    this.lockedOverlays.forEach((mesh, id) => {
      mesh.visible = !params.unlockedDistrictIds.includes(id);
    });

    if (params.weather !== this.currentWeather) {
      this.currentWeather = params.weather;
      this.rebuildWeatherParticles(params.weather);
    }

    const roadSet = new Set<string>();
    const monoSet = new Set<string>();
    params.structures.forEach((s) => {
      if (s.typeId === 'monorail') monoSet.add(`${s.gx},${s.gz}`);
      else if (BUILDING_CATALOG[s.typeId].isRoad) roadSet.add(`${s.gx},${s.gz}`);
    });

    const activeUids = new Set<string>();
    for (const s of params.structures) {
      activeUids.add(s.uid);
      const def = BUILDING_CATALOG[s.typeId];
      const setToCheck = s.typeId === 'monorail' ? monoSet : roadSet;
      const neighborKey = def.isRoad
        ? `${Number(setToCheck.has(`${s.gx},${s.gz - 1}`))}${Number(setToCheck.has(`${s.gx},${s.gz + 1}`))}${Number(setToCheck.has(`${s.gx + 1},${s.gz}`))}${Number(setToCheck.has(`${s.gx - 1},${s.gz}`))}`
        : '';
      const renderKey = `${s.typeId}_L${s.level}_R${s.rotation}_C${s.constructing ? 1 : 0}_${neighborKey}`;

      const existing = this.structureEntries.get(s.uid);
      if (!existing || existing.key !== renderKey) {
        const wasConstructing = existing?.key.includes('_C1_');
        if (existing) {
          this.structuresGroup.remove(existing.mesh);
        }
        let built: { group: THREE.Group; refs: AnimatedStructureRefs };
        if (s.constructing) {
          built = createConstructionModel(s.level, this.textures);
        } else if (def.isRoad) {
          built = createRoadModel(s.typeId, s.rotation, this.textures, {
            n: setToCheck.has(`${s.gx},${s.gz - 1}`),
            s: setToCheck.has(`${s.gx},${s.gz + 1}`),
            e: setToCheck.has(`${s.gx + 1},${s.gz}`),
            w: setToCheck.has(`${s.gx - 1},${s.gz}`),
          });
        } else {
          built = createBuildingModel(s, this.textures);
        }
        const [wx, wz] = gridToWorld(s.gx, s.gz);
        built.group.position.set(wx, 0, wz);
        built.group.scale.set(1, 0.25, 1);
        this.structuresGroup.add(built.group);
        this.structureEntries.set(s.uid, {
          key: renderKey,
          mesh: built.group,
          refs: built.refs,
          spawnScale: 0.25,
          buildProgress: s.buildProgress,
        });

        if (wasConstructing && !s.constructing) {
          this.spawnBurst(s.gx, s.gz, 0x22c55e);
        }
      } else {
        existing.buildProgress = s.buildProgress;
        const [wx, wz] = gridToWorld(s.gx, s.gz);
        existing.mesh.position.set(wx, 0, wz);
      }
    }

    for (const [uid, entry] of this.structureEntries.entries()) {
      if (!activeUids.has(uid)) {
        this.structuresGroup.remove(entry.mesh);
        this.structureEntries.delete(uid);
      }
    }

    if (params.selectedUid) {
      const sel = params.structures.find((s) => s.uid === params.selectedUid);
      if (sel) {
        const [wx, wz] = gridToWorld(sel.gx, sel.gz);
        this.selectionRing.position.set(wx, 0.16, wz);
        this.selectionRing.visible = true;
      } else {
        this.selectionRing.visible = false;
      }
    } else {
      this.selectionRing.visible = false;
    }

    this.trafficSystem.syncWithCity(params.structures, params.population, params.vehicleSkin);
  }

  private rebuildWeatherParticles(weather: WeatherType) {
    if (this.weatherPoints) {
      this.scene.remove(this.weatherPoints);
      this.weatherPoints.geometry.dispose();
      (this.weatherPoints.material as THREE.Material).dispose();
      this.weatherPoints = null;
      this.weatherVelocities = null;
    }
    if (weather !== 'rain' && weather !== 'snow' && weather !== 'storm') return;

    const count = weather === 'snow' ? 1400 : 1800;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 110;
      positions[i * 3 + 1] = Math.random() * 48;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 110;
      velocities[i] = weather === 'snow' ? 3.5 + Math.random() * 2.5 : 22 + Math.random() * 10;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: weather === 'snow' ? 0xf8fafc : 0xbae6fd,
      size: weather === 'snow' ? 0.42 : 0.24,
      transparent: true,
      opacity: weather === 'snow' ? 0.85 : 0.65,
    });
    this.weatherPoints = new THREE.Points(geo, mat);
    this.weatherVelocities = velocities;
    this.scene.add(this.weatherPoints);
  }

  private updateAtmosphere(dt: number, elapsed: number) {
    const t = this.latestTimeOfDay;
    const sunAngle = ((t - 6) / 24) * Math.PI * 2;
    const dayElevation = Math.sin(sunAngle);
    const daylight = THREE.MathUtils.clamp((dayElevation + 0.2) / 1.0, 0, 1);
    const isSunset = t >= 16.5 && t <= 19.5;
    const isSunrise = t >= 5 && t <= 7.5;
    const isNight = daylight < 0.25;

    if (this.currentWeather === 'storm' || this.currentWeather === 'rain') {
      this._skyColor.setHex(isNight ? 0x0b1320 : 0x475569);
    } else if (this.currentWeather === 'fog') {
      this._skyColor.setHex(isNight ? 0x111827 : 0x94a3b8);
    } else if (isNight) {
      this._skyColor.setHex(0x091024);
    } else if (isSunset) {
      this._skyColor.setHex(0xd97757);
    } else if (isSunrise) {
      this._skyColor.setHex(0xf6ad7b);
    } else if (this.currentWeather === 'cloudy') {
      this._skyColor.setHex(0x7aa0bd);
    } else if (this.currentBiome === 'desert') {
      this._skyColor.setHex(0x9bd2f5);
    } else {
      this._skyColor.setHex(0x7cc4f0);
    }

    (this.scene.background as THREE.Color).lerp(this._skyColor, 1 - Math.exp(-3 * dt));
    this._fogColor.copy(this.scene.background as THREE.Color);
    this.fog.color.copy(this._fogColor);

    const targetFogDensity =
      this.currentWeather === 'fog'
        ? 0.014
        : this.currentWeather === 'storm' || this.currentWeather === 'rain'
          ? 0.0085
          : this.currentWeather === 'snow'
            ? 0.0075
            : 0.0038;
    this.fog.density = THREE.MathUtils.lerp(this.fog.density, targetFogDensity, 1 - Math.exp(-3 * dt));

    this.sunLight.position.set(Math.cos(sunAngle) * 65, Math.max(12, Math.sin(sunAngle) * 68), 32);
    if (isNight) {
      this.sunLight.color.setHex(0x7da2d4);
      this.sunLight.intensity = 0.55;
      this.hemiLight.intensity = 0.42;
      this.hemiLight.color.setHex(0x334155);
    } else if (isSunset || isSunrise) {
      this.sunLight.color.setHex(0xffa96b);
      this.sunLight.intensity = 1.45;
      this.hemiLight.intensity = 0.72;
      this.hemiLight.color.setHex(0xffd2a6);
    } else {
      this.sunLight.color.setHex(0xfff6e0);
      this.sunLight.intensity =
        this.currentWeather === 'storm' || this.currentWeather === 'rain' ? 0.9 : 1.9;
      this.hemiLight.intensity = 0.88;
      this.hemiLight.color.setHex(0xbbe6ff);
    }

    if (this.currentWeather === 'storm') {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.sunLight.intensity = 4.2;
        this.lightningTimer = 3.5 + Math.random() * 6;
      }
    }

    const nightGlow = isNight ? 1.55 : isSunset ? 0.45 : 0.0;
    const signalCycle = Math.floor(elapsed * 0.45) % 3;
    const signalColor = signalCycle === 0 ? 0x22c55e : signalCycle === 1 ? 0xfacc15 : 0xef4444;

    if (this.starPoints) {
      (this.starPoints.material as THREE.PointsMaterial).opacity = THREE.MathUtils.lerp(
        (this.starPoints.material as THREE.PointsMaterial).opacity,
        isNight ? 0.85 : 0,
        1 - Math.exp(-3 * dt),
      );
    }

    for (const cg of this.cloudGroups) {
      cg.position.x += dt * 1.15;
      if (cg.position.x > 95) cg.position.x = -95;
    }

    this.structureEntries.forEach((entry) => {
      // Smooth spring pop-in animation
      if (entry.spawnScale < 1) {
        entry.spawnScale = THREE.MathUtils.lerp(entry.spawnScale, 1, 1 - Math.exp(-10 * dt));
        if (entry.spawnScale > 0.995) entry.spawnScale = 1;
        entry.mesh.scale.set(1, entry.spawnScale, 1);
      }

      const { refs } = entry;
      for (const mat of refs.nightMaterials) {
        mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, nightGlow, 1 - Math.exp(-4 * dt));
      }
      if (refs.risingCore) {
        const targetY = Math.max(0.1, entry.buildProgress);
        refs.risingCore.scale.y = THREE.MathUtils.lerp(refs.risingCore.scale.y, targetY, 1 - Math.exp(-6 * dt));
      }
      if (refs.workers) {
        refs.workers.forEach((w, idx) => {
          const dir = idx === 0 ? 1 : -1;
          const phase = elapsed * 2.1 + idx * 2;
          const stride = Math.sin(elapsed * 10 + idx);
          const vx = Math.cos(phase);
          w.root.position.x = Math.sin(phase) * 1.35 * dir;
          w.root.position.y = 0.14 + Math.abs(stride) * 0.025;
          w.root.rotation.y = vx * dir >= 0 ? Math.PI / 2 : -Math.PI / 2;
          w.leftLeg.rotation.x = stride * 0.55;
          w.rightLeg.rotation.x = -stride * 0.55;
          w.leftArm.rotation.x = -stride * 0.45;
          w.rightArm.rotation.x = stride * 0.45;
        });
      }
      if (refs.craneBoom) {
        refs.craneBoom.rotation.y = Math.sin(elapsed * 0.85) * 1.1;
      }
      if (refs.windTurbines) {
        refs.windTurbines.forEach((t, i) => {
          t.rotation.z -= dt * (2.6 + i * 0.3);
        });
      }
      if (refs.radarDish) {
        refs.radarDish.rotation.y += dt * 1.6;
      }
      if (refs.ferrisWheel) {
        refs.ferrisWheel.rotation.z += dt * 0.42;
      }
      if (refs.fountainJet) {
        const pulse = 0.75 + Math.sin(elapsed * 5.2) * 0.25;
        refs.fountainJet.scale.set(1, pulse, 1);
      }
      if (refs.trafficSignal) {
        refs.trafficSignal.color.setHex(signalColor);
        refs.trafficSignal.emissive.setHex(signalColor);
      }
      if (refs.rocketMesh) {
        refs.rocketMesh.position.y = 0.55 + Math.abs(Math.sin(elapsed * 0.6)) * 0.15;
      }
      if (refs.beaconLights) {
        const blink = Math.sin(elapsed * 5.5) > 0 ? 1.8 : 0.25;
        refs.beaconLights.forEach((b) => {
          (b.material as THREE.MeshStandardMaterial).emissiveIntensity = blink;
        });
      }
    });

    // Selection ring spin pulse
    if (this.selectionRing.visible) {
      this.selectionRing.rotation.z = Math.PI / 4 + elapsed * 0.9;
    }

    // Water ripple animation
    this.textures.waterNormalMap.offset.x += dt * 0.035;
    this.textures.waterNormalMap.offset.y += dt * 0.025;
    if (this.waterMesh) {
      const wMat = this.waterMesh.material as THREE.MeshStandardMaterial;
      wMat.color.setHex(isNight ? 0x0c3457 : this.currentBiome === 'tropical' ? 0x06b6d4 : 0x0ea5e9);
    }

    // Burst particles update
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.age += dt;
      if (b.age >= b.maxAge) {
        this.scene.remove(b.points);
        b.points.geometry.dispose();
        (b.points.material as THREE.Material).dispose();
        this.bursts.splice(i, 1);
        continue;
      }
      const posAttr = b.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let p = 0; p < arr.length / 3; p++) {
        arr[p * 3] += b.velocities[p * 3] * dt;
        arr[p * 3 + 1] += b.velocities[p * 3 + 1] * dt;
        arr[p * 3 + 2] += b.velocities[p * 3 + 2] * dt;
        b.velocities[p * 3 + 1] -= 9.8 * dt;
      }
      posAttr.needsUpdate = true;
      (b.points.material as THREE.PointsMaterial).opacity = 1 - b.age / b.maxAge;
    }

    // Active arcing combat missiles + impact explosions
    for (let i = this.activeMissiles.length - 1; i >= 0; i--) {
      const m = this.activeMissiles[i];
      m.age += dt;
      if (m.age < 0) {
        m.mesh.visible = false;
        continue;
      }
      m.mesh.visible = true;
      const tNorm = Math.min(1, m.age / m.duration);
      const prevT = Math.max(0, tNorm - 0.04);
      const arcH = 22;

      const curPos = new THREE.Vector3().lerpVectors(m.start, m.end, tNorm);
      curPos.y += Math.sin(tNorm * Math.PI) * arcH;
      const prevPos = new THREE.Vector3().lerpVectors(m.start, m.end, prevT);
      prevPos.y += Math.sin(prevT * Math.PI) * arcH;

      m.mesh.position.copy(curPos);
      m.mesh.lookAt(curPos.clone().add(curPos.clone().sub(prevPos)));

      if (tNorm >= 1) {
        const [gx, gz] = worldToGrid(m.end.x, m.end.z);
        this.spawnBurst(Math.max(0, Math.min(GRID_SIZE - 1, gx)), Math.max(0, Math.min(GRID_SIZE - 1, gz)), 0xef4444);
        this.scene.remove(m.mesh);
        this.activeMissiles.splice(i, 1);
      }
    }

    // Weather particles fall
    if (this.weatherPoints && this.weatherVelocities) {
      const posAttr = this.weatherPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const isSnow = this.currentWeather === 'snow';
      for (let i = 0; i < this.weatherVelocities.length; i++) {
        arr[i * 3 + 1] -= this.weatherVelocities[i] * dt;
        if (isSnow) {
          arr[i * 3] += Math.sin(elapsed + i) * dt * 0.9;
        }
        if (arr[i * 3 + 1] < 0) {
          arr[i * 3 + 1] = 48;
        }
      }
      posAttr.needsUpdate = true;
    }
  }

  private bindEvents() {
    const dom = this.renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - this.lastHoverCheck < 35) return;
      this.lastHoverCheck = now;

      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);

      if (this.raycaster.ray.intersectPlane(this.groundPlane, this._tmpVec3)) {
        const [gx, gz] = worldToGrid(this._tmpVec3.x, this._tmpVec3.z);
        if (gx >= 0 && gz >= 0 && gx < GRID_SIZE && gz < GRID_SIZE) {
          this.updateHoverPreview(gx, gz);
          this.callbacks.onHoverTileChange?.(gx, gz);
          return;
        }
      }
      this.hoverPreviewGroup.visible = false;
      this.callbacks.onHoverTileChange?.(null, null);
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (dist > 8) return;

      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);

      if (this.raycaster.ray.intersectPlane(this.groundPlane, this._tmpVec3)) {
        const [gx, gz] = worldToGrid(this._tmpVec3.x, this._tmpVec3.z);
        if (gx >= 0 && gz >= 0 && gx < GRID_SIZE && gz < GRID_SIZE) {
          const hit = this.latestStructures.find((s) => s.gx === gx && s.gz === gz);
          this.callbacks.onTileTap(gx, gz, hit ? hit.uid : null);
        }
      }
    };

    const onResize = () => {
      if (this.disposed) return;
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    window.addEventListener('resize', onResize);

    this.cleanupEvents = () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
    };
  }

  private cleanupEvents = () => {};

  private updateHoverPreview(gx: number, gz: number) {
    if (this.latestTool.kind === 'inspect') {
      this.hoverPreviewGroup.visible = false;
      return;
    }
    const [wx, wz] = gridToWorld(gx, gz);
    this.hoverPreviewGroup.position.set(wx, 0, wz);
    this.hoverPreviewGroup.visible = true;

    const terrainMap = getTerrainForBiome(this.currentBiome || 'valley');
    let valid = true;
    if (this.latestTool.kind === 'build') {
      valid = canPlaceOnTile(
        this.latestTool.typeId,
        gx,
        gz,
        this.latestStructures,
        this.latestUnlockedIds,
        terrainMap,
      ).ok;
    } else if (this.latestTool.kind === 'move') {
      const moving = this.latestStructures.find(
        (s) => s.uid === (this.latestTool as { structureUid: string }).structureUid,
      );
      if (moving) {
        valid = canPlaceOnTile(
          moving.typeId,
          gx,
          gz,
          this.latestStructures,
          this.latestUnlockedIds,
          terrainMap,
          moving.uid,
        ).ok;
      }
    } else if (this.latestTool.kind === 'demolish' || this.latestTool.kind === 'upgrade') {
      valid = Boolean(this.latestStructures.find((s) => s.gx === gx && s.gz === gz));
    } else {
      valid = isTileUnlocked(gx, gz, this.latestUnlockedIds);
    }

    this.hoverCursorMesh.material = valid ? this.hoverValidMat : this.hoverInvalidMat;
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const poll = () => {
      if (this.disposed) return;
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    const elapsed = this.clock.elapsedTime;

    if (this.titleAutoOrbit) {
      const angle = elapsed * 0.14;
      this.camera.position.set(Math.cos(angle) * 44, 28, Math.sin(angle) * 44);
      this.controls.target.set(0, 1, 0);
    } else if (this.camTransition) {
      const damp = 1 - Math.exp(-5.5 * dt);
      this.camera.position.lerp(this.camTransition.pos, damp);
      this.controls.target.lerp(this.camTransition.target, damp);
      if (this.camera.position.distanceTo(this.camTransition.pos) < 0.2) {
        this.camTransition = null;
      }
    }

    this.controls.update();
    this.updateAtmosphere(dt, elapsed);

    const isNight = this.latestTimeOfDay < 6 || this.latestTimeOfDay > 19;
    this.trafficSystem.update(dt, isNight, this.latestSimSpeed, elapsed);

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.cleanupEvents();
    this.controls.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
