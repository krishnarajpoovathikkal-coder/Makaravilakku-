import { useEffect, useState, type FormEvent } from 'react';
import { Image as ImageIcon, Plus } from 'lucide-react';
import { useAction, useApp } from '../context/app';
import { backend } from '../data/backend';
import { RECEIPT_STORAGE } from '../config/env';
import { sum } from '../domain/calc';
import { EXPENSE_CATEGORIES } from '../domain/constants';
import { fmtDate, fmtDateTime, inr } from '../domain/format';
import { randomId } from '../data/store';
import { Empty, Field, Modal, Page, Pager, ReasonDialog, Stat } from '../components/ui';
import type { Expense } from '../types';

/** Shrinks phone photos before upload. */
async function compress(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const max = RECEIPT_STORAGE === 'firestore' ? 1100 : 1600;
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  let out = '';
  for (let q = 0.8; q > 0.3; q -= 0.1) {
    out = canvas.toDataURL('image/jpeg', q);
    if (out.length < 850_000) break;
  }
  return out;
}

function Bill({ imageRef }: { imageRef: string }) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => { backend!.billUrl(imageRef).then(setUrl, () => setFailed(true)); }, [imageRef]);
  if (failed) return <p className="text-sm text-red-700">ബിൽ ചിത്രം ലോഡ് ചെയ്യാൻ കഴിഞ്ഞില്ല</p>;
  return url ? <img src={url} alt="ബിൽ" className="max-h-[60dvh] w-full rounded-lg object-contain" /> : <p className="text-sm">ലോഡ് ചെയ്യുന്നു…</p>;
}

function ExpenseForm({ existing, onClose }: { existing?: Expense; onClose(): void }) {
  const { api, activeMembers, member, today, toast } = useApp();
  const { busy, run } = useAction();
  const [id] = useState(() => existing?.id ?? randomId());
  const [f, setF] = useState({
    date: existing?.date ?? today, category: existing?.category ?? EXPENSE_CATEGORIES[0], description: existing?.description ?? '',
    amount: existing ? String(existing.amount) : '', spentBy: existing?.spentBy ?? member!.id, imageRef: existing?.imageRef ?? '', notes: existing?.notes ?? '',
  });
  const [photo, setPhoto] = useState('');
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const imageRef = photo ? await backend!.uploadBill(photo) : f.imageRef;
      await api.saveExpense({ ...f, imageRef, amount: Number(f.amount) }, id, !!existing);
    }, 'ചെലവ് സേവ് ചെയ്തു ✓', onClose);
  };
  return (
    <Modal title={existing ? 'ചെലവ് തിരുത്തുക' : 'ചെലവ് ചേർക്കുക'} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="തീയതി *"><input type="date" className="input" required max={today} value={f.date} onChange={set('date')} /></Field>
        <Field label="ഇനം *"><select className="input" value={f.category} onChange={set('category')}>{EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="വിവരണം *" wide><input className="input" required value={f.description} onChange={set('description')} /></Field>
        <Field label="തുക (₹) *"><input type="number" inputMode="decimal" step="0.01" min="0.01" className="input" required value={f.amount} onChange={set('amount')} /></Field>
        <Field label="ചെലവാക്കിയ ആൾ *"><select className="input" value={f.spentBy} onChange={set('spentBy')}>{activeMembers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
        <p className="text-sm text-stone-600 sm:col-span-2">രേഖപ്പെടുത്തുന്നത്: <b>{member!.name}</b></p>
        <Field label="ബിൽ / രസീത് ചിത്രം" wide>
          <input type="file" accept="image/*" className="input" onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) compress(file).then(setPhoto, () => toast('ഈ ചിത്രം തുറക്കാൻ കഴിഞ്ഞില്ല', true));
          }} />
        </Field>
        {photo && <img src={photo} alt="പുതിയ ബിൽ" className="max-h-48 rounded-lg sm:col-span-2" />}
        <Field label="കുറിപ്പ്" wide><input className="input" value={f.notes} onChange={set('notes')} /></Field>
        <button className="btn-primary sm:col-span-2" disabled={busy}>{busy ? 'സേവ് ചെയ്യുന്നു…' : 'സേവ് ചെയ്യുക'}</button>
      </form>
    </Modal>
  );
}

