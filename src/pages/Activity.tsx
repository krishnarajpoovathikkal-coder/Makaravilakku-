import { useState } from 'react';
import { useApp } from '../context/app';
import { fmtDateTime } from '../domain/format';
import { Empty, Page, Pager, Table } from '../components/ui';

export default function Activity() {
  const { data } = useApp();
  const [member, setMember] = useState('');
  const [q, setQ] = useState('');
  const list = data.activity_logs.filter((l) => (!member || l.memberId === member) && `${l.action} ${l.summary} ${l.recordId}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Page title="Activity History">
      <div className="card grid gap-2 sm:grid-cols-2">
        <input className="input" placeholder="🔍 action, പേര്, record ID" aria-label="തിരയുക" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input" aria-label="അംഗം" value={member} onChange={(e) => setMember(e.target.value)}><option value="">എല്ലാ അംഗങ്ങളും</option>{data.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
      </div>
      {list.length ? (
        <Pager items={list} size={30}>{(p) => <Table head={['തീയതി, സമയം', 'അംഗം', 'Action', 'വിവരം', 'Record ID']}
          rows={p.map((l) => [fmtDateTime(l.at), l.memberName, l.action, <span key="s" className="block max-w-sm whitespace-normal break-words">{l.summary}</span>, <code key="r" className="text-xs">{l.recordId}</code>])} />}</Pager>
      ) : <Empty />}
      <p className="text-xs text-stone-500">ഏറ്റവും പുതിയ 1500 രേഖകൾ. ഈ രേഖകൾ ആർക്കും തിരുത്താനോ മായ്ക്കാനോ കഴിയില്ല.</p>
    </Page>
  );
}
