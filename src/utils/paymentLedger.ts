import { Customer, CustomerPayment, MilkEntry, PaymentMode } from '../types/dairy';
import { round2 } from './calculations';

export interface CustomerBalanceSummary {
  customerCode: string;
  customerName: string;
  openingBalance: number;
  milkPurchaseBill: number;
  totalBillAmount: number;
  totalPaid: number;
  netOutstanding: number; // Positive = Dairy owes customer; Negative = Advance paid to customer
  payableOutstanding: number; // max(0, netOutstanding)
  advanceCredit: number; // max(0, -netOutstanding)
  purchaseCount: number;
  paymentCount: number;
}

export interface PaymentImpactPreview {
  oldOutstanding: number;
  paymentAmount: number;
  newOutstanding: number;
  remainingPayable: number;
  resultingAdvanceCredit: number;
  isOverpayment: boolean;
  excessAdvance: number;
}

export interface PeriodBillPaymentSummary {
  openingBalance: number;
  priorPurchases: number;
  priorPayments: number;
  autoPreviousBalance: number;
  effectivePreviousBalance: number;
  currentPeriodBill: number;
  manualAdvance: number;
  totalBillPayable: number;
  periodPaid: number;
  remainingBalance: number;
  allTimeOutstanding: number;
}

export interface LedgerRow {
  id: string;
  date: string;
  entryType: 'Purchase' | 'Payment';
  refLabel: string;
  particulars: string;
  modeOrMilkType: string;
  creditBill: number; // Increases balance owed to customer
  debitPaid: number; // Decreases balance owed to customer
  runningBalance: number;
  paymentRecord?: CustomerPayment;
}

export interface CustomerLedgerResult {
  customerCode: string;
  customerName: string;
  openingBalance: number;
  broughtForwardBalance: number;
  milkPurchaseBill: number;
  totalBillAmount: number;
  totalPaid: number;
  paymentCount: number;
  closingBalance: number;
  entries: LedgerRow[];
}

export interface DateWisePaymentRow {
  date: string;
  count: number;
  cashAmount: number;
  bankAmount: number;
  upiAmount: number;
  totalAmount: number;
}

export interface CustomerWisePaymentRow {
  customerCode: string;
  customerName: string;
  mobileNumber: string;
  city: string;
  openingBalance: number;
  milkPurchaseBill: number;
  totalBillAmount: number;
  paymentCount: number;
  periodPaid: number;
  allTimePaid: number;
  closingOutstanding: number;
}

function normCode(code: string): string {
  return code.trim().toLowerCase();
}

export function getNextReceiptNo(payments: CustomerPayment[]): number {
  let maxNo = 0;
  for (const p of payments) {
    if (Number.isFinite(p.receiptNo) && p.receiptNo > maxNo) {
      maxNo = p.receiptNo;
    }
  }
  return maxNo + 1;
}

export function getCustomerBalanceSummary(
  customer: Customer | undefined,
  purchases: MilkEntry[],
  payments: CustomerPayment[],
  excludePaymentId?: string
): CustomerBalanceSummary {
  const code = customer?.customerCode ?? '';
  const key = normCode(code);
  const openingBalance = round2(customer?.openingBalance ?? 0);

  let milkPurchaseBill = 0;
  let purchaseCount = 0;
  if (key) {
    for (const p of purchases) {
      if (normCode(p.customerCode) === key) {
        const amt = Number.isFinite(p.netAmount) ? p.netAmount : p.amount || 0;
        milkPurchaseBill += amt;
        purchaseCount += 1;
      }
    }
  }
  milkPurchaseBill = round2(milkPurchaseBill);

  let totalPaid = 0;
  let paymentCount = 0;
  if (key) {
    for (const pay of payments) {
      if (excludePaymentId && pay.id === excludePaymentId) continue;
      if (normCode(pay.customerCode) === key) {
        totalPaid += Number(pay.amount) || 0;
        paymentCount += 1;
      }
    }
  }
  totalPaid = round2(totalPaid);

  const totalBillAmount = round2(openingBalance + milkPurchaseBill);
  const netOutstanding = round2(totalBillAmount - totalPaid);

  return {
    customerCode: code,
    customerName: customer?.customerName ?? '',
    openingBalance,
    milkPurchaseBill,
    totalBillAmount,
    totalPaid,
    netOutstanding,
    payableOutstanding: netOutstanding > 0 ? netOutstanding : 0,
    advanceCredit: netOutstanding < 0 ? round2(Math.abs(netOutstanding)) : 0,
    purchaseCount,
    paymentCount,
  };
}

