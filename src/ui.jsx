import React, { useEffect } from 'react';

// Dialog from ui-reference.html: centred card on wide screens, bottom sheet on narrow ones (CSS decides).
export function Dialog({ title, children, onClose, busy }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, busy]);
  return (
    <div className="dim" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="dialog" role="dialog" aria-modal="true">
        <div className="grab" />
        {title && <h3>{title}</h3>}
        {children}
      </div>
    </div>
  );
}

// Status tag of a shop: চালু / সেটআপ বাকি / বন্ধ
export const isPending = (shop) => shop.status === 'active' && !shop.setup_file_downloaded_at;
export const statusOf = (shop) => (shop.status === 'suspended' ? 'suspended' : isPending(shop) ? 'pending' : 'active');
export function StatusTag({ shop }) {
  const s = statusOf(shop);
  if (s === 'suspended') return <span className="tag t-off">বন্ধ (Suspended)</span>;
  if (s === 'pending') return <span className="tag t-pending">সেটআপ বাকি (Setup pending)</span>;
  return <span className="tag t-on">চালু (Active)</span>;
}

export const firstOwner = (shop) => (shop.owners || []).find((o) => o.active) || (shop.owners || [])[0] || null;
