// The only door to the backend. Platform-admin endpoints only: a shop endpoint is refused here, so the
// admin app can never call one (and a shop token is never used).
import { session } from './session.js';

const ALLOWED = ['/auth/platform-admin/', '/platform-admin/'];
const NO_REFRESH = ['/auth/platform-admin/login', '/auth/platform-admin/refresh'];

let baseUrl = String((import.meta.env || {}).VITE_API_URL || '').replace(/\/+$/, '');
let onExpired = null;
let refreshing = null;

export const configure = (options) => {
  if (options.baseUrl !== undefined) baseUrl = String(options.baseUrl).replace(/\/+$/, '');
};
export const setOnExpired = (fn) => { onExpired = fn; };

export class ApiError extends Error {
  constructor(message, { status = 0, code = null, details = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const NETWORK_TEXT = 'সার্ভারে যুক্ত হওয়া যাচ্ছে না (Cannot reach the server)';
const FAILED_TEXT = 'কিছু একটা ভুল হয়েছে (Something went wrong)';

const fileNameOf = (disposition) => { const m = /filename="?([^";]+)"?/i.exec(disposition || ''); return m ? m[1] : null; };

// `body` is JSON, or a FormData (a file upload). `as: 'blob'` = the answer is a file (a download), not JSON.
async function send(path, method, body, token, as) {
  const headers = { Accept: as === 'blob' ? '*/*' : 'application/json' };
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = 'Bearer ' + token;
  let res;
  try {
    res = await fetch(baseUrl + path, { method, headers, body: body === undefined ? undefined : isForm ? body : JSON.stringify(body) });
  } catch (e) {
    throw new ApiError(NETWORK_TEXT, { code: 'NETWORK' });
  }
  if (as === 'blob' && res.ok) return { blob: await res.blob(), filename: fileNameOf(res.headers && res.headers.get('content-disposition')) };
  let json = null;
  try { json = await res.json(); } catch (e) { /* no body */ }
  if (!res.ok) {
    const err = (json && json.error) || {};
    throw new ApiError((json && json.message) || FAILED_TEXT, { status: res.status, code: err.code || null, details: err.details || null });
  }
  return json ? json.data : null;
}

// One refresh at a time: several requests that fail together share it (the refresh token is used once).
function refreshTokens() {
  if (!refreshing) {
    refreshing = (async () => {
      const s = session.get();
      if (!s || !s.refresh) throw new ApiError('', { status: 401 });
      const data = await send('/auth/platform-admin/refresh', 'POST', { refresh_token: s.refresh });
      session.set({ ...s, access: data.access_token, refresh: data.refresh_token });
      return data.access_token;
    })().finally(() => { refreshing = null; });
  }
  return refreshing;
}

export async function request(path, { method = 'GET', body, as } = {}) {
  if (!ALLOWED.some((prefix) => path.startsWith(prefix))) {
    throw new Error('The admin app may call platform-admin endpoints only: ' + path);
  }
  const first = session.get();
  try {
    return await send(path, method, body, first && first.access, as);
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 401 || NO_REFRESH.includes(path) || !first) throw e;
    let token;
    try {
      token = await refreshTokens();
    } catch (refreshError) {
      session.clear();
      if (onExpired) onExpired();
      throw new ApiError('লগইনের মেয়াদ শেষ — আবার ঢুকুন (Session expired — log in again)', { status: 401, code: 'SESSION_EXPIRED' });
    }
    return send(path, method, body, token, as);
  }
}

export const api = {
  get: (path) => request(path),
  post: (path, body) => request(path, { method: 'POST', body: body === undefined ? {} : body }),
  patch: (path, body) => request(path, { method: 'PATCH', body }),
  upload: (path, formData) => request(path, { method: 'POST', body: formData }),
  download: (path) => request(path, { as: 'blob' }), // -> { blob, filename }
};

export async function login(email, password) {
  const data = await send('/auth/platform-admin/login', 'POST', { email, password });
  session.set({ access: data.access_token, refresh: data.refresh_token, admin: data.platform_admin });
  return data.platform_admin;
}

export async function logout() {
  try { await request('/auth/platform-admin/logout', { method: 'POST', body: {} }); } catch (e) { /* leaving anyway */ }
  session.clear();
}
