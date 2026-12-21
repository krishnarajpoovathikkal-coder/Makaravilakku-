import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, History, Pencil, Phone, XCircle } from 'lucide-react';
import type { Offering } from '../types';
import { useAction, useApp } from '../context/app';
import { filterOfferings, findDuplicates, isOverdue, itemLabel, pendingQty, type Filters } from '../domain/calc';
import { CATEGORIES } from '../domain/constants';
import { fmtDate, fmtDateTime, qty, round } from '../domain/format';
import { randomId } from '../data/store';
import { Badge, Empty, Field, Modal, Pager, ReasonDialog } from './ui';

function ReceiveForm({ o, onClose }: { o: Offering; onClose(): void }) {
  const { api, activeMembers, member, today } = useApp();
  const { busy, run } = useAction();
  const [id] = useState(randomId);
  const [f, setF] = useState({ quantity: String(pendingQty(o)), date: today, receivedBy: member!.id, notes: '' });
  const over = round(Number(f.quantity) - pendingQty(o));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (over > 0 && !confirm(`ബാക്കിയേക്കാൾ ${qty(over, o.unit)} കൂടുതലാണ്. രേഖപ്പെടുത്തണോ?`)) return;
    run(() => api.receive(o.id, { ...f, quantity: Number(f.quantity) }, id), 'രസീത് രേഖപ്പെടുത്തി ✓', onClose);
  };
  return (
    <Modal title={`ലഭിച്ചത് സ്ഥിരീകരിക്കുക – ${o.donorName}`} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <p className="rounded-lg bg-cream-100 p-3 text-sm sm:col-span-2">
          {itemLabel(o.category, o.itemName)} · വാഗ്ദാനം {qty(o.quantity, o.unit)} · ലഭിച്ചത് {qty(o.received, o.unit)} · <b>ബാക്കി {qty(pendingQty(o), o.unit)}</b>
        </p>
        <Field label={`ഇപ്പോൾ ലഭിച്ച അളവ് (${o.unit}) *`}>
          <input className="input" type="number" inputMode="decimal" step="any" min="0.001" required value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} />
        </Field>
        <Field label="ലഭിച്ച തീയതി *"><input className="input" type="date" required max={today} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label="സ്വീകരിച്ച അംഗം *" wide>
          <select className="input" value={f.receivedBy} onChange={(e) => setF({ ...f, receivedBy: e.target.value })}>
            {activeMembers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </Field>
        <Field label="കുറിപ്പ്" wide><input className="input" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        <button className="btn-primary sm:col-span-2" disabled={busy}>{busy ? 'സേവ് ചെയ്യുന്നു…' : 'സ്ഥിരീകരിക്കുക'}</button>
      </form>
    </Modal>
  );
}

function Details({ o, onClose }: { o: Offering; onClose(): void }) {
  const { api, data, memberName, canEdit } = useApp();
  const { busy, run } = useAction();
  const [reverse, setReverse] = useState('');
  const receipts = data.offering_receipts.filter((r) => r.offeringId === o.id);
  return (
    <Modal title={`രസീത് ചരിത്രം – ${o.donorName}`} onClose={onClose}>
      <div className="space-y-3 text-sm">
        <p>{itemLabel(o.category, o.itemName)} {qty(o.quantity, o.unit)} · വാഗ്ദാന തീയതി {fmtDate(o.pledgeDate)}<br />
          ചേർത്തത്: {o.createdByName}, {fmtDateTime(o.createdAt)}<br />അവസാനം മാറ്റിയത്: {o.updatedByName}, {fmtDateTime(o.updatedAt)}</p>
        {o.cancelReason && <p className="text-red-700">റദ്ദാക്കാൻ കാരണം: {o.cancelReason}</p>}
        {!receipts.length && <p className="text-stone-500">ഇതുവരെ ഒന്നും ലഭിച്ചിട്ടില്ല.</p>}
        {receipts.map((r) => (
          <div key={r.id} className={`rounded-lg border border-cream-300 p-3 ${r.status === 'REVERSED' ? 'opacity-60' : ''}`}>
            <div className="font-bold">{qty(r.quantity, r.unit)} · {fmtDate(r.date)}</div>
            <div>സ്വീകരിച്ചത്: {memberName(r.receivedBy)} · രേഖപ്പെടുത്തിയത്: {r.createdByName}</div>
            {r.notes && <div>{r.notes}</div>}
            {r.status === 'REVERSED'
              ? <div className="text-red-700">റിവേഴ്സ് ചെയ്തു ({r.updatedByName}): {r.reverseReason}</div>
              : canEdit(r) && <button className="mt-1 text-red-700 underline" onClick={() => setReverse(r.id)}>തെറ്റാണോ? റിവേഴ്സ് ചെയ്യുക</button>}
          </div>
        ))}
      </div>
      {reverse && (
        <ReasonDialog title="രസീത് റിവേഴ്സ് ചെയ്യുക" note="രേഖ മായ്ക്കില്ല; റിവേഴ്സ് ചെയ്തതായി അടയാളപ്പെടുത്തും." busy={busy} onClose={() => setReverse('')}
          onConfirm={(reason) => run(() => api.reverseReceipt(reverse, reason), 'റിവേഴ്സ് ചെയ്തു', () => setReverse(''))} />
      )}
    </Modal>
  );
}

