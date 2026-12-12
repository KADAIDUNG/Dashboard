import * as THREE from 'three';
import { createSiteTerrainTexture } from './textures.js';

export const GRID_CONFIG = {
  cells: 150,       // 150 x 150 checkerboard squares
  cellSize: 5,      // 5m per square
  totalSize: 750,   // 750m x 750m total square base
};

// Offset applied to the original 80x80 cluster so it sits perfectly centered on 150x150
export const CLUSTER_OFFSET = { col: 38, row: 43 };

/**
 * Convert 0-based column index (0..79) to Excel-style letters: A..Z, AA..AZ, BA..BZ, CA..CB
 */
export function colIndexToLabel(col) {
  let n = col;
  let label = '';
  while (n >= 0) {
    label = String.fromCharCode((n % 26) + 65) + label;
    n = Math.floor(n / 26) - 1;
  }
  return label;
}

/**
 * Convert Excel-style column string (e.g. "A", "K", "AC", "AJ") to 0-based index
 */
export function labelToColIndex(letters) {
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return col - 1;
}

/**
 * Parse cell string like "AJ25" -> { col: 35, row: 24 }
 */
export function parseCell(cellStr) {
  const m = /^([A-Z]+)(\d+)$/i.exec(cellStr.trim());
  if (!m) throw new Error(`Invalid cell: ${cellStr}`);
  return {
    col: labelToColIndex(m[1].toUpperCase()),
    row: parseInt(m[2], 10) - 1,
  };
}

/**
 * Compute exact world-space bounding box (centerX, centerZ, width, depth) for a grid range
 * e.g. rangeToWorldBox("K10", "AC48")
 */
export function rangeToWorldBox(fromStr, toStr, offset = { col: 0, row: 0 }) {
  const a = parseCell(fromStr);
  const b = parseCell(toStr);
  const minC = Math.min(a.col, b.col) + (offset.col || 0);
  const maxC = Math.max(a.col, b.col) + (offset.col || 0);
  const minR = Math.min(a.row, b.row) + (offset.row || 0);
  const maxR = Math.max(a.row, b.row) + (offset.row || 0);

  const { totalSize, cellSize } = GRID_CONFIG;
  const width = (maxC - minC + 1) * cellSize;
  const depth = (maxR - minR + 1) * cellSize;
  const centerX = -totalSize / 2 + ((minC + maxC + 1) / 2) * cellSize;
  const centerZ = -totalSize / 2 + ((minR + maxR + 1) / 2) * cellSize;
  return { centerX, centerZ, width, depth, minC, maxC, minR, maxR };
}

/**
 * Convert 0-based (col, row) to coordinate label like "A1" .. "CB80"
 */
export function getCellLabel(col, row) {
  return `${colIndexToLabel(col)}${row + 1}`;
}

/**
 * Convert (col, row) to world-space center (x, z)
 */
export function cellToWorld(col, row) {
  const { totalSize, cellSize } = GRID_CONFIG;
  const x = -totalSize / 2 + (col + 0.5) * cellSize;
  const z = -totalSize / 2 + (row + 0.5) * cellSize;
  return { x, z };
}

/**
 * Generate crisp 150x150 checkerboard texture (3000x3000 = exact 20px per cell)
 */
function createCheckerboardTexture() {
  const size = 3000;
  const cells = GRID_CONFIG.cells;
  const step = size / cells;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const isLight = (r + c) % 2 === 0;
      ctx.fillStyle = isLight ? '#f0f4f8' : '#dde4ec';
      ctx.fillRect(c * step, r * step, step, step);
    }
  }

  // Fine 1-cell grid lines
  ctx.strokeStyle = 'rgba(40, 58, 78, 0.2)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= cells; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Medium 5-cell subdivision lines
  ctx.strokeStyle = 'rgba(40, 58, 78, 0.45)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i <= cells; i += 5) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Bold red 10-cell major subdivision lines
  ctx.strokeStyle = 'rgba(224, 62, 26, 0.52)';
  ctx.lineWidth = 4;
  for (let i = 0; i <= cells; i += 10) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

/**
 * Create an edge label strip (A..CB or 1..80) placed outside the 80x80 square base
 */
function createEdgeRulerMesh(labels, length, width) {
  const canvas = document.createElement('canvas');
  canvas.width = 4096;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#243140';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const step = canvas.width / labels.length;
  ctx.font = '800 20px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  labels.forEach((lbl, i) => {
    ctx.fillStyle = i % 5 === 0 ? '#ff9f85' : '#e2e8f0';
    ctx.fillText(lbl, (i + 0.5) * step, canvas.height / 2 + 2);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;

  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(length, width),
    new THREE.MeshBasicMaterial({ map: tex })
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

function createCompassBadge(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#e03e1a';
  ctx.beginPath();
  ctx.roundRect(16, 16, 480, 96, 24);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 48px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(42, 10.5),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true })
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

