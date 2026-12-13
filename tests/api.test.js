import { describe, it, expect, beforeEach, vi } from 'vitest';
import { configure, request, login, logout, setOnExpired, ApiError } from '../src/api.js';
import { session } from '../src/session.js';

const ok = (data) => ({ ok: true, status: 200, json: async () => ({ success: true, data }) });
const fail = (status, code, message, details) => ({ ok: false, status, json: async () => ({ success: false, message, error: { code, details } }) });

beforeEach(() => {
  localStorage.clear();
  configure({ baseUrl: 'http://api.test/v1' });
  setOnExpired(null);
  vi.restoreAllMocks();
});

describe('api client', () => {
  it('unwraps the answer and sends the bearer token', async () => {
    session.set({ access: 'A1', refresh: 'R1', admin: { email: 'a@b.c' } });
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(ok([{ id: 's1' }]));
    const data = await request('/platform-admin/shops');
    expect(data).toEqual([{ id: 's1' }]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://api.test/v1/platform-admin/shops');
    expect(init.headers.Authorization).toBe('Bearer A1');
  });

  it('refuses any path that is not a platform-admin endpoint (never a shop endpoint)', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    await expect(request('/imports')).rejects.toThrow('platform-admin endpoints only');
    await expect(request('/auth/staff/login')).rejects.toThrow('platform-admin endpoints only');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('on 401 refreshes once, saves the new tokens and repeats the request', async () => {
    session.set({ access: 'old', refresh: 'R1', admin: {} });
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(fail(401, null, 'আবার লগইন করুন'))
      .mockResolvedValueOnce(ok({ access_token: 'new', refresh_token: 'R2' }))
      .mockResolvedValueOnce(ok({ done: true }));
    expect(await request('/platform-admin/shops')).toEqual({ done: true });
    expect(session.get()).toMatchObject({ access: 'new', refresh: 'R2' });
    expect(fetchMock.mock.calls[1][0]).toContain('/auth/platform-admin/refresh');
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ refresh_token: 'R1' });
    expect(fetchMock.mock.calls[2][1].headers.Authorization).toBe('Bearer new');
  });

  it('several failing requests share one refresh', async () => {
    session.set({ access: 'old', refresh: 'R1', admin: {} });
    let refreshCalls = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      if (String(url).includes('/refresh')) { refreshCalls += 1; return ok({ access_token: 'new', refresh_token: 'R2' }); }
      return init.headers.Authorization === 'Bearer new' ? ok({ fine: true }) : fail(401, null, 'x');
    });
    const results = await Promise.all([request('/platform-admin/shops'), request('/platform-admin/shops')]);
    expect(results).toEqual([{ fine: true }, { fine: true }]);
    expect(refreshCalls).toBe(1);
  });

  it('when the refresh fails the login is cleared and the app is told (session expired)', async () => {
    session.set({ access: 'old', refresh: 'R1', admin: {} });
    const expired = vi.fn();
    setOnExpired(expired);
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(fail(401, null, 'x'))
      .mockResolvedValueOnce(fail(401, null, 'x'));
    await expect(request('/platform-admin/shops')).rejects.toMatchObject({ code: 'SESSION_EXPIRED' });
    expect(session.get()).toBeNull();
    expect(expired).toHaveBeenCalledTimes(1);
  });

  it('keeps the backend error code, message and details (e.g. open work before a menu is turned off)', async () => {
    session.set({ access: 'A', refresh: 'R', admin: {} });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(fail(409, 'FEATURE_HAS_OPEN_WORK', 'কাজ বাকি আছে', { warnings: ['২টি খোলা ট্রিপ'] }));
    const error = await request('/platform-admin/shops/1/features', { method: 'PATCH', body: {} }).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, code: 'FEATURE_HAS_OPEN_WORK', details: { warnings: ['২টি খোলা ট্রিপ'] } });
  });

  it('a network failure is a NETWORK error with a Bangla text', async () => {
    session.set({ access: 'A', refresh: 'R', admin: {} });
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('failed'));
    const error = await request('/platform-admin/shops').catch((e) => e);
    expect(error.code).toBe('NETWORK');
    expect(error.message).toContain('সার্ভারে যুক্ত হওয়া যাচ্ছে না');
  });

  it('login saves the tokens and the admin; a wrong password does not try to refresh', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(ok({ access_token: 'A', refresh_token: 'R', platform_admin: { id: '1', email: 'admin@x.com' } }));
    expect(await login('admin@x.com', 'pw')).toEqual({ id: '1', email: 'admin@x.com' });
    expect(session.get()).toMatchObject({ access: 'A', refresh: 'R' });

    localStorage.clear();
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(fail(401, 'INVALID_CREDENTIALS', 'ইমেইল বা পাসওয়ার্ড ভুল'));
    await expect(login('admin@x.com', 'bad')).rejects.toMatchObject({ status: 401, message: 'ইমেইল বা পাসওয়ার্ড ভুল' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('logout clears the login even when the server is unreachable', async () => {
    session.set({ access: 'A', refresh: 'R', admin: {} });
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('failed'));
    await logout();
    expect(session.get()).toBeNull();
  });
});
