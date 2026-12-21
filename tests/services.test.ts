import { beforeEach, describe, expect, it } from 'vitest';
import { createLocalStore } from '../src/data/localStore';
import { createServices, type DonorInput } from '../src/services';
import type { CollectionName, Collections } from '../src/types';
import { cashSummary, deadlineInfo, filterOfferings, findDuplicates, goodsValue, materials, memberRows, offeringSummary } from '../src/domain/calc';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
let store: ReturnType<typeof createLocalStore>;
let api: ReturnType<typeof createServices>;
const rows = <K extends CollectionName>(c: K) =>
  new Promise<Collections[K][]>((res) => { const off = store.subscribe(c, (r) => { res(r); queueMicrotask(() => off()); }, () => {}); });

const donor: DonorInput = { donorName: 'രാമൻ', address: 'നെടിയവിള', mobile: '', memberId: 'm1', pledgeDate: '2026-12-21', expectedDate: '2027-01-05', notes: '' };
const rice = { category: 'rice' as const, itemName: '', unit: 'kg', quantity: 50 };
const cash = { category: 'cash' as const, itemName: '', unit: 'INR', quantity: 1000 };
const got = (quantity: number) => ({ quantity, date: '2026-12-22', receivedBy: 'm2', notes: '' });

beforeEach(async () => {
  store = createLocalStore(mem());
  api = createServices(store, () => ({ id: 'm1', name: 'രാജൻ' }));
  await api.addOfferings(donor, [rice, cash], 'b1');
});

