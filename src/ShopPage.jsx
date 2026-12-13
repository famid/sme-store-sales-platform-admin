import React, { useCallback, useEffect, useState } from 'react';
import Layout from './Layout.jsx';
import { api, ApiError } from './api.js';
import { bn, dateText, phoneText, toEn } from './format.js';
import { FEATURE_GROUPS, FEATURE_KEYS, FEATURES } from './features.js';
import { go } from './router.js';
import { takeFlash } from './notify.js';
import { Dialog, firstOwner, StatusTag } from './ui.jsx';
import DataTab from './DataTab.jsx';

const GENERIC = 'কিছু একটা ভুল হয়েছে (Something went wrong)';
const textOf = (e) => (e instanceof ApiError ? e.message : GENERIC);
const flagsFrom = (disabled) => Object.fromEntries(FEATURE_KEYS.map((k) => [k, !disabled.includes(k)]));
const PARENT = Object.fromEntries(FEATURES.filter((f) => f.parent).map((f) => [f.key, f.parent]));
const CHILDREN = FEATURES.filter((f) => f.parent);

function Switch({ on, locked, disabled, label, onToggle }) {
  const flip = () => { if (!locked && !disabled) onToggle(); };
  return (
    <span
      role="switch" aria-checked={on} aria-label={label} aria-disabled={locked || disabled || undefined} tabIndex={locked || disabled ? -1 : 0}
      className={'tg' + (on ? '' : ' off') + (locked ? ' lock' : '') + (disabled ? ' dis' : '')}
      onClick={flip} onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); } }}
    />
  );
}

function SuspendDialog({ shop, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!reason.trim()) { setErr('কারণ লিখুন (Enter the reason)'); return; }
    setBusy(true);
    try {
      onDone(await api.post(`/platform-admin/shops/${shop.id}/suspend`, { reason: reason.trim() }));
    } catch (e) {
      if (e instanceof ApiError && e.code === 'SESSION_EXPIRED') return;
      setErr(textOf(e));
      setBusy(false);
    }
  };
  return (
    <Dialog title={<>দোকান বন্ধ করবেন? <span className="en">(Suspend shop?)</span></>} onClose={onClose} busy={busy}>
      <div className="mt" style={{ fontSize: 13.5 }}>
        {shop.name} শুধু দেখতে পারবে — নতুন বিক্রি বা কোনো কিছু বদলাতে পারবে না। পরে আবার চালু করা যাবে।<br />
        <span className="en">(Read-only: can view, cannot create or change anything. Can be reactivated.)</span>
      </div>
      <div className="field">
        <label className="lbl" htmlFor="reason">কারণ * <span className="en">(Reason)</span></label>
        <div className={'in' + (err ? ' err' : '')}><input id="reason" autoFocus maxLength={500} value={reason} onChange={(e) => { setReason(e.target.value); setErr(''); }} placeholder="যেমন: বিল দেয়নি" /></div>
        {err && <span className="err-text" role="alert">{err}</span>}
      </div>
      <div className="row-btns">
        <button className="btn2" disabled={busy} onClick={onClose}>বাতিল <span className="en">(Cancel)</span></button>
        <button className="btn2 btn-danger" disabled={busy} onClick={submit}>বন্ধ করুন <span className="en">(Suspend)</span></button>
      </div>
    </Dialog>
  );
}