export function previewPaymentImpact(
  oldOutstanding: number,
  paymentAmount: number
): PaymentImpactPreview {
  const safeOld = round2(oldOutstanding);
  const safePay = Math.max(0, round2(paymentAmount));
  const newOutstanding = round2(safeOld - safePay);
  const payableBefore = Math.max(0, safeOld);
  const isOverpayment = safePay > payableBefore && safePay > 0;
  const excessAdvance = isOverpayment ? round2(safePay - payableBefore) : 0;

  return {
    oldOutstanding: safeOld,
    paymentAmount: safePay,
    newOutstanding,
    remainingPayable: newOutstanding > 0 ? newOutstanding : 0,
    resultingAdvanceCredit: newOutstanding < 0 ? round2(Math.abs(newOutstanding)) : 0,
    isOverpayment,
    excessAdvance,
  };
}

/**
 * Computes period bill + payment reconciliation WITHOUT double-deducting prior payments.
 */
export function computePeriodBillPaymentSummary(params: {
  customer: Customer | undefined;
  purchases: MilkEntry[];
  payments: CustomerPayment[];
  dateFrom: string;
  dateTo: string;
  currentPeriodBill: number;
  manualAdvance?: number;
  manualPreviousBalance?: number | null;
}): PeriodBillPaymentSummary {
  const {
    customer,
    purchases,
    payments,
    dateFrom,
    dateTo,
    currentPeriodBill,
    manualAdvance = 0,
    manualPreviousBalance = null,
  } = params;

  const code = customer?.customerCode ?? '';
  const key = normCode(code);
  const openingBalance = round2(customer?.openingBalance ?? 0);

  let priorPurchases = 0;
  let allPurchases = 0;
  for (const p of purchases) {
    if (!key || normCode(p.customerCode) !== key) continue;
    const amt = Number.isFinite(p.netAmount) ? p.netAmount : p.amount || 0;
    allPurchases += amt;
    if (dateFrom && p.date < dateFrom) {
      priorPurchases += amt;
    }
  }
  priorPurchases = round2(priorPurchases);
  allPurchases = round2(allPurchases);

  let priorPayments = 0;
  let periodPaid = 0;
  let allPayments = 0;
  for (const pay of payments) {
    if (!key || normCode(pay.customerCode) !== key) continue;
    const amt = Number(pay.amount) || 0;
    allPayments += amt;
    if (dateFrom && pay.date < dateFrom) {
      priorPayments += amt;
    } else if ((!dateFrom || pay.date >= dateFrom) && (!dateTo || pay.date <= dateTo)) {
      periodPaid += amt;
    }
  }
  priorPayments = round2(priorPayments);
  periodPaid = round2(periodPaid);
  allPayments = round2(allPayments);

  const autoPreviousBalance = round2(openingBalance + priorPurchases - priorPayments);
  const effectivePreviousBalance =
    manualPreviousBalance !== null && Number.isFinite(manualPreviousBalance)
      ? round2(manualPreviousBalance)
      : autoPreviousBalance;

  const safeCurrentBill = round2(currentPeriodBill);
  const safeManualAdv = round2(manualAdvance);
  const totalBillPayable = round2(effectivePreviousBalance + safeCurrentBill - safeManualAdv);
  const remainingBalance = round2(totalBillPayable - periodPaid);
  const allTimeOutstanding = round2(openingBalance + allPurchases - allPayments);

  return {
    openingBalance,
    priorPurchases,
    priorPayments,
    autoPreviousBalance,
    effectivePreviousBalance,
    currentPeriodBill: safeCurrentBill,
    manualAdvance: safeManualAdv,
    totalBillPayable,
    periodPaid,
    remainingBalance,
    allTimeOutstanding,
  };
}

