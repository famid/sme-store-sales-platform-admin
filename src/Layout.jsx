import React from 'react';

// App shell from ui-reference.html: sidebar on wide screens, green top bar on narrow ones (CSS switches at 768px).
export default function Layout({ title, titleEn, sub, admin, onLogout, onBack, right, banner, children }) {
  return (
    <div className="app">
      <aside className="side">
        <div className="brand"><div className="logo">খ</div>প্ল্যাটফর্ম</div>
        <div className="nav on">▦ দোকান <span className="en">(Shops)</span></div>
        <div className="side-foot">
          {admin ? admin.email : ''}<br />
          <a href="#" onClick={(e) => { e.preventDefault(); if (onLogout) onLogout(); }}>বের হন (Log out)</a>
        </div>
      </aside>
      <div className="main">
        <div className="topbar">
          <span className="ic" onClick={onBack}>{onBack ? '‹' : '☰'}</span>
          <div className="t">{title} {titleEn && <span className="en" style={{ color: '#CFE6D8' }}>({titleEn})</span>}{sub && <small>{sub}</small>}</div>
          {right}
        </div>
        <div className="content">
          <div className="content-in">
            {banner}
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
