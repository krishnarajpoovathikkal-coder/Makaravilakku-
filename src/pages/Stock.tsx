import { useState, type FormEvent } from 'react';
import { Minus } from 'lucide-react';
import { useAction, useApp } from '../context/app';
import { itemLabel, materials, type MaterialRow } from '../domain/calc';
import { fmtDate, num, qty } from '../domain/format';
import { randomId } from '../data/store';
import { Card, Empty, Field, Modal, Page, Pager, Progress, ReasonDialog, Table } from '../components/ui';

function UseForm({ rows, onClose }: { rows: MaterialRow[]; onClose(): void }) {
  const { api, activeMembers, member, today } = useApp();
  const { busy, run } = useAction();
  const [id] = useState(randomId);
  const available = rows.filter((r) => r.balance > 0);
  const [f, setF] = useState({ key: available[0]?.key ?? '', quantity: '', date: today, purpose: '', usedBy: member!.id });
  const item = available.find((r) => r.key === f.key);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!item) return;
    run(() => api.addUsage({ date: f.date, category: item.category, itemName: item.itemName, unit: item.unit, quantity: Number(f.quantity), purpose: f.purpose, usedBy: f.usedBy }, id), 'ഉപയോഗം രേഖപ്പെടുത്തി ✓', onClose);
  };
  return (
    <Modal title="സാധനം ഉപയോഗം / വിതരണം" onClose={onClose}>
      {!available.length ? <p>സ്റ്റോക്കിൽ സാധനങ്ങളൊന്നുമില്ല.</p> : (
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          <Field label="സാധനം *" wide><select className="input" value={f.key} onChange={set('key')}>{available.map((r) => <option key={r.key} value={r.key}>{r.label} (ബാക്കി {num(r.balance)} {r.unit})</option>)}</select></Field>
          <Field label={`അളവ് (${item?.unit}) *`}><input type="number" inputMode="decimal" step="any" min="0.001" max={item?.balance} className="input" required value={f.quantity} onChange={set('quantity')} /></Field>
          <Field label="തീയതി *"><input type="date" className="input" required max={today} value={f.date} onChange={set('date')} /></Field>
          <Field label="ആവശ്യം (Purpose) *" wide><input className="input" required value={f.purpose} onChange={set('purpose')} /></Field>
          <Field label="അംഗം *" wide><select className="input" value={f.usedBy} onChange={set('usedBy')}>{activeMembers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
          <button className="btn-primary sm:col-span-2" disabled={busy}>സേവ് ചെയ്യുക</button>
        </form>
      )}
    </Modal>
  );
}

export default function StockPage() {
  const { api, data, memberName, canEdit } = useApp();
  const { busy, run } = useAction();
  const [using, setUsing] = useState(false);
  const [cancel, setCancel] = useState('');
  const rows = materials(data.offerings, data.offering_receipts, data.material_usage);
  return (
    <Page title="സാധനങ്ങളുടെ സ്റ്റോക്ക്" actions={<button className="btn-primary" onClick={() => setUsing(true)}><Minus size={16} /> ഉപയോഗം ചേർക്കുക</button>}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((r) => (
          <Card key={r.key} title={r.label}>
            <div className="text-3xl font-bold text-forest-900">{qty(r.balance, r.unit)}</div>
            <p className="mb-2 text-sm text-stone-600">ലഭിച്ചത് {num(r.received)} − ഉപയോഗിച്ചത് {num(r.used)}<br />വാഗ്ദാനം {num(r.pledged)} · ബാക്കി കിട്ടാൻ {num(r.pending)}</p>
            <Progress value={r.received} max={r.pledged} />
          </Card>
        ))}
      </div>
      <h2 className="font-bold text-forest-800">ഉപയോഗ രജിസ്റ്റർ</h2>
      {data.material_usage.length ? (
        <Pager items={data.material_usage}>{(p) => <Table head={['തീയതി', 'സാധനം', 'അളവ്', 'ആവശ്യം', 'അംഗം', 'രേഖപ്പെടുത്തിയത്', 'സ്ഥിതി']}
          rows={p.map((u) => [fmtDate(u.date), itemLabel(u.category, u.itemName), qty(u.quantity, u.unit), u.purpose, memberName(u.usedBy), u.createdByName,
            u.status !== 'ACTIVE' ? `റദ്ദാക്കി: ${u.cancelReason}` : canEdit(u) ? <button key="c" className="text-red-700 underline" onClick={() => setCancel(u.id)}>റദ്ദാക്കുക</button> : '✓'])} />}</Pager>
      ) : <Empty />}
      {using && <UseForm rows={rows} onClose={() => setUsing(false)} />}
      {cancel && <ReasonDialog title="ഉപയോഗം റദ്ദാക്കുക" note="തിരുത്താൻ: റദ്ദാക്കി ശരിയായത് വീണ്ടും ചേർക്കുക." busy={busy} onClose={() => setCancel('')}
        onConfirm={(r) => run(() => api.cancelUsage(cancel, r), 'റദ്ദാക്കി', () => setCancel(''))} />}
    </Page>
  );
}
