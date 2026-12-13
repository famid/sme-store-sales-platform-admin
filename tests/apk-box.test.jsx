import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';

vi.mock('../src/download.js', () => ({ saveTextFile: vi.fn(), saveBlob: vi.fn() }));

import App from '../src/App.jsx';
import { configure, request, ApiError } from '../src/api.js';
import { session } from '../src/session.js';
import { saveBlob } from '../src/download.js';
import { sizeText } from '../src/format.js';
import { ok, fail, mockApi } from './helpers.js';

const admin = { id: '1', name: 'Admin', email: 'admin@dokankhata.com' };
const REL = [
  { id: 'r2', version_name: '0.2.0', notes: 'Setup file screen', file_name: 'app-release.apk', size_bytes: 1470427, sha256: 'h2', created_at: '2026-12-12T10:00:00.000Z' },
  { id: 'r1', version_name: '0.1.0', notes: null, file_name: 'app-release.apk', size_bytes: 1200000, sha256: 'h1', created_at: '2026-12-11T10:00:00.000Z' },
];
const SHOPS = 'GET /platform-admin/shops';
const LIST = 'GET /platform-admin/app-releases';
const UP = 'POST /platform-admin/app-releases';
const open = async (releases = REL, extra = {}) => {
  const api = mockApi({ [SHOPS]: ok([]), [LIST]: ok(releases), ...extra });
  render(<App />);
  await screen.findByText(/দোকান খাতা অ্যাপ \(APK\)/);
  return api;
};
const dl = () => screen.getAllByText(/APK নামান/).map((el) => el.closest('button'))[0];
const apkFile = (name = 'app-release.apk', size = 1470427) => new File([new Uint8Array(8)], name, { type: 'application/vnd.android.package-archive' }) && Object.defineProperty(new File([new Uint8Array(8)], name), 'size', { value: size });

beforeEach(() => {
  cleanup();
  localStorage.clear();
  window.location.hash = '';
  configure({ baseUrl: 'http://api.test/v1' });
  session.set({ access: 'A', refresh: 'R', admin });
  vi.restoreAllMocks();
  saveBlob.mockClear();
});

