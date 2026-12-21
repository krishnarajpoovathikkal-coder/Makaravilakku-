/** Sample records. Loaded only when the app is built with VITE_DEMO_MODE=true. */
import { createServices } from '../services';
import { DEFAULT_SETTINGS } from '../domain/constants';
import type { Store } from './store';

export async function seedDemo(store: Store) {
  const api = createServices(store, () => ({ id: 'm1', name: 'രാജൻ' }));
  const names = ['രാജൻ', 'സുരേഷ്', 'അനിൽ', 'ബിജു', 'ശ്രീകുമാർ', 'വിനോദ്', 'മനോജ്', 'പ്രദീപ്', 'സജി', 'ഗോപൻ'];
  const fresh = await store.transaction(async (tx) => !(await tx.get('members', 'm1')));
  if (!fresh) return;
  for (let i = 0; i < names.length; i++) await api.saveMember(`m${i + 1}`, names[i], true, i + 1);
  const d = (donorName: string, address: string, memberId: string, expectedDate = '2027-01-10') =>
    ({ donorName, address, memberId, expectedDate, mobile: '', pledgeDate: '2026-12-15', notes: '' });
  const item = (category: 'rice' | 'oil' | 'cash' | 'coconut' | 'other', quantity: number, unit: string, itemName = '') => ({ category, quantity, unit, itemName });
  await api.saveSettings({ ...DEFAULT_SETTINGS, ricePrice: 2500, oilPrice: 2400 });
  await api.addOfferings(d('രാമൻ', 'നെടിയവിള', 'm1'), [item('rice', 25, 'kg'), item('cash', 1000, 'INR')], 'demo1');
  await api.addOfferings(d('ലക്ഷ്മി', 'കിഴക്കേ വീട്', 'm2', '2026-12-19'), [item('oil', 2, 'പാട്ട'), item('coconut', 51, 'എണ്ണം')], 'demo2');
  await api.addOfferings(d('കൃഷ്ണൻ നായർ', 'തെക്കേതിൽ', 'm3'), [item('rice', 50, 'kg'), item('other', 5, 'kg', 'ശർക്കര')], 'demo3');
  await api.addOfferings(d('സരസ്വതി', 'പടിഞ്ഞാറ്റേതിൽ', 'm5'), [item('cash', 5001, 'INR')], 'demo4');
  const r = (quantity: number, receivedBy: string) => ({ quantity, date: '2026-12-20', receivedBy, notes: '' });
  await api.receive('demo1_0', r(25, 'm1'), 'dr1');
  await api.receive('demo1_1', r(1000, 'm1'), 'dr2');
  await api.receive('demo3_0', r(30, 'm3'), 'dr3');
  await api.receive('demo2_1', r(51, 'm2'), 'dr4');
  await api.addIncome({ date: '2026-12-18', type: 'ഭണ്ഡാരം (Hundi)', description: 'ഭണ്ഡാര വരവ്', amount: 3500, receivedBy: 'm5', donorName: '', reference: 'H-1', notes: '' }, 'di1');
  await api.saveExpense({ date: '2026-12-20', category: 'അമ്പല അലങ്കാരം', description: 'പൂമാല, തോരണം', amount: 1800, spentBy: 'm4', imageRef: '', notes: '' }, 'de1', false);
  await api.addUsage({ date: '2026-12-21', category: 'rice', itemName: '', unit: 'kg', quantity: 12, purpose: 'അന്നദാനം', usedBy: 'm6' }, 'du1');
}
