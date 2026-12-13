// Bangla digits, phone and date text the way ui-reference.html shows them.
const BN = '০১২৩৪৫৬৭৮৯';
export const bn = (v) => String(v).replace(/[0-9]/g, (d) => BN[d]);
export const toEn = (s) => String(s ?? '').replace(/[০-৯]/g, (c) => String(BN.indexOf(c)));
export const digitsOnly = (s) => toEn(s).replace(/\D/g, '');

// 01711000000 -> ০১৭১১-০০০০০০
export function phoneText(phone) {
  const d = digitsOnly(phone);
  return bn(d.length === 11 ? d.slice(0, 5) + '-' + d.slice(5) : d);
}

// 2026-12-10T10:00:00Z -> ১০/১২/২০২৬ (business day in Bangladesh)
export function dateText(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', day: '2-digit', month: '2-digit', year: 'numeric' }).formatToParts(d);
  const get = (t) => parts.find((p) => p.type === t).value;
  return bn(get('day') + '/' + get('month') + '/' + get('year'));
}

// 2026-12-10T10:10:00Z -> ১০/১২ ১৬:১০ (Bangladesh time, 24-hour so it is never ambiguous)
export function dayTimeText(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d);
  const get = (t) => parts.find((p) => p.type === t).value;
  return bn(get('day') + '/' + get('month') + ' ' + get('hour') + ':' + get('minute'));
}

// Today's date in Bangladesh as YYYY-MM-DD (the backend's business_date)
export function todayDhaka() {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', day: '2-digit', month: '2-digit', year: 'numeric' }).formatToParts(new Date());
  const get = (t) => parts.find((p) => p.type === t).value;
  return get('year') + '-' + get('month') + '-' + get('day');
}

// 1470427 -> ১.৪ MB
export function sizeText(bytes) {
  const n = Number(bytes) || 0;
  return n >= 1048576 ? bn((n / 1048576).toFixed(1)) + ' MB' : bn(Math.max(1, Math.round(n / 1024))) + ' KB';
}
