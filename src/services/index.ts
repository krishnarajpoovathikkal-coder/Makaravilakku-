/**
 * All writes go through here. Each operation is one transaction that changes the record,
 * its linked ledger entries and the activity log together, so they can never disagree.
 */
import type { Store, Tx } from '../data/store';
import type { Actor, AppSettings, Category, Expense, Income, Offering, Receipt, Usage } from '../types';
import { CATEGORIES, OFFERING_INCOME_TYPE } from '../domain/constants';
import { itemLabel, statusFor, stockKey } from '../domain/calc';
import { inr, qty, round } from '../domain/format';

export interface OfferInput { category: Category; itemName: string; unit: string; quantity: number }
export interface DonorInput {
  donorName: string; address: string; mobile: string; memberId: string;
  pledgeDate: string; expectedDate: string; notes: string;
}
export interface ReceiptInput { quantity: number; date: string; receivedBy: string; notes: string }
export type IncomeInput = Pick<Income, 'date' | 'type' | 'description' | 'amount' | 'receivedBy' | 'donorName' | 'reference' | 'notes'>;
export type ExpenseInput = Pick<Expense, 'date' | 'category' | 'description' | 'amount' | 'spentBy' | 'imageRef' | 'notes'>;
export type UsageInput = Pick<Usage, 'date' | 'category' | 'itemName' | 'unit' | 'quantity' | 'purpose' | 'usedBy'>;

function need(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}
const positive = (n: number, label = 'അളവ്') => need(Number.isFinite(n) && n > 0 && n <= 1e9, `${label} പൂജ്യത്തിൽ കൂടുതലായിരിക്കണം`);
const isDate = (d: string) => need(/^\d{4}-\d{2}-\d{2}$/.test(d), 'തീയതി നൽകുക');

/** Stock guard: keeps usage from exceeding what was received, even with two phones saving at once. */
type Stock = Record<string, { received: number; used: number }>;
const readStock = async (tx: Tx) => ((await tx.getRaw('settings', 'stock'))?.items ?? {}) as Stock;
const writeStock = (tx: Tx, items: Stock, key: string, dReceived: number, dUsed: number) => {
  const cur = items[key] ?? { received: 0, used: 0 };
  const next = { received: round(cur.received + dReceived), used: round(cur.used + dUsed) };
  need(next.used <= next.received + 1e-9, `സ്റ്റോക്ക് മതിയാകില്ല (ബാക്കി: ${round(cur.received - cur.used)})`);
  tx.set('settings', 'stock', { items: { ...items, [key]: next } });
};

