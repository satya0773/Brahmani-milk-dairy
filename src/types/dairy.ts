export type MilkType = 'Buffalo Milk' | 'Cow Milk' | 'SP Milk';
export type SessionType = 'Morning' | 'Evening';

export interface Customer {
  id: string;
  customerCode: string;
  customerName: string;
  mobileNumber: string;
  city: string;
  address: string;
  openingBalance: number;
  createdAt: string;
  updatedAt: string;
}

export interface Trader {
  id: string;
  traderCode: string;
  traderName: string;
  mobileNumber: string;
  city: string;
  address: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerPurchaseRate {
  customerCode: string; // Primary key
  customerName: string;
  buffaloFatRate: number; // ₹ per 1 Fat
  cowFatRate: number; // ₹ per 1 Fat
  spClrRate: number; // ₹ per 1 CLR
  updatedAt: string;
}

export interface CustomerSaleRate {
  partyCode: string; // Customer or Trader code
  partyName: string;
  buffaloSaleRate: number; // ₹ per Litre
  cowSaleRate: number; // ₹ per Litre
  spSaleRate: number; // ₹ per Litre
  updatedAt: string;
}

export interface MilkEntry {
  id: string;
  slipNo: number;
  date: string; // YYYY-MM-DD
  session: SessionType;
  partyType: 'Customer' | 'Trader';
  customerCode: string;
  customerName: string;
  city: string;
  milkType: MilkType;
  litre: number;
  fat: number;
  clr: number;
  snf: number;
  rate: number; // ₹ per Litre (snapshot at save time)
  amount: number; // Litre * Rate (snapshot at save time)
  commission: number; // ₹
  netAmount: number; // Amount + Commission (snapshot at save time)
  isManualRate: boolean;
  createdAt: string;
  updatedAt: string;
}

export type PaymentMode = 'Cash' | 'Bank' | 'UPI';

export interface CustomerPayment {
  id: string;
  receiptNo: number;
  date: string; // YYYY-MM-DD
  customerCode: string;
  customerName: string;
  amount: number;
  paymentMode: PaymentMode;
  referenceNo: string;
  remarks: string;
  createdAt: string;
  updatedAt: string;
}

export interface MonthlyAdjustment {
  id: string; // `${customerCode}__${year}-${month}`
  customerCode: string;
  year: number;
  month: number;
  advance: number;
  previousBalance: number;
  updatedAt: string;
}

export interface AppSettings {
  id: 'default';
  dairyName: string;
  dairyLocation: string;
  printerFormat: 'A4' | '80mm';
  defaultCommission: number;
  updatedAt: string;
}

export interface DairyBackupPayload {
  version: number;
  exportedAt: string;
  dairyName: string;
  deviceId?: string;
  devicePlatform?: string;
  syncVersion?: number;
  customers: Customer[];
  traders: Trader[];
  customerPurchaseRates: CustomerPurchaseRate[];
  customerSaleRates: CustomerSaleRate[];
  milkPurchases: MilkEntry[];
  milkSales: MilkEntry[];
  customerPayments?: CustomerPayment[];
  monthlyAdjustments: MonthlyAdjustment[];
  appSettings: AppSettings;
}

export type NavRoute =
  | 'opening'
  | 'dashboard'
  | 'master'
  | 'customer-master'
  | 'trader-master'
  | 'milk-purchase'
  | 'milk-sale'
  | 'customer-payments'
  | 'customer-ledger'
  | 'reports'
  | 'report-purchase'
  | 'report-sale'
  | 'report-customer-bill'
  | 'report-trader-bill'
  | 'report-daily-summary'
  | 'report-date-wise'
  | 'report-monthly'
  | 'report-customer-payments'
  | 'monthly-payment-slip'
  | 'backup'
  | 'settings';
