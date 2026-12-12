import * as THREE from 'three';

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

function addOrganicNoise(ctx, w, h, count, minV, maxV, alpha = 0.08, maxSize = 3) {
  for (let i = 0; i < count; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const v = minV + Math.floor(Math.random() * (maxV - minV));
    const s = 1 + Math.random() * maxSize;
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha})`;
    ctx.fillRect(x, y, s, s);
  }
}

/**
 * Weathered painted industrial metal (for cranes, red ridge monitors, ship hulls, rust primer)
 * Returns { map, bumpMap, roughnessMap }
 */
export function createWeatheredSteelPBR(hexColor, { rustAmount = 0.25, grime = 0.22, repeatX = 4, repeatY = 4 } = {}) {
  const size = 512;
  const base = new THREE.Color(hexColor);
  const r0 = Math.round(base.r * 255);
  const g0 = Math.round(base.g * 255);
  const b0 = Math.round(base.b * 255);

  // Albedo map
  const { canvas: cAlb, ctx: ctxA } = makeCanvas(size, size);
  ctxA.fillStyle = `rgb(${r0},${g0},${b0})`;
  ctxA.fillRect(0, 0, size, size);

  // Subtle tonal patches (sun-fading & uneven paint weathering)
  for (let i = 0; i < 65; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rad = 24 + Math.random() * 85;
    const grad = ctxA.createRadialGradient(x, y, 2, x, y, rad);
    const bright = Math.random() > 0.5 ? 245 : 35;
    grad.addColorStop(0, `rgba(${bright},${bright},${bright},${0.06 * grime})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctxA.fillStyle = grad;
    ctxA.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  // Vertical rain-streak grime & subtle rust mottling
  for (let i = 0; i < Math.floor(240 * rustAmount); i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 2 + Math.random() * 6;
    const h = 14 + Math.random() * 55;
    ctxA.fillStyle = `rgba(92, 46, 30, ${0.06 + Math.random() * 0.1 * rustAmount})`;
    ctxA.fillRect(x, y, w, h);
  }

  // Welded steel plate panel seams
  ctxA.strokeStyle = 'rgba(20, 24, 28, 0.22)';
  ctxA.lineWidth = 2;
  for (let p = 0; p < size; p += 128) {
    ctxA.beginPath();
    ctxA.moveTo(p, 0);
    ctxA.lineTo(p, size);
    ctxA.stroke();
    ctxA.beginPath();
    ctxA.moveTo(0, p);
    ctxA.lineTo(size, p);
    ctxA.stroke();
  }

  addOrganicNoise(ctxA, size, size, 3200, 40, 210, 0.055, 2.5);

  // Roughness + Bump map (shared height-like micro-roughness)
  const { canvas: cRough, ctx: ctxR } = makeCanvas(size, size);
  ctxR.fillStyle = '#9c9c9c';
  ctxR.fillRect(0, 0, size, size);
  addOrganicNoise(ctxR, size, size, 4500, 70, 220, 0.18, 3);
  ctxR.strokeStyle = '#404040';
  ctxR.lineWidth = 2;
  for (let p = 0; p < size; p += 128) {
    ctxR.strokeRect(p, 0, 128, size);
  }

  const map = new THREE.CanvasTexture(cAlb);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const roughMap = new THREE.CanvasTexture(cRough);
  roughMap.wrapS = roughMap.wrapT = THREE.RepeatWrapping;
  roughMap.repeat.set(repeatX, repeatY);

  return { map, roughnessMap: roughMap, bumpMap: roughMap };
}

/**
 * Realistic sun-weathered off-white ribbed metal industrial roof (warm off-white + rain-stained seams + bump)
 */
