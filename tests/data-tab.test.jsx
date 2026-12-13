import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';

vi.mock('../src/download.js', () => ({ saveTextFile: vi.fn() }));
vi.mock('xlsx', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, writeFile: vi.fn() };
});

import * as XLSX from 'xlsx';
import { saveTextFile } from '../src/download.js';
import App from '../src/App.jsx';
import { configure } from '../src/api.js';
import { session } from '../src/session.js';
import { takeFlash } from '../src/notify.js';
import { toApiRows, readFile, chunk } from '../src/importer.js';
import { ok, fail, mockApi } from './helpers.js';

const admin = { id: '1', name: 'Admin', email: 'admin@dokankhata.com' };
const SHOP = {
  id: 'a', name: 'রাফিয়া টেলিকম', status: 'active', disabled_features: [], created_at: '2026-12-10T06:00:00.000Z', setup_file_downloaded_at: null,
  suspended_reason: null, suspended_at: null, owners: [{ id: 'own-1', name: 'রফিক', phone: '01711000000', active: true }], staff_count: 1,
};
const IMPORTS = 'POST /platform-admin/shops/a/imports';
const HISTORY = 'GET /platform-admin/shops/a/imports';
const base = (shop = SHOP, history = []) => ({
  'GET /platform-admin/shops': ok([shop]),
  'GET /platform-admin/shops/a/features': ok({ disabled_features: [] }),
  [HISTORY]: ok(history),
});

function xlsxFile(aoa, name = 'file.xlsx') {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'তথ্য');
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  const buffer = new Uint8Array(out).buffer;
  return { name, arrayBuffer: async () => buffer };
}
const PRODUCT_HEAD = ['নাম *', 'কেনা দাম *', 'পাইকারি দাম *', 'কমপক্ষে দাম *', 'আজকের স্টক', 'ক্যাটাগরি'];
const upload = (label, file) => fireEvent.change(screen.getByLabelText(label), { target: { files: [file] } });
const result = (over = {}) => ({ added: 0, updated: 0, skipped: 0, new_categories: 0, new_lines: 0, rows: [], ...over });

const openData = async () => {
  render(<App />);
  await screen.findByRole('switch', { name: 'ডেলিভারি' });
  fireEvent.click(screen.getByRole('tab', { name: /ডেটা ও সেটআপ ফাইল/ }));
  await screen.findByText(/১\. Excel থেকে ডেটা আনুন/);
};

beforeEach(() => {
  cleanup();
  takeFlash();
  localStorage.clear();
  window.location.hash = '#/shops/a';
  configure({ baseUrl: 'http://api.test/v1' });
  session.set({ access: 'A', refresh: 'R', admin });
  vi.restoreAllMocks();
  XLSX.writeFile.mockClear();
  saveTextFile.mockClear();
});

