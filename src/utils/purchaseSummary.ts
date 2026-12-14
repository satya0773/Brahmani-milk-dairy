import {
  Customer,
  CustomerPurchaseRate,
  MilkEntry,
  MilkType,
  SessionType,
} from '../types/dairy';
import { calculatePurchaseRateFromCustomerSetup, round2 } from './calculations';

export interface CustomerPurchaseSummaryRow {
  srNo: number;
  customerCode: string;
  customerName: string;
  city: string;
  buffaloLitre: number;
  buffaloKFat: number;
  buffaloAmount: number;
  cowLitre: number;
  cowKFat: number;
  cowAmount: number;
  spLitre: number;
  spAmount: number;
  totalLitre: number;
  totalKFat: number;
  grandTotalAmount: number;
  entryCount: number;
  entries: MilkEntry[];
}

export interface DateCustomerPurchaseSummaryRow extends CustomerPurchaseSummaryRow {
  date: string;
}

export interface AllCustomerPurchaseGrandTotals {
  totalCustomers: number;
  totalEntries: number;
  totalBuffaloLitre: number;
  totalBuffaloKFat: number;
  totalBuffaloAmount: number;
  totalCowLitre: number;
  totalCowKFat: number;
  totalCowAmount: number;
  totalSpLitre: number;
  totalSpAmount: number;
  totalLitre: number;
  totalKFat: number;
  totalPurchaseAmount: number;
}

export interface PurchaseSummaryFilters {
  dateFrom?: string;
  dateTo?: string;
  session?: 'All' | SessionType;
  customerCode?: string;
  milkType?: 'All' | MilkType;
  searchQuery?: string;
}