export function createWhiteRoofPBR(repeatX = 12, repeatY = 18) {
  const size = 512;
  const { canvas: cAlb, ctx: ctxA } = makeCanvas(size, size);
  const { canvas: cBump, ctx: ctxB } = makeCanvas(size, size);

  // Warm sun-exposed off-white metal (never pure #ffffff!)
  ctxA.fillStyle = '#e5e6e3';
  ctxA.fillRect(0, 0, size, size);

  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, size, size);

  // Standing-seam metal ribs
  for (let y = 0; y < size; y += 16) {
    ctxA.fillStyle = 'rgba(95, 102, 108, 0.22)';
    ctxA.fillRect(0, y, size, 2.5);
    ctxA.fillStyle = 'rgba(255, 255, 250, 0.5)';
    ctxA.fillRect(0, y + 2.5, size, 2);

    ctxB.fillStyle = '#d8d8d8';
    ctxB.fillRect(0, y, size, 3);
    ctxB.fillStyle = '#484848';
    ctxB.fillRect(0, y + 3, size, 2);
  }

  // Structural bay overlap seams with subtle dust/rain accumulation
  for (let x = 0; x < size; x += 128) {
    const grad = ctxA.createLinearGradient(x - 6, 0, x + 12, 0);
    grad.addColorStop(0, 'rgba(90, 95, 92, 0)');
    grad.addColorStop(0.4, 'rgba(82, 86, 84, 0.34)');
    grad.addColorStop(1, 'rgba(90, 95, 92, 0)');
    ctxA.fillStyle = grad;
    ctxA.fillRect(x - 6, 0, 18, size);
  }

  // Subtle dusty patches across roof panels
  for (let i = 0; i < 40; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 25 + Math.random() * 65;
    const g = ctxA.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(135, 132, 122, 0.09)');
    g.addColorStop(1, 'rgba(135, 132, 122, 0)');
    ctxA.fillStyle = g;
    ctxA.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Weathered translucent skylight panels
  ctxA.fillStyle = 'rgba(182, 198, 206, 0.42)';
  ctxA.fillRect(54, 0, 15, size);
  ctxA.fillRect(310, 0, 15, size);

  addOrganicNoise(ctxA, size, size, 2400, 110, 210, 0.04, 2);

  const map = new THREE.CanvasTexture(cAlb);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 16;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatX, repeatY);

  return { map, bumpMap };
}

/**
 * Weathered off-white corrugated wall cladding
 */
