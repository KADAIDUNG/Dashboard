import { loadSteelWarehouse, loadPaintWarehouse, loadVtpWarehouse } from './sheets.js';

const numFmt = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const intFmt = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });
const fmt = (n) => (Number.isFinite(n) ? numFmt.format(n) : '—');
const fmtInt = (n) => (Number.isFinite(n) ? intFmt.format(n) : '—');

const PAGE_SIZE = 30;
const charts = {};

const state = {
  steel: { stock: [], trans: [], loaded: false, subTab: 'zmm07', page: 0, lastRows: [], lastHeaders: [] },
  paint: { stock: [], trans: [], loaded: false, subTab: 'zmm07', page: 0, lastRows: [], lastHeaders: [] },
  vtp: { stock: [], trans: [], loaded: false, subTab: 'zmm07', page: 0, lastRows: [], lastHeaders: [] },
  iframe3dLoaded: false,
  steel3dLoaded: false,
  office3dLoaded: false,
  latestDate: '',
};

const TAB_META = {
  overview: ['I / TỔNG QUAN ĐIỀU HÀNH', 'Tổng Hợp 3 Kho & Nhà Máy Đại Dũng'],
  steel: ['II / KHO THÉP', 'Quản Lý Tồn Kho & Nhập Xuất Thép (Thép + zmm07)'],
  paint: ['III / KHO SƠN – KHÍ – DẦU', 'Sơn, Vật Liệu Hàn & Khí Công Nghiệp (giao dịch + zmm07)'],
  vtp: ['IV / KHO VẬT TƯ PHỤ (VTP)', 'Tồn Kho ZMM07 & Dòng Chảy Chứng Từ MB51'],
  reports: ['V / BÁO CÁO NGÀY & SO SÁNH KỲ', 'Theo Dõi Phát Sinh Hàng Ngày & Đối Chiếu Hai Kỳ'],
  global3d: ['3D / DIGITAL TWIN TOÀN CỤC', 'Mô Hình 3D Toàn Nhà Máy & Cảng Đại Dũng'],
};

const byId = (id) => document.getElementById(id);

function escapeHtml(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function setStatus(key, text, cls = '') {
  const el = byId(`status-${key}`);
  if (!el) return;
  el.textContent = text;
  el.className = `sync-dot ${cls}`;
}

function populateSelect(id, values, placeholder) {
  const sel = byId(id);
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML = placeholder ? `<option value="">${escapeHtml(placeholder)}</option>` : '';
  [...new Set(values.filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'vi'))
    .forEach((v) => {
      const opt = document.createElement('option');
      opt.value = v;
      opt.textContent = v;
      sel.appendChild(opt);
    });
  if ([...sel.options].some((o) => o.value === prev)) sel.value = prev;
}

function shadeHex(color, factor) {
  const tmp = document.createElement('canvas').getContext('2d');
  tmp.fillStyle = color || '#2563eb';
  const norm = tmp.fillStyle;
  let r = 37, g = 99, b = 235;
  if (norm.startsWith('#') && norm.length === 7) {
    r = parseInt(norm.slice(1, 3), 16);
    g = parseInt(norm.slice(3, 5), 16);
    b = parseInt(norm.slice(5, 7), 16);
  } else {
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(norm);
    if (m) { r = +m[1]; g = +m[2]; b = +m[3]; }
  }
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  if (factor >= 0) {
    return `rgb(${clamp(r + (255 - r) * factor)}, ${clamp(g + (255 - g) * factor)}, ${clamp(b + (255 - b) * factor)})`;
  }
  return `rgb(${clamp(r * (1 + factor))}, ${clamp(g * (1 + factor))}, ${clamp(b * (1 + factor))})`;
}

/**
 * Sleek 2.5D Architectural Prism Plugin for Chart.js (Figma / Dribbble Style)
 * Adds razor-sharp matte 2.5D top + side extrusion planes & crisp bevel edge to bar charts,
 * plus soft elevation shadows for doughnut & line charts.
 */
const chartElevatedPlugin = {
  id: 'executiveElevated',

  beforeDatasetDraw(chart, args) {
    const { ctx } = chart;
    const meta = args.meta;
    ctx.save();
    if (meta.type === 'bar') {
      ctx.shadowColor = 'rgba(15, 23, 42, 0.10)';
      ctx.shadowBlur = 5;
      ctx.shadowOffsetX = 2;
      ctx.shadowOffsetY = 3;
    } else if (meta.type === 'doughnut' || meta.type === 'pie') {
      ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 5;
    } else if (meta.type === 'line') {
      ctx.shadowColor = 'rgba(15, 23, 42, 0.12)';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 3;
    }
  },

  afterDatasetDraw(chart, args) {
    const { ctx } = chart;
    ctx.restore();

    const meta = args.meta;
    if (meta.type !== 'bar' || meta.hidden) return;

    const ds = chart.data.datasets[args.index];
    const isHorizontal = chart.options?.indexAxis === 'y';
    const rawColors = ds._baseColor ?? ds.backgroundColor;

    ctx.save();
    meta.data.forEach((bar, i) => {
      const p = bar.getProps(['x', 'y', 'base', 'width', 'height'], true);
      const baseColor = Array.isArray(rawColors)
        ? rawColors[i % rawColors.length]
        : typeof rawColors === 'string'
        ? rawColors
        : '#3b5284';

      const topColor = shadeHex(baseColor, 0.28);
      const sideColor = shadeHex(baseColor, -0.26);

      if (!isHorizontal) {
        const w = p.width;
        const left = p.x - w / 2;
        const right = p.x + w / 2;
        const top = Math.min(p.y, p.base);
        const bottom = Math.max(p.y, p.base);
        const h = bottom - top;
        if (h < 2 || w < 2) return;

        const dx = Math.max(4, Math.min(7, w * 0.28));
        const dy = Math.max(3, Math.round(dx * 0.68));

        // 2.5D Top illuminated plane
        ctx.beginPath();
        ctx.moveTo(left, top);
        ctx.lineTo(left + dx, top - dy);
        ctx.lineTo(right + dx, top - dy);
        ctx.lineTo(right, top);
        ctx.closePath();
        ctx.fillStyle = topColor;
        ctx.fill();

        // 2.5D Right shaded side plane
        ctx.beginPath();
        ctx.moveTo(right, top);
        ctx.lineTo(right + dx, top - dy);
        ctx.lineTo(right + dx, bottom - dy);
        ctx.lineTo(right, bottom);
        ctx.closePath();
        ctx.fillStyle = sideColor;
        ctx.fill();

        // Razor-sharp bevel highlight on top-front edge
        ctx.beginPath();
        ctx.moveTo(left + 0.5, top + 0.5);
        ctx.lineTo(right - 0.5, top + 0.5);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
        ctx.lineWidth = 0.9;
        ctx.stroke();
      } else {
        const h = p.height;
        const left = Math.min(p.x, p.base);
        const right = Math.max(p.x, p.base);
        const top = p.y - h / 2;
        const bottom = p.y + h / 2;
        const w = right - left;
        if (w < 2 || h < 2) return;

        const dx = 5;
        const dy = Math.max(3, Math.min(5, h * 0.24));

        // 2.5D Top illuminated plane along bar length
        ctx.beginPath();
        ctx.moveTo(left, top);
        ctx.lineTo(left + dx, top - dy);
        ctx.lineTo(right + dx, top - dy);
        ctx.lineTo(right, top);
        ctx.closePath();
        ctx.fillStyle = topColor;
        ctx.fill();

        // 2.5D Right shaded cap
        ctx.beginPath();
        ctx.moveTo(right, top);
        ctx.lineTo(right + dx, top - dy);
        ctx.lineTo(right + dx, bottom - dy);
        ctx.lineTo(right, bottom);
        ctx.closePath();
        ctx.fillStyle = sideColor;
        ctx.fill();

        // Razor-sharp bevel highlight
        ctx.beginPath();
        ctx.moveTo(left + 0.5, top + 0.5);
        ctx.lineTo(right - 0.5, top + 0.5);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
        ctx.lineWidth = 0.85;
        ctx.stroke();
      }
    });
    ctx.restore();
  },
};

if (typeof Chart !== 'undefined') {
  Chart.register(chartElevatedPlugin);
}

function renderChart(canvasId, config) {
  if (charts[canvasId]) charts[canvasId].destroy();
  const canvas = byId(canvasId);
  if (!canvas || typeof Chart === 'undefined') return;

  const isMobile = window.innerWidth <= 640;

  // Apply clean modern tooltips & room for 2.5D top/right extrusion
  config.options = config.options || {};
  config.options.layout = {
    padding: isMobile ? { top: 8, right: 8, bottom: 2, left: 0 } : { top: 12, right: 14, bottom: 4, left: 4 },
    ...(config.options.layout || {}),
  };
  const existingLegend = (config.options.plugins && config.options.plugins.legend) || {};
  config.options.plugins = {
    ...(config.options.plugins || {}),
    legend: {
      ...existingLegend,
      labels: {
        boxWidth: isMobile ? 10 : 14,
        padding: isMobile ? 10 : 14,
        font: { family: 'Be Vietnam Pro', weight: '600', size: isMobile ? 10 : 11.5 },
        ...(existingLegend.labels || {}),
      },
    },
    tooltip: {
      backgroundColor: 'rgba(15, 23, 42, 0.94)',
      titleColor: '#f8fafc',
      bodyColor: '#e2e8f0',
      padding: isMobile ? 8 : 10,
      cornerRadius: 8,
      displayColors: true,
      ...((config.options.plugins && config.options.plugins.tooltip) || {}),
    },
  };

  if (config.data && Array.isArray(config.data.datasets)) {
    const ctx = canvas.getContext('2d');
    const isHorizontal = config.options?.indexAxis === 'y';
    config.data.datasets.forEach((ds) => {
      const dsType = ds.type || config.type;
      if (dsType === 'bar') {
        // Store raw color for 2.5D top & side face shading
        ds._baseColor = ds.backgroundColor;
        // Sharp corners so 2.5D prism edges align seamlessly
        ds.borderRadius = 0;
        ds.borderSkipped = false;
        ds.barPercentage = 0.72;
        ds.categoryPercentage = 0.76;
        ds.maxBarThickness = isHorizontal ? 22 : 30;
        // Clean matte tonal front face
        if (typeof ds.backgroundColor === 'string') {
          const base = ds.backgroundColor;
          const grad = isHorizontal
            ? ctx.createLinearGradient(0, 0, 420, 0)
            : ctx.createLinearGradient(0, 0, 0, 260);
          grad.addColorStop(0, shadeHex(base, 0.04));
          grad.addColorStop(1, shadeHex(base, -0.08));
          ds.backgroundColor = grad;
        }
      }
      if (dsType === 'doughnut') {
        ds.borderWidth = 3;
        ds.borderColor = '#ffffff';
        ds.hoverOffset = 8;
        ds.cutout = '64%';
      }
      if (dsType === 'line') {
        ds.borderWidth = 2.5;
        ds.pointRadius = 3.5;
        ds.pointHoverRadius = 6;
        ds.pointBackgroundColor = '#ffffff';
        ds.pointBorderWidth = 2;
      }
    });
  }

  // Clean horizontal-only gridlines (or vertical-only for horizontal bar charts)
  config.options.scales = config.options.scales || {};
  if (config.type !== 'doughnut' && config.type !== 'pie') {
    const isHorizontal = config.options?.indexAxis === 'y';
    ['x', 'y'].forEach((axis) => {
      const showGrid = isHorizontal ? axis === 'x' : axis === 'y';
      const existingAxis = config.options.scales[axis] || {};
      config.options.scales[axis] = {
        border: { display: false },
        grid: { display: showGrid, color: 'rgba(148, 163, 184, 0.18)' },
        ...existingAxis,
        ticks: {
          color: '#475569',
          font: { family: 'Be Vietnam Pro', weight: '600', size: isMobile ? 9.5 : 11 },
          autoSkip: true,
          maxTicksLimit: isMobile ? (axis === 'x' && !isHorizontal ? 6 : 7) : undefined,
          ...(existingAxis.ticks || {}),
        },
      };
    });
  }

  charts[canvasId] = new Chart(canvas.getContext('2d'), config);
}

function exportCsv(filename, headers, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function renderPaginatedTable({ headId, bodyId, countId, pagerId, headers, rows, page, onPage }) {
  byId(headId).innerHTML = `<tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr>`;
  byId(countId).textContent = `${fmtInt(rows.length)} dòng`;

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(page, 0), totalPages - 1);
  const slice = rows.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  if (slice.length === 0) {
    byId(bodyId).innerHTML = `<tr><td colspan="${headers.length}" class="empty-cell">Không có dữ liệu phù hợp với bộ lọc.</td></tr>`;
  } else {
    byId(bodyId).innerHTML = slice
      .map((r) => `<tr>${r.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`)
      .join('');
  }

  const pager = byId(pagerId);
  pager.innerHTML = `
    <span>Trang <b>${safePage + 1}</b> / ${totalPages}</span>
    <button type="button" id="${pagerId}-prev" ${safePage === 0 ? 'disabled' : ''}>← Trước</button>
    <button type="button" id="${pagerId}-next" ${safePage >= totalPages - 1 ? 'disabled' : ''}>Sau →</button>
  `;
  byId(`${pagerId}-prev`).onclick = () => onPage(safePage - 1);
  byId(`${pagerId}-next`).onclick = () => onPage(safePage + 1);
}

// =====================================================================
// MOBILE DRAWER & TAB SWITCHING
// =====================================================================
const appShellEl = document.querySelector('.app-shell');
const sidebarEl = byId('app-sidebar');
const drawerBackdropEl = byId('mobile-drawer-backdrop');
const mobileMenuBtn = byId('btn-mobile-menu');
const closeSidebarBtn = byId('btn-close-sidebar');

function setMobileDrawer(open) {
  if (!sidebarEl || !drawerBackdropEl) return;
  sidebarEl.classList.toggle('drawer-open', open);
  drawerBackdropEl.classList.toggle('open', open);
  if (mobileMenuBtn) mobileMenuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
}

mobileMenuBtn?.addEventListener('click', () => {
  const isOpen = sidebarEl?.classList.contains('drawer-open');
  setMobileDrawer(!isOpen);
});
closeSidebarBtn?.addEventListener('click', () => setMobileDrawer(false));
drawerBackdropEl?.addEventListener('click', () => setMobileDrawer(false));
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') setMobileDrawer(false);
});

