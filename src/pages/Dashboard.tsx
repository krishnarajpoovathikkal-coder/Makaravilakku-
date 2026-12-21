import { Link } from 'react-router-dom';
import { AlertTriangle, Plus } from 'lucide-react';
import { useApp } from '../context/app';
import { cashSummary, deadlineInfo, goodsValue, materials, memberRows, offeringSummary, pendingQty } from '../domain/calc';
import { fmtDate, inr, num } from '../domain/format';
import { Card, Page, Progress, Stat, Table } from '../components/ui';

function Donut({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  let offset = 0;
  return (
    <div className="flex items-center gap-4">
      <svg viewBox="0 0 42 42" className="size-32 shrink-0 -rotate-90" role="img" aria-label={parts.map((p) => `${p.label} ${p.value}`).join(', ')}>
        <circle cx="21" cy="21" r="15.9155" fill="none" stroke="#efe7d2" strokeWidth="7" />
        {total > 0 && parts.map((p) => {
          const len = (p.value / total) * 100;
          const c = <circle key={p.label} cx="21" cy="21" r="15.9155" fill="none" stroke={p.color} strokeWidth="7" strokeDasharray={`${len} ${100 - len}`} strokeDashoffset={-offset} />;
          offset += len;
          return c;
        })}
      </svg>
      <ul className="space-y-1 text-sm">{parts.map((p) => <li key={p.label} className="flex items-center gap-2"><span className="size-3 rounded-full" style={{ background: p.color }} />{p.label}: <b>{p.value}</b></li>)}</ul>
    </div>
  );
}

export default function Dashboard() {
  const { data, settings, today } = useApp();
  const o = offeringSummary(data.offerings);
  const c = cashSummary(data.offerings, data.income, data.expenses);
  const g = goodsValue(data.offerings, data.offering_receipts, settings);
  const m = materials(data.offerings, data.offering_receipts, data.material_usage).filter((r) => r.category === 'rice' || r.category === 'oil');
  const members = memberRows(data.members, data.offerings, data.offering_receipts, today, settings.deadline);
  const d = deadlineInfo(data.offerings, today, settings.deadline, settings.reminderDates);
  const maxAssigned = Math.max(1, ...members.map((x) => x.total));

  // Rice and oil on the offerings assigned to a member: received (green) and still to come (red).
  const goodsCell = (memberId: string, category: 'rice' | 'oil') => {
    const list = data.offerings.filter((x) => x.memberId === memberId && x.category === category && x.status !== 'CANCELLED');
    const got = list.reduce((a, x) => a + x.received, 0);
    const due = list.reduce((a, x) => a + pendingQty(x), 0);
    return <span key={category} className="whitespace-nowrap font-bold"><span className="text-emerald-700">{num(got)}</span> <span className="text-red-700">({num(due)})</span></span>;
  };

  return (
    <Page title="Dashboard" actions={<Link to="/add" className="btn-primary"><Plus size={16} /> ഓഫർ ചേർക്കുക</Link>}>
      <Link to="/notifications" className={`flex items-center gap-3 rounded-2xl p-4 text-white ${d.urgent || d.overdue.length ? 'bg-gradient-to-r from-red-800 to-amber-700' : 'bg-gradient-to-r from-forest-900 to-forest-700'}`}>
        <div className="text-center"><div className="text-4xl font-bold text-gold-300">{Math.max(0, d.days)}</div><div className="text-xs">ദിവസം ബാക്കി</div></div>
        <div className="grow">
          <div className="font-bold">അവസാന തീയതി: {fmtDate(settings.deadline)}</div>
          <div className="text-sm">{d.open} ഓഫർ ശേഖരിക്കാനുണ്ട് · {d.overdue.length} വൈകി</div>
        </div>
        {(d.urgent || d.overdue.length > 0) && <AlertTriangle className="text-gold-300" />}
      </Link>

      <Card title="ഓഫറുകൾ">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="grid grid-cols-3 gap-2 text-center">
            {[['ആകെ', o.total], ['ലഭിച്ചു', o.received], ['ബാക്കി', o.pending + o.partial]].map(([l, v]) => <div key={l} className="rounded-xl bg-cream-100 p-3"><div className="text-2xl font-bold">{v}</div><div className="text-xs">{l}</div></div>)}
            <div className="col-span-3 text-left"><div className="mb-1 flex justify-between text-sm"><span>ശേഖരണ പുരോഗതി</span><b>{o.percent}%</b></div><Progress value={o.percent} max={100} /></div>
          </div>
          <Donut parts={[{ label: 'ലഭിച്ചു', value: o.received, color: '#1f6b47' }, { label: 'ഭാഗികം', value: o.partial, color: '#c9a227' }, { label: 'ബാക്കി', value: o.pending, color: '#b45309' }]} />
        </div>
      </Card>

      <h2 className="font-bold text-forest-800">പണം (Cash)</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="വാഗ്ദാനം ചെയ്ത പണം" value={inr(c.pledged)} />
        <Stat label="ലഭിച്ച ഓഫർ പണം" value={inr(c.received)} />
        <Stat label="കിട്ടാനുള്ള പണം" value={inr(c.pending)} tone="text-amber-700" />
        <Stat label="മറ്റ് വരവ്" value={inr(c.otherIncome)} />
        <Stat label="ആകെ ചെലവ്" value={inr(c.expenses)} tone="text-red-800" />
        <Stat label="കൈയിൽ ബാക്കി (Balance)" value={inr(c.balance)} tone={c.balance < 0 ? 'text-red-700' : 'text-emerald-700'} />
      </div>

      <h2 className="font-bold text-forest-800">സാധന വരവ് – തുകയായി</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {g.rows.map((r) => <Stat key={r.category} label={r.label} value={inr(r.value)} sub={r.rate ? `${num(r.quantity)} ${r.unit} · ${inr(r.rate)}/${r.rateLabel}` : 'വില ചേർത്തിട്ടില്ല (Settings)'} />)}
        <Stat label="ആകെ വരവ് (പണം + സാധനം)" value={inr(c.totalIncome + g.value)} tone="text-emerald-700" />
        <Stat label="കിട്ടാനുള്ള സാധന മൂല്യം" value={inr(g.pendingValue)} tone="text-amber-700" />
      </div>

      <Card title="സാധനങ്ങൾ – ലഭിച്ചത് / വാഗ്ദാനം">
        <div className="space-y-3">
          {m.map((r) => (
            <div key={r.key}>
              <div className="mb-1 flex justify-between gap-2 text-sm"><span>{r.label}</span><span><b>{num(r.received)}</b> / {num(r.pledged)} {r.unit}</span></div>
              <Progress value={r.received} max={r.pledged} />
            </div>
          ))}
        </div>
      </Card>

      <Card title="അംഗങ്ങൾ">
        <p className="mb-2 text-xs"><span className="font-bold text-emerald-700">പച്ച = കിട്ടിയത്</span> · <span className="font-bold text-red-700">(ചുവപ്പ്) = കിട്ടാനുള്ളത്</span></p>
        <Table head={['അംഗം', 'അരി kg', 'എണ്ണ പാട്ട', 'ചേർത്തത്', 'ചുമതല', 'ലഭിച്ചു', 'ബാക്കി', 'പുരോഗതി']}
          rows={members.filter((x) => x.active || x.total).map((x) => [x.name, goodsCell(x.id, 'rice'), goodsCell(x.id, 'oil'), x.registered, x.total, x.received, x.pending + x.partial,
            <div key="p" className="w-28" style={{ width: `${Math.max(30, (x.total / maxAssigned) * 112)}px` }}><Progress value={x.received} max={x.total} /></div>])} />
      </Card>
    </Page>
  );
}