export function buildCustomerLedger(params: {
  customer: Customer | undefined;
  purchases: MilkEntry[];
  payments: CustomerPayment[];
  dateFrom?: string;
  dateTo?: string;
}): CustomerLedgerResult {
  const { customer, purchases, payments, dateFrom = '', dateTo = '' } = params;
  const code = customer?.customerCode ?? '';
  const key = normCode(code);
  const openingBalance = round2(customer?.openingBalance ?? 0);

  let priorPurchases = 0;
  let priorPayments = 0;

  const scopedPurchases: MilkEntry[] = [];
  for (const p of purchases) {
    if (!key || normCode(p.customerCode) !== key) continue;
    if (dateFrom && p.date < dateFrom) {
      priorPurchases += Number.isFinite(p.netAmount) ? p.netAmount : p.amount || 0;
      continue;
    }
    if (dateTo && p.date > dateTo) continue;
    scopedPurchases.push(p);
  }

  const scopedPayments: CustomerPayment[] = [];
  for (const pay of payments) {
    if (!key || normCode(pay.customerCode) !== key) continue;
    if (dateFrom && pay.date < dateFrom) {
      priorPayments += Number(pay.amount) || 0;
      continue;
    }
    if (dateTo && pay.date > dateTo) continue;
    scopedPayments.push(pay);
  }

  const broughtForwardBalance = dateFrom
    ? round2(openingBalance + priorPurchases - priorPayments)
    : openingBalance;

  type RawItem =
    | {
        sortDate: string;
        sortKind: 0;
        sortSeq: number;
        purchase: MilkEntry;
      }
    | {
        sortDate: string;
        sortKind: 1;
        sortSeq: number;
        payment: CustomerPayment;
      };

  const rawItems: RawItem[] = [
    ...scopedPurchases.map((purchase) => ({
      sortDate: purchase.date,
      sortKind: 0 as const,
      sortSeq: purchase.slipNo,
      purchase,
    })),
    ...scopedPayments.map((payment) => ({
      sortDate: payment.date,
      sortKind: 1 as const,
      sortSeq: payment.receiptNo,
      payment,
    })),
  ];

  rawItems.sort((a, b) => {
    if (a.sortDate !== b.sortDate) return a.sortDate.localeCompare(b.sortDate);
    if (a.sortKind !== b.sortKind) return a.sortKind - b.sortKind;
    return a.sortSeq - b.sortSeq;
  });

  let running = broughtForwardBalance;
  let milkPurchaseBill = 0;
  let totalPaid = 0;

  const entries: LedgerRow[] = rawItems.map((item) => {
    if (item.sortKind === 0) {
      const p = item.purchase;
      const credit = round2(Number.isFinite(p.netAmount) ? p.netAmount : p.amount || 0);
      milkPurchaseBill += credit;
      running = round2(running + credit);
      return {
        id: `pur_${p.id}`,
        date: p.date,
        entryType: 'Purchase',
        refLabel: `Slip #${p.slipNo}`,
        particulars: `${p.session} · ${p.litre.toFixed(2)} L @ Fat ${p.fat.toFixed(1)}%`,
        modeOrMilkType: p.milkType,
        creditBill: credit,
        debitPaid: 0,
        runningBalance: running,
      };
    }

    const pay = item.payment;
    const debit = round2(pay.amount);
    totalPaid += debit;
    running = round2(running - debit);
    return {
      id: `pay_${pay.id}`,
      date: pay.date,
      entryType: 'Payment',
      refLabel: `Rcpt #${String(pay.receiptNo).padStart(4, '0')}`,
      particulars: [pay.referenceNo ? `Ref: ${pay.referenceNo}` : '', pay.remarks]
        .filter(Boolean)
        .join(' · ') || 'Payment to Customer',
      modeOrMilkType: pay.paymentMode,
      creditBill: 0,
      debitPaid: debit,
      runningBalance: running,
      paymentRecord: pay,
    };
  });

  milkPurchaseBill = round2(milkPurchaseBill);
  totalPaid = round2(totalPaid);
  const totalBillAmount = round2(broughtForwardBalance + milkPurchaseBill);
  const closingBalance = round2(totalBillAmount - totalPaid);

  return {
    customerCode: code,
    customerName: customer?.customerName ?? '',
    openingBalance,
    broughtForwardBalance,
    milkPurchaseBill,
    totalBillAmount,
    totalPaid,
    paymentCount: scopedPayments.length,
    closingBalance,
    entries,
  };
}

/**
 * Computes exact Old Outstanding (before this payment) and Remaining Balance (after this payment)
 * as of the target payment's chronological position in the customer's ledger.
 */
export function getPaymentReceiptBalances(
  customer: Customer | undefined,
  purchases: MilkEntry[],
  payments: CustomerPayment[],
  targetPayment: CustomerPayment
): { oldOutstanding: number; newOutstanding: number } {
  const key = normCode(targetPayment.customerCode);
  const opening = round2(customer?.openingBalance ?? 0);

  let billsUpToReceipt = 0;
  for (const p of purchases) {
    if (normCode(p.customerCode) !== key) continue;
    if (p.date <= targetPayment.date) {
      billsUpToReceipt += Number.isFinite(p.netAmount) ? p.netAmount : p.amount || 0;
    }
  }

  const orderedCustPayments = payments
    .filter((pay) => normCode(pay.customerCode) === key)
    .sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      if (a.receiptNo !== b.receiptNo) return a.receiptNo - b.receiptNo;
      return a.createdAt.localeCompare(b.createdAt);
    });

  let paymentsBeforeTarget = 0;
  for (const pay of orderedCustPayments) {
    if (pay.id === targetPayment.id) break;
    if (
      pay.date < targetPayment.date ||
      (pay.date === targetPayment.date && pay.receiptNo <= targetPayment.receiptNo)
    ) {
      paymentsBeforeTarget += Number(pay.amount) || 0;
    }
  }

  const oldOutstanding = round2(opening + billsUpToReceipt - paymentsBeforeTarget);
  const newOutstanding = round2(oldOutstanding - (Number(targetPayment.amount) || 0));
  return { oldOutstanding, newOutstanding };
}

