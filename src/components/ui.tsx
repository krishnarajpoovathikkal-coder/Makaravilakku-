import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { X } from 'lucide-react';
import type { OfferingStatus } from '../types';
import { STATUS_LABEL } from '../domain/constants';

export const Page = ({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) => (
  <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h1 className="text-2xl font-bold text-forest-900">{title}</h1>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
    {children}
  </div>
);

export const Card = ({ title, children, className = '' }: { title?: string; children: ReactNode; className?: string }) => (
  <section className={`card ${className}`}>
    {title && <h2 className="mb-3 font-bold text-forest-800">{title}</h2>}
    {children}
  </section>
);

export const Stat = ({ label, value, sub, tone = '' }: { label: string; value: ReactNode; sub?: ReactNode; tone?: string }) => (
  <div className="card">
    <div className="text-sm text-stone-600">{label}</div>
    <div className={`text-2xl font-bold break-words ${tone || 'text-forest-900'}`}>{value}</div>
    {sub && <div className="text-xs text-stone-500">{sub}</div>}
  </div>
);

export const Progress = ({ value, max }: { value: number; max: number }) => {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="h-2.5 overflow-hidden rounded-full bg-cream-200">
      <div className="h-full rounded-full bg-gradient-to-r from-forest-600 to-gold-500" style={{ width: `${pct}%` }} />
    </div>
  );
};

const BADGE: Record<OfferingStatus, string> = {
  PENDING: 'bg-amber-100 text-amber-900',
  PARTIAL: 'bg-sky-100 text-sky-900',
  RECEIVED: 'bg-emerald-100 text-emerald-900',
  CANCELLED: 'bg-stone-200 text-stone-600',
};
export const Badge = ({ status }: { status: OfferingStatus }) => <span className={`badge ${BADGE[status]}`}>{STATUS_LABEL[status]}</span>;

export const Empty = ({ children = 'രേഖകളൊന്നുമില്ല' }: { children?: ReactNode }) => <div className="card py-10 text-center text-stone-500">{children}</div>;

export const Field = ({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) => (
  <label className={`block ${wide ? 'sm:col-span-2' : ''}`}>
    <span className="mb-1 block text-sm font-bold text-forest-900">{label}</span>
    {children}
  </label>
);

export function Modal({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', esc); document.body.style.overflow = ''; };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
      <div role="dialog" aria-modal="true" aria-label={title} className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-4 sm:rounded-2xl">
        <div className="mb-3 flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold text-forest-900">{title}</h2>
          <button type="button" onClick={onClose} aria-label="അടയ്ക്കുക" className="rounded-lg p-1 hover:bg-cream-200"><X /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Confirmation dialog that requires a written reason (for cancellations and reversals). */
export function ReasonDialog({ title, note, busy, onConfirm, onClose }: { title: string; note?: string; busy: boolean; onConfirm(reason: string): void; onClose(): void }) {
  const [reason, setReason] = useState('');
  const submit = (e: FormEvent) => { e.preventDefault(); onConfirm(reason); };
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        {note && <p className="text-sm text-stone-600">{note}</p>}
        <Field label="കാരണം (Reason) *"><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} required autoFocus /></Field>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-outline" onClick={onClose}>വേണ്ട</button>
          <button className="btn-danger" disabled={busy}>സ്ഥിരീകരിക്കുക</button>
        </div>
      </form>
    </Modal>
  );
}

export function Pager<T>({ items, size = 20, children }: { items: T[]; size?: number; children(page: T[]): ReactNode }) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(page, pages - 1);
  return (
    <>
      {children(items.slice(current * size, (current + 1) * size))}
      {pages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <button className="btn-outline" disabled={current === 0} onClick={() => setPage(current - 1)}>‹ മുമ്പ്</button>
          <span className="text-sm">{current + 1} / {pages} ({items.length})</span>
          <button className="btn-outline" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>അടുത്തത് ›</button>
        </div>
      )}
    </>
  );
}

export function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-cream-300 bg-white">
      <table className="w-full min-w-max text-left text-sm">
        <thead className="bg-forest-800 text-cream-50">
          <tr>{head.map((h) => <th key={h} className="px-3 py-2 font-bold">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-cream-200 even:bg-cream-50">
              {r.map((c, j) => <td key={j} className="px-3 py-2 align-top">{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
