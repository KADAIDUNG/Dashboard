/**
 * Unified Google Sheets Live Data Loader (gviz/tq JSONP — works directly in browser, zero CORS!)
 * Fetches exactly the 6 required sheets across the 3 Đại Dũng spreadsheets:
 *  1. Thép: 17qHm5WkscBofYR3y0k1lqn-NK-7GYO3y_gBMD-wrEwc -> "Thép" + "zmm07"
 *  2. Sơn:  1CaSqTkGwf5SEf2oWLuripnxBwOZvLc1q1kUq1n2EXYc -> "giao dịch" + "zmm07"
 *  3. VTP:  1MZc2w_GY5RS0oMwVcBcfo9NN1l0m54j7q57GlGacKAw -> "MB51" + "zmm07"
 */

export const SHEET_SOURCES = {
  steel: {
    id: '17qHm5WkscBofYR3y0k1lqn-NK-7GYO3y_gBMD-wrEwc',
    transSheet: 'Thép',
    stockSheet: 'zmm07',
    stockGid: '1647974832',
  },
  paint: {
    id: '1CaSqTkGwf5SEf2oWLuripnxBwOZvLc1q1kUq1n2EXYc',
    transSheet: 'giao dịch',
    transGid: '1908215423',
    stockSheet: 'zmm07',
    stockGid: '1647974832',
  },
  vtp: {
    id: '1MZc2w_GY5RS0oMwVcBcfo9NN1l0m54j7q57GlGacKAw',
    transSheet: 'MB51',
    stockSheet: 'zmm07',
    stockGid: '1647974832',
  },
};

function fetchGvizJsonp(sheetId, paramsObj, timeoutMs = 25000) {
  return new Promise((resolve, reject) => {
    const cb = 'ddcGviz_' + Date.now() + '_' + Math.floor(Math.random() * 100000);
    const script = document.createElement('script');
    let settled = false;

    const timer = setTimeout(() => done(new Error('Hết thời gian kết nối Google Sheets')), timeoutMs);

    function done(err, table) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      script.remove();
      delete window[cb];
      if (err) reject(err);
      else resolve(table);
    }

    window[cb] = (res) => {
      if (!res || res.status !== 'ok' || !res.table) {
        const msg = res?.errors?.[0]?.detailed_message || 'Google Sheets không trả về bảng dữ liệu';
        done(new Error(msg));
      } else {
        done(null, res.table);
      }
    };

    script.onerror = () => done(new Error('Không thể tải Google Sheets (kiểm tra mạng/quyền xem)'));
    const params = new URLSearchParams({ ...paramsObj, tqx: 'responseHandler:' + cb });
    script.src = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?${params}`;
    document.head.appendChild(script);
  });
}

async function fetchSheetWithFallback(sheetId, sheetName, fallbackGid) {
  try {
    return await fetchGvizJsonp(sheetId, { sheet: sheetName });
  } catch (err) {
    if (fallbackGid) {
      return await fetchGvizJsonp(sheetId, { gid: fallbackGid });
    }
    throw err;
  }
}

function cellRaw(row, idx) {
  const c = row?.c?.[idx];
  return c && c.v != null ? c.v : '';
}

function cellFormatted(row, idx) {
  const c = row?.c?.[idx];
  if (!c) return '';
  if (c.f != null && String(c.f).trim() !== '') return String(c.f).trim();
  return c.v != null ? String(c.v).trim() : '';
}

function toNum(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const s = String(v ?? '').trim().replace(/\s/g, '').replace(/,/g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

function toIsoDate(rawVal, formattedVal = '') {
  const m = /^Date\((\d{4}),(\d{1,2}),(\d{1,2})/.exec(String(rawVal || ''));
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]) + 1;
    const d = Number(m[3]);
    return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  const txt = String(formattedVal || rawVal || '').trim();
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(txt);
  if (dmy) {
    const a = Number(dmy[1]);
    const b = Number(dmy[2]);
    const y = Number(dmy[3]);
    // Heuristic: if first > 12 it's DD/MM/YYYY, else treat DD/MM/YYYY for VN sheets
    const day = a > 12 ? a : b > 12 ? b : a;
    const mon = a > 12 ? b : b > 12 ? a : b;
    return `${y}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(txt);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  return '';
}

function cleanProject(raw) {
  const s = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!s) return 'Kho Chung';
  return s.replace(/^(?:(?:DG|VT|D\d+)\s+(?:TN|XK)\b|(?:DG|VT|D\d+)\b)\s*[-–—:]?\s*/i, '').trim() || s;
}

