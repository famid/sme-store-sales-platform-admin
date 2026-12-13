import React, { useRef, useState } from 'react';
import { api, ApiError } from './api.js';
import { bn, dateText, sizeText } from './format.js';
import { saveBlob } from './download.js';
import { Dialog } from './ui.jsx';

const GENERIC = 'কিছু একটা ভুল হয়েছে (Something went wrong)';
const PATH = '/platform-admin/app-releases';

// The APK box on the shop list: download the latest Android app, or upload a new one (all versions listed in the dialog).
export default function ApkBox({ releases, onChanged }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(null); // id of the file being downloaded
  const [message, setMessage] = useState('');
  const latest = releases && releases[0];

  const download = async (r) => {
    setMessage(''); setBusy(r.id);
    try {
      const { blob, filename } = await api.download(`${PATH}/${r.id}/download`);
      saveBlob(filename || `dokan-khata-${r.version_name}.apk`, blob);
    } catch (e) {
      if (!(e instanceof ApiError && e.code === 'SESSION_EXPIRED')) setMessage(e instanceof ApiError ? e.message : GENERIC);
    } finally { setBusy(null); }
  };

  return (
    <>
      {message && <div className="banner out" role="alert">{message}</div>}
      <div className="card" style={{ marginBottom: 14 }}>
        <div className="up">
          <span className="ui">▤</span>
          <div className="grow">
            <b style={{ fontWeight: 600 }}>দোকান খাতা অ্যাপ (APK)</b> <span className="en">(Android app)</span><br />
            <span className="mt">
              {releases === undefined ? 'লোড হচ্ছে…'
                : latest ? <>ভার্সন {latest.version_name} · {sizeText(latest.size_bytes)} · {dateText(latest.created_at)}</>
                  : <>এখনো কোনো APK দেওয়া হয়নি <span className="en">(No APK uploaded yet)</span></>}
            </span>
          </div>
          <div className="acts">
            <button className="btn2" disabled={!latest || !!busy} onClick={() => download(latest)}>
              {busy && latest && busy === latest.id ? 'নামছে…' : <>⤓ APK নামান <span className="en">(Download)</span></>}
            </button>
            <button className="btn2" onClick={() => setOpen(true)}>ভার্সন ও আপলোড <span className="en">(Upload)</span></button>
          </div>
        </div>
      </div>
      {open && <ApkDialog releases={releases || []} busy={busy} onDownload={download} onChanged={onChanged} onClose={() => setOpen(false)} />}
    </>
  );
}

function ApkDialog({ releases, busy, onDownload, onChanged, onClose }) {
  const [file, setFile] = useState(null);
  const [version, setVersion] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [sending, setSending] = useState(false);
  const input = useRef(null);

  const send = async () => {
    const e = {};
    if (!file || !/\.apk$/i.test(file.name)) e.file = 'APK ফাইল বাছুন (.apk) (Choose the .apk file)';
    if (!version.trim()) e.version = 'ভার্সন লিখুন (Enter the version)';
    setErrors(e); setError(''); setOk('');
    if (Object.keys(e).length) return;
    const form = new FormData();
    form.append('version_name', version.trim());
    if (notes.trim()) form.append('notes', notes.trim());
    form.append('file', file);
    setSending(true);
    try {
      await api.upload(PATH, form);
      setOk('✓ APK রাখা হয়েছে (Saved)');
      setFile(null); setVersion(''); setNotes('');
      await onChanged();
    } catch (x) {
      if (x instanceof ApiError && x.code === 'SESSION_EXPIRED') return;
      setError(x instanceof ApiError ? x.message : GENERIC);
    } finally { setSending(false); }
  };

  return (
    <Dialog title={<>অ্যাপ APK <span className="en">(Android app)</span></>} onClose={onClose} busy={sending}>
      <div className="mt" style={{ fontSize: 13.5 }}>
        নতুন ভার্সন বানিয়ে এখানে দিন — সবচেয়ে নতুনটাই “নামান” বাটনে আসবে। <span className="en">(The newest upload is the one the Download button gives.)</span>
      </div>
      {ok && <div className="banner ok" role="status" style={{ margin: 0 }}>{ok}</div>}
      {error && <div className="banner out" role="alert" style={{ margin: 0 }}>{error}</div>}
      <div className="field">
        <span className="lbl">APK ফাইল * <span className="en">(APK file)</span></span>
        <div className={'in' + (errors.file ? ' err' : '')} style={{ justifyContent: 'space-between' }}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{file ? `${file.name} · ${sizeText(file.size)}` : <span className="ph-text">কোনো ফাইল বাছা হয়নি</span>}</span>
          <button className="btn2" style={{ height: 30, fontSize: 12.5 }} disabled={sending} onClick={() => input.current && input.current.click()}>ফাইল বাছুন</button>
          <input ref={input} type="file" accept=".apk" hidden aria-label="APK file" onChange={(e) => { setFile((e.target.files && e.target.files[0]) || null); setErrors((x) => ({ ...x, file: undefined })); e.target.value = ''; }} />
        </div>
        {errors.file && <span className="err-text">{errors.file}</span>}
      </div>
      <div className="field">
        <label className="lbl" htmlFor="apk-version">ভার্সন * <span className="en">(Version, e.g. 0.1.0)</span></label>
        <div className={'in' + (errors.version ? ' err' : '')}><input id="apk-version" value={version} maxLength={30} onChange={(e) => { setVersion(e.target.value); setErrors((x) => ({ ...x, version: undefined })); }} placeholder="0.1.0" /></div>
        {errors.version && <span className="err-text">{errors.version}</span>}
      </div>
      <div className="field">
        <label className="lbl" htmlFor="apk-notes">নোট <span className="en">(Note, optional)</span></label>
        <div className="in"><input id="apk-notes" value={notes} maxLength={300} onChange={(e) => setNotes(e.target.value)} /></div>
      </div>
      <button className="btn btn-full" disabled={sending} onClick={send}>{sending ? 'পাঠানো হচ্ছে…' : <>আপলোড করুন <span className="en">(Upload)</span></>}</button>

      <div className="mt" style={{ fontWeight: 600, color: 'var(--ink)', marginTop: 4 }}>আগের ভার্সন <span className="en">(Versions)</span></div>
      <div style={{ maxHeight: 220, overflow: 'auto' }}>
        {!releases.length && <div className="skip mt">এখনো কিছু নেই <span className="en">(None yet)</span></div>}
        {releases.map((r) => (
          <div key={r.id} className="skip" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ flex: 1, minWidth: 0 }}>
              <b>{r.version_name}</b> · {sizeText(r.size_bytes)} · {dateText(r.created_at)}
              {r.notes && <><br /><span className="mt">{r.notes}</span></>}
            </span>
            <button className="btn2" style={{ height: 32 }} disabled={!!busy} onClick={() => onDownload(r)}>{busy === r.id ? 'নামছে…' : 'নামান'}</button>
          </div>
        ))}
      </div>
      <div className="row-btns"><button className="btn2" disabled={sending} onClick={onClose}>বন্ধ <span className="en">(Close)</span></button></div>
    </Dialog>
  );
}