describe('APK box (admin dashboard)', () => {
  it('shows the latest version with size and date', async () => {
    await open();
    expect(screen.getByText(/ভার্সন 0\.2\.0 · ১\.৪ MB · ১২\/১২\/২০২৬/)).toBeTruthy();
    expect(sizeText(1470427)).toBe('১.৪ MB');
    expect(dl().disabled).toBe(false);
  });

  it('nothing uploaded yet: says so and the download button is off', async () => {
    await open([]);
    expect(screen.getByText(/এখনো কোনো APK দেওয়া হয়নি/)).toBeTruthy();
    expect(dl().disabled).toBe(true);
  });

  it('download: asks the backend for the latest file and saves it with the name the server gives', async () => {
    const blob = new Blob(['apk-bytes']);
    const api = await open(REL, { 'GET /platform-admin/app-releases/r2/download': { ok: true, status: 200, blob: async () => blob, headers: { get: (h) => (h.toLowerCase() === 'content-disposition' ? 'attachment; filename="dokan-khata-0.2.0.apk"' : null) } } });
    fireEvent.click(dl());
    await waitFor(() => expect(saveBlob).toHaveBeenCalledTimes(1));
    expect(saveBlob.mock.calls[0][0]).toBe('dokan-khata-0.2.0.apk');
    expect(saveBlob.mock.calls[0][1]).toBe(blob);
    expect(api.find('GET /platform-admin/app-releases/r2/download')).toHaveLength(1);
  });

  it('a failed download shows the backend text and saves nothing', async () => {
    await open(REL, { 'GET /platform-admin/app-releases/r2/download': fail(404, 'APK_NOT_FOUND', 'APK পাওয়া যায়নি') });
    fireEvent.click(dl());
    expect((await screen.findByRole('alert')).textContent).toContain('APK পাওয়া যায়নি');
    expect(saveBlob).not.toHaveBeenCalled();
  });

  it('the dialog lists every version, each with its own download', async () => {
    const blob = new Blob(['x']);
    const api = await open(REL, { 'GET /platform-admin/app-releases/r1/download': { ok: true, status: 200, blob: async () => blob, headers: { get: () => null } } });
    fireEvent.click(screen.getByText(/ভার্সন ও আপলোড/));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('0.2.0')).toBeTruthy();
    expect(within(dialog).getByText('Setup file screen')).toBeTruthy();
    const old = within(dialog).getAllByText('নামান').map((b) => b.closest('button'))[1];
    fireEvent.click(old);
    await waitFor(() => expect(saveBlob).toHaveBeenCalled());
    expect(saveBlob.mock.calls[0][0]).toBe('dokan-khata-0.1.0.apk'); // no header: a fallback name from the version
    expect(api.find('GET /platform-admin/app-releases/r1/download')).toHaveLength(1);
  });

  it('upload: needs an .apk file and a version, and sends nothing until both are given', async () => {
    const api = await open();
    fireEvent.click(screen.getByText(/ভার্সন ও আপলোড/));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByText(/^আপলোড করুন/));
    expect(within(dialog).getByText(/APK ফাইল বাছুন/)).toBeTruthy();
    expect(within(dialog).getByText(/ভার্সন লিখুন/)).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('APK file'), { target: { files: [new File(['x'], 'notes.txt')] } });
    fireEvent.change(within(dialog).getByLabelText(/ভার্সন/), { target: { value: '0.3.0' } });
    fireEvent.click(within(dialog).getByText(/^আপলোড করুন/));
    expect(within(dialog).getByText(/APK ফাইল বাছুন/)).toBeTruthy();
    expect(api.find(UP)).toHaveLength(0);
  });

  it('upload: sends the file as a form (not JSON), then the list is reloaded and the form cleared', async () => {
    let uploaded = false;
    const calls = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init = {}) => {
      const key = (init.method || 'GET') + ' ' + String(url).replace('http://api.test/v1', '');
      calls.push({ key, init });
      if (key === SHOPS) return ok([]);
      if (key === LIST) return ok(uploaded ? [{ ...REL[0], id: 'r3', version_name: '0.3.0' }, ...REL] : REL);
      if (key === UP) { uploaded = true; return ok({ id: 'r3' }); }
      throw new Error('unexpected ' + key);
    });
    render(<App />);
    await screen.findByText(/দোকান খাতা অ্যাপ \(APK\)/);
    fireEvent.click(screen.getByText(/ভার্সন ও আপলোড/));
    const dialog = await screen.findByRole('dialog');
    const file = new File([new Uint8Array(20)], 'app-release.apk');
    fireEvent.change(within(dialog).getByLabelText('APK file'), { target: { files: [file] } });
    fireEvent.change(within(dialog).getByLabelText(/ভার্সন/), { target: { value: ' 0.3.0 ' } });
    fireEvent.change(within(dialog).getByLabelText(/নোট/), { target: { value: 'third' } });
    fireEvent.click(within(dialog).getByText(/^আপলোড করুন/));
    await within(dialog).findByText(/APK রাখা হয়েছে/);
    const up = calls.find((c) => c.key === UP).init;
    expect(up.body instanceof FormData).toBe(true);
    expect(up.body.get('version_name')).toBe('0.3.0');
    expect(up.body.get('notes')).toBe('third');
    expect(up.body.get('file').name).toBe('app-release.apk');
    expect(up.headers['Content-Type']).toBeUndefined(); // the browser adds the multipart boundary
    expect(up.headers.Authorization).toBe('Bearer A');
    await waitFor(() => expect(screen.getAllByText('0.3.0').length).toBeGreaterThan(0)); // reloaded: the new one is listed first
    expect(within(dialog).getByLabelText(/ভার্সন/).value).toBe('');
  });

  it('upload: a refusal (not a real APK) shows the backend text and keeps the form', async () => {
    await open(REL, { [UP]: fail(400, 'APK_INVALID', 'ফাইলটি APK নয়') });
    fireEvent.click(screen.getByText(/ভার্সন ও আপলোড/));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('APK file'), { target: { files: [new File(['x'], 'a.apk')] } });
    fireEvent.change(within(dialog).getByLabelText(/ভার্সন/), { target: { value: '9' } });
    fireEvent.click(within(dialog).getByText(/^আপলোড করুন/));
    expect((await within(dialog).findByRole('alert')).textContent).toContain('ফাইলটি APK নয়');
    expect(within(dialog).getByLabelText(/ভার্সন/).value).toBe('9');
  });
});

describe('api client: files', () => {
  it('a download returns the blob and the file name; an upload keeps the platform-admin path rule and the refresh retry', async () => {
    session.set({ access: 'old', refresh: 'R1', admin });
    const blob = new Blob(['x']);
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({ ok: false, status: 401, json: async () => ({ success: false, message: 'x', error: {} }) })
      .mockResolvedValueOnce(ok({ access_token: 'new', refresh_token: 'R2' }))
      .mockResolvedValueOnce({ ok: true, status: 200, blob: async () => blob, headers: { get: () => 'attachment; filename="a b.apk"' } });
    const out = await request('/platform-admin/app-releases/r1/download', { as: 'blob' });
    expect(out.blob).toBe(blob);
    expect(out.filename).toBe('a b.apk');
    expect(fetchMock.mock.calls[2][1].headers.Authorization).toBe('Bearer new'); // retried after the refresh
    await expect(request('/app-releases', { as: 'blob' })).rejects.toThrow('platform-admin endpoints only');
    expect(ApiError).toBeTruthy();
  });
});
