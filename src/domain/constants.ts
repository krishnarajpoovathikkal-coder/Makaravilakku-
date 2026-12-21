import type { AppSettings, Category, OfferingStatus } from '../types';

/** One standard rice offering, and the measure its price is quoted for. */
export const RICE_MEASURE_KG = 50;

export const APP_NAME = 'നെടിയവിള അമ്പലം – മകരവിളക്ക് ഉത്സവം 2027';

export const CATEGORIES: Record<Category, { label: string; unit: string }> = {
  rice: { label: 'അരി (Rice)', unit: 'kg' },
  oil: { label: 'എണ്ണ (Oil)', unit: 'പാട്ട' },
  cash: { label: 'പൈസ (Cash)', unit: 'INR' },
  coconut: { label: 'നാളികേരം (Coconut)', unit: 'എണ്ണം' },
  other: { label: 'മറ്റ് സാധനങ്ങൾ (Other)', unit: '' },
};

export const STATUS_LABEL: Record<OfferingStatus, string> = {
  PENDING: 'ബാക്കി · Pending',
  PARTIAL: 'ഭാഗികം · Partial',
  RECEIVED: 'ലഭിച്ചു · Received',
  CANCELLED: 'റദ്ദാക്കി · Cancelled',
};

export const EXPENSE_CATEGORIES = [
  'പൂജാ സാധനങ്ങൾ', 'അമ്പല അലങ്കാരം', 'ഭക്ഷണം', 'വൈദ്യുതി', 'സൗണ്ട് സിസ്റ്റം', 'ഗതാഗതം', 'ദക്ഷിണ', 'മറ്റ് ചെലവുകൾ',
];

export const INCOME_TYPES = ['സംഭാവന (Donation)', 'ഭണ്ഡാരം (Hundi)', 'വഴിപാട് (Vazhipadu)', 'സ്പോൺസർഷിപ്പ്', 'ലേലം (Auction)', 'മറ്റ് വരവ്'];
export const OFFERING_INCOME_TYPE = 'ഓഫർ തുക (Offering)';

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'app',
  festivalName: APP_NAME,
  deadline: '2027-01-14',
  reminderDates: ['2027-01-07', '2027-01-10', '2027-01-12', '2027-01-13', '2027-01-14'],
  ricePrice: 0,
  oilPrice: 0,
  otherUnits: ['എണ്ണം', 'kg', 'litre', 'packet', 'ചാക്ക്', 'കെട്ട്', 'മീറ്റർ'],
};