export function aggregatePaymentReports(params: {
  customers: Customer[];
  purchases: MilkEntry[];
  payments: CustomerPayment[];
  dateFrom?: string;
  dateTo?: string;
  customerCode?: string;
  paymentMode?: 'All' | PaymentMode;
  searchQuery?: string;
}): {
  filteredPayments: CustomerPayment[];
  dateWiseRows: DateWisePaymentRow[];
  customerWiseRows: CustomerWisePaymentRow[];
  totals: {
    count: number;
    cashAmount: number;
    bankAmount: number;
    upiAmount: number;
    totalAmount: number;
  };
} {
  const {
    customers,
    purchases,
    payments,
    dateFrom = '',
    dateTo = '',
    customerCode = '',
    paymentMode = 'All',
    searchQuery = '',
  } = params;

  const q = searchQuery.trim().toLowerCase();
  const filterKey = normCode(customerCode);

  const filteredPayments = payments
    .filter((pay) => {
      if (dateFrom && pay.date < dateFrom) return false;
      if (dateTo && pay.date > dateTo) return false;
      if (filterKey && normCode(pay.customerCode) !== filterKey) return false;
      if (paymentMode !== 'All' && pay.paymentMode !== paymentMode) return false;
      if (q) {
        const hit =
          pay.customerCode.toLowerCase().includes(q) ||
          pay.customerName.toLowerCase().includes(q) ||
          pay.referenceNo.toLowerCase().includes(q) ||
          pay.remarks.toLowerCase().includes(q) ||
          String(pay.receiptNo).includes(q);
        if (!hit) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return b.receiptNo - a.receiptNo;
    });

  // Date-wise aggregation
  const dateMap = new Map<string, DateWisePaymentRow>();
  let cashTotal = 0;
  let bankTotal = 0;
  let upiTotal = 0;
  let grandTotal = 0;

  for (const pay of filteredPayments) {
    const row = dateMap.get(pay.date) ?? {
      date: pay.date,
      count: 0,
      cashAmount: 0,
      bankAmount: 0,
      upiAmount: 0,
      totalAmount: 0,
    };
    const amt = round2(pay.amount);
    row.count += 1;
    if (pay.paymentMode === 'Cash') {
      row.cashAmount = round2(row.cashAmount + amt);
      cashTotal += amt;
    } else if (pay.paymentMode === 'Bank') {
      row.bankAmount = round2(row.bankAmount + amt);
      bankTotal += amt;
    } else {
      row.upiAmount = round2(row.upiAmount + amt);
      upiTotal += amt;
    }
    row.totalAmount = round2(row.totalAmount + amt);
    grandTotal += amt;
    dateMap.set(pay.date, row);
  }

  const dateWiseRows = Array.from(dateMap.values()).sort((a, b) =>
    b.date.localeCompare(a.date)
  );

  // Customer-wise aggregation
  const customerWiseRows: CustomerWisePaymentRow[] = customers
    .filter((c) => (!filterKey ? true : normCode(c.customerCode) === filterKey))
    .filter((c) => {
      if (!q) return true;
      return (
        c.customerCode.toLowerCase().includes(q) ||
        c.customerName.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q)
      );
    })
    .map((cust) => {
      const bal = getCustomerBalanceSummary(cust, purchases, payments);
      const periodCustPayments = filteredPayments.filter(
        (p) => normCode(p.customerCode) === normCode(cust.customerCode)
      );
      const periodPaid = round2(
        periodCustPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
      );
      return {
        customerCode: cust.customerCode,
        customerName: cust.customerName,
        mobileNumber: cust.mobileNumber,
        city: cust.city,
        openingBalance: bal.openingBalance,
        milkPurchaseBill: bal.milkPurchaseBill,
        totalBillAmount: bal.totalBillAmount,
        paymentCount: periodCustPayments.length,
        periodPaid,
        allTimePaid: bal.totalPaid,
        closingOutstanding: bal.netOutstanding,
      };
    });

  return {
    filteredPayments,
    dateWiseRows,
    customerWiseRows,
    totals: {
      count: filteredPayments.length,
      cashAmount: round2(cashTotal),
      bankAmount: round2(bankTotal),
      upiAmount: round2(upiTotal),
      totalAmount: round2(grandTotal),
    },
  };
}