function PinDialog({ shop, onClose, onDone }) {
  const owner = firstOwner(shop);
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const value = toEn(pin).trim();
    if (!/^\d{4}$/.test(value)) { setErr('৪ সংখ্যার পিন দিন (4-digit PIN)'); return; }
    if (!owner) { setErr('মালিক পাওয়া যায়নি (Owner not found)'); return; }
    setBusy(true);
    try {
      await api.post(`/platform-admin/shops/${shop.id}/owners/${owner.id}/reset-pin`, { pin: value });
      onDone();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'SESSION_EXPIRED') return;
      setErr(textOf(e));
      setBusy(false);
    }
  };
  return (
    <Dialog title={<>মালিকের পিন রিসেট <span className="en">(Reset owner PIN)</span></>} onClose={onClose} busy={busy}>
      <div className="banner warn" style={{ margin: 0 }}>আগে মালিকের নম্বরে ফোন করে নিশ্চিত হন{owner ? ` · ${phoneText(owner.phone)}` : ''}</div>
      <div className="field">
        <label className="lbl" htmlFor="newpin">নতুন অস্থায়ী পিন — ৪ সংখ্যা * <span className="en">(Temporary PIN)</span></label>
        <div className={'in' + (err ? ' err' : '')}><input id="newpin" autoFocus inputMode="numeric" autoComplete="off" maxLength={8} value={pin} onChange={(e) => { setPin(e.target.value); setErr(''); }} /></div>
        {err ? <span className="err-text" role="alert">{err}</span> : <span className="mt">পরের লগইনে মালিককে নিজের পিন দিতে হবে <span className="en">(Owner sets his own PIN at next login)</span></span>}
      </div>
      <div className="row-btns">
        <button className="btn2" disabled={busy} onClick={onClose}>বাতিল <span className="en">(Cancel)</span></button>
        <button className="btn" disabled={busy} onClick={submit}>রিসেট করুন <span className="en">(Reset)</span></button>
      </div>
    </Dialog>
  );
}