function findColIdx(cols, patterns) {
  const labels = cols.map((c) => String(c.label || '').toLowerCase().trim());
  for (const pat of patterns) {
    const i = labels.findIndex((l) => l.includes(pat.toLowerCase()));
    if (i !== -1) return i;
  }
  return -1;
}

// =====================================================================
// 1. PARSE KHO THÉP ("Thép" + "zmm07")
// =====================================================================
export async function loadSteelWarehouse() {
  const cfg = SHEET_SOURCES.steel;
  const [transTbl, stockTbl] = await Promise.all([
    fetchSheetWithFallback(cfg.id, cfg.transSheet, null),
    fetchSheetWithFallback(cfg.id, cfg.stockSheet, cfg.stockGid),
  ]);

  const trans = (transTbl.rows || [])
    .map((row) => {
      const dateIso = toIsoDate(cellRaw(row, 5), cellFormatted(row, 5));
      const code = cellFormatted(row, 1);
      const name = cellFormatted(row, 3);
      if (!code && !name) return null;
      if (/^(material|mã vật tư|diễn giải)/i.test(code) || /material description/i.test(name)) return null;

      const qtyKg = toNum(cellRaw(row, 6));
      let altQty = toNum(cellRaw(row, 8));
      const altUnit = cellFormatted(row, 9) || 'Tấm';
      if (Math.abs(altQty) >= 1000 && altQty % 1000 === 0 && /^(tấm|cây)$/i.test(altUnit)) {
        altQty /= 1000;
      }

      const rawType = cellFormatted(row, 2).toUpperCase();
      let type = 'Nhập';
      if (rawType.includes('XUẤT') || rawType.includes('XUA') || qtyKg < 0) type = 'Xuất';
      else if (rawType.includes('ĐIỀU CHUYỂN')) type = 'Điều chuyển';

      return {
        category: cellFormatted(row, 0) || 'Thép',
        code,
        name,
        spec: cellFormatted(row, 4),
        date: dateIso,
        month: dateIso ? dateIso.slice(0, 7) : '',
        type,
        qtyKg: Math.abs(qtyKg),
        qtyTon: Math.abs(qtyKg) / 1000,
        altQty: Math.abs(altQty),
        altUnit,
        project: cleanProject(cellFormatted(row, 10)),
      };
    })
    .filter(Boolean);

  const stock = (stockTbl.rows || [])
    .map((row) => {
      const code = cellFormatted(row, 1);
      const name = cellFormatted(row, 2);
      if (!code && !name) return null;
      if (/^(material|mã vật tư)/i.test(code)) return null;
      const cat = cellFormatted(row, 0) || 'Thép';
      if (/phân nhóm|material group/i.test(cat)) return null;
      const blockKg = toNum(cellRaw(row, 4));
      const uuKg = toNum(cellRaw(row, 5));
      const altQty = toNum(cellRaw(row, 7));
      return {
        category: cellFormatted(row, 0) || 'Thép',
        code,
        name,
        batch: cellFormatted(row, 3),
        uuKg,
        uuTon: uuKg / 1000,
        blockKg,
        blockTon: blockKg / 1000,
        altQty,
        altUnit: cellFormatted(row, 8) || 'Tấm',
        project: cleanProject(cellFormatted(row, 9)),
        plant: cellFormatted(row, 10),
        sloc: cellFormatted(row, 11),
      };
    })
    .filter(Boolean);

  return { stock, trans };
}

// =====================================================================
// 2. PARSE KHO SƠN – KHÍ – DẦU ("giao dịch" + "zmm07")
// =====================================================================
const PAINT_GROUPS = {
  Sơn: new Set(['11000', '11001', '11020']),
  VLH: new Set(['11013', '11012', '11010']),
  Khí: new Set(['11011', '23000']),
};

const VLH_SUBGROUPS = {
  '11012': 'Dây hàn',
  '11013': 'Thuốc hàn',
  '11010': 'Que hàn',
};

function classifyPaintGroup(raw) {
  const m = String(raw || '').trim().match(/^(\d{5})/);
  const code = m ? m[1] : '';
  if (PAINT_GROUPS.Sơn.has(code)) return 'Sơn';
  if (PAINT_GROUPS.VLH.has(code)) return 'VLH';
  if (PAINT_GROUPS.Khí.has(code)) return 'Khí';
  return 'Khác';
}

function classifyVlhSubgroup(raw) {
  const m = String(raw || '').trim().match(/^(\d{5})/);
  const code = m ? m[1] : '';
  return VLH_SUBGROUPS[code] || '';
}

