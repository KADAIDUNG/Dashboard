import * as THREE from 'three';
import { rangeToWorldBox, parseCell, cellToWorld } from './gridBase.js';
import {
  createYardConcretePBR,
  createWeatheredSteelPBR,
  createHazardStripeTexture,
  createIndustrialRoadTexture,
} from './textures.js';

function createGateSignTexture(title, subtitle = 'ĐẠI DŨNG CORPORATION') {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 180;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#b83c28';
  ctx.fillRect(0, 0, 1280, 180);

  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(0, 0, 1280, 10);
  ctx.fillRect(0, 170, 1280, 10);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 58px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 640, 72);

  ctx.fillStyle = '#fde68a';
  ctx.font = '700 30px "Segoe UI", Arial, sans-serif';
  ctx.fillText(subtitle, 640, 134);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

function createFencePanelTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Horizontal & vertical steel picket bars in industrial orange
  ctx.fillStyle = '#d95826';
  ctx.fillRect(0, 14, 256, 12);
  ctx.fillRect(0, 122, 256, 8);
  ctx.fillRect(0, 232, 256, 12);

  for (let x = 8; x < 256; x += 20) {
    ctx.fillRect(x, 0, 6, 256);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural 4-lane industrial boulevard asphalt texture (lines run horizontally along U / World-X)
 */
function createBoulevardRoadTexture(repeatX = 16) {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Deep weathered asphalt base
  ctx.fillStyle = '#333942';
  ctx.fillRect(0, 0, w, h);

  // Fine asphalt grain & subtle tire wear tracks
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const g = 42 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgba(${g},${g + 3},${g + 8},0.35)`;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.fillStyle = 'rgba(20, 24, 30, 0.16)';
  [105, 195, 315, 405].forEach((ty) => ctx.fillRect(0, ty, w, 26));

  // Crisp white shoulder edge lines
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(0, 18, w, 8);
  ctx.fillRect(0, h - 26, w, 8);

  // Double solid amber-yellow center median divider
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, h / 2 - 11, w, 7);
  ctx.fillRect(0, h / 2 + 4, w, 7);

  // Dashed white lane dividers (2 lanes each direction)
  ctx.fillStyle = 'rgba(241, 245, 249, 0.88)';
  for (let x = 20; x < w; x += 128) {
    ctx.fillRect(x, 134, 64, 6);
    ctx.fillRect(x, h - 140, 64, 6);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

/**
 * Procedural fresh tropical grass turf texture for fence-side green belt planters
 */
function createGrassTurfTexture(repeatX = 12, repeatY = 2) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#3f7d3c';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 3600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const pick = Math.random();
    ctx.fillStyle =
      pick < 0.35
        ? 'rgba(42, 92, 42, 0.45)'
        : pick < 0.72
        ? 'rgba(84, 152, 68, 0.42)'
        : 'rgba(116, 178, 86, 0.32)';
    ctx.fillRect(x, y, 2, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Organic multi-crown tropical shade tree (tapered trunk + layered foliage clusters)
 */
function createShadeTree(scale = 1.0, seed = 0, treeMats) {
  const tree = new THREE.Group();
  const h = 4.6 * scale;

  // Tapered brown trunk
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24 * scale, 0.42 * scale, h, 8),
    treeMats.trunk
  );
  trunk.position.y = h * 0.5;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  // Layered organic canopy clusters (varied lush greens)
  const clusters = [
    { x: 0, y: h + 1.8 * scale, z: 0, r: 2.6 * scale, mat: treeMats.leafMid },
    { x: 1.5 * scale, y: h + 1.1 * scale, z: 0.7 * scale, r: 1.95 * scale, mat: treeMats.leafLight },
    { x: -1.4 * scale, y: h + 1.2 * scale, z: -0.6 * scale, r: 2.0 * scale, mat: treeMats.leafDark },
    { x: 0.4 * scale, y: h + 1.0 * scale, z: -1.5 * scale, r: 1.85 * scale, mat: treeMats.leafMid },
    { x: -0.5 * scale, y: h + 1.15 * scale, z: 1.45 * scale, r: 1.85 * scale, mat: treeMats.leafLight },
    { x: 0.1 * scale, y: h + 3.0 * scale, z: -0.1 * scale, r: 1.7 * scale, mat: treeMats.leafLight },
  ];
  clusters.forEach((c) => {
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(c.r, 1), c.mat);
    crown.scale.set(1.08, 0.84, 1.05);
    crown.position.set(c.x, c.y, c.z);
    crown.rotation.set(seed * 0.7, seed * 1.3, 0);
    crown.castShadow = true;
    crown.receiveShadow = true;
    tree.add(crown);
  });

  tree.rotation.y = seed * 2.1;
  return tree;
}

/**
 * Industrial LED boulevard streetlamp
 */
function createBoulevardLamp(x, z, faceZ, mats) {
  const lamp = new THREE.Group();
  lamp.position.set(x, 0, z);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 9.5, 8), mats.darkSlate);
  pole.position.y = 4.75;
  pole.castShadow = true;
  lamp.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 2.8), mats.darkSlate);
  arm.position.set(0, 9.4, faceZ * 1.3);
  lamp.add(arm);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.18, 1.1), mats.whiteTrim);
  head.position.set(0, 9.3, faceZ * 2.55);
  lamp.add(head);

  const led = new THREE.Mesh(
    new THREE.PlaneGeometry(0.55, 0.9),
    new THREE.MeshBasicMaterial({ color: 0xfef3c7 })
  );
  led.rotation.x = Math.PI / 2;
  led.position.set(0, 9.19, faceZ * 2.55);
  lamp.add(led);

  return lamp;
}

/**
 * Build Main Industrial Boulevard connecting all 4 Gates (Cổng 1-4) + Lush Green Belt & Trees along Fence
 */
function buildMainRoadAndGreenBelt(group, pt, mats) {
  const row110Z = pt('AN110').z;
  const roadW = 24;
  const roadZ = row110Z + 26; // Main 4-lane boulevard comfortably outside the South fence
  const roadStartX = pt('AM110').x - 75;
  const roadEndX = pt('DV107').x - 3.5;
  const roadLen = roadEndX - roadStartX;
  const roadCenterX = (roadStartX + roadEndX) / 2;

  const blvdMat = new THREE.MeshStandardMaterial({
    map: createBoulevardRoadTexture(Math.max(8, Math.round(roadLen / 28))),
    roughness: 0.85,
    metalness: 0.04,
  });

  // 1. MAIN 4-LANE ASPHALT BOULEVARD
  const mainRoad = new THREE.Mesh(new THREE.PlaneGeometry(roadLen, roadW), blvdMat);
  mainRoad.rotation.x = -Math.PI / 2;
  mainRoad.position.set(roadCenterX, 0.08, roadZ);
  mainRoad.receiveShadow = true;
  group.add(mainRoad);

  // Raised concrete curbs / sidewalks along South edge of boulevard
  const curbSouth = new THREE.Mesh(new THREE.BoxGeometry(roadLen, 0.28, 2.2), mats.concreteCap);
  curbSouth.position.set(roadCenterX, 0.14, roadZ + roadW / 2 + 1.1);
  curbSouth.receiveShadow = true;
  group.add(curbSouth);

  // 2. SEAMLESS CONNECTOR DRIVEWAYS FROM CỔNG 1, 2, 3, 4 -> MAIN BOULEVARD
  const connectorMat = new THREE.MeshStandardMaterial({
    map: createIndustrialRoadTexture(1, 3),
    roughness: 0.86,
  });
  const plainAsphaltMat = new THREE.MeshStandardMaterial({ color: 0x333942, roughness: 0.88 });

  function addStraightGateConnector(startCell, endCell) {
    const b = rangeToWorldBox(startCell, endCell);
    const connW = b.width - 2.0;
    const zStart = b.centerZ + 4;
    const zEnd = roadZ - roadW / 2 + 2.5; // slight overlap into main boulevard for seamless T-junction
    const connLen = Math.max(4, zEnd - zStart);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(connW, connLen), connectorMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(b.centerX, 0.07, (zStart + zEnd) / 2);
    mesh.receiveShadow = true;
    group.add(mesh);

    // Crisp white stop line at junction with Main Boulevard
    const stopLine = new THREE.Mesh(
      new THREE.PlaneGeometry(connW - 1.4, 0.85),
      new THREE.MeshBasicMaterial({ color: 0xf1f5f9 })
    );
    stopLine.rotation.x = -Math.PI / 2;
    stopLine.position.set(b.centerX, 0.095, roadZ - roadW / 2 - 1.2);
    group.add(stopLine);
  }

  // Cổng 1 (AN110..AS110), Cổng 2 (CB110..CG110), Cổng 4 (DJ107..DR107)
  addStraightGateConnector('AN110', 'AS110');
  addStraightGateConnector('CB110', 'CG110');
  addStraightGateConnector('DJ107', 'DR107');

  // Kéo dài trục đường nhựa Cổng 4 (DJ107..DR107) đi thẳng sâu vào trong sân phía Đông tới tận Bãi Thành Phẩm (Hàng 48)
  const g4Box = rangeToWorldBox('DJ107', 'DR107');
  const g4InnerW = g4Box.width - 2.0; // 43m khớp khít mặt đường Cổng 4
  const g4InnerZStart = g4Box.centerZ - 4;
  const g4InnerZEnd = pt('DJ48').z;
  const g4InnerLen = Math.max(20, g4InnerZStart - g4InnerZEnd);
  const g4InnerCenterZ = (g4InnerZStart + g4InnerZEnd) / 2;

  const g4InnerMat = new THREE.MeshStandardMaterial({
    map: createIndustrialRoadTexture(1, Math.max(8, Math.round(g4InnerLen / 22))),
    roughness: 0.86,
  });
  const g4InnerRoad = new THREE.Mesh(new THREE.PlaneGeometry(g4InnerW, g4InnerLen), g4InnerMat);
  g4InnerRoad.rotation.x = -Math.PI / 2;
  g4InnerRoad.position.set(g4Box.centerX, 0.068, g4InnerCenterZ);
  g4InnerRoad.receiveShadow = true;
  group.add(g4InnerRoad);

  // Bó vỉa bê tông 2 bên mép đường nội bộ Cổng 4
  [-g4InnerW / 2 - 0.55, g4InnerW / 2 + 0.55].forEach((xOff) => {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.24, g4InnerLen - 4), mats.concreteCap);
    curb.position.set(g4Box.centerX + xOff, 0.12, g4InnerCenterZ);
    curb.receiveShadow = true;
    group.add(curb);
  });

  // Dãy cột đèn chiếu sáng nội bộ dọc mép Đông trục đường Cổng 4
  const g4LampCount = Math.floor(g4InnerLen / 45);
  for (let i = 1; i <= g4LampCount; i++) {
    const lz = g4InnerZStart - i * 42;
    if (lz < g4InnerZEnd + 10) break;
    const lamp = createBoulevardLamp(g4Box.centerX + g4InnerW / 2 + 1.2, lz, 1, mats);
    lamp.rotation.y = -Math.PI / 2;
    group.add(lamp);
  }

  // Cổng 3 (diagonal CV110 -> DB107): ONE seamless custom asphalt polygon from inner yard -> diagonal gate -> Main Boulevard!
  const g3a = pt('CV110');
  const g3b = pt('DB107');
  const g3dx = g3b.x - g3a.x;
  const g3dz = g3b.z - g3a.z;
  const g3Dist = Math.hypot(g3dx, g3dz);
  const ux = g3dx / g3Dist;
  const uz = g3dz / g3Dist;
  // Inward normal pointing into the factory yard (North-West, negative Z)
  const inX = uz;
  const inZ = -ux;

  // Exact left & right pillar points along the diagonal gate line (matching gate3 width = g3Dist + 4.5, inset 1.0)
  const halfGateW = (g3Dist + 4.5) / 2 - 1.1;
  const g3Cx = (g3a.x + g3b.x) / 2;
  const g3Cz = (g3a.z + g3b.z) / 2;

  const pGL = { x: g3Cx - ux * halfGateW, z: g3Cz - uz * halfGateW }; // Left pillar
  const pGR = { x: g3Cx + ux * halfGateW, z: g3Cz + uz * halfGateW }; // Right pillar
  const pIL = { x: pGL.x + inX * 11, z: pGL.z + inZ * 11 };          // Inner yard left
  const pIR = { x: pGR.x + inX * 11, z: pGR.z + inZ * 11 };          // Inner yard right
  const g3ZEnd = roadZ - roadW / 2 + 2.5;
  const pBL = { x: pGL.x, z: g3ZEnd };                               // Main boulevard left junction
  const pBR = { x: pGR.x, z: g3ZEnd };                               // Main boulevard right junction

  // Note: when ShapeGeometry is rotated by -PI/2 around X, shape (x, y) maps to world (x, 0, -y)
  const g3Shape = new THREE.Shape();
  g3Shape.moveTo(pIL.x, -pIL.z);
  g3Shape.lineTo(pIR.x, -pIR.z);
  g3Shape.lineTo(pGR.x, -pGR.z);
  g3Shape.lineTo(pBR.x, -pBR.z);
  g3Shape.lineTo(pBL.x, -pBL.z);
  g3Shape.lineTo(pGL.x, -pGL.z);
  g3Shape.closePath();

  const g3RoadMesh = new THREE.Mesh(new THREE.ShapeGeometry(g3Shape), plainAsphaltMat);
  g3RoadMesh.rotation.x = -Math.PI / 2;
  g3RoadMesh.position.y = 0.068;
  g3RoadMesh.receiveShadow = true;
  group.add(g3RoadMesh);

  // Clean yellow curb stripes hugging exact left & right borders of Cổng 3 driveway
  const yellowLineMat = new THREE.MeshBasicMaterial({ color: 0xeab308 });
  const whiteLineMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9 });
  function addRoadStrip(ax, az, bx, bz, width, mat, y = 0.088) {
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.2) return;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(width, len), mat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = Math.atan2(-dx, -dz);
    m.position.set((ax + bx) / 2, y, (az + bz) / 2);
    group.add(m);
  }

  // Left & right yellow edge lines (inset 1.1m from asphalt edge, meeting seamlessly at the bend)
  const vL = { x: pGL.x + 1.1, z: pGL.z + uz * 1.1 };
  const vR = { x: pGR.x - 1.1, z: pGR.z - uz * 1.1 };
  addRoadStrip(vL.x + inX * 10.6, vL.z + inZ * 10.6, vL.x, vL.z, 0.45, yellowLineMat);
  addRoadStrip(vL.x, vL.z, pBL.x + 1.1, roadZ - roadW / 2 - 0.6, 0.45, yellowLineMat);
  addRoadStrip(vR.x + inX * 10.6, vR.z + inZ * 10.6, vR.x, vR.z, 0.45, yellowLineMat);
  addRoadStrip(vR.x, vR.z, pBR.x - 1.1, roadZ - roadW / 2 - 0.6, 0.45, yellowLineMat);

  // Smooth dashed white center lane divider curving from Main Boulevard straight through Cổng 3
  const g3Curve = new THREE.QuadraticBezierCurve(
    new THREE.Vector2(g3Cx, roadZ - roadW / 2 - 1.8),
    new THREE.Vector2(g3Cx, g3Cz + 2.0),
    new THREE.Vector2(g3Cx + inX * 10, g3Cz + inZ * 10)
  );
  const dashCount = 6;
  for (let i = 0; i < dashCount; i++) {
    const t0 = (i + 0.15) / dashCount;
    const t1 = (i + 0.68) / dashCount;
    const q0 = g3Curve.getPoint(t0);
    const q1 = g3Curve.getPoint(t1);
    addRoadStrip(q0.x, q0.y, q1.x, q1.y, 0.42, whiteLineMat, 0.09);
  }

  // Crisp white stop line at Cổng 3 -> Main Boulevard junction
  addRoadStrip(pBL.x + 1.5, roadZ - roadW / 2 - 1.2, pBR.x - 1.5, roadZ - roadW / 2 - 1.2, 0.85, whiteLineMat, 0.095);

  // 3. LUSH GREEN BELT PLANTERS, HEDGES & SHADE TREES ALONG THE ENTIRE FENCE
  const treeMats = {
    trunk: new THREE.MeshStandardMaterial({ color: 0x5d432c, roughness: 0.9 }),
    leafDark: new THREE.MeshStandardMaterial({ color: 0x2a6234, roughness: 0.78 }),
    leafMid: new THREE.MeshStandardMaterial({ color: 0x3b803f, roughness: 0.74 }),
    leafLight: new THREE.MeshStandardMaterial({ color: 0x529c4c, roughness: 0.72 }),
    hedge: new THREE.MeshStandardMaterial({ color: 0x347539, roughness: 0.82 }),
  };

  function addFenceGreenStrip(x1, x2, fenceZ, depthToRoad) {
    const len = x2 - x1;
    if (len < 6) return;
    const cx = (x1 + x2) / 2;
    const stripD = Math.max(5.5, depthToRoad - 2.2);
    const cz = fenceZ + 1.2 + stripD / 2;

    // Concrete curb border around grass bed
    const curb = new THREE.Mesh(new THREE.BoxGeometry(len, 0.34, stripD + 0.8), mats.concreteCap);
    curb.position.set(cx, 0.17, cz);
    curb.receiveShadow = true;
    group.add(curb);

    // Fresh vibrant grass turf surface
    const grassMat = new THREE.MeshStandardMaterial({
      map: createGrassTurfTexture(Math.max(2, Math.round(len / 12)), Math.max(1, Math.round(stripD / 8))),
      roughness: 0.92,
    });
    const turf = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.8, stripD), grassMat);
    turf.rotation.x = -Math.PI / 2;
    turf.position.set(cx, 0.36, cz);
    turf.receiveShadow = true;
    group.add(turf);

    // Continuous manicured green ornamental hedge hugging the orange fence base
    const hedge = new THREE.Mesh(new THREE.BoxGeometry(len - 1.4, 1.35, 1.55), treeMats.hedge);
    hedge.position.set(cx, 0.95, fenceZ + 2.05);
    hedge.castShadow = true;
    hedge.receiveShadow = true;
    group.add(hedge);

    // Lush shade trees spaced rhythmically every ~14m along the green belt
    const treeCount = Math.max(1, Math.floor((len - 4) / 14));
    for (let i = 0; i < treeCount; i++) {
      const t = treeCount === 1 ? 0.5 : (i + 0.5) / treeCount;
      const tx = x1 + 2.5 + t * (len - 5);
      const tz = cz + 0.6;
      const sc = 0.88 + ((i * 7 + Math.round(x1)) % 5) * 0.065;
      const tree = createShadeTree(sc, i + x1 * 0.1, treeMats);
      tree.position.set(tx, 0.32, tz);
      group.add(tree);
    }
  }

  const roadNorthEdge = roadZ - roadW / 2;

  // Green belt along Hàng rào 1 (AV110 -> CA110, 160m)
  addFenceGreenStrip(pt('AV110').x - 1.5, pt('CA110').x + 1.5, row110Z, roadNorthEdge - row110Z);

  // Green belt along Hàng rào 2 (CH110 -> CU110, 70m)
  addFenceGreenStrip(pt('CH110').x - 1.5, pt('CU110').x + 1.0, row110Z, roadNorthEdge - row110Z);

  // Green belt along Hàng rào 3 & Nhà bảo vệ 2 front (DC107 -> DI107, deeper setback to boulevard!)
  const row107Z = pt('DC107').z;
  addFenceGreenStrip(pt('DC107').x + 1.0, pt('DI107').x + 1.5, row107Z + 3.5, roadNorthEdge - (row107Z + 3.5));

  // Green belt along West entrance side (west of Cổng 1: AM110 - 65 -> AM110 - 2)
  addFenceGreenStrip(roadStartX + 4, pt('AM110').x - 2.5, row110Z, roadNorthEdge - row110Z);

  // Matching outer South boulevard green strip & shade trees + streetlamps!
  const southGrassZ = roadZ + roadW / 2 + 5.5;
  const southGrassMat = new THREE.MeshStandardMaterial({
    map: createGrassTurfTexture(Math.max(10, Math.round(roadLen / 16)), 1),
    roughness: 0.92,
  });
  const southTurf = new THREE.Mesh(new THREE.PlaneGeometry(roadLen, 6.8), southGrassMat);
  southTurf.rotation.x = -Math.PI / 2;
  southTurf.position.set(roadCenterX, 0.07, southGrassZ);
  southTurf.receiveShadow = true;
  group.add(southTurf);

  const outerTreeCount = Math.floor(roadLen / 22);
  for (let i = 0; i < outerTreeCount; i++) {
    const tx = roadStartX + 12 + i * 22;
    const sc = 0.92 + ((i * 5) % 4) * 0.07;
    const tree = createShadeTree(sc, i * 1.7 + 3, treeMats);
    tree.position.set(tx, 0.06, southGrassZ + 0.4);
    group.add(tree);

    // Streetlamp every second tree along the South boulevard sidewalk
    if (i % 2 === 0) {
      group.add(createBoulevardLamp(tx + 9, roadZ + roadW / 2 + 1.1, -1, mats));
    }
  }
}

/**
 * Helper: Build a realistic solid concrete perimeter wall between two world points (p1 -> p2)
 */
function createSolidWallSegment(x1, z1, x2, z2, mats) {
  const seg = new THREE.Group();
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  const angle = Math.atan2(dx, dz);

  seg.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
  seg.rotation.y = angle;

  const wallH = 3.6;

  // Main concrete wall panel
  const wall = new THREE.Mesh(new THREE.BoxGeometry(0.55, wallH, len), mats.concreteWall);
  wall.position.y = wallH / 2;
  wall.castShadow = true;
  wall.receiveShadow = true;
  seg.add(wall);

  // Concrete coping cap along top
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.25, len + 0.2), mats.concreteCap);
  cap.position.y = wallH + 0.12;
  seg.add(cap);

  // Rhythmic reinforced concrete pilasters every 10m
  const postCount = Math.max(2, Math.round(len / 10));
  const postGeo = new THREE.BoxGeometry(0.85, wallH + 0.35, 0.85);
  for (let i = 0; i <= postCount; i++) {
    const pz = (i / postCount - 0.5) * len;
    const post = new THREE.Mesh(postGeo, mats.concreteCap);
    post.position.set(0, (wallH + 0.35) / 2, pz);
    post.castShadow = true;
    seg.add(post);
  }

  return seg;
}

/**
 * Helper: Build a realistic industrial steel-picket perimeter fence on a low concrete plinth (p1 -> p2)
 */
function createFenceSegment(x1, z1, x2, z2, mats) {
  const seg = new THREE.Group();
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  const angle = Math.atan2(dx, dz);

  seg.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
  seg.rotation.y = angle;

  // Lower concrete plinth base (1.1m tall)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.1, len), mats.concreteWall);
  plinth.position.y = 0.55;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  seg.add(plinth);

  // Open steel picket fence panels above plinth (1.1m -> 3.0m)
  const fenceTex = mats.fenceTex.clone();
  fenceTex.needsUpdate = true;
  fenceTex.repeat.set(Math.max(1, Math.round(len / 4)), 1);
  const fenceMat = new THREE.MeshStandardMaterial({
    map: fenceTex,
    transparent: true,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.5,
    metalness: 0.6,
  });

  const panel = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.9), fenceMat);
  panel.rotation.y = Math.PI / 2;
  panel.position.y = 2.05;
  panel.castShadow = true;
  seg.add(panel);

  // Rhythmic concrete pillars every 8m
  const postCount = Math.max(2, Math.round(len / 8));
  const postGeo = new THREE.BoxGeometry(0.7, 3.15, 0.7);
  for (let i = 0; i <= postCount; i++) {
    const pz = (i / postCount - 0.5) * len;
    const post = new THREE.Mesh(postGeo, mats.concreteCap);
    post.position.set(0, 1.575, pz);
    post.castShadow = true;
    seg.add(post);
  }

  return seg;
}

/**
 * Helper: Build a monumental industrial entrance gate portal (Cổng 1, Cổng 2, Cổng 4)
 */
function createIndustrialGate({ box, title, height = 8.8, mats, skipRoad = false }) {
  const gate = new THREE.Group();
  gate.position.set(box.centerX, 0, box.centerZ);

  const w = box.width;

  // Asphalt entrance driveway apron passing through the gate
  if (!skipRoad) {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(w - 2.0, 22), mats.asphaltRoad);
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0.06;
    road.receiveShadow = true;
    gate.add(road);
  }

  // Heavy left & right architectural portal columns (concrete base + red steel upper pier)
  [-w / 2 + 1.0, w / 2 - 1.0].forEach((px) => {
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.0, 3.2, 2.2), mats.concreteCap);
    base.position.set(px, 1.6, 0);
    base.castShadow = true;
    gate.add(base);

    const upper = new THREE.Mesh(new THREE.BoxGeometry(1.7, height - 3.2, 1.9), mats.redAccent);
    upper.position.set(px, 3.2 + (height - 3.2) / 2, 0);
    upper.castShadow = true;
    gate.add(upper);

    // Hazard safety bollards guarding the gate pillars
    [-2.4, 2.4].forEach((bz) => {
      const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 1.6, 10), mats.hazardStripe);
      bol.position.set(px + (px < 0 ? 1.4 : -1.4), 0.8, bz);
      bol.castShadow = true;
      gate.add(bol);
    });
  });

  // Overhead corporate steel portal arch beam with signage on both South & North faces
  const beamH = 2.4;
  const signTex = createGateSignTexture(title);
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 });
  const beam = new THREE.Mesh(
    new THREE.BoxGeometry(w + 1.2, beamH, 1.9),
    [mats.redAccent, mats.redAccent, mats.darkSlate, mats.darkSlate, signMat, signMat]
  );
  beam.position.set(0, height - beamH / 2 + 0.4, 0);
  beam.castShadow = true;
  gate.add(beam);

  // Partially open sliding steel security gate leaves on left & right
  const leafW = w * 0.24;
  [-w / 2 + 2.2 + leafW / 2, w / 2 - 2.2 - leafW / 2].forEach((lx) => {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, 2.6, 0.25), mats.darkSlate);
    leaf.position.set(lx, 1.35, 0);
    leaf.castShadow = true;
    gate.add(leaf);
  });

  // Barrier boom arms (red-white) for vehicle control
  const barrierPost = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.3, 0.55), mats.redAccent);
  barrierPost.position.set(-w * 0.16, 0.65, -1.8);
  gate.add(barrierPost);

  const barrierArm = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.16, 0.16), mats.whiteTrim);
  barrierArm.position.set(-w * 0.16 + 3.8, 1.15, -1.8);
  gate.add(barrierArm);

  return gate;
}

/**
 * Helper: Build a modern industrial security guardhouse (Nhà bảo vệ)
 */
function createGuardhouse(box, mats) {
  const gh = new THREE.Group();
  gh.position.set(box.centerX, 0, box.centerZ);

  const w = box.width;
  const d = box.depth;
  const h = 4.2;

  // Concrete base pad
  const pad = new THREE.Mesh(new THREE.BoxGeometry(w + 1.4, 0.35, d + 1.4), mats.concreteCap);
  pad.position.y = 0.175;
  pad.receiveShadow = true;
  gh.add(pad);

  // Main masonry guardhouse walls
  const body = new THREE.Mesh(new THREE.BoxGeometry(w - 0.8, h, d - 0.8), mats.whiteTrim);
  body.position.y = h / 2 + 0.2;
  body.castShadow = true;
  body.receiveShadow = true;
  gh.add(body);

  // Wrap-around dark observation windows
  const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.6, 1.65, d - 0.6), mats.glass);
  glass.position.y = h * 0.62;
  gh.add(glass);

  // Cantilevered flat overhang roof + red-orange fascia band
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1.8, 0.45, d + 1.8), mats.darkSlate);
  roof.position.y = h + 0.4;
  roof.castShadow = true;
  gh.add(roof);

  const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 2.0, 0.28, d + 2.0), mats.redAccent);
  trim.position.y = h + 0.72;
  gh.add(trim);

  return gh;
}

/**
 * Build the complete West & South Perimeter Walls, Fences, 3 Gates (Cổng 1, 2, 4) & 2 Guardhouses
 * on exact 150x150 grid coordinates!
 */
export function buildSitePerimeter() {
  const group = new THREE.Group();

  const concPBR = createYardConcretePBR(6, 2);
  const redPBR = createWeatheredSteelPBR(0xb83c28, { rustAmount: 0.16, grime: 0.24, repeatX: 4, repeatY: 1 });

  const mats = {
    concreteWall: new THREE.MeshStandardMaterial({
      map: concPBR.map,
      bumpMap: concPBR.bumpMap,
      bumpScale: 0.14,
      color: 0xf2f3ef,
      roughness: 0.78,
      metalness: 0.02,
    }),
    concreteCap: new THREE.MeshStandardMaterial({ color: 0xe6e8e4, roughness: 0.75 }),
    redAccent: new THREE.MeshStandardMaterial({
      map: redPBR.map,
      roughness: 0.56,
      metalness: 0.22,
    }),
    darkSlate: new THREE.MeshStandardMaterial({ color: 0x2c343d, roughness: 0.55, metalness: 0.45 }),
    whiteTrim: new THREE.MeshStandardMaterial({ color: 0xe2e4e0, roughness: 0.55, metalness: 0.1 }),
    glass: new THREE.MeshStandardMaterial({
      color: 0x23384a,
      roughness: 0.12,
      metalness: 0.82,
      envMapIntensity: 1.3,
    }),
    hazardStripe: new THREE.MeshStandardMaterial({ map: createHazardStripeTexture(), roughness: 0.52 }),
    asphaltRoad: new THREE.MeshStandardMaterial({ map: createIndustrialRoadTexture(1, 4), roughness: 0.86 }),
    fenceTex: createFencePanelTexture(),
  };

  function pt(cellStr) {
    const { col, row } = parseCell(cellStr);
    return cellToWorld(col, row);
  }

  // 1. WEST PERIMETER SOLID CONCRETE WALL (AM44 -> AM110 | 335m)
  const wStart = pt('AM44');
  const wEnd = pt('AM110');
  group.add(createSolidWallSegment(wStart.x, wStart.z - 2.5, wEnd.x, wEnd.z + 2.5, mats));

  // 2. CỔNG 1 (AN110 -> AS110 | 30m x 5m)
  group.add(
    createIndustrialGate({
      box: rangeToWorldBox('AN110', 'AS110'),
      title: 'CỔNG 1 — NHÀ MÁY ĐẠI DŨNG',
      height: 8.5,
      mats,
    })
  );

  // 3. NHÀ BẢO VỆ 1 (AT109 -> AU110 | 10m x 10m)
  group.add(createGuardhouse(rangeToWorldBox('AT109', 'AU110'), mats));

  // 4. HÀNG RÀO NAM TÂY (AV110 -> CA110 | 160m)
  const f1a = pt('AV110');
  const f1b = pt('CA110');
  group.add(createFenceSegment(f1a.x - 2.5, f1a.z, f1b.x + 2.5, f1b.z, mats));

  // 5. CỔNG 2 (CB110 -> CG110 | 30m x 5m)
  group.add(
    createIndustrialGate({
      box: rangeToWorldBox('CB110', 'CG110'),
      title: 'CỔNG 2 — NHÀ MÁY ĐẠI DŨNG',
      height: 9.0,
      mats,
    })
  );

  // 6. HÀNG RÀO NAM ĐÔNG (CH110 -> CU110) + CỔNG 3 CHÉO (CV110 -> DB107) + HÀNG RÀO (DC107 -> DF107)
  const f2a = pt('CH110');
  const f2b = pt('CU110');
  group.add(createFenceSegment(f2a.x - 2.5, f2a.z, f2b.x + 2.5, f2b.z, mats));

  // CỔNG 3 đặt chéo đúng tuyến CV110 -> DB107 (góc ~26.6°)
  const g3a = pt('CV110');
  const g3b = pt('DB107');
  const g3dx = g3b.x - g3a.x;
  const g3dz = g3b.z - g3a.z;
  const g3Len = Math.hypot(g3dx, g3dz) + 4.5;
  const gate3 = createIndustrialGate({
    box: {
      centerX: (g3a.x + g3b.x) / 2,
      centerZ: (g3a.z + g3b.z) / 2,
      width: g3Len,
      depth: 5,
    },
    title: 'CỔNG 3 — NHÀ MÁY ĐẠI DŨNG',
    height: 9.0,
    mats,
    skipRoad: true,
  });
  gate3.rotation.y = Math.atan2(-g3dz, g3dx);
  group.add(gate3);

  const f3a = pt('DC107');
  const f3b = pt('DF107');
  group.add(createFenceSegment(f3a.x - 2.5, f3a.z, f3b.x + 2.5, f3b.z, mats));

  // 7. NHÀ BẢO VỆ 2 (DG106 -> DI107 | 15m x 10m)
  group.add(createGuardhouse(rangeToWorldBox('DG106', 'DI107'), mats));

  // 8. CỔNG 4 (DJ107 -> DR107 | 45m x 5m — Mega heavy-transport portal gate!)
  group.add(
    createIndustrialGate({
      box: rangeToWorldBox('DJ107', 'DR107'),
      title: 'CỔNG 4 — XUẤT NHẬP HÀNG ĐẠI DŨNG',
      height: 9.5,
      mats,
    })
  );

  // 9. TƯỜNG BAO PHÍA ĐÔNG (DS107 -> DU107, DV107 -> DV150, và EJ45 -> EJ150)
  const wE1a = pt('DS107');
  const wE1b = pt('DV107');
  group.add(createSolidWallSegment(wE1a.x - 2.5, wE1a.z, wE1b.x, wE1b.z, mats));

  const wE2a = pt('DV107');
  const wE2b = pt('DV150');
  group.add(createSolidWallSegment(wE2a.x, wE2a.z, wE2b.x, wE2b.z + 2.5, mats));

  const wE3a = pt('EJ45');
  const wE3b = pt('EJ150');
  group.add(createSolidWallSegment(wE3a.x, wE3a.z - 2.5, wE3b.x, wE3b.z + 2.5, mats));

  // 10. CON ĐƯỜNG LỚN KẾT NỐI 4 CỔNG & DẢI CÂY XANH TƯƠI MÁT DỌC HÀNG RÀO
  buildMainRoadAndGreenBelt(group, pt, mats);

  return group;
}
