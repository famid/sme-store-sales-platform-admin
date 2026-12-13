import React, { useState } from 'react';
import { login, ApiError } from './api.js';

const WRONG = 'ইমেইল বা পাসওয়ার্ড ভুল (Wrong email or password)';

// Screen 1 of ui-reference.html: email + password of the platform admin (from the backend .env).
export default function Login({ notice, onLoggedIn }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [missing, setMissing] = useState({});

  const submit = async (e) => {
    e.preventDefault();
    const gaps = { email: !email.trim(), password: !password };
    setMissing(gaps);
    if (gaps.email || gaps.password) { setError(''); return; }
    setBusy(true);
    setError('');
    try {
      const admin = await login(email.trim(), password);
      onLoggedIn(admin);
    } catch (err) {
      // 400 (bad email shape / short password) is shown like 401: no hint about which part is wrong
      if (err instanceof ApiError && (err.status === 401 || err.status === 400)) setError(WRONG);
      else setError(err instanceof ApiError ? err.message : 'কিছু একটা ভুল হয়েছে (Something went wrong)');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app">
      <div className="login">
        <form className="lbox" onSubmit={submit} noValidate>
          <div className="lhead">
            <div className="logo">খ</div>
            <div style={{ fontSize: 19, fontWeight: 700 }}>দোকান খাতা · প্ল্যাটফর্ম</div>
            <div className="mt">শুধু প্ল্যাটফর্ম অ্যাডমিনের জন্য <span className="en">(Platform admin only)</span></div>
          </div>
          {notice === 'expired' && (
            <div className="banner warn" role="alert" style={{ margin: 0 }}>
              লগইনের মেয়াদ শেষ — আবার ঢুকুন <span className="en">(Session expired — log in again)</span>
            </div>
          )}
          <label className="field">
            <span className="lbl">ইমেইল <span className="en">(Email)</span></span>
            <div className={'in' + (missing.email ? ' err' : '')}>
              <input type="email" autoComplete="username" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@dokankhata.com" aria-label="Email" />
            </div>
            {missing.email && <span className="err-text">ইমেইল দিন (Enter the email)</span>}
          </label>
          <label className="field">
            <span className="lbl">পাসওয়ার্ড <span className="en">(Password)</span></span>
            <div className={'in' + (missing.password ? ' err' : '')}>
              <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} aria-label="Password" />
            </div>
            {missing.password && <span className="err-text">পাসওয়ার্ড দিন (Enter the password)</span>}
          </label>
          <button className="btn btn-full" style={{ height: 46 }} disabled={busy}>
            {busy ? 'অপেক্ষা করুন…' : <>ঢুকুন <span className="en">(Log in)</span></>}
          </button>
          {error && <div className="err-text err-center" role="alert">{error}</div>}
        </form>
      </div>
    </div>
  );
}