export function round3(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

export function calculateKFat(litre: number, fat: number): number {
  const l = Math.max(0, Number.isFinite(litre) ? litre : 0);
  const f = Math.max(0, Number.isFinite(fat) ? fat : 0);
  return round3((l * f) / 100);
}

/**
 * Resolves the real saved amount of a Milk Purchase entry, falling back to
 * customer-wise rate setup calculation only if saved amount is absent/0.
 */
export function resolvePurchaseEntryAmount(
  entry: MilkEntry,
  purchaseRates: CustomerPurchaseRate[]
): number {
  if (Number.isFinite(entry.amount) && entry.amount > 0) {
    return round2(entry.amount);
  }
  const custRate = purchaseRates.find(
    (r) => r.customerCode.toLowerCase() === entry.customerCode.toLowerCase()
  );
  const ratePerLitre =
    entry.rate > 0
      ? entry.rate
      : calculatePurchaseRateFromCustomerSetup(
          entry.milkType,
          entry.fat,
          entry.clr,
          custRate
        );
  return round2((Number(entry.litre) || 0) * ratePerLitre);
}

export function filterPurchaseEntriesForSummary(
  purchases: MilkEntry[],
  filters: PurchaseSummaryFilters
): MilkEntry[] {
  const {
    dateFrom = '',
    dateTo = '',
    session = 'All',
    customerCode = '',
    milkType = 'All',
    searchQuery = '',
  } = filters;

  const targetCode = customerCode.trim().toLowerCase();
  const q = searchQuery.trim().toLowerCase();

  return purchases.filter((p) => {
    if (dateFrom && p.date < dateFrom) return false;
    if (dateTo && p.date > dateTo) return false;
    if (session !== 'All' && p.session !== session) return false;
    if (targetCode && p.customerCode.toLowerCase() !== targetCode) return false;
    if (milkType !== 'All' && p.milkType !== milkType) return false;
    if (q) {
      const hit =
        p.customerCode.toLowerCase().includes(q) ||
        p.customerName.toLowerCase().includes(q) ||
        (p.city || '').toLowerCase().includes(q) ||
        String(p.slipNo).includes(q);
      if (!hit) return false;
    }
    return true;
  });
}

function accumulateRow(
  acc: CustomerPurchaseSummaryRow,
  entry: MilkEntry,
  purchaseRates: CustomerPurchaseRate[]
): void {
  const l = round2(Number(entry.litre) || 0);
  const kf = calculateKFat(l, Number(entry.fat) || 0);
  const amt = resolvePurchaseEntryAmount(entry, purchaseRates);

  if (entry.milkType === 'Buffalo Milk') {
    acc.buffaloLitre = round2(acc.buffaloLitre + l);
    acc.buffaloKFat = round3(acc.buffaloKFat + kf);
    acc.buffaloAmount = round2(acc.buffaloAmount + amt);
  } else if (entry.milkType === 'Cow Milk') {
    acc.cowLitre = round2(acc.cowLitre + l);
    acc.cowKFat = round3(acc.cowKFat + kf);
    acc.cowAmount = round2(acc.cowAmount + amt);
  } else {
    acc.spLitre = round2(acc.spLitre + l);
    acc.spAmount = round2(acc.spAmount + amt);
  }

  acc.totalLitre = round2(acc.buffaloLitre + acc.cowLitre + acc.spLitre);
  acc.totalKFat = round3(acc.totalKFat + kf);
  acc.grandTotalAmount = round2(acc.buffaloAmount + acc.cowAmount + acc.spAmount);
  acc.entryCount += 1;
  acc.entries.push(entry);
}

export function buildAllCustomerPurchaseSummary(params: {
  purchases: MilkEntry[];
  customers: Customer[];
  purchaseRates: CustomerPurchaseRate[];
  filters: PurchaseSummaryFilters;
}): {
  customerRows: CustomerPurchaseSummaryRow[];
  dateCustomerRows: DateCustomerPurchaseSummaryRow[];
  grandTotals: AllCustomerPurchaseGrandTotals;
} {
  const { purchases, customers, purchaseRates, filters } = params;
  const filtered = filterPurchaseEntriesForSummary(purchases, filters);

  const custLookup = new Map<string, Customer>();
  for (const c of customers) {
    custLookup.set(c.customerCode.toLowerCase(), c);
  }

  // 1. Customer-Wise Summary
  const customerMap = new Map<string, CustomerPurchaseSummaryRow>();
  // 2. Date-Wise & Customer-Wise Summary
  const dateCustomerMap = new Map<string, DateCustomerPurchaseSummaryRow>();

  for (const entry of filtered) {
    const codeKey = entry.customerCode.trim().toLowerCase();
    const masterCust = custLookup.get(codeKey);
    const displayCode = masterCust?.customerCode ?? entry.customerCode;
    const displayName = masterCust?.customerName ?? entry.customerName;
    const displayCity = masterCust?.city ?? entry.city ?? '';

    let cRow = customerMap.get(codeKey);
    if (!cRow) {
      cRow = {
        srNo: 0,
        customerCode: displayCode,
        customerName: displayName,
        city: displayCity,
        buffaloLitre: 0,
        buffaloKFat: 0,
        buffaloAmount: 0,
        cowLitre: 0,
        cowKFat: 0,
        cowAmount: 0,
        spLitre: 0,
        spAmount: 0,
        totalLitre: 0,
        totalKFat: 0,
        grandTotalAmount: 0,
        entryCount: 0,
        entries: [],
      };
      customerMap.set(codeKey, cRow);
    }
    accumulateRow(cRow, entry, purchaseRates);

    const dcKey = `${entry.date}__${codeKey}`;
    let dcRow = dateCustomerMap.get(dcKey);
    if (!dcRow) {
      dcRow = {
        srNo: 0,
        date: entry.date,
        customerCode: displayCode,
        customerName: displayName,
        city: displayCity,
        buffaloLitre: 0,
        buffaloKFat: 0,
        buffaloAmount: 0,
        cowLitre: 0,
        cowKFat: 0,
        cowAmount: 0,
        spLitre: 0,
        spAmount: 0,
        totalLitre: 0,
        totalKFat: 0,
        grandTotalAmount: 0,
        entryCount: 0,
        entries: [],
      };
      dateCustomerMap.set(dcKey, dcRow);
    }
    accumulateRow(dcRow, entry, purchaseRates);
  }

  const sortEntriesChronological = (list: MilkEntry[]) =>
    list.sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      if (a.session !== b.session) return a.session === 'Morning' ? -1 : 1;
      return a.slipNo - b.slipNo;
    });

  const customerRows = Array.from(customerMap.values())
    .sort((a, b) =>
      a.customerCode.localeCompare(b.customerCode, undefined, { numeric: true })
    )
    .map((row, idx) => {
      sortEntriesChronological(row.entries);
      return { ...row, srNo: idx + 1 };
    });

  const dateCustomerRows = Array.from(dateCustomerMap.values())
    .sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return a.customerCode.localeCompare(b.customerCode, undefined, { numeric: true });
    })
    .map((row, idx) => {
      sortEntriesChronological(row.entries);
      return { ...row, srNo: idx + 1 };
    });

  const grandTotals: AllCustomerPurchaseGrandTotals = {
    totalCustomers: customerRows.length,
    totalEntries: filtered.length,
    totalBuffaloLitre: round2(customerRows.reduce((s, r) => s + r.buffaloLitre, 0)),
    totalBuffaloKFat: round3(customerRows.reduce((s, r) => s + r.buffaloKFat, 0)),
    totalBuffaloAmount: round2(customerRows.reduce((s, r) => s + r.buffaloAmount, 0)),
    totalCowLitre: round2(customerRows.reduce((s, r) => s + r.cowLitre, 0)),
    totalCowKFat: round3(customerRows.reduce((s, r) => s + r.cowKFat, 0)),
    totalCowAmount: round2(customerRows.reduce((s, r) => s + r.cowAmount, 0)),
    totalSpLitre: round2(customerRows.reduce((s, r) => s + r.spLitre, 0)),
    totalSpAmount: round2(customerRows.reduce((s, r) => s + r.spAmount, 0)),
    totalLitre: round2(customerRows.reduce((s, r) => s + r.totalLitre, 0)),
    totalKFat: round3(customerRows.reduce((s, r) => s + r.totalKFat, 0)),
    totalPurchaseAmount: round2(customerRows.reduce((s, r) => s + r.grandTotalAmount, 0)),
  };

  return {
    customerRows,
    dateCustomerRows,
    grandTotals,
  };
}
