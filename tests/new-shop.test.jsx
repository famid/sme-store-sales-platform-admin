import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import App from '../src/App.jsx';
import { configure } from '../src/api.js';
import { session } from '../src/session.js';
import { takeFlash } from '../src/notify.js';
import { FEATURE_KEYS } from '../src/features.js';
import { ok, fail, mockApi } from './helpers.js';

const admin = { id: '1', name: 'Admin', email: 'admin@dokankhata.com' };
const fill = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
// after "create" the app opens the new shop's page, which loads the list and the menus
const SHOP = { id: 'new-1', name: 'রাফিয়া টেলিকম', status: 'active', disabled_features: [], created_at: '2026-12-10T06:00:00.000Z', setup_file_downloaded_at: null, owners: [{ id: 'o', name: 'রফিক', phone: '01711000000', active: true }] };
const pageLoad = () => ({ 'GET /platform-admin/shops': ok([SHOP]), 'GET /platform-admin/shops/new-1/features': ok({ disabled_features: [] }) });
const createButton = () => screen.getAllByRole('button').find((b) => b.textContent.startsWith('দোকান তৈরি করুন'));
const fillAll = () => {
  fill(/দোকানের নাম/, 'রাফিয়া টেলিকম');
  fill(/^নাম/, 'রফিক');
  fill(/মোবাইল/, '01711-000000');
  fill(/পিন/, '1234');
};

beforeEach(() => {
  cleanup();
  takeFlash();
  localStorage.clear();
  window.location.hash = '#/new';
  configure({ baseUrl: 'http://api.test/v1' });
  session.set({ access: 'A', refresh: 'R', admin });
  vi.restoreAllMocks();
});

