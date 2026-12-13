// Excel templates and file reading, copied from the shop app (frontend/dokan-pos/src/importer.js) so the
// platform admin and the shop owners use the very same templates. The row checks are NOT repeated here:
// the backend re-checks every row (excel-import.md rule 2) and the app shows its answer.
import * as XLSX from 'xlsx';

// `api` = the field name the backend expects for that column.
export const IMPORTS = {
  products: {
    title: 'মাল', en: 'Products', icon: '▢', file: 'মাল-টেমপ্লেট.xlsx',
    cols: [
      { key: 'name', api: 'name', label: 'নাম', req: true, ex: '২০W টাইপ-সি চার্জার' },
      { key: 'cost', api: 'cost', label: 'কেনা দাম', req: true, ex: 145 },
      { key: 'ws', api: 'ws_price', label: 'পাইকারি দাম', req: true, ex: 170 },
      { key: 'min', api: 'min_price', label: 'কমপক্ষে দাম', req: true, ex: 180 },
      { key: 'stock', api: 'stock_qty', label: 'আজকের স্টক', ex: 30 },
      { key: 'cat', api: 'category', label: 'ক্যাটাগরি', ex: 'চার্জার > টাইপ-সি চার্জার' },
      { key: 'tags', api: 'tags', label: 'লোকাল নাম', ex: 'চাপা চার্জার, ফাস্ট চার্জার' },
      { key: 'warranty', api: 'warranty', label: 'ওয়ারেন্টি', ex: '৬ মাস' },
      { key: 'type', api: 'type', label: 'ধরন', ex: 'কিনে বেচি' },
      { key: 'lowAt', api: 'low_at', label: 'কম স্টকের সীমা', ex: 5 },
    ],
    help: ['ধরন: কিনে বেচি / যন্ত্রাংশ (খালি রাখলে কিনে বেচি)', 'ওয়ারেন্টি: যেমন ৭ দিন, ৬ মাস, ১ বছর (খালি রাখলে নেই)', 'ক্যাটাগরি: “বড় > ছোট” লিখুন, না থাকলে নতুন তৈরি হবে', 'লোকাল নাম: কমা দিয়ে আলাদা করুন'],
    updated: 'দাম বদলালো',
  },
  buyers: {
    title: 'বায়ার / কাস্টমার', en: 'Customers', icon: '☺', file: 'বায়ার-টেমপ্লেট.xlsx',
    cols: [
      { key: 'name', api: 'name', label: 'নাম', req: true, ex: 'শাপলা টেলিকম' },
      { key: 'phone', api: 'phone', label: 'মোবাইল', ex: '01711-000001' },
      { key: 'wa', api: 'whatsapp', label: 'হোয়াটসঅ্যাপ', ex: '' },
      { key: 'kind', api: 'kind', label: 'ধরন', ex: 'দোকান' },
      { key: 'lineName', api: 'line', label: 'লাইন', ex: 'ভোলা সদর লাইন' },
      { key: 'address', api: 'address', label: 'ঠিকানা', ex: 'নতুন বাজার, ভোলা' },
      { key: 'limit', api: 'credit_limit_amount', label: 'বাকির সীমা', ex: 30000 },
      { key: 'due', api: 'opening_due_amount', label: 'আগের বাকি', ex: 4500 },
    ],
    help: ['ধরন: দোকান / ব্যক্তি (খালি রাখলে দোকান)', 'হোয়াটসঅ্যাপ খালি রাখলে মোবাইল নম্বরই ধরা হবে', 'লাইন না থাকলে নতুন তৈরি হবে', 'আগের বাকি: আজ পর্যন্ত যত টাকা পাবেন'],
    updated: 'তথ্য বদলালো',
  },
  suppliers: {
    title: 'সাপ্লায়ার', en: 'Suppliers', icon: '⛟', file: 'সাপ্লায়ার-টেমপ্লেট.xlsx',
    cols: [
      { key: 'name', api: 'name', label: 'নাম', req: true, ex: 'রহমান ট্রেডার্স (পাটুয়াটুলী, ঢাকা)' },
      { key: 'phone', api: 'phone', label: 'মোবাইল', ex: '01511-000000' },
      { key: 'due', api: 'opening_due_amount', label: 'আগের পাওনা', ex: 2500 },
    ],
    help: ['আগের পাওনা: আজ পর্যন্ত সাপ্লায়ার যত টাকা পাবে'],
    updated: 'তথ্য বদলালো',
  },
};
export const IMPORT_TYPES = Object.keys(IMPORTS);
export const MAX_ROWS = 1000; // backend IMPORT_MAX_ROWS (default): one request per 1000 rows

