import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { useAction, useApp } from '../context/app';
import { goodsValue, sum } from '../domain/calc';
import { INCOME_TYPES } from '../domain/constants';
import { fmtDate, inr, num } from '../domain/format';
import { randomId } from '../data/store';
import { Empty, Field, Modal, Page, Pager, ReasonDialog, Stat, Table } from '../components/ui';

function IncomeForm({ onClose }: { onClose(): void }) {
  const { api, activeMembers, member, today } = useApp();
  const { busy, run } = useAction();
  const [id] = useState(randomId);
  const [f, setF] = useState({ date: today, type: INCOME_TYPES[0], description: '', amount: '', receivedBy: member!.id, donorName: '', reference: '', notes: '' });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(() => api.addIncome({ ...f, amount: Number(f.amount) }, id), 'വരവ് ചേർത്തു ✓', onClose);
  };
  return (
    <Modal title="വരവ് ചേർക്കുക" onClose={onClose}>
      <p className="mb-3 rounded-lg bg-amber-50 p-2 text-sm text-amber-900">ഓഫർ ചെയ്ത പണം ഇവിടെ ചേർക്കരുത് – ഓഫറിൽ "ലഭിച്ചു" അമർത്തുമ്പോൾ അത് തനിയെ വരവിൽ വരും.</p>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="തീയതി *"><input type="date" className="input" required max={today} value={f.date} onChange={set('date')} /></Field>
        <Field label="വരവ് ഇനം *"><select className="input" value={f.type} onChange={set('type')}>{INCOME_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
        <Field label="വിവരണം *" wide><input className="input" required value={f.description} onChange={set('description')} /></Field>
        <Field label="തുക (₹) *"><input type="number" inputMode="decimal" step="0.01" min="0.01" className="input" required value={f.amount} onChange={set('amount')} /></Field>
        <Field label="സ്വീകരിച്ചത് *"><select className="input" value={f.receivedBy} onChange={set('receivedBy')}>{activeMembers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
        <Field label="ദാതാവ്"><input className="input" value={f.donorName} onChange={set('donorName')} /></Field>
        <Field label="Reference number"><input className="input" value={f.reference} onChange={set('reference')} /></Field>
        <Field label="കുറിപ്പ്" wide><input className="input" value={f.notes} onChange={set('notes')} /></Field>
        <button className="btn-primary sm:col-span-2" disabled={busy}>സേവ് ചെയ്യുക</button>
      </form>
    </Modal>
  );
}

export default function IncomePage() {
  const { api, data, memberName, canEdit, settings } = useApp();
  const { busy, run } = useAction();
  const [adding, setAdding] = useState(false);
  const [reverse, setReverse] = useState('');
  const [f, setF] = useState({ q: '', from: '', to: '' });
  const list = data.income.filter((i) => (!f.from || i.date >= f.from) && (!f.to || i.date <= f.to) &&
    [i.description, i.donorName, i.type, i.reference, memberName(i.receivedBy)].join(' ').toLowerCase().includes(f.q.toLowerCase()));
  const goods = goodsValue(data.offerings, data.offering_receipts, settings, f.from, f.to);
  const cashTotal = sum(list.filter((i) => i.status === 'ACTIVE'), (i) => i.amount);
  return (
    <Page title="വരവ് (Income)" actions={<button className="btn-primary" onClick={() => setAdding(true)}><Plus size={16} /> വരവ് ചേർക്കുക</button>}>
      <div className="grid grid-cols-2 gap-3">
        <Stat label="പണം വരവ്" value={inr(cashTotal)} />
        <Stat label="സാധന വരവ് (തുകയായി)" value={inr(goods.value)} />
      </div>
      <Table head={['സാധനം', 'ലഭിച്ചത്', 'വില', 'തുക']}
        rows={goods.rows.map((r) => [r.label, `${num(r.quantity)} ${r.unit}`, r.rate ? `${inr(r.rate)} / ${r.rateLabel}` : 'ചേർത്തിട്ടില്ല', <b key="v">{inr(r.value)}</b>])} />
      <p className="text-xs text-stone-500">സാധന തുക ഇന്നത്തെ Settings വിലയിൽ കണക്കാക്കിയതാണ്; കൈയിലുള്ള പണത്തിൽ ചേർക്കില്ല. തീയതി filter ഇതിനും ബാധകം.</p>
      <div className="card grid grid-cols-2 gap-2 sm:grid-cols-4">
        <input className="input col-span-2" placeholder="🔍 തിരയുക" aria-label="തിരയുക" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        <input type="date" aria-label="മുതൽ" className="input" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} />
        <input type="date" aria-label="വരെ" className="input" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />
      </div>
      {list.length ? (
        <Pager items={list}>{(p) => <Table head={['തീയതി', 'വിവരണം', 'തുക', 'ഇനം', 'സ്വീകരിച്ചത്', 'Ref', 'രേഖ']}
          rows={p.map((i) => [
            fmtDate(i.date),
            <span key="d">{i.description}{i.notes && <small className="block text-stone-500">{i.notes}</small>}</span>,
            <b key="a" className={i.status === 'REVERSED' ? 'line-through opacity-50' : 'text-emerald-800'}>{inr(i.amount)}</b>,
            i.type, memberName(i.receivedBy), i.reference || '—',
            i.status === 'REVERSED' ? <span key="s" className="text-red-700">റിവേഴ്സ്: {i.reverseReason}</span>
              : i.offeringId ? <span key="s" className="text-stone-500">ഓഫർ രസീത്</span>
              : canEdit(i) ? <button key="s" className="text-red-700 underline" onClick={() => setReverse(i.id)}>റിവേഴ്സ്</button>
              : <span key="s" className="text-stone-500">{i.createdByName}</span>,
          ])} />}</Pager>
      ) : <Empty />}
      {adding && <IncomeForm onClose={() => setAdding(false)} />}
      {reverse && <ReasonDialog title="വരവ് റിവേഴ്സ് ചെയ്യുക" busy={busy} onClose={() => setReverse('')}
        onConfirm={(r) => run(() => api.reverseIncome(reverse, r), 'റിവേഴ്സ് ചെയ്തു', () => setReverse(''))} />}
    </Page>
  );
}
