import * as THREE from 'three';
import { GRID_CONFIG, getCellLabel, cellToWorld } from './gridBase.js';

/**
 * Interactive 50x50 Grid Painter & Annotation Manager
 * Supports:
 * - Drag-rectangle zone painting ("rect")
 * - Cell-by-cell brush painting ("brush")
 * - Cell erasing ("erase")
 * - Floating 3D zone labels, Undo, Save to server (/api/save-layout), and Copy Prompt for AI
 */
export function createGridPainter({ scene, camera, controls, raycastPlane }) {
  const { cells, cellSize, totalSize } = GRID_CONFIG;

  // Dynamic 2D canvas overlay drawn on top of the 150x150 grid
  const texSize = 3000;
  const pxPerCell = texSize / cells; // 20px per cell
  const paintCanvas = document.createElement('canvas');
  paintCanvas.width = texSize;
  paintCanvas.height = texSize;
  const paintCtx = paintCanvas.getContext('2d');

  const paintTexture = new THREE.CanvasTexture(paintCanvas);
  paintTexture.colorSpace = THREE.SRGBColorSpace;
  paintTexture.anisotropy = 16;

  const paintMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(totalSize, totalSize),
    new THREE.MeshBasicMaterial({
      map: paintTexture,
      transparent: true,
      depthWrite: false,
    })
  );
  paintMesh.rotation.x = -Math.PI / 2;
  paintMesh.position.y = 0.04;
  scene.add(paintMesh);

  // Drag-rectangle preview mesh
  const rectPreview = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      color: 0x2563eb,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    })
  );
  rectPreview.rotation.x = -Math.PI / 2;
  rectPreview.position.y = 0.07;
  rectPreview.visible = false;
  scene.add(rectPreview);

  // State
  let mode = 'orbit'; // 'orbit' | 'rect' | 'brush' | 'erase'
  let activeColor = '#2563eb';
  let zones = []; // Array of { id, note, color, height, cells: [[c,r], ...] }
  let history = [];
  let isDrawing = false;
  let dragStart = null;
  let activeBrushZone = null;

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  // DOM Elements
  const noteInput = document.getElementById('zone-note-input');
  const heightInput = document.getElementById('zone-height-input');
  const zonesListEl = document.getElementById('zones-list');
  const zoneCountEl = document.getElementById('zone-count');
  const saveStatusEl = document.getElementById('save-status');
  const labelsLayer = document.getElementById('zone-labels-layer');

  let labelEntries = [];

  function pushHistory() {
    history.push(JSON.stringify(zones));
    if (history.length > 30) history.shift();
  }

  function setStatus(msg, isError = false) {
    saveStatusEl.style.color = isError ? '#dc2626' : '#15803d';
    saveStatusEl.textContent = msg;
    clearTimeout(setStatus._t);
    setStatus._t = setTimeout(() => {
      saveStatusEl.textContent = '';
    }, 3500);
  }

  function getHitCell(clientX, clientY) {
    pointer.x = (clientX / window.innerWidth) * 2 - 1;
    pointer.y = -(clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObject(raycastPlane);
    if (hits.length === 0) return null;

    const p = hits[0].point;
    const col = Math.floor((p.x + totalSize / 2) / cellSize);
    const row = Math.floor((p.z + totalSize / 2) / cellSize);
    if (col < 0 || col >= cells || row < 0 || row >= cells) return null;
    return { col, row };
  }

  function computeBounds(cellList) {
    let minC = Infinity, maxC = -Infinity, minR = Infinity, maxR = -Infinity;
    let sumC = 0, sumR = 0;
    for (const [c, r] of cellList) {
      if (c < minC) minC = c;
      if (c > maxC) maxC = c;
      if (r < minR) minR = r;
      if (r > maxR) maxR = r;
      sumC += c;
      sumR += r;
    }
    const wCells = maxC - minC + 1;
    const hCells = maxR - minR + 1;
    const isFullRect = cellList.length === wCells * hCells;
    const avgC = sumC / cellList.length;
    const avgR = sumR / cellList.length;
    const worldCenter = new THREE.Vector3(
      -totalSize / 2 + (avgC + 0.5) * cellSize,
      1.2,
      -totalSize / 2 + (avgR + 0.5) * cellSize
    );
    return {
      minC, maxC, minR, maxR,
      from: getCellLabel(minC, minR),
      to: getCellLabel(maxC, maxR),
      wCells, hCells,
      widthM: wCells * cellSize,
      depthM: hCells * cellSize,
      isFullRect,
      worldCenter,
    };
  }

  function redrawCanvas() {
    paintCtx.clearRect(0, 0, texSize, texSize);

    for (const z of zones) {
      paintCtx.fillStyle = z.color;
      paintCtx.globalAlpha = 0.58;
      for (const [c, r] of z.cells) {
        paintCtx.fillRect(c * pxPerCell + 1, r * pxPerCell + 1, pxPerCell - 2, pxPerCell - 2);
      }

      // Crisp border around bounding box for rectangular zones
      if (z.cells.length > 0) {
        const b = computeBounds(z.cells);
        if (b.isFullRect) {
          paintCtx.globalAlpha = 0.95;
          paintCtx.strokeStyle = z.color;
          paintCtx.lineWidth = 6;
          paintCtx.strokeRect(
            b.minC * pxPerCell + 3,
            b.minR * pxPerCell + 3,
            b.wCells * pxPerCell - 6,
            b.hCells * pxPerCell - 6
          );
        }
      }
    }
    paintCtx.globalAlpha = 1.0;
    paintTexture.needsUpdate = true;
  }

  function rebuildLabelsAndList() {
    // Rebuild 3D floating labels
    labelsLayer.innerHTML = '';
    labelEntries = [];

    zones.forEach((z) => {
      if (!z.cells.length) return;
      const b = computeBounds(z.cells);
      const el = document.createElement('div');
      el.className = 'painted-zone-label';
      el.style.borderLeftColor = z.color;
      const hTxt = z.height ? ` (${z.height}m)` : '';
      el.textContent = `${z.note}${hTxt} [${b.from}→${b.to}]`;
      labelsLayer.appendChild(el);
      labelEntries.push({ el, pos: b.worldCenter });
    });

    // Rebuild sidebar list
    zoneCountEl.textContent = String(zones.length);
    if (zones.length === 0) {
      zonesListEl.innerHTML =
        '<div class="empty-msg">Chưa có ô nào được tô. Chọn <b>Kéo vùng</b> hoặc <b>Tô ô</b> rồi vẽ lên mặt bằng.</div>';
      return;
    }

    zonesListEl.innerHTML = '';
    zones.forEach((z, idx) => {
      const b = computeBounds(z.cells);
      const item = document.createElement('div');
      item.className = 'zone-item';
      item.style.borderLeftColor = z.color;

      const hStr = z.height ? ` • Cao ${z.height}m` : '';
      item.innerHTML = `
        <div class="zone-item-info">
          <div class="zone-item-title">${escapeHtml(z.note)}</div>
          <div class="zone-item-meta">${b.from} → ${b.to} (${b.widthM}m × ${b.depthM}m, ${z.cells.length} ô${hStr})</div>
        </div>
        <button class="zone-del-btn" title="Xóa khu này">&times;</button>
      `;

      item.querySelector('.zone-del-btn').addEventListener('click', () => {
        pushHistory();
        zones.splice(idx, 1);
        syncAll();
      });

      zonesListEl.appendChild(item);
    });
  }

  function escapeHtml(str) {
    return str.replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function syncAll() {
    redrawCanvas();
    rebuildLabelsAndList();
    try {
      localStorage.setItem('daidung_grid_zones_v1', JSON.stringify(zones));
    } catch (_) {}
  }

  function eraseCellAt(col, row) {
    let changed = false;
    zones.forEach((z) => {
      const before = z.cells.length;
      z.cells = z.cells.filter(([c, r]) => !(c === col && r === row));
      if (z.cells.length !== before) changed = true;
    });
    zones = zones.filter((z) => z.cells.length > 0);
    if (changed) syncAll();
  }

  function addRectZone(c1, r1, c2, r2) {
    const minC = Math.min(c1, c2);
    const maxC = Math.max(c1, c2);
    const minR = Math.min(r1, r2);
    const maxR = Math.max(r1, r2);

    const rectCells = [];
    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        rectCells.push([c, r]);
      }
    }

    const note = (noteInput.value || '').trim() || `Khu vực ${zones.length + 1}`;
    const heightVal = heightInput.value ? Number(heightInput.value) : null;

    pushHistory();
    zones.push({
      id: Date.now() + Math.random(),
      note,
      color: activeColor,
      height: heightVal,
      cells: rectCells,
    });
    syncAll();
  }

  function updateRectPreview(c1, r1, c2, r2) {
    const minC = Math.min(c1, c2);
    const maxC = Math.max(c1, c2);
    const minR = Math.min(r1, r2);
    const maxR = Math.max(r1, r2);
    const w = (maxC - minC + 1) * cellSize;
    const d = (maxR - minR + 1) * cellSize;
    const cx = -totalSize / 2 + ((minC + maxC + 1) / 2) * cellSize;
    const cz = -totalSize / 2 + ((minR + maxR + 1) / 2) * cellSize;

    rectPreview.scale.set(w, d, 1);
    rectPreview.position.set(cx, 0.07, cz);
    rectPreview.material.color.set(activeColor);
    rectPreview.visible = true;
  }

  // Pointer interaction on the WebGL canvas
  const canvasDom = document.getElementById('canvas-container');

  canvasDom.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || mode === 'orbit') return;
    const hit = getHitCell(e.clientX, e.clientY);
    if (!hit) return;

    isDrawing = true;
    if (mode === 'rect') {
      dragStart = hit;
      updateRectPreview(hit.col, hit.row, hit.col, hit.row);
    } else if (mode === 'brush') {
      pushHistory();
      const note = (noteInput.value || '').trim() || `Khu vực ${zones.length + 1}`;
      const heightVal = heightInput.value ? Number(heightInput.value) : null;
      // Merge into last zone if same note + color, else create new
      const last = zones[zones.length - 1];
      if (last && last.note === note && last.color === activeColor && last.height === heightVal) {
        activeBrushZone = last;
      } else {
        activeBrushZone = {
          id: Date.now() + Math.random(),
          note,
          color: activeColor,
          height: heightVal,
          cells: [],
        };
        zones.push(activeBrushZone);
      }
      if (!activeBrushZone.cells.some(([c, r]) => c === hit.col && r === hit.row)) {
        activeBrushZone.cells.push([hit.col, hit.row]);
        syncAll();
      }
    } else if (mode === 'erase') {
      pushHistory();
      eraseCellAt(hit.col, hit.row);
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (!isDrawing) return;
    const hit = getHitCell(e.clientX, e.clientY);
    if (!hit) return;

    if (mode === 'rect' && dragStart) {
      updateRectPreview(dragStart.col, dragStart.row, hit.col, hit.row);
    } else if (mode === 'brush' && activeBrushZone) {
      if (!activeBrushZone.cells.some(([c, r]) => c === hit.col && r === hit.row)) {
        activeBrushZone.cells.push([hit.col, hit.row]);
        syncAll();
      }
    } else if (mode === 'erase') {
      eraseCellAt(hit.col, hit.row);
    }
  });

  window.addEventListener('pointerup', (e) => {
    if (!isDrawing) return;
    isDrawing = false;

    if (mode === 'rect' && dragStart) {
      const hit = getHitCell(e.clientX, e.clientY) || dragStart;
      rectPreview.visible = false;
      addRectZone(dragStart.col, dragStart.row, hit.col, hit.row);
      dragStart = null;
    }
    activeBrushZone = null;
  });

  // Mode buttons
  function setMode(newMode) {
    mode = newMode;
    document.querySelectorAll('.mode-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.mode === mode);
    });
    // Disable left-click orbit when painting; right-click still pans/rotates cleanly
    controls.enableRotate = mode === 'orbit';
    document.body.classList.toggle('paint-cursor', mode !== 'orbit');
  }

  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.dataset.mode));
  });

  // Color swatches
  document.querySelectorAll('.swatch').forEach((sw) => {
    sw.addEventListener('click', () => {
      document.querySelectorAll('.swatch').forEach((s) => s.classList.remove('active'));
      sw.classList.add('active');
      activeColor = sw.dataset.color;
      if (sw.dataset.preset) {
        noteInput.value = sw.dataset.preset;
      }
    });
  });

  // Undo & Clear All
  function undo() {
    if (history.length === 0) return;
    zones = JSON.parse(history.pop());
    syncAll();
    setStatus('Đã hoàn tác thao tác gần nhất.');
  }

  document.getElementById('btn-undo').addEventListener('click', undo);
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      if (document.activeElement !== noteInput && document.activeElement !== heightInput) {
        e.preventDefault();
        undo();
      }
    }
  });

  document.getElementById('btn-clear-all').addEventListener('click', () => {
    if (zones.length === 0) return;
    pushHistory();
    zones = [];
    syncAll();
    setStatus('Đã xóa toàn bộ các ô đã tô.');
  });

  // Build clean structured payload & prompt text for AI
  function buildStructuredLayout() {
    return {
      grid: GRID_CONFIG,
      updatedAt: new Date().toISOString(),
      zones: zones.map((z, idx) => {
        const b = computeBounds(z.cells);
        return {
          index: idx + 1,
          note: z.note,
          color: z.color,
          heightMeters: z.height,
          fromCell: b.from,
          toCell: b.to,
          minCol: b.minC,
          maxCol: b.maxC,
          minRow: b.minR,
          maxRow: b.maxR,
          widthMeters: b.widthM,
          depthMeters: b.depthM,
          cellCount: z.cells.length,
          isRectangle: b.isFullRect,
          cells: b.isFullRect ? undefined : z.cells,
        };
      }),
    };
  }

  function buildPromptText() {
    const data = buildStructuredLayout();
    if (data.zones.length === 0) return '';
    const lines = [
      `Hãy dựng 3D trên mặt bằng ${cells}x${cells} (mỗi ô ${cellSize}m×${cellSize}m) theo các khu mình đã tô sau:`,
    ];
    data.zones.forEach((z) => {
      const h = z.heightMeters ? `, cao ${z.heightMeters}m` : '';
      lines.push(
        `- Khu ${z.index}: "${z.note}" | Từ ô ${z.fromCell} đến ${z.toCell} (${z.widthMeters}m × ${z.depthMeters}m, ${z.cellCount} ô${h}) | Màu: ${z.color}`
      );
    });
    return lines.join('\n');
  }

  // Save directly to project layout.json so Antigravity can read it immediately
  document.getElementById('btn-save-ai').addEventListener('click', async () => {
    const payload = buildStructuredLayout();
    try {
      const resp = await fetch('/api/save-layout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload, null, 2),
      });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      setStatus('Đã lưu layout.json! Giờ bạn chỉ cần nhắn "build đi".');
    } catch (err) {
      setStatus('Lỗi lưu file: ' + err.message, true);
    }
  });

  // Copy Prompt to clipboard
  document.getElementById('btn-copy-prompt').addEventListener('click', async () => {
    const txt = buildPromptText();
    if (!txt) {
      setStatus('Bạn chưa tô ô nào để copy!', true);
      return;
    }
    try {
      await navigator.clipboard.writeText(txt);
      setStatus('Đã copy prompt vào clipboard! Dán vào chat nhé.');
    } catch (_) {
      window.prompt('Copy đoạn prompt dưới đây:', txt);
    }
  });

  // Load saved layout on startup (from server layout.json or localStorage)
  async function loadInitialLayout() {
    try {
      const resp = await fetch('/api/layout');
      if (resp.ok) {
        const data = await resp.json();
        if (Array.isArray(data.zones) && data.zones.length > 0) {
          zones = data.zones.map((z) => {
            let cellList = z.cells;
            if (!cellList && typeof z.minCol === 'number') {
              cellList = [];
              for (let r = z.minRow; r <= z.maxRow; r++) {
                for (let c = z.minCol; c <= z.maxCol; c++) {
                  cellList.push([c, r]);
                }
              }
            }
            return {
              id: Date.now() + Math.random(),
              note: z.note,
              color: z.color,
              height: z.heightMeters ?? null,
              cells: cellList || [],
            };
          });
          syncAll();
          return;
        }
      }
    } catch (_) {}

    try {
      const cached = localStorage.getItem('daidung_grid_zones_v1');
      if (cached) {
        zones = JSON.parse(cached);
        syncAll();
      }
    } catch (_) {}
  }

  loadInitialLayout();

  // Per-frame floating 3D label projection
  const proj = new THREE.Vector3();
  function updateLabels() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (const item of labelEntries) {
      proj.copy(item.pos).project(camera);
      if (proj.z > 1) {
        item.el.style.display = 'none';
        continue;
      }
      const x = (proj.x * 0.5 + 0.5) * w;
      const y = (-proj.y * 0.5 + 0.5) * h;
      if (x < 20 || x > w - 315 || y < 20 || y > h - 20) {
        item.el.style.display = 'none';
      } else {
        item.el.style.display = 'block';
        item.el.style.left = `${x}px`;
        item.el.style.top = `${y}px`;
      }
    }
  }

  return { updateLabels };
}