export function createCladdingTexture(base = '#e2e4e6', repeatX = 22, repeatY = 3) {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);

  const cols = 12;
  const cw = 256 / cols;
  for (let i = 0; i < cols; i++) {
    ctx.fillStyle = 'rgba(55, 62, 68, 0.11)';
    ctx.fillRect(i * cw, 0, 2.5, 256);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.fillRect(i * cw + 2.5, 0, 2, 256);
  }

  // Subtle ground-splash dirt gradient at bottom
  const dirt = ctx.createLinearGradient(0, 190, 0, 256);
  dirt.addColorStop(0, 'rgba(95, 92, 85, 0)');
  dirt.addColorStop(1, 'rgba(85, 82, 74, 0.22)');
  ctx.fillStyle = dirt;
  ctx.fillRect(0, 190, 256, 66);

  addOrganicNoise(ctx, 256, 256, 1200, 90, 190, 0.04, 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Industrial workshop side wall with realistic weathered windows & muted terracotta mullions
 */
export function createFactoryWindowWallTexture(repeatX = 10) {
  const { canvas, ctx } = makeCanvas(512, 512);
  ctx.fillStyle = '#e0e3e5';
  ctx.fillRect(0, 0, 512, 512);

  for (let x = 0; x < 512; x += 16) {
    ctx.fillStyle = 'rgba(40, 48, 54, 0.08)';
    ctx.fillRect(x, 0, 2.5, 512);
  }

  // Clerestory polycarbonate daylight strip
  ctx.fillStyle = '#bacbd4';
  ctx.fillRect(0, 72, 512, 32);

  // Dark reflective industrial window band
  const winTop = 192;
  const winH = 186;
  const wGrad = ctx.createLinearGradient(0, winTop, 0, winTop + winH);
  wGrad.addColorStop(0, '#364b5c');
  wGrad.addColorStop(0.5, '#253542');
  wGrad.addColorStop(1, '#1d2a35');
  ctx.fillStyle = wGrad;
  ctx.fillRect(24, winTop, 464, winH);

  // Muted architectural red-oxide steel frame lines
  ctx.fillStyle = '#b8422a';
  ctx.fillRect(20, winTop - 6, 472, 7);
  ctx.fillRect(20, winTop + winH, 472, 7);
  for (let x = 24; x <= 488; x += 77.3) {
    ctx.fillRect(x - 2.5, winTop, 5, winH);
  }

  ctx.fillStyle = '#8b99a6';
  for (let y = winTop + 37; y < winTop + winH; y += 37) {
    ctx.fillRect(24, y, 464, 2.5);
  }

  addOrganicNoise(ctx, 512, 512, 1800, 70, 180, 0.035, 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * 1-story office facade with #FFCC00 painted architectural walls and recessed dark glass window row
 */
export function createYellowOfficeWallTexture(wallHex = '#ffcc00', bays = 10, floors = 1) {
  const { canvas, ctx } = makeCanvas(512, 256);

  // Base #FFCC00 painted stucco/concrete exterior wall
  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle architectural plaster/stucco variation
  addOrganicNoise(ctx, 512, 256, 2200, 120, 235, 0.055, 2);

  // Subtle ground weathering at bottom
  const botDirt = ctx.createLinearGradient(0, 220, 0, 256);
  botDirt.addColorStop(0, 'rgba(60, 50, 20, 0)');
  botDirt.addColorStop(1, 'rgba(55, 45, 20, 0.22)');
  ctx.fillStyle = botDirt;
  ctx.fillRect(0, 220, 512, 36);

  const bw = 512 / bays;
  const rowYs = floors === 1 ? [72] : [36, 152];
  const wh = floors === 1 ? 112 : 68;

  rowYs.forEach((wy) => {
    for (let b = 0; b < bays; b++) {
      const wx = b * bw + 6;
      const ww = bw - 12;

      ctx.fillStyle = '#2d3742';
      ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);

      const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      g.addColorStop(0, '#4a647a');
      g.addColorStop(0.55, '#2b3e4f');
      g.addColorStop(1, '#1d2b38');
      ctx.fillStyle = g;
      ctx.fillRect(wx, wy, ww, wh);

      ctx.fillStyle = '#2d3742';
      ctx.fillRect(wx + ww / 2 - 1, wy, 2, wh);

      ctx.fillStyle = 'rgba(220, 238, 255, 0.14)';
      ctx.fillRect(wx + 2, wy + 2, ww * 0.35, wh - 4);
    }
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

/**
 * Multi-story architectural curtain-wall glass with subtle interior depth & sky reflection
 */
export function createOfficeCurtainWallTexture(floors = 7, bays = 10) {
  const { canvas, ctx } = makeCanvas(512, 512);
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#5a768c');
  grad.addColorStop(0.5, '#3b5266');
  grad.addColorStop(1, '#263746');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle random office interior blinds / lit rooms for realism
  const fh = 512 / floors;
  const bw = 512 / bays;
  for (let f = 0; f < floors; f++) {
    for (let b = 0; b < bays; b++) {
      const r = Math.random();
      if (r > 0.72) {
        ctx.fillStyle = 'rgba(235, 225, 200, 0.14)';
        ctx.fillRect(b * bw + 3, f * fh + fh * 0.28, bw - 6, fh * 0.68);
      } else if (r < 0.25) {
        ctx.fillStyle = 'rgba(15, 24, 34, 0.24)';
        ctx.fillRect(b * bw + 3, f * fh + fh * 0.28, bw - 6, fh * 0.68);
      }
    }
  }

  // Soft sky reflection sweep
  ctx.fillStyle = 'rgba(215, 232, 245, 0.12)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(250, 0);
  ctx.lineTo(75, 512);
  ctx.lineTo(0, 512);
  ctx.closePath();
  ctx.fill();

  // Floor spandrels & aluminum mullions
  for (let f = 0; f < floors; f++) {
    const y = f * fh;
    ctx.fillStyle = '#47525e';
    ctx.fillRect(0, y, 512, fh * 0.24);
    ctx.fillStyle = '#9aa6b2';
    ctx.fillRect(0, y + fh * 0.24, 512, 2.5);
  }
  ctx.fillStyle = '#2d3742';
  for (let b = 0; b <= bays; b++) {
    ctx.fillRect(b * bw - 2, 0, 4, 512);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

/**
 * Heavily weathered industrial concrete yard (dust, tire marks, oil stains, joint cracks + bump)
 */
export function createYardConcretePBR(repeatX = 10, repeatY = 8) {
  const size = 512;
  const { canvas: cAlb, ctx: ctxA } = makeCanvas(size, size);
  const { canvas: cBump, ctx: ctxB } = makeCanvas(size, size);

  ctxA.fillStyle = '#b7b9b5';
  ctxA.fillRect(0, 0, size, size);

  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, size, size);

  // Large mottled dust, moisture, and tire-wear patches
  for (let i = 0; i < 85; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 20 + Math.random() * 85;
    const g = ctxA.createRadialGradient(x, y, 2, x, y, r);
    const dark = Math.random() > 0.45;
    g.addColorStop(0, dark ? 'rgba(72, 70, 66, 0.14)' : 'rgba(218, 216, 210, 0.14)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctxA.fillStyle = g;
    ctxA.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Fine aggregate speckle
  addOrganicNoise(ctxA, size, size, 6000, 95, 215, 0.12, 2);
  addOrganicNoise(ctxB, size, size, 6500, 60, 200, 0.22, 2.5);

  // Concrete slab expansion joints
  ctxA.strokeStyle = 'rgba(65, 68, 70, 0.42)';
  ctxA.lineWidth = 2;
  ctxB.strokeStyle = '#303030';
  ctxB.lineWidth = 2.5;
  for (let i = 0; i <= 4; i++) {
    const p = i * 128;
    ctxA.beginPath(); ctxA.moveTo(p, 0); ctxA.lineTo(p, size); ctxA.stroke();
    ctxA.beginPath(); ctxA.moveTo(0, p); ctxA.lineTo(size, p); ctxA.stroke();
    ctxB.beginPath(); ctxB.moveTo(p, 0); ctxB.lineTo(p, size); ctxB.stroke();
    ctxB.beginPath(); ctxB.moveTo(0, p); ctxB.lineTo(size, p); ctxB.stroke();
  }

  const map = new THREE.CanvasTexture(cAlb);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 16;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatX, repeatY);

  return { map, bumpMap };
}

/**
 * Natural coastal river water bump/ripple texture (Vũng Tàu muddy-olive river shimmer)
 */
export function createWaterRippleTexture() {
  const size = 512;
  const { canvas, ctx } = makeCanvas(size, size);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 2800; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 14 + Math.random() * 44;
    const h = 2 + Math.random() * 4;
    const v = Math.random() > 0.5 ? 165 : 92;
    ctx.fillStyle = `rgba(${v},${v},${v},0.22)`;
    ctx.fillRect(x, y, w, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 12);
  return tex;
}

/**
 * Weathered coastal earth / industrial site surround texture
 */
export function createSiteTerrainTexture(repeatX = 16, repeatY = 16) {
  const size = 512;
  const { canvas, ctx } = makeCanvas(size, size);
  ctx.fillStyle = '#9aa097';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 90; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 24 + Math.random() * 90;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const col = Math.random() > 0.5 ? 'rgba(128, 126, 114, 0.18)' : 'rgba(92, 102, 86, 0.16)';
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  addOrganicNoise(ctx, size, size, 5000, 85, 195, 0.1, 2.5);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Dappled organic foliage texture (eliminates smooth plastic Roblox spheres!)
 */
export function createFoliageTexture() {
  const size = 256;
  const { canvas, ctx } = makeCanvas(size, size);
  ctx.fillStyle = '#3f5634';
  ctx.fillRect(0, 0, size, size);

  const greens = ['#2c3f24', '#394f2d', '#4b6339', '#597043', '#23331c'];
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = greens[i % greens.length];
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 2 + Math.random() * 6;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Clean DDC signage panel
 */
export function createSignTexture(title, subtitle = 'ĐẠI DŨNG CORPORATION') {
  const { canvas, ctx } = makeCanvas(1024, 220);
  ctx.fillStyle = '#e5e7e9';
  ctx.fillRect(0, 0, 1024, 220);

  ctx.fillStyle = '#b93b24';
  ctx.beginPath();
  ctx.roundRect(36, 42, 136, 136, 16);
  ctx.fill();

  ctx.fillStyle = '#f5f6f7';
  ctx.font = '900 48px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DDC', 104, 112);

  ctx.fillStyle = '#1e2c3b';
  ctx.font = '900 50px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(title, 198, 92);

  ctx.fillStyle = '#b93b24';
  ctx.font = '700 28px "Segoe UI", Arial, sans-serif';
  ctx.fillText(subtitle, 200, 152);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Crane girder logo sign
 */
export function createCraneBannerTexture(text = 'ĐẠI DŨNG') {
  const { canvas, ctx } = makeCanvas(512, 140);
  ctx.fillStyle = '#eceee9';
  ctx.fillRect(0, 0, 512, 140);

  ctx.strokeStyle = '#b93b24';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 128);

  ctx.fillStyle = '#1e3552';
  ctx.font = '900 58px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 74);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

/**
 * Industrial asphalt road texture with tire tracks, yellow edge lines & dashed white center line
 * (inspired by warehouse3d.js)
 */
export function createIndustrialRoadTexture(repeatX = 1, repeatY = 24) {
  const { canvas, ctx } = makeCanvas(512, 512);
  ctx.fillStyle = '#3b4047';
  ctx.fillRect(0, 0, 512, 512);

  addOrganicNoise(ctx, 512, 512, 5500, 46, 82, 0.5, 2);

  // Subtle dark wheel tire tracks
  ctx.fillStyle = 'rgba(20, 22, 26, 0.24)';
  ctx.fillRect(110, 0, 68, 512);
  ctx.fillRect(334, 0, 68, 512);

  // Industrial yellow side edge lines
  ctx.fillStyle = '#d9a414';
  ctx.fillRect(18, 0, 12, 512);
  ctx.fillRect(482, 0, 12, 512);

  // Dashed white center divider
  ctx.fillStyle = 'rgba(236, 240, 244, 0.85)';
  ctx.fillRect(250, 36, 12, 180);
  ctx.fillRect(250, 294, 12, 180);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

/**
 * Ribbed metallic industrial rolling shutter door with yellow-black safety hazard strip at bottom
 * (inspired by warehouse3d.js)
 */
export function createShutterDoorTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#7e8a96';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 236; y += 8) {
    ctx.fillStyle = '#b4c0cc';
    ctx.fillRect(0, y, 256, 3);
    ctx.fillStyle = '#47525e';
    ctx.fillRect(0, y + 6, 256, 2);
  }

  // Yellow-black hazard safety stripe along bottom edge
  ctx.fillStyle = '#d9a414';
  ctx.fillRect(0, 236, 256, 20);
  ctx.fillStyle = '#18181b';
  for (let x = -20; x < 280; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, 236);
    ctx.lineTo(x + 14, 236);
    ctx.lineTo(x + 26, 256);
    ctx.lineTo(x + 12, 256);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Diagonal yellow-black industrial hazard stripe texture for safety bollards & dock bumpers
 */
export function createHazardStripeTexture() {
  const { canvas, ctx } = makeCanvas(128, 128);
  ctx.fillStyle = '#d9a414';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#18181b';
  for (let i = -128; i < 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 16, 0);
    ctx.lineTo(i + 144, 128);
    ctx.lineTo(i + 128, 128);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Hot-rolled metallic steel plate texture with grind streaks & mill-scale bronze sheen
 * (inspired by warehouse3d.js)
 */
export function createHotRolledSteelPBR() {
  const { canvas: c, ctx } = makeCanvas(512, 512);
  const { canvas: b, ctx: bctx } = makeCanvas(512, 512);

  const g = ctx.createLinearGradient(0, 0, 512, 512);
  g.addColorStop(0, '#8895a3');
  g.addColorStop(0.5, '#b8c3ce');
  g.addColorStop(1, '#6f7d8b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 45; i++) {
    const rx = Math.random() * 512;
    const ry = Math.random() * 512;
    const rr = 18 + Math.random() * 55;
    const rg = ctx.createRadialGradient(rx, ry, 2, rx, ry, rr);
    rg.addColorStop(0, 'rgba(148, 102, 62, 0.16)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, 512, 512);
  }

  for (let i = 0; i < 2000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const len = 14 + Math.random() * 50;
    ctx.fillStyle =
      Math.random() > 0.45
        ? `rgba(255,255,255,${0.08 + Math.random() * 0.12})`
        : `rgba(45,55,70,${0.07 + Math.random() * 0.1})`;
    ctx.fillRect(x, y, len, 1.4);
    const bv = 90 + Math.floor(Math.random() * 80);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, len, 1.4);
  }

  const map = new THREE.CanvasTexture(c);
  const bumpMap = new THREE.CanvasTexture(b);
  [map, bumpMap].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
  });
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bumpMap };
}

/**
 * Heavy timber dunnage wood texture for stacking steel plates
 */
export function createTimberWoodTexture() {
  const { canvas, ctx } = makeCanvas(128, 128);
  ctx.fillStyle = '#6e4c2e';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = `rgba(38, 22, 10, ${0.18 + Math.random() * 0.3})`;
    ctx.fillRect(0, Math.random() * 128, 128, 1.5);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