export function OfferingCard({ o }: { o: Offering }) {
  const { api, data, memberName, today, settings, canEdit } = useApp();
  const { busy, run } = useAction();
  const [dialog, setDialog] = useState<'' | 'receive' | 'history' | 'cancel'>('');
  const open = o.status === 'PENDING' || o.status === 'PARTIAL';
  const duplicate = o.status !== 'CANCELLED' && findDuplicates(data.offerings, o, o.id).length > 0;
  return (
    <article className={`card space-y-2 ${o.status === 'CANCELLED' ? 'opacity-60' : ''}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-lg font-bold break-words">{o.donorName}</h3>
          <p className="text-sm text-stone-600">{o.address}</p>
          {o.mobile && <a href={`tel:${o.mobile}`} className="inline-flex items-center gap-1 text-sm text-forest-700 underline"><Phone size={14} />{o.mobile}</a>}
        </div>
        <Badge status={o.status} />
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="font-bold text-forest-800">{itemLabel(o.category, o.itemName)} – {qty(o.quantity, o.unit)}</span>
        {o.status === 'PARTIAL' && <span className="text-sm">ലഭിച്ചു {qty(o.received, o.unit)} · <b>ബാക്കി {qty(pendingQty(o), o.unit)}</b></span>}
      </div>
      <p className="text-xs text-stone-500">ചേർത്തത്: {o.createdByName} · ചുമതല: {memberName(o.memberId)} · പ്രതീക്ഷിക്കുന്നത്: {fmtDate(o.expectedDate)}
        {isOverdue(o, today, settings.deadline) && <span className="ml-1 font-bold text-red-700">· വൈകി (Overdue)</span>}</p>
      {o.notes && <p className="text-sm">{o.notes}</p>}
      {duplicate && <p className="text-xs text-amber-700">⚠ സമാനമായ മറ്റൊരു ഓഫർ ഉണ്ട് (same donor, item, quantity)</p>}
      <div className="flex flex-wrap gap-2 pt-1">
        {open && <button className="btn-primary grow" onClick={() => setDialog('receive')}><CheckCircle2 size={18} /> ലഭിച്ചു – MARK AS RECEIVED</button>}
        <button className="btn-outline" onClick={() => setDialog('history')}><History size={16} /> ചരിത്രം</button>
        {o.status !== 'CANCELLED' && canEdit(o) && <Link className="btn-outline" to={`/edit/${o.id}`}><Pencil size={16} /> തിരുത്തുക</Link>}
        {o.status === 'PENDING' && canEdit(o) && <button className="btn-outline text-red-700" onClick={() => setDialog('cancel')}><XCircle size={16} /> റദ്ദാക്കുക</button>}
      </div>
      {dialog === 'receive' && <ReceiveForm o={o} onClose={() => setDialog('')} />}
      {dialog === 'history' && <Details o={o} onClose={() => setDialog('')} />}
      {dialog === 'cancel' && <ReasonDialog title={`ഓഫർ റദ്ദാക്കുക – ${o.donorName}`} busy={busy} onClose={() => setDialog('')}
        onConfirm={(reason) => run(() => api.cancelOffering(o.id, reason), 'റദ്ദാക്കി', () => setDialog(''))} />}
    </article>
  );
}

export function FilterBar({ value, onChange, showStatus }: { value: Filters; onChange(f: Filters): void; showStatus?: boolean }) {
  const { data } = useApp();
  const set = (k: keyof Filters) => (e: { target: { value: string } }) => onChange({ ...value, [k]: e.target.value });
  return (
    <div className="card grid grid-cols-2 gap-2 lg:grid-cols-6">
      <input className="input col-span-2" placeholder="🔍 പേര്, വിലാസം, മൊബൈൽ, ഇനം, അംഗം" aria-label="തിരയുക" value={value.q ?? ''} onChange={set('q')} />
      {showStatus && (
        <select className="input" aria-label="Status" value={value.status ?? ''} onChange={set('status')}>
          <option value="">എല്ലാ status</option><option value="RECEIVED">ലഭിച്ചു</option><option value="PENDING">ബാക്കി</option>
          <option value="PARTIAL">ഭാഗികം</option><option value="CANCELLED">റദ്ദാക്കി</option>
        </select>
      )}
      <select className="input" aria-label="ഇനം" value={value.category ?? ''} onChange={set('category')}>
        <option value="">എല്ലാ ഇനങ്ങളും</option>
        {Object.entries(CATEGORIES).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}
      </select>
      <select className="input" aria-label="അംഗം" value={value.member ?? ''} onChange={set('member')}>
        <option value="">എല്ലാ അംഗങ്ങളും</option>
        {data.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>
      <label className="text-xs text-stone-600">മുതൽ<input type="date" className="input" value={value.from ?? ''} onChange={set('from')} /></label>
      <label className="text-xs text-stone-600">വരെ<input type="date" className="input" value={value.to ?? ''} onChange={set('to')} /></label>
    </div>
  );
}

export function OfferingList({ offerings, filters }: { offerings: Offering[]; filters: Filters }) {
  const { memberName } = useApp();
  const list = filterOfferings(offerings, filters, memberName);
  if (!list.length) return <Empty>ഓഫറുകളൊന്നും കണ്ടെത്തിയില്ല</Empty>;
  return (
    <Pager items={list} key={JSON.stringify(filters)}>
      {(page) => <div className="grid gap-3 lg:grid-cols-2">{page.map((o) => <OfferingCard key={o.id} o={o} />)}</div>}
    </Pager>
  );
}
