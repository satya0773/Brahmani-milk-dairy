import {
  AlertTriangle,
  Banknote,
  BookOpen,
  CreditCard,
  Download,
  Edit2,
  FileBarChart2,
  Printer,
  Receipt,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppSettings,
  Customer,
  CustomerPayment,
  MilkEntry,
  PaymentMode,
} from '../types/dairy';
import {
  formatCurrency,
  formatDisplayDate,
  getTodayISO,
  round2,
} from '../utils/calculations';
import {
  aggregatePaymentReports,
  buildCustomerLedger,
  getCustomerBalanceSummary,
  getNextReceiptNo,
  getPaymentReceiptBalances,
  previewPaymentImpact,
} from '../utils/paymentLedger';
import { exportElementToPdf } from '../utils/pdfExport';
import { triggerPlatformPrint } from '../utils/platformBridge';
import { ConfirmDialog } from './ConfirmDialog';

export type PaymentWorkspaceTab = 'entry' | 'ledger' | 'reports';

interface CustomerPaymentWorkspaceProps {
  settings: AppSettings;
  customers: Customer[];
  purchases: MilkEntry[];
  payments: CustomerPayment[];
  initialTab?: PaymentWorkspaceTab;
  onSavePayment: (payment: CustomerPayment) => Promise<void>;
  onDeletePayment: (id: string) => Promise<void>;
}