/** `override` is true only for an admin account, which may correct anyone's entry. */
export function createServices(store: Store, actor: () => Actor, override: () => boolean = () => false) {
  const own = (r: { createdBy: string; createdByName: string }) =>
    need(r.createdBy === actor().id || override(), `ഇത് ${r.createdByName} ചേർത്തതാണ് – അവർക്കോ admin-നോ മാത്രമേ മാറ്റാൻ കഴിയൂ`);

  const created = () => {
    const a = actor();
    return { createdBy: a.id, createdByName: a.name, updatedBy: a.id, updatedByName: a.name, createdAt: store.now(), updatedAt: store.now() };
  };
  const touched = () => {
    const a = actor();
    return { updatedBy: a.id, updatedByName: a.name, updatedAt: store.now() };
  };
  const log = (tx: Tx, action: string, recordId: string, summary: string) => {
    const a = actor();
    tx.set('activity_logs', store.newId(), { action, recordId, summary: summary.slice(0, 1500), memberId: a.id, memberName: a.name, at: store.now() });
  };
  const diff = (before: object, after: object) =>
    Object.entries(after)
      .filter(([k, v]) => (before as Record<string, unknown>)[k] !== v)
      .map(([k, v]) => `${k}: ${(before as Record<string, unknown>)[k] || '—'} → ${v || '—'}`)
      .join('; ');

  const cleanOffer = (o: OfferInput) => {
    positive(o.quantity);
    const itemName = o.category === 'other' ? o.itemName.trim() : '';
    const unit = o.category === 'other' ? o.unit.trim() : CATEGORIES[o.category].unit;
    need(o.category !== 'other' || (itemName && unit), 'സാധനത്തിന്റെ പേരും യൂണിറ്റും നൽകുക');
    return { category: o.category, itemName, unit, quantity: round(o.quantity) };
  };
  const cleanDonor = (d: DonorInput) => {
    need(d.donorName.trim(), 'ദാതാവിന്റെ പേര് നൽകുക');
    need(d.address.trim(), 'വിലാസം നൽകുക');
    need(!d.mobile.trim() || /^[+\d][\d\s-]{7,15}$/.test(d.mobile.trim()), 'മൊബൈൽ നമ്പർ ശരിയല്ല');
    need(d.memberId, 'ചുമതലയുള്ള അംഗത്തെ തിരഞ്ഞെടുക്കുക');
    isDate(d.pledgeDate); isDate(d.expectedDate);
    return { ...d, donorName: d.donorName.trim(), address: d.address.trim(), mobile: d.mobile.trim(), notes: d.notes.trim() };
  };

  return {
    /** `batchId` is fixed per form, so a double tap or retry cannot save the pledge twice. */
    async addOfferings(donor: DonorInput, items: OfferInput[], batchId: string) {
      const d = cleanDonor(donor);
      need(items.length, 'കുറഞ്ഞത് ഒരു ഓഫർ ചേർക്കുക');
      const clean = items.map(cleanOffer);
      return store.transaction(async (tx) => {
        if (await tx.get('offerings', `${batchId}_0`)) return;
        clean.forEach((c, i) => {
          const id = `${batchId}_${i}`;
          tx.set('offerings', id, { ...d, ...c, donorGroupId: batchId, received: 0, status: 'PENDING', ...created() });
          log(tx, 'ഓഫർ ചേർത്തു (New offering)', id, `${d.donorName} – ${itemLabel(c.category, c.itemName)} ${qty(c.quantity, c.unit)}`);
        });
      });
    },

    async editOffering(id: string, donor: DonorInput, item: OfferInput) {
      const patch = { ...cleanDonor(donor), ...cleanOffer(item) };
      return store.transaction(async (tx) => {
        const o = await tx.get('offerings', id);
        need(o && o.status !== 'CANCELLED', 'ഈ ഓഫർ തിരുത്താൻ കഴിയില്ല');
        own(o);
        if (o.received > 0) {
          need(patch.category === o.category && patch.unit === o.unit && patch.itemName === o.itemName, 'ലഭിച്ചു തുടങ്ങിയ ഓഫറിന്റെ ഇനം മാറ്റാൻ കഴിയില്ല');
          need(patch.quantity >= o.received, `അളവ് ലഭിച്ചതിൽ (${o.received}) കുറയ്ക്കാൻ കഴിയില്ല`);
        }
        const changes = diff(o, patch);
        if (!changes) return;
        tx.update('offerings', id, { ...patch, status: statusFor(patch.quantity, o.received), ...touched() });
        log(tx, 'ഓഫർ തിരുത്തി (Offering edited)', id, `${patch.donorName} – ${changes}`);
      });
    },

    async cancelOffering(id: string, reason: string) {
      need(reason.trim(), 'കാരണം എഴുതുക');
      return store.transaction(async (tx) => {
        const o = await tx.get('offerings', id);
        need(o && o.status !== 'CANCELLED', 'ഇതിനകം റദ്ദാക്കി');
        own(o);
        need(o.received === 0, 'ആദ്യം രസീതുകൾ റിവേഴ്സ് ചെയ്യുക');
        tx.update('offerings', id, { status: 'CANCELLED', cancelReason: reason.trim(), ...touched() });
        log(tx, 'റദ്ദാക്കി (Record cancelled)', id, `${o.donorName}: ${reason}`);
      });
    },

    /**
     * Records a full or partial receipt. `receiptId` is fixed per confirmation dialog, and the cash
     * ledger entry uses the id `rcpt_<receiptId>`, so cash reaches the ledger exactly once.
     */
    async receive(offeringId: string, input: ReceiptInput, receiptId: string) {
      positive(input.quantity); isDate(input.date);
      need(input.receivedBy, 'സ്വീകരിച്ച അംഗത്തെ തിരഞ്ഞെടുക്കുക');
      const amount = round(input.quantity);
      return store.transaction(async (tx) => {
        if (await tx.get('offering_receipts', receiptId)) return;
        const o = await tx.get('offerings', offeringId);
        need(o && (o.status === 'PENDING' || o.status === 'PARTIAL'), 'ഈ ഓഫർ ഇതിനകം പൂർണ്ണമായി ലഭിച്ചു അല്ലെങ്കിൽ റദ്ദാക്കി');
        const stock = o.category === 'cash' ? null : await readStock(tx);
        const received = round(o.received + amount);
        const status = statusFor(o.quantity, received);
        tx.set('offering_receipts', receiptId, {
          offeringId, donorName: o.donorName, category: o.category, itemName: o.itemName, unit: o.unit,
          quantity: amount, date: input.date, receivedBy: input.receivedBy, notes: input.notes.trim(), status: 'ACTIVE', ...created(),
        });
        tx.update('offerings', offeringId, { received, status, ...touched() });
        if (stock) writeStock(tx, stock, stockKey(o.category, o.itemName, o.unit), amount, 0);
        else {
          tx.set('income', `rcpt_${receiptId}`, {
            date: input.date, type: OFFERING_INCOME_TYPE, description: `ഓഫർ തുക – ${o.donorName}`, amount,
            receivedBy: input.receivedBy, offeringId, receiptId, donorName: o.donorName, reference: '',
            notes: input.notes.trim(), status: 'ACTIVE', ...created(),
          });
        }
        log(tx, status === 'RECEIVED' ? 'ഓഫർ ലഭിച്ചു (Offering received)' : 'ഭാഗികമായി ലഭിച്ചു (Partial receipt)',
          offeringId, `${o.donorName} – ${qty(amount, o.unit)} (${qty(received, o.unit)} / ${qty(o.quantity, o.unit)})`);
      });
    },

    async reverseReceipt(receiptId: string, reason: string) {
      need(reason.trim(), 'കാരണം എഴുതുക');
      return store.transaction(async (tx) => {
        const r = (await tx.get('offering_receipts', receiptId)) as Receipt | null;
        need(r && r.status === 'ACTIVE', 'ഇതിനകം റിവേഴ്സ് ചെയ്തു');
        own(r);
        const o = (await tx.get('offerings', r.offeringId)) as Offering | null;
        need(o, 'ഓഫർ കണ്ടെത്തിയില്ല');
        const stock = r.category === 'cash' ? null : await readStock(tx);
        const received = round(Math.max(0, o.received - r.quantity));
        if (stock) writeStock(tx, stock, stockKey(r.category, r.itemName, r.unit), -r.quantity, 0);
        const rev = { status: 'REVERSED', reverseReason: reason.trim(), ...touched() };
        tx.update('offering_receipts', receiptId, rev);
        tx.update('offerings', o.id, { received, status: statusFor(o.quantity, received), ...touched() });
        if (r.category === 'cash') tx.update('income', `rcpt_${receiptId}`, rev);
        log(tx, 'രസീത് റിവേഴ്സ് ചെയ്തു (Receipt reversed)', o.id, `${o.donorName} – ${qty(r.quantity, r.unit)}: ${reason}`);
      });
    },

    async addIncome(input: IncomeInput, id: string) {
      positive(input.amount, 'തുക'); isDate(input.date);
      need(input.description.trim() && input.receivedBy, 'വിവരണവും സ്വീകരിച്ച ആളും നൽകുക');
      return store.transaction(async (tx) => {
        if (await tx.get('income', id)) return;
        tx.set('income', id, { ...input, amount: round(input.amount), offeringId: '', receiptId: '', status: 'ACTIVE', ...created() });
        log(tx, 'വരവ് ചേർത്തു (Income added)', id, `${input.description} – ${inr(input.amount)}`);
      });
    },

    async reverseIncome(id: string, reason: string) {
      need(reason.trim(), 'കാരണം എഴുതുക');
      return store.transaction(async (tx) => {
        const i = await tx.get('income', id);
        need(i && i.status === 'ACTIVE', 'ഇതിനകം റിവേഴ്സ് ചെയ്തു');
        own(i);
        need(!i.offeringId, 'ഓഫർ തുക, ഓഫറിന്റെ രസീത് ചരിത്രത്തിൽ നിന്ന് റിവേഴ്സ് ചെയ്യുക');
        tx.update('income', id, { status: 'REVERSED', reverseReason: reason.trim(), ...touched() });
        log(tx, 'വരവ് റിവേഴ്സ് ചെയ്തു (Income reversed)', id, `${i.description} – ${inr(i.amount)}: ${reason}`);
      });
    },

    async saveExpense(input: ExpenseInput, id: string, editing: boolean) {
      positive(input.amount, 'തുക'); isDate(input.date);
      need(input.description.trim() && input.spentBy, 'വിവരണവും ചെലവാക്കിയ ആളും നൽകുക');
      const data = { ...input, amount: round(input.amount), description: input.description.trim() };
      return store.transaction(async (tx) => {
        const old = await tx.get('expenses', id);
        if (!editing) {
          if (old) return;
          tx.set('expenses', id, { ...data, status: 'ACTIVE', ...created() });
          log(tx, 'ചെലവ് ചേർത്തു (Expense added)', id, `${data.description} – ${inr(data.amount)}`);
          return;
        }
        need(old && old.status === 'ACTIVE', 'ഈ ചെലവ് തിരുത്താൻ കഴിയില്ല');
        own(old);
        const changes = diff(old, data);
        if (!changes) return;
        tx.update('expenses', id, { ...data, ...touched() });
        log(tx, 'ചെലവ് തിരുത്തി (Expense edited)', id, `${data.description} – ${changes.replace(/data:image[^;]*;base64,[^ ]+/g, 'image')}`);
      });
    },

    async cancelExpense(id: string, reason: string) {
      need(reason.trim(), 'കാരണം എഴുതുക');
      return store.transaction(async (tx) => {
        const e = await tx.get('expenses', id);
        need(e && e.status === 'ACTIVE', 'ഇതിനകം റദ്ദാക്കി');
        own(e);
        tx.update('expenses', id, { status: 'CANCELLED', cancelReason: reason.trim(), ...touched() });
        log(tx, 'ചെലവ് റദ്ദാക്കി (Expense cancelled)', id, `${e.description} – ${inr(e.amount)}: ${reason}`);
      });
    },

    async addUsage(input: UsageInput, id: string) {
      positive(input.quantity); isDate(input.date);
      need(input.purpose.trim() && input.usedBy, 'ആവശ്യവും അംഗവും നൽകുക');
      const key = stockKey(input.category, input.itemName, input.unit);
      return store.transaction(async (tx) => {
        if (await tx.get('material_usage', id)) return;
        const stock = await readStock(tx);
        writeStock(tx, stock, key, 0, input.quantity);
        tx.set('material_usage', id, { ...input, quantity: round(input.quantity), stockKey: key, status: 'ACTIVE', ...created() });
        log(tx, 'സാധനം ഉപയോഗിച്ചു (Material used)', id, `${itemLabel(input.category, input.itemName)} ${qty(input.quantity, input.unit)} – ${input.purpose}`);
      });
    },

    async cancelUsage(id: string, reason: string) {
      need(reason.trim(), 'കാരണം എഴുതുക');
      return store.transaction(async (tx) => {
        const u = await tx.get('material_usage', id);
        need(u && u.status === 'ACTIVE', 'ഇതിനകം റദ്ദാക്കി');
        own(u);
        const stock = await readStock(tx);
        writeStock(tx, stock, u.stockKey, 0, -u.quantity);
        tx.update('material_usage', id, { status: 'CANCELLED', cancelReason: reason.trim(), ...touched() });
        log(tx, 'ഉപയോഗം റദ്ദാക്കി (Usage cancelled)', id, `${itemLabel(u.category, u.itemName)} ${qty(u.quantity, u.unit)}: ${reason}`);
      });
    },

    async saveMember(id: string, name: string, active: boolean, order: number) {
      need(name.trim(), 'പേര് നൽകുക');
      return store.transaction(async (tx) => {
        const old = await tx.get('members', id);
        tx.set('members', id, { name: name.trim(), active, order });
        log(tx, old ? 'അംഗത്തെ തിരുത്തി (Member modified)' : 'അംഗത്തെ ചേർത്തു (Member added)', id,
          old ? `${old.name} → ${name.trim()} (${active ? 'active' : 'inactive'})` : name.trim());
      });
    },

    async saveSettings(s: AppSettings) {
      need(s.festivalName.trim(), 'ഉത്സവത്തിന്റെ പേര് നൽകുക');
      isDate(s.deadline); s.reminderDates.forEach(isDate);
      need([s.ricePrice, s.oilPrice].every((n) => Number.isFinite(n) && n >= 0 && n <= 1e7), 'വില ശരിയല്ല');
      return store.transaction(async (tx) => {
        tx.set('settings', 'app', s);
        log(tx, 'ക്രമീകരണം മാറ്റി (Settings changed)', 'app', `Deadline ${s.deadline}, അരി ${inr(s.ricePrice)}/50 kg, എണ്ണ ${inr(s.oilPrice)}/പാട്ട`);
      });
    },
  };
}
export type Services = ReturnType<typeof createServices>;