export async function loadPaintWarehouse() {
  const cfg = SHEET_SOURCES.paint;
  const [txTbl, stockTbl] = await Promise.all([
    fetchSheetWithFallback(cfg.id, cfg.transSheet, cfg.transGid),
    fetchSheetWithFallback(cfg.id, cfg.stockSheet, cfg.stockGid),
  ]);

  const sCols = stockTbl.cols || [];
  const iGroup = findColIdx(sCols, ['phân nhóm', 'material group']);
  const iCode = findColIdx(sCols, ['mã vật tư', 'material']);
  const iName = findColIdx(sCols, ['diễn giải', 'description']);
  const iBatch = findColIdx(sCols, ['lô', 'batch']);
  const iUu = findColIdx(sCols, ['số lượng tồn (uu)', 'unrestricted']);
  const iUnit = findColIdx(sCols, ['đơn vị tính chính', 'base unit', 'đơn vị tính']);
  const iProj = findColIdx(sCols, ['tên dự án', 'project']);

  const stock = (stockTbl.rows || [])
    .map((row) => {
      const code = cellFormatted(row, iCode >= 0 ? iCode : 5);
      const name = cellFormatted(row, iName >= 0 ? iName : 6);
      if (!code && !name) return null;
      if (/^(material|mã vật tư)/i.test(code)) return null;
      const group = cellFormatted(row, iGroup >= 0 ? iGroup : 4);
      const bGroup = classifyPaintGroup(group);
      const vlhSubGroup = classifyVlhSubgroup(group);
      let qty = toNum(cellRaw(row, iUu >= 0 ? iUu : 9));
      let unit = cellFormatted(row, iUnit >= 0 ? iUnit : 11) || cellFormatted(row, 10) || cellFormatted(row, 12);
      if (bGroup === 'VLH' && (!unit || /^(kg|kig|kgm|kilogram)/i.test(unit))) {
        qty /= 1000;
        unit = 'Tấn';
      }
      return {
        group,
        businessGroup: bGroup,
        vlhSubGroup,
        displayGroup: vlhSubGroup || bGroup,
        code,
        name,
        batch: cellFormatted(row, iBatch >= 0 ? iBatch : 7),
        qty,
        unit,
        project: cleanProject(cellFormatted(row, iProj >= 0 ? iProj : 15)),
      };
    })
    .filter(Boolean);

  const tCols = txTbl.cols || [];
  const tGroup = findColIdx(tCols, ['phân nhóm', 'material group']);
  const tCode = findColIdx(tCols, ['material']);
  const tName = findColIdx(tCols, ['material description', 'diễn giải']);
  const tBatch = findColIdx(tCols, ['batch', 'lô']);
  const tDate = findColIdx(tCols, ['posting date', 'document date', 'ngày']);
  const tQty = findColIdx(tCols, ['quantity', 'qty', 'số lượng']);
  const tUnit = findColIdx(tCols, ['base unit', 'unit of entry', 'đơn vị']);
  const tMove = findColIdx(tCols, ['movement type text', 'header text', 'movement']);
  const tProj = findColIdx(tCols, ['project', 'dự án']);

  const trans = (txTbl.rows || [])
    .map((row) => {
      const code = cellFormatted(row, tCode >= 0 ? tCode : 1);
      const name = cellFormatted(row, tName >= 0 ? tName : 2);
      if (!code && !name) return null;
      const group = cellFormatted(row, tGroup >= 0 ? tGroup : 0);
      const bGroup = classifyPaintGroup(group);
      const vlhSubGroup = classifyVlhSubgroup(group);
      let qty = toNum(cellRaw(row, tQty >= 0 ? tQty : 10));
      let unit = cellFormatted(row, tUnit >= 0 ? tUnit : 11);
      if (bGroup === 'VLH' && /^(kg|kilogram)$/i.test(unit)) {
        qty /= 1000;
        unit = 'Tấn';
      }
      const dIdx = tDate >= 0 ? tDate : 9;
      const dateIso = toIsoDate(cellRaw(row, dIdx), cellFormatted(row, dIdx));
      return {
        group,
        businessGroup: bGroup,
        vlhSubGroup,
        displayGroup: vlhSubGroup || bGroup,
        code,
        name,
        batch: cellFormatted(row, tBatch >= 0 ? tBatch : 3),
        date: dateIso,
        month: dateIso ? dateIso.slice(0, 7) : '',
        qty,
        unit,
        movement: cellFormatted(row, tMove >= 0 ? tMove : 6),
        project: cleanProject(tProj >= 0 ? cellFormatted(row, tProj) : ''),
      };
    })
    .filter(Boolean);

  return { stock, trans };
}

