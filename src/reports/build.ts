/** Report definitions shared by the PDF and Excel exporters. */
import type { AppSettings, Expense, Income, Member, Offering, Receipt, Usage } from '../types';
import { cashSummary, goodsValue, isOpen, itemLabel, live, materials, memberRows, offeringSummary, pendingQty, sum } from '../domain/calc';
import { fmtDate, today } from '../domain/format';

export type Cell = string | number;
export interface Section { heading: string; columns: string[]; rows: Cell[][]; totals?: Cell[] }
export interface Report { title: string; sections: Section[] }
export interface ReportData {
  members: Member[]; offerings: Offering[]; offering_receipts: Receipt[]; income: Income[];
  expenses: Expense[]; material_usage: Usage[];
}

export const REPORTS = {
  all: 'എല്ലാ ഓഫറുകളും',
  received: 'ലഭിച്ച ഓഫറുകൾ',
  pending: 'ബാക്കി ഓഫറുകൾ',
  income: 'വരവ് കണക്ക്',
  expense: 'ചെലവ് കണക്ക്',
  member: 'അംഗം തിരിച്ചുള്ള റിപ്പോർട്ട്',
  material: 'സാധനങ്ങളുടെ ബാക്കി',
  account: 'സമ്പൂർണ്ണ ഉത്സവ കണക്ക്',
} as const;
export type ReportKind = keyof typeof REPORTS;

const STATUS = { PENDING: 'ബാക്കി', PARTIAL: 'ഭാഗികം', RECEIVED: 'ലഭിച്ചു', CANCELLED: 'റദ്ദാക്കി' };

