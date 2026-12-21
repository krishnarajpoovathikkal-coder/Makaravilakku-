import { useApp } from '../context/app';
import { useAction } from '../context/app';
import { backend } from '../data/backend';
import { deadlineInfo, isOpen, isOverdue, memberRows } from '../domain/calc';
import { fmtDate, fmtDateTime } from '../domain/format';
import { Card, Empty, Page, Table } from '../components/ui';
import { OfferingCard } from '../components/OfferingList';

export default function Notifications() {
  const { data, settings, today, member } = useApp();
  const { busy, run } = useAction();
  const d = deadlineInfo(data.offerings, today, settings.deadline, settings.reminderDates);
  const members = memberRows(data.members, data.offerings, data.offering_receipts, today, settings.deadline).filter((m) => m.pending + m.partial > 0);
  const mine = data.offerings.filter((o) => o.memberId === member!.id && isOpen(o));
  const unassigned = data.offerings.filter((o) => isOpen(o) && !data.members.some((m) => m.id === o.memberId)).length;
  return (
    <Page title="അറിയിപ്പുകൾ (Alerts)" actions={<button className="btn-outline" disabled={busy} onClick={() => run(() => backend!.enablePush(member!.id), 'ഈ ഫോണിൽ push notification ഓണാക്കി ✓')}>🔔 Push notification ഓണാക്കുക</button>}>
      <Card className={d.urgent ? 'border-red-400 bg-red-50' : ''}>
        <p className="text-lg font-bold">{d.days > 0 ? `${d.days} ദിവസം ബാക്കി` : d.days === 0 ? 'ഇന്ന് അവസാന തീയതി!' : 'അവസാന തീയതി കഴിഞ്ഞു'} ({fmtDate(settings.deadline)})</p>
        <p>{d.open ? `${d.open} ഓഫർ ഇനിയും ശേഖരിക്കാനുണ്ട്.` : 'ശേഖരിക്കാൻ ഒന്നും ബാക്കിയില്ല. 🙏'}{d.urgent && ' ഉടൻ ശേഖരിക്കുക!'}</p>
        {d.dueToday.length > 0 && <p>ഇന്ന് ശേഖരിക്കേണ്ടത്: {d.dueToday.length}</p>}
        {d.overdue.length > 0 && <p className="font-bold text-red-800">വൈകിയ ഓഫറുകൾ: {d.overdue.length}</p>}
        <p className="mt-2 text-sm text-stone-600">ഓർമ്മപ്പെടുത്തൽ തീയതികൾ: {settings.reminderDates.map(fmtDate).join(', ')}</p>
      </Card>
      <Card title="അംഗം തിരിച്ചുള്ള ബാക്കി">
        {members.length ? <Table head={['അംഗം', 'ബാക്കി', 'ഭാഗികം', 'വൈകിയത്']} rows={members.map((m) => [m.name, m.pending, m.partial, m.overdue])} /> : <p>ബാക്കിയില്ല</p>}
        {unassigned > 0 && <p className="text-sm text-red-700">അംഗം ഇല്ലാത്ത ഓഫറുകൾ: {unassigned}</p>}
      </Card>
      <h2 className="font-bold text-forest-800">എന്റെ ബാക്കി ഓഫറുകൾ ({mine.length})</h2>
      {mine.length ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {[...mine].sort((a, b) => Number(isOverdue(b, today, settings.deadline)) - Number(isOverdue(a, today, settings.deadline)) || a.expectedDate.localeCompare(b.expectedDate)).map((o) => <OfferingCard key={o.id} o={o} />)}
        </div>
      ) : <Empty>നിങ്ങളുടെ പേരിൽ ബാക്കിയില്ല</Empty>}
      {data.notifications.length > 0 && (
        <Card title="അയച്ച ഓർമ്മപ്പെടുത്തലുകൾ">
          <ul className="space-y-2 text-sm">{[...data.notifications].sort((a, b) => b.createdAt - a.createdAt).map((n) => <li key={n.id}><b>{n.title}</b><br />{n.body}<br /><span className="text-stone-500">{fmtDateTime(n.createdAt)}</span></li>)}</ul>
        </Card>
      )}
    </Page>
  );
}
