import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { Customer, CustomerPurchaseRate, MilkEntry } from '../types/dairy';
import { buildXlsxBuffer } from './excelExport';
import {
  buildAllCustomerPurchaseSummary,
  calculateKFat,
  resolvePurchaseEntryAmount,
} from './purchaseSummary';

const customers: Customer[] = [
  {
    id: 'c1',
    customerCode: 'C001',
    customerName: 'रमेश कुमार',
    mobileNumber: '9876543210',
    city: 'Gundau',
    address: '',
    openingBalance: 0,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  },
  {
    id: 'c2',
    customerCode: 'C002',
    customerName: 'Suresh Patel',
    mobileNumber: '9876543211',
    city: 'Gundau',
    address: '',
    openingBalance: 500,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  },
];

const purchaseRates: CustomerPurchaseRate[] = [
  {
    customerCode: 'C001',
    customerName: 'रमेश कुमार',
    buffaloFatRate: 8,
    cowFatRate: 7,
    spClrRate: 1.5,
    updatedAt: '2026-12-01T00:00:00Z',
  },
  {
    customerCode: 'C002',
    customerName: 'Suresh Patel',
    buffaloFatRate: 8.5,
    cowFatRate: 7.5,
    spClrRate: 1.6,
    updatedAt: '2026-12-01T00:00:00Z',
  },
];

function entry(
  id: string,
  slipNo: number,
  date: string,
  session: 'Morning' | 'Evening',
  customerCode: string,
  milkType: 'Buffalo Milk' | 'Cow Milk' | 'SP Milk',
  litre: number,
  fat: number,
  clr: number,
  rate: number,
  amount: number
): MilkEntry {
  return {
    id,
    slipNo,
    date,
    session,
    partyType: 'Customer',
    customerCode,
    customerName: customerCode,
    city: 'Gundau',
    milkType,
    litre,
    fat,
    clr,
    snf: 8.5,
    rate,
    amount,
    commission: 0,
    netAmount: amount,
    isManualRate: false,
    createdAt: `${date}T07:00:00Z`,
    updatedAt: `${date}T07:00:00Z`,
  };
}

const purchases: MilkEntry[] = [
  // C001 Buffalo Morning: 20 L @ 6.5% Fat => K Fat = 20 * 6.5 / 100 = 1.300; Saved Amt = 1040
  entry('e1', 1001, '2026-12-10', 'Morning', 'C001', 'Buffalo Milk', 20, 6.5, 28, 52, 1040),
  // C001 Cow Evening: 15 L @ 4.0% Fat => K Fat = 15 * 4.0 / 100 = 0.600; Saved Amt = 420
  entry('e2', 1002, '2026-12-10', 'Evening', 'C001', 'Cow Milk', 15, 4.0, 27, 28, 420),
  // C001 SP Morning next day: 10 L @ 0 Fat, 28 CLR => K Fat = 0; Saved Amt = 420
  entry('e3', 1003, '2026-12-11', 'Morning', 'C001', 'SP Milk', 10, 0, 28, 42, 420),
  // C002 Buffalo Morning: 12 L @ 7.0% Fat => K Fat = 0.840; amount=0 so falls back to C002 rate (7*8.5 = 59.5/L -> 714)
  entry('e4', 1004, '2026-12-11', 'Morning', 'C002', 'Buffalo Milk', 12, 7.0, 29, 0, 0),
];

// Test 1: K Fat formula = Litre * Fat / 100
assert.equal(calculateKFat(20, 6.5), 1.3);
assert.equal(calculateKFat(15, 4.0), 0.6);
assert.equal(calculateKFat(12, 7.0), 0.84);
assert.equal(calculateKFat(10, 0), 0);

// Test 2: Saved Amount + Rate Setup Fallback
assert.equal(resolvePurchaseEntryAmount(purchases[0], purchaseRates), 1040);
assert.equal(resolvePurchaseEntryAmount(purchases[3], purchaseRates), 714);

// Test 3: All Customers Consolidated Summary & Grand Totals
{
  const res = buildAllCustomerPurchaseSummary({
    purchases,
    customers,
    purchaseRates,
    filters: { dateFrom: '2026-12-01', dateTo: '2026-12-31', session: 'All', milkType: 'All' },
  });

  assert.equal(res.customerRows.length, 2);

  const c1 = res.customerRows[0];
  assert.equal(c1.srNo, 1);
  assert.equal(c1.customerCode, 'C001');
  assert.equal(c1.customerName, 'रमेश कुमार');
  assert.equal(c1.buffaloLitre, 20);
  assert.equal(c1.buffaloKFat, 1.3);
  assert.equal(c1.buffaloAmount, 1040);
  assert.equal(c1.cowLitre, 15);
  assert.equal(c1.cowKFat, 0.6);
  assert.equal(c1.cowAmount, 420);
  assert.equal(c1.spLitre, 10);
  assert.equal(c1.spAmount, 420);
  assert.equal(c1.totalLitre, 45);
  assert.equal(c1.totalKFat, 1.9);
  assert.equal(c1.grandTotalAmount, 1880);

  const c2 = res.customerRows[1];
  assert.equal(c2.srNo, 2);
  assert.equal(c2.buffaloLitre, 12);
  assert.equal(c2.buffaloKFat, 0.84);
  assert.equal(c2.buffaloAmount, 714);
  assert.equal(c2.totalLitre, 12);
  assert.equal(c2.totalKFat, 0.84);
  assert.equal(c2.grandTotalAmount, 714);

  // Grand Totals check
  assert.equal(res.grandTotals.totalBuffaloLitre, 32);
  assert.equal(res.grandTotals.totalCowLitre, 15);
  assert.equal(res.grandTotals.totalSpLitre, 10);
  assert.equal(res.grandTotals.totalLitre, 57);
  assert.equal(res.grandTotals.totalKFat, 2.74);
  assert.equal(res.grandTotals.totalPurchaseAmount, 2594);

  // Date-wise & Customer-wise breakdown: C001 on 2 dates + C002 on 1 date = 3 rows
  assert.equal(res.dateCustomerRows.length, 3);
}

// Test 4: Session Filter (Morning only)
{
  const res = buildAllCustomerPurchaseSummary({
    purchases,
    customers,
    purchaseRates,
    filters: { session: 'Morning' },
  });
  assert.equal(res.grandTotals.totalCowLitre, 0); // Cow was Evening
  assert.equal(res.grandTotals.totalBuffaloLitre, 32);
  assert.equal(res.grandTotals.totalSpLitre, 10);
  assert.equal(res.grandTotals.totalLitre, 42);
  assert.equal(res.grandTotals.totalPurchaseAmount, 2174);
}

// Test 5: Native Excel (.xlsx) generation check
{
  const buf = await buildXlsxBuffer({
    sheetName: 'All Customer Summary',
    headers: ['Sr. No.', 'Customer Code', 'Customer Name', 'Total Litre', 'Grand Total Amount'],
    rows: [[1, 'C001', 'रमेश कुमार', 45, 1880]],
    footerRow: ['', '', 'Grand Total', 45, 1880],
  });
  const loadedZip = await JSZip.loadAsync(buf);
  const sheetXml = await loadedZip.file('xl/worksheets/sheet1.xml')?.async('string');
  assert.ok(sheetXml && sheetXml.includes('रमेश कुमार'));
  assert.ok(sheetXml.includes('1880'));
}

console.log('ALL_PURCHASE_SUMMARY_TESTS_PASSED');