function sync3dPauseState(activeFrameId) {
  ['iframe-global-3d', 'iframe-steel-3d', 'iframe-vtp-3d', 'iframe-office-3d'].forEach((id) => {
    const f = byId(id);
    if (!f || !f.contentWindow) return;
    try {
      f.contentWindow.postMessage({ type: id === activeFrameId ? 'RESUME_3D' : 'PAUSE_3D' }, '*');
    } catch (_) {}
  });
}

function switchTab(tabKey) {
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabKey));
  document.querySelectorAll('.mobile-nav-item').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabKey));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tabKey}`));
  if (appShellEl) appShellEl.classList.toggle('is-3d-active', tabKey === 'global3d');

  setMobileDrawer(false);

  const activePanel = byId(`tab-${tabKey}`);
  if (activePanel && tabKey !== 'global3d') activePanel.scrollTop = 0;

  const [eyebrow, title] = TAB_META[tabKey] || TAB_META.overview;
  byId('page-eyebrow').textContent = eyebrow;
  byId('page-title').textContent = title;

  if (tabKey === 'global3d' && !state.iframe3dLoaded) {
    byId('iframe-global-3d').src = '3d/index.html?embed=1';
    state.iframe3dLoaded = true;
  }

  // Pause all hidden 3D WebGL iframes so non-3D tabs run at locked 60 FPS with 0% background GPU!
  if (tabKey !== 'global3d') {
    sync3dPauseState(null);
  } else {
    const officeVisible = byId('iframe-office-3d')?.style.display === 'block';
    const steelVisible = byId('iframe-steel-3d')?.style.display === 'block';
    const vtpVisible = byId('iframe-vtp-3d')?.style.display === 'block';
    sync3dPauseState(officeVisible ? 'iframe-office-3d' : steelVisible ? 'iframe-steel-3d' : vtpVisible ? 'iframe-vtp-3d' : 'iframe-global-3d');
  }

  // Ensure charts in the newly shown panel size cleanly after becoming visible
  requestAnimationFrame(() => {
    Object.values(charts).forEach((ch) => {
      try { ch.resize(); } catch (_) {}
    });
  });
}

document.querySelectorAll('.nav-btn, .mobile-nav-item').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});
document.querySelectorAll('[data-jump]').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.jump));
});

// =====================================================================
// GLOBAL 3D <-> READ-ONLY STEEL YARD 3D DRILLDOWN
// =====================================================================
function openSteelYard3DReadOnly() {
  switchTab('global3d');
  const globalFrame = byId('iframe-global-3d');
  const steelFrame = byId('iframe-steel-3d');
  const vtpFrame = byId('iframe-vtp-3d');
  const officeFrame = byId('iframe-office-3d');
  const kpiStrip = byId('hud-3d-kpi-strip');

  if (!state.steel3dLoaded) {
    steelFrame.src = 'steel3d/index.html?readonly=1';
    state.steel3dLoaded = true;
  }
  globalFrame.style.display = 'none';
  if (vtpFrame) vtpFrame.style.display = 'none';
  if (officeFrame) officeFrame.style.display = 'none';
  kpiStrip.style.display = 'none';
  steelFrame.style.display = 'block';
  sync3dPauseState('iframe-steel-3d');
  byId('page-eyebrow').textContent = '3D / BÃI THÉP TẤM CHI TIẾT (CHỈ XEM)';
  byId('page-title').textContent = 'Bãi Thép 3D — DDC Shipyard (150m × 18m · Read-Only)';
}

function closeSteelYard3DReadOnly() {
  byId('iframe-steel-3d').style.display = 'none';
  const vtpFrame = byId('iframe-vtp-3d');
  if (vtpFrame) vtpFrame.style.display = 'none';
  const officeFrame = byId('iframe-office-3d');
  if (officeFrame) officeFrame.style.display = 'none';
  byId('iframe-global-3d').style.display = 'block';
  sync3dPauseState('iframe-global-3d');
  byId('hud-3d-kpi-strip').style.display = 'flex';
  const [eyebrow, title] = TAB_META.global3d;
  byId('page-eyebrow').textContent = eyebrow;
  byId('page-title').textContent = title;
}

function openVtp3DReadOnly() {
  switchTab('global3d');
  const globalFrame = byId('iframe-global-3d');
  const steelFrame = byId('iframe-steel-3d');
  const vtpFrame = byId('iframe-vtp-3d');
  const officeFrame = byId('iframe-office-3d');
  const kpiStrip = byId('hud-3d-kpi-strip');

  if (!state.vtp3dLoaded) {
    vtpFrame.src = 'vtp3d/index.html?readonly=1#warehouse3d';
    state.vtp3dLoaded = true;
  }
  globalFrame.style.display = 'none';
  steelFrame.style.display = 'none';
  if (officeFrame) officeFrame.style.display = 'none';
  kpiStrip.style.display = 'none';
  vtpFrame.style.display = 'block';
  sync3dPauseState('iframe-vtp-3d');
  byId('page-eyebrow').textContent = '3D / KHO VẬT TƯ PHỤ (VTP · CHỈ XEM)';
  byId('page-title').textContent = 'Kho VTP 3D — Không Gian Kệ Hàng & Heatmap Tồn Kho (Read-Only)';
}

function openOffice3D() {
  switchTab('global3d');
  const globalFrame = byId('iframe-global-3d');
  const steelFrame = byId('iframe-steel-3d');
  const vtpFrame = byId('iframe-vtp-3d');
  const officeFrame = byId('iframe-office-3d');
  const kpiStrip = byId('hud-3d-kpi-strip');

  if (!state.office3dLoaded) {
    officeFrame.src = 'office3d/index.html?embed=1';
    state.office3dLoaded = true;
  }
  globalFrame.style.display = 'none';
  steelFrame.style.display = 'none';
  if (vtpFrame) vtpFrame.style.display = 'none';
  kpiStrip.style.display = 'none';
  officeFrame.style.display = 'block';
  sync3dPauseState('iframe-office-3d');
  byId('page-eyebrow').textContent = '3D / VĂN PHÒNG KỸ THUẬT & ĐIỀU PHỐI';
  byId('page-title').textContent = 'Mô Hình 3D Khu Văn Phòng — Digital Twin 360°';
}

window.addEventListener('message', (e) => {
  if (!e.data || typeof e.data !== 'object') return;
  if (e.data.type === 'OPEN_STEEL_3D') openSteelYard3DReadOnly();
  else if (e.data.type === 'CLOSE_STEEL_3D') closeSteelYard3DReadOnly();
  else if (e.data.type === 'OPEN_VTP_3D') openVtp3DReadOnly();
  else if (e.data.type === 'CLOSE_VTP_3D') closeSteelYard3DReadOnly();
  else if (e.data.type === 'OPEN_OFFICE_3D') openOffice3D();
  else if (e.data.type === 'CLOSE_OFFICE_3D') closeSteelYard3DReadOnly();
});

byId('btn-open-steel3d-direct')?.addEventListener('click', openSteelYard3DReadOnly);
byId('btn-open-vtp3d-direct')?.addEventListener('click', openVtp3DReadOnly);
byId('btn-open-office3d-direct')?.addEventListener('click', openOffice3D);

// =====================================================================
// RENDER OVERVIEW (CEO) + CROSS-WAREHOUSE PROJECT MATRIX
// =====================================================================
function renderOverview() {
  const stStock = state.steel.stock;
  const stTrans = state.steel.trans;
  const ptStock = state.paint.stock;
  const ptTrans = state.paint.trans;
  const vtpStock = state.vtp.stock;
  const vtpTrans = state.vtp.trans;

  const steelUuTon = stStock.reduce((s, r) => s + r.uuTon, 0);
  const steelBlockTon = stStock.reduce((s, r) => s + r.blockTon, 0);
  const steelAlt = stStock.reduce((s, r) => s + r.altQty, 0);
  const steelInTon = stTrans.filter((r) => r.type === 'Nhập').reduce((s, r) => s + r.qtyTon, 0);
  const steelOutTon = stTrans.filter((r) => r.type === 'Xuất').reduce((s, r) => s + r.qtyTon, 0);

  const paintSkus = new Set(ptStock.map((r) => r.code)).size;
  const paintVlhTon = ptStock
    .filter((r) => r.businessGroup === 'VLH' && r.unit === 'Tấn')
    .reduce((s, r) => s + r.qty, 0);

  const vtpUu = vtpStock.reduce((s, r) => s + r.uu, 0);
  const vtpSkus = new Set(vtpStock.map((r) => r.code)).size;

  const totalTx = stTrans.length + ptTrans.length + vtpTrans.length;
  const allProjects = new Set([
    ...stStock.map((r) => r.project),
    ...ptStock.map((r) => r.project),
    ...vtpStock.map((r) => r.project),
  ]);
  allProjects.delete('Kho Chung');
  allProjects.delete('');

  // Latest active date across all 3 warehouses
  const allDates = [
    ...stTrans.map((r) => r.date),
    ...ptTrans.map((r) => r.date),
    ...vtpTrans.map((r) => r.date),
  ].filter(Boolean).sort();
  if (allDates.length > 0) {
    state.latestDate = allDates[allDates.length - 1];
    byId('latest-data-badge').textContent = `Chứng từ mới nhất: ${state.latestDate.split('-').reverse().join('/')}`;
  }

  // Spotlight executive insights
  if (state.steel.loaded) {
    const blockPct = steelUuTon + steelBlockTon > 0 ? (steelBlockTon / (steelUuTon + steelBlockTon)) * 100 : 0;
    byId('spot-block').textContent = `Tồn Block Thép: ${fmt(steelBlockTon)} Tấn (${fmt(blockPct)}% tổng tồn)`;
    const outRatio = steelInTon > 0 ? (steelOutTon / steelInTon) * 100 : 0;
    byId('spot-ratio').textContent = `Tỷ lệ Xuất / Nhập Thép: ${fmt(outRatio)}% (Ròng: ${fmt(steelInTon - steelOutTon)} Tấn)`;
  }

  // KPI cards + Live 3D HUD Strip
  byId('ov-steel-stock').textContent = state.steel.loaded ? `${fmt(steelUuTon)} Tấn` : '—';
  byId('ov-steel-stock-sub').textContent = state.steel.loaded
    ? `${fmtInt(stStock.length)} dòng tồn • ${fmtInt(steelAlt)} tấm/cây`
    : 'Đang tải...';
  byId('hud3d-steel').textContent = state.steel.loaded ? `${fmt(steelUuTon)} Tấn` : '—';

  byId('ov-steel-io').innerHTML = state.steel.loaded
    ? `<div class="kpi-split">
         <div class="kpi-split-col">
           <span class="kpi-split-lbl">▲ Nhập</span>
           <span class="kpi-split-num">${fmt(steelInTon)}</span>
         </div>
         <div class="kpi-split-div"></div>
         <div class="kpi-split-col">
           <span class="kpi-split-lbl">▼ Xuất</span>
           <span class="kpi-split-num">${fmt(steelOutTon)}</span>
         </div>
       </div>`
    : '—';
  byId('ov-steel-io-sub').textContent = state.steel.loaded
    ? `Tổng phát sinh (Tấn) • ${fmtInt(stTrans.length)} lượt`
    : 'Đang tải...';

  byId('ov-paint-stock').textContent = state.paint.loaded ? `${fmtInt(paintSkus)} mã` : '—';
  byId('ov-paint-stock-sub').textContent = state.paint.loaded
    ? `${fmtInt(ptStock.length)} lô tồn • VLH: ${fmt(paintVlhTon)} Tấn`
    : 'Đang tải...';
  byId('hud3d-paint').textContent = state.paint.loaded ? `${fmtInt(paintSkus)} mã` : '—';

  byId('ov-vtp-stock').textContent = state.vtp.loaded ? fmtInt(vtpUu) : '—';
  byId('ov-vtp-stock-sub').textContent = state.vtp.loaded
    ? `${fmtInt(vtpSkus)} mã VT • ${fmtInt(vtpStock.length)} dòng tồn`
    : 'Đang tải...';
  byId('hud3d-vtp').textContent = state.vtp.loaded ? `${fmtInt(vtpSkus)} mã` : '—';

  byId('ov-total-tx').textContent = fmtInt(totalTx);
  byId('ov-total-tx-sub').textContent = `Thép ${fmtInt(stTrans.length)} • Sơn ${fmtInt(ptTrans.length)} • VTP ${fmtInt(vtpTrans.length)}`;
  byId('ov-total-projects').textContent = fmtInt(allProjects.size);

  // Executive 3-Warehouse Summary Table
  const summaryRows = [
    {
      name: 'Kho Thép',
      sheets: 'Thép + zmm07',
      stockRows: fmtInt(stStock.length),
      mainStock: `${fmt(steelUuTon)} Tấn UU (${fmt(steelBlockTon)} Tấn Block)`,
      tx: fmtInt(stTrans.length),
      projects: fmtInt(new Set(stStock.map((r) => r.project)).size),
      tab: 'steel',
    },
    {
      name: 'Kho Sơn – Khí – Dầu',
      sheets: 'giao dịch + zmm07',
      stockRows: fmtInt(ptStock.length),
      mainStock: `${fmtInt(paintSkus)} mã (VLH ${fmt(paintVlhTon)} Tấn)`,
      tx: fmtInt(ptTrans.length),
      projects: fmtInt(new Set(ptStock.map((r) => r.project)).size),
      tab: 'paint',
    },
    {
      name: 'Kho VTP (Vật tư phụ)',
      sheets: 'MB51 + zmm07',
      stockRows: fmtInt(vtpStock.length),
      mainStock: `${fmtInt(vtpUu)} ĐVT (${fmtInt(vtpSkus)} mã)`,
      tx: fmtInt(vtpTrans.length),
      projects: fmtInt(new Set(vtpStock.map((r) => r.project)).size),
      tab: 'vtp',
    },
  ];

  byId('ov-summary-body').innerHTML = summaryRows
    .map(
      (r) => `
      <tr>
        <td><b>${escapeHtml(r.name)}</b></td>
        <td>${escapeHtml(r.sheets)}</td>
        <td>${r.stockRows}</td>
        <td><b>${escapeHtml(r.mainStock)}</b></td>
        <td>${r.tx}</td>
        <td>${r.projects}</td>
        <td><button class="btn-link" data-open-tab="${r.tab}">Mở chi tiết →</button></td>
      </tr>`
    )
    .join('');

  document.querySelectorAll('[data-open-tab]').forEach((b) => {
    b.onclick = () => switchTab(b.dataset.openTab);
  });

  // 4 Executive Charts
  if (state.steel.loaded) {
    // Chart 1: Steel monthly In / Out + Net Line
    const byMonth = new Map();
    stTrans.forEach((r) => {
      if (!r.month) return;
      if (!byMonth.has(r.month)) byMonth.set(r.month, { inT: 0, outT: 0 });
      const rec = byMonth.get(r.month);
      if (r.type === 'Nhập') rec.inT += r.qtyTon;
      else if (r.type === 'Xuất') rec.outT += r.qtyTon;
    });
    const months = [...byMonth.keys()].sort().slice(-12);
    renderChart('chart-ov-steel-trend', {
      type: 'bar',
      data: {
        labels: months,
        datasets: [
          { label: 'Nhập (Tấn)', data: months.map((m) => Number(byMonth.get(m).inT.toFixed(1))), backgroundColor: '#16a34a', borderRadius: 5 },
          { label: 'Xuất (Tấn)', data: months.map((m) => Number(byMonth.get(m).outT.toFixed(1))), backgroundColor: '#c83721', borderRadius: 5 },
        ],
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } },
    });

    // Chart 2: Top 10 Projects by Steel Stock
    const byProj = new Map();
    stStock.forEach((r) => byProj.set(r.project, (byProj.get(r.project) || 0) + r.uuTon));
    const topP = [...byProj.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
    if (topP.length > 0) {
      byId('spot-top-proj').textContent = `Dự án tồn Thép lớn nhất: ${topP[0][0]} (${fmt(topP[0][1])} Tấn)`;
    }
    renderChart('chart-ov-projects', {
      type: 'bar',
      data: {
        labels: topP.map(([k]) => (k.length > 26 ? k.slice(0, 24) + '…' : k)),
        datasets: [{ label: 'Tồn Thép (Tấn)', data: topP.map(([, v]) => Number(v.toFixed(1))), backgroundColor: '#2563eb', borderRadius: 5 }],
      },
      options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } },
    });

    // Chart 4: Steel Category Breakdown Doughnut
    const byCat = new Map();
    stStock.forEach((r) => byCat.set(r.category, (byCat.get(r.category) || 0) + r.uuTon));
    const topC = [...byCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 7);
    renderChart('chart-ov-steel-cat', {
      type: 'doughnut',
      data: {
        labels: topC.map(([k]) => k),
        datasets: [{ data: topC.map(([, v]) => Number(v.toFixed(1))), backgroundColor: ['#c83721', '#2563eb', '#0d9488', '#d97706', '#7c3aed', '#64748b', '#16a34a'] }],
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right' } } },
    });

    // Chart 5: Top 8 Projects Stacked UU vs Block
    const pUuBlk = new Map();
    stStock.forEach((r) => {
      if (!pUuBlk.has(r.project)) pUuBlk.set(r.project, { uu: 0, blk: 0 });
      pUuBlk.get(r.project).uu += r.uuTon;
      pUuBlk.get(r.project).blk += r.blockTon;
    });
    const topUB = [...pUuBlk.entries()].sort((a, b) => (b[1].uu + b[1].blk) - (a[1].uu + a[1].blk)).slice(0, 8);
    renderChart('chart-ov-uu-block', {
      type: 'bar',
      data: {
        labels: topUB.map(([k]) => (k.length > 18 ? k.slice(0, 16) + '…' : k)),
        datasets: [
          { label: 'Khả dụng UU (Tấn)', data: topUB.map(([, v]) => Number(v.uu.toFixed(1))), backgroundColor: '#2563eb', borderRadius: 4 },
          { label: 'Tồn Block (Tấn)', data: topUB.map(([, v]) => Number(v.blk.toFixed(1))), backgroundColor: '#f59e0b', borderRadius: 4 },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: { x: { stacked: true }, y: { stacked: true } },
        plugins: { legend: { position: 'bottom' } },
      },
    });
  }

  // Chart 6: 3-Warehouse Transaction Share Doughnut
  renderChart('chart-ov-share', {
    type: 'doughnut',
    data: {
      labels: ['Kho Thép', 'Kho Sơn – Khí – Dầu', 'Kho VTP (MB51)'],
      datasets: [{ data: [stTrans.length, ptTrans.length, vtpTrans.length], backgroundColor: ['#c83721', '#0d9488', '#d97706'] }],
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } },
  });

  // Chart 3: 3-Warehouse Monthly Activity Pulse (Transaction counts)
  const pulseMap = new Map();
  const addPulse = (list, key) => {
    list.forEach((r) => {
      if (!r.month) return;
      if (!pulseMap.has(r.month)) pulseMap.set(r.month, { steel: 0, paint: 0, vtp: 0 });
      pulseMap.get(r.month)[key]++;
    });
  };
  addPulse(stTrans, 'steel');
  addPulse(ptTrans, 'paint');
  addPulse(vtpTrans, 'vtp');
  const pulseMonths = [...pulseMap.keys()].sort().slice(-12);
  renderChart('chart-ov-3wh-pulse', {
    type: 'line',
    data: {
      labels: pulseMonths,
      datasets: [
        { label: 'Kho Thép', data: pulseMonths.map((m) => pulseMap.get(m).steel), borderColor: '#c83721', tension: 0.3, fill: false },
        { label: 'Kho Sơn–Khí', data: pulseMonths.map((m) => pulseMap.get(m).paint), borderColor: '#0d9488', tension: 0.3, fill: false },
        { label: 'Kho VTP', data: pulseMonths.map((m) => pulseMap.get(m).vtp), borderColor: '#d97706', tension: 0.3, fill: false },
      ],
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } },
  });

  renderProjectMatrix();
}

function renderProjectMatrix() {
  const map = new Map();
  const ensure = (p) => {
    const key = p || 'Kho Chung';
    if (!map.has(key)) map.set(key, { name: key, stUu: 0, stBlock: 0, stOut: 0, ptSkus: new Set(), vtpUu: 0, tx: 0 });
    return map.get(key);
  };

  state.steel.stock.forEach((r) => { const m = ensure(r.project); m.stUu += r.uuTon; m.stBlock += r.blockTon; });
  state.steel.trans.forEach((r) => { const m = ensure(r.project); m.tx++; if (r.type === 'Xuất') m.stOut += r.qtyTon; });
  state.paint.stock.forEach((r) => { const m = ensure(r.project); m.ptSkus.add(r.code); });
  state.paint.trans.forEach((r) => { const m = ensure(r.project); m.tx++; });
  state.vtp.stock.forEach((r) => { const m = ensure(r.project); m.vtpUu += r.uu; });

  const q = (byId('ov-proj-search')?.value || '').trim().toLowerCase();
  const list = [...map.values()]
    .filter((p) => !q || p.name.toLowerCase().includes(q))
    .sort((a, b) => (b.stUu + b.stOut) - (a.stUu + a.stOut))
    .slice(0, 15);

  const tbody = byId('ov-project-matrix-body');
  if (!list.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-cell">Không tìm thấy dự án phù hợp.</td></tr>';
    return;
  }
  tbody.innerHTML = list
    .map(
      (p) => `
      <tr>
        <td><b>${escapeHtml(p.name)}</b></td>
        <td>${fmt(p.stUu)}</td>
        <td>${fmt(p.stBlock)}</td>
        <td>${fmt(p.stOut)}</td>
        <td>${fmtInt(p.ptSkus.size)} mã</td>
        <td>${fmtInt(p.vtpUu)}</td>
        <td><b>${fmtInt(p.tx)}</b></td>
      </tr>`
    )
    .join('');
}

// =====================================================================
// RENDER TAB 2: KHO THÉP
// =====================================================================
function renderSteelTab() {
  const { stock, trans, subTab } = state.steel;
  const uuTon = stock.reduce((s, r) => s + r.uuTon, 0);
  const blockTon = stock.reduce((s, r) => s + r.blockTon, 0);
  const altSum = stock.reduce((s, r) => s + r.altQty, 0);
  const inRows = trans.filter((r) => r.type === 'Nhập');
  const outRows = trans.filter((r) => r.type === 'Xuất');

  byId('st-kpi-uu').textContent = `${fmt(uuTon)} Tấn`;
  byId('st-kpi-alt').textContent = `${fmtInt(altSum)} tấm/cây • ${fmtInt(stock.length)} dòng`;
  byId('st-kpi-block').textContent = `${fmt(blockTon)} Tấn`;
  const blkPct = uuTon + blockTon > 0 ? (blockTon / (uuTon + blockTon)) * 100 : 0;
  byId('st-kpi-block-pct').textContent = `Chiếm ${fmt(blkPct)}% tổng tồn kho`;
  byId('st-kpi-in').textContent = `${fmt(inRows.reduce((s, r) => s + r.qtyTon, 0))} Tấn`;
  byId('st-kpi-in-cnt').textContent = `${fmtInt(inRows.length)} lượt nhập`;
  byId('st-kpi-out').textContent = `${fmt(outRows.reduce((s, r) => s + r.qtyTon, 0))} Tấn`;
  byId('st-kpi-out-cnt').textContent = `${fmtInt(outRows.length)} lượt xuất`;

  // Warehouse-specific charts
  const catMap = new Map();
  stock.forEach((r) => {
    if (!catMap.has(r.category)) catMap.set(r.category, { uu: 0, blk: 0 });
    catMap.get(r.category).uu += r.uuTon;
    catMap.get(r.category).blk += r.blockTon;
  });
  const topCats = [...catMap.entries()].sort((a, b) => b[1].uu - a[1].uu).slice(0, 7);
  renderChart('chart-st-cat', {
    type: 'bar',
    data: {
      labels: topCats.map(([k]) => k),
      datasets: [
        { label: 'Khả dụng UU (Tấn)', data: topCats.map(([, v]) => Number(v.uu.toFixed(1))), backgroundColor: '#c83721', borderRadius: 4 },
        { label: 'Tồn Block (Tấn)', data: topCats.map(([, v]) => Number(v.blk.toFixed(1))), backgroundColor: '#f59e0b', borderRadius: 4 },
      ],
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } },
  });

  const outProj = new Map();
  outRows.forEach((r) => outProj.set(r.project, (outProj.get(r.project) || 0) + r.qtyTon));
  const topOut = [...outProj.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  renderChart('chart-st-out-proj', {
    type: 'bar',
    data: {
      labels: topOut.map(([k]) => (k.length > 26 ? k.slice(0, 24) + '…' : k)),
      datasets: [{ label: 'Đã xuất (Tấn)', data: topOut.map(([, v]) => Number(v.toFixed(1))), backgroundColor: '#2563eb', borderRadius: 4 }],
    },
    options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } },
  });

  // Steel Chart 3: Monthly In / Out & Net Flow Combo
  const stM = new Map();
  trans.forEach((r) => {
    if (!r.month) return;
    if (!stM.has(r.month)) stM.set(r.month, { inT: 0, outT: 0 });
    if (r.type === 'Nhập') stM.get(r.month).inT += r.qtyTon;
    else if (r.type === 'Xuất') stM.get(r.month).outT += r.qtyTon;
  });
  const stMonths = [...stM.keys()].sort().slice(-12);
  renderChart('chart-st-net', {
    data: {
      labels: stMonths,
      datasets: [
        { type: 'bar', label: 'Nhập (Tấn)', data: stMonths.map((m) => Number(stM.get(m).inT.toFixed(1))), backgroundColor: 'rgba(22,163,74,0.78)', borderRadius: 4 },
        { type: 'bar', label: 'Xuất (Tấn)', data: stMonths.map((m) => Number(stM.get(m).outT.toFixed(1))), backgroundColor: 'rgba(200,55,33,0.78)', borderRadius: 4 },
        { type: 'line', label: 'Ròng (Nhập - Xuất)', data: stMonths.map((m) => Number((stM.get(m).inT - stM.get(m).outT).toFixed(1))), borderColor: '#1d4ed8', backgroundColor: '#1d4ed8', tension: 0.3, borderWidth: 2.5 },
      ],
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } },
  });

  // Steel Chart 4: Top 10 Heaviest Steel SKUs in Stock
  const skuMap = new Map();
  stock.forEach((r) => {
    const lbl = r.name || r.code;
    skuMap.set(lbl, (skuMap.get(lbl) || 0) + r.uuTon);
  });
  const topSkus = [...skuMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  renderChart('chart-st-top-sku', {
    type: 'bar',
    data: {
      labels: topSkus.map(([k]) => (k.length > 26 ? k.slice(0, 24) + '…' : k)),
      datasets: [{ label: 'Tồn UU (Tấn)', data: topSkus.map(([, v]) => Number(v.toFixed(1))), backgroundColor: '#0f766e', borderRadius: 4 }],
    },
    options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } },
  });

  // Steel Chart 5: Stock by Project (Top 10 Projects — UU vs Block Tonnage)
  const stStockProj = new Map();
  stock.forEach((r) => {
    const p = r.project || 'Kho Chung';
    if (!stStockProj.has(p)) stStockProj.set(p, { uu: 0, blk: 0 });
    stStockProj.get(p).uu += r.uuTon;
    stStockProj.get(p).blk += r.blockTon;
  });
  const topStStockP = [...stStockProj.entries()]
    .sort((a, b) => (b[1].uu + b[1].blk) - (a[1].uu + a[1].blk))
    .slice(0, 10);
  renderChart('chart-st-stock-proj', {
    type: 'bar',
    data: {
      labels: topStStockP.map(([k]) => (k.length > 24 ? k.slice(0, 22) + '…' : k)),
      datasets: [
        { label: 'Tồn UU (Tấn)', data: topStStockP.map(([, v]) => Number(v.uu.toFixed(1))), backgroundColor: '#c83721', borderRadius: 4 },
        { label: 'Tồn Block (Tấn)', data: topStStockP.map(([, v]) => Number(v.blk.toFixed(1))), backgroundColor: '#f59e0b', borderRadius: 4 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: { x: { stacked: true }, y: { stacked: true } },
      plugins: { legend: { position: 'bottom' } },
    },
  });

  // Filters
  const q = byId('st-search').value.trim().toLowerCase();
  const proj = byId('st-project').value;
  const cat = byId('st-category').value;
  const txType = byId('st-type').value;
  const dFrom = byId('st-from').value;
  const dTo = byId('st-to').value;

  if (subTab === 'zmm07') {
    byId('st-table-title').textContent = 'Danh sách Tồn kho Thép (zmm07)';
    const filtered = stock.filter((r) => {
      if (proj && r.project !== proj) return false;
      if (cat && r.category !== cat) return false;
      if (q && !`${r.code} ${r.name} ${r.batch} ${r.project}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const headers = ['Phân loại', 'Mã VT', 'Tên vật tư', 'Quy cách / Batch', 'Tồn UU (KG)', 'Tồn Block (KG)', 'Quy đổi', 'Dự án'];
    const rows = filtered.map((r) => [r.category, r.code, r.name, r.batch, fmt(r.uuKg), fmt(r.blockKg), `${fmt(r.altQty)} ${r.altUnit}`, r.project]);
    state.steel.lastHeaders = headers;
    state.steel.lastRows = rows;
    renderPaginatedTable({ headId: 'st-table-head', bodyId: 'st-table-body', countId: 'st-table-count', pagerId: 'st-pager', headers, rows, page: state.steel.page, onPage: (p) => { state.steel.page = p; renderSteelTab(); } });
  } else {
    byId('st-table-title').textContent = 'Nhật ký Nhập – Xuất Kho Thép (Thép)';
    const filtered = trans.filter((r) => {
      if (proj && r.project !== proj) return false;
      if (cat && r.category !== cat) return false;
      if (txType && r.type !== txType) return false;
      if (dFrom && (!r.date || r.date < dFrom)) return false;
      if (dTo && (!r.date || r.date > dTo)) return false;
      if (q && !`${r.code} ${r.name} ${r.spec} ${r.project} ${r.type}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const headers = ['Ngày', 'Loại', 'Mã VT', 'Tên vật tư', 'Quy cách', 'Khối lượng (KG)', 'SL Quy đổi', 'Dự án'];
    const rows = filtered.map((r) => [r.date || '—', r.type, r.code, r.name, r.spec, fmt(r.qtyKg), `${fmt(r.altQty)} ${r.altUnit}`, r.project]);
    state.steel.lastHeaders = headers;
    state.steel.lastRows = rows;
    renderPaginatedTable({ headId: 'st-table-head', bodyId: 'st-table-body', countId: 'st-table-count', pagerId: 'st-pager', headers, rows, page: state.steel.page, onPage: (p) => { state.steel.page = p; renderSteelTab(); } });
  }
}

// =====================================================================
// RENDER TAB 3: KHO SƠN - KHÍ - DẦU
// =====================================================================
function renderPaintTab() {
  const { stock, trans, subTab } = state.paint;
  const sonRows = stock.filter((r) => r.businessGroup === 'Sơn');
  const dayHanRows = stock.filter((r) => r.vlhSubGroup === 'Dây hàn');
  const thuocHanRows = stock.filter((r) => r.vlhSubGroup === 'Thuốc hàn');
  const queHanRows = stock.filter((r) => r.vlhSubGroup === 'Que hàn');
  const khiRows = stock.filter((r) => r.businessGroup === 'Khí');

  const dayHanSum = dayHanRows.filter((r) => r.unit === 'Tấn').reduce((s, r) => s + r.qty, 0);
  const thuocHanSum = thuocHanRows.filter((r) => r.unit === 'Tấn').reduce((s, r) => s + r.qty, 0);
  const queHanTon = queHanRows.filter((r) => r.unit === 'Tấn').reduce((s, r) => s + r.qty, 0);
  const queHanKg = queHanTon * 1000;
  const queHanCay = queHanRows.filter((r) => /cây|cay/i.test(r.unit || '')).reduce((s, r) => s + r.qty, 0);
  const vlhTotalTon = dayHanSum + thuocHanSum + queHanTon;

  const queHanParts = [];
  if (queHanKg > 0) queHanParts.push(`${fmt(queHanKg)} Kg`);
  if (queHanCay > 0) queHanParts.push(`${fmtInt(queHanCay)} Cây`);
  const queHanText = queHanParts.length > 0 ? queHanParts.join(' · ') : '0 Kg';

  byId('pt-kpi-son').textContent = fmt(sonRows.reduce((s, r) => s + r.qty, 0));
  byId('pt-kpi-son-sub').textContent = `${fmtInt(new Set(sonRows.map((r) => r.code)).size)} mã vật tư Sơn`;
  byId('pt-kpi-quehan').textContent = queHanText;
  byId('pt-kpi-thuochan').textContent = `${fmt(thuocHanSum)} Tấn`;
  byId('pt-kpi-dayhan').textContent = `${fmt(dayHanSum)} Tấn`;
  byId('pt-kpi-vlh-sub').textContent = queHanCay > 0
    ? `Tổng trọng lượng: ${fmt(vlhTotalTon)} Tấn (+ ${fmtInt(queHanCay)} Cây)`
    : `Tổng VLH: ${fmt(vlhTotalTon)} Tấn • Quy đổi KG → Tấn`;
  byId('pt-kpi-khi').textContent = fmt(khiRows.reduce((s, r) => s + r.qty, 0));
  byId('pt-kpi-khi-sub').textContent = `${fmtInt(new Set(khiRows.map((r) => r.code)).size)} mã Khí & Nhiên liệu`;
  byId('pt-kpi-tx').textContent = fmtInt(trans.length);

  // Unit-separated stock summary table
  const unitMap = new Map();
  stock.forEach((r) => {
    const labelGroup = r.vlhSubGroup ? `VLH · ${r.vlhSubGroup}` : r.businessGroup;
    const k = `${labelGroup}|${r.group}|${r.unit || '—'}`;
    if (!unitMap.has(k)) unitMap.set(k, { bg: labelGroup, g: r.group, u: r.unit || '—', cnt: 0, sum: 0 });
    const rec = unitMap.get(k);
    rec.cnt++;
    rec.sum += r.qty;
  });
  const unitRows = [...unitMap.values()].sort((a, b) => a.bg.localeCompare(b.bg, 'vi') || b.sum - a.sum);
  byId('pt-unit-summary-body').innerHTML = unitRows
    .map((r) => `<tr><td><b>${escapeHtml(r.bg)}</b></td><td>${escapeHtml(r.g)}</td><td>${fmtInt(r.cnt)}</td><td><b>${fmt(r.sum)}</b></td><td>${escapeHtml(r.u)}</td></tr>`)
    .join('');

  // Charts (split VLH into Dây hàn / Thuốc hàn / Que hàn)
  const splitOrder = ['Sơn', 'Dây hàn', 'Thuốc hàn', 'Que hàn', 'Khí', 'Khác'];
  const splitColors = ['#e11d48', '#0d9488', '#059669', '#d97706', '#2563eb', '#94a3b8'];
  const groupCounts = splitOrder.map((g) => stock.filter((r) => (r.displayGroup || r.businessGroup) === g).length);
  renderChart('chart-pt-groups', {
    type: 'doughnut',
    data: {
      labels: splitOrder,
      datasets: [{ data: groupCounts, backgroundColor: splitColors }],
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } },
  });

  const byM = new Map();
  trans.forEach((r) => { if (r.month) byM.set(r.month, (byM.get(r.month) || 0) + 1); });
  const ms = [...byM.keys()].sort().slice(-12);
  renderChart('chart-pt-trend', {
    type: 'line',
    data: {
      labels: ms,
      datasets: [{ label: 'Số lượt giao dịch', data: ms.map((m) => byM.get(m)), borderColor: '#0d9488', backgroundColor: 'rgba(13,148,136,0.14)', fill: true, tension: 0.3 }],
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } },
  });

  // Paint Chart 3: Monthly Stacked by Group (Sơn / Dây hàn / Thuốc hàn / Que hàn / Khí)
  const ptStack = new Map();
  trans.forEach((r) => {
    if (!r.month) return;
    if (!ptStack.has(r.month)) ptStack.set(r.month, { Sơn: 0, 'Dây hàn': 0, 'Thuốc hàn': 0, 'Que hàn': 0, Khí: 0 });
    const key = r.displayGroup || r.businessGroup;
    if (ptStack.get(r.month)[key] !== undefined) ptStack.get(r.month)[key]++;
  });
  const pMs = [...ptStack.keys()].sort().slice(-12);
  renderChart('chart-pt-stacked', {
    type: 'bar',
    data: {
      labels: pMs,
      datasets: [
        { label: 'Sơn', data: pMs.map((m) => ptStack.get(m)['Sơn']), backgroundColor: '#e11d48', borderRadius: 3 },
        { label: 'Dây hàn', data: pMs.map((m) => ptStack.get(m)['Dây hàn']), backgroundColor: '#0d9488', borderRadius: 3 },
        { label: 'Thuốc hàn', data: pMs.map((m) => ptStack.get(m)['Thuốc hàn']), backgroundColor: '#059669', borderRadius: 3 },
        { label: 'Que hàn', data: pMs.map((m) => ptStack.get(m)['Que hàn']), backgroundColor: '#d97706', borderRadius: 3 },
        { label: 'Khí', data: pMs.map((m) => ptStack.get(m)['Khí']), backgroundColor: '#2563eb', borderRadius: 3 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: { x: { stacked: true }, y: { stacked: true } },
      plugins: { legend: { position: 'bottom' } },
    },
  });

  // Paint Chart 4: Top 8 Projects by Paint/VLH/Gas Activity
  const ptProj = new Map();
  trans.forEach((r) => {
    if (r.project && r.project !== 'Kho Chung') ptProj.set(r.project, (ptProj.get(r.project) || 0) + 1);
  });
  const topPtP = [...ptProj.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  renderChart('chart-pt-proj', {
    type: 'bar',
    data: {
      labels: topPtP.map(([k]) => (k.length > 26 ? k.slice(0, 24) + '…' : k)),
      datasets: [{ label: 'Lượt giao dịch', data: topPtP.map(([, v]) => v), backgroundColor: '#7c3aed', borderRadius: 4 }],
    },
    options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } },
  });

  // Paint Chart 5: Stock by Project (Top 10 Projects — Weight/Volume in Kg / Lít, stacked by group)
  const ptStockProj = new Map();
  stock.forEach((r) => {
    // Exclude non-weight piece counts (Cây) from mass chart
    if (/cây|cay/i.test(r.unit || '')) return;
    const p = r.project || 'Kho Chung';
    if (!ptStockProj.has(p)) ptStockProj.set(p, { Sơn: 0, 'Dây hàn': 0, 'Thuốc hàn': 0, 'Que hàn': 0, Khí: 0, total: 0 });
    const rec = ptStockProj.get(p);
    const key = r.displayGroup || r.businessGroup;
    const valKg = r.unit === 'Tấn' ? r.qty * 1000 : r.qty;
    if (rec[key] !== undefined) rec[key] += valKg;
    rec.total += valKg;
  });
  const topPtStockP = [...ptStockProj.entries()].sort((a, b) => b[1].total - a[1].total).slice(0, 10);
  renderChart('chart-pt-stock-proj', {
    type: 'bar',
    data: {
      labels: topPtStockP.map(([k]) => (k.length > 24 ? k.slice(0, 22) + '…' : k)),
      datasets: [
        { label: 'Sơn (Lít/Kg)', data: topPtStockP.map(([, v]) => Number(v['Sơn'].toFixed(1))), backgroundColor: '#e11d48', borderRadius: 3 },
        { label: 'Dây hàn (Kg)', data: topPtStockP.map(([, v]) => Number(v['Dây hàn'].toFixed(1))), backgroundColor: '#0d9488', borderRadius: 3 },
        { label: 'Thuốc hàn (Kg)', data: topPtStockP.map(([, v]) => Number(v['Thuốc hàn'].toFixed(1))), backgroundColor: '#059669', borderRadius: 3 },
        { label: 'Que hàn (Kg)', data: topPtStockP.map(([, v]) => Number(v['Que hàn'].toFixed(1))), backgroundColor: '#d97706', borderRadius: 3 },
        { label: 'Khí (Kg/Bình)', data: topPtStockP.map(([, v]) => Number(v['Khí'].toFixed(1))), backgroundColor: '#2563eb', borderRadius: 3 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: { x: { stacked: true }, y: { stacked: true } },
      plugins: { legend: { position: 'bottom' } },
    },
  });

  const q = byId('pt-search').value.trim().toLowerCase();
  const bg = byId('pt-bgroup').value;
  const proj = byId('pt-project').value;
  const dFrom = byId('pt-from').value;
  const dTo = byId('pt-to').value;

  const matchPaintGroup = (r) => {
    if (!bg) return true;
    return r.businessGroup === bg || r.vlhSubGroup === bg;
  };

  if (subTab === 'zmm07') {
    byId('pt-table-title').textContent = 'Danh sách Tồn kho Sơn – Khí – Dầu (zmm07)';
    const filtered = stock.filter((r) => {
      if (!matchPaintGroup(r)) return false;
      if (proj && r.project !== proj) return false;
      if (q && !`${r.code} ${r.name} ${r.batch} ${r.group} ${r.project}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const headers = ['Nhóm', 'Phân nhóm', 'Mã VT', 'Diễn giải', 'Lô', 'Tồn UU', 'ĐVT', 'Dự án'];
    const rows = filtered.map((r) => [r.vlhSubGroup ? `VLH · ${r.vlhSubGroup}` : r.businessGroup, r.group, r.code, r.name, r.batch, fmt(r.qty), r.unit || '—', r.project]);
    state.paint.lastHeaders = headers;
    state.paint.lastRows = rows;
    renderPaginatedTable({ headId: 'pt-table-head', bodyId: 'pt-table-body', countId: 'pt-table-count', pagerId: 'pt-pager', headers, rows, page: state.paint.page, onPage: (p) => { state.paint.page = p; renderPaintTab(); } });
  } else {
    byId('pt-table-title').textContent = 'Nhật ký Giao dịch Sơn – Khí – Dầu (giao dịch)';
    const filtered = trans.filter((r) => {
      if (!matchPaintGroup(r)) return false;
      if (proj && r.project !== proj) return false;
      if (dFrom && (!r.date || r.date < dFrom)) return false;
      if (dTo && (!r.date || r.date > dTo)) return false;
      if (q && !`${r.code} ${r.name} ${r.batch} ${r.movement} ${r.project}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const headers = ['Ngày', 'Nhóm', 'Mã VT', 'Diễn giải', 'Nghiệp vụ', 'Số lượng', 'ĐVT', 'Dự án'];
    const rows = filtered.map((r) => [r.date || '—', r.vlhSubGroup ? `VLH · ${r.vlhSubGroup}` : r.businessGroup, r.code, r.name, r.movement, fmt(r.qty), r.unit || '—', r.project]);
    state.paint.lastHeaders = headers;
    state.paint.lastRows = rows;
    renderPaginatedTable({ headId: 'pt-table-head', bodyId: 'pt-table-body', countId: 'pt-table-count', pagerId: 'pt-pager', headers, rows, page: state.paint.page, onPage: (p) => { state.paint.page = p; renderPaintTab(); } });
  }
}

// =====================================================================
// RENDER TAB 4: KHO VTP
// =====================================================================
function renderVtpTab() {
  const { stock, trans, subTab } = state.vtp;
  const uuSum = stock.reduce((s, r) => s + r.uu, 0);
  const blockSum = stock.reduce((s, r) => s + r.block, 0);
  const inCnt = trans.filter((r) => r.direction === 'Nhập').length;
  const outCnt = trans.filter((r) => r.direction === 'Xuất').length;

  byId('vtp-kpi-uu').textContent = fmtInt(uuSum);
  byId('vtp-kpi-sku').textContent = `${fmtInt(new Set(stock.map((r) => r.code)).size)} mã vật tư`;
  byId('vtp-kpi-block').textContent = fmtInt(blockSum);
  byId('vtp-kpi-mb51').textContent = fmtInt(trans.length);
  byId('vtp-kpi-mb51-split').textContent = `Nhập: ${fmtInt(inCnt)} • Xuất: ${fmtInt(outCnt)}`;
  byId('vtp-kpi-proj').textContent = `${fmtInt(new Set(stock.map((r) => r.project).filter(Boolean)).size)} dự án`;
  byId('vtp-kpi-vendor').textContent = `${fmtInt(new Set(stock.map((r) => r.sloc).filter(Boolean)).size)} kho Sloc • ${fmtInt(new Set(stock.map((r) => r.vendor).filter(Boolean)).size)} NCC`;

  // Top 8 VTP groups
  const byGrp = new Map();
  stock.forEach((r) => byGrp.set(r.group, (byGrp.get(r.group) || 0) + 1));
  const topG = [...byGrp.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  renderChart('chart-vtp-groups', {
    type: 'bar',
    data: {
      labels: topG.map(([k]) => (k.length > 22 ? k.slice(0, 20) + '…' : k)),
      datasets: [{ label: 'Số dòng tồn', data: topG.map(([, v]) => v), backgroundColor: '#d97706', borderRadius: 5 }],
    },
    options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } },
  });

  // MB51 monthly Inbound vs Outbound
  const byM = new Map();
  trans.forEach((r) => {
    if (!r.month) return;
    if (!byM.has(r.month)) byM.set(r.month, { inC: 0, outC: 0 });
    if (r.direction === 'Nhập') byM.get(r.month).inC++;
    else byM.get(r.month).outC++;
  });
  const ms = [...byM.keys()].sort().slice(-12);
  renderChart('chart-vtp-trend', {
    type: 'bar',
    data: {
      labels: ms,
      datasets: [
        { label: 'Nhập (S)', data: ms.map((m) => byM.get(m).inC), backgroundColor: '#16a34a', borderRadius: 4 },
        { label: 'Xuất (H)', data: ms.map((m) => byM.get(m).outC), backgroundColor: '#3978c5', borderRadius: 4 },
      ],
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } },
  });

  // VTP Chart 3: Stock rows by Storage Location (Sloc)
  const slocMap = new Map();
  stock.forEach((r) => {
    const k = r.slocName ? `${r.sloc} (${r.slocName})` : (r.sloc || 'Khác');
    slocMap.set(k, (slocMap.get(k) || 0) + 1);
  });
  const topSlocs = [...slocMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 7);
  renderChart('chart-vtp-sloc', {
    type: 'doughnut',
    data: {
      labels: topSlocs.map(([k]) => (k.length > 24 ? k.slice(0, 22) + '…' : k)),
      datasets: [{ data: topSlocs.map(([, v]) => v), backgroundColor: ['#d97706', '#2563eb', '#0d9488', '#c83721', '#7c3aed', '#64748b', '#16a34a'] }],
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right' } } },
  });

  // VTP Chart 4: Top 8 Highest-Turnover VTP Items in MB51
  const vtpSku = new Map();
  trans.forEach((r) => {
    const lbl = r.name || r.code;
    if (lbl) vtpSku.set(lbl, (vtpSku.get(lbl) || 0) + 1);
  });
  const topVtpSku = [...vtpSku.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  renderChart('chart-vtp-top-sku', {
    type: 'bar',
    data: {
      labels: topVtpSku.map(([k]) => (k.length > 26 ? k.slice(0, 24) + '…' : k)),
      datasets: [{ label: 'Số lượt MB51', data: topVtpSku.map(([, v]) => v), backgroundColor: '#0d9488', borderRadius: 4 }],
    },
    options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } },
  });

  // VTP Chart 5: Stock by Project (Top 10 Projects — UU vs Block Qty)
  const vtpStockProj = new Map();
  stock.forEach((r) => {
    const p = r.project || 'Kho Chung';
    if (!vtpStockProj.has(p)) vtpStockProj.set(p, { uu: 0, blk: 0 });
    vtpStockProj.get(p).uu += r.uu;
    vtpStockProj.get(p).blk += r.block;
  });
  const topVtpStockP = [...vtpStockProj.entries()]
    .sort((a, b) => (b[1].uu + b[1].blk) - (a[1].uu + a[1].blk))
    .slice(0, 10);
  renderChart('chart-vtp-stock-proj', {
    type: 'bar',
    data: {
      labels: topVtpStockP.map(([k]) => (k.length > 24 ? k.slice(0, 22) + '…' : k)),
      datasets: [
        { label: 'Tồn UU', data: topVtpStockP.map(([, v]) => Math.round(v.uu)), backgroundColor: '#d97706', borderRadius: 4 },
        { label: 'Tồn Block', data: topVtpStockP.map(([, v]) => Math.round(v.blk)), backgroundColor: '#dc2626', borderRadius: 4 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: { x: { stacked: true }, y: { stacked: true } },
      plugins: { legend: { position: 'bottom' } },
    },
  });

  const q = byId('vtp-search').value.trim().toLowerCase();
  const proj = byId('vtp-project')?.value || '';
  const grp = byId('vtp-group').value;
  const sloc = byId('vtp-sloc').value;
  const dir = byId('vtp-dir').value;
  const dFrom = byId('vtp-from').value;
  const dTo = byId('vtp-to').value;

  if (subTab === 'zmm07') {
    byId('vtp-table-title').textContent = 'Danh sách Tồn kho VTP (zmm07)';
    const filtered = stock.filter((r) => {
      if (proj && r.project !== proj) return false;
      if (grp && r.group !== grp) return false;
      if (sloc && r.sloc !== sloc) return false;
      if (q && !`${r.code} ${r.name} ${r.group} ${r.project} ${r.vendor}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const headers = ['Kho Sloc', 'Phân nhóm', 'Mã VT', 'Diễn giải', 'Tồn UU', 'Tồn Block', 'ĐVT', 'Dự án', 'NCC'];
    const rows = filtered.map((r) => [r.sloc, r.group, r.code, r.name, fmt(r.uu), fmt(r.block), r.unit, r.project, r.vendor || '—']);
    state.vtp.lastHeaders = headers;
    state.vtp.lastRows = rows;
    renderPaginatedTable({ headId: 'vtp-table-head', bodyId: 'vtp-table-body', countId: 'vtp-table-count', pagerId: 'vtp-pager', headers, rows, page: state.vtp.page, onPage: (p) => { state.vtp.page = p; renderVtpTab(); } });
  } else {
    byId('vtp-table-title').textContent = 'Nhật ký chứng từ VTP (MB51)';
    const filtered = trans.filter((r) => {
      if (proj && r.project !== proj) return false;
      if (grp && r.group !== grp) return false;
      if (sloc && r.sloc !== sloc) return false;
      if (dir && r.direction !== dir) return false;
      if (dFrom && (!r.date || r.date < dFrom)) return false;
      if (dTo && (!r.date || r.date > dTo)) return false;
      if (q && !`${r.code} ${r.name} ${r.document} ${r.moveText}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const headers = ['Ngày', 'Chiều', 'Loại', 'Chứng từ', 'Mã VT', 'Diễn giải', 'Số lượng', 'ĐVT', 'Kho'];
    const rows = filtered.map((r) => [r.date || '—', r.direction, r.moveType, r.document, r.code, r.name, fmt(r.qty), r.unit, r.sloc]);
    state.vtp.lastHeaders = headers;
    state.vtp.lastRows = rows;
    renderPaginatedTable({ headId: 'vtp-table-head', bodyId: 'vtp-table-body', countId: 'vtp-table-count', pagerId: 'vtp-pager', headers, rows, page: state.vtp.page, onPage: (p) => { state.vtp.page = p; renderVtpTab(); } });
  }
}

// =====================================================================
// RENDER TAB 5: BÁO CÁO NGÀY & SO SÁNH KỲ
// =====================================================================
function initReportsSelectors() {
  const dateInput = byId('rep-daily-date');
  if (!dateInput.value && state.latestDate) {
    dateInput.value = state.latestDate;
  }

  const allMonths = [...new Set([
    ...state.steel.trans.map((r) => r.month),
    ...state.paint.trans.map((r) => r.month),
    ...state.vtp.trans.map((r) => r.month),
  ].filter(Boolean))].sort();

  if (allMonths.length > 0) {
    populateSelect('rep-month-a', allMonths, '');
    populateSelect('rep-month-b', allMonths, '');
    const selA = byId('rep-month-a');
    const selB = byId('rep-month-b');
    if (allMonths.length >= 2) {
      selA.value = allMonths[allMonths.length - 2];
      selB.value = allMonths[allMonths.length - 1];
    } else {
      selA.value = allMonths[0];
      selB.value = allMonths[0];
    }
  }
  renderDailyReport();
  renderPeriodComparison();

  // Chart: Last 14 active days of Steel Inbound vs Outbound (Tons)
  const dayMap = new Map();
  state.steel.trans.forEach((r) => {
    if (!r.date) return;
    if (!dayMap.has(r.date)) dayMap.set(r.date, { inT: 0, outT: 0 });
    if (r.type === 'Nhập') dayMap.get(r.date).inT += r.qtyTon;
    else if (r.type === 'Xuất') dayMap.get(r.date).outT += r.qtyTon;
  });
  const last14 = [...dayMap.keys()].sort().slice(-14);
  renderChart('chart-rep-14days', {
    type: 'bar',
    data: {
      labels: last14.map((d) => d.slice(5).split('-').reverse().join('/')),
      datasets: [
        { label: 'Nhập Thép (Tấn)', data: last14.map((d) => Number(dayMap.get(d).inT.toFixed(1))), backgroundColor: '#16a34a', borderRadius: 4 },
        { label: 'Xuất Thép (Tấn)', data: last14.map((d) => Number(dayMap.get(d).outT.toFixed(1))), backgroundColor: '#c83721', borderRadius: 4 },
      ],
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } },
  });
}

function renderDailyReport() {
  const targetDate = byId('rep-daily-date').value || state.latestDate;
  if (!targetDate) return;

  const stDay = state.steel.trans.filter((r) => r.date === targetDate);
  const ptDay = state.paint.trans.filter((r) => r.date === targetDate);
  const vtpDay = state.vtp.trans.filter((r) => r.date === targetDate);

  const stIn = stDay.filter((r) => r.type === 'Nhập');
  const stOut = stDay.filter((r) => r.type === 'Xuất');
  byId('rep-day-st-in').textContent = `${fmt(stIn.reduce((s, r) => s + r.qtyTon, 0))} Tấn`;
  byId('rep-day-st-in-cnt').textContent = `${fmtInt(stIn.length)} lượt nhập`;
  byId('rep-day-st-out').textContent = `${fmt(stOut.reduce((s, r) => s + r.qtyTon, 0))} Tấn`;
  byId('rep-day-st-out-cnt').textContent = `${fmtInt(stOut.length)} lượt xuất`;
  byId('rep-day-pt').textContent = fmtInt(ptDay.length);
  byId('rep-day-vtp').textContent = fmtInt(vtpDay.length);
  byId('rep-day-vtp-sub').textContent = `Nhập: ${vtpDay.filter((r) => r.direction === 'Nhập').length} • Xuất: ${vtpDay.filter((r) => r.direction === 'Xuất').length}`;

  const combined = [
    ...stDay.map((r) => ['Kho Thép', r.type, r.code, r.name, `${fmt(r.qtyKg)}`, 'KG', r.project]),
    ...ptDay.map((r) => ['Kho Sơn–Khí', r.movement || r.businessGroup, r.code, r.name, fmt(r.qty), r.unit || '—', r.project]),
    ...vtpDay.map((r) => ['Kho VTP', r.direction, r.code, r.name, fmt(r.qty), r.unit || '—', r.sloc]),
  ].slice(0, 120);

  const tbody = byId('rep-daily-body');
  if (!combined.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty-cell">Không có chứng từ phát sinh trong ngày ${targetDate.split('-').reverse().join('/')}.</td></tr>`;
    return;
  }
  tbody.innerHTML = combined
    .map((r) => `<tr>${r.map((c, idx) => (idx === 0 ? `<td><b>${escapeHtml(c)}</b></td>` : `<td>${escapeHtml(c)}</td>`)).join('')}</tr>`)
    .join('');
}

function renderPeriodComparison() {
  const mA = byId('rep-month-a').value;
  const mB = byId('rep-month-b').value;
  if (!mA || !mB) return;

  byId('cmp-col-a').textContent = `Kỳ A (${mA})`;
  byId('cmp-col-b').textContent = `Kỳ B (${mB})`;

  const calc = (m) => {
    const st = state.steel.trans.filter((r) => r.month === m);
    const pt = state.paint.trans.filter((r) => r.month === m);
    const vt = state.vtp.trans.filter((r) => r.month === m);
    return {
      stIn: st.filter((r) => r.type === 'Nhập').reduce((s, r) => s + r.qtyTon, 0),
      stOut: st.filter((r) => r.type === 'Xuất').reduce((s, r) => s + r.qtyTon, 0),
      stTx: st.length,
      ptTx: pt.length,
      vtpTx: vt.length,
      totalTx: st.length + pt.length + vt.length,
    };
  };

  const a = calc(mA);
  const b = calc(mB);

  const metrics = [
    { label: 'Thép Nhập (Tấn)', va: a.stIn, vb: b.stIn, unit: ' Tấn' },
    { label: 'Thép Xuất (Tấn)', va: a.stOut, vb: b.stOut, unit: ' Tấn' },
    { label: 'Số lượt phát sinh Kho Thép', va: a.stTx, vb: b.stTx, unit: '' },
    { label: 'Số lượt giao dịch Kho Sơn – Khí', va: a.ptTx, vb: b.ptTx, unit: '' },
    { label: 'Số chứng từ MB51 Kho VTP', va: a.vtpTx, vb: b.vtpTx, unit: '' },
    { label: 'Tổng cộng giao dịch 3 Kho', va: a.totalTx, vb: b.totalTx, unit: '' },
  ];

  byId('rep-compare-body').innerHTML = metrics
    .map((row) => {
      const diff = row.vb - row.va;
      const pct = row.va > 0 ? (diff / row.va) * 100 : row.vb > 0 ? 100 : 0;
      const sign = diff > 0 ? '+' : '';
      const cls = diff >= 0 ? 'delta-up' : 'delta-down';
      return `
        <tr>
          <td><b>${escapeHtml(row.label)}</b></td>
          <td>${fmt(row.va)}${row.unit}</td>
          <td><b>${fmt(row.vb)}${row.unit}</b></td>
          <td class="${cls}">${sign}${fmt(diff)}${row.unit}</td>
          <td class="${cls}">${sign}${fmt(pct)}%</td>
        </tr>`;
    })
    .join('');

  // Visual side-by-side comparison bar chart (Period A vs Period B)
  renderChart('chart-rep-compare', {
    type: 'bar',
    data: {
      labels: ['Thép Nhập (T)', 'Thép Xuất (T)', 'Lượt Thép', 'Lượt Sơn–Khí', 'Lượt VTP'],
      datasets: [
        { label: `Kỳ A (${mA})`, data: [Number(a.stIn.toFixed(1)), Number(a.stOut.toFixed(1)), a.stTx, a.ptTx, a.vtpTx], backgroundColor: '#94a3b8', borderRadius: 4 },
        { label: `Kỳ B (${mB})`, data: [Number(b.stIn.toFixed(1)), Number(b.stOut.toFixed(1)), b.stTx, b.ptTx, b.vtpTx], backgroundColor: '#c83721', borderRadius: 4 },
      ],
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } },
  });
}

// =====================================================================
// EVENT WIRING
// =====================================================================
byId('ov-proj-search').addEventListener('input', renderProjectMatrix);

function syncProjectFilterOptions(wh) {
  if (wh === 'steel') {
    const isStock = state.steel.subTab === 'zmm07';
    const projs = isStock
      ? state.steel.stock.filter((r) => (r.uuTon + r.blockTon) > 0).map((r) => r.project)
      : state.steel.trans.map((r) => r.project);
    populateSelect('st-project', projs, isStock ? 'Tất cả dự án có tồn' : 'Tất cả dự án (Nhật ký)');
  } else if (wh === 'paint') {
    const isStock = state.paint.subTab === 'zmm07';
    const projs = isStock
      ? state.paint.stock.filter((r) => r.qty > 0).map((r) => r.project)
      : state.paint.trans.map((r) => r.project);
    populateSelect('pt-project', projs, isStock ? 'Tất cả dự án có tồn' : 'Tất cả dự án (Nhật ký)');
  } else if (wh === 'vtp') {
    const isStock = state.vtp.subTab === 'zmm07';
    const projs = isStock
      ? state.vtp.stock.filter((r) => (r.uu + r.block) > 0).map((r) => r.project)
      : state.vtp.trans.map((r) => r.project);
    populateSelect('vtp-project', projs, isStock ? 'Tất cả dự án có tồn' : 'Tất cả dự án (Nhật ký)');
  }
}

['st-search', 'st-project', 'st-category', 'st-type', 'st-from', 'st-to'].forEach((id) => {
  byId(id).addEventListener('input', () => { state.steel.page = 0; renderSteelTab(); });
});
document.querySelectorAll('[data-steel-sub]').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('[data-steel-sub]').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    state.steel.subTab = b.dataset.steelSub;
    state.steel.page = 0;
    syncProjectFilterOptions('steel');
    renderSteelTab();
  });
});
byId('btn-export-steel').addEventListener('click', () => {
  exportCsv(`kho-thep-${state.steel.subTab}.csv`, state.steel.lastHeaders, state.steel.lastRows);
});

['pt-search', 'pt-bgroup', 'pt-project', 'pt-from', 'pt-to'].forEach((id) => {
  byId(id).addEventListener('input', () => { state.paint.page = 0; renderPaintTab(); });
});
document.querySelectorAll('[data-paint-sub]').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('[data-paint-sub]').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    state.paint.subTab = b.dataset.paintSub;
    state.paint.page = 0;
    syncProjectFilterOptions('paint');
    renderPaintTab();
  });
});
byId('btn-export-paint').addEventListener('click', () => {
  exportCsv(`kho-son-${state.paint.subTab}.csv`, state.paint.lastHeaders, state.paint.lastRows);
});