describe('offerings', () => {
  it('saves multiple offerings for one donor once, even if submitted twice', async () => {
    await api.addOfferings(donor, [rice, cash], 'b1');
    const all = await rows('offerings');
    expect(all.map((o) => [o.id, o.status, o.createdBy])).toEqual([['b1_0', 'PENDING', 'm1'], ['b1_1', 'PENDING', 'm1']]);
  });

  it('warns about duplicates but allows them', async () => {
    expect(findDuplicates(await rows('offerings'), { ...rice, donorName: ' രാമൻ ' })).toHaveLength(1);
    await api.addOfferings(donor, [rice], 'b2');
    expect(await rows('offerings')).toHaveLength(3);
  });

  it('handles partial then full receipt and keeps history', async () => {
    await api.receive('b1_0', got(30), 'r1');
    let o = (await rows('offerings'))[0];
    expect([o.status, o.received, o.quantity]).toEqual(['PARTIAL', 30, 50]);
    await api.receive('b1_0', got(20), 'r2');
    o = (await rows('offerings'))[0];
    expect([o.status, o.received]).toEqual(['RECEIVED', 50]);
    expect(await rows('offering_receipts')).toHaveLength(2);
    expect(filterOfferings(await rows('offerings'), { status: 'OPEN' }, () => '').map((x) => x.id)).toEqual(['b1_1']);
    await expect(api.receive('b1_0', got(1), 'r3')).rejects.toThrow();
  });

  it('puts cash in the income ledger exactly once, including concurrent double taps', async () => {
    await Promise.all([api.receive('b1_1', got(1000), 'c1'), api.receive('b1_1', got(1000), 'c1')]);
    const income = await rows('income');
    expect(income).toHaveLength(1);
    expect(cashSummary(await rows('offerings'), income, []).received).toBe(1000);
  });

  it('lets only one of two different phones complete the same offering', async () => {
    const r = await Promise.allSettled([api.receive('b1_1', got(1000), 'x'), api.receive('b1_1', got(1000), 'y')]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(await rows('income')).toHaveLength(1);
  });

  it('reverses a cash receipt without deleting anything', async () => {
    await api.receive('b1_1', got(400), 'c1');
    await expect(api.reverseIncome('rcpt_c1', 'x')).rejects.toThrow();
    await expect(api.cancelOffering('b1_1', 'x')).rejects.toThrow();
    await api.reverseReceipt('c1', 'തെറ്റായ തുക');
    const o = (await rows('offerings'))[1];
    expect([o.status, o.received]).toEqual(['PENDING', 0]);
    expect((await rows('income'))[0].status).toBe('REVERSED');
    expect(cashSummary([o], await rows('income'), []).balance).toBe(0);
    await api.cancelOffering('b1_1', 'ദാതാവ് പിൻവലിച്ചു');
    expect((await rows('offerings'))[1].status).toBe('CANCELLED');
  });

  it('avoids floating point leftovers', async () => {
    await api.addOfferings(donor, [{ ...rice, quantity: 0.3 }], 'f');
    await api.receive('f_0', got(0.1), 'f1');
    await api.receive('f_0', got(0.2), 'f2');
    expect((await rows('offerings')).find((o) => o.id === 'f_0')!.status).toBe('RECEIVED');
  });
});

describe('ownership', () => {
  it("stops one member changing another's entry, but lets them receive it", async () => {
    const other = createServices(store, () => ({ id: 'm2', name: 'സുരേഷ്' }));
    await expect(other.editOffering('b1_0', { ...donor, address: 'x' }, rice)).rejects.toThrow('രാജൻ');
    await expect(other.cancelOffering('b1_0', 'x')).rejects.toThrow('രാജൻ');
    await other.receive('b1_1', got(1000), 'c1');
    await expect(api.reverseReceipt('c1', 'x')).rejects.toThrow('സുരേഷ്');
    await other.reverseReceipt('c1', 'തെറ്റ്');
    const e = { date: '2026-12-23', category: 'ഭക്ഷണം', description: 'സദ്യ', amount: 300, spentBy: 'm2', imageRef: '', notes: '' };
    await api.saveExpense(e, 'e1', false);
    await expect(other.saveExpense({ ...e, amount: 1 }, 'e1', true)).rejects.toThrow();
    await expect(other.cancelExpense('e1', 'x')).rejects.toThrow();
    const admin = createServices(store, () => ({ id: 'm2', name: 'സുരേഷ്' }), () => true);
    await admin.cancelExpense('e1', 'admin correction');
  });
});

describe('money and stock', () => {
  it('values received rice and oil without adding it to cash', async () => {
    await api.addOfferings(donor, [{ category: 'oil', itemName: '', unit: '', quantity: 2 }], 'o');
    await api.receive('b1_0', got(50), 'r1');
    await api.receive('o_0', got(1), 'r2');
    const g = goodsValue(await rows('offerings'), await rows('offering_receipts'), { ricePrice: 2500, oilPrice: 2400 });
    expect([g.value, g.pendingValue, g.rows[1].unit]).toEqual([4900, 2400, 'പാട്ട']);
    expect(cashSummary(await rows('offerings'), await rows('income'), []).balance).toBe(0);
  });

  it('computes cash balance from income minus expenses', async () => {
    await api.receive('b1_1', got(1000), 'c1');
    await api.addIncome({ date: '2026-12-22', type: 'x', description: 'ഭണ്ഡാരം', amount: 500, receivedBy: 'm1', donorName: '', reference: '', notes: '' }, 'i1');
    const e = { date: '2026-12-23', category: 'ഭക്ഷണം', description: 'സദ്യ', amount: 300, spentBy: 'm2', imageRef: '', notes: '' };
    await api.saveExpense(e, 'e1', false);
    await api.saveExpense({ ...e, amount: 350 }, 'e1', true);
    const s = cashSummary(await rows('offerings'), await rows('income'), await rows('expenses'));
    expect([s.received, s.otherIncome, s.expenses, s.balance, s.pending]).toEqual([1000, 500, 350, 1150, 0]);
    expect((await rows('activity_logs')).some((l) => l.summary.includes('amount: 300 → 350'))).toBe(true);
    await api.cancelExpense('e1', 'രണ്ടുതവണ');
    expect(cashSummary([], await rows('income'), await rows('expenses')).balance).toBe(1500);
  });

  it('never lets usage exceed stock, and protects stock on reversal', async () => {
    const use = { date: '2026-12-23', category: 'rice' as const, itemName: '', unit: 'kg', quantity: 25, purpose: 'സദ്യ', usedBy: 'm1' };
    await api.receive('b1_0', got(30), 'r1');
    await api.addUsage(use, 'u1');
    await expect(api.addUsage({ ...use, quantity: 6 }, 'u2')).rejects.toThrow();
    await expect(api.reverseReceipt('r1', 'x')).rejects.toThrow();
    const r = materials(await rows('offerings'), await rows('offering_receipts'), await rows('material_usage'))[0];
    expect([r.pledged, r.received, r.used, r.balance, r.pending]).toEqual([50, 30, 25, 5, 20]);
    await api.cancelUsage('u1', 'x');
    await api.reverseReceipt('r1', 'x');
  });

  it('builds the member report and deadline alerts', async () => {
    await api.receive('b1_0', got(30), 'r1');
    const m = memberRows([{ id: 'm1', name: 'രാജൻ', active: true, order: 1 }, { id: 'm2', name: 'b', active: true, order: 2 }],
      await rows('offerings'), await rows('offering_receipts'), '2027-01-10', '2027-01-14');
    expect([m[0].total, m[0].partial, m[0].pending, m[0].donors, m[0].overdue, m[1].rice]).toEqual([2, 1, 1, 1, 2, 30]);
    const d = deadlineInfo(await rows('offerings'), '2027-01-10', '2027-01-14', ['2027-01-10']);
    expect([d.days, d.open, d.urgent]).toEqual([4, 2, true]);
    expect(offeringSummary(await rows('offerings'))).toMatchObject({ total: 2, percent: 30 });
  });
});
