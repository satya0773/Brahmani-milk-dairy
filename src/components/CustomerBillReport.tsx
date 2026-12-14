import { Download, Printer, Save } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppSettings,
  Customer,
  CustomerPayment,
  CustomerPurchaseRate,
  MilkEntry,
  MilkType,
  MonthlyAdjustment,
  SessionType,
} from '../types/dairy';
import {
  formatCurrency,
  formatDisplayDate,
  formatNumber,
  getTodayISO,
  round2,
} from '../utils/calculations';
import { computePeriodBillPaymentSummary } from '../utils/paymentLedger';
import { exportCustomerBillLandscapePdf } from '../utils/pdfExport';
import { triggerPlatformPrint } from '../utils/platformBridge';

interface CustomerBillReportProps {
  settings: AppSettings;
  customers: Customer[];
  purchaseRates: CustomerPurchaseRate[];
  purchases: MilkEntry[];
  payments: CustomerPayment[];
  monthlyAdjustments: MonthlyAdjustment[];
  onSaveAdjustment: (adj: MonthlyAdjustment) => Promise<void>;
}

interface BillRow {
  srNo: number;
  id: string;
  slipNo: number;
  date: string;
  turn: SessionType;
  litre: number;
  fat: number;
  lr: number;
  snf: number;
  kFat: number;
  rate: number;
  isPerLitreRate: boolean;
  amount: number;
  commission: number;
  typeShort: 'Cow' | 'Buffalo' | 'SP';
}

