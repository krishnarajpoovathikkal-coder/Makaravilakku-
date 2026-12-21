import { lazy, Suspense, useState, type FormEvent } from 'react';
import { NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { Activity, Bell, Clock, FileText, LayoutDashboard, List, Menu, Package, PlusCircle, Search, Settings, TrendingDown, TrendingUp, CheckCircle2, Users, X } from 'lucide-react';
import { useApp, useAction } from './context/app';
import { backend } from './data/backend';
import { DEMO } from './config/env';
import { APP_NAME } from './domain/constants';
import { deadlineInfo } from './domain/calc';
import Dashboard from './pages/Dashboard';
import OfferForm from './pages/OfferForm';
import { AllOfferings, PendingOfferings, ReceivedOfferings } from './pages/Registers';
import IncomePage from './pages/Income';
import ExpensesPage from './pages/Expenses';
import StockPage from './pages/Stock';
import Members from './pages/Members';
import ActivityPage from './pages/Activity';
import SettingsPage from './pages/Settings';
import Notifications from './pages/Notifications';
import { randomId } from './data/store';
import { createServices } from './services';

const Reports = lazy(() => import('./pages/Reports'));

const MENU = [
  ['/', 'Dashboard', LayoutDashboard], ['/add', 'ഓഫർ ചേർക്കുക', PlusCircle], ['/offerings', 'എല്ലാ ഓഫറുകളും', List], ['/received', 'ലഭിച്ച ഓഫറുകൾ', CheckCircle2],
  ['/pending', 'ബാക്കി ഓഫറുകൾ', Clock], ['/income', 'വരവ്', TrendingUp], ['/expenses', 'ചെലവ്', TrendingDown], ['/stock', 'സാധനങ്ങളുടെ സ്റ്റോക്ക്', Package],
  ['/reports', 'റിപ്പോർട്ടുകൾ', FileText], ['/members', 'അംഗങ്ങൾ', Users], ['/activity', 'Activity History', Activity], ['/settings', 'Settings', Settings],
] as const;

const Lamp = () => <img src="/icons/ayyappa.svg" alt="" className="mx-auto size-16" />;
const Center = ({ children }: { children: React.ReactNode }) => (
  <div className="flex min-h-dvh items-center justify-center bg-forest-900 p-4">
    <div className="w-full max-w-md space-y-4 rounded-3xl border-t-4 border-gold-500 bg-cream-50 p-6">
      <Lamp />
      <h1 className="text-center text-xl font-bold text-forest-900">{APP_NAME}</h1>
      {children}
    </div>
  </div>
);

function Login() {
  const { busy, run } = useAction();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      try { await backend!.login(email, password); }
      catch { throw new Error('Login പരാജയപ്പെട്ടു – email / password പരിശോധിക്കുക'); }
    }, 'സ്വാഗതം');
  };
  return (
    <Center>
      {DEMO ? (
        <><p className="text-center text-sm">DEMO MODE – sample data, ഈ browser-ൽ മാത്രം.</p><button className="btn-primary w-full" onClick={() => backend!.login('', '')}>Demo തുടങ്ങുക</button></>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <label className="block text-sm font-bold">കമ്മിറ്റി Email<input className="input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <label className="block text-sm font-bold">Password<input className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          <button className="btn-primary w-full" disabled={busy}>{busy ? '…' : 'Login'}</button>
        </form>
      )}
    </Center>
  );
}