['vtp-search', 'vtp-project', 'vtp-group', 'vtp-sloc', 'vtp-dir', 'vtp-from', 'vtp-to'].forEach((id) => {
  byId(id)?.addEventListener('input', () => { state.vtp.page = 0; renderVtpTab(); });
});
document.querySelectorAll('[data-vtp-sub]').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('[data-vtp-sub]').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    state.vtp.subTab = b.dataset.vtpSub;
    state.vtp.page = 0;
    syncProjectFilterOptions('vtp');
    renderVtpTab();
  });
});
byId('btn-export-vtp').addEventListener('click', () => {
  exportCsv(`kho-vtp-${state.vtp.subTab}.csv`, state.vtp.lastHeaders, state.vtp.lastRows);
});

byId('rep-daily-date').addEventListener('change', renderDailyReport);
byId('btn-rep-latest').addEventListener('click', () => {
  if (state.latestDate) {
    byId('rep-daily-date').value = state.latestDate;
    renderDailyReport();
  }
});
byId('rep-month-a').addEventListener('change', renderPeriodComparison);
byId('rep-month-b').addEventListener('change', renderPeriodComparison);

// =====================================================================
// LOAD ALL 3 GOOGLE SHEETS IN PARALLEL
// =====================================================================
async function loadAllData() {
  setStatus('steel', 'Đang tải...');
  setStatus('paint', 'Đang tải...');
  setStatus('vtp', 'Đang tải...');

  const tasks = [
    loadSteelWarehouse()
      .then((res) => {
        state.steel.stock = res.stock;
        state.steel.trans = res.trans;
        state.steel.loaded = true;
        syncProjectFilterOptions('steel');
        populateSelect('st-category', [...res.stock.map((r) => r.category), ...res.trans.map((r) => r.category)], 'Tất cả phân loại');
        setStatus('steel', `✓ ${fmtInt(res.stock.length)} tồn`, 'ok');
        renderSteelTab();
        renderOverview();
      })
      .catch((err) => {
        console.error('Steel load error:', err);
        setStatus('steel', 'Lỗi kết nối', 'err');
      }),

    loadPaintWarehouse()
      .then((res) => {
        state.paint.stock = res.stock;
        state.paint.trans = res.trans;
        state.paint.loaded = true;
        syncProjectFilterOptions('paint');
        setStatus('paint', `✓ ${fmtInt(res.stock.length)} tồn`, 'ok');
        renderPaintTab();
        renderOverview();
      })
      .catch((err) => {
        console.error('Paint load error:', err);
        setStatus('paint', 'Lỗi kết nối', 'err');
      }),

    loadVtpWarehouse()
      .then((res) => {
        state.vtp.stock = res.stock;
        state.vtp.trans = res.trans;
        state.vtp.loaded = true;
        syncProjectFilterOptions('vtp');
        populateSelect('vtp-group', res.stock.map((r) => r.group), 'Tất cả phân nhóm');
        populateSelect('vtp-sloc', res.stock.map((r) => r.sloc), 'Tất cả kho Sloc');
        setStatus('vtp', `✓ ${fmtInt(res.stock.length)} tồn`, 'ok');
        renderVtpTab();
        renderOverview();
      })
      .catch((err) => {
        console.error('VTP load error:', err);
        setStatus('vtp', 'Lỗi kết nối', 'err');
      }),
  ];

  await Promise.allSettled(tasks);
  byId('last-sync-time').textContent = `Cập nhật: ${new Date().toLocaleTimeString('vi-VN')}`;
  initReportsSelectors();
}

byId('btn-refresh-all').addEventListener('click', loadAllData);
loadAllData();