function round3(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

function formatKFat(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toFixed(3);
}

export const CustomerBillReport: React.FC<CustomerBillReportProps> = ({
  settings,
  customers,
  purchaseRates,
  purchases,
  payments,
  monthlyAdjustments,
  onSaveAdjustment,
}) => {
  const today = getTodayISO();
  const monthStart = `${today.slice(0, 7)}-01`;

  const [selectedCustomerCode, setSelectedCustomerCode] = useState<string>(
    customers[0]?.customerCode ?? ''
  );
  const [dateFrom, setDateFrom] = useState(monthStart);
  const [dateTo, setDateTo] = useState(today);
  const [turnFilter, setTurnFilter] = useState<'All' | SessionType>('All');
  const [milkTypeFilter, setMilkTypeFilter] = useState<'All' | MilkType>('All');
  const [exporting, setExporting] = useState(false);

  const [advanceInput, setAdvanceInput] = useState('0');
  const [prevBalanceInput, setPrevBalanceInput] = useState('0');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const billRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);

  // Ensure selectedCustomerCode defaults to first customer when customers load
  useEffect(() => {
    if (!selectedCustomerCode && customers.length > 0) {
      setSelectedCustomerCode(customers[0].customerCode);
    }
  }, [customers, selectedCustomerCode]);

  const selectedCustomer = useMemo(
    () =>
      customers.find(
        (c) => c.customerCode.toLowerCase() === selectedCustomerCode.toLowerCase()
      ),
    [customers, selectedCustomerCode]
  );

  const customerRate = useMemo(
    () =>
      purchaseRates.find(
        (r) => r.customerCode.toLowerCase() === selectedCustomerCode.toLowerCase()
      ),
    [purchaseRates, selectedCustomerCode]
  );

  // Sync Advance & Previous Balance from MonthlyAdjustment or auto-reconciled prior ledger
  const periodRef = dateTo || today;
  const periodYear = parseInt(periodRef.slice(0, 4), 10) || new Date().getFullYear();
  const periodMonth = parseInt(periodRef.slice(5, 7), 10) || new Date().getMonth() + 1;
  const adjId = `${selectedCustomerCode}__${periodYear}-${periodMonth}`;

  const savedAdj = useMemo(
    () => monthlyAdjustments.find((a) => a.id === adjId),
    [monthlyAdjustments, adjId]
  );

  const autoPriorSummary = useMemo(
    () =>
      computePeriodBillPaymentSummary({
        customer: selectedCustomer,
        purchases,
        payments,
        dateFrom,
        dateTo,
        currentPeriodBill: 0,
      }),
    [selectedCustomer, purchases, payments, dateFrom, dateTo]
  );

  useEffect(() => {
    if (!selectedCustomerCode) return;
    if (savedAdj) {
      setAdvanceInput(String(savedAdj.advance));
      setPrevBalanceInput(String(savedAdj.previousBalance));
    } else {
      setAdvanceInput('0');
      setPrevBalanceInput(String(autoPriorSummary.autoPreviousBalance));
    }
  }, [savedAdj, autoPriorSummary.autoPreviousBalance, selectedCustomerCode]);

  // Build detailed chronological rows for selected customer & date range
  const billRows = useMemo<BillRow[]>(() => {
    if (!selectedCustomerCode) return [];

    const filtered = purchases
      .filter((p) => {
        if (p.customerCode.toLowerCase() !== selectedCustomerCode.toLowerCase()) return false;
        if (dateFrom && p.date < dateFrom) return false;
        if (dateTo && p.date > dateTo) return false;
        if (turnFilter !== 'All' && p.session !== turnFilter) return false;
        if (milkTypeFilter !== 'All' && p.milkType !== milkTypeFilter) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        if (a.session !== b.session) return a.session === 'Morning' ? -1 : 1;
        return a.slipNo - b.slipNo;
      });

    return filtered.map((entry, idx) => {
      const litre = Number(entry.litre) || 0;
      const fat = Number(entry.fat) || 0;
      const lr = Number(entry.clr) || 0;
      const snf = Number(entry.snf) || 0;

      // Mandatory formula: K Fat = Litre * Fat / 100
      const kFat = round3((litre * fat) / 100);

      let typeShort: 'Cow' | 'Buffalo' | 'SP' = 'Cow';
      if (entry.milkType === 'Buffalo Milk') typeShort = 'Buffalo';
      else if (entry.milkType === 'SP Milk') typeShort = 'SP';

      let rowRate = 0;
      let rowAmount = 0;
      let isPerLitreRate = false;

      if (entry.milkType === 'SP Milk') {
        // SP Milk is CLR-based per Litre
        isPerLitreRate = true;
        rowRate =
          entry.rate > 0
            ? round2(entry.rate)
            : round2(lr * (customerRate?.spClrRate ?? 0));
        rowAmount = entry.amount > 0 ? round2(entry.amount) : round2(litre * rowRate);
      } else {
        // Cow / Buffalo Milk: K Fat * Rate (where Rate per Kg Fat = per-1%-Fat Rate * 100)
        if (kFat > 0) {
          if (entry.amount > 0) {
            rowRate = round2(entry.amount / kFat);
            rowAmount = round2(kFat * rowRate);
          } else {
            const perFat =
              entry.milkType === 'Buffalo Milk'
                ? customerRate?.buffaloFatRate ?? 0
                : customerRate?.cowFatRate ?? 0;
            rowRate = round2(perFat * 100);
            rowAmount = round2(kFat * rowRate);
          }
        } else {
          // Edge case if Fat = 0 with manual rate
          isPerLitreRate = true;
          rowRate = round2(entry.rate);
          rowAmount = round2(entry.amount > 0 ? entry.amount : litre * rowRate);
        }
      }

      return {
        srNo: idx + 1,
        id: entry.id,
        slipNo: entry.slipNo,
        date: entry.date,
        turn: entry.session,
        litre: round2(litre),
        fat: round2(fat),
        lr: round2(lr),
        snf: round2(snf),
        kFat,
        rate: rowRate,
        isPerLitreRate,
        amount: rowAmount,
        commission: round2(entry.commission || 0),
        typeShort,
      };
    });
  }, [purchases, selectedCustomerCode, dateFrom, dateTo, turnFilter, milkTypeFilter, customerRate]);

  // Totals calculation
  const totals = useMemo(() => {
    let totalLitre = 0;
    let totalKFat = 0;
    let totalAmount = 0;
    let totalCommission = 0;
    let weightedFat = 0;
    let weightedLr = 0;
    let weightedSnf = 0;

    for (const r of billRows) {
      totalLitre += r.litre;
      totalKFat += r.kFat;
      totalAmount += r.amount;
      totalCommission += r.commission;
      weightedFat += r.fat * r.litre;
      weightedLr += r.lr * r.litre;
      weightedSnf += r.snf * r.litre;
    }

    return {
      totalLitre: round2(totalLitre),
      totalKFat: round3(totalKFat),
      totalAmount: round2(totalAmount),
      totalCommission: round2(totalCommission),
      avgFat: totalLitre > 0 ? round2(weightedFat / totalLitre) : 0,
      avgLr: totalLitre > 0 ? round2(weightedLr / totalLitre) : 0,
      avgSnf: totalLitre > 0 ? round2(weightedSnf / totalLitre) : 0,
    };
  }, [billRows]);

  const advance = round2(parseFloat(advanceInput) || 0);
  const previousBalance = round2(parseFloat(prevBalanceInput) || 0);
  const finalNetPayable = round2(
    totals.totalAmount + totals.totalCommission + previousBalance - advance
  );

  const periodPaymentSummary = useMemo(
    () =>
      computePeriodBillPaymentSummary({
        customer: selectedCustomer,
        purchases,
        payments,
        dateFrom,
        dateTo,
        currentPeriodBill: round2(totals.totalAmount + totals.totalCommission),
        manualAdvance: advance,
        manualPreviousBalance: previousBalance,
      }),
    [
      selectedCustomer,
      purchases,
      payments,
      dateFrom,
      dateTo,
      totals.totalAmount,
      totals.totalCommission,
      advance,
      previousBalance,
    ]
  );

  const handleSaveAdjustments = async () => {
    if (!selectedCustomerCode) return;
    await onSaveAdjustment({
      id: adjId,
      customerCode: selectedCustomerCode,
      year: periodYear,
      month: periodMonth,
      advance,
      previousBalance,
      updatedAt: new Date().toISOString(),
    });
    setSavedMsg('Advance और Previous Balance सेव हो गए।');
    setTimeout(() => setSavedMsg(null), 3000);
  };

  const handlePrintLandscape = () => {
    const styleEl = document.createElement('style');
    styleEl.setAttribute('data-temp-landscape', 'true');
    styleEl.innerHTML = `@media print { @page { size: A4 landscape; margin: 8mm; } }`;
    document.head.appendChild(styleEl);

    const cleanup = () => {
      const existing = document.head.querySelector('style[data-temp-landscape="true"]');
      if (existing) existing.remove();
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    triggerPlatformPrint(`Customer_Bill_${selectedCustomerCode || 'Report'}`);
    setTimeout(cleanup, 1500);
  };

  const handleExportPdfLandscape = async () => {
    if (!headerRef.current || !tableRef.current || !footerRef.current) return;
    setExporting(true);
    try {
      const customerLabel = selectedCustomer
        ? `${selectedCustomer.customerCode} - ${selectedCustomer.customerName}`
        : selectedCustomerCode || 'Customer';
      await exportCustomerBillLandscapePdf(
        {
          headerEl: headerRef.current,
          tableEl: tableRef.current,
          footerEl: footerRef.current,
          dairyName: settings.dairyName,
          customerLabel,
        },
        `Customer_Bill_${selectedCustomerCode || 'Bill'}_${dateFrom}_to_${dateTo}`
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto space-y-4">
      {/* Filter & Controls Toolbar */}
      <div className="no-print bg-white border border-[#D1E5DF] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              Customer Bill (विस्तृत ग्राहक दूध खरीद बिल)
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {settings.dairyName} · A4 Landscape Detailed Bill (K Fat = Litre × Fat ÷ 100, Amount = K Fat × Rate)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={!selectedCustomerCode}
              onClick={handlePrintLandscape}
              className="px-4 py-2 text-xs font-semibold bg-[#ECFDF5] hover:bg-[#D1FAE5] disabled:opacity-50 text-teal-900 border border-[#A7F3D0] rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print (A4 Landscape)</span>
            </button>
            <button
              type="button"
              disabled={!selectedCustomerCode || exporting}
              onClick={handleExportPdfLandscape}
              className="px-4 py-2 text-xs font-semibold bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{exporting ? 'Generating PDF...' : 'PDF Export (Landscape)'}</span>
            </button>
          </div>
        </div>

        {savedMsg && (
          <div className="px-4 py-2 rounded-lg text-xs font-medium bg-[#ECFDF5] text-teal-900 border border-[#A7F3D0]">
            {savedMsg}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 items-end">
          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Select Customer <span className="text-rose-600">*</span>
            </label>
            <select
              value={selectedCustomerCode}
              onChange={(e) => setSelectedCustomerCode(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg focus:outline-none focus:border-teal-700"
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
            <label className="block text-xs font-semibold text-slate-700 mb-1">Date From</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg font-mono-tabular"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Date To</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg font-mono-tabular"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Turn (Session)</label>
            <select
              value={turnFilter}
              onChange={(e) => setTurnFilter(e.target.value as 'All' | SessionType)}
              className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg"
            >
              <option value="All">All (Morning + Evening)</option>
              <option value="Morning">Morning</option>
              <option value="Evening">Evening</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Milk Type</label>
            <select
              value={milkTypeFilter}
              onChange={(e) => setMilkTypeFilter(e.target.value as 'All' | MilkType)}
              className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg"
            >
              <option value="All">All Types</option>
              <option value="Cow Milk">Cow</option>
              <option value="Buffalo Milk">Buffalo</option>
              <option value="SP Milk">SP</option>
            </select>
          </div>

          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Advance (₹)</label>
              <input
                type="number"
                step="0.01"
                value={advanceInput}
                onChange={(e) => setAdvanceInput(e.target.value)}
                className="w-full px-2.5 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg font-mono-tabular"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E6F0EC]">
          <div className="flex items-center gap-3 text-xs">
            <label className="font-semibold text-slate-700">Previous Balance (₹):</label>
            <input
              type="number"
              step="0.01"
              value={prevBalanceInput}
              onChange={(e) => setPrevBalanceInput(e.target.value)}
              className="w-32 px-2.5 py-1.5 text-sm bg-white border border-[#C6DCD5] rounded-lg font-mono-tabular"
            />
            <button
              type="button"
              disabled={!selectedCustomerCode}
              onClick={handleSaveAdjustments}
              className="px-3 py-1.5 text-xs font-semibold bg-[#ECFDF5] hover:bg-[#D1FAE5] disabled:opacity-50 text-teal-900 border border-[#A7F3D0] rounded-lg flex items-center gap-1 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Advance / Balance</span>
            </button>
          </div>

          {customerRate && (
            <div className="text-xs text-slate-600 font-mono-tabular">
              Customer Rate Setup ({selectedCustomerCode}): Cow ₹{formatNumber(customerRate.cowFatRate)}/Fat (₹
              {formatNumber(customerRate.cowFatRate * 100)}/K.Fat) · Buffalo ₹
              {formatNumber(customerRate.buffaloFatRate)}/Fat (₹
              {formatNumber(customerRate.buffaloFatRate * 100)}/K.Fat) · SP ₹
              {formatNumber(customerRate.spClrRate)}/CLR
            </div>
          )}
        </div>
      </div>

      {/* DETAILED A4 LANDSCAPE PRINTABLE CUSTOMER BILL */}
      <div
        ref={billRef}
        className="print-landscape bg-white border border-[#B8D4CB] rounded-xl p-6 space-y-4"
      >
        <div ref={headerRef} className="space-y-3 print-avoid-break">
          {/* Bill Header */}
          <div className="border-b-2 border-teal-800 pb-3 flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-teal-950">{settings.dairyName}</h2>
              <p className="text-xs text-slate-600">{settings.dairyLocation}</p>
            </div>
            <div className="text-center">
              <p className="text-base font-bold text-teal-900 tracking-wide uppercase">
                Customer Milk Purchase Bill
              </p>
              <p className="text-xs text-slate-600">
                Period: <strong className="font-mono-tabular">{formatDisplayDate(dateFrom)}</strong> to{' '}
                <strong className="font-mono-tabular">{formatDisplayDate(dateTo)}</strong>
              </p>
            </div>
            <div className="text-right text-xs text-slate-700 font-mono-tabular">
              <p>Print Date: {formatDisplayDate(today)}</p>
              <p className="font-sans">Total Slips: <strong>{billRows.length}</strong></p>
            </div>
          </div>

          {/* Selected Customer Metadata */}
          <div className="print-meta-grid-4 grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#F4F7F6] border border-[#D1E5DF] rounded-lg px-4 py-2.5 text-xs">
            <div>
              <span className="text-slate-500">Customer Code: </span>
              <strong className="font-mono-tabular text-teal-900 text-sm">
                {selectedCustomer?.customerCode || selectedCustomerCode || '-'}
              </strong>
            </div>
            <div>
              <span className="text-slate-500">Customer Name: </span>
              <strong className="text-slate-900 text-sm">
                {selectedCustomer?.customerName || 'Not Selected'}
              </strong>
            </div>
            <div>
              <span className="text-slate-500">Mobile: </span>
              <strong className="font-mono-tabular text-slate-800">
                {selectedCustomer?.mobileNumber || '-'}
              </strong>
            </div>
            <div>
              <span className="text-slate-500">City / Address: </span>
              <strong className="text-slate-800">
                {[selectedCustomer?.city, selectedCustomer?.address].filter(Boolean).join(', ') || '-'}
              </strong>
            </div>
          </div>
        </div>

        {/* MANDATORY 11-COLUMN DETAILED BILL TABLE */}
        <div className="w-full overflow-x-auto print-overflow-visible">
          <table ref={tableRef} className="w-full text-xs border-collapse border border-[#B8D4CB]">
            <thead>
              <tr className="bg-[#ECFDF5] text-teal-950 border-b-2 border-teal-700">
                <th className="border border-[#C6DCD5] px-2 py-2 text-center font-bold whitespace-nowrap">
                  Sr. No.
                </th>
                <th className="border border-[#C6DCD5] px-2 py-2 text-left font-bold whitespace-nowrap">
                  Date
                </th>
                <th className="border border-[#C6DCD5] px-2 py-2 text-left font-bold whitespace-nowrap">
                  Turn
                </th>
                <th className="border border-[#C6DCD5] px-2 py-2 text-right font-bold whitespace-nowrap">
                  Litre
                </th>
                <th className="border border-[#C6DCD5] px-2 py-2 text-right font-bold whitespace-nowrap">
                  Fat
                </th>
                <th className="border border-[#C6DCD5] px-2 py-2 text-right font-bold whitespace-nowrap">
                  LR
                </th>
                <th className="border border-[#C6DCD5] px-2 py-2 text-right font-bold whitespace-nowrap">
                  SNF
                </th>
                <th className="border border-[#C6DCD5] px-2 py-2 text-right font-bold whitespace-nowrap">
                  K Fat
                </th>
                <th className="border border-[#C6DCD5] px-2 py-2 text-right font-bold whitespace-nowrap">
                  Rate
                </th>
                <th className="border border-[#C6DCD5] px-2 py-2 text-right font-bold whitespace-nowrap">
                  Amount
                </th>
                <th className="border border-[#C6DCD5] px-2 py-2 text-center font-bold whitespace-nowrap">
                  Type
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCEBE6]">
              {!selectedCustomerCode ? (
                <tr>
                  <td colSpan={11} className="px-4 py-10 text-center text-slate-500">
                    कृपया ऊपर से Customer चुनें।
                  </td>
                </tr>
              ) : billRows.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-10 text-center text-slate-500">
                    चयनित Customer और Date Range ({formatDisplayDate(dateFrom)} से {formatDisplayDate(dateTo)}) में कोई Milk Purchase एंट्री नहीं मिली।
                  </td>
                </tr>
              ) : (
                billRows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#F7FBF9]">
                    <td className="border border-[#E2ECE9] px-2 py-1.5 text-center font-mono-tabular">
                      {row.srNo}
                    </td>
                    <td className="border border-[#E2ECE9] px-2 py-1.5 font-mono-tabular whitespace-nowrap">
                      {formatDisplayDate(row.date)}
                    </td>
                    <td className="border border-[#E2ECE9] px-2 py-1.5 whitespace-nowrap">
                      {row.turn}
                    </td>
                    <td className="border border-[#E2ECE9] px-2 py-1.5 text-right font-mono-tabular font-medium">
                      {formatNumber(row.litre)}
                    </td>
                    <td className="border border-[#E2ECE9] px-2 py-1.5 text-right font-mono-tabular">
                      {formatNumber(row.fat, 1)}
                    </td>
                    <td className="border border-[#E2ECE9] px-2 py-1.5 text-right font-mono-tabular">
                      {formatNumber(row.lr, 1)}
                    </td>
                    <td className="border border-[#E2ECE9] px-2 py-1.5 text-right font-mono-tabular">
                      {formatNumber(row.snf)}
                    </td>
                    <td className="border border-[#E2ECE9] px-2 py-1.5 text-right font-mono-tabular font-medium text-teal-900">
                      {formatKFat(row.kFat)}
                    </td>
                    <td className="border border-[#E2ECE9] px-2 py-1.5 text-right font-mono-tabular whitespace-nowrap">
                      {formatNumber(row.rate)}{row.isPerLitreRate ? '/L' : ''}
                    </td>
                    <td className="border border-[#E2ECE9] px-2 py-1.5 text-right font-mono-tabular font-semibold text-slate-900">
                      {formatNumber(row.amount)}
                    </td>
                    <td className="border border-[#E2ECE9] px-2 py-1.5 text-center font-semibold text-teal-800 whitespace-nowrap">
                      {row.typeShort}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="bg-[#ECFDF5] font-bold text-teal-950 font-mono-tabular border-t-2 border-teal-700">
                <td colSpan={3} className="border border-[#C6DCD5] px-2 py-2 font-sans text-right">
                  Total / Average:
                </td>
                <td className="border border-[#C6DCD5] px-2 py-2 text-right">
                  {formatNumber(totals.totalLitre)}
                </td>
                <td className="border border-[#C6DCD5] px-2 py-2 text-right">
                  {formatNumber(totals.avgFat, 1)}
                </td>
                <td className="border border-[#C6DCD5] px-2 py-2 text-right">
                  {formatNumber(totals.avgLr, 1)}
                </td>
                <td className="border border-[#C6DCD5] px-2 py-2 text-right">
                  {formatNumber(totals.avgSnf)}
                </td>
                <td className="border border-[#C6DCD5] px-2 py-2 text-right">
                  {formatKFat(totals.totalKFat)}
                </td>
                <td className="border border-[#C6DCD5] px-2 py-2 text-right">-</td>
                <td className="border border-[#C6DCD5] px-2 py-2 text-right">
                  {formatCurrency(totals.totalAmount)}
                </td>
                <td className="border border-[#C6DCD5] px-2 py-2 text-center font-sans">-</td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* MANDATORY BILL FOOTER SUMMARY & SIGNATORIES (Rendered once at end, never split/duplicated) */}
        <div ref={footerRef} className="space-y-4 print-avoid-break">
          <div className="print-summary-grid-7 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2.5 pt-2 text-xs">
            <div className="p-2.5 rounded-lg bg-[#FAFCFB] border border-[#D1E5DF]">
              <span className="text-slate-500 block">Total Litre</span>
              <span className="text-sm font-bold font-mono-tabular text-slate-900">
                {formatNumber(totals.totalLitre)} L
              </span>
            </div>

            <div className="p-2.5 rounded-lg bg-[#FAFCFB] border border-[#D1E5DF]">
              <span className="text-slate-500 block">Total K Fat</span>
              <span className="text-sm font-bold font-mono-tabular text-slate-900">
                {formatKFat(totals.totalKFat)}
              </span>
            </div>

            <div className="p-2.5 rounded-lg bg-[#FAFCFB] border border-[#D1E5DF]">
              <span className="text-slate-500 block">Total Amount</span>
              <span className="text-sm font-bold font-mono-tabular text-slate-900">
                {formatCurrency(totals.totalAmount)}
              </span>
            </div>

            <div className="p-2.5 rounded-lg bg-[#FAFCFB] border border-[#D1E5DF]">
              <span className="text-slate-500 block">Advance (-)</span>
              <span className="text-sm font-bold font-mono-tabular text-rose-700">
                {formatCurrency(advance)}
              </span>
            </div>

            <div className="p-2.5 rounded-lg bg-[#FAFCFB] border border-[#D1E5DF]">
              <span className="text-slate-500 block">Previous Balance (+)</span>
              <span className="text-sm font-bold font-mono-tabular text-slate-900">
                {formatCurrency(previousBalance)}
              </span>
            </div>

            <div className="p-2.5 rounded-lg bg-[#FAFCFB] border border-[#D1E5DF]">
              <span className="text-slate-500 block">Commission (+)</span>
              <span className="text-sm font-bold font-mono-tabular text-slate-900">
                {formatCurrency(totals.totalCommission)}
              </span>
            </div>

            <div className="p-2.5 rounded-lg bg-[#ECFDF5] border-2 border-teal-700">
              <span className="text-teal-900 block font-bold">Final Net Payable</span>
              <span className="text-base font-bold font-mono-tabular text-teal-950">
                {formatCurrency(finalNetPayable)}
              </span>
            </div>
          </div>

          {/* Payment Reconciliation Strip: Total Bill, Total Paid, Remaining Balance (Zero double-deduction) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="p-2.5 rounded-lg bg-[#F4F7F6] border border-[#D1E5DF] flex items-center justify-between">
              <span className="text-slate-600 font-semibold">Total Bill (कुल बिल राशि)</span>
              <span className="text-sm font-bold font-mono-tabular text-slate-900">
                {formatCurrency(periodPaymentSummary.totalBillPayable)}
              </span>
            </div>

            <div className="p-2.5 rounded-lg bg-[#F4F7F6] border border-[#D1E5DF] flex items-center justify-between">
              <span className="text-slate-600 font-semibold">
                Total Paid ({formatDisplayDate(dateFrom)} - {formatDisplayDate(dateTo)})
              </span>
              <span className="text-sm font-bold font-mono-tabular text-emerald-700">
                - {formatCurrency(periodPaymentSummary.periodPaid)}
              </span>
            </div>

            <div
              className={`p-2.5 rounded-lg border-2 flex items-center justify-between ${
                periodPaymentSummary.remainingBalance >= 0
                  ? 'bg-[#ECFDF5] border-teal-700'
                  : 'bg-amber-50 border-amber-400'
              }`}
            >
              <span className="font-bold text-teal-950">
                {periodPaymentSummary.remainingBalance >= 0
                  ? 'Remaining Balance (शेष बकाया)'
                  : 'Advance Balance (अग्रिम)'}
              </span>
              <span className="text-base font-bold font-mono-tabular text-teal-950">
                {formatCurrency(Math.abs(periodPaymentSummary.remainingBalance))}
              </span>
            </div>
          </div>

          {/* Signatory Line */}
          <div className="pt-6 flex items-center justify-between text-xs text-slate-600 border-t border-[#E2ECE9]">
            <span>Receiver&apos;s Signature</span>
            <span className="font-semibold text-teal-900">
              For, {settings.dairyName}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
