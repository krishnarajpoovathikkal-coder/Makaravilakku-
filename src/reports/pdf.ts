/** pdfmake shapes Malayalam through OpenType, so the text in the PDF is correct and selectable. */
import pdfMake from 'pdfmake/build/pdfmake';
import { fmtDate, fmtDateTime, today } from '../domain/format';
import type { Cell, Report } from './build';

let fontsReady: Promise<void> | null = null;
const base64 = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Font ലോഡ് ചെയ്യാൻ കഴിഞ്ഞില്ല');
  const bytes = new Uint8Array(await res.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const loadFonts = () =>
  (fontsReady ??= Promise.all([base64('/fonts/Manjari-Regular.ttf'), base64('/fonts/Manjari-Bold.ttf')]).then(([r, b]) => {
    (pdfMake as any).addVirtualFileSystem({ 'r.ttf': r, 'b.ttf': b });
    (pdfMake as any).addFonts({ Manjari: { normal: 'r.ttf', bold: 'b.ttf', italics: 'r.ttf', bolditalics: 'b.ttf' } });
  }).catch((e) => { fontsReady = null; throw e; }));

const fmt = (c: Cell) => (typeof c === 'number' ? new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 }).format(c) : c);

export async function downloadPdf(report: Report, festival: string, fileName: string) {
  await loadFonts();
  const wide = report.sections.some((s) => s.columns.length > 7);
  const content: any[] = [
    { text: festival, style: 'title' },
    { text: `${report.title}  |  തീയതി: ${fmtDate(today())}`, alignment: 'center', margin: [0, 2, 0, 10] },
  ];
  for (const s of report.sections) {
    content.push({ text: s.heading, style: 'heading' });
    if (!s.rows.length) { content.push({ text: 'രേഖകളൊന്നുമില്ല', margin: [0, 0, 0, 10] }); continue; }
    const body = [
      s.columns.map((c) => ({ text: c, bold: true, fillColor: '#14432f', color: '#ffffff' })),
      ...s.rows.map((r) => r.map((c) => ({ text: String(fmt(c)), alignment: typeof c === 'number' ? 'right' : 'left' }))),
      ...(s.totals ? [s.totals.map((c) => ({ text: String(fmt(c)), bold: true, fillColor: '#f4ecd2', alignment: typeof c === 'number' ? 'right' : 'left' }))] : []),
    ];
    // Stretch the free-text columns; if a table has none, stretch the first one.
    const stretch = s.columns.map((c) => ['വിവരണം', 'വിലാസം', 'ദാതാവ്'].includes(c));
    if (!stretch.includes(true)) stretch[0] = true;
    content.push({
      table: { headerRows: 1, widths: stretch.map((x) => (x ? '*' : 'auto')), body },
      layout: { hLineColor: () => '#c9b98a', vLineColor: () => '#c9b98a', hLineWidth: () => 0.5, vLineWidth: () => 0.5 },
      margin: [0, 0, 0, 12],
    });
  }
  await (pdfMake as any).createPdf({
    pageSize: 'A4',
    pageOrientation: wide ? 'landscape' : 'portrait',
    pageMargins: [28, 32, 28, 36],
    content,
    defaultStyle: { font: 'Manjari', fontSize: wide ? 8.5 : 10 },
    styles: { title: { fontSize: 15, bold: true, color: '#14432f', alignment: 'center' }, heading: { fontSize: 12, bold: true, color: '#14432f', margin: [0, 4, 0, 4] } },
    footer: (page: number, pages: number) => ({
      columns: [{ text: `തയ്യാറാക്കിയത്: ${fmtDateTime(Date.now())}` }, { text: `Page ${page} / ${pages}`, alignment: 'right' }],
      margin: [28, 10, 28, 0], fontSize: 8, color: '#666666',
    }),
  }).download(`${fileName}.pdf`);
}
