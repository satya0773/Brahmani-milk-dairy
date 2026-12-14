import assert from 'node:assert/strict';
import { Customer, CustomerPayment, MilkEntry } from '../types/dairy';
import {
  aggregatePaymentReports,
  buildCustomerLedger,
  computePeriodBillPaymentSummary,
  getCustomerBalanceSummary,
  getNextReceiptNo,
  getPaymentReceiptBalances,
  previewPaymentImpact,
} from './paymentLedger';

function makeCustomer(code: string, name: string, openingBalance = 0): Customer {
  return {
    id: `cust_${code}`,
    customerCode: code,
    customerName: name,
    mobileNumber: '9876543210',
    city: 'Gundau',
    address: 'Main Road',
    openingBalance,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function makePurchase(
  id: string,
  slipNo: number,
  date: string,
  customerCode: string,
  netAmount: number,
  commission = 0
): MilkEntry {
  return {
    id,
    slipNo,
    date,
    session: 'Morning',
    partyType: 'Customer',
    customerCode,
    customerName: 'Ramesh',
    city: 'Gundau',
    milkType: 'Buffalo Milk',
    litre: 10,
    fat: 6.5,
    clr: 28,
    snf: 8.73,
    rate: 50,
    amount: netAmount - commission,
    commission,
    netAmount,
    isManualRate: false,
    createdAt: `${date}T08:00:00.000Z`,
    updatedAt: `${date}T08:00:00.000Z`,
  };
}

function makePayment(
  id: string,
  receiptNo: number,
  date: string,
  customerCode: string,
  amount: number,
  paymentMode: 'Cash' | 'Bank' | 'UPI' = 'Cash'
): CustomerPayment {
  return {
    id,
    receiptNo,
    date,
    customerCode,
    customerName: 'Ramesh',
    amount,
    paymentMode,
    referenceNo: paymentMode === 'Cash' ? '' : `TXN${receiptNo}`,
    remarks: 'Milk payment',
    createdAt: `${date}T12:00:00.000Z`,
    updatedAt: `${date}T12:00:00.000Z`,
  };
}

// Test 1: User's Exact Example (Total Bill 50,000, Prev Payment 10,000, Today Payment 15,000 -> Remaining 25,000)
{
  const cust = makeCustomer('C001', 'Ramesh Kumar', 0);
  const purchases = [
    makePurchase('p1', 1, '2026-12-01', 'C001', 30000),
    makePurchase('p2', 2, '2026-12-10', 'C001', 20000),
  ];
  const prevPayment = makePayment('pay1', 1, '2026-12-05', 'C001', 10000, 'Cash');
  const todayPayment = makePayment('pay2', 2, '2026-12-14', 'C001', 15000, 'UPI');

  const beforeToday = getCustomerBalanceSummary(cust, purchases, [prevPayment]);
  assert.equal(beforeToday.totalBillAmount, 50000);
  assert.equal(beforeToday.totalPaid, 10000);
  assert.equal(beforeToday.netOutstanding, 40000);

  const preview = previewPaymentImpact(beforeToday.netOutstanding, 15000);
  assert.equal(preview.oldOutstanding, 40000);
  assert.equal(preview.newOutstanding, 25000);
  assert.equal(preview.isOverpayment, false);
  assert.equal(preview.excessAdvance, 0);

  const afterToday = getCustomerBalanceSummary(cust, purchases, [prevPayment, todayPayment]);
  assert.equal(afterToday.totalPaid, 25000);
  assert.equal(afterToday.netOutstanding, 25000);

  const receipt = getPaymentReceiptBalances(cust, purchases, [prevPayment, todayPayment], todayPayment);
  assert.equal(receipt.oldOutstanding, 40000);
  assert.equal(receipt.newOutstanding, 25000);
}

// Test 2: Opening Balance + Partial Payments + Full Payment
{
  const cust = makeCustomer('C002', 'Suresh', 2000);
  const purchases = [
    makePurchase('p1', 1, '2026-12-01', 'C002', 12500),
    makePurchase('p2', 2, '2026-12-02', 'C002', 5500),
  ];
  const pay1 = makePayment('pay1', 1, '2026-12-03', 'C002', 8000, 'Bank');
  const pay2 = makePayment('pay2', 2, '2026-12-04', 'C002', 4500, 'Cash');

  const partial = getCustomerBalanceSummary(cust, purchases, [pay1, pay2]);
  assert.equal(partial.openingBalance, 2000);
  assert.equal(partial.milkPurchaseBill, 18000);
  assert.equal(partial.totalBillAmount, 20000);
  assert.equal(partial.totalPaid, 12500);
  assert.equal(partial.netOutstanding, 7500);

  const pay3 = makePayment('pay3', 3, '2026-12-05', 'C002', 7500, 'UPI');
  const full = getCustomerBalanceSummary(cust, purchases, [pay1, pay2, pay3]);
  assert.equal(full.netOutstanding, 0);
  assert.equal(full.payableOutstanding, 0);
  assert.equal(full.advanceCredit, 0);
}

// Test 3: Overpayment Warning & Advance Carry-Forward
{
  const cust = makeCustomer('C003', 'Mahesh', 0);
  const purchases = [makePurchase('p1', 1, '2026-12-01', 'C003', 5000)];
  const preview = previewPaymentImpact(5000, 6500);
  assert.equal(preview.isOverpayment, true);
  assert.equal(preview.excessAdvance, 1500);
  assert.equal(preview.newOutstanding, -1500);
  assert.equal(preview.remainingPayable, 0);
  assert.equal(preview.resultingAdvanceCredit, 1500);

  const pay1 = makePayment('pay1', 1, '2026-12-02', 'C003', 6500);
  const afterOverpay = getCustomerBalanceSummary(cust, purchases, [pay1]);
  assert.equal(afterOverpay.netOutstanding, -1500);
  assert.equal(afterOverpay.advanceCredit, 1500);

  // Subsequent milk purchase of 2000 consumes 1500 advance -> 500 payable
  const afterNextBill = getCustomerBalanceSummary(
    cust,
    [...purchases, makePurchase('p2', 2, '2026-12-03', 'C003', 2000)],
    [pay1]
  );
  assert.equal(afterNextBill.netOutstanding, 500);
  assert.equal(afterNextBill.advanceCredit, 0);
}

// Test 4: No Double-Deduction on Period Bill
{
  const cust = makeCustomer('C004', 'Dinesh', 1000);
  const purchases = [
    makePurchase('p1', 1, '2026-11-20', 'C004', 4000), // prior
    makePurchase('p2', 2, '2026-12-05', 'C004', 10000), // period
  ];
  const payments = [
    makePayment('pay1', 1, '2026-11-25', 'C004', 2000), // prior
    makePayment('pay2', 2, '2026-12-10', 'C004', 5000), // period
  ];

  const periodSummary = computePeriodBillPaymentSummary({
    customer: cust,
    purchases,
    payments,
    dateFrom: '2026-12-01',
    dateTo: '2026-12-31',
    currentPeriodBill: 10000,
  });

  // Prior Outstanding = 1000 + 4000 - 2000 = 3000
  assert.equal(periodSummary.autoPreviousBalance, 3000);
  // Total Bill Payable = 3000 + 10000 = 13000
  assert.equal(periodSummary.totalBillPayable, 13000);
  // Period Paid = 5000 (prior 2000 NOT deducted twice!)
  assert.equal(periodSummary.periodPaid, 5000);
  // Remaining = 13000 - 5000 = 8000 == All-time (1000 + 14000 - 7000)
  assert.equal(periodSummary.remainingBalance, 8000);
  assert.equal(periodSummary.allTimeOutstanding, 8000);
}

// Test 5: Payment Edit & Delete Recalculation
{
  const cust = makeCustomer('C005', 'Kailash', 0);
  const purchases = [makePurchase('p1', 1, '2026-12-01', 'C005', 13000)];
  const pay1 = makePayment('pay1', 1, '2026-12-05', 'C005', 5000);

  // Editing pay1: exclude pay1 to get oldOutstanding before edit
  const beforeEdit = getCustomerBalanceSummary(cust, purchases, [pay1], 'pay1');
  assert.equal(beforeEdit.netOutstanding, 13000);

  // Save edited amount 3000
  const editedPay1 = { ...pay1, amount: 3000 };
  const afterEdit = getCustomerBalanceSummary(cust, purchases, [editedPay1]);
  assert.equal(afterEdit.netOutstanding, 10000);

  // Delete payment -> empty payments array
  const afterDelete = getCustomerBalanceSummary(cust, purchases, []);
  assert.equal(afterDelete.netOutstanding, 13000);
}

// Test 6: Chronological Running Ledger & Report Aggregations
{
  const c1 = makeCustomer('C001', 'Ramesh', 500);
  const c2 = makeCustomer('C002', 'Suresh', 0);
  const purchases = [
    makePurchase('p1', 1, '2026-12-01', 'C001', 2500),
    makePurchase('p2', 2, '2026-12-03', 'C001', 1500),
    makePurchase('p3', 3, '2026-12-03', 'C002', 4000),
  ];
  const payments = [
    makePayment('pay1', 1, '2026-12-02', 'C001', 1200, 'Cash'),
    makePayment('pay2', 2, '2026-12-03', 'C001', 800, 'UPI'),
    makePayment('pay3', 3, '2026-12-03', 'C002', 1500, 'Bank'),
  ];

  const ledger = buildCustomerLedger({ customer: c1, purchases, payments });
  assert.equal(ledger.openingBalance, 500);
  assert.equal(ledger.milkPurchaseBill, 4000);
  assert.equal(ledger.totalBillAmount, 4500);
  assert.equal(ledger.totalPaid, 2000);
  assert.equal(ledger.closingBalance, 2500);
  assert.deepEqual(
    ledger.entries.map((e) => e.runningBalance),
    [3000, 1800, 3300, 2500]
  );

  const report = aggregatePaymentReports({
    customers: [c1, c2],
    purchases,
    payments,
    dateFrom: '2026-12-01',
    dateTo: '2026-12-14',
  });
  assert.equal(report.totals.count, 3);
  assert.equal(report.totals.cashAmount, 1200);
  assert.equal(report.totals.upiAmount, 800);
  assert.equal(report.totals.bankAmount, 1500);
  assert.equal(report.totals.totalAmount, 3500);
  assert.equal(report.dateWiseRows.length, 2);
  assert.equal(report.customerWiseRows.length, 2);
  assert.equal(getNextReceiptNo(payments), 4);
}

console.log('ALL_PAYMENT_LEDGER_TESTS_PASSED');