describe('new shop (ui-reference screen 4)', () => {
  it('has the shop and owner fields and the three quick menu choices — and no address', () => {
    render(<App />);
    expect(screen.getByLabelText(/দোকানের নাম/)).toBeTruthy();
    expect(screen.getByLabelText(/মোবাইল/)).toBeTruthy();
    expect(screen.queryByLabelText(/ঠিকানা/)).toBeNull();
    ['সব', 'শুধু মূল', 'মূল + অর্ডার'].forEach((t) => expect(screen.getAllByRole('button').some((b) => b.textContent.startsWith(t))).toBe(true));
  });

  it('empty form: a message under every field and nothing is sent', () => {
    const api = mockApi({});
    render(<App />);
    fireEvent.click(createButton());
    expect(screen.getByText(/দোকানের নাম দিন/)).toBeTruthy();
    expect(screen.getByText(/মালিকের নাম দিন/)).toBeTruthy();
    expect(screen.getByText(/১১ সংখ্যার মোবাইল নম্বর দিন/)).toBeTruthy();
    expect(screen.getByText(/৪ সংখ্যার পিন দিন/)).toBeTruthy();
    expect(api.calls).toHaveLength(0);
  });

  it('a short mobile and a 3-digit PIN are refused; a mobile that is not 013-019 too', () => {
    const api = mockApi({});
    render(<App />);
    fillAll();
    fill(/মোবাইল/, '০১৭১১-০০০০');
    fill(/পিন/, '123');
    fireEvent.click(createButton());
    expect(screen.getByText(/১১ সংখ্যার মোবাইল নম্বর দিন/)).toBeTruthy();
    expect(screen.getByText(/৪ সংখ্যার পিন দিন/)).toBeTruthy();
    fill(/মোবাইল/, '02711000000');
    fireEvent.click(createButton());
    expect(screen.getByText(/১১ সংখ্যার মোবাইল নম্বর দিন/)).toBeTruthy();
    expect(api.calls).toHaveLength(0);
  });

  it('"সব": creates the shop with the mobile and PIN as plain digits (Bangla digits accepted), no menu call, then opens the shop', async () => {
    const api = mockApi({ ...pageLoad(), 'POST /platform-admin/shops': ok({ id: 'new-1', name: 'রাফিয়া টেলিকম' }) });
    render(<App />);
    fillAll();
    fill(/মোবাইল/, '০১৭১১-০০০০০০');
    fill(/পিন/, '১২৩৪');
    fireEvent.click(createButton());
    await waitFor(() => expect(window.location.hash).toBe('#/shops/new-1'));
    expect(api.find('POST /platform-admin/shops')).toHaveLength(1);
    expect(api.find('POST /platform-admin/shops')[0].body).toEqual({ name: 'রাফিয়া টেলিকম', owner: { name: 'রফিক', phone: '01711000000', pin: '1234' } });
    expect(api.calls.filter((c) => c.key.startsWith('PATCH'))).toHaveLength(0);
    expect(await screen.findByText('✓ দোকান তৈরি হয়েছে (Shop created)')).toBeTruthy();
  });

  it('"শুধু মূল": every menu is switched off after the shop is created', async () => {
    const api = mockApi({
      ...pageLoad(),
      'POST /platform-admin/shops': ok({ id: 'new-1' }),
      'PATCH /platform-admin/shops/new-1/features': ok({ disabled_features: FEATURE_KEYS }),
    });
    render(<App />);
    fillAll();
    fireEvent.click(screen.getAllByRole('button').find((b) => b.textContent.startsWith('শুধু মূল')));
    fireEvent.click(createButton());
    await waitFor(() => expect(window.location.hash).toBe('#/shops/new-1'));
    const patch = api.find('PATCH /platform-admin/shops/new-1/features')[0].body;
    expect(Object.keys(patch.features).sort()).toEqual([...FEATURE_KEYS].sort());
    expect(Object.values(patch.features).every((v) => v === false)).toBe(true);
  });

  it('"মূল + অর্ডার": everything off except orders', async () => {
    const api = mockApi({
      ...pageLoad(),
      'POST /platform-admin/shops': ok({ id: 'new-1' }),
      'PATCH /platform-admin/shops/new-1/features': ok({ disabled_features: [] }),
    });
    render(<App />);
    fillAll();
    fireEvent.click(screen.getAllByRole('button').find((b) => b.textContent.startsWith('মূল + অর্ডার')));
    fireEvent.click(createButton());
    await waitFor(() => expect(window.location.hash).toBe('#/shops/new-1'));
    const { features } = api.find('PATCH /platform-admin/shops/new-1/features')[0].body;
    expect(features.orders).toBeUndefined();
    expect(Object.keys(features)).toHaveLength(11);
  });

  it('if the menus cannot be set, the shop still opens with a warning to fix them there', async () => {
    mockApi({
      ...pageLoad(),
      'POST /platform-admin/shops': ok({ id: 'new-1' }),
      'PATCH /platform-admin/shops/new-1/features': fail(500, null, 'সার্ভারে সমস্যা'),
    });
    render(<App />);
    fillAll();
    fireEvent.click(screen.getAllByRole('button').find((b) => b.textContent.startsWith('শুধু মূল')));
    fireEvent.click(createButton());
    await waitFor(() => expect(window.location.hash).toBe('#/shops/new-1'));
    expect((await screen.findByRole('alert')).textContent).toContain('মেনু বসানো যায়নি');
  });

  it('a backend refusal (e.g. bad phone) shows in a banner and stays on the form', async () => {
    mockApi({ 'POST /platform-admin/shops': fail(400, 'INVALID_PHONE', 'মোবাইল নম্বর ঠিক নয়') });
    render(<App />);
    fillAll();
    fireEvent.click(createButton());
    expect((await screen.findByRole('alert')).textContent).toContain('মোবাইল নম্বর ঠিক নয়');
    expect(window.location.hash).toBe('#/new');
  });

  it('cancel goes back to the list', async () => {
    mockApi({ 'GET /platform-admin/shops': ok([]) });
    render(<App />);
    fireEvent.click(screen.getByText(/^বাতিল/));
    await waitFor(() => expect(window.location.hash).toBe('#/'));
  });
});
