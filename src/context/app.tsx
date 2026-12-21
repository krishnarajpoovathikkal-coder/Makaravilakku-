import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { backend, type Account } from '../data/backend';
import { DEMO } from '../config/env';
import { createServices, type Services } from '../services';
import type { Collections, CollectionName, Member } from '../types';
import { DEFAULT_SETTINGS } from '../domain/constants';
import { today } from '../domain/format';

const DATA: CollectionName[] = ['members', 'offerings', 'offering_receipts', 'income', 'expenses', 'material_usage', 'activity_logs', 'notifications', 'settings'];
type Data = { [K in CollectionName]: Collections[K][] };
const EMPTY = Object.fromEntries(DATA.map((c) => [c, []])) as unknown as Data;

interface AppState {
  account: Account | null | undefined;
  member: Member | null;
  selectMember(id: string): void;
  /** True when this account belongs to one member, so the name cannot be changed. */
  locked: boolean;
  canEdit(record: { createdBy: string }): boolean;
  data: Data;
  loading: boolean;
  error: string;
  online: boolean;
  today: string;
  settings: typeof DEFAULT_SETTINGS;
  memberName(id: string): string;
  activeMembers: Member[];
  api: Services;
  toast(msg: string, bad?: boolean): void;
}
const Ctx = createContext<AppState>(null!);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null | undefined>(undefined);
  const [data, setData] = useState<Data>(EMPTY);
  const [loaded, setLoaded] = useState<Set<string>>(new Set());
  const [error, setError] = useState('');
  const [memberId, setMemberId] = useState(() => sessionStorage.getItem('member') ?? '');
  const [online, setOnline] = useState(navigator.onLine);
  const [day, setDay] = useState(today());
  const [toastMsg, setToast] = useState<{ msg: string; bad?: boolean; n: number } | null>(null);

  useEffect(() => backend!.watchAuth(setAccount), []);
  useEffect(() => {
    const net = () => setOnline(navigator.onLine);
    window.addEventListener('online', net);
    window.addEventListener('offline', net);
    const timer = setInterval(() => setDay(today()), 60_000);
    return () => { window.removeEventListener('online', net); window.removeEventListener('offline', net); clearInterval(timer); };
  }, []);

  useEffect(() => {
    if (!account?.allowed) { setData(EMPTY); setLoaded(new Set()); return; }
    // Inline env check so the sample data is left out of the production bundle altogether.
    if (import.meta.env.VITE_DEMO_MODE === 'true') void import('../data/demoSeed').then((m) => m.seedDemo(backend!.store));
    const offs = DATA.map((col) =>
      backend!.store.subscribe(col, (rows) => {
        setData((d) => ({ ...d, [col]: rows }));
        setLoaded((s) => (s.has(col) ? s : new Set(s).add(col)));
      }, (e) => setError(e.message)),
    );
    return () => offs.forEach((off) => off());
  }, [account?.uid, account?.allowed]);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToast(null), toastMsg.bad ? 6000 : 3000);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const sorted = useMemo<Data>(() => ({
    ...data,
    members: [...data.members].sort((a, b) => a.order - b.order),
    offerings: [...data.offerings].sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id)),
    offering_receipts: [...data.offering_receipts].sort((a, b) => b.createdAt - a.createdAt),
    income: [...data.income].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
    expenses: [...data.expenses].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
    material_usage: [...data.material_usage].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
    activity_logs: [...data.activity_logs].sort((a, b) => b.at - a.at),
  }), [data]);

  const ownId = account?.memberId ?? '';
  const member = sorted.members.find((m) => m.id === (ownId || memberId) && m.active) ?? null;
  const override = !!account?.admin && !DEMO;
  const api = useMemo(
    () => createServices(backend!.store, () => {
      if (!member) throw new Error('ആദ്യം നിങ്ങളുടെ പേര് തിരഞ്ഞെടുക്കുക');
      return { id: member.id, name: member.name };
    }, () => override),
    [member?.id, member?.name, override],
  );

  const value: AppState = {
    account, member, locked: !!ownId, canEdit: (r) => override || r.createdBy === member?.id, data: sorted, error, online, today: day, api,
    loading: !!account?.allowed && loaded.size < DATA.length,
    settings: { ...DEFAULT_SETTINGS, ...sorted.settings.find((s) => s.id === 'app') },
    activeMembers: sorted.members.filter((m) => m.active),
    memberName: (id) => sorted.members.find((m) => m.id === id)?.name ?? '—',
    selectMember(id) { sessionStorage.setItem('member', id); setMemberId(id); },
    toast: (msg, bad) => setToast({ msg, bad, n: Date.now() }),
  };

  return (
    <Ctx.Provider value={value}>
      {children}
      {toastMsg && (
        <div role="status" className={`fixed inset-x-4 bottom-24 z-50 mx-auto max-w-md rounded-xl px-4 py-3 text-center text-white shadow-lg ${toastMsg.bad ? 'bg-red-700' : 'bg-forest-800'}`}>
          {toastMsg.msg}
        </div>
      )}
    </Ctx.Provider>
  );
}

/** Runs a write with a busy flag, success toast and readable errors. */
export function useAction() {
  const { toast, online } = useApp();
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, ok: string, after?: () => void) => {
    if (busy) return;
    if (!online && !DEMO) return toast('ഇന്റർനെറ്റ് ഇല്ല – സേവ് ചെയ്യാൻ ഓൺലൈൻ ആകണം', true);
    setBusy(true);
    try {
      await fn();
      toast(ok);
      after?.();
    } catch (e) {
      const msg = (e as Error).message;
      toast(/permission/i.test(msg) ? 'അനുമതിയില്ല (permission denied)' : msg, true);
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}