function MemberPicker() {
  const { activeMembers, selectMember, account, locked, loading, error } = useApp();
  const { busy, run } = useAction();
  const [name, setName] = useState('');
  // Very first run: an admin adds the first member before any member can be selected.
  const first = (e: FormEvent) => {
    e.preventDefault();
    const id = randomId();
    run(() => createServices(backend!.store, () => ({ id, name: name.trim() })).saveMember(id, name, true, 1), 'ചേർത്തു ✓', () => selectMember(id));
  };
  return (
    <Center>
      <p className="text-center">നിങ്ങളുടെ പേര് തിരഞ്ഞെടുക്കുക</p>
      {error && <p className="text-center text-sm text-red-700">{error}</p>}
      {loading ? <p className="text-center">ലോഡ് ചെയ്യുന്നു…</p> : locked ? <p className="text-center text-sm text-red-700">ഈ login-ലെ അംഗം ലഭ്യമല്ല. Admin-നെ അറിയിക്കുക.</p> : activeMembers.length ? (
        <div className="grid grid-cols-2 gap-2">{activeMembers.map((m) => <button key={m.id} className="btn-outline" onClick={() => selectMember(m.id)}>{m.name}</button>)}</div>
      ) : account?.admin ? (
        <form onSubmit={first} className="space-y-2">
          <p className="text-sm">ആദ്യ അംഗത്തെ ചേർക്കുക (ബാക്കിയുള്ളവരെ "അംഗങ്ങൾ" പേജിൽ):</p>
          <input className="input" required placeholder="പേര്" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn-primary w-full" disabled={busy}>ചേർത്ത് തുടങ്ങുക</button>
        </form>
      ) : <p className="text-center text-sm">അംഗങ്ങളില്ല. Admin account ഉപയോഗിച്ച് അംഗങ്ങളെ ചേർക്കുക.</p>}
      <button className="w-full text-sm underline" onClick={() => backend!.logout()}>Logout</button>
    </Center>
  );
}

