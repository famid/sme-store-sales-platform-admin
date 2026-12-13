import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import App from '../src/App.jsx';
import { configure } from '../src/api.js';
import { session } from '../src/session.js';
import { takeFlash, setFlash } from '../src/notify.js';
import { FEATURE_KEYS } from '../src/features.js';
import { ok, fail, mockApi } from './helpers.js';

const admin = { id: '1', name: 'Admin', email: 'admin@dokankhata.com' };
const SHOP = {
  id: 'a', name: 'রাফিয়া টেলিকম', status: 'active', disabled_features: ['delivery', 'supplier_returns', 'repairs', 'production'],
  created_at: '2026-12-10T06:00:00.000Z', setup_file_downloaded_at: '2026-12-10T08:00:00.000Z', suspended_reason: null, suspended_at: null,
  owners: [{ id: 'own-1', name: 'রফিক', phone: '01711000000', active: true }], staff_count: 1,
};
const LIST = 'GET /platform-admin/shops';
const FEATURES = 'GET /platform-admin/shops/a/features';
const PATCH = 'PATCH /platform-admin/shops/a/features';
const handlers = (shop = SHOP, extra = {}) => ({ [LIST]: ok([shop]), [FEATURES]: ok({ shop_id: 'a', features: {}, disabled_features: shop.disabled_features }), ...extra });
const sw = (name) => screen.getByRole('switch', { name });
const btn = (text) => screen.getAllByRole('button').find((b) => b.textContent.startsWith(text));
const openShop = async (api) => { render(<App />); await screen.findByRole('switch', { name: 'ডেলিভারি' }); return api; };

beforeEach(() => {
  cleanup();
  takeFlash();
  localStorage.clear();
  window.location.hash = '#/shops/a';
  configure({ baseUrl: 'http://api.test/v1' });
  session.set({ access: 'A', refresh: 'R', admin });
  vi.restoreAllMocks();
});

