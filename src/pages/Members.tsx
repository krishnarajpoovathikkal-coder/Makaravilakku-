import { useState, type FormEvent } from 'react';
import { useAction, useApp } from '../context/app';
import { memberRows, type MemberRow } from '../domain/calc';
import { inr, num } from '../domain/format';
import { randomId } from '../data/store';
import { Card, Page, Table } from '../components/ui';

const COLUMNS: [keyof MemberRow, string][] = [
  ['name', 'അംഗം'], ['registered', 'ചേർത്തത്'], ['donors', 'ദാതാക്കൾ'], ['total', 'ഓഫറുകൾ'], ['received', 'ലഭിച്ചു'], ['partial', 'ഭാഗികം'],
  ['pending', 'ബാക്കി'], ['cash', 'പണം'], ['rice', 'അരി kg'], ['oil', 'എണ്ണ പാട്ട'], ['coconut', 'നാളികേരം'],
];

export function MemberReport() {
  const { data, settings, today } = useApp();
  const [sort, setSort] = useState<keyof MemberRow>('name');
  const [only, setOnly] = useState('');
  const rows = memberRows(data.members, data.offerings, data.offering_receipts, today, settings.deadline)
    .filter((r) => !only || r.id === only)
    .sort((a, b) => (sort === 'name' ? 0 : Number(b[sort]) - Number(a[sort])));
  return (
    <Card title="അംഗം തിരിച്ചുള്ള റിപ്പോർട്ട്">
      <div className="mb-3 flex flex-wrap gap-2">
        <select className="input w-auto" aria-label="അംഗം" value={only} onChange={(e) => setOnly(e.target.value)}><option value="">എല്ലാവരും</option>{data.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
        <select className="input w-auto" aria-label="ക്രമം" value={sort} onChange={(e) => setSort(e.target.value as keyof MemberRow)}>{COLUMNS.map(([k, l]) => <option key={k} value={k}>ക്രമം: {l}</option>)}</select>
      </div>
      <Table head={COLUMNS.map((c) => c[1])} rows={rows.map((r) => COLUMNS.map(([k]) => (k === 'cash' ? inr(r.cash) : k === 'name' ? r.name : num(Number(r[k])))))} />
      <p className="mt-2 text-xs text-stone-500">ദാതാക്കൾ / ഓഫറുകൾ: ചുമതല ഏൽപ്പിച്ചവ. പണം / അരി / എണ്ണ / നാളികേരം: ആ അംഗം നേരിട്ട് സ്വീകരിച്ചത്.</p>
    </Card>
  );
}

export default function Members() {
  const { api, data, account } = useApp();
  const { busy, run } = useAction();
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const nextOrder = Math.max(0, ...data.members.map((m) => m.order)) + 1;
  const add = (e: FormEvent) => { e.preventDefault(); run(() => api.saveMember(randomId(), name, true, nextOrder), 'അംഗത്തെ ചേർത്തു ✓', () => setName('')); };
  return (
    <Page title="അംഗങ്ങൾ (Members)">
      {account?.admin ? (
        <Card title={`അംഗങ്ങളെ നിയന്ത്രിക്കുക (${data.members.filter((m) => m.active).length} active)`}>
          <form onSubmit={add} className="mb-3 flex gap-2">
            <input className="input" placeholder="പുതിയ അംഗത്തിന്റെ പേര്" required value={name} onChange={(e) => setName(e.target.value)} />
            <button className="btn-primary" disabled={busy}>ചേർക്കുക</button>
          </form>
          <ul className="divide-y divide-cream-200">
            {data.members.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-2 py-2">
                {editing?.id === m.id ? (
                  <form className="flex grow gap-2" onSubmit={(e) => { e.preventDefault(); run(() => api.saveMember(m.id, editing.name, m.active, m.order), 'സേവ് ചെയ്തു ✓', () => setEditing(null)); }}>
                    <input className="input" autoFocus aria-label="പേര്" value={editing.name} onChange={(e) => setEditing({ id: m.id, name: e.target.value })} />
                    <button className="btn-primary" disabled={busy}>സേവ്</button>
                  </form>
                ) : <span className={`grow ${m.active ? '' : 'text-stone-400 line-through'}`}>{m.name}</span>}
                <button className="btn-outline" onClick={() => setEditing({ id: m.id, name: m.name })}>തിരുത്തുക</button>
                <button className="btn-outline" disabled={busy} onClick={() => confirm(`${m.name} – ${m.active ? 'deactivate' : 'activate'} ചെയ്യണോ?`) && run(() => api.saveMember(m.id, m.name, !m.active, m.order), 'സേവ് ചെയ്തു ✓')}>{m.active ? 'Deactivate' : 'Activate'}</button>
              </li>
            ))}
          </ul>
        </Card>
      ) : <p className="text-sm text-stone-600">അംഗങ്ങളെ ചേർക്കാനും തിരുത്താനും admin account വേണം.</p>}
      <MemberReport />
    </Page>
  );
}