describe('data tab — Excel upload (ui-reference screens 6 and 7)', () => {
  it('shows the three uploads; "not imported yet", or the last import with count and time', async () => {
    mockApi(base(SHOP, [
      { id: 'i2', type: 'buyers', added: 48, updated: 0, skipped: 0, created_at: '2026-12-10T10:30:00.000Z' },
      { id: 'i1', type: 'products', added: 192, updated: 3, skipped: 1, created_at: '2026-12-10T10:10:00.000Z' },
    ]));
    await openData();
    expect(await screen.findByText(/শেষবার: ১৯২টি আনা হয়েছে · বদল ৩ · ১০\/১২ ১৬:১০/)).toBeTruthy();
    expect(screen.getByText(/শেষবার: ৪৮টি আনা হয়েছে · ১০\/১২ ১৬:৩০/)).toBeTruthy();
    expect(screen.getByText(/এখনো আনা হয়নি/)).toBeTruthy(); // suppliers
    ['মাল', 'বায়ার / কাস্টমার', 'সাপ্লায়ার'].forEach((t) => expect(screen.getByText(t)).toBeTruthy());
  });

  it('template buttons download the same template files as the shop app', async () => {
    mockApi(base());
    await openData();
    fireEvent.click(screen.getAllByText(/^টেমপ্লেট/)[0]);
    fireEvent.click(screen.getAllByText(/^টেমপ্লেট/)[1]);
    fireEvent.click(screen.getAllByText(/^টেমপ্লেট/)[2]);
    expect(XLSX.writeFile.mock.calls.map((c) => c[1])).toEqual(['মাল-টেমপ্লেট.xlsx', 'বায়ার-টেমপ্লেট.xlsx', 'সাপ্লায়ার-টেমপ্লেট.xlsx']);
  });

  it('uploads products with the API field names; "skip" by default; the result lists why rows were skipped', async () => {
    const api = mockApi({
      ...base(),
      [IMPORTS]: ok(result({
        added: 1, skipped: 2,
        rows: [
          { row_no: 2, status: 'added', reasons: [], warnings: [] },
          { row_no: 3, status: 'skipped', reasons: ['পাইকারি দাম নেই'], warnings: [] },
          { row_no: 4, status: 'skipped', reasons: ['স্টকে লেখা “বিশ” — পূর্ণ সংখ্যা দিন'], warnings: [] },
        ],
      })),
    });
    await openData();
    expect(screen.getByLabelText(/আগে থেকে থাকলে নতুন তথ্য দিয়ে বদলান/).checked).toBe(false);
    upload('Upload Products', xlsxFile([PRODUCT_HEAD, ['হেডফোন X', 300, 400, 450, 12, 'হেডফোন > ওয়্যারলেস'], ['কার চার্জার', 100, '', 120, '', ''], ['ডেটা ক্যাবল', 50, 70, 80, 'বিশ', ''], ['', '', '', '', '', '']]));
    const dialog = await screen.findByRole('dialog');
    const sent = api.find(IMPORTS)[0].body;
    expect(sent.type).toBe('products');
    expect(sent.dup_mode).toBe('skip');
    expect(sent.business_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(sent.rows).toEqual([
      { row_no: 2, name: 'হেডফোন X', cost: '300', ws_price: '400', min_price: '450', stock_qty: '12', category: 'হেডফোন > ওয়্যারলেস' },
      { row_no: 3, name: 'কার চার্জার', cost: '100', min_price: '120' },
      { row_no: 4, name: 'ডেটা ক্যাবল', cost: '50', ws_price: '70', min_price: '80', stock_qty: 'বিশ' },
    ]);
    expect(within(dialog).getByText(/মাল আনা হলো/)).toBeTruthy();
    expect(within(dialog).getByText('কেন বাদ গেল', { exact: false })).toBeTruthy();
    expect(within(dialog).getByText('লাইন ৩ · কার চার্জার — পাইকারি দাম নেই')).toBeTruthy();
    expect(within(dialog).getByText('লাইন ৪ · ডেটা ক্যাবল — স্টকে লেখা “বিশ” — পূর্ণ সংখ্যা দিন')).toBeTruthy();
    fireEvent.click(within(dialog).getByText(/^ঠিক আছে/));
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(api.find(HISTORY).length).toBeGreaterThan(1)); // the "last import" line is refreshed
  });

  it('the skipped-rows button saves a file with the reason', async () => {
    mockApi({ ...base(), [IMPORTS]: ok(result({ skipped: 1, rows: [{ row_no: 2, status: 'skipped', reasons: ['নাম দরকারি'], warnings: [] }] })) });
    await openData();
    upload('Upload Products', xlsxFile([PRODUCT_HEAD, ['', 1, 2, 3, '', '']]));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByText(/বাদ যাওয়া লাইন নামান/));
    expect(XLSX.writeFile.mock.calls.at(-1)[1]).toBe('মাল-বাদ-যাওয়া.xlsx');
  });

  it('the checkbox "update existing" sends dup_mode update', async () => {
    const api = mockApi({ ...base(), [IMPORTS]: ok(result({ updated: 1 })) });
    await openData();
    fireEvent.click(screen.getByLabelText(/আগে থেকে থাকলে নতুন তথ্য দিয়ে বদলান/));
    upload('Upload Customers', xlsxFile([['নাম *', 'মোবাইল', 'ধরন', 'লাইন', 'বাকির সীমা', 'আগের বাকি'], ['শাপলা টেলিকম', '01711-000001', 'দোকান', 'ভোলা সদর লাইন', 30000, 4500]]));
    await screen.findByRole('dialog');
    const sent = api.find(IMPORTS)[0].body;
    expect(sent.dup_mode).toBe('update');
    expect(sent.type).toBe('buyers');
    expect(sent.rows[0]).toEqual({ row_no: 2, name: 'শাপলা টেলিকম', phone: '01711-000001', kind: 'দোকান', line: 'ভোলা সদর লাইন', credit_limit_amount: '30000', opening_due_amount: '4500' });
    expect(screen.getByText(/তথ্য বদলালো/)).toBeTruthy();
  });

  it('a file over 1000 rows is sent in parts of 1000 and the results are added up', async () => {
    let n = 0;
    const api = mockApi({ ...base(), [IMPORTS]: (body) => { n += 1; return ok(result({ added: body.rows.length })); } });
    await openData();
    const rows = Array.from({ length: 2500 }, (_, i) => ['মাল ' + i, 10, 20, 30, '', '']);
    upload('Upload Products', xlsxFile([PRODUCT_HEAD, ...rows]));
    const dialog = await screen.findByRole('dialog');
    expect(api.find(IMPORTS).map((c) => c.body.rows.length)).toEqual([1000, 1000, 500]);
    expect(api.find(IMPORTS)[2].body.rows[0].row_no).toBe(2002); // line numbers stay the file's lines
    expect(within(dialog).getByText('২৫০০')).toBeTruthy();
    expect(n).toBe(3);
  });

  it('a part that fails stops there: the dialog says what was saved before', async () => {
    let n = 0;
    mockApi({ ...base(), [IMPORTS]: (body) => { n += 1; return n === 1 ? ok(result({ added: body.rows.length })) : fail(500, null, 'সার্ভারে সমস্যা'); } });
    await openData();
    upload('Upload Products', xlsxFile([PRODUCT_HEAD, ...Array.from({ length: 1500 }, (_, i) => ['মাল ' + i, 10, 20, 30, '', ''])]));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('alert').textContent).toContain('সার্ভারে সমস্যা');
    expect(within(dialog).getByText(/আনা শেষ হয়নি/)).toBeTruthy();
    expect(within(dialog).getByText('১০০০')).toBeTruthy(); // the first part was saved
  });

  it('a file without the required columns is refused before anything is sent', async () => {
    const api = mockApi(base());
    await openData();
    upload('Upload Products', xlsxFile([['নাম', 'দাম'], ['চার্জার', 100]]));
    expect((await screen.findByRole('alert')).textContent).toContain('কলাম পাওয়া যায়নি: কেনা দাম, পাইকারি দাম, কমপক্ষে দাম');
    expect(api.find(IMPORTS)).toHaveLength(0);
  });

  it('a file with only the heading row says it has no rows', async () => {
    const api = mockApi(base());
    await openData();
    upload('Upload Suppliers', xlsxFile([['নাম *', 'মোবাইল', 'আগের পাওনা']]));
    expect((await screen.findByRole('alert')).textContent).toContain('ফাইলে কোনো সারি নেই');
    expect(api.find(IMPORTS)).toHaveLength(0);
  });

  it('a suspended shop cannot be uploaded to (reactivate first)', async () => {
    mockApi(base({ ...SHOP, status: 'suspended', suspended_reason: 'x', suspended_at: '2026-12-05T06:00:00.000Z' }));
    await openData();
    expect(screen.getByText(/দোকান বন্ধ — আগে আবার চালু করুন/)).toBeTruthy();
    screen.getAllByText(/^ফাইল দিন/).forEach((b) => expect(b.closest('button').disabled).toBe(true));
  });
});

