import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import App from '../src/App.jsx';
import { configure } from '../src/api.js';
import { mockApi } from './helpers.js';
import { session } from '../src/session.js';
import { bn, phoneText, dateText, toEn } from '../src/format.js';
import { menuCount } from '../src/features.js';

const ok = (data) => ({ ok: true, status: 200, json: async () => ({ success: true, data }) });
const fail = (status, message) => ({ ok: false, status, json: async () => ({ success: false, message, error: {} }) });
const admin = { id: '1', name: 'Admin', email: 'admin@dokankhata.com' };

const shop = (over) => ({
  id: 's' + Math.random().toString(16).slice(2), name: 'x', status: 'active', disabled_features: [], created_at: '2026-12-10T06:00:00.000Z',
  owners: [{ id: 'o', name: 'রফিক', phone: '01711000000', active: true }], staff_count: 1, setup_file_downloaded_at: '2026-12-10T08:00:00.000Z', ...over,
});
const SHOPS = [
  shop({ id: 'a', name: 'রাফিয়া টেলিকম', disabled_features: ['orders', 'delivery'], created_at: '2026-12-10T06:00:00.000Z' }),
  shop({ id: 'b', name: 'মা মোবাইল সেন্টার', owners: [{ id: 'o2', name: 'করিম', phone: '01811000002', active: true }], disabled_features: ['orders', 'delivery', 'returns', 'production', 'expenses', 'closing', 'reports'], created_at: '2026-12-09T06:00:00.000Z' }),
  shop({ id: 'c', name: 'নিউ স্টার টেলিকম', owners: [{ id: 'o3', name: 'জামাল', phone: '01911000003', active: true }], setup_file_downloaded_at: null, created_at: '2026-12-08T06:00:00.000Z' }),
  shop({ id: 'd', name: 'শাপলা টেলিকম', status: 'suspended', owners: [{ id: 'o4', name: 'সাদেক', phone: '01711000001', active: true }], setup_file_downloaded_at: null, created_at: '2026-12-01T06:00:00.000Z' }),
];

const open = async (list = SHOPS) => {
  mockApi({ 'GET /platform-admin/shops': ok(list), 'GET /platform-admin/app-releases': ok([]) });
  render(<App />);
  if (list.length) await screen.findByText('রাফিয়া টেলিকম');
};
const rows = () => Array.from(document.querySelectorAll('a.shop'));

beforeEach(() => {
  cleanup();
  localStorage.clear();
  window.location.hash = '';
  configure({ baseUrl: 'http://api.test/v1' });
  session.set({ access: 'A', refresh: 'R', admin });
  vi.restoreAllMocks();
});

