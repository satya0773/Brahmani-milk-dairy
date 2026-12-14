import { CustomerPurchaseRate, CustomerSaleRate, MilkEntry, MilkType } from '../types/dairy';

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatCurrency(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `₹${safe.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatNumber(value: number, decimals = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toFixed(decimals);
}

/**
 * Standard Indian Dairy SNF formula:
 * SNF = (CLR / 4) + (0.21 * Fat) + 0.36
 */
export function calculateSnf(fat: number, clr: number): number {
  if (clr <= 0) return 0;
  return round2(clr / 4 + 0.21 * Math.max(0, fat) + 0.36);
}

/**
 * Computes Purchase Rate per Litre from Customer's saved rate setup:
 * - Buffalo Milk: Fat * buffaloFatRate
 * - Cow Milk: Fat * cowFatRate
 * - SP Milk: CLR * spClrRate
 */
export function calculatePurchaseRateFromCustomerSetup(
  milkType: MilkType,
  fat: number,
  clr: number,
  customerRate?: CustomerPurchaseRate
): number {
  if (!customerRate) return 0;
  if (milkType === 'Buffalo Milk') {
    return round2(Math.max(0, fat) * Math.max(0, customerRate.buffaloFatRate));
  }
  if (milkType === 'Cow Milk') {
    return round2(Math.max(0, fat) * Math.max(0, customerRate.cowFatRate));
  }
  return round2(Math.max(0, clr) * Math.max(0, customerRate.spClrRate));
}

/**
 * Computes Sale Rate per Litre from Customer/Party's saved Sale Rate setup
 */
export function calculateSaleRateFromCustomerSetup(
  milkType: MilkType,
  customerSaleRate?: CustomerSaleRate
): number {
  if (!customerSaleRate) return 0;
  if (milkType === 'Buffalo Milk') return round2(Math.max(0, customerSaleRate.buffaloSaleRate));
  if (milkType === 'Cow Milk') return round2(Math.max(0, customerSaleRate.cowSaleRate));
  return round2(Math.max(0, customerSaleRate.spSaleRate));
}

export function calculateEntryAmounts(
  litre: number,
  rate: number,
  commission: number
): { amount: number; netAmount: number } {
  const safeLitre = Math.max(0, Number.isFinite(litre) ? litre : 0);
  const safeRate = Math.max(0, Number.isFinite(rate) ? rate : 0);
  const safeCommission = Number.isFinite(commission) ? commission : 0;
  const amount = round2(safeLitre * safeRate);
  const netAmount = round2(amount + safeCommission);
  return { amount, netAmount };
}

export interface MilkTypeSummary {
  entries: number;
  litre: number;
  avgFat: number;
  avgClr: number;
  avgSnf: number;
  avgRate: number;
  amount: number;
  commission: number;
  netAmount: number;
}

export function summarizeMilkEntries(entries: MilkEntry[]): {
  total: MilkTypeSummary;
  cow: MilkTypeSummary;
  buffalo: MilkTypeSummary;
  sp: MilkTypeSummary;
} {
  const summarizeGroup = (items: MilkEntry[]): MilkTypeSummary => {
    if (items.length === 0) {
      return {
        entries: 0,
        litre: 0,
        avgFat: 0,
        avgClr: 0,
        avgSnf: 0,
        avgRate: 0,
        amount: 0,
        commission: 0,
        netAmount: 0,
      };
    }

    let litre = 0;
    let fatWeighted = 0;
    let clrWeighted = 0;
    let snfWeighted = 0;
    let amount = 0;
    let commission = 0;
    let netAmount = 0;

    for (const item of items) {
      const l = item.litre || 0;
      litre += l;
      fatWeighted += (item.fat || 0) * l;
      clrWeighted += (item.clr || 0) * l;
      snfWeighted += (item.snf || 0) * l;
      amount += item.amount || 0;
      commission += item.commission || 0;
      netAmount += item.netAmount ?? item.amount ?? 0;
    }

    return {
      entries: items.length,
      litre: round2(litre),
      avgFat: litre > 0 ? round2(fatWeighted / litre) : 0,
      avgClr: litre > 0 ? round2(clrWeighted / litre) : 0,
      avgSnf: litre > 0 ? round2(snfWeighted / litre) : 0,
      avgRate: litre > 0 ? round2(amount / litre) : 0,
      amount: round2(amount),
      commission: round2(commission),
      netAmount: round2(netAmount),
    };
  };

  return {
    total: summarizeGroup(entries),
    cow: summarizeGroup(entries.filter((e) => e.milkType === 'Cow Milk')),
    buffalo: summarizeGroup(entries.filter((e) => e.milkType === 'Buffalo Milk')),
    sp: summarizeGroup(entries.filter((e) => e.milkType === 'SP Milk')),
  };
}

export function getTodayISO(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
}

export const MONTHS_LIST = [
  { value: 1, label: 'January (जनवरी)' },
  { value: 2, label: 'February (फरवरी)' },
  { value: 3, label: 'March (मार्च)' },
  { value: 4, label: 'April (अप्रैल)' },
  { value: 5, label: 'May (मई)' },
  { value: 6, label: 'June (जून)' },
  { value: 7, label: 'July (जुलाई)' },
  { value: 8, label: 'August (अगस्त)' },
  { value: 9, label: 'September (सितम्बर)' },
  { value: 10, label: 'October (अक्टूबर)' },
  { value: 11, label: 'November (नवम्बर)' },
  { value: 12, label: 'December (दिसम्बर)' },
];
