import writeXlsxFile from 'write-excel-file/browser';
import { fmtDate, today } from '../domain/format';
import type { Cell, Report } from './build';

const cell = (v: Cell, extra: object = {}) =>
  typeof v === 'number' ? { value: v, type: Number, ...extra } : { value: v, type: String, ...extra };

/** One sheet per report section, with festival name, date and totals. */
export async function downloadExcel(reports: Report[], festival: string, fileName: string) {
  const used = new Set<string>();
  const sheets = reports.flatMap((r) => r.sections).map((s) => {
    let sheet = s.heading.replace(/[\\/?*[\]:]/g, ' ').slice(0, 28);
    for (let i = 2; used.has(sheet); i++) sheet = `${sheet.slice(0, 26)} ${i}`;
    used.add(sheet);
    const data = [
      [cell(festival, { fontWeight: 'bold' })],
      [cell(`${s.heading} | തീയതി: ${fmtDate(today())}`)],
      s.columns.map((c) => cell(c, { fontWeight: 'bold', backgroundColor: '#14432f', textColor: '#ffffff' })),
      ...s.rows.map((row) => row.map((v) => cell(v))),
      ...(s.totals ? [s.totals.map((v) => cell(v, { fontWeight: 'bold' }))] : []),
    ];
    return { sheet, data, columns: s.columns.map((c, i) => ({ width: Math.min(40, Math.max(12, c.length + 4, ...s.rows.map((r) => String(r[i]).length + 2))) })) };
  });
  await writeXlsxFile(sheets as never).toFile(`${fileName}.xlsx`);
}
