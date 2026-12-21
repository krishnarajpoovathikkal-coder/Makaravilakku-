/** Pure calculations: every total on screen and in reports comes from here, derived from records. */
import type { Category, Expense, Income, Member, Offering, Receipt, Usage } from '../types';
import { CATEGORIES, RICE_MEASURE_KG } from './constants';
import { daysBetween, round } from './format';

export const sum = <T>(list: T[], f: (x: T) => number) => round(list.reduce((a, x) => a + f(x), 0));

export const live = (o: Offering[]) => o.filter((x) => x.status !== 'CANCELLED');
export const pendingQty = (o: Offering) => (o.status === 'CANCELLED' ? 0 : round(Math.max(0, o.quantity - o.received)));
export const statusFor = (quantity: number, received: number) =>
  received <= 0 ? 'PENDING' : received + 1e-9 >= quantity ? 'RECEIVED' : 'PARTIAL';

export const stockKey = (category: Category, itemName: string, unit: string) =>
  category === 'other' ? `other:${itemName.trim().toLowerCase()}|${unit}` : category;

export const itemLabel = (category: Category, itemName: string) =>
  category === 'other' && itemName ? itemName : CATEGORIES[category].label;

export function offeringSummary(offerings: Offering[]) {
  const list = live(offerings);
  const received = list.filter((o) => o.status === 'RECEIVED').length;
  const partial = list.filter((o) => o.status === 'PARTIAL').length;
  return {
    total: list.length,
    received,
    partial,
    pending: list.length - received - partial,
    // Units differ, so completion is the average collected share of each offering.
    percent: list.length ? Math.round((sum(list, (o) => Math.min(1, o.received / o.quantity)) / list.length) * 100) : 0,
  };
}

export function cashSummary(offerings: Offering[], income: Income[], expenses: Expense[]) {
  const cash = live(offerings).filter((o) => o.category === 'cash');
  const active = income.filter((i) => i.status === 'ACTIVE');
  const offeringIncome = sum(active.filter((i) => i.offeringId), (i) => i.amount);
  const otherIncome = sum(active.filter((i) => !i.offeringId), (i) => i.amount);
  const spent = sum(expenses.filter((e) => e.status === 'ACTIVE'), (e) => e.amount);
  return {
    pledged: sum(cash, (o) => o.quantity),
    received: offeringIncome,
    pending: sum(cash, pendingQty),
    otherIncome,
    totalIncome: round(offeringIncome + otherIncome),
    expenses: spent,
    balance: round(offeringIncome + otherIncome - spent),
  };
}

/**
 * Money value of rice and oil at the prices in Settings. It is shown with income but is
 * not cash, so it never enters the cash balance.
 */
export function goodsValue(offerings: Offering[], receipts: Receipt[], prices: { ricePrice: number; oilPrice: number }, from = '', to = '') {
  const rows = (['rice', 'oil'] as const).map((category) => {
    const rate = (category === 'rice' ? prices.ricePrice : prices.oilPrice) || 0;
    const per = category === 'rice' ? RICE_MEASURE_KG : 1;
    const quantity = sum(receipts.filter((r) => r.status === 'ACTIVE' && r.category === category && (!from || r.date >= from) && (!to || r.date <= to)), (r) => r.quantity);
    const pending = sum(live(offerings).filter((o) => o.category === category), pendingQty);
    const money = (q: number) => Math.round((q / per) * rate * 100) / 100;
    return {
      category, label: CATEGORIES[category].label, unit: CATEGORIES[category].unit, rate,
      rateLabel: category === 'rice' ? `${RICE_MEASURE_KG} kg` : CATEGORIES.oil.unit,
      quantity, value: money(quantity), pending, pendingValue: money(pending),
    };
  });
  return { rows, value: sum(rows, (r) => r.value), pendingValue: sum(rows, (r) => r.pendingValue), missing: rows.some((r) => !r.rate) };
}

export interface MaterialRow {
  key: string; category: Category; itemName: string; unit: string; label: string;
  pledged: number; received: number; pending: number; used: number; balance: number;
}

