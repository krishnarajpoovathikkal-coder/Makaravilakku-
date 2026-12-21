import { useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { useApp } from '../context/app';
import { buildReport, REPORTS, type ReportKind } from '../reports/build';
import { today } from '../domain/format';
import { Card, Page } from '../components/ui';
import { MemberReport } from './Members';

const EXCEL: [string, ReportKind[]][] = [
  ['എല്ലാ ഓഫർ രേഖകൾ', ['all']], ['ലഭിച്ചതും ബാക്കിയും', ['received', 'pending']], ['വരവ്', ['income']], ['ചെലവ്', ['expense']], ['അംഗം തിരിച്ചുള്ള ശേഖരണം', ['member']],
];

export default function Reports() {
  const { data, settings, toast, loading } = useApp();
  const [busy, setBusy] = useState('');
  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try { await fn(); toast('Download തയ്യാറായി ✓'); }
    catch (e) { toast(`Report പരാജയപ്പെട്ടു: ${(e as Error).message}`, true); }
    finally { setBusy(''); }
  };
  const disabled = !!busy || loading;
  return (
    <Page title="റിപ്പോർട്ടുകൾ">
      <Card title="PDF">
        <div className="grid gap-2 sm:grid-cols-2">
          {(Object.keys(REPORTS) as ReportKind[]).map((k) => (
            <button key={k} className="btn-outline justify-start" disabled={disabled} onClick={() => run(k, async () => {
              const { downloadPdf } = await import('../reports/pdf');
              await downloadPdf(buildReport(k, data, settings), settings.festivalName, `nediyavila-${k}-${today()}`);
            })}><FileText size={18} /> {busy === k ? 'തയ്യാറാക്കുന്നു…' : REPORTS[k]}</button>
          ))}
        </div>
      </Card>
      <Card title="Excel">
        <div className="grid gap-2 sm:grid-cols-2">
          {EXCEL.map(([label, kinds]) => (
            <button key={label} className="btn-outline justify-start" disabled={disabled} onClick={() => run(label, async () => {
              const { downloadExcel } = await import('../reports/excel');
              await downloadExcel(kinds.map((k) => buildReport(k, data, settings)), settings.festivalName, `nediyavila-${kinds.join('-')}-${today()}`);
            })}><FileSpreadsheet size={18} /> {busy === label ? 'തയ്യാറാക്കുന്നു…' : label}</button>
          ))}
        </div>
      </Card>
      <MemberReport />
    </Page>
  );
}
