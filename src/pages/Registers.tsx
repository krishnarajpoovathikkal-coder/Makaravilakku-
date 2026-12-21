import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useApp } from '../context/app';
import { FilterBar, OfferingCard, OfferingList } from '../components/OfferingList';
import { Empty, Page, Pager, Table } from '../components/ui';
import { filterOfferings, itemLabel, type Filters } from '../domain/calc';
import { fmtDate, qty } from '../domain/format';

const add = <Link to="/add" className="btn-primary"><Plus size={16} /> ഓഫർ ചേർക്കുക</Link>;

export function AllOfferings() {
  const { data } = useApp();
  const [params, setParams] = useSearchParams();
  const filters = Object.fromEntries(params) as Filters;
  return (
    <Page title="എല്ലാ ഓഫറുകളും" actions={add}>
      <FilterBar showStatus value={filters} onChange={(f) => setParams(Object.fromEntries(Object.entries(f).filter(([, v]) => v)), { replace: true })} />
      <OfferingList offerings={data.offerings} filters={filters} />
    </Page>
  );
}

/** Fully pending and partially received offerings are listed apart, so a part-collected one is not mistaken for untouched. */
export function PendingOfferings() {
  const { data } = useApp();
  const [tab, setTab] = useState<'PENDING' | 'PARTIAL'>('PENDING');
  const [filters, setFilters] = useState<Filters>({});
  const count = (s: string) => data.offerings.filter((o) => o.status === s).length;
  return (
    <Page title="ബാക്കി ഓഫറുകൾ" actions={add}>
      <div className="flex gap-2">
        <button className={tab === 'PENDING' ? 'btn-primary' : 'btn-outline'} onClick={() => setTab('PENDING')}>പൂർണ്ണമായും ബാക്കി ({count('PENDING')})</button>
        <button className={tab === 'PARTIAL' ? 'btn-primary' : 'btn-outline'} onClick={() => setTab('PARTIAL')}>ഭാഗികം ({count('PARTIAL')})</button>
      </div>
      <FilterBar value={filters} onChange={setFilters} />
      <OfferingList offerings={data.offerings} filters={{ ...filters, status: tab }} />
    </Page>
  );
}

export function ReceivedOfferings() {
  const { data, memberName } = useApp();
  const [filters, setFilters] = useState<Filters>({});
  const [view, setView] = useState<'offers' | 'receipts'>('offers');
  const matching = new Set(filterOfferings(data.offerings, { ...filters, from: '', to: '' }, memberName).map((o) => o.id));
  const receipts = data.offering_receipts.filter((r) => matching.has(r.offeringId) && (!filters.from || r.date >= filters.from) && (!filters.to || r.date <= filters.to));
  const done = filterOfferings(data.offerings, { ...filters, status: 'RECEIVED' }, memberName);
  return (
    <Page title="ലഭിച്ച ഓഫറുകൾ">
      <div className="flex gap-2">
        <button className={view === 'offers' ? 'btn-primary' : 'btn-outline'} onClick={() => setView('offers')}>പൂർണ്ണമായി ലഭിച്ചവ ({done.length})</button>
        <button className={view === 'receipts' ? 'btn-primary' : 'btn-outline'} onClick={() => setView('receipts')}>രസീത് ചരിത്രം ({receipts.length})</button>
      </div>
      <FilterBar value={filters} onChange={setFilters} />
      {view === 'offers' && (done.length
        ? <Pager items={done}>{(p) => <div className="grid gap-3 lg:grid-cols-2">{p.map((o) => <OfferingCard key={o.id} o={o} />)}</div>}</Pager>
        : <Empty />)}
      {view === 'receipts' && (receipts.length
        ? <Pager items={receipts}>{(p) => <Table head={['തീയതി', 'ദാതാവ്', 'ഇനം', 'ലഭിച്ചത്', 'സ്വീകരിച്ചത്', 'രേഖപ്പെടുത്തിയത്', 'സ്ഥിതി']}
            rows={p.map((r) => [fmtDate(r.date), r.donorName, itemLabel(r.category, r.itemName), qty(r.quantity, r.unit), memberName(r.receivedBy), r.createdByName, r.status === 'ACTIVE' ? '✓' : `റിവേഴ്സ്: ${r.reverseReason}`])} />}</Pager>
        : <Empty />)}
      <p className="text-xs text-stone-500">തീയതി filter: ഓഫറുകൾക്ക് വാഗ്ദാന തീയതി, രസീത് ചരിത്രത്തിന് ലഭിച്ച തീയതി.</p>
    </Page>
  );
}