describe('importer helpers', () => {
  it('reads Bangla headings with or without *, skips empty lines, keeps the Excel line number', async () => {
    const { rows, missingCols } = await readFile(xlsxFile([['নাম', 'কেনা দাম *', 'পাইকারি দাম', 'কমপক্ষে দাম'], ['এ', 1, 2, 3], ['', '', '', ''], ['বি', 4, 5, 6]]), 'products');
    expect(missingCols).toEqual([]);
    expect(rows.map((r) => [r.line, r.name])).toEqual([[2, 'এ'], [4, 'বি']]);
  });

  it('toApiRows leaves out empty cells and chunk splits by 1000', () => {
    expect(toApiRows('suppliers', [{ line: 5, name: 'রহমান', phone: '', due: '2500' }])).toEqual([{ row_no: 5, name: 'রহমান', opening_due_amount: '2500' }]);
    expect(chunk(Array.from({ length: 2001 }, (_, i) => i)).map((c) => c.length)).toEqual([1000, 1000, 1]);
  });
});

describe('data tab — setup file (ui-reference screens 6 and 8)', () => {
  const FILE = { format_version: 1, shop: { id: 'a' }, owner: { id: 'own-1', pin_hash: '$2b$hash' }, device: { code: 'B', key: 'k' }, data: { tables: {} }, checksum: 'abc' };
  const SETUP = 'POST /platform-admin/shops/a/setup-file';
  const dl = () => screen.getAllByText(/সেটআপ ফাইল নামান/).map((el) => el.closest('button')).find((b) => b.closest('.wide-only'));

  it('summarises what is in the file: counts from the imports, menus on, last download never', async () => {
    mockApi(base({ ...SHOP, disabled_features: ['orders', 'delivery'] }, [
      { id: 'i2', type: 'products', added: 100, updated: 0, skipped: 0, created_at: '2026-12-10T10:10:00.000Z' },
      { id: 'i1', type: 'products', added: 92, updated: 0, skipped: 0, created_at: '2026-12-09T10:10:00.000Z' },
      { id: 'i3', type: 'buyers', added: 48, updated: 0, skipped: 0, created_at: '2026-12-10T10:30:00.000Z' },
    ]));
    await openData();
    expect(await screen.findByText('মাল ১৯২ · কাস্টমার ৪৮ · সাপ্লায়ার ০ · মেনু ১০/১২')).toBeTruthy();
    expect(screen.getByText(/শেষ নামানো: এখনো হয়নি/)).toBeTruthy();
  });

  it('first download: saves <owner mobile>.json with the server answer, shows the WhatsApp text, clears "সেটআপ বাকি"', async () => {
    const api = mockApi({ ...base(), [SETUP]: ok(FILE) });
    const writeText = vi.fn().mockResolvedValue();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await openData();
    expect(screen.getAllByText('সেটআপ বাকি (Setup pending)').length).toBeGreaterThan(0);
    fireEvent.click(dl());
    const dialog = await screen.findByRole('dialog');
    expect(api.find(SETUP)).toHaveLength(1);
    expect(saveTextFile).toHaveBeenCalledWith('01711000000.json', JSON.stringify(FILE));
    expect(within(dialog).getByText('✓ ফাইল নামানো হলো · 01711000000.json')).toBeTruthy();
    expect(dialog.textContent).toContain('১. দোকান খাতা APK');
    expect(dialog.textContent).toContain('২. 01711000000.json');
    expect(dialog.textContent).toContain('৩. মালিকের নম্বর: ০১৭১১-০০০০০০ · পিন আলাদা করে জানান');
    expect(dialog.textContent).toContain('৪. APK ইনস্টল করুন, তারপর ফাইলটিতে চাপ দিয়ে “দোকান খাতা” অ্যাপ দিয়ে খুলুন');
    expect(dialog.textContent).toContain('শুধু মালিককে পাঠান');
    fireEvent.click(within(dialog).getByText(/লেখা কপি করুন/));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('১. দোকান খাতা APK\n২. 01711000000.json\n৩. মালিকের নম্বর: ০১৭১১-০০০০০০ · পিন আলাদা করে জানান\n৪. APK ইনস্টল করুন, তারপর ফাইলটিতে চাপ দিয়ে “দোকান খাতা” অ্যাপ দিয়ে খুলুন'));
    fireEvent.click(within(dialog).getByText(/^ঠিক আছে/));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText('সেটআপ বাকি (Setup pending)')).toBeNull();
    expect(screen.queryByText(/শেষ নামানো: এখনো হয়নি/)).toBeNull();
  });

  it('a second download asks first (a new device code is used); cancel sends nothing', async () => {
    const api = mockApi({ ...base({ ...SHOP, setup_file_downloaded_at: '2026-12-10T08:00:00.000Z' }), [SETUP]: ok(FILE) });
    await openData();
    expect(screen.getByText(/শেষ নামানো: ১০\/১২ ১৪:০০/)).toBeTruthy();
    fireEvent.click(dl());
    let dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('নতুন ডিভাইস কোড লাগবে');
    fireEvent.click(within(dialog).getByText(/^বাতিল/));
    expect(api.find(SETUP)).toHaveLength(0);
    fireEvent.click(dl());
    dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByText(/তবুও নামান/));
    await screen.findByText(/ফাইল নামানো হলো/);
    expect(api.find(SETUP)).toHaveLength(1);
  });

  it('a suspended shop cannot make a file; a backend refusal is shown and no file is saved', async () => {
    mockApi(base({ ...SHOP, status: 'suspended', suspended_reason: 'x', suspended_at: '2026-12-05T06:00:00.000Z' }));
    await openData();
    expect(dl().disabled).toBe(true);
    cleanup();
    vi.restoreAllMocks();
    mockApi({ ...base(), [SETUP]: fail(404, 'STAFF_NOT_FOUND', 'কর্মী পাওয়া যায়নি') });
    await openData();
    fireEvent.click(dl());
    expect((await screen.findByRole('alert')).textContent).toContain('কর্মী পাওয়া যায়নি');
    expect(saveTextFile).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
