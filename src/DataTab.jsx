import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from './api.js';
import { bn, dayTimeText, digitsOnly, phoneText, todayDhaka } from './format.js';
import { menuCount, MENU_TOTAL } from './features.js';
import { saveTextFile } from './download.js';
import { chunk, downloadSkipped, downloadTemplate, IMPORT_TYPES, IMPORTS, importTotals, lastImports, readFile, toApiRows } from './importer.js';
import { Dialog, firstOwner } from './ui.jsx';

const GENERIC = 'কিছু একটা ভুল হয়েছে (Something went wrong)';
const MAX_LISTED = 20;

function ResultDialog({ result, onClose }) {
  const def = IMPORTS[result.type];
  const listed = result.skippedRows.slice(0, MAX_LISTED);
  return (
    <Dialog title={<>{def.title} {result.failed ? 'আনা শেষ হয়নি' : 'আনা হলো'} <span className="en">({def.en} {result.failed ? 'not finished' : 'imported'})</span></>} onClose={onClose}>
      {result.failed && (
        <div className="banner out" role="alert" style={{ margin: 0 }}>
          {result.failed.message} <span className="en">({bn(result.failed.done)}/{bn(result.failed.total)} ভাগ আনা হয়েছে · parts imported)</span>
        </div>
      )}
      <div>
        <div className="res-row"><span>নতুন <span className="en">(Added)</span></span><b style={{ color: 'var(--brand)' }}>{bn(result.added)}</b></div>
        <div className="res-row"><span>{def.updated} <span className="en">(Updated)</span></span><b>{bn(result.updated)}</b></div>
        <div className="res-row"><span>বাদ গেল <span className="en">(Skipped)</span></span><b style={{ color: 'var(--out)' }}>{bn(result.skipped)}</b></div>
      </div>
      {(result.newCategories > 0 || result.newLines > 0) && (
        <div className="mt">
          {result.newCategories > 0 && <>নতুন ক্যাটাগরি {bn(result.newCategories)} </>}
          {result.newLines > 0 && <>নতুন লাইন {bn(result.newLines)}</>}
        </div>
      )}
      {listed.length > 0 && (
        <>
          <div className="mt" style={{ fontWeight: 600, color: 'var(--ink)' }}>কেন বাদ গেল <span className="en">(Why skipped)</span></div>
          <div style={{ maxHeight: 220, overflow: 'auto' }}>
            {listed.map((r) => <div key={r.line} className="skip">লাইন {bn(r.line)} · {r.name || '(নাম নেই)'} — {r.reasons.join('; ')}</div>)}
            {result.skippedRows.length > MAX_LISTED && <div className="skip mt">… আরো {bn(result.skippedRows.length - MAX_LISTED)}টি — ফাইলে দেখুন <span className="en">(see the file)</span></div>}
          </div>
        </>
      )}
      {result.warnings.length > 0 && (
        <div className="mt">⚠ {bn(result.warnings.length)}টিতে সতর্কতা: {result.warnings[0]} <span className="en">(Warnings)</span></div>
      )}
      <div className="row-btns">
        {result.skippedRows.length > 0 && (
          <button className="btn2" onClick={() => downloadSkipped(result.type, result.skippedRows)}>বাদ যাওয়া লাইন নামান <span className="en">(Skipped rows)</span></button>
        )}
        <button className="btn" onClick={onClose}>ঠিক আছে <span className="en">(OK)</span></button>
      </div>
    </Dialog>
  );
}