/**
 * Build the 80x80 square company base platform with checkerboard grid, edge rulers, and hover highlight
 */
export function buildSquareGridBase() {
  const group = new THREE.Group();
  const gridOverlayGroup = new THREE.Group();
  const { totalSize, cells, cellSize } = GRID_CONFIG;
  const half = totalSize / 2;

  // Realistic weathered site terrain slab (visible when grid overlay is hidden!)
  const terrainTex = createSiteTerrainTexture(18, 18);
  const terrainMat = new THREE.MeshStandardMaterial({
    map: terrainTex,
    roughness: 0.92,
    metalness: 0.02,
  });
  const sideMat = new THREE.MeshStandardMaterial({
    color: 0x4b5359,
    roughness: 0.85,
    metalness: 0.05,
  });

  const baseSlab = new THREE.Mesh(
    new THREE.BoxGeometry(totalSize, 2.6, totalSize),
    [sideMat, sideMat, terrainMat, sideMat, sideMat, sideMat]
  );
  baseSlab.position.y = -1.3;
  baseSlab.receiveShadow = true;
  group.add(baseSlab);

  // Toggleable semi-transparent checkerboard grid plane (hidden by default in 3D realistic mode!)
  const checkerTex = createCheckerboardTexture();
  const gridPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(totalSize, totalSize),
    new THREE.MeshBasicMaterial({
      map: checkerTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
  );
  gridPlane.rotation.x = -Math.PI / 2;
  gridPlane.position.y = 0.03;
  gridOverlayGroup.add(gridPlane);

  const raycastPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(totalSize, totalSize),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  raycastPlane.rotation.x = -Math.PI / 2;
  raycastPlane.position.y = 0.01;
  group.add(raycastPlane);

  const hoverHighlight = new THREE.Mesh(
    new THREE.PlaneGeometry(cellSize - 0.15, cellSize - 0.15),
    new THREE.MeshBasicMaterial({
      color: 0xe03e1a,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    })
  );
  hoverHighlight.rotation.x = -Math.PI / 2;
  hoverHighlight.position.y = 0.05;
  hoverHighlight.visible = false;
  gridOverlayGroup.add(hoverHighlight);

  const colLabels = Array.from({ length: cells }, (_, i) => colIndexToLabel(i));
  const rowLabels = Array.from({ length: cells }, (_, i) => String(i + 1));
  const rulerW = 11;

  const northRuler = createEdgeRulerMesh(colLabels, totalSize, rulerW);
  northRuler.position.set(0, 0.04, -half - rulerW / 2 - 1.0);
  gridOverlayGroup.add(northRuler);

  const southRuler = createEdgeRulerMesh(colLabels, totalSize, rulerW);
  southRuler.position.set(0, 0.04, half + rulerW / 2 + 1.0);
  gridOverlayGroup.add(southRuler);

  const westRuler = createEdgeRulerMesh(rowLabels, totalSize, rulerW);
  westRuler.rotation.z = -Math.PI / 2;
  westRuler.position.set(-half - rulerW / 2 - 1.0, 0.04, 0);
  gridOverlayGroup.add(westRuler);

  const eastRuler = createEdgeRulerMesh(rowLabels, totalSize, rulerW);
  eastRuler.rotation.z = -Math.PI / 2;
  eastRuler.position.set(half + rulerW / 2 + 1.0, 0.04, 0);
  gridOverlayGroup.add(eastRuler);

  const northBadge = createCompassBadge('BẮC (Hàng 1)');
  northBadge.position.set(0, 0.05, -half - 24);
  gridOverlayGroup.add(northBadge);

  const southBadge = createCompassBadge('NAM (Hàng 150)');
  southBadge.position.set(0, 0.05, half + 24);
  gridOverlayGroup.add(southBadge);

  const westBadge = createCompassBadge('TÂY (Cột A)');
  westBadge.rotation.z = Math.PI / 2;
  westBadge.position.set(-half - 24, 0.05, 0);
  gridOverlayGroup.add(westBadge);

  const eastBadge = createCompassBadge('ĐÔNG (Cột ET)');
  eastBadge.rotation.z = -Math.PI / 2;
  eastBadge.position.set(half + 24, 0.05, 0);
  gridOverlayGroup.add(eastBadge);

  // Default OFF in 3D realistic mode so the scene looks photorealistic, not like a level editor
  gridOverlayGroup.visible = false;
  group.add(gridOverlayGroup);

  return { group, gridOverlayGroup, raycastPlane, hoverHighlight };
}