export const CustomerPaymentWorkspace: React.FC<CustomerPaymentWorkspaceProps> = ({
  settings,
  customers,
  purchases,
  payments,
  initialTab = 'entry',
  onSavePayment,
  onDeletePayment,
}) => {
  const today = getTodayISO();
  const monthStart = `${today.slice(0, 7)}-01`;

  const [activeTab, setActiveTab] = useState<PaymentWorkspaceTab>(initialTab);
  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Payment Entry State
  const [selectedCustomerCode, setSelectedCustomerCode] = useState<string>(
    customers[0]?.customerCode ?? ''
  );
  const [paymentDate, setPaymentDate] = useState<string>(today);
  const [paymentAmountInput, setPaymentAmountInput] = useState<string>('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('Cash');
  const [referenceNo, setReferenceNo] = useState<string>('');
  const [remarks, setRemarks] = useState<string>('');
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [historyScope, setHistoryScope] = useState<'selected' | 'all'>('selected');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [pendingDelete, setPendingDelete] = useState<CustomerPayment | null>(null);

  // Receipt Modal State
  const [receiptPayment, setReceiptPayment] = useState<CustomerPayment | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const receiptRef = useRef<HTMLDivElement>(null);

  // Ledger Tab State
  const [ledgerCustomerCode, setLedgerCustomerCode] = useState<string>(
    customers[0]?.customerCode ?? ''
  );
  const [ledgerDateFrom, setLedgerDateFrom] = useState<string>('');
  const [ledgerDateTo, setLedgerDateTo] = useState<string>('');
  const ledgerPrintRef = useRef<HTMLDivElement>(null);

  // Reports Tab State
  const [reportView, setReportView] = useState<'date-wise' | 'customer-wise' | 'register'>(
    'date-wise'
  );
  const [reportDateFrom, setReportDateFrom] = useState<string>(monthStart);
  const [reportDateTo, setReportDateTo] = useState<string>(today);
  const [reportCustomerCode, setReportCustomerCode] = useState<string>('');
  const [reportModeFilter, setReportModeFilter] = useState<'All' | PaymentMode>('All');
  const [reportSearch, setReportSearch] = useState<string>('');
  const reportPrintRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!selectedCustomerCode && customers.length > 0) {
      setSelectedCustomerCode(customers[0].customerCode);
    }
    if (!ledgerCustomerCode && customers.length > 0) {
      setLedgerCustomerCode(customers[0].customerCode);
    }
  }, [customers, selectedCustomerCode, ledgerCustomerCode]);

  const selectedCustomer = useMemo(
    () =>
      customers.find(
        (c) => c.customerCode.toLowerCase() === selectedCustomerCode.toLowerCase()
      ),
    [customers, selectedCustomerCode]
  );

  // Precomputed balance summary for each customer (for dropdown display & quick overview)
  const customerSummaryMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getCustomerBalanceSummary>>();
    for (const c of customers) {
      map.set(c.customerCode.toLowerCase(), getCustomerBalanceSummary(c, purchases, payments));
    }
    return map;
  }, [customers, purchases, payments]);

  // Active customer summary (excludes payment currently being edited so old amount isn't double-counted)
  const customerBalance = useMemo(
    () =>
      getCustomerBalanceSummary(
        selectedCustomer,
        purchases,
        payments,
        editingPaymentId ?? undefined
      ),
    [selectedCustomer, purchases, payments, editingPaymentId]
  );

  const parsedPayAmount = round2(parseFloat(paymentAmountInput) || 0);
  const paymentPreview = useMemo(
    () => previewPaymentImpact(customerBalance.netOutstanding, parsedPayAmount),
    [customerBalance.netOutstanding, parsedPayAmount]
  );

  const visibleHistoryPayments = useMemo(() => {
    if (historyScope === 'all') return payments;
    if (!selectedCustomerCode) return [];
    return payments.filter(
      (p) => p.customerCode.toLowerCase() === selectedCustomerCode.toLowerCase()
    );
  }, [payments, historyScope, selectedCustomerCode]);

  const resetForm = (keepCustomer = true) => {
    setEditingPaymentId(null);
    setPaymentDate(today);
    setPaymentAmountInput('');
    setPaymentMode('Cash');
    setReferenceNo('');
    setRemarks('');
    if (!keepCustomer && customers[0]) {
      setSelectedCustomerCode(customers[0].customerCode);
    }
  };

  const handleSavePaymentSubmit = async (openReceiptAfterSave = false) => {
    setFeedback(null);
    if (!selectedCustomer) {
      setFeedback({ type: 'error', text: 'कृपया पहले Customer चुनें।' });
      return;
    }
    if (!paymentDate) {
      setFeedback({ type: 'error', text: 'कृपया Payment Date चुनें।' });
      return;
    }
    if (!Number.isFinite(parsedPayAmount) || parsedPayAmount <= 0) {
      setFeedback({
        type: 'error',
        text: 'कृपया 0 से अधिक वैध Payment Amount भरें।',
      });
      return;
    }

    const existing = editingPaymentId
      ? payments.find((p) => p.id === editingPaymentId)
      : undefined;
    const nowIso = new Date().toISOString();

    const record: CustomerPayment = {
      id: existing?.id ?? `pay_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      receiptNo: existing?.receiptNo ?? getNextReceiptNo(payments),
      date: paymentDate,
      customerCode: selectedCustomer.customerCode,
      customerName: selectedCustomer.customerName,
      amount: parsedPayAmount,
      paymentMode,
      referenceNo: referenceNo.trim(),
      remarks: remarks.trim(),
      createdAt: existing?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };

    await onSavePayment(record);

    setFeedback({
      type: 'success',
      text: existing
        ? `Receipt #${String(record.receiptNo).padStart(4, '0')} अपडेट हो गया और Outstanding दोबारा Calculate हो गया।`
        : `Receipt #${String(record.receiptNo).padStart(4, '0')} (${formatCurrency(record.amount)}) सफलतापूर्वक सेव हो गया।`,
    });

    resetForm(true);
    if (openReceiptAfterSave) {
      setReceiptPayment(record);
    }
  };

  const handleStartEdit = (pay: CustomerPayment) => {
    setEditingPaymentId(pay.id);
    setSelectedCustomerCode(pay.customerCode);
    setPaymentDate(pay.date);
    setPaymentAmountInput(String(pay.amount));
    setPaymentMode(pay.paymentMode);
    setReferenceNo(pay.referenceNo);
    setRemarks(pay.remarks);
    setActiveTab('entry');
    setFeedback(null);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    await onDeletePayment(pendingDelete.id);
    if (editingPaymentId === pendingDelete.id) {
      resetForm(true);
    }
    setFeedback({
      type: 'success',
      text: `Receipt #${String(pendingDelete.receiptNo).padStart(4, '0')} हटा दिया गया और Outstanding दोबारा Calculate हो गया।`,
    });
    setPendingDelete(null);
  };

  const handlePrintLatestReceipt = () => {
    const latestForCustomer = payments.find(
      (p) => p.customerCode.toLowerCase() === selectedCustomerCode.toLowerCase()
    );
    if (latestForCustomer) {
      setReceiptPayment(latestForCustomer);
    } else {
      setFeedback({
        type: 'error',
        text: 'इस Customer की अभी कोई सेव Payment Receipt नहीं है। पहले Save Payment करें या Save & Print दबाएं।',
      });
    }
  };

  const receiptCustomer = useMemo(
    () =>
      receiptPayment
        ? customers.find(
            (c) => c.customerCode.toLowerCase() === receiptPayment.customerCode.toLowerCase()
          )
        : undefined,
    [customers, receiptPayment]
  );

  const receiptBalances = useMemo(() => {
    if (!receiptPayment) return { oldOutstanding: 0, newOutstanding: 0 };
    return getPaymentReceiptBalances(receiptCustomer, purchases, payments, receiptPayment);
  }, [receiptCustomer, purchases, payments, receiptPayment]);

  // Ledger computation
  const ledgerCustomer = useMemo(
    () =>
      customers.find(
        (c) => c.customerCode.toLowerCase() === ledgerCustomerCode.toLowerCase()
      ),
    [customers, ledgerCustomerCode]
  );

  const ledgerData = useMemo(
    () =>
      buildCustomerLedger({
        customer: ledgerCustomer,
        purchases,
        payments,
        dateFrom: ledgerDateFrom,
        dateTo: ledgerDateTo,
      }),
    [ledgerCustomer, purchases, payments, ledgerDateFrom, ledgerDateTo]
  );

  // Reports computation
  const reportData = useMemo(
    () =>
      aggregatePaymentReports({
        customers,
        purchases,
        payments,
        dateFrom: reportDateFrom,
        dateTo: reportDateTo,
        customerCode: reportCustomerCode,
        paymentMode: reportModeFilter,
        searchQuery: reportSearch,
      }),
    [
      customers,
      purchases,
      payments,
      reportDateFrom,
      reportDateTo,
      reportCustomerCode,
      reportModeFilter,
      reportSearch,
    ]
  );

  const handleExportReceiptPdf = async () => {
    if (!receiptRef.current || !receiptPayment) return;
    setExportingPdf(true);
    try {
      await exportElementToPdf(
        receiptRef.current,
        `Payment_Receipt_${receiptPayment.customerCode}_${String(receiptPayment.receiptNo).padStart(4, '0')}`,
        'portrait'
      );
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportLedgerPdf = async () => {
    if (!ledgerPrintRef.current) return;
    setExportingPdf(true);
    try {
      await exportElementToPdf(
        ledgerPrintRef.current,
        `Customer_Ledger_${ledgerCustomerCode || 'Ledger'}`,
        'landscape'
      );
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportReportPdf = async () => {
    if (!reportPrintRef.current) return;
    setExportingPdf(true);
    try {
      await exportElementToPdf(
        reportPrintRef.current,
        `Customer_Payment_Report_${reportDateFrom}_to_${reportDateTo}`,
        'landscape'
      );
    } finally {
      setExportingPdf(false);
    }
  };

  const handlePrintModalReceipt = () => {
    triggerPlatformPrint('Customer_Payment_Receipt');
  };

  return (
    <div className="max-w-[1380px] mx-auto space-y-5">
      {/* Main Workspace (hidden during Receipt Modal printing so ONLY Receipt prints) */}
      <div className={receiptPayment ? 'no-print space-y-5' : 'space-y-5'}>
        {/* Top Module Header & Tabs */}
        <div className="no-print bg-white border border-[#D1E5DF] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              Customer Payment Management (ग्राहक पेमेंट व खाता बही)
            </h1>
            <p className="text-xs text-slate-600 mt-0.5">
              Milk Purchase Customers को भुगतान एंट्री, बकाया/अग्रिम हिसाब, रसीद प्रिंट व संपूर्ण Ledger
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#F4F7F6] border border-[#D1E5DF] rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('entry')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-md flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'entry'
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              <Banknote className="w-4 h-4" />
              <span>Payment Entry</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ledger')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-md flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'ledger'
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>Customer Ledger</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('reports')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-md flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'reports'
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              <FileBarChart2 className="w-4 h-4" />
              <span>Payment Reports</span>
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`no-print px-4 py-3 rounded-lg text-xs font-medium border flex items-center justify-between ${
              feedback.type === 'success'
                ? 'bg-[#ECFDF5] text-teal-900 border-[#A7F3D0]'
                : 'bg-rose-50 text-rose-800 border-rose-200'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-current opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* TAB 1: PAYMENT ENTRY & RECEIPT */}
        {activeTab === 'entry' && (
          <div className="space-y-5">
            {customers.length === 0 ? (
              <div className="bg-white border border-[#D1E5DF] rounded-xl p-10 text-center text-slate-500 text-sm">
                अभी कोई Customer दर्ज नहीं है। कृपया पहले Master → Customer Master में Customer जोड़ें।
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  {/* Left: Payment Entry Form */}
                  <div className="lg:col-span-7 bg-white border border-[#D1E5DF] rounded-xl p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E6F0EC]">
                      <div>
                        <h2 className="text-base font-bold text-slate-900">
                          {editingPaymentId
                            ? 'Edit Customer Payment (पेमेंट सुधारें)'
                            : 'New Customer Payment Entry (नई पेमेंट एंट्री)'}
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Payment सेव होते ही Customer का Outstanding Balance अपने आप अपडेट हो जाता है
                        </p>
                      </div>
                      <span className="text-xs font-mono-tabular font-semibold text-teal-800">
                        Receipt #
                        {String(
                          editingPaymentId
                            ? payments.find((p) => p.id === editingPaymentId)?.receiptNo ?? 1
                            : getNextReceiptNo(payments)
                        ).padStart(4, '0')}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Select Customer <span className="text-rose-600">*</span>
                        </label>
                        <select
                          value={selectedCustomerCode}
                          onChange={(e) => {
                            setSelectedCustomerCode(e.target.value);
                            setFeedback(null);
                          }}
                          className="w-full px-3 py-2.5 text-sm bg-white border border-[#C6DCD5] rounded-lg focus:outline-none focus:border-teal-700"
                        >
                          <option value="">-- Select Customer --</option>
                          {customers.map((c) => {
                            const sum = customerSummaryMap.get(c.customerCode.toLowerCase());
                            const bal = sum?.netOutstanding ?? 0;
                            const balText =
                              bal >= 0
                                ? `बकाया: ${formatCurrency(bal)}`
                                : `Advance: ${formatCurrency(Math.abs(bal))}`;
                            return (
                              <option key={c.id} value={c.customerCode}>
                                {c.customerCode} - {c.customerName} ({balText})
                              </option>
                            );
                          })}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Payment Date <span className="text-rose-600">*</span>
                        </label>
                        <input
                          type="date"
                          value={paymentDate}
                          onChange={(e) => setPaymentDate(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg font-mono-tabular focus:outline-none focus:border-teal-700"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-xs font-semibold text-slate-700">
                            Payment Amount (₹) <span className="text-rose-600">*</span>
                          </label>
                          {customerBalance.payableOutstanding > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setPaymentAmountInput(
                                  String(customerBalance.payableOutstanding)
                                )
                              }
                              className="text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                            >
                              Full Pay ({formatCurrency(customerBalance.payableOutstanding)})
                            </button>
                          )}
                        </div>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="0.00"
                          value={paymentAmountInput}
                          onChange={(e) => setPaymentAmountInput(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg font-mono-tabular font-semibold text-slate-900 focus:outline-none focus:border-teal-700"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Payment Mode
                        </label>
                        <select
                          value={paymentMode}
                          onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                          className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg focus:outline-none focus:border-teal-700"
                        >
                          <option value="Cash">Cash (नकद)</option>
                          <option value="Bank">Bank (बैंक ट्रांसफर / NEFT / IMPS)</option>
                          <option value="UPI">UPI (PhonePe / GPay / Paytm)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Transaction ID / Reference No.
                        </label>
                        <input
                          type="text"
                          value={referenceNo}
                          onChange={(e) => setReferenceNo(e.target.value)}
                          placeholder={
                            paymentMode === 'Cash'
                              ? 'Voucher / Slip Ref (Optional)'
                              : 'UTR / UPI Ref No.'
                          }
                          className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg font-mono-tabular focus:outline-none focus:border-teal-700"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Remarks (टिप्पणी)
                        </label>
                        <input
                          type="text"
                          value={remarks}
                          onChange={(e) => setRemarks(e.target.value)}
                          placeholder="जैसे: 1 से 15 तारीख का दूध पेमेंट / आंशिक भुगतान..."
                          className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg focus:outline-none focus:border-teal-700"
                        />
                      </div>
                    </div>

                    {/* Overpayment / Advance Warning */}
                    {paymentPreview.isOverpayment && (
                      <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-start gap-2.5">
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-bold">
                            चेतावनी: भुगतान राशि बकाया (Outstanding) से अधिक है!
                          </p>
                          <p className="mt-0.5 leading-relaxed">
                            ग्राहक का देय बकाया{' '}
                            <strong className="font-mono-tabular">
                              {formatCurrency(Math.max(0, customerBalance.netOutstanding))}
                            </strong>{' '}
                            है, जबकि आप{' '}
                            <strong className="font-mono-tabular">
                              {formatCurrency(parsedPayAmount)}
                            </strong>{' '}
                            भर रहे हैं। अतिरिक्त{' '}
                            <strong className="font-mono-tabular">
                              {formatCurrency(paymentPreview.excessAdvance)}
                            </strong>{' '}
                            रुपये ग्राहक के <strong>Advance (अग्रिम भुगतान)</strong> के रूप में दर्ज होंगे।
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Action Buttons */}
                    <div className="flex flex-wrap items-center gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={() => handleSavePaymentSubmit(false)}
                        className="px-4 py-2.5 text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Save className="w-4 h-4" />
                        <span>{editingPaymentId ? 'Update Payment' : 'Save Payment'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSavePaymentSubmit(true)}
                        className="px-4 py-2.5 text-xs font-semibold bg-[#ECFDF5] hover:bg-[#D1FAE5] text-teal-900 border border-[#A7F3D0] rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Printer className="w-4 h-4" />
                        <span>Save &amp; Print Receipt</span>
                      </button>

                      <button
                        type="button"
                        onClick={handlePrintLatestReceipt}
                        className="px-4 py-2.5 text-xs font-semibold bg-white hover:bg-[#F4F7F6] text-slate-800 border border-[#C6DCD5] rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Receipt className="w-4 h-4 text-teal-700" />
                        <span>Print Receipt</span>
                      </button>

                      {editingPaymentId && (
                        <button
                          type="button"
                          onClick={() => resetForm(true)}
                          className="px-3.5 py-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-lg cursor-pointer"
                        >
                          Cancel Edit
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Right: Live Outstanding & Impact Panel */}
                  <div className="lg:col-span-5 bg-white border border-[#D1E5DF] rounded-xl p-6 space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-[#E6F0EC]">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          Customer Account Summary
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {selectedCustomer
                            ? `${selectedCustomer.customerCode} · ${selectedCustomer.customerName}${
                                selectedCustomer.city ? ` (${selectedCustomer.city})` : ''
                              }`
                            : 'Select a customer'}
                        </p>
                      </div>
                      <CreditCard className="w-5 h-5 text-teal-700" />
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="p-3 rounded-lg bg-[#FAFCFB] border border-[#E2ECE9]">
                        <span className="text-slate-500 block">Opening Balance</span>
                        <span className="text-sm font-bold font-mono-tabular text-slate-900 mt-0.5 block">
                          {formatCurrency(customerBalance.openingBalance)}
                        </span>
                      </div>

                      <div className="p-3 rounded-lg bg-[#FAFCFB] border border-[#E2ECE9]">
                        <span className="text-slate-500 block">
                          Milk Purchase Bills ({customerBalance.purchaseCount})
                        </span>
                        <span className="text-sm font-bold font-mono-tabular text-slate-900 mt-0.5 block">
                          {formatCurrency(customerBalance.milkPurchaseBill)}
                        </span>
                      </div>

                      <div className="p-3 rounded-lg bg-[#FAFCFB] border border-[#E2ECE9]">
                        <span className="text-slate-500 block">Total Bill Amount</span>
                        <span className="text-sm font-bold font-mono-tabular text-teal-900 mt-0.5 block">
                          {formatCurrency(customerBalance.totalBillAmount)}
                        </span>
                      </div>

                      <div className="p-3 rounded-lg bg-[#FAFCFB] border border-[#E2ECE9]">
                        <span className="text-slate-500 block">
                          Previous Paid ({customerBalance.paymentCount})
                        </span>
                        <span className="text-sm font-bold font-mono-tabular text-emerald-700 mt-0.5 block">
                          - {formatCurrency(customerBalance.totalPaid)}
                        </span>
                      </div>
                    </div>

                    {/* Auto Total Outstanding Balance Box */}
                    <div
                      className={`p-4 rounded-lg border-2 ${
                        customerBalance.netOutstanding >= 0
                          ? 'bg-[#ECFDF5] border-teal-700'
                          : 'bg-amber-50 border-amber-400'
                      }`}
                    >
                      <span className="text-xs font-semibold text-teal-900 block">
                        {editingPaymentId
                          ? 'Outstanding Before Edited Payment'
                          : customerBalance.netOutstanding >= 0
                          ? 'Total Outstanding Balance (कुल बकाया देय)'
                          : 'Customer Advance Credit (अग्रिम भुगतान)'}
                      </span>
                      <span className="text-2xl font-bold font-mono-tabular text-teal-950 mt-1 block">
                        {formatCurrency(Math.abs(customerBalance.netOutstanding))}
                      </span>
                      <span className="text-[11px] text-slate-600 mt-1 block">
                        Total Bill ({formatCurrency(customerBalance.totalBillAmount)}) - Total Paid (
                        {formatCurrency(customerBalance.totalPaid)})
                      </span>
                    </div>

                    {/* Live Post-Payment Balance Calculation */}
                    <div className="p-3.5 rounded-lg bg-[#F4F7F6] border border-[#D1E5DF] space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-600">Old Outstanding:</span>
                        <span className="font-mono-tabular font-semibold text-slate-900">
                          {formatCurrency(paymentPreview.oldOutstanding)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Today&apos;s Payment (-):</span>
                        <span className="font-mono-tabular font-semibold text-teal-800">
                          {formatCurrency(paymentPreview.paymentAmount)}
                        </span>
                      </div>
                      <div className="flex justify-between pt-1.5 border-t border-[#D1E5DF]">
                        <span className="font-bold text-slate-900">
                          {paymentPreview.newOutstanding < 0
                            ? 'Advance Balance After Pay:'
                            : 'New Remaining Balance:'}
                        </span>
                        <span
                          className={`font-mono-tabular font-bold text-sm ${
                            paymentPreview.newOutstanding < 0
                              ? 'text-amber-800'
                              : 'text-teal-950'
                          }`}
                        >
                          {formatCurrency(Math.abs(paymentPreview.newOutstanding))}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Payment History Table */}
                <div className="bg-white border border-[#D1E5DF] rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-[#E2ECE9] flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        Payment History ({visibleHistoryPayments.length} Entries)
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Edit या Delete करने पर Customer का Ledger व Outstanding अपने आप री-कैलकुलेट होता है
                      </p>
                    </div>

                    <div className="flex items-center gap-1 p-1 bg-[#F4F7F6] border border-[#D1E5DF] rounded-lg text-xs">
                      <button
                        type="button"
                        onClick={() => setHistoryScope('selected')}
                        className={`px-3 py-1.5 rounded font-medium cursor-pointer ${
                          historyScope === 'selected'
                            ? 'bg-teal-700 text-white'
                            : 'text-slate-700 hover:bg-white'
                        }`}
                      >
                        Selected Customer
                      </button>
                      <button
                        type="button"
                        onClick={() => setHistoryScope('all')}
                        className={`px-3 py-1.5 rounded font-medium cursor-pointer ${
                          historyScope === 'all'
                            ? 'bg-teal-700 text-white'
                            : 'text-slate-700 hover:bg-white'
                        }`}
                      >
                        All Customers ({payments.length})
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs sm:text-sm">
                      <thead className="bg-[#ECFDF5] text-teal-950 border-b border-[#D1E5DF]">
                        <tr>
                          <th className="text-left px-3 py-2.5">Receipt #</th>
                          <th className="text-left px-3 py-2.5">Date</th>
                          <th className="text-left px-3 py-2.5">Customer</th>
                          <th className="text-left px-3 py-2.5">Mode</th>
                          <th className="text-left px-3 py-2.5">Txn / Ref No.</th>
                          <th className="text-left px-3 py-2.5">Remarks</th>
                          <th className="text-right px-3 py-2.5">Amount</th>
                          <th className="text-center px-3 py-2.5">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EDF3F1]">
                        {visibleHistoryPayments.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                              अभी कोई Payment History उपलब्ध नहीं है।
                            </td>
                          </tr>
                        ) : (
                          visibleHistoryPayments.map((pay) => (
                            <tr key={pay.id} className="hover:bg-[#F7FBF9]">
                              <td className="px-3 py-2.5 font-mono-tabular font-semibold text-teal-900">
                                #{String(pay.receiptNo).padStart(4, '0')}
                              </td>
                              <td className="px-3 py-2.5 font-mono-tabular whitespace-nowrap">
                                {formatDisplayDate(pay.date)}
                              </td>
                              <td className="px-3 py-2.5">
                                <span className="font-mono-tabular text-teal-800 font-semibold">
                                  {pay.customerCode}
                                </span>{' '}
                                <span className="font-medium text-slate-900">
                                  {pay.customerName}
                                </span>
                              </td>
                              <td className="px-3 py-2.5 font-medium text-slate-700">
                                {pay.paymentMode}
                              </td>
                              <td className="px-3 py-2.5 font-mono-tabular text-slate-600">
                                {pay.referenceNo || '-'}
                              </td>
                              <td className="px-3 py-2.5 text-slate-600 max-w-[220px] truncate">
                                {pay.remarks || '-'}
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono-tabular font-bold text-slate-900">
                                {formatCurrency(pay.amount)}
                              </td>
                              <td className="px-3 py-2.5">
                                <div className="flex items-center justify-center gap-1.5">
                                  <button
                                    type="button"
                                    title="Print / PDF Receipt"
                                    onClick={() => setReceiptPayment(pay)}
                                    className="px-2.5 py-1 text-xs font-medium bg-[#ECFDF5] hover:bg-[#D1FAE5] text-teal-900 border border-[#A7F3D0] rounded flex items-center gap-1 cursor-pointer"
                                  >
                                    <Printer className="w-3.5 h-3.5" />
                                    <span>Receipt</span>
                                  </button>
                                  <button
                                    type="button"
                                    title="Edit Payment"
                                    onClick={() => handleStartEdit(pay)}
                                    className="p-1.5 text-teal-800 hover:bg-[#ECFDF5] rounded cursor-pointer"
                                  >
                                    <Edit2 className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    title="Delete Payment"
                                    onClick={() => setPendingDelete(pay)}
                                    className="p-1.5 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 2: CUSTOMER LEDGER */}
        {activeTab === 'ledger' && (
          <div className="space-y-4">
            <div className="no-print bg-white border border-[#D1E5DF] rounded-xl p-5 flex flex-wrap items-end justify-between gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1 min-w-[280px]">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Select Customer
                  </label>
                  <select
                    value={ledgerCustomerCode}
                    onChange={(e) => setLedgerCustomerCode(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg"
                  >
                    <option value="">-- Select Customer --</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.customerCode}>
                        {c.customerCode} - {c.customerName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Date From (Optional)
                  </label>
                  <input
                    type="date"
                    value={ledgerDateFrom}
                    onChange={(e) => setLedgerDateFrom(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg font-mono-tabular"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Date To (Optional)
                  </label>
                  <input
                    type="date"
                    value={ledgerDateTo}
                    onChange={(e) => setLedgerDateTo(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg font-mono-tabular"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                {(ledgerDateFrom || ledgerDateTo) && (
                  <button
                    type="button"
                    onClick={() => {
                      setLedgerDateFrom('');
                      setLedgerDateTo('');
                    }}
                    className="px-3 py-2 text-xs font-medium text-slate-700 bg-[#F4F7F6] hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    Reset Dates
                  </button>
                )}
                <button
                  type="button"
                  disabled={!ledgerCustomerCode}
                  onClick={() => triggerPlatformPrint(`Customer_Ledger_${ledgerCustomerCode}`)}
                  className="px-4 py-2 text-xs font-semibold bg-[#ECFDF5] hover:bg-[#D1FAE5] disabled:opacity-50 text-teal-900 border border-[#A7F3D0] rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Ledger</span>
                </button>
                <button
                  type="button"
                  disabled={!ledgerCustomerCode || exportingPdf}
                  onClick={handleExportLedgerPdf}
                  className="px-4 py-2 text-xs font-semibold bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{exportingPdf ? 'Exporting...' : 'PDF Export'}</span>
                </button>
              </div>
            </div>

            <div
              ref={ledgerPrintRef}
              className="print-landscape bg-white border border-[#B8D4CB] rounded-xl p-6 space-y-4"
            >
              <div className="border-b-2 border-teal-800 pb-3 flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-teal-950">{settings.dairyName}</h2>
                  <p className="text-xs text-slate-600">{settings.dairyLocation}</p>
                </div>
                <div className="text-center">
                  <p className="text-base font-bold text-teal-900 uppercase">
                    Customer Ledger Statement (ग्राहक खाता बही)
                  </p>
                  <p className="text-xs text-slate-600">
                    {ledgerCustomer
                      ? `${ledgerCustomer.customerCode} · ${ledgerCustomer.customerName}`
                      : 'No Customer Selected'}
                    {ledgerDateFrom || ledgerDateTo
                      ? ` · ${ledgerDateFrom ? formatDisplayDate(ledgerDateFrom) : 'Start'} to ${
                          ledgerDateTo ? formatDisplayDate(ledgerDateTo) : 'Today'
                        }`
                      : ' · Complete Account History'}
                  </p>
                </div>
                <div className="text-right text-xs text-slate-700 font-mono-tabular">
                  <p>Print Date: {formatDisplayDate(today)}</p>
                  <p className="font-sans">
                    Total Transactions: <strong>{ledgerData.entries.length}</strong>
                  </p>
                </div>
              </div>

              {/* 6 Mandatory Ledger Summary Boxes */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                <div className="p-3 rounded-lg bg-[#FAFCFB] border border-[#D1E5DF]">
                  <span className="text-slate-500 block">
                    {ledgerDateFrom ? 'Opening / B/F Balance' : 'Opening Balance'}
                  </span>
                  <span className="text-sm font-bold font-mono-tabular text-slate-900">
                    {formatCurrency(ledgerData.broughtForwardBalance)}
                  </span>
                </div>

                <div className="p-3 rounded-lg bg-[#FAFCFB] border border-[#D1E5DF]">
                  <span className="text-slate-500 block">Milk Purchase Bill</span>
                  <span className="text-sm font-bold font-mono-tabular text-slate-900">
                    {formatCurrency(ledgerData.milkPurchaseBill)}
                  </span>
                </div>

                <div className="p-3 rounded-lg bg-[#FAFCFB] border border-[#D1E5DF]">
                  <span className="text-slate-500 block">Total Bill Amount</span>
                  <span className="text-sm font-bold font-mono-tabular text-teal-900">
                    {formatCurrency(ledgerData.totalBillAmount)}
                  </span>
                </div>

                <div className="p-3 rounded-lg bg-[#FAFCFB] border border-[#D1E5DF]">
                  <span className="text-slate-500 block">Payment Entries</span>
                  <span className="text-sm font-bold font-mono-tabular text-slate-900">
                    {ledgerData.paymentCount} Entries
                  </span>
                </div>

                <div className="p-3 rounded-lg bg-[#FAFCFB] border border-[#D1E5DF]">
                  <span className="text-slate-500 block">Total Paid (-)</span>
                  <span className="text-sm font-bold font-mono-tabular text-emerald-700">
                    {formatCurrency(ledgerData.totalPaid)}
                  </span>
                </div>

                <div
                  className={`p-3 rounded-lg border-2 ${
                    ledgerData.closingBalance >= 0
                      ? 'bg-[#ECFDF5] border-teal-700'
                      : 'bg-amber-50 border-amber-400'
                  }`}
                >
                  <span className="text-teal-900 block font-bold">
                    {ledgerData.closingBalance >= 0
                      ? 'Closing Outstanding'
                      : 'Advance Balance'}
                  </span>
                  <span className="text-base font-bold font-mono-tabular text-teal-950">
                    {formatCurrency(Math.abs(ledgerData.closingBalance))}
                  </span>
                </div>
              </div>

              {/* Chronological Running Ledger Table */}
              <div className="overflow-x-auto print-overflow-visible">
                <table className="w-full text-xs border-collapse border border-[#B8D4CB]">
                  <thead>
                    <tr className="bg-[#ECFDF5] text-teal-950 border-b-2 border-teal-700">
                      <th className="border border-[#C6DCD5] px-2.5 py-2 text-left">Date</th>
                      <th className="border border-[#C6DCD5] px-2.5 py-2 text-left">Type</th>
                      <th className="border border-[#C6DCD5] px-2.5 py-2 text-left">Ref #</th>
                      <th className="border border-[#C6DCD5] px-2.5 py-2 text-left">
                        Particulars
                      </th>
                      <th className="border border-[#C6DCD5] px-2.5 py-2 text-left">
                        Milk / Mode
                      </th>
                      <th className="border border-[#C6DCD5] px-2.5 py-2 text-right">
                        Bill Amount (+)
                      </th>
                      <th className="border border-[#C6DCD5] px-2.5 py-2 text-right">
                        Paid Amount (-)
                      </th>
                      <th className="border border-[#C6DCD5] px-2.5 py-2 text-right">
                        Running Balance
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2ECE9]">
                    <tr className="bg-[#FAFCFB] font-semibold">
                      <td className="border border-[#E2ECE9] px-2.5 py-1.5 font-mono-tabular">
                        {ledgerDateFrom ? formatDisplayDate(ledgerDateFrom) : '-'}
                      </td>
                      <td className="border border-[#E2ECE9] px-2.5 py-1.5">Opening</td>
                      <td className="border border-[#E2ECE9] px-2.5 py-1.5">-</td>
                      <td className="border border-[#E2ECE9] px-2.5 py-1.5">
                        {ledgerDateFrom ? 'Brought Forward Balance' : 'Master Opening Balance'}
                      </td>
                      <td className="border border-[#E2ECE9] px-2.5 py-1.5">-</td>
                      <td className="border border-[#E2ECE9] px-2.5 py-1.5 text-right font-mono-tabular">
                        {ledgerData.broughtForwardBalance > 0
                          ? formatCurrency(ledgerData.broughtForwardBalance)
                          : '-'}
                      </td>
                      <td className="border border-[#E2ECE9] px-2.5 py-1.5 text-right font-mono-tabular">
                        -
                      </td>
                      <td className="border border-[#E2ECE9] px-2.5 py-1.5 text-right font-mono-tabular text-teal-950">
                        {formatCurrency(ledgerData.broughtForwardBalance)}
                      </td>
                    </tr>

                    {ledgerData.entries.map((row) => (
                      <tr
                        key={row.id}
                        className={
                          row.entryType === 'Payment'
                            ? 'bg-[#F0FDF9] hover:bg-[#E6F7F2]'
                            : 'hover:bg-[#F7FBF9]'
                        }
                      >
                        <td className="border border-[#E2ECE9] px-2.5 py-1.5 font-mono-tabular whitespace-nowrap">
                          {formatDisplayDate(row.date)}
                        </td>
                        <td className="border border-[#E2ECE9] px-2.5 py-1.5 font-semibold">
                          {row.entryType === 'Payment' ? (
                            <span className="text-emerald-800">Payment</span>
                          ) : (
                            <span className="text-slate-700">Milk Bill</span>
                          )}
                        </td>
                        <td className="border border-[#E2ECE9] px-2.5 py-1.5 font-mono-tabular">
                          {row.refLabel}
                        </td>
                        <td className="border border-[#E2ECE9] px-2.5 py-1.5">
                          {row.particulars}
                        </td>
                        <td className="border border-[#E2ECE9] px-2.5 py-1.5 whitespace-nowrap">
                          {row.modeOrMilkType}
                        </td>
                        <td className="border border-[#E2ECE9] px-2.5 py-1.5 text-right font-mono-tabular font-medium">
                          {row.creditBill > 0 ? formatCurrency(row.creditBill) : '-'}
                        </td>
                        <td className="border border-[#E2ECE9] px-2.5 py-1.5 text-right font-mono-tabular font-semibold text-emerald-700">
                          {row.debitPaid > 0 ? formatCurrency(row.debitPaid) : '-'}
                        </td>
                        <td className="border border-[#E2ECE9] px-2.5 py-1.5 text-right font-mono-tabular font-bold text-slate-900">
                          {row.runningBalance >= 0
                            ? formatCurrency(row.runningBalance)
                            : `${formatCurrency(Math.abs(row.runningBalance))} Adv`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-[#ECFDF5] font-bold text-teal-950 font-mono-tabular border-t-2 border-teal-700">
                      <td colSpan={5} className="border border-[#C6DCD5] px-2.5 py-2 font-sans text-right">
                        Totals (Total Bill: {formatCurrency(ledgerData.totalBillAmount)}):
                      </td>
                      <td className="border border-[#C6DCD5] px-2.5 py-2 text-right">
                        {formatCurrency(ledgerData.milkPurchaseBill)}
                      </td>
                      <td className="border border-[#C6DCD5] px-2.5 py-2 text-right text-emerald-800">
                        {formatCurrency(ledgerData.totalPaid)}
                      </td>
                      <td className="border border-[#C6DCD5] px-2.5 py-2 text-right">
                        {ledgerData.closingBalance >= 0
                          ? formatCurrency(ledgerData.closingBalance)
                          : `${formatCurrency(Math.abs(ledgerData.closingBalance))} Adv`}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: DATE-WISE & CUSTOMER-WISE PAYMENT REPORTS */}
        {activeTab === 'reports' && (
          <div className="space-y-4">
            <div className="no-print bg-white border border-[#D1E5DF] rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 bg-[#F4F7F6] border border-[#D1E5DF] rounded-lg text-xs">
                  <button
                    type="button"
                    onClick={() => setReportView('date-wise')}
                    className={`px-3 py-1.5 rounded font-semibold cursor-pointer ${
                      reportView === 'date-wise'
                        ? 'bg-teal-700 text-white'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    Date-Wise Summary
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportView('customer-wise')}
                    className={`px-3 py-1.5 rounded font-semibold cursor-pointer ${
                      reportView === 'customer-wise'
                        ? 'bg-teal-700 text-white'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    Customer-Wise Summary
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportView('register')}
                    className={`px-3 py-1.5 rounded font-semibold cursor-pointer ${
                      reportView === 'register'
                        ? 'bg-teal-700 text-white'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    All Payment Entries
                  </button>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => triggerPlatformPrint('Customer_Payment_Report')}
                    className="px-4 py-2 text-xs font-semibold bg-[#ECFDF5] hover:bg-[#D1FAE5] text-teal-900 border border-[#A7F3D0] rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Print Report</span>
                  </button>
                  <button
                    type="button"
                    disabled={exportingPdf}
                    onClick={handleExportReportPdf}
                    className="px-4 py-2 text-xs font-semibold bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>{exportingPdf ? 'Exporting...' : 'PDF Export'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Date From
                  </label>
                  <input
                    type="date"
                    value={reportDateFrom}
                    onChange={(e) => setReportDateFrom(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Date To
                  </label>
                  <input
                    type="date"
                    value={reportDateTo}
                    onChange={(e) => setReportDateTo(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Customer Filter
                  </label>
                  <select
                    value={reportCustomerCode}
                    onChange={(e) => setReportCustomerCode(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg"
                  >
                    <option value="">All Customers</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.customerCode}>
                        {c.customerCode} - {c.customerName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Payment Mode
                  </label>
                  <select
                    value={reportModeFilter}
                    onChange={(e) => setReportModeFilter(e.target.value as 'All' | PaymentMode)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg"
                  >
                    <option value="All">All Modes (Cash / Bank / UPI)</option>
                    <option value="Cash">Cash</option>
                    <option value="Bank">Bank</option>
                    <option value="UPI">UPI</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Search
                  </label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={reportSearch}
                      onChange={(e) => setReportSearch(e.target.value)}
                      placeholder="Name, Ref, Receipt..."
                      className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div
              ref={reportPrintRef}
              className="print-landscape bg-white border border-[#B8D4CB] rounded-xl p-6 space-y-4"
            >
              <div className="border-b-2 border-teal-800 pb-3 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-teal-950">{settings.dairyName}</h2>
                  <p className="text-xs text-slate-600">{settings.dairyLocation}</p>
                  <p className="text-sm font-bold text-teal-900 mt-1">
                    {reportView === 'date-wise'
                      ? 'Date-Wise Customer Payment Report (तिथि वार पेमेंट रिपोर्ट)'
                      : reportView === 'customer-wise'
                      ? 'Customer-Wise Payment & Outstanding Report (ग्राहक वार पेमेंट रिपोर्ट)'
                      : 'Detailed Customer Payment Register (विस्तृत पेमेंट रजिस्टर)'}
                  </p>
                </div>
                <div className="text-right text-xs text-slate-700 font-mono-tabular">
                  <p>
                    Period: <strong>{formatDisplayDate(reportDateFrom)}</strong> to{' '}
                    <strong>{formatDisplayDate(reportDateTo)}</strong>
                  </p>
                  <p className="font-sans">
                    Mode: <strong>{reportModeFilter}</strong> · Receipts:{' '}
                    <strong>{reportData.totals.count}</strong>
                  </p>
                </div>
              </div>

              {/* Totals Summary Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                <div className="p-3 bg-[#FAFCFB] border border-[#D1E5DF] rounded-lg">
                  <span className="text-slate-500 block">Total Receipts</span>
                  <span className="text-base font-bold font-mono-tabular text-slate-900">
                    {reportData.totals.count}
                  </span>
                </div>
                <div className="p-3 bg-[#FAFCFB] border border-[#D1E5DF] rounded-lg">
                  <span className="text-slate-500 block">Cash Paid</span>
                  <span className="text-base font-bold font-mono-tabular text-slate-900">
                    {formatCurrency(reportData.totals.cashAmount)}
                  </span>
                </div>
                <div className="p-3 bg-[#FAFCFB] border border-[#D1E5DF] rounded-lg">
                  <span className="text-slate-500 block">Bank Paid</span>
                  <span className="text-base font-bold font-mono-tabular text-slate-900">
                    {formatCurrency(reportData.totals.bankAmount)}
                  </span>
                </div>
                <div className="p-3 bg-[#FAFCFB] border border-[#D1E5DF] rounded-lg">
                  <span className="text-slate-500 block">UPI Paid</span>
                  <span className="text-base font-bold font-mono-tabular text-slate-900">
                    {formatCurrency(reportData.totals.upiAmount)}
                  </span>
                </div>
                <div className="p-3 bg-[#ECFDF5] border border-teal-700 rounded-lg">
                  <span className="text-teal-900 font-semibold block">Total Paid Amount</span>
                  <span className="text-base font-bold font-mono-tabular text-teal-950">
                    {formatCurrency(reportData.totals.totalAmount)}
                  </span>
                </div>
              </div>

              {reportView === 'date-wise' && (
                <div className="overflow-x-auto print-overflow-visible">
                  <table className="w-full text-xs sm:text-sm border-collapse border border-[#B8D4CB]">
                    <thead className="bg-[#ECFDF5] text-teal-950">
                      <tr>
                        <th className="border border-[#C6DCD5] text-left px-3 py-2">Date</th>
                        <th className="border border-[#C6DCD5] text-right px-3 py-2">
                          Receipts
                        </th>
                        <th className="border border-[#C6DCD5] text-right px-3 py-2">
                          Cash (₹)
                        </th>
                        <th className="border border-[#C6DCD5] text-right px-3 py-2">
                          Bank (₹)
                        </th>
                        <th className="border border-[#C6DCD5] text-right px-3 py-2">
                          UPI (₹)
                        </th>
                        <th className="border border-[#C6DCD5] text-right px-3 py-2">
                          Total Paid (₹)
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDF3F1] font-mono-tabular">
                      {reportData.dateWiseRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-4 py-8 text-center font-sans text-slate-500"
                          >
                            चयनित अवधि में कोई Payment एंट्री नहीं मिली।
                          </td>
                        </tr>
                      ) : (
                        reportData.dateWiseRows.map((row) => (
                          <tr key={row.date} className="hover:bg-[#F7FBF9]">
                            <td className="border border-[#E2ECE9] px-3 py-2 font-semibold">
                              {formatDisplayDate(row.date)}
                            </td>
                            <td className="border border-[#E2ECE9] px-3 py-2 text-right">
                              {row.count}
                            </td>
                            <td className="border border-[#E2ECE9] px-3 py-2 text-right">
                              {formatCurrency(row.cashAmount)}
                            </td>
                            <td className="border border-[#E2ECE9] px-3 py-2 text-right">
                              {formatCurrency(row.bankAmount)}
                            </td>
                            <td className="border border-[#E2ECE9] px-3 py-2 text-right">
                              {formatCurrency(row.upiAmount)}
                            </td>
                            <td className="border border-[#E2ECE9] px-3 py-2 text-right font-bold text-teal-950">
                              {formatCurrency(row.totalAmount)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    <tfoot>
                      <tr className="bg-[#ECFDF5] font-bold font-mono-tabular text-teal-950">
                        <td className="border border-[#C6DCD5] px-3 py-2 font-sans">
                          Grand Total
                        </td>
                        <td className="border border-[#C6DCD5] px-3 py-2 text-right">
                          {reportData.totals.count}
                        </td>
                        <td className="border border-[#C6DCD5] px-3 py-2 text-right">
                          {formatCurrency(reportData.totals.cashAmount)}
                        </td>
                        <td className="border border-[#C6DCD5] px-3 py-2 text-right">
                          {formatCurrency(reportData.totals.bankAmount)}
                        </td>
                        <td className="border border-[#C6DCD5] px-3 py-2 text-right">
                          {formatCurrency(reportData.totals.upiAmount)}
                        </td>
                        <td className="border border-[#C6DCD5] px-3 py-2 text-right">
                          {formatCurrency(reportData.totals.totalAmount)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}

              {reportView === 'customer-wise' && (
                <div className="overflow-x-auto print-overflow-visible">
                  <table className="w-full text-xs sm:text-sm border-collapse border border-[#B8D4CB]">
                    <thead className="bg-[#ECFDF5] text-teal-950">
                      <tr>
                        <th className="border border-[#C6DCD5] text-left px-3 py-2">Code</th>
                        <th className="border border-[#C6DCD5] text-left px-3 py-2">
                          Customer Name
                        </th>
                        <th className="border border-[#C6DCD5] text-right px-3 py-2">
                          Opening
                        </th>
                        <th className="border border-[#C6DCD5] text-right px-3 py-2">
                          Milk Bills
                        </th>
                        <th className="border border-[#C6DCD5] text-right px-3 py-2">
                          Total Bill
                        </th>
                        <th className="border border-[#C6DCD5] text-right px-3 py-2">
                          Period Paid
                        </th>
                        <th className="border border-[#C6DCD5] text-right px-3 py-2">
                          All-Time Paid
                        </th>
                        <th className="border border-[#C6DCD5] text-right px-3 py-2">
                          Closing Balance
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDF3F1] font-mono-tabular">
                      {reportData.customerWiseRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={8}
                            className="px-4 py-8 text-center font-sans text-slate-500"
                          >
                            कोई Customer रिकॉर्ड नहीं मिला।
                          </td>
                        </tr>
                      ) : (
                        reportData.customerWiseRows.map((row) => (
                          <tr key={row.customerCode} className="hover:bg-[#F7FBF9]">
                            <td className="border border-[#E2ECE9] px-3 py-2 font-semibold text-teal-800">
                              {row.customerCode}
                            </td>
                            <td className="border border-[#E2ECE9] px-3 py-2 font-sans font-medium">
                              {row.customerName}
                            </td>
                            <td className="border border-[#E2ECE9] px-3 py-2 text-right">
                              {formatCurrency(row.openingBalance)}
                            </td>
                            <td className="border border-[#E2ECE9] px-3 py-2 text-right">
                              {formatCurrency(row.milkPurchaseBill)}
                            </td>
                            <td className="border border-[#E2ECE9] px-3 py-2 text-right font-semibold">
                              {formatCurrency(row.totalBillAmount)}
                            </td>
                            <td className="border border-[#E2ECE9] px-3 py-2 text-right text-teal-800 font-semibold">
                              {formatCurrency(row.periodPaid)}
                            </td>
                            <td className="border border-[#E2ECE9] px-3 py-2 text-right text-emerald-700 font-semibold">
                              {formatCurrency(row.allTimePaid)}
                            </td>
                            <td
                              className={`border border-[#E2ECE9] px-3 py-2 text-right font-bold ${
                                row.closingOutstanding < 0
                                  ? 'text-amber-800'
                                  : 'text-slate-900'
                              }`}
                            >
                              {row.closingOutstanding >= 0
                                ? formatCurrency(row.closingOutstanding)
                                : `${formatCurrency(Math.abs(row.closingOutstanding))} Adv`}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {reportView === 'register' && (
                <div className="overflow-x-auto print-overflow-visible">
                  <table className="w-full text-xs sm:text-sm border-collapse border border-[#B8D4CB]">
                    <thead className="bg-[#ECFDF5] text-teal-950">
                      <tr>
                        <th className="border border-[#C6DCD5] text-left px-3 py-2">Receipt</th>
                        <th className="border border-[#C6DCD5] text-left px-3 py-2">Date</th>
                        <th className="border border-[#C6DCD5] text-left px-3 py-2">Code</th>
                        <th className="border border-[#C6DCD5] text-left px-3 py-2">
                          Customer Name
                        </th>
                        <th className="border border-[#C6DCD5] text-left px-3 py-2">Mode</th>
                        <th className="border border-[#C6DCD5] text-left px-3 py-2">
                          Reference No.
                        </th>
                        <th className="border border-[#C6DCD5] text-left px-3 py-2">Remarks</th>
                        <th className="border border-[#C6DCD5] text-right px-3 py-2">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDF3F1]">
                      {reportData.filteredPayments.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                            चयनित फ़िल्टर में कोई पेमेंट नहीं मिली।
                          </td>
                        </tr>
                      ) : (
                        reportData.filteredPayments.map((pay) => (
                          <tr key={pay.id} className="hover:bg-[#F7FBF9]">
                            <td className="border border-[#E2ECE9] px-3 py-2 font-mono-tabular font-semibold">
                              #{String(pay.receiptNo).padStart(4, '0')}
                            </td>
                            <td className="border border-[#E2ECE9] px-3 py-2 font-mono-tabular whitespace-nowrap">
                              {formatDisplayDate(pay.date)}
                            </td>
                            <td className="border border-[#E2ECE9] px-3 py-2 font-mono-tabular">
                              {pay.customerCode}
                            </td>
                            <td className="border border-[#E2ECE9] px-3 py-2 font-medium">
                              {pay.customerName}
                            </td>
                            <td className="border border-[#E2ECE9] px-3 py-2">
                              {pay.paymentMode}
                            </td>
                            <td className="border border-[#E2ECE9] px-3 py-2 font-mono-tabular">
                              {pay.referenceNo || '-'}
                            </td>
                            <td className="border border-[#E2ECE9] px-3 py-2">
                              {pay.remarks || '-'}
                            </td>
                            <td className="border border-[#E2ECE9] px-3 py-2 text-right font-mono-tabular font-bold">
                              {formatCurrency(pay.amount)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    <tfoot>
                      <tr className="bg-[#ECFDF5] font-bold font-mono-tabular text-teal-950">
                        <td
                          colSpan={7}
                          className="border border-[#C6DCD5] px-3 py-2 font-sans text-right"
                        >
                          Total ({reportData.totals.count} Payments):
                        </td>
                        <td className="border border-[#C6DCD5] px-3 py-2 text-right">
                          {formatCurrency(reportData.totals.totalAmount)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* PAYMENT RECEIPT MODAL (Prints cleanly when open) */}
      {receiptPayment && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 print:static print:bg-transparent print:p-0">
          <div className="bg-white border border-[#B8D4CB] rounded-xl max-w-2xl w-full shadow-lg overflow-hidden print:border-none print:shadow-none print:max-w-none">
            <div className="no-print px-5 py-3.5 bg-[#ECFDF5] border-b border-[#D1E5DF] flex items-center justify-between">
              <span className="text-sm font-bold text-teal-950">
                Customer Payment Receipt #{String(receiptPayment.receiptNo).padStart(4, '0')}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrintModalReceipt}
                  className="px-3 py-1.5 text-xs font-semibold bg-white hover:bg-[#D1FAE5] text-teal-900 border border-[#A7F3D0] rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Receipt</span>
                </button>
                <button
                  type="button"
                  disabled={exportingPdf}
                  onClick={handleExportReceiptPdf}
                  className="px-3 py-1.5 text-xs font-semibold bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{exportingPdf ? 'Saving...' : 'PDF Receipt'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReceiptPayment(null)}
                  className="p-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div ref={receiptRef} className="p-6 space-y-5 bg-white text-slate-900">
              <div className="border-b-2 border-teal-800 pb-3 flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-teal-950">{settings.dairyName}</h2>
                  <p className="text-xs text-slate-600">{settings.dairyLocation}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-teal-900 uppercase">
                    Payment Receipt (पेमेंट रसीद)
                  </p>
                  <p className="text-xs font-mono-tabular text-slate-700 mt-0.5">
                    Receipt No: <strong>PAY-{String(receiptPayment.receiptNo).padStart(4, '0')}</strong>
                  </p>
                  <p className="text-xs font-mono-tabular text-slate-700">
                    Date: <strong>{formatDisplayDate(receiptPayment.date)}</strong>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 bg-[#F4F7F6] border border-[#D1E5DF] rounded-lg p-3.5 text-xs">
                <div>
                  <span className="text-slate-500 block">Customer Code &amp; Name</span>
                  <strong className="text-sm text-teal-950">
                    {receiptPayment.customerCode} - {receiptPayment.customerName}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Mobile / City</span>
                  <strong className="text-slate-800">
                    {[receiptCustomer?.mobileNumber, receiptCustomer?.city]
                      .filter(Boolean)
                      .join(' · ') || '-'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Payment Mode</span>
                  <strong className="text-slate-900">{receiptPayment.paymentMode}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Transaction / Reference No.</span>
                  <strong className="font-mono-tabular text-slate-900">
                    {receiptPayment.referenceNo || '-'}
                  </strong>
                </div>
              </div>

              <div className="border border-[#B8D4CB] rounded-lg overflow-hidden text-xs sm:text-sm">
                <div className="flex justify-between px-4 py-2.5 border-b border-[#E2ECE9]">
                  <span className="text-slate-600">Previous Outstanding Balance</span>
                  <span className="font-mono-tabular font-semibold">
                    {formatCurrency(receiptBalances.oldOutstanding)}
                  </span>
                </div>
                <div className="flex justify-between px-4 py-3 border-b border-[#E2ECE9] bg-[#ECFDF5]">
                  <span className="font-bold text-teal-950">
                    Amount Paid ({receiptPayment.paymentMode})
                  </span>
                  <span className="font-mono-tabular font-bold text-base text-teal-950">
                    {formatCurrency(receiptPayment.amount)}
                  </span>
                </div>
                <div className="flex justify-between px-4 py-3 bg-[#FAFCFB]">
                  <span className="font-bold text-slate-900">
                    {receiptBalances.newOutstanding < 0
                      ? 'Remaining Advance Balance'
                      : 'Remaining Outstanding Balance'}
                  </span>
                  <span
                    className={`font-mono-tabular font-bold text-base ${
                      receiptBalances.newOutstanding < 0 ? 'text-amber-800' : 'text-teal-950'
                    }`}
                  >
                    {formatCurrency(Math.abs(receiptBalances.newOutstanding))}
                  </span>
                </div>
              </div>

              {receiptPayment.remarks && (
                <div className="text-xs text-slate-700 bg-[#FAFCFB] border border-[#E2ECE9] rounded-lg px-3.5 py-2">
                  <span className="font-semibold">Remarks:</span> {receiptPayment.remarks}
                </div>
              )}

              <div className="pt-8 flex items-center justify-between text-xs text-slate-600 border-t border-[#E2ECE9]">
                <span>Receiver&apos;s Signature ({receiptPayment.customerName})</span>
                <span className="font-semibold text-teal-900">For, {settings.dairyName}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Payment Entry हटाएं?"
        message={`क्या आप Receipt #${
          pendingDelete ? String(pendingDelete.receiptNo).padStart(4, '0') : ''
        } (${pendingDelete ? formatCurrency(pendingDelete.amount) : ''}) को हटाना चाहते हैं? हटाने पर Customer का Ledger व Outstanding दोबारा Calculate होगा।`}
        confirmLabel="Delete Payment"
        onCancel={() => setPendingDelete(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};