// Screen 6 (step 1) and 7 of ui-reference.html: three Excel uploads and the result dialog.
export default function DataTab({ shop, history, onHistory, onDownloaded }) {
  const [update, setUpdate] = useState(false); // default: skip rows that already exist
  const [busy, setBusy] = useState(null); // { type, done, total }
  const [message, setMessage] = useState('');
  const [result, setResult] = useState(null);
  const [again, setAgain] = useState(false); // confirm before a second setup file
  const [made, setMade] = useState(null); // { name, text } of the file just made
  const [making, setMaking] = useState(false);
  const [copied, setCopied] = useState(false);
  const inputs = useRef({});
  const suspended = shop.status === 'suspended';

  const refresh = useCallback(async () => {
    try {
      const list = await api.get(`/platform-admin/shops/${shop.id}/imports`);
      onHistory(Array.isArray(list) ? list : []);
    } catch (e) {
      if (!(e instanceof ApiError && e.code === 'SESSION_EXPIRED')) onHistory(null);
    }
  }, [shop.id, onHistory]);
  useEffect(() => { refresh(); }, [refresh]);

  const upload = async (type, file) => {
    setMessage('');
    let parsed;
    try {
      parsed = await readFile(file, type);
    } catch (e) {
      setMessage('ফাইলটি পড়া যায়নি — .xlsx ফাইল দিন (Cannot read the file — use an .xlsx file)');
      return;
    }
    if (parsed.missingCols.length) { setMessage(`কলাম পাওয়া যায়নি: ${parsed.missingCols.join(', ')} (Columns not found)`); return; }
    if (!parsed.rows.length) { setMessage('ফাইলে কোনো সারি নেই (The file has no rows)'); return; }

    const rawByLine = Object.fromEntries(parsed.rows.map((r) => [r.line, r]));
    const parts = chunk(toApiRows(type, parsed.rows));
    const total = { type, added: 0, updated: 0, skipped: 0, newCategories: 0, newLines: 0, skippedRows: [], warnings: [], failed: null };
    for (let i = 0; i < parts.length; i += 1) {
      setBusy({ type, done: i, total: parts.length });
      try {
        const res = await api.post(`/platform-admin/shops/${shop.id}/imports`, { type, dup_mode: update ? 'update' : 'skip', rows: parts[i], business_date: todayDhaka() });
        total.added += res.added; total.updated += res.updated; total.skipped += res.skipped;
        total.newCategories += res.new_categories; total.newLines += res.new_lines;
        (res.rows || []).forEach((r) => {
          const raw = rawByLine[r.row_no] || {};
          if (r.status === 'skipped') total.skippedRows.push({ line: r.row_no, name: raw.name, raw, reasons: r.reasons || [] });
          (r.warnings || []).forEach((w) => total.warnings.push(w));
        });
      } catch (e) {
        if (e instanceof ApiError && e.code === 'SESSION_EXPIRED') { setBusy(null); return; }
        total.failed = { message: e instanceof ApiError ? e.message : GENERIC, done: i, total: parts.length };
        break;
      }
    }
    setBusy(null);
    setResult(total);
    refresh();
  };

  const onFile = (type) => (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (file) upload(type, file);
  };

  const owner = firstOwner(shop);
  // .json, not .setup: WhatsApp and Android do not know a ".setup" file (no download button, no app to open it)
  const fileName = (owner ? digitsOnly(owner.phone) : 'shop-' + shop.id.slice(0, 8)) + '.json';

  const makeFile = async () => {
    setAgain(false);
    setMessage('');
    setMaking(true);
    try {
      const file = await api.post(`/platform-admin/shops/${shop.id}/setup-file`);
      saveTextFile(fileName, JSON.stringify(file));
      onDownloaded(new Date().toISOString());
      setCopied(false);
      setMade({ name: fileName });
    } catch (e) {
      if (!(e instanceof ApiError && e.code === 'SESSION_EXPIRED')) setMessage(e instanceof ApiError ? e.message : GENERIC);
    } finally {
      setMaking(false);
    }
  };
  const askDownload = () => (shop.setup_file_downloaded_at ? setAgain(true) : makeFile());

  const whatsapp = made ? [
    '১. দোকান খাতা APK',
    '২. ' + made.name,
    '৩. মালিকের নম্বর: ' + (owner ? phoneText(owner.phone) : '') + ' · পিন আলাদা করে জানান',
    '৪. APK ইনস্টল করুন, তারপর ফাইলটিতে চাপ দিয়ে “দোকান খাতা” অ্যাপ দিয়ে খুলুন',
  ] : [];
  const copyText = async () => {
    try { await navigator.clipboard.writeText(whatsapp.join('\n')); setCopied(true); } catch (e) { setMessage('কপি করা যায়নি (Could not copy)'); }
  };

  const totals = importTotals(history);
  const lines = lastImports(history);
  const lastText = (type) => {
    if (!history) return null;
    const h = lines[type];
    if (!h) return <>এখনো আনা হয়নি <span className="en">(Not imported yet)</span></>;
    const when = dayTimeText(h.created_at);
    if (!h.added && !h.updated) return <>শেষবার: কিছু আনা হয়নি · বাদ {bn(h.skipped)} · {when}</>;
    return <>শেষবার: {bn(h.added)}টি আনা হয়েছে{h.updated ? ` · বদল ${bn(h.updated)}` : ''} · {when}</>;
  };

  return (
    <>
      <div className="sec" style={{ marginTop: 0 }}>১. Excel থেকে ডেটা আনুন <span className="en">(Import from Excel)</span></div>
      {message && <div className="banner out" role="alert">{message}</div>}
      {suspended && <div className="banner warn">দোকান বন্ধ — আগে আবার চালু করুন, তারপর ডেটা আনুন <span className="en">(Shop is suspended — reactivate it first)</span></div>}
      <div className="card">
        {IMPORT_TYPES.map((type) => {
          const def = IMPORTS[type];
          const working = busy && busy.type === type;
          return (
            <div className="up" key={type}>
              <span className="ui">{def.icon}</span>
              <div className="grow"><b style={{ fontWeight: 600 }}>{def.title}</b> <span className="en">({def.en})</span><br /><span className="mt">{lastText(type)}</span></div>
              <div className="acts">
                <button className="btn2" disabled={!!busy} onClick={() => downloadTemplate(type)}>টেমপ্লেট <span className="en">(Template)</span></button>
                <button className="btn2" disabled={!!busy || suspended} onClick={() => inputs.current[type].click()}>
                  {working ? <>পাঠানো হচ্ছে… {bn(busy.done + 1)}/{bn(busy.total)}</> : <>ফাইল দিন <span className="en">(Upload)</span></>}
                </button>
                <input ref={(el) => { inputs.current[type] = el; }} type="file" accept=".xlsx,.xls,.csv" hidden aria-label={`Upload ${def.en}`} onChange={onFile(type)} />
              </div>
            </div>
          );
        })}
      </div>
      <label className="mt" style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, cursor: 'pointer' }}>
        <input type="checkbox" checked={update} disabled={!!busy} onChange={(e) => setUpdate(e.target.checked)} style={{ width: 18, height: 18, accentColor: 'var(--brand)' }} />
        <span>আগে থেকে থাকলে নতুন তথ্য দিয়ে বদলান <span className="en">(Update rows that already exist)</span></span>
        <span className="hint" title="Off (default): rows that already exist are skipped. On: products get the new পাইকারি / কমপক্ষে price; customers get the new phone, লাইন, address and limit; suppliers the new phone. Opening due and stock are never changed.">i</span>
      </label>
      <div className="sec">২. সেটআপ ফাইল <span className="en">(Setup file for the offline APK)</span>{' '}
        <span className="hint" title="Send this file with the APK on WhatsApp. The owner opens the app, picks the file, and his shop starts.">i</span>
      </div>
      <div className="card" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ fontSize: 14 }}>
            মাল {bn(totals.products)} · কাস্টমার {bn(totals.buyers)} · সাপ্লায়ার {bn(totals.suppliers)} · মেনু {bn(menuCount(shop.disabled_features))}/{bn(MENU_TOTAL)}
          </div>
          <div className="mt" style={{ marginTop: 3 }}>মালিক অ্যাপে এই ফাইল দিলে নিজের দোকান চালু হবে</div>
          <div className="mt">
            শেষ নামানো: {shop.setup_file_downloaded_at ? dayTimeText(shop.setup_file_downloaded_at) : <>এখনো হয়নি <span className="en">(Last download: never)</span></>}
          </div>
        </div>
        <button className="btn wide-only" disabled={suspended || making} onClick={askDownload}>
          {making ? 'অপেক্ষা করুন…' : <>⤓ সেটআপ ফাইল নামান <span className="en">(Download setup file)</span></>}
        </button>
      </div>
      {!suspended && (
        <div className="footbar">
          <button className="btn" disabled={making} onClick={askDownload}>⤓ সেটআপ ফাইল নামান <span className="en">(Download)</span></button>
        </div>
      )}
      {again && (
        <Dialog title={<>আবার নামাবেন? <span className="en">(Download again?)</span></>} onClose={() => setAgain(false)}>
          <div className="mt" style={{ fontSize: 13.5 }}>
            আগে একটি ফাইল নামানো হয়েছে। আবার নামালে নতুন ডিভাইস কোড লাগবে (একটি দোকানে সর্বোচ্চ ৭০২টি)। <br />
            <span className="en">(A file was already made. A new one uses up another device code — max 702 per shop.)</span>
          </div>
          <div className="row-btns">
            <button className="btn2" onClick={() => setAgain(false)}>বাতিল <span className="en">(Cancel)</span></button>
            <button className="btn" onClick={makeFile}>তবুও নামান <span className="en">(Download anyway)</span></button>
          </div>
        </Dialog>
      )}
      {made && (
        <Dialog onClose={() => setMade(null)}>
          <div className="banner ok" style={{ margin: 0 }}>✓ ফাইল নামানো হলো · {made.name}</div>
          <div className="mt" style={{ color: 'var(--ink)', fontSize: 14 }}>হোয়াটসঅ্যাপে মালিককে পাঠান <span className="en">(Send to the owner on WhatsApp)</span>:</div>
          <div className="card" style={{ padding: '10px 12px', fontSize: 13.5, lineHeight: 1.6 }}>
            {whatsapp.map((line, i) => <React.Fragment key={i}>{line}{i < whatsapp.length - 1 && <br />}</React.Fragment>)}
          </div>
          <div className="mt">ফাইলটি পাসওয়ার্ডের মতো — শুধু মালিককে পাঠান <span className="en">(Treat the file like a password — send it only to the owner)</span></div>
          <div className="row-btns">
            <button className="btn2" onClick={copyText}>{copied ? '✓ কপি হয়েছে' : <>লেখা কপি করুন <span className="en">(Copy text)</span></>}</button>
            <button className="btn" onClick={() => setMade(null)}>ঠিক আছে <span className="en">(OK)</span></button>
          </div>
        </Dialog>
      )}
      {result && <ResultDialog result={result} onClose={() => setResult(null)} />}
    </>
  );
}
