import { useState, type FormEvent } from 'react';
import { useAction, useApp } from '../context/app';
import { backend } from '../data/backend';
import { DEMO } from '../config/env';
import { Card, Field, Page } from '../components/ui';

export default function Settings() {
  const { api, settings, account, selectMember, member, locked, loading } = useApp();
  const { busy, run } = useAction();
  const [form, setForm] = useState<{ festivalName: string; deadline: string; reminders: string; units: string; rice: string; oil: string } | null>(null);
  const f = form ?? { festivalName: settings.festivalName, deadline: settings.deadline, reminders: settings.reminderDates.join(', '), units: settings.otherUnits.join(', '), rice: String(settings.ricePrice || ''), oil: String(settings.oilPrice || '') };
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setForm({ ...f, [k]: e.target.value });
  const split = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(() => api.saveSettings({ id: 'app', festivalName: f.festivalName, deadline: f.deadline, reminderDates: split(f.reminders), otherUnits: split(f.units), ricePrice: Number(f.rice) || 0, oilPrice: Number(f.oil) || 0 }), 'സേവ് ചെയ്തു ✓', () => setForm(null));
  };
  return (
    <Page title="Settings">
      <Card title="ഉത്സവ ക്രമീകരണം">
        {account?.admin ? (
          <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
            <Field label="ഉത്സവത്തിന്റെ പേര്" wide><input className="input" required value={f.festivalName} onChange={set('festivalName')} /></Field>
            <Field label="അരി വില – 50 kg-ന് (₹)"><input type="number" inputMode="decimal" min="0" step="0.01" className="input" value={f.rice} onChange={set('rice')} /></Field>
            <Field label="എണ്ണ വില – ഒരു പാട്ടയ്ക്ക് (₹)"><input type="number" inputMode="decimal" min="0" step="0.01" className="input" value={f.oil} onChange={set('oil')} /></Field>
            <Field label="അവസാന തീയതി"><input type="date" className="input" required value={f.deadline} onChange={set('deadline')} /></Field>
            <Field label="ഓർമ്മപ്പെടുത്തൽ തീയതികൾ (YYYY-MM-DD, comma)"><input className="input" value={f.reminders} onChange={set('reminders')} /></Field>
            <Field label="മറ്റ് സാധനങ്ങളുടെ യൂണിറ്റുകൾ (comma)" wide><input className="input" required value={f.units} onChange={set('units')} /></Field>
            <button className="btn-primary sm:col-span-2" disabled={busy || loading}>സേവ് ചെയ്യുക</button>
          </form>
        ) : <p className="text-sm">ക്രമീകരണം മാറ്റാൻ admin account വേണം.</p>}
      </Card>
      <Card title="ഈ ഫോൺ">
        <p className="mb-2 text-sm">ഇപ്പോൾ: <b>{member?.name}</b> · {account?.email}</p>
        <div className="flex flex-wrap gap-2">
          {!locked && <button className="btn-outline" onClick={() => selectMember('')}>അംഗത്തെ മാറ്റുക</button>}
          <button className="btn-outline" onClick={() => { selectMember(''); void backend!.logout(); }}>Logout</button>
          {DEMO && <button className="btn-outline text-red-700" onClick={() => { localStorage.removeItem('nediyavila-demo-2'); location.reload(); }}>Demo data reset</button>}
        </div>
        <p className="mt-3 text-sm text-stone-600">Android-ൽ install ചെയ്യാൻ: Chrome menu ⋮ → "Install app" / "Add to Home screen".</p>
      </Card>
      <Card title="⚠ സുരക്ഷാ പരിമിതി">
        <p className="text-sm">എല്ലാവരും ഒരേ login ഉപയോഗിക്കുന്നതിനാൽ, തിരഞ്ഞെടുത്ത അംഗത്തിന്റെ പേര് ഒരു <b>തെളിവല്ല</b> – ആർക്കും മറ്റൊരാളുടെ പേര് തിരഞ്ഞെടുക്കാം. Password കമ്മിറ്റിക്ക് പുറത്ത് പങ്കുവെക്കരുത്; ആരെങ്കിലും ഒഴിവായാൽ password മാറ്റുക.</p>
      </Card>
    </Page>
  );
}