export function buildReport(kind: ReportKind, data: ReportData, settings: AppSettings): Report {
  const name = (id: string) => data.members.find((m) => m.id === id)?.name ?? '—';
  const byDate = <T extends { date: string }>(l: T[]) => [...l].sort((a, b) => a.date.localeCompare(b.date));

  const offers = (heading: string, list: Offering[]): Section => {
    const cash = list.filter((o) => o.category === 'cash' && o.status !== 'CANCELLED');
    return {
      heading,
      columns: ['#', 'ദാതാവ്', 'വിലാസം', 'മൊബൈൽ', 'ഇനം', 'യൂണിറ്റ്', 'വാഗ്ദാനം', 'ലഭിച്ചു', 'ബാക്കി', 'അംഗം', 'തീയതി', 'സ്ഥിതി'],
      rows: list.map((o, i) => [i + 1, o.donorName, o.address, o.mobile, itemLabel(o.category, o.itemName), o.unit, o.quantity, o.received, pendingQty(o), name(o.memberId), fmtDate(o.expectedDate), STATUS[o.status]]),
      totals: ['', `ആകെ ${list.length} ഓഫർ`, '', '', 'പണം ആകെ', 'INR', sum(cash, (o) => o.quantity), sum(cash, (o) => o.received), sum(cash, pendingQty), '', '', ''],
    };
  };
  const income = (): Section => {
    const list = byDate(data.income.filter((i) => i.status === 'ACTIVE'));
    return {
      heading: 'വരവ് (Income)',
      columns: ['തീയതി', 'ഇനം', 'വിവരണം', 'ദാതാവ്', 'സ്വീകരിച്ചത്', 'Ref', 'തുക (₹)'],
      rows: list.map((i) => [fmtDate(i.date), i.type, i.description, i.donorName, name(i.receivedBy), i.reference, i.amount]),
      totals: ['', '', 'ആകെ വരവ്', '', '', '', sum(list, (i) => i.amount)],
    };
  };
  const goods = goodsValue(data.offerings, data.offering_receipts, settings);
  const goodsSection = (): Section => ({
    heading: 'സാധന വരവ് – തുകയായി',
    columns: ['സാധനം', 'ലഭിച്ചത്', 'യൂണിറ്റ്', 'വില (₹)', 'വിലയുടെ അളവ്', 'തുക (₹)'],
    rows: goods.rows.map((r) => [r.label, r.quantity, r.unit, r.rate, r.rateLabel, r.value]),
    totals: ['ആകെ', '', '', '', '', goods.value],
  });
  const expense = (): Section => {
    const list = byDate(data.expenses.filter((e) => e.status === 'ACTIVE'));
    return {
      heading: 'ചെലവ് (Expenses)',
      columns: ['തീയതി', 'ഇനം', 'വിവരണം', 'ചെലവാക്കിയത്', 'രേഖപ്പെടുത്തിയത്', 'തുക (₹)'],
      rows: list.map((e) => [fmtDate(e.date), e.category, e.description, name(e.spentBy), e.createdByName, e.amount]),
      totals: ['', '', 'ആകെ ചെലവ്', '', '', sum(list, (e) => e.amount)],
    };
  };
  const member = (): Section => {
    const rows = memberRows(data.members, data.offerings, data.offering_receipts, today(), settings.deadline);
    const keys = ['registered', 'total', 'received', 'partial', 'pending', 'cash', 'rice', 'oil', 'coconut'] as const;
    return {
      heading: 'അംഗം തിരിച്ചുള്ള ശേഖരണം',
      columns: ['അംഗം', 'ചേർത്തത്', 'ചുമതല', 'ലഭിച്ചു', 'ഭാഗികം', 'ബാക്കി', 'പണം ₹', 'അരി kg', 'എണ്ണ പാട്ട', 'നാളികേരം'],
      rows: rows.map((r) => [r.name, ...keys.map((k) => r[k])]),
      totals: ['ആകെ', ...keys.map((k) => sum(rows, (r) => r[k]))],
    };
  };
  const material = (): Section => ({
    heading: 'സാധനങ്ങളുടെ ബാക്കി (Material balance)',
    columns: ['സാധനം', 'യൂണിറ്റ്', 'വാഗ്ദാനം', 'ലഭിച്ചു', 'കിട്ടാനുള്ളത്', 'ഉപയോഗിച്ചു', 'സ്റ്റോക്ക്'],
    rows: materials(data.offerings, data.offering_receipts, data.material_usage).map((r) => [r.label, r.unit, r.pledged, r.received, r.pending, r.used, r.balance]),
  });

  const sections = (): Section[] => {
    switch (kind) {
      case 'all': return [offers(REPORTS.all, data.offerings)];
      case 'received': return [offers(REPORTS.received, data.offerings.filter((o) => o.status === 'RECEIVED'))];
      case 'pending': return [
        offers('പൂർണ്ണമായും ബാക്കി', data.offerings.filter((o) => o.status === 'PENDING')),
        offers('ഭാഗികമായി ലഭിച്ചവ', live(data.offerings).filter((o) => isOpen(o) && o.status === 'PARTIAL')),
      ];
      case 'income': return [income(), goodsSection()];
      case 'expense': return [expense()];
      case 'member': return [member()];
      case 'material': return [material()];
      case 'account': {
        const c = cashSummary(data.offerings, data.income, data.expenses);
        const o = offeringSummary(data.offerings);
        return [
          {
            heading: 'ചുരുക്കം (Summary)', columns: ['ഇനം', 'തുക / എണ്ണം'],
            rows: [['ഓഫർ വഴി ലഭിച്ച പണം (₹)', c.received], ['മറ്റ് വരവ് (₹)', c.otherIncome], ['ആകെ വരവ് (₹)', c.totalIncome], ['ആകെ ചെലവ് (₹)', c.expenses],
              ['ബാക്കി തുക (₹)', c.balance], ['സാധന വരവ് തുകയായി (₹)', goods.value], ['ആകെ വരവ്: പണം + സാധനം (₹)', c.totalIncome + goods.value], ['കിട്ടാനുള്ള ഓഫർ പണം (₹)', c.pending], ['ആകെ ഓഫറുകൾ', o.total], ['ലഭിച്ചത്', o.received], ['ഭാഗികം', o.partial], ['ബാക്കി', o.pending]],
          },
          income(), goodsSection(), expense(), material(), member(),
        ];
      }
    }
  };
  return { title: REPORTS[kind], sections: sections() };
}