// Screens 5, 9, 10, 11, 12 of ui-reference.html (the data tab comes in the next steps).
export default function ShopPage({ id, admin, onLogout }) {
  const [shop, setShop] = useState(null);
  const [on, setOn] = useState(null);
  const [saved, setSaved] = useState(null);
  const [error, setError] = useState(null);
  const [missing, setMissing] = useState(false);
  const [flash, setFlash] = useState(() => takeFlash());
  const [tab, setTab] = useState('menus');
  const [dialog, setDialog] = useState(null);
  const [warnings, setWarnings] = useState([]);
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState(undefined); // import history of this shop (data tab)

  const load = useCallback(async () => {
    setError(null);
    try {
      const [list, features] = await Promise.all([api.get('/platform-admin/shops'), api.get(`/platform-admin/shops/${id}/features`)]);
      const found = Array.isArray(list) ? list.find((s) => s.id === id) : null;
      if (!found) { setMissing(true); return; }
      setShop(found);
      const flags = flagsFrom(features.disabled_features || []);
      setOn(flags);
      setSaved(flags);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'SESSION_EXPIRED') return;
      if (e instanceof ApiError && e.status === 404) { setMissing(true); return; }
      setError(textOf(e));
    }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const back = () => go('/');
  const retry = <button className="btn2" style={{ height: 32 }} onClick={load}>আবার চেষ্টা করুন <span className="en">(Retry)</span></button>;

  if (missing) {
    return (
      <Layout title="দোকান" admin={admin} onLogout={onLogout} onBack={back}>
        <div className="card" style={{ padding: '40px 20px', textAlign: 'center' }}>
          <div style={{ fontWeight: 600 }}>দোকান পাওয়া যায়নি</div>
          <div className="mt" style={{ margin: '4px 0 14px' }}>Shop not found</div>
          <button className="btn2" onClick={back}>‹ দোকানের তালিকা <span className="en">(Shops)</span></button>
        </div>
      </Layout>
    );
  }
  if (!shop || !on) {
    return (
      <Layout title="দোকান" admin={admin} onLogout={onLogout} onBack={back}
        banner={error && <div className="banner out" role="alert">⚠ {error}<span style={{ flex: 1 }} />{retry}</div>}>
        {!error && <div className="card mt" style={{ padding: 24, textAlign: 'center' }}>লোড হচ্ছে… <span className="en">(Loading)</span></div>}
      </Layout>
    );
  }

  const owner = firstOwner(shop);
  const ownerLine = owner ? `${owner.name} · ${phoneText(owner.phone)}` : '';
  const suspended = shop.status === 'suspended';
  const dirty = FEATURE_KEYS.some((k) => on[k] !== saved[k]);
  const shownOn = (k) => on[k] && !(PARENT[k] && !on[PARENT[k]]);

  const toggle = (k) => setOn((cur) => {
    const next = { ...cur, [k]: !cur[k] };
    // turning a parent off turns its children off too (the child stays off until you turn it on)
    if (cur[k]) CHILDREN.filter((c) => c.parent === k).forEach((c) => { next[c.key] = false; });
    return next;
  });

  const save = async (confirm) => {
    if (!dirty && !confirm) { setFlash({ kind: 'warn', text: 'কোনো বদল নেই (Nothing to save)' }); return; }
    setBusy(true);
    setFlash(null);
    try {
      const res = await api.patch(`/platform-admin/shops/${id}/features`, { features: on, ...(confirm ? { confirm: true } : {}) });
      const flags = flagsFrom(res.disabled_features || []);
      setOn(flags); setSaved(flags);
      setShop((s) => ({ ...s, disabled_features: res.disabled_features || [] }));
      setDialog(null);
      setFlash({ kind: 'ok', text: '✓ মেনু রাখা হয়েছে (Menus saved)' });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'SESSION_EXPIRED') return;
      if (e instanceof ApiError && e.code === 'FEATURE_HAS_OPEN_WORK') {
        setWarnings((e.details && e.details.warnings) || []);
        setDialog('warn');
      } else {
        setDialog(null);
        setFlash({ kind: 'out', text: textOf(e) });
      }
    } finally {
      setBusy(false);
    }
  };

  const reactivate = async () => {
    setBusy(true);
    setFlash(null);
    try {
      const updated = await api.post(`/platform-admin/shops/${id}/reactivate`);
      setShop((s) => ({ ...s, ...updated }));
      setFlash({ kind: 'ok', text: '✓ দোকান আবার চালু হয়েছে (Shop reactivated)' });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'SESSION_EXPIRED') return;
      setFlash({ kind: 'out', text: textOf(e) });
    } finally {
      setBusy(false);
    }
  };

  const banners = (
    <>
      {error && <div className="banner out" role="alert">⚠ {error}<span style={{ flex: 1 }} />{retry}</div>}
      {flash && <div className={'banner ' + flash.kind} role={flash.kind === 'ok' ? 'status' : 'alert'}>{flash.text}</div>}
      {suspended && (
        <div className="banner out">
          ⏸ দোকান বন্ধ{shop.suspended_reason ? ` · কারণ: ${shop.suspended_reason}` : ''}{shop.suspended_at ? ` · ${dateText(shop.suspended_at)}` : ''} <span className="en">(Suspended — read-only)</span>
        </div>
      )}
    </>
  );

  const actions = suspended ? (
    <button className="btn" disabled={busy} onClick={reactivate}>আবার চালু করুন <span className="en">(Reactivate)</span></button>
  ) : (
    <>
      <button className="btn2" onClick={() => setDialog('pin')}>মালিকের পিন রিসেট <span className="en">(Reset owner PIN)</span></button>
      <button className="btn2 btn-danger" onClick={() => setDialog('suspend')}>দোকান বন্ধ করুন <span className="en">(Suspend)</span></button>
    </>
  );

  const sw = (f) => (
    <div key={f.key} className={'sw' + (f.parent ? ' child' : '')}>
      <span>
        {f.parent ? '↳ ' : ''}{f.bn} <span className="en">({f.en})</span>
        {f.hint && <> <span className="hint" title={f.hint}>i</span></>}
      </span>
      <Switch on={shownOn(f.key)} disabled={!!f.parent && !on[f.parent]} label={f.bn} onToggle={() => toggle(f.key)} />
    </div>
  );
  const group = (g) => (
    <React.Fragment key={g.key}>
      <div className="sw-group">{g.bn} <span className="en">({g.en})</span></div>
      {g.items.map(sw)}
    </React.Fragment>
  );

  return (
    <Layout
      title={shop.name} sub={ownerLine} admin={admin} onLogout={onLogout} onBack={back} banner={banners}
      right={<span className="ic" role="button" aria-label="More" onClick={() => setDialog('more')}>⋯</span>}
    >
      <div className="ph">
        <div>
          <div className="h1"><a className="back" href="#/">‹</a> {shop.name} <StatusTag shop={shop} /></div>
          <div className="sub">{owner ? `মালিক ${owner.name} · ${phoneText(owner.phone)}` : ''}</div>
        </div>
        <div className="ph-actions">{actions}</div>
      </div>
      <div className="tabs" role="tablist">
        <span role="tab" tabIndex={0} aria-selected={tab === 'menus'} className={tab === 'menus' ? 'on' : ''} onClick={() => setTab('menus')} onKeyDown={(e) => e.key === 'Enter' && setTab('menus')}>মেনু <span className="en">(Menus)</span></span>
        <span role="tab" tabIndex={0} aria-selected={tab === 'data'} className={tab === 'data' ? 'on' : ''} onClick={() => setTab('data')} onKeyDown={(e) => e.key === 'Enter' && setTab('data')}>ডেটা ও সেটআপ ফাইল <span className="en">(Data &amp; setup file)</span></span>
      </div>

      {tab === 'menus' ? (
        <>
          <div className="grid2" style={{ alignItems: 'start' }}>
            <div>
              <div className="card">
                <div className="sw-group">সবসময় চালু <span className="en">(Always on)</span></div>
                <div className="sw"><span>হোম, বিক্রি, মাল, মেমো, খাতা, সেটিংস, স্টাফ, ক্যাটাগরি</span><Switch on locked label="Always on" /></div>
                {group(FEATURE_GROUPS[0])}
              </div>
              <div className="wide-only" style={{ marginTop: 16 }}>
                <button className="btn" disabled={busy} onClick={() => save(false)}>রাখুন <span className="en">(Save)</span></button>
              </div>
            </div>
            <div className="card">{group(FEATURE_GROUPS[1])}</div>
          </div>
        </>
      ) : (
        <DataTab shop={shop} history={history} onHistory={setHistory} onDownloaded={(at) => setShop((s) => ({ ...s, setup_file_downloaded_at: at }))} />
      )}

      {(suspended || tab === 'menus') && (
        <div className="footbar">
          {suspended
            ? <button className="btn" disabled={busy} onClick={reactivate}>আবার চালু করুন <span className="en">(Reactivate)</span></button>
            : <button className="btn" disabled={busy} onClick={() => save(false)}>রাখুন <span className="en">(Save)</span></button>}
        </div>
      )}

      {dialog === 'suspend' && (
        <SuspendDialog shop={shop} onClose={() => setDialog(null)} onDone={(updated) => { setShop((s) => ({ ...s, ...updated })); setDialog(null); setFlash({ kind: 'ok', text: '✓ দোকান বন্ধ করা হয়েছে (Shop suspended)' }); }} />
      )}
      {dialog === 'pin' && (
        <PinDialog shop={shop} onClose={() => setDialog(null)} onDone={() => { setDialog(null); setFlash({ kind: 'ok', text: '✓ পিন রিসেট হয়েছে — নতুন পিন মালিককে নিজে জানান (PIN reset — tell the owner the new PIN yourself)' }); }} />
      )}
      {dialog === 'more' && (
        <Dialog title={<>আরো কাজ <span className="en">(More)</span></>} onClose={() => setDialog(null)}>
          <div className="card">
            <div className="up" role="button" tabIndex={0} onClick={() => setDialog('pin')}><span className="ui">🔑</span><div className="grow">মালিকের পিন রিসেট <span className="en">(Reset owner PIN)</span></div></div>
            {!suspended && (
              <div className="up" role="button" tabIndex={0} onClick={() => setDialog('suspend')}><span className="ui" style={{ background: 'var(--out-bg)', color: 'var(--out-strong)' }}>⏸</span><div className="grow" style={{ color: 'var(--out)' }}>দোকান বন্ধ করুন <span className="en">(Suspend shop)</span></div></div>
            )}
          </div>
        </Dialog>
      )}
      {dialog === 'warn' && (
        <Dialog title={<>কাজ বাকি আছে <span className="en">(Work still open)</span></>} onClose={() => setDialog(null)} busy={busy}>
          <div className="banner warn" style={{ margin: 0 }}>যে মেনু বন্ধ করছেন তাতে কাজ বাকি আছে <span className="en">(The menus you are turning off still have work)</span></div>
          <div>{warnings.map((w) => <div key={w} className="skip">{w}</div>)}</div>
          <div className="mt">বন্ধ করলে ডেটা মুছবে না — আবার চালু করলে সব ফিরে আসবে <span className="en">(Nothing is deleted — turn it on again and it all comes back)</span></div>
          <div className="row-btns">
            <button className="btn2" disabled={busy} onClick={() => setDialog(null)}>বাতিল <span className="en">(Cancel)</span></button>
            <button className="btn2 btn-danger" disabled={busy} onClick={() => save(true)}>তবুও বন্ধ করুন <span className="en">(Turn off anyway)</span></button>
          </div>
        </Dialog>
      )}
    </Layout>
  );
}