// =====================================================================
// 3. PARSE KHO VTP ("MB51" + "zmm07")
// =====================================================================
export async function loadVtpWarehouse() {
  const cfg = SHEET_SOURCES.vtp;
  const [mbTbl, stockTbl] = await Promise.all([
    fetchSheetWithFallback(cfg.id, cfg.transSheet, null),
    fetchSheetWithFallback(cfg.id, cfg.stockSheet, cfg.stockGid),
  ]);

  const sCols = stockTbl.cols || [];
  const siVendor = findColIdx(sCols, ['tên ncc', 'vendor']);
  const siProj = findColIdx(sCols, ['tên dự án', 'project']);

  const stock = (stockTbl.rows || [])
    .map((row) => {
      const code = cellFormatted(row, 5);
      const name = cellFormatted(row, 6);
      if (!code && !name) return null;
      if (/^(material|mã vật tư)/i.test(code)) return null;
      return {
        plant: cellFormatted(row, 0),
        sloc: cellFormatted(row, 1),
        slocName: cellFormatted(row, 2),
        group: cellFormatted(row, 4) || 'VTP',
        code,
        name,
        batch: cellFormatted(row, 7),
        uu: toNum(cellRaw(row, 9)),
        block: toNum(cellRaw(row, 10)),
        unit: cellFormatted(row, 11),
        project: cleanProject(cellFormatted(row, siProj >= 0 ? siProj : 15)),
        total: toNum(cellRaw(row, 18)),
        vendor: cellFormatted(row, siVendor >= 0 ? siVendor : 19),
      };
    })
    .filter(Boolean);

  const mCols = mbTbl.cols || [];
  const miGroup = findColIdx(mCols, ['phân nhóm', 'material group']);
  const miCode = findColIdx(mCols, ['material']);
  const miName = findColIdx(mCols, ['material description', 'diễn giải']);
  const miBatch = findColIdx(mCols, ['batch', 'lô']);
  const miSloc = findColIdx(mCols, ['storage location', 'sloc', 'kho']);
  const miMvt = findColIdx(mCols, ['movement type']);
  const miMvtTxt = findColIdx(mCols, ['movement type text']);
  const miDc = findColIdx(mCols, ['debit/credit', 'debit']);
  const miDoc = findColIdx(mCols, ['material document', 'chứng từ']);
  const miDate = findColIdx(mCols, ['posting date', 'document date', 'ngày']);
  const miQty = findColIdx(mCols, ['quantity', 'qty', 'số lượng']);
  const miUnit = findColIdx(mCols, ['base unit', 'unit', 'đơn vị']);

  const trans = (mbTbl.rows || [])
    .map((row) => {
      const code = cellFormatted(row, miCode >= 0 ? miCode : 1);
      const name = cellFormatted(row, miName >= 0 ? miName : 2);
      const doc = cellFormatted(row, miDoc >= 0 ? miDoc : 8);
      if (!code && !name && !doc) return null;
      if (/^(material|mã vật tư)/i.test(code)) return null;
      const dIdx = miDate >= 0 ? miDate : 9;
      const dateIso = toIsoDate(cellRaw(row, dIdx), cellFormatted(row, dIdx));
      const dc = cellFormatted(row, miDc >= 0 ? miDc : 7).toUpperCase();
      const qtyVal = toNum(cellRaw(row, miQty >= 0 ? miQty : 10));
      let direction = 'Khác';
      if (dc === 'S' || qtyVal > 0) direction = 'Nhập';
      else if (dc === 'H' || qtyVal < 0) direction = 'Xuất';
      return {
        group: cellFormatted(row, miGroup >= 0 ? miGroup : 0) || 'VTP',
        code,
        name,
        batch: cellFormatted(row, miBatch >= 0 ? miBatch : 3),
        sloc: cellFormatted(row, miSloc >= 0 ? miSloc : 4),
        moveType: cellFormatted(row, miMvt >= 0 ? miMvt : 5),
        moveText: cellFormatted(row, miMvtTxt >= 0 ? miMvtTxt : 6),
        direction,
        document: doc,
        date: dateIso,
        month: dateIso ? dateIso.slice(0, 7) : '',
        qty: qtyVal,
        unit: cellFormatted(row, miUnit >= 0 ? miUnit : 11),
      };
    })
    .filter(Boolean);

  return { stock, trans };
}
