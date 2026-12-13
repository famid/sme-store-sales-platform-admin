import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Layout from './Layout.jsx';
import { api, ApiError } from './api.js';
import { bn, dateText, digitsOnly, phoneText, toEn } from './format.js';
import { menuCount, MENU_TOTAL } from './features.js';
import { go } from './router.js';
import ApkBox from './ApkBox.jsx';
import { firstOwner, isPending, StatusTag } from './ui.jsx';

const FILTERS = [
  ['all', 'সব', 'All'],
  ['active', 'চালু', 'Active'],
  ['suspended', 'বন্ধ', 'Suspended'],
  ['pending', 'সেটআপ বাকি', 'Setup pending'],
];

const owner = firstOwner;

const matches = (shop, query) => {
  const q = toEn(query).trim().toLowerCase();
  if (!q) return true;
  const o = owner(shop);
  const text = [shop.name, o && o.name].filter(Boolean).join(' ').toLowerCase();
  if (text.includes(q)) return true;
  const digits = digitsOnly(q);
  return digits.length > 0 && !!o && digitsOnly(o.phone).includes(digits);
};

const matchesFilter = (shop, filter) =>
  filter === 'all' || (filter === 'active' && shop.status === 'active') || (filter === 'suspended' && shop.status === 'suspended') || (filter === 'pending' && isPending(shop));

// Screens 2, 3 and 13 of ui-reference.html: table on wide screens, cards on narrow ones (same rows).
export default function ShopList({ admin, onLogout }) {
  const [shops, setShops] = useState(null);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [releases, setReleases] = useState(undefined); // the APK box (undefined = loading)

  const load = useCallback(async () => {
    setError(null);
    try {
      const list = await api.get('/platform-admin/shops');
      if (!Array.isArray(list)) throw new ApiError('সার্ভারের উত্তর বোঝা যায়নি (Unexpected answer)');
      setShops(list);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'SESSION_EXPIRED') return; // the app shows the login
      setError(e instanceof ApiError ? e.message : 'কিছু একটা ভুল হয়েছে (Something went wrong)');
    }
  }, []);
  const loadReleases = useCallback(async () => {
    try { const list = await api.get('/platform-admin/app-releases'); setReleases(Array.isArray(list) ? list : []); } catch (e) { setReleases([]); }
  }, []);
  useEffect(() => { load(); loadReleases(); }, [load, loadReleases]);

  const counts = useMemo(() => {
    const all = shops || [];
    return {
      total: all.length,
      active: all.filter((s) => s.status === 'active').length,
      suspended: all.filter((s) => s.status === 'suspended').length,
      pending: all.filter(isPending).length,
    };
  }, [shops]);
  const shown = useMemo(() => (shops || []).filter((s) => matchesFilter(s, filter) && matches(s, query)), [shops, filter, query]);

  const summary = `মোট ${bn(counts.total)}টি · চালু ${bn(counts.active)} · বন্ধ ${bn(counts.suspended)} · সেটআপ বাকি ${bn(counts.pending)}`;
  const mobileSub = shops ? `মোট ${bn(counts.total)} · চালু ${bn(counts.active)} · বন্ধ ${bn(counts.suspended)}` : undefined;

  const banner = error && (
    <div className="banner out" role="alert">
      ⚠ {error}
      <span style={{ flex: 1 }} />
      <button className="btn2" style={{ height: 32 }} onClick={load}>আবার চেষ্টা করুন <span className="en">(Retry)</span></button>
    </div>
  );

  let body;
  if (!shops) {
    body = !error && <div className="card mt" style={{ padding: 24, textAlign: 'center' }}>লোড হচ্ছে… <span className="en">(Loading)</span></div>;
  } else if (!shops.length) {
    body = (
      <div className="card" style={{ padding: '40px 20px', textAlign: 'center' }}>
        <div style={{ fontWeight: 600 }}>এখনো কোনো দোকান নেই</div>
        <div className="mt" style={{ margin: '4px 0 14px' }}>No shops yet — create the first one</div>
        <button className="btn" onClick={() => go('/new')}>＋ নতুন দোকান <span className="en">(New shop)</span></button>
      </div>
    );
  } else if (!shown.length) {
    body = (
      <div className="card" style={{ padding: '40px 20px', textAlign: 'center' }}>
        <div style={{ fontSize: 34 }}>⌕</div>
        <div style={{ fontWeight: 600, marginTop: 6 }}>
          {query.trim() ? `“${query.trim()}” নামে কোনো দোকান পাওয়া যায়নি` : 'এই তালিকায় কোনো দোকান নেই'}
        </div>
        <div className="mt" style={{ marginTop: 4 }}>
          {query.trim() ? 'No shop found — check the name or mobile number' : 'No shops in this filter'}
        </div>
      </div>
    );
  } else {
    body = (
      <div className="list card">
        <div className="list-head"><span>দোকান (Shop)</span><span>মালিক (Owner)</span><span>মেনু (Menus)</span><span>অবস্থা (Status)</span><span>তৈরি (Created)</span></div>
        {shown.map((shop) => {
          const o = owner(shop);
          return (
            <a key={shop.id} className="shop" href={'#/shops/' + shop.id}>
              <span className="c-name"><b>{shop.name}</b></span>
              <span className="c-owner">{o ? `${o.name} · ${phoneText(o.phone)}` : '—'}</span>
              <span className="c-menu"><span className="k">মেনু </span>{bn(menuCount(shop.disabled_features))} / {bn(MENU_TOTAL)}</span>
              <span className="c-status"><StatusTag shop={shop} /></span>
              <span className="c-date"><span className="k">তৈরি </span>{dateText(shop.created_at)}</span>
            </a>
          );
        })}
      </div>
    );
  }

  return (
    <Layout title="দোকান" titleEn="Shops" sub={mobileSub} admin={admin} onLogout={onLogout} banner={banner}>
      <div className="ph">
        <div>
          <div className="h1">দোকান <span className="en">(Shops)</span></div>
          {shops && <div className="sub">{summary}</div>}
        </div>
      </div>
      <ApkBox releases={releases} onChanged={loadReleases} />
      <div className="toolbar">
        <label className="search">
          ⌕
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="দোকান বা মালিকের নাম/নম্বর (Search)" aria-label="Search" />
        </label>
        <div className="chips">
          {FILTERS.map(([key, label, en]) => (
            <button key={key} className={'chip' + (filter === key ? ' on' : '')} aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {label} <span className="en">({en})</span>
            </button>
          ))}
        </div>
        <button className="btn" onClick={() => go('/new')}>＋ নতুন দোকান <span className="en">(New shop)</span></button>
      </div>
      {body}
      <a className="fab" href="#/new">＋ নতুন দোকান</a>
    </Layout>
  );
}