describe('shop list (ui-reference screens 2, 3, 13)', () => {
  it('shows each shop: owner with phone, menus x / 12, status tag, created date in Bangla digits', async () => {
    await open();
    expect(rows()).toHaveLength(4);
    const first = rows()[0];
    expect(first.textContent).toContain('রফিক · ০১৭১১-০০০০০০');
    expect(first.textContent).toContain('১০ / ১২');
    expect(first.textContent).toContain('১০/১২/২০২৬');
    expect(within(first).getByText('চালু (Active)')).toBeTruthy();
    expect(rows()[1].textContent).toContain('৪ / ১২'); // 7 switched off + repairs (child of returns) = 8 off
    expect(within(rows()[2]).getByText('সেটআপ বাকি (Setup pending)')).toBeTruthy();
    expect(within(rows()[3]).getByText('বন্ধ (Suspended)')).toBeTruthy();
  });

  it('calls only the platform-admin shop list and shows the counts line', async () => {
    await open();
    expect(globalThis.fetch.mock.calls[0][0]).toBe('http://api.test/v1/platform-admin/shops');
    expect(screen.getByText('মোট ৪টি · চালু ৩ · বন্ধ ১ · সেটআপ বাকি ১')).toBeTruthy();
  });

  it('a row is a link to the shop page; the new-shop buttons lead to #/new', async () => {
    await open();
    expect(rows()[0].getAttribute('href')).toBe('#/shops/a');
    expect(document.querySelector('a.fab').getAttribute('href')).toBe('#/new');
    fireEvent.click(screen.getAllByText(/নতুন দোকান/).find((el) => el.tagName === 'BUTTON'));
    expect(window.location.hash).toBe('#/new');
  });

  it('search finds by shop name, owner name, and mobile in English or Bangla digits', async () => {
    await open();
    const box = screen.getByLabelText('Search');
    fireEvent.change(box, { target: { value: 'মা মোবাইল' } });
    expect(rows().map((r) => r.textContent)).toHaveLength(1);
    fireEvent.change(box, { target: { value: 'জামাল' } });
    expect(rows()[0].textContent).toContain('নিউ স্টার টেলিকম');
    fireEvent.change(box, { target: { value: '01711000001' } });
    expect(rows()[0].textContent).toContain('শাপলা টেলিকম');
    fireEvent.change(box, { target: { value: '০১৮১১০০০০০২' } });
    expect(rows()[0].textContent).toContain('মা মোবাইল সেন্টার');
  });

  it('no match: "“কামাল” নামে কোনো দোকান পাওয়া যায়নি"', async () => {
    await open();
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'কামাল' } });
    expect(screen.getByText('“কামাল” নামে কোনো দোকান পাওয়া যায়নি')).toBeTruthy();
    expect(screen.getByText(/No shop found/)).toBeTruthy();
  });

  it('filters: চালু (3, includes setup pending), বন্ধ (1), সেটআপ বাকি (1); they combine with search', async () => {
    await open();
    const chip = (label) => screen.getAllByRole('button').find((b) => b.textContent.startsWith(label));
    fireEvent.click(chip('চালু'));
    expect(rows()).toHaveLength(3);
    fireEvent.click(chip('বন্ধ'));
    expect(rows()).toHaveLength(1);
    fireEvent.click(chip('সেটআপ বাকি'));
    expect(rows()).toHaveLength(1);
    expect(rows()[0].textContent).toContain('নিউ স্টার টেলিকম');
    fireEvent.click(chip('সব'));
    fireEvent.click(chip('চালু'));
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'টেলিকম' } });
    expect(rows()).toHaveLength(2);
  });

  it('a platform with no shops says so and offers the new shop button', async () => {
    await open([]);
    expect(await screen.findByText('এখনো কোনো দোকান নেই')).toBeTruthy();
    expect(screen.getAllByText(/নতুন দোকান/).length).toBeGreaterThan(0);
  });

  it('server down: banner with retry; retry loads the list', async () => {
    let shopCalls = 0;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (String(url).endsWith('/app-releases')) return ok([]);
      shopCalls += 1;
      if (shopCalls === 1) throw new TypeError('failed');
      return ok(SHOPS);
    });
    render(<App />);
    expect((await screen.findByRole('alert')).textContent).toContain('সার্ভারে যুক্ত হওয়া যাচ্ছে না');
    fireEvent.click(screen.getByText(/আবার চেষ্টা করুন/));
    await screen.findByText('রাফিয়া টেলিকম');
    expect(shopCalls).toBe(2);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('another backend error is shown in the same banner', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => (String(url).endsWith('/app-releases') ? ok([]) : fail(500, 'সার্ভারে সমস্যা')));
    render(<App />);
    expect((await screen.findByRole('alert')).textContent).toContain('সার্ভারে সমস্যা');
  });
});

describe('helpers', () => {
  it('Bangla digits, phone and date text', () => {
    expect(bn(1207)).toBe('১২০৭');
    expect(toEn('০১৭১১')).toBe('01711');
    expect(phoneText('01711000000')).toBe('০১৭১১-০০০০০০');
    expect(dateText('2026-12-10T06:00:00.000Z')).toBe('১০/১২/২০২৬');
    expect(dateText('')).toBe('');
  });

  it('menu count follows the child rule (a child is off while its parent is off)', () => {
    expect(menuCount([])).toBe(12);
    expect(menuCount(['orders', 'delivery'])).toBe(10);
    expect(menuCount(['purchases'])).toBe(10); // purchases + supplier_returns
    expect(menuCount(['returns', 'repairs'])).toBe(10);
    expect(menuCount(['repairs'])).toBe(11);
  });
});
