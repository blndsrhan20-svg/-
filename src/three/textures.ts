import * as THREE from 'three';

export interface ProceduralTexturePack {
  glassFacadeMap: THREE.CanvasTexture;
  glassFacadeEmissive: THREE.CanvasTexture;
  glassRoughnessMap: THREE.CanvasTexture;
  residentialWallMap: THREE.CanvasTexture;
  residentialEmissive: THREE.CanvasTexture;
  brickWallMap: THREE.CanvasTexture;
  stonePlazaMap: THREE.CanvasTexture;
  asphaltMap: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  mountainRockMap: THREE.CanvasTexture;
  waterNormalMap: THREE.CanvasTexture;
  helipadMap: THREE.CanvasTexture;
  stadiumPitchMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function hash2D(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTexturePack {
  // 1. High-detail Skyscraper Curtain-Wall Glass + Spandrels + Night Interior Glow + Roughness Map
  const [gCanvas, gCtx] = makeCanvas(512, 512);
  const [geCanvas, geCtx] = makeCanvas(512, 512);
  const [grRoughCanvas, grRoughCtx] = makeCanvas(512, 512);

  gCtx.fillStyle = '#1b2b3f';
  gCtx.fillRect(0, 0, 512, 512);
  geCtx.fillStyle = '#000000';
  geCtx.fillRect(0, 0, 512, 512);
  grRoughCtx.fillStyle = '#404040';
  grRoughCtx.fillRect(0, 0, 512, 512);

  const gCols = 10;
  const gRows = 20;
  const cw = 512 / gCols;
  const rh = 512 / gRows;

  for (let r = 0; r < gRows; r++) {
    // Structural spandrel floor band
    gCtx.fillStyle = '#253549';
    gCtx.fillRect(0, r * rh, 512, 5);
    grRoughCtx.fillStyle = '#999999';
    grRoughCtx.fillRect(0, r * rh, 512, 5);

    for (let c = 0; c < gCols; c++) {
      const frac = hash2D(c + 1.3, r + 4.7);
      const frac2 = hash2D(c * 2.1, r * 3.9);
      const x = c * cw + 3;
      const y = r * rh + 6;
      const w = cw - 5;
      const h = rh - 8;

      // Sky reflection gradient per window pane
      const grad = gCtx.createLinearGradient(x, y, x, y + h);
      const skyTint = 72 + Math.floor(frac * 55);
      grad.addColorStop(0, `rgb(${skyTint + 26}, ${skyTint + 66}, ${skyTint + 105})`);
      grad.addColorStop(0.55, `rgb(${skyTint}, ${skyTint + 40}, ${skyTint + 78})`);
      grad.addColorStop(1, `rgb(${Math.max(25, skyTint - 22)}, ${skyTint + 12}, ${skyTint + 42})`);
      gCtx.fillStyle = grad;
      gCtx.fillRect(x, y, w, h);

      // Subtle interior blinds on some windows
      if (frac2 > 0.62) {
        gCtx.fillStyle = 'rgba(18, 28, 42, 0.35)';
        gCtx.fillRect(x, y, w, h * (0.3 + frac * 0.4));
      }

      // Glossy glass roughness vs matte mullion frame
      grRoughCtx.fillStyle = '#1d1d1d';
      grRoughCtx.fillRect(x, y, w, h);

      // Crisp metallic mullion edge highlight
      gCtx.fillStyle = 'rgba(200, 225, 250, 0.25)';
      gCtx.fillRect(x, y, w, 1.5);
      gCtx.fillRect(x, y, 1.5, h);

      // Realistic varied night room illumination
      if (frac > 0.34) {
        const warm =
          frac > 0.82
            ? '#fff1c1'
            : frac > 0.62
              ? '#ffd68a'
              : frac > 0.48
                ? '#bae6fd'
                : '#ffe4a8';
        geCtx.fillStyle = warm;
        geCtx.fillRect(x + 2, y + 2, w - 4, h - 4);
        // Ceiling light bar inside room
        geCtx.fillStyle = '#ffffff';
        geCtx.fillRect(x + 4, y + 3, w - 8, 2);
      }
    }
  }

  const glassFacadeMap = new THREE.CanvasTexture(gCanvas);
  glassFacadeMap.colorSpace = THREE.SRGBColorSpace;
  glassFacadeMap.wrapS = THREE.RepeatWrapping;
  glassFacadeMap.wrapT = THREE.RepeatWrapping;
  glassFacadeMap.anisotropy = maxAnisotropy;

  const glassFacadeEmissive = new THREE.CanvasTexture(geCanvas);
  glassFacadeEmissive.colorSpace = THREE.SRGBColorSpace;
  glassFacadeEmissive.wrapS = THREE.RepeatWrapping;
  glassFacadeEmissive.wrapT = THREE.RepeatWrapping;
  glassFacadeEmissive.anisotropy = maxAnisotropy;

  const glassRoughnessMap = new THREE.CanvasTexture(grRoughCanvas);
  glassRoughnessMap.wrapS = THREE.RepeatWrapping;
  glassRoughnessMap.wrapT = THREE.RepeatWrapping;
  glassRoughnessMap.anisotropy = maxAnisotropy;

  // 2. Detailed Architectural Residential Facade (limestone/stucco + framed recessed windows + blinds)
  const [rwCanvas, rwCtx] = makeCanvas(512, 512);
  const [reCanvas, reCtx] = makeCanvas(512, 512);
  rwCtx.fillStyle = '#dfd6c8';
  rwCtx.fillRect(0, 0, 512, 512);
  reCtx.fillStyle = '#000000';
  reCtx.fillRect(0, 0, 512, 512);

  // Subtle plaster grain
  for (let i = 0; i < 2500; i++) {
    const shade = 205 + Math.floor(hash2D(i, i * 0.37) * 32);
    rwCtx.fillStyle = `rgb(${shade}, ${shade - 8}, ${shade - 20})`;
    rwCtx.fillRect(hash2D(i, 1) * 512, hash2D(i, 2) * 512, 2, 2);
  }

  const rRows = 10;
  const rCols = 8;
  const rW = 512 / rCols;
  const rH = 512 / rRows;
  for (let r = 0; r < rRows; r++) {
    // Architectural cornice floor ledge
    rwCtx.fillStyle = '#bfb3a1';
    rwCtx.fillRect(0, r * rH, 512, 5);
    rwCtx.fillStyle = '#eee6da';
    rwCtx.fillRect(0, r * rH + 5, 512, 2);

    for (let c = 0; c < rCols; c++) {
      const frac = hash2D(c * 3.1, r * 7.7);
      const wx = c * rW + 12;
      const wy = r * rH + 12;
      const ww = rW - 24;
      const wh = rH - 18;

      // Shadowed recessed sill & frame
      rwCtx.fillStyle = '#5b6472';
      rwCtx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
      rwCtx.fillStyle = '#cbd5e1';
      rwCtx.fillRect(wx - 3, wy + wh + 1, ww + 6, 4);

      const wg = rwCtx.createLinearGradient(wx, wy, wx, wy + wh);
      wg.addColorStop(0, '#507aa6');
      wg.addColorStop(1, '#263a52');
      rwCtx.fillStyle = wg;
      rwCtx.fillRect(wx, wy, ww, wh);

      // Center window mullion cross
      rwCtx.fillStyle = '#e2e8f0';
      rwCtx.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
      rwCtx.fillRect(wx, wy + wh * 0.45, ww, 2);

      if (frac > 0.3) {
        reCtx.fillStyle = frac > 0.65 ? '#ffdf8c' : '#ffe8ac';
        reCtx.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
      }
    }
  }

  const residentialWallMap = new THREE.CanvasTexture(rwCanvas);
  residentialWallMap.colorSpace = THREE.SRGBColorSpace;
  residentialWallMap.wrapS = THREE.RepeatWrapping;
  residentialWallMap.wrapT = THREE.RepeatWrapping;
  residentialWallMap.anisotropy = maxAnisotropy;

  const residentialEmissive = new THREE.CanvasTexture(reCanvas);
  residentialEmissive.colorSpace = THREE.SRGBColorSpace;
  residentialEmissive.wrapS = THREE.RepeatWrapping;
  residentialEmissive.wrapT = THREE.RepeatWrapping;
  residentialEmissive.anisotropy = maxAnisotropy;

  // 3. Detailed Brick Facade Texture (for villas, factories, cafes, townhomes)
  const [bCanvas, bCtx] = makeCanvas(256, 256);
  bCtx.fillStyle = '#9b8c7c'; // mortar
  bCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 16; row++) {
    const offset = row % 2 === 0 ? 0 : 16;
    for (let col = -1; col < 9; col++) {
      const f = hash2D(col + row * 11, row);
      const r = 148 + Math.floor(f * 38);
      const g = 74 + Math.floor(f * 26);
      const b = 52 + Math.floor(f * 20);
      bCtx.fillStyle = `rgb(${r},${g},${b})`;
      bCtx.fillRect(col * 32 + offset + 1, row * 16 + 1, 30, 14);
    }
  }
  const brickWallMap = new THREE.CanvasTexture(bCanvas);
  brickWallMap.colorSpace = THREE.SRGBColorSpace;
  brickWallMap.wrapS = THREE.RepeatWrapping;
  brickWallMap.wrapT = THREE.RepeatWrapping;
  brickWallMap.anisotropy = maxAnisotropy;

  // 4. Stone / Marble Plaza Pavement Texture
  const [stCanvas, stCtx] = makeCanvas(256, 256);
  stCtx.fillStyle = '#9aa5b1';
  stCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const f = hash2D(x * 5, y * 9);
      const v = 165 + Math.floor(f * 32);
      stCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      stCtx.fillRect(x * 32 + 1, y * 32 + 1, 30, 30);
    }
  }
  const stonePlazaMap = new THREE.CanvasTexture(stCanvas);
  stonePlazaMap.colorSpace = THREE.SRGBColorSpace;
  stonePlazaMap.wrapS = THREE.RepeatWrapping;
  stonePlazaMap.wrapT = THREE.RepeatWrapping;
  stonePlazaMap.anisotropy = maxAnisotropy;

  // 5. Realistic Asphalt Texture with aggregate speckle & subtle tire wear
  const [aCanvas, aCtx] = makeCanvas(256, 256);
  aCtx.fillStyle = '#2b3038';
  aCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const f = hash2D(i, i * 0.13);
    const shade = 32 + Math.floor(f * 32);
    aCtx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 6})`;
    aCtx.fillRect(hash2D(i, 3) * 256, hash2D(i, 7) * 256, 2, 2);
  }
  const asphaltMap = new THREE.CanvasTexture(aCanvas);
  asphaltMap.colorSpace = THREE.SRGBColorSpace;
  asphaltMap.wrapS = THREE.RepeatWrapping;
  asphaltMap.wrapT = THREE.RepeatWrapping;
  asphaltMap.anisotropy = maxAnisotropy;

  // 6. Rich Natural Grass & Clover Terrain Texture
  const [grCanvas, grCtx] = makeCanvas(512, 512);
  grCtx.fillStyle = '#4f8f42';
  grCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const f = hash2D(i, i * 0.21);
    const x = hash2D(i, 11) * 512;
    const y = hash2D(i, 19) * 512;
    const g = 105 + Math.floor(f * 58);
    const r = 56 + Math.floor(f * 36);
    const b = 42 + Math.floor(f * 26);
    grCtx.fillStyle = `rgb(${r},${g},${b})`;
    grCtx.fillRect(x, y, 3, 4);
  }
  const grassMap = new THREE.CanvasTexture(grCanvas);
  grassMap.colorSpace = THREE.SRGBColorSpace;
  grassMap.wrapS = THREE.RepeatWrapping;
  grassMap.wrapT = THREE.RepeatWrapping;
  grassMap.repeat.set(16, 16);
  grassMap.anisotropy = maxAnisotropy;

  // 7. Stratified Mountain Cliff Rock Texture
  const [mCanvas, mCtx] = makeCanvas(256, 256);
  mCtx.fillStyle = '#5c6470';
  mCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 3) {
    const band = Math.sin(y * 0.14) * 14 + (hash2D(y, 5) - 0.5) * 18;
    const base = Math.max(55, Math.min(140, Math.round(92 + band)));
    mCtx.fillStyle = `rgb(${base + 4}, ${base + 2}, ${base})`;
    mCtx.fillRect(0, y, 256, 3);
  }
  for (let i = 0; i < 1600; i++) {
    const f = hash2D(i, 9.2);
    const v = 50 + Math.floor(f * 85);
    mCtx.fillStyle = `rgba(${v}, ${v}, ${v + 4}, 0.35)`;
    mCtx.fillRect(hash2D(i, 2.3) * 256, hash2D(i, 6.1) * 256, 4, 2);
  }
  const mountainRockMap = new THREE.CanvasTexture(mCanvas);
  mountainRockMap.colorSpace = THREE.SRGBColorSpace;
  mountainRockMap.wrapS = THREE.RepeatWrapping;
  mountainRockMap.wrapT = THREE.RepeatWrapping;
  mountainRockMap.repeat.set(4, 3);
  mountainRockMap.anisotropy = maxAnisotropy;

  // 8. Water multi-wave normal map
  const [wCanvas, wCtx] = makeCanvas(256, 256);
  wCtx.fillStyle = '#8080ff';
  wCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const nx =
        128 +
        Math.sin(x * 0.1 + y * 0.07) * 26 +
        Math.cos(x * 0.22 - y * 0.16) * 16;
      const ny =
        128 +
        Math.cos(y * 0.12 - x * 0.05) * 26 +
        Math.sin(y * 0.25 + x * 0.18) * 16;
      wCtx.fillStyle = `rgb(${Math.round(nx)}, ${Math.round(ny)}, 245)`;
      wCtx.fillRect(x, y, 2, 2);
    }
  }
  const waterNormalMap = new THREE.CanvasTexture(wCanvas);
  waterNormalMap.wrapS = THREE.RepeatWrapping;
  waterNormalMap.wrapT = THREE.RepeatWrapping;
  waterNormalMap.repeat.set(9, 9);

  // 9. Helipad H texture
  const [hCanvas, hCtx] = makeCanvas(256, 256);
  hCtx.fillStyle = '#334155';
  hCtx.fillRect(0, 0, 256, 256);
  hCtx.strokeStyle = '#facc15';
  hCtx.lineWidth = 14;
  hCtx.beginPath();
  hCtx.arc(128, 128, 96, 0, Math.PI * 2);
  hCtx.stroke();
  hCtx.setLineDash([12, 10]);
  hCtx.strokeStyle = '#ffffff';
  hCtx.lineWidth = 4;
  hCtx.beginPath();
  hCtx.arc(128, 128, 114, 0, Math.PI * 2);
  hCtx.stroke();
  hCtx.setLineDash([]);
  hCtx.fillStyle = '#f8fafc';
  hCtx.fillRect(84, 68, 22, 120);
  hCtx.fillRect(150, 68, 22, 120);
  hCtx.fillRect(84, 117, 88, 22);
  const helipadMap = new THREE.CanvasTexture(hCanvas);
  helipadMap.colorSpace = THREE.SRGBColorSpace;
  helipadMap.anisotropy = maxAnisotropy;

  // 10. Detailed Stadium Football Pitch
  const [sCanvas, sCtx] = makeCanvas(512, 512);
  sCtx.fillStyle = '#1f7a1f';
  sCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 12; i++) {
    sCtx.fillStyle = i % 2 === 0 ? '#269426' : '#1e761e';
    sCtx.fillRect(0, i * (512 / 12), 512, 512 / 12);
  }
  sCtx.strokeStyle = '#ffffff';
  sCtx.lineWidth = 6;
  sCtx.strokeRect(36, 36, 440, 440);
  sCtx.beginPath();
  sCtx.moveTo(36, 256);
  sCtx.lineTo(476, 256);
  sCtx.stroke();
  sCtx.beginPath();
  sCtx.arc(256, 256, 56, 0, Math.PI * 2);
  sCtx.stroke();
  sCtx.strokeRect(144, 36, 224, 72);
  sCtx.strokeRect(144, 404, 224, 72);
  const stadiumPitchMap = new THREE.CanvasTexture(sCanvas);
  stadiumPitchMap.colorSpace = THREE.SRGBColorSpace;
  stadiumPitchMap.anisotropy = maxAnisotropy;

  // 11. Soft radial contact shadow
  const [cCanvas, cCtx] = makeCanvas(128, 128);
  const grad = cCtx.createRadialGradient(64, 64, 10, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.58)');
  grad.addColorStop(0.65, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(cCanvas);

  return {
    glassFacadeMap,
    glassFacadeEmissive,
    glassRoughnessMap,
    residentialWallMap,
    residentialEmissive,
    brickWallMap,
    stonePlazaMap,
    asphaltMap,
    grassMap,
    mountainRockMap,
    waterNormalMap,
    helipadMap,
    stadiumPitchMap,
    contactShadowMap,
  };
}
