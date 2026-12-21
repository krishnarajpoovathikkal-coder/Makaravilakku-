/** Round to 3 decimals so repeated partial receipts never leave 0.0000001 pending. */
export const round = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000;

/** Today's date (YYYY-MM-DD) in India, whatever the phone's time zone is. */
export const today = (now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

export const fmtDate = (d: string) => (d ? d.split('-').reverse().join('-') : '—');

export const fmtDateTime = (ms: number) =>
  ms ? new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }).format(ms) : '—';

export const num = (n: number) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 }).format(n);
export const inr = (n: number) =>
  (n < 0 ? '-₹' : '₹') + new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(Math.abs(n));
export const qty = (n: number, unit: string) => (unit === 'INR' ? inr(n) : `${num(n)} ${unit}`);