describe('shop page — menus (ui-reference screen 5)', () => {
  it('shows the shop, the owner and the status; always-on is locked; switches match the shop', async () => {
    mockApi(handlers());
    await openShop();
    expect(screen.getAllByText('রাফিয়া টেলিকম').length).toBeGreaterThan(0);
    expect(screen.getByText('মালিক রফিক · ০১৭১১-০০০০০০')).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Always on' }).getAttribute('aria-disabled')).toBe('true');
    expect(sw('খরচ').getAttribute('aria-checked')).toBe('true');
    expect(sw('ডেলিভারি').getAttribute('aria-checked')).toBe('false');
    expect(sw('মাল তৈরি').getAttribute('aria-checked')).toBe('false');
  });

  it('turning a parent off turns its child off and disables it', async () => {
    mockApi(handlers({ ...SHOP, disabled_features: [] }));
    await openShop();
    const child = sw('সাপ্লায়ারকে ফেরত');
    expect(child.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(sw('মাল কেনা'));
    expect(sw('মাল কেনা').getAttribute('aria-checked')).toBe('false');
    expect(child.getAttribute('aria-checked')).toBe('false');
    expect(child.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(child); // disabled: nothing changes
    expect(child.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(sw('মাল কেনা')); // parent back on: the child is enabled again but stays off
    expect(sw('সাপ্লায়ারকে ফেরত').getAttribute('aria-disabled')).toBeNull();
    expect(sw('সাপ্লায়ারকে ফেরত').getAttribute('aria-checked')).toBe('false');
  });

  it('Save with no change only says so; after a change it sends all 12 switches and shows the saved banner', async () => {
    const api = mockApi(handlers(SHOP, { [PATCH]: ok({ shop_id: 'a', features: {}, disabled_features: ['delivery', 'supplier_returns', 'repairs', 'production', 'reports'] }) }));
    await openShop();
    const save = () => screen.getAllByText(/^রাখুন/).map((el) => el.closest('button')).find((b) => b.closest('.wide-only'));
    expect(save().disabled).toBe(false); // always looks active (as in the reference)
    fireEvent.click(save()); // nothing changed: a short message, nothing is sent
    expect(screen.getByText('কোনো বদল নেই (Nothing to save)')).toBeTruthy();
    expect(api.find(PATCH)).toHaveLength(0);
    fireEvent.click(sw('রিপোর্ট'));
    fireEvent.click(save());
    await screen.findByText('✓ মেনু রাখা হয়েছে (Menus saved)');
    const { features, confirm } = api.find(PATCH)[0].body;
    expect(Object.keys(features).sort()).toEqual([...FEATURE_KEYS].sort());
    expect(features.reports).toBe(false);
    expect(features.expenses).toBe(true);
    expect(confirm).toBeUndefined();
    expect(api.find(PATCH)).toHaveLength(1);
  });

  it('turning off a menu with open work asks first (list of the work); "তবুও বন্ধ করুন" sends confirm', async () => {
    let first = true;
    const api = mockApi(handlers({ ...SHOP, disabled_features: [] }, {
      [PATCH]: () => {
        if (first) { first = false; return fail(409, 'FEATURE_HAS_OPEN_WORK', 'কাজ বাকি আছে', { warnings: ['২টি খোলা ট্রিপ', '১টি ডেলিভারির অপেক্ষায় মেমো'] }); }
        return ok({ shop_id: 'a', features: {}, disabled_features: ['delivery'] });
      },
    }));
    await openShop();
    fireEvent.click(sw('ডেলিভারি'));
    fireEvent.click(document.querySelector('.wide-only button'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('২টি খোলা ট্রিপ')).toBeTruthy();
    expect(within(dialog).getByText('১টি ডেলিভারির অপেক্ষায় মেমো')).toBeTruthy();
    fireEvent.click(within(dialog).getByText(/তবুও বন্ধ করুন/));
    await screen.findByText('✓ মেনু রাখা হয়েছে (Menus saved)');
    expect(api.find(PATCH)[1].body.confirm).toBe(true);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('cancel in the open-work dialog changes nothing on the server', async () => {
    const api = mockApi(handlers({ ...SHOP, disabled_features: [] }, { [PATCH]: fail(409, 'FEATURE_HAS_OPEN_WORK', 'x', { warnings: ['১টি'] }) }));
    await openShop();
    fireEvent.click(sw('ডেলিভারি'));
    fireEvent.click(document.querySelector('.wide-only button'));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByText(/^বাতিল/));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.find(PATCH)).toHaveLength(1);
  });

  it('shows the flash from "shop created"; an unknown shop and a server error have their own pages', async () => {
    setFlash('ok', '✓ দোকান তৈরি হয়েছে (Shop created)');
    mockApi(handlers());
    await openShop();
    expect(screen.getByText('✓ দোকান তৈরি হয়েছে (Shop created)')).toBeTruthy();
    cleanup();
    vi.restoreAllMocks();
    mockApi({ [LIST]: ok([]), [FEATURES]: fail(404, 'SHOP_NOT_FOUND', 'দোকান পাওয়া যায়নি') });
    render(<App />);
    expect(await screen.findByText('দোকান পাওয়া যায়নি')).toBeTruthy();
    cleanup();
    vi.restoreAllMocks();
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('failed'));
    render(<App />);
    expect((await screen.findByRole('alert')).textContent).toContain('সার্ভারে যুক্ত হওয়া যাচ্ছে না');
  });
});

describe('shop page — suspend, reactivate, reset PIN (screens 9–12)', () => {
  it('suspend needs a reason; then the shop is shown as বন্ধ with the reason and a reactivate button', async () => {
    const api = mockApi(handlers(SHOP, {
      'POST /platform-admin/shops/a/suspend': (body) => ok({ ...SHOP, status: 'suspended', suspended_reason: body.reason, suspended_at: '2026-12-11T06:00:00.000Z' }),
    }));
    await openShop();
    fireEvent.click(btn('দোকান বন্ধ করুন'));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByText(/^বন্ধ করুন/));
    expect(within(dialog).getByText(/কারণ লিখুন/)).toBeTruthy();
    expect(api.find('POST /platform-admin/shops/a/suspend')).toHaveLength(0);
    fireEvent.change(within(dialog).getByLabelText(/কারণ/), { target: { value: 'বিল দেয়নি' } });
    fireEvent.click(within(dialog).getByText(/^বন্ধ করুন/));
    await screen.findByText(/দোকান বন্ধ · কারণ: বিল দেয়নি · ১১\/১২\/২০২৬/);
    expect(api.find('POST /platform-admin/shops/a/suspend')[0].body).toEqual({ reason: 'বিল দেয়নি' });
    expect(screen.getAllByText('বন্ধ (Suspended)').length).toBeGreaterThan(0);
    expect(btn('আবার চালু করুন')).toBeTruthy();
    expect(btn('দোকান বন্ধ করুন')).toBeUndefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sw('খরচ')).toBeTruthy(); // menus stay visible
  });

  it('a suspended shop: banner with reason; reactivate brings it back', async () => {
    const suspended = { ...SHOP, status: 'suspended', suspended_reason: 'বিল দেয়নি', suspended_at: '2026-12-05T06:00:00.000Z' };
    const api = mockApi(handlers(suspended, { 'POST /platform-admin/shops/a/reactivate': ok({ ...SHOP, status: 'active', suspended_reason: null, suspended_at: null }) }));
    await openShop();
    expect(screen.getByText(/দোকান বন্ধ · কারণ: বিল দেয়নি · ০৫\/১২\/২০২৬/)).toBeTruthy();
    fireEvent.click(btn('আবার চালু করুন'));
    await screen.findByText('✓ দোকান আবার চালু হয়েছে (Shop reactivated)');
    expect(api.find('POST /platform-admin/shops/a/reactivate')).toHaveLength(1);
    expect(screen.queryByText(/দোকান বন্ধ · কারণ/)).toBeNull();
    expect(btn('দোকান বন্ধ করুন')).toBeTruthy();
  });

  it('reset PIN: warns to call the owner first, checks 4 digits, accepts Bangla digits, sends the owner id', async () => {
    const api = mockApi(handlers(SHOP, { 'POST /platform-admin/shops/a/owners/own-1/reset-pin': ok(null) }));
    await openShop();
    fireEvent.click(btn('মালিকের পিন রিসেট'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/আগে মালিকের নম্বরে ফোন করে নিশ্চিত হন · ০১৭১১-০০০০০০/)).toBeTruthy();
    fireEvent.click(within(dialog).getByText(/^রিসেট করুন/));
    expect(within(dialog).getByText(/৪ সংখ্যার পিন দিন/)).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText(/নতুন অস্থায়ী পিন/), { target: { value: '৫৬৭৮' } });
    fireEvent.click(within(dialog).getByText(/^রিসেট করুন/));
    await screen.findByText(/পিন রিসেট হয়েছে/);
    expect(api.find('POST /platform-admin/shops/a/owners/own-1/reset-pin')[0].body).toEqual({ pin: '5678' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a refused action keeps the dialog open with the backend text', async () => {
    mockApi(handlers(SHOP, { 'POST /platform-admin/shops/a/owners/own-1/reset-pin': fail(404, 'STAFF_NOT_FOUND', 'কর্মী পাওয়া যায়নি') }));
    await openShop();
    fireEvent.click(btn('মালিকের পিন রিসেট'));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/নতুন অস্থায়ী পিন/), { target: { value: '5678' } });
    fireEvent.click(within(dialog).getByText(/^রিসেট করুন/));
    expect((await within(dialog).findByRole('alert')).textContent).toContain('কর্মী পাওয়া যায়নি');
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('mobile ⋯ sheet lists reset PIN and suspend; a suspended shop only offers reset PIN', async () => {
    mockApi(handlers());
    await openShop();
    fireEvent.click(screen.getByLabelText('More'));
    let sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText(/মালিকের পিন রিসেট/)).toBeTruthy();
    expect(within(sheet).getByText(/দোকান বন্ধ করুন/)).toBeTruthy();
    fireEvent.click(within(sheet).getByText(/মালিকের পিন রিসেট/));
    expect((await screen.findByRole('dialog')).textContent).toContain('নতুন অস্থায়ী পিন');
    cleanup();
    vi.restoreAllMocks();
    mockApi(handlers({ ...SHOP, status: 'suspended', suspended_reason: 'x', suspended_at: '2026-12-05T06:00:00.000Z' }));
    render(<App />);
    await screen.findByRole('switch', { name: 'ডেলিভারি' });
    fireEvent.click(screen.getByLabelText('More'));
    sheet = await screen.findByRole('dialog');
    expect(within(sheet).queryByText(/দোকান বন্ধ করুন/)).toBeNull();
  });
});