export function materials(offerings: Offering[], receipts: Receipt[], usage: Usage[]): MaterialRow[] {
  const rows = new Map<string, MaterialRow>();
  const row = (category: Category, itemName: string, unit: string) => {
    const key = stockKey(category, itemName, unit);
    let r = rows.get(key);
    if (!r) {
      r = { key, category, itemName, unit, label: itemLabel(category, itemName), pledged: 0, received: 0, pending: 0, used: 0, balance: 0 };
      rows.set(key, r);
    }
    return r;
  };
  row('rice', '', 'kg'); row('oil', '', CATEGORIES.oil.unit); row('coconut', '', CATEGORIES.coconut.unit);
  for (const o of live(offerings)) {
    if (o.category === 'cash') continue;
    const r = row(o.category, o.itemName, o.unit);
    r.pledged = round(r.pledged + o.quantity);
    r.pending = round(r.pending + pendingQty(o));
  }
  for (const x of receipts) {
    if (x.status !== 'ACTIVE' || x.category === 'cash') continue;
    const r = row(x.category, x.itemName, x.unit);
    r.received = round(r.received + x.quantity);
  }
  for (const u of usage) {
    if (u.status !== 'ACTIVE') continue;
    const r = row(u.category, u.itemName, u.unit);
    r.used = round(r.used + u.quantity);
  }
  for (const r of rows.values()) r.balance = round(r.received - r.used);
  return [...rows.values()];
}

export interface MemberRow {
  id: string; name: string; active: boolean;
  registered: number; donors: number; total: number; received: number; partial: number; pending: number;
  cash: number; rice: number; oil: number; coconut: number; overdue: number;
}

/**
 * registered = offerings the member entered; donors/total/received/pending = offerings assigned to them;
 * cash/rice/oil/coconut = what they physically received.
 */
export function memberRows(members: Member[], offerings: Offering[], receipts: Receipt[], todayStr: string, deadline: string): MemberRow[] {
  const list = live(offerings);
  return members.map((m) => {
    const mine = list.filter((o) => o.memberId === m.id);
    const got = receipts.filter((r) => r.status === 'ACTIVE' && r.receivedBy === m.id);
    const of = (c: Category) => sum(got.filter((r) => r.category === c), (r) => r.quantity);
    return {
      id: m.id, name: m.name, active: m.active,
      registered: list.filter((o) => o.createdBy === m.id).length,
      donors: new Set(mine.map((o) => `${o.donorName.trim().toLowerCase()}|${o.address.trim().toLowerCase()}`)).size,
      total: mine.length,
      received: mine.filter((o) => o.status === 'RECEIVED').length,
      partial: mine.filter((o) => o.status === 'PARTIAL').length,
      pending: mine.filter((o) => o.status === 'PENDING').length,
      cash: of('cash'), rice: of('rice'), oil: of('oil'), coconut: of('coconut'),
      overdue: mine.filter((o) => isOverdue(o, todayStr, deadline)).length,
    };
  });
}

export const isOpen = (o: Offering) => o.status === 'PENDING' || o.status === 'PARTIAL';
export const isOverdue = (o: Offering, todayStr: string, deadline: string) =>
  isOpen(o) && ((!!o.expectedDate && o.expectedDate < todayStr) || todayStr > deadline);

export function deadlineInfo(offerings: Offering[], todayStr: string, deadline: string, reminders: string[]) {
  const open = offerings.filter(isOpen);
  const days = daysBetween(todayStr, deadline);
  return {
    days,
    open: open.length,
    overdue: open.filter((o) => isOverdue(o, todayStr, deadline)),
    dueToday: open.filter((o) => o.expectedDate === todayStr),
    urgent: open.length > 0 && (days <= 7 || reminders.includes(todayStr)),
    nextReminder: reminders.filter((d) => d >= todayStr).sort()[0] ?? '',
  };
}

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

/** Same donor, category (and item) and quantity: warn, never block. */
export const findDuplicates = (
  offerings: Offering[],
  c: { donorName: string; category: Category; itemName: string; quantity: number },
  ignoreId = '',
) =>
  live(offerings).filter(
    (o) => o.id !== ignoreId && norm(o.donorName) === norm(c.donorName) && o.category === c.category &&
      norm(o.itemName) === norm(c.itemName) && o.quantity === c.quantity,
  );

export interface Filters { q?: string; status?: string; category?: string; member?: string; from?: string; to?: string }

export function filterOfferings(offerings: Offering[], f: Filters, memberName: (id: string) => string) {
  const q = norm(f.q ?? '');
  return offerings.filter((o) => {
    if (f.status === 'OPEN' ? !isOpen(o) : f.status ? o.status !== f.status : false) return false;
    if (f.category && o.category !== f.category) return false;
    if (f.member && o.memberId !== f.member) return false;
    if (f.from && o.pledgeDate < f.from) return false;
    if (f.to && o.pledgeDate > f.to) return false;
    return !q || norm([o.donorName, o.address, o.mobile, CATEGORIES[o.category].label, o.itemName, memberName(o.memberId)].join(' ')).includes(q);
  });
}