function Shell() {
  const { member, selectMember, locked, settings, data, today, online, error, loading } = useApp();
  const [menu, setMenu] = useState(false);
  const [q, setQ] = useState('');
  const navigate = useNavigate();
  const d = deadlineInfo(data.offerings, today, settings.deadline, settings.reminderDates);
  const alerts = d.urgent ? d.open : d.overdue.length;
  const search = (e: FormEvent) => { e.preventDefault(); navigate(q ? `/offerings?q=${encodeURIComponent(q)}` : '/offerings'); setQ(''); };
  const searchBox = (cls: string) => (
    <form onSubmit={search} role="search" className={`relative ${cls}`}>
      <Search size={16} className="absolute top-3 left-3 text-stone-400" />
      <input className="input pl-9 text-stone-900" placeholder="തിരയുക: പേര്, വിലാസം, ഇനം, അംഗം…" aria-label="Global search" value={q} onChange={(e) => setQ(e.target.value)} />
    </form>
  );
  const nav = (
    <nav className="space-y-1">
      {MENU.map(([to, label, Icon]) => (
        <NavLink key={to} to={to} end={to === '/'} onClick={() => setMenu(false)} className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 ${isActive ? 'bg-gold-500 font-bold text-forest-950' : 'text-cream-100 hover:bg-forest-800'}`}>
          <Icon size={18} /> {label}
        </NavLink>
      ))}
    </nav>
  );
  return (
    <div className="min-h-dvh lg:pl-64">
      <aside className="fixed inset-y-0 left-0 hidden w-64 overflow-y-auto bg-forest-900 p-3 lg:block">
        <div className="mb-3 text-center"><Lamp /><div className="font-bold text-gold-300">നെടിയവിള അമ്പലം</div><div className="text-xs text-cream-200">മകരവിളക്ക് ഉത്സവം 2027</div></div>
        {nav}
      </aside>
      <header className="sticky top-0 z-30 border-b-4 border-gold-500 bg-forest-900 px-3 py-2 text-white">
        <div className="mx-auto flex max-w-6xl items-center gap-3">
          <div className="min-w-0 grow lg:hidden"><div className="truncate text-sm font-bold text-gold-300">നെടിയവിള അമ്പലം</div><div className="truncate text-xs">{settings.festivalName.split('–')[1]?.trim() ?? settings.festivalName}</div></div>
          {searchBox('hidden grow lg:block')}
          <NavLink to="/notifications" className="relative p-2" aria-label={`അറിയിപ്പുകൾ ${alerts}`}>
            <Bell />{alerts > 0 && <span className="absolute -top-0.5 -right-0.5 rounded-full bg-red-600 px-1.5 text-xs font-bold">{alerts}</span>}
          </NavLink>
          <button className="max-w-32 truncate rounded-full border border-gold-500 px-3 py-1 text-sm" disabled={locked} onClick={() => selectMember('')} title={locked ? member!.name : 'അംഗത്തെ മാറ്റുക'}>👤 {member!.name}</button>
        </div>
        {searchBox('mt-2 lg:hidden')}
      </header>
      {DEMO && <div className="bg-amber-300 px-3 py-1 text-center text-xs font-bold">DEMO MODE – ഇത് യഥാർത്ഥ കണക്കല്ല</div>}
      {!online && <div className="bg-red-700 px-3 py-1 text-center text-sm text-white">Offline – പഴയ വിവരം കാണാം; സേവ് ചെയ്യാൻ ഇന്റർനെറ്റ് വേണം</div>}
      {error && <div className="bg-red-100 px-3 py-2 text-center text-sm text-red-800">ഡാറ്റ ലോഡ് ചെയ്യാൻ കഴിഞ്ഞില്ല: {error}</div>}
      <main className="mx-auto max-w-6xl p-3 pb-28 lg:p-6">
        {loading ? <p className="py-10 text-center">ലോഡ് ചെയ്യുന്നു…</p> : (
          <Suspense fallback={<p className="py-10 text-center">ലോഡ് ചെയ്യുന്നു…</p>}>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/add" element={<OfferForm />} />
              <Route path="/edit/:id" element={<OfferForm />} />
              <Route path="/offerings" element={<AllOfferings />} />
              <Route path="/received" element={<ReceivedOfferings />} />
              <Route path="/pending" element={<PendingOfferings />} />
              <Route path="/income" element={<IncomePage />} />
              <Route path="/expenses" element={<ExpensesPage />} />
              <Route path="/stock" element={<StockPage />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/members" element={<Members />} />
              <Route path="/activity" element={<ActivityPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/notifications" element={<Notifications />} />
              <Route path="*" element={<Dashboard />} />
            </Routes>
          </Suspense>
        )}
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t-2 border-gold-500 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Main">
        {([['/', 'Home', LayoutDashboard], ['/pending', 'ബാക്കി', Clock], ['/add', 'ചേർക്കുക', PlusCircle], ['/offerings', 'ഓഫറുകൾ', List]] as const).map(([to, label, Icon]) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `flex flex-col items-center py-2 text-xs ${isActive ? 'font-bold text-forest-900' : 'text-stone-500'}`}><Icon size={to === '/add' ? 26 : 22} />{label}</NavLink>
        ))}
        <button className="flex flex-col items-center py-2 text-xs text-stone-500" onClick={() => setMenu(true)}><Menu size={22} />Menu</button>
      </nav>
      {menu && (
        <div className="fixed inset-0 z-40 overflow-y-auto bg-forest-900 p-4 lg:hidden">
          <button className="mb-2 ml-auto block text-white" aria-label="അടയ്ക്കുക" onClick={() => setMenu(false)}><X /></button>
          {nav}
        </div>
      )}
    </div>
  );
}

export default function App() {
  const { account, member } = useApp();
  if (account === undefined) return <Center><p className="text-center">ലോഡ് ചെയ്യുന്നു…</p></Center>;
  if (!account) return <Login />;
  if (!account.allowed)
    return (
      <Center>
        <p className="text-center text-sm">ഈ account-ന് അനുമതിയില്ല. Firebase console-ൽ <code>users/{account.uid}</code> document ചേർക്കണം.</p>
        <button className="btn-outline w-full" onClick={() => backend!.logout()}>Logout</button>
      </Center>
    );
  if (!member) return <MemberPicker />;
  return <Shell />;
}
