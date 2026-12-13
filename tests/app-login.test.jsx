import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import App from '../src/App.jsx';
import { configure, request } from '../src/api.js';
import { session } from '../src/session.js';

const ok = (data) => ({ ok: true, status: 200, json: async () => ({ success: true, data }) });
const fail = (status, code, message) => ({ ok: false, status, json: async () => ({ success: false, message, error: { code } }) });
const admin = { id: '1', name: 'Platform Administrator', email: 'admin@dokankhata.com' };

const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const submit = () => fireEvent.click(screen.getByRole('button', { name: /ঢুকুন/ }));

beforeEach(() => {
  cleanup();
  localStorage.clear();
  configure({ baseUrl: 'http://api.test/v1' });
  vi.restoreAllMocks();
});

describe('login screen (ui-reference screen 1)', () => {
  it('starts on the login when nobody is logged in', () => {
    render(<App />);
    expect(screen.getByText('শুধু প্ল্যাটফর্ম অ্যাডমিনের জন্য', { exact: false })).toBeTruthy();
    expect(screen.queryByText('বের হন (Log out)')).toBeNull();
  });

  it('empty fields show a message under each field and send nothing', () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    render(<App />);
    submit();
    expect(screen.getByText(/ইমেইল দিন/)).toBeTruthy();
    expect(screen.getByText(/পাসওয়ার্ড দিন/)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('a good login opens the shell and shows the admin email; the tokens are kept', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => (
      String(url).includes('/login') ? ok({ access_token: 'A', refresh_token: 'R', platform_admin: admin }) : ok([])
    ));
    render(<App />);
    type('Email', 'admin@dokankhata.com');
    type('Password', 'secret-pass-1');
    submit();
    await waitFor(() => expect(screen.getByText('বের হন (Log out)')).toBeTruthy());
    expect(screen.getAllByText(/admin@dokankhata.com/).length).toBeGreaterThan(0);
    expect(session.get()).toMatchObject({ access: 'A', refresh: 'R' });
  });

  it('a wrong password shows "ইমেইল বা পাসওয়ার্ড ভুল" under the form and stays on the login', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(fail(401, 'INVALID_CREDENTIALS', 'ইমেইল বা পাসওয়ার্ড ভুল'));
    render(<App />);
    type('Email', 'admin@dokankhata.com');
    type('Password', 'wrong-pass-1');
    submit();
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('ইমেইল বা পাসওয়ার্ড ভুল'));
    expect(screen.queryByText('বের হন (Log out)')).toBeNull();
  });

  it('a short password (backend answers 400) shows the same message, not a technical one', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(fail(400, 'VALIDATION_FAILED', 'যাচাইকরণ ব্যর্থ'));
    render(<App />);
    type('Email', 'admin@dokankhata.com');
    type('Password', 'short');
    submit();
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('ইমেইল বা পাসওয়ার্ড ভুল'));
  });

  it('when the server cannot be reached the login says so', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('failed'));
    render(<App />);
    type('Email', 'admin@dokankhata.com');
    type('Password', 'secret-pass-1');
    submit();
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('সার্ভারে যুক্ত হওয়া যাচ্ছে না'));
  });
});

describe('session', () => {
  it('a saved login survives a reload (no login screen)', () => {
    session.set({ access: 'A', refresh: 'R', admin });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(ok([]));
    render(<App />);
    expect(screen.getByText('বের হন (Log out)')).toBeTruthy();
  });

  it('log out clears the saved login and returns to the login screen without a banner', async () => {
    session.set({ access: 'A', refresh: 'R', admin });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(ok(null));
    render(<App />);
    fireEvent.click(screen.getByText('বের হন (Log out)'));
    await waitFor(() => expect(screen.getByRole('button', { name: /ঢুকুন/ })).toBeTruthy());
    expect(session.get()).toBeNull();
    expect(screen.queryByText(/লগইনের মেয়াদ শেষ/)).toBeNull();
  });

  it('when the session expires (refresh fails) the login opens with the "session expired" banner', async () => {
    session.set({ access: 'old', refresh: 'R', admin });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(fail(401, null, 'আবার লগইন করুন'));
    render(<App />);
    expect(screen.getByText('বের হন (Log out)')).toBeTruthy();
    await request('/platform-admin/shops').catch(() => null); // any screen's first call
    await waitFor(() => expect(screen.getByText(/লগইনের মেয়াদ শেষ/)).toBeTruthy());
    expect(screen.getByRole('button', { name: /ঢুকুন/ })).toBeTruthy();
    expect(session.get()).toBeNull();
  });
});
