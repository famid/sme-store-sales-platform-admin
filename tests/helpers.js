import { vi } from 'vitest';

export const ok = (data) => ({ ok: true, status: 200, json: async () => ({ success: true, data }) });
export const fail = (status, code, message, details) => ({ ok: false, status, json: async () => ({ success: false, message, error: { code, details } }) });

// Answers by "METHOD /path"; an unexpected call fails the test.
export function mockApi(handlers) {
  const calls = [];
  const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init = {}) => {
    const key = (init.method || 'GET') + ' ' + String(url).replace('http://api.test/v1', '');
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : init.body; // a file upload is a FormData
    calls.push({ key, body });
    const h = handlers[key];
    if (!h) throw new Error('unexpected call: ' + key);
    return typeof h === 'function' ? h(body) : h;
  });
  return { calls, spy, find: (key) => calls.filter((c) => c.key === key) };
}
