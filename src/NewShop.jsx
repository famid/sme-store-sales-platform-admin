import React, { useState } from 'react';
import Layout from './Layout.jsx';
import { api, ApiError } from './api.js';
import { digitsOnly, toEn } from './format.js';
import { FEATURE_KEYS } from './features.js';
import { go } from './router.js';
import { setFlash } from './notify.js';

// Screen 4 of ui-reference.html. Quick menu buttons = the starting feature switches.
const QUICK = [
  ['all', 'সব', 'All'],
  ['basic', 'শুধু মূল', 'Basic: বিক্রি, খাতা, মাল'],
  ['orders', 'মূল + অর্ডার', 'Basic + Orders'],
];
export const switchedOff = (quick) => (quick === 'all' ? [] : quick === 'basic' ? FEATURE_KEYS : FEATURE_KEYS.filter((k) => k !== 'orders'));

const VALID_PREFIXES = ['013', '014', '015', '016', '017', '018', '019'];
export function validate(f) {
  const e = {};
  if (!f.name.trim()) e.name = 'দোকানের নাম দিন (Enter the shop name)';
  else if (f.name.trim().length > 150) e.name = 'নাম খুব বড় — ১৫০ অক্ষরের মধ্যে (Max 150 characters)';
  if (!f.ownerName.trim()) e.ownerName = 'মালিকের নাম দিন (Enter the owner name)';
  else if (f.ownerName.trim().length > 100) e.ownerName = 'নাম খুব বড় — ১০০ অক্ষরের মধ্যে (Max 100 characters)';
  const phone = digitsOnly(f.phone);
  if (phone.length !== 11 || !VALID_PREFIXES.includes(phone.slice(0, 3))) e.phone = '১১ সংখ্যার মোবাইল নম্বর দিন (11-digit mobile number)';
  if (!/^\d{4}$/.test(toEn(f.pin).trim())) e.pin = '৪ সংখ্যার পিন দিন (4-digit PIN)';
  return e;
}

export default function NewShop({ admin, onLogout }) {
  const [f, setF] = useState({ name: '', ownerName: '', phone: '', pin: '' });
  const [quick, setQuick] = useState('all');
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const submit = async (e) => {
    if (e) e.preventDefault();
    const found = validate(f);
    setErrors(found);
    setError('');
    if (Object.keys(found).length) return;
    setBusy(true);
    let created;
    try {
      created = await api.post('/platform-admin/shops', {
        name: f.name.trim(),
        owner: { name: f.ownerName.trim(), phone: digitsOnly(f.phone), pin: toEn(f.pin).trim() },
      });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'SESSION_EXPIRED') return;
      setError(err instanceof ApiError ? err.message : 'কিছু একটা ভুল হয়েছে (Something went wrong)');
      setBusy(false);
      return;
    }
    // the starting menus: a second call (the backend creates every shop with all menus on)
    const off = switchedOff(quick);
    if (off.length) {
      try {
        await api.patch(`/platform-admin/shops/${created.id}/features`, { features: Object.fromEntries(off.map((k) => [k, false])) });
      } catch (err) {
        setFlash('warn', 'দোকান তৈরি হয়েছে, কিন্তু মেনু বসানো যায়নি — নিচে মেনু ঠিক করে রাখুন (Shop created, but the menus were not set — set them below)');
        go('/shops/' + created.id);
        return;
      }
    }
    setFlash('ok', '✓ দোকান তৈরি হয়েছে (Shop created)');
    go('/shops/' + created.id);
  };

  const field = (key, label, en, props = {}, note) => (
    <div className="field">
      <label className="lbl" htmlFor={'f-' + key}>{label} <span className="en">({en})</span></label>
      <div className={'in' + (errors[key] ? ' err' : '')}><input id={'f-' + key} value={f[key]} onChange={set(key)} {...props} /></div>
      {errors[key] ? <span className="err-text">{errors[key]}</span> : note}
    </div>
  );

  return (
    <Layout title="নতুন দোকান" titleEn="New shop" admin={admin} onLogout={onLogout} onBack={() => go('/')}>
      <div className="ph">
        <div>
          <div className="h1"><a className="back" href="#/">‹</a> নতুন দোকান <span className="en">(New shop)</span></div>
          <div className="sub">দোকান আর তার মালিক একসাথে তৈরি হবে <span className="en">(Shop and owner are created together)</span></div>
        </div>
      </div>
      <form className="card" style={{ padding: 18, maxWidth: 760 }} onSubmit={submit} noValidate>
        {error && <div className="banner out" role="alert">{error}</div>}
        <div className="sec" style={{ marginTop: 0 }}>দোকান <span className="en">(Shop)</span></div>
        <div className="grid2">{field('name', 'দোকানের নাম *', 'Shop name', { autoFocus: true, maxLength: 160 })}</div>
        <div className="sec">মালিক <span className="en">(Owner)</span></div>
        <div className="grid2">
          {field('ownerName', 'নাম *', 'Name', { maxLength: 110 })}
          {field('phone', 'মোবাইল *', 'Mobile', { inputMode: 'tel', autoComplete: 'off', placeholder: '01711-000000' })}
          {field('pin', 'পিন — ৪ সংখ্যা *', '4-digit PIN', { inputMode: 'numeric', autoComplete: 'off', maxLength: 8 },
            <span className="mt">মালিককে নিজে জানিয়ে দিন <span className="en">(Tell the owner yourself)</span></span>)}
        </div>
        <div className="sec">
          মেনু শুরুতে <span className="en">(Starting menus)</span>{' '}
          <span className="hint" title="Quick start. Each menu can be turned on/off later on the shop page.">i</span>
        </div>
        <div className="chips">
          {QUICK.map(([key, label, en]) => (
            <button type="button" key={key} className={'chip' + (quick === key ? ' on' : '')} aria-pressed={quick === key} onClick={() => setQuick(key)}>
              {label} <span className="en">({en})</span>
            </button>
          ))}
        </div>
        <div className="wide-only" style={{ display: 'flex', gap: 8, marginTop: 22 }}>
          <button className="btn" disabled={busy}>{busy ? 'অপেক্ষা করুন…' : <>দোকান তৈরি করুন <span className="en">(Create shop)</span></>}</button>
          <button type="button" className="btn2" disabled={busy} onClick={() => go('/')}>বাতিল <span className="en">(Cancel)</span></button>
        </div>
      </form>
      <div className="footbar">
        <button className="btn" disabled={busy} onClick={submit}>{busy ? 'অপেক্ষা করুন…' : <>দোকান তৈরি করুন <span className="en">(Create)</span></>}</button>
      </div>
    </Layout>
  );
}
