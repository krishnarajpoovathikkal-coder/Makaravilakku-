export type Category = 'rice' | 'oil' | 'cash' | 'coconut' | 'other';
export type OfferingStatus = 'PENDING' | 'PARTIAL' | 'RECEIVED' | 'CANCELLED';

export interface Actor { id: string; name: string }

interface Base {
  id: string;
  createdBy: string;
  createdByName: string;
  updatedBy: string;
  updatedByName: string;
  createdAt: number;
  updatedAt: number;
}

export interface Member { id: string; name: string; active: boolean; order: number }

export interface Offering extends Base {
  donorGroupId: string;
  donorName: string;
  address: string;
  mobile: string;
  category: Category;
  itemName: string;
  unit: string;
  quantity: number;
  received: number;
  status: OfferingStatus;
  memberId: string;
  pledgeDate: string;
  expectedDate: string;
  notes: string;
  cancelReason?: string;
}

export interface Receipt extends Base {
  offeringId: string;
  donorName: string;
  category: Category;
  itemName: string;
  unit: string;
  quantity: number;
  date: string;
  receivedBy: string;
  notes: string;
  status: 'ACTIVE' | 'REVERSED';
  reverseReason?: string;
}

export interface Income extends Base {
  date: string;
  type: string;
  description: string;
  amount: number;
  receivedBy: string;
  offeringId: string;
  receiptId: string;
  donorName: string;
  reference: string;
  notes: string;
  status: 'ACTIVE' | 'REVERSED';
  reverseReason?: string;
}

export interface Expense extends Base {
  date: string;
  category: string;
  description: string;
  amount: number;
  spentBy: string;
  imageRef: string;
  notes: string;
  status: 'ACTIVE' | 'CANCELLED';
  cancelReason?: string;
}

export interface Usage extends Base {
  date: string;
  stockKey: string;
  category: Category;
  itemName: string;
  unit: string;
  quantity: number;
  purpose: string;
  usedBy: string;
  status: 'ACTIVE' | 'CANCELLED';
  cancelReason?: string;
}

export interface LogEntry {
  id: string;
  action: string;
  memberId: string;
  memberName: string;
  recordId: string;
  summary: string;
  at: number;
}

export interface Notice { id: string; title: string; body: string; createdAt: number }

export interface AppSettings {
  id: string;
  festivalName: string;
  deadline: string;
  reminderDates: string[];
  otherUnits: string[];
  /** Price of one 50 kg measure of rice, and of one tin (പാട്ട) of oil. 0 = not set. */
  ricePrice: number;
  oilPrice: number;
}

export interface Collections {
  members: Member;
  offerings: Offering;
  offering_receipts: Receipt;
  income: Income;
  expenses: Expense;
  material_usage: Usage;
  activity_logs: LogEntry;
  notifications: Notice;
  settings: AppSettings;
}
export type CollectionName = keyof Collections;
