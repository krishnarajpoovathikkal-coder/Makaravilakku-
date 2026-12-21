import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { useAction, useApp } from '../context/app';
import { findDuplicates, itemLabel } from '../domain/calc';
import { CATEGORIES } from '../domain/constants';
import { qty } from '../domain/format';
import { randomId } from '../data/store';
import { Card, Empty, Field, Page } from '../components/ui';
import type { Category, Offering } from '../types';

/** Usual size of one offering: 50 kg of rice, one tin of oil. */
const usual = (c: Category) => (c === 'rice' ? '50' : c === 'oil' ? '1' : '');
const blankItem = () => ({ category: 'rice' as Category, itemName: '', unit: '', quantity: usual('rice') });

export default function OfferFormPage() {
  const { id } = useParams();
  const { data, loading } = useApp();
  const existing = data.offerings.find((o) => o.id === id);
  if (id && !existing) return <Empty>{loading ? 'ലോഡ് ചെയ്യുന്നു…' : 'ഓഫർ കണ്ടെത്തിയില്ല'}</Empty>;
  return <Form key={id ?? 'new'} existing={existing} />;
}

function Form({ existing }: { existing?: Offering }) {
  const { api, data, activeMembers, member, settings, today, toast } = useApp();
  const { busy, run } = useAction();
  const navigate = useNavigate();
  const [batch, setBatch] = useState(randomId);
  const blankDonor = () => ({
    donorName: '', address: '', mobile: '', memberId: member!.id, pledgeDate: today,
    expectedDate: today > settings.deadline ? today : settings.deadline, notes: '',
  });
  const [donor, setDonor] = useState(() => existing
    ? (({ donorName, address, mobile, memberId, pledgeDate, expectedDate, notes }) => ({ donorName, address, mobile, memberId, pledgeDate, expectedDate, notes }))(existing)
    : blankDonor());
  const [items, setItems] = useState(() => existing
    ? [{ category: existing.category, itemName: existing.itemName, unit: existing.unit, quantity: String(existing.quantity) }]
    : [blankItem()]);

  const set = (k: keyof typeof donor) => (e: { target: { value: string } }) => setDonor({ ...donor, [k]: e.target.value });
  const setItem = (i: number, patch: Partial<(typeof items)[number]>) => setItems(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const clean = items.map((i) => ({ ...i, quantity: Number(i.quantity), itemName: i.category === 'other' ? i.itemName : '' }));
  const duplicates = clean.filter((i, idx) =>
    donor.donorName && i.quantity && (findDuplicates(data.offerings, { ...i, donorName: donor.donorName }, existing?.id).length ||
      clean.findIndex((x) => x.category === i.category && x.itemName === i.itemName && x.quantity === i.quantity) !== idx));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (duplicates.length && !confirm('സമാനമായ ഓഫർ ഇതിനകം ഉണ്ട്. ഇത് മറ്റൊരു പുതിയ ഓഫർ ആണോ? എങ്കിൽ OK അമർത്തുക.')) return;
    const parsed = clean.map((i) => ({ ...i, unit: i.category === 'other' ? i.unit || settings.otherUnits[0] : CATEGORIES[i.category].unit }));
    if (existing) {
      run(() => api.editOffering(existing.id, donor, parsed[0]), 'തിരുത്തി ✓', () => navigate(-1));
    } else {
      run(() => api.addOfferings(donor, parsed, batch), `${parsed.length} ഓഫർ സേവ് ചെയ്തു ✓`, () => {
        setDonor(blankDonor()); setItems([blankItem()]); setBatch(randomId()); window.scrollTo(0, 0);
      });
    }
  };

  const known = [...new Map(data.offerings.map((o) => [o.donorName, o])).values()];
  const fillKnown = () => {
    const k = known.find((o) => o.donorName === donor.donorName.trim());
    if (k && !donor.address) { setDonor({ ...donor, address: k.address, mobile: donor.mobile || k.mobile }); toast('മുൻ വിലാസം ചേർത്തു'); }
  };

  return (
    <Page title={existing ? 'ഓഫർ തിരുത്തുക' : 'ഓഫർ ചേർക്കുക'}>
      <form onSubmit={submit} className="space-y-4">
        <Card title="ദാതാവ് (Donor)">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="ദാതാവിന്റെ പേര് *"><input className="input" required list="donors" value={donor.donorName} onChange={set('donorName')} onBlur={fillKnown} /></Field>
            <datalist id="donors">{known.map((o) => <option key={o.id} value={o.donorName} />)}</datalist>
            <Field label="വിലാസം (Address) *"><input className="input" required value={donor.address} onChange={set('address')} /></Field>
            <Field label="മൊബൈൽ (optional)"><input className="input" type="tel" inputMode="tel" value={donor.mobile} onChange={set('mobile')} /></Field>
            <Field label="ചുമതലയുള്ള അംഗം *">
              <select className="input" required value={donor.memberId} onChange={set('memberId')}>
                {!activeMembers.some((m) => m.id === donor.memberId) && <option value="">തിരഞ്ഞെടുക്കുക</option>}
                {activeMembers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </Field>
            <Field label="വാഗ്ദാന തീയതി *"><input className="input" type="date" required value={donor.pledgeDate} onChange={set('pledgeDate')} /></Field>
            <Field label="ശേഖരിക്കേണ്ട തീയതി *"><input className="input" type="date" required value={donor.expectedDate} onChange={set('expectedDate')} /></Field>
            <Field label="കുറിപ്പ് (Notes)" wide><textarea className="input" rows={2} value={donor.notes} onChange={set('notes')} /></Field>
          </div>
        </Card>

        {items.map((it, i) => (
          <Card key={i} title={`ഓഫർ ${i + 1}`}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="ഇനം (Category) *">
                <select className="input" value={it.category} onChange={(e) => setItem(i, { category: e.target.value as Category, ...(existing ? {} : { quantity: usual(e.target.value as Category) }) })}>
                  {Object.entries(CATEGORIES).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}
                </select>
              </Field>
              <Field label={it.category === 'cash' ? 'തുക (₹) *' : `അളവ് (${it.category === 'other' ? it.unit || settings.otherUnits[0] : CATEGORIES[it.category].unit}) *`}>
                <input className="input" type="number" inputMode="decimal" step="any" min="0.001" required value={it.quantity} onChange={(e) => setItem(i, { quantity: e.target.value })} />
              </Field>
              {it.category === 'other' && (
                <>
                  <Field label="സാധനത്തിന്റെ പേര് *"><input className="input" required value={it.itemName} onChange={(e) => setItem(i, { itemName: e.target.value })} /></Field>
                  <Field label="യൂണിറ്റ് *">
                    <select className="input" value={it.unit || settings.otherUnits[0]} onChange={(e) => setItem(i, { unit: e.target.value })}>
                      {[...new Set([...settings.otherUnits, ...(it.unit ? [it.unit] : [])])].map((u) => <option key={u}>{u}</option>)}
                    </select>
                  </Field>
                </>
              )}
            </div>
            {items.length > 1 && <button type="button" className="mt-3 inline-flex items-center gap-1 text-sm text-red-700" onClick={() => setItems(items.filter((_, j) => j !== i))}><Trash2 size={14} /> ഒഴിവാക്കുക</button>}
          </Card>
        ))}

        {!!duplicates.length && (
          <div role="alert" className="rounded-xl border border-amber-400 bg-amber-50 p-3 text-sm text-amber-900">
            ⚠ Duplicate warning: {donor.donorName} – {duplicates.map((d) => `${itemLabel(d.category, d.itemName)} ${qty(d.quantity, d.unit)}`).join(', ')} ഇതിനകം രേഖപ്പെടുത്തിയിട്ടുണ്ട്. ശരിക്കും വീണ്ടും നൽകിയതാണെങ്കിൽ സേവ് ചെയ്യാം.
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {!existing && <button type="button" className="btn-outline" onClick={() => setItems([...items, blankItem()])}><Plus size={16} /> ഇതേ ദാതാവിന് മറ്റൊരു ഓഫർ</button>}
          <button className="btn-primary grow" disabled={busy}>{busy ? 'സേവ് ചെയ്യുന്നു…' : 'സേവ് ചെയ്യുക'}</button>
        </div>
      </form>
    </Page>
  );
}