export default function ExpensesPage() {
  const { api, data, memberName, canEdit } = useApp();
  const { busy, run } = useAction();
  const [form, setForm] = useState<{ existing?: Expense } | null>(null);
  const [view, setView] = useState('');
  const [cancel, setCancel] = useState('');
  const [f, setF] = useState({ from: '', to: '', person: '', category: '' });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const list = data.expenses.filter((e) => (!f.from || e.date >= f.from) && (!f.to || e.date <= f.to) &&
    (!f.person || e.spentBy === f.person) && (!f.category || e.category === f.category));
  const shown = data.expenses.find((e) => e.id === view);
  return (
    <Page title="ചെലവ് (Expenses)" actions={<button className="btn-primary" onClick={() => setForm({})}><Plus size={16} /> ചെലവ് ചേർക്കുക</button>}>
      <Stat label="ആകെ ചെലവ് (filter അനുസരിച്ച്)" value={inr(sum(list.filter((e) => e.status === 'ACTIVE'), (e) => e.amount))} />
      <div className="card grid grid-cols-2 gap-2 sm:grid-cols-4">
        <label className="text-xs">മുതൽ<input type="date" className="input" value={f.from} onChange={set('from')} /></label>
        <label className="text-xs">വരെ<input type="date" className="input" value={f.to} onChange={set('to')} /></label>
        <select className="input self-end" aria-label="ആൾ" value={f.person} onChange={set('person')}><option value="">എല്ലാ ആളുകളും</option>{data.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
        <select className="input self-end" aria-label="ഇനം" value={f.category} onChange={set('category')}><option value="">എല്ലാ ഇനങ്ങളും</option>{EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
      </div>
      {list.length ? (
        <Pager items={list}>{(p) => (
          <div className="grid gap-3 lg:grid-cols-2">
            {p.map((e) => (
              <button key={e.id} onClick={() => setView(e.id)} className={`card flex justify-between gap-3 text-left ${e.status === 'CANCELLED' ? 'opacity-50' : ''}`}>
                <span className="min-w-0">
                  <b className="block break-words">{e.description}</b>
                  <span className="text-sm text-stone-600">{e.category} · {fmtDate(e.date)} · {memberName(e.spentBy)}</span>
                  {e.status === 'CANCELLED' && <span className="block text-sm text-red-700">റദ്ദാക്കി: {e.cancelReason}</span>}
                </span>
                <span className="shrink-0 text-right"><b className={e.status === 'CANCELLED' ? 'line-through' : 'text-red-800'}>{inr(e.amount)}</b>{e.imageRef && <ImageIcon size={16} className="ml-auto" />}</span>
              </button>
            ))}
          </div>
        )}</Pager>
      ) : <Empty />}

      {shown && !form && (
        <Modal title={shown.description} onClose={() => setView('')}>
          <div className="space-y-3 text-sm">
            <p className="text-2xl font-bold">{inr(shown.amount)}</p>
            <p>{shown.category} · {fmtDate(shown.date)}<br />ചെലവാക്കിയത്: {memberName(shown.spentBy)}<br />രേഖപ്പെടുത്തിയത്: {shown.createdByName}, {fmtDateTime(shown.createdAt)}
              <br />അവസാനം മാറ്റിയത്: {shown.updatedByName}, {fmtDateTime(shown.updatedAt)}</p>
            {shown.notes && <p>{shown.notes}</p>}
            {shown.imageRef ? <Bill key={shown.imageRef} imageRef={shown.imageRef} /> : <p className="text-stone-500">ബിൽ ചിത്രം ഇല്ല</p>}
            <div>
              <b>Audit history</b>
              <ul className="mt-1 space-y-1">{data.activity_logs.filter((l) => l.recordId === shown.id).map((l) => <li key={l.id}>{fmtDateTime(l.at)} · {l.memberName} · {l.action}<br /><span className="text-stone-500 break-words">{l.summary}</span></li>)}</ul>
            </div>
            {shown.status === 'ACTIVE' && canEdit(shown) && (
              <div className="flex gap-2">
                <button className="btn-primary grow" onClick={() => setForm({ existing: shown })}>തിരുത്തുക</button>
                <button className="btn-outline text-red-700" onClick={() => setCancel(shown.id)}>റദ്ദാക്കുക</button>
              </div>
            )}
          </div>
        </Modal>
      )}
      {form && <ExpenseForm existing={form.existing} onClose={() => setForm(null)} />}
      {cancel && <ReasonDialog title="ചെലവ് റദ്ദാക്കുക" busy={busy} onClose={() => setCancel('')}
        onConfirm={(r) => run(() => api.cancelExpense(cancel, r), 'റദ്ദാക്കി', () => setCancel(''))} />}
    </Page>
  );
}