// Template: a sheet with Bangla headers + one example row, and a help sheet.
export function downloadTemplate(type) {
  const def = IMPORTS[type];
  const ws = XLSX.utils.aoa_to_sheet([def.cols.map((c) => c.label + (c.req ? ' *' : '')), def.cols.map((c) => c.ex)]);
  ws['!cols'] = def.cols.map((c) => ({ wch: Math.max(14, c.label.length + 6) }));
  const help = XLSX.utils.aoa_to_sheet([['কীভাবে ভরবেন'], ['* চিহ্নের কলাম দরকারি'], ['উদাহরণ লাইনটি মুছে নিজের তথ্য লিখুন'], ...def.help.map((h) => [h])]);
  help['!cols'] = [{ wch: 70 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'তথ্য');
  XLSX.utils.book_append_sheet(wb, help, 'নির্দেশনা');
  XLSX.writeFile(wb, def.file);
}

// Read the first sheet; map columns by their Bangla header (with or without *).
export async function readFile(file, type) {
  const def = IMPORTS[type];
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(new Uint8Array(buf), { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const aoa = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: false });
  if (!aoa.length) return { rows: [], missingCols: def.cols.filter((c) => c.req).map((c) => c.label) };
  const head = aoa[0].map((h) => String(h).replace('*', '').trim());
  const idx = {};
  def.cols.forEach((c) => { idx[c.key] = head.indexOf(c.label); });
  const missingCols = def.cols.filter((c) => c.req && idx[c.key] < 0).map((c) => c.label);
  const rows = [];
  aoa.slice(1).forEach((r, i) => {
    if (!r.some((v) => String(v).trim() !== '')) return; // skip empty lines
    const o = { line: i + 2 };
    def.cols.forEach((c) => { o[c.key] = idx[c.key] >= 0 ? r[idx[c.key]] : ''; });
    rows.push(o);
  });
  return { rows, missingCols };
}

// Template rows -> the backend's row shape ({ row_no, name, ws_price, ... }); empty cells are left out.
export function toApiRows(type, rows) {
  const def = IMPORTS[type];
  return rows.map((r) => {
    const o = { row_no: r.line };
    def.cols.forEach((c) => {
      const v = r[c.key];
      if (v !== undefined && v !== null && String(v).trim() !== '') o[c.api] = String(v).trim();
    });
    return o;
  });
}

export function chunk(list, size = MAX_ROWS) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

// File of skipped rows with the reason, so the admin can fix and upload again.
export function downloadSkipped(type, skipped) {
  const def = IMPORTS[type];
  const aoa = [[...def.cols.map((c) => c.label), 'লাইন', 'কেন বাদ গেল'], ...skipped.map((x) => [...def.cols.map((c) => x.raw[c.key]), x.line, x.reasons.join('; ')])];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'বাদ যাওয়া');
  XLSX.writeFile(wb, def.title.split(' ')[0] + '-বাদ-যাওয়া.xlsx');
}

// "Last import" per type and the shop's totals, from the backend's import history (newest first).
export function lastImports(history) {
  const out = {};
  (history || []).forEach((h) => { if (!out[h.type]) out[h.type] = h; });
  return out;
}
export function importTotals(history) {
  const t = { products: 0, buyers: 0, suppliers: 0 };
  (history || []).forEach((h) => { t[h.type] = (t[h.type] || 0) + (h.added || 0); });
  return t;
}
