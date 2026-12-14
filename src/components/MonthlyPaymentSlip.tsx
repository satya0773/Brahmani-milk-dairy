import { Download, FileCheck2, Printer, Save, Search } from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';
import { AppSettings, Customer, CustomerPayment, MilkEntry, MonthlyAdjustment } from '../types/dairy';
import {
  formatCurrency,
  formatDisplayDate,
  formatNumber,
  MONTHS_LIST,
  round2,
  summarizeMilkEntries,
} from '../utils/calculations';
import { computePeriodBillPaymentSummary } from '../utils/paymentLedger';
import { exportSlipElementsToPdf } from '../utils/pdfExport';
import { triggerPlatformPrint } from '../utils/platformBridge';

interface MonthlyPaymentSlipProps {
  settings: AppSettings;
  customers: Customer[];
  purchases: MilkEntry[];
  payments: CustomerPayment[];
  monthlyAdjustments: MonthlyAdjustment[];
  onSaveAdjustment: (adj: MonthlyAdjustment) => Promise<void>;
}

interface CustomerMonthlySlipData {
  customerCode: string;
  customerName: string;
  mobileNumber: string;
  city: string;
  morningLitre: number;
  eveningLitre: number;
  entries: MilkEntry[];
  summary: ReturnType<typeof summarizeMilkEntries>;
  advance: number;
  previousBalance: number;
  paidInMonth: number;
  finalPayableAmount: number;
  remainingBalance: number;
}

export const MonthlyPaymentSlip: React.FC<MonthlyPaymentSlipProps> = ({
  settings,
  customers,
  purchases,
  payments,
  monthlyAdjustments,
  onSaveAdjustment,
}) => {
  const now = new Date();
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [slipScope, setSlipScope] = useState<'all' | 'individual'>('all');
  const [individualCustomerCode, setIndividualCustomerCode] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [singlePrintCode, setSinglePrintCode] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [includeDailyEntries, setIncludeDailyEntries] = useState(true);

  // Local edit drafts for Advance & Previous Balance per customer
  const [draftEdits, setDraftEdits] = useState<
    Record<string, { advance: string; previousBalance: string }>
  >({});
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const slipRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const yearOptions = useMemo(() => {
    const years = new Set<number>([now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1]);
    for (const p of purchases) {
      const y = parseInt(p.date.slice(0, 4), 10);
      if (Number.isFinite(y)) years.add(y);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [purchases]);

  const monthPrefix = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
  const monthLabel =
    MONTHS_LIST.find((m) => m.value === selectedMonth)?.label ?? String(selectedMonth);

  const customerSlips = useMemo<CustomerMonthlySlipData[]>(() => {
    const monthEntries = purchases.filter((p) => p.date.startsWith(monthPrefix));

    const grouped = new Map<string, MilkEntry[]>();
    for (const entry of monthEntries) {
      const code = entry.customerCode;
      const list = grouped.get(code) ?? [];
      list.push(entry);
      grouped.set(code, list);
    }

    const slips: CustomerMonthlySlipData[] = [];

    for (const [code, list] of grouped.entries()) {
      const sortedEntries = [...list].sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        if (a.session !== b.session) return a.session === 'Morning' ? -1 : 1;
        return a.slipNo - b.slipNo;
      });

      const cust = customers.find(
        (c) => c.customerCode.toLowerCase() === code.toLowerCase()
      );
      const morningLitre = round2(
        sortedEntries
          .filter((e) => e.session === 'Morning')
          .reduce((acc, e) => acc + e.litre, 0)
      );
      const eveningLitre = round2(
        sortedEntries
          .filter((e) => e.session === 'Evening')
          .reduce((acc, e) => acc + e.litre, 0)
      );

      const summary = summarizeMilkEntries(sortedEntries);
      const adjId = `${cust?.customerCode ?? code}__${selectedYear}-${selectedMonth}`;
      const savedAdj = monthlyAdjustments.find((a) => a.id === adjId);

      const monthStartDate = `${monthPrefix}-01`;
      const monthEndDate = `${monthPrefix}-31`;
      const currentMonthBill = round2(summary.total.amount + summary.total.commission);

      const paySummary = computePeriodBillPaymentSummary({
        customer: cust,
        purchases,
        payments,
        dateFrom: monthStartDate,
        dateTo: monthEndDate,
        currentPeriodBill: currentMonthBill,
        manualAdvance: savedAdj ? savedAdj.advance : 0,
        manualPreviousBalance: savedAdj ? savedAdj.previousBalance : null,
      });

      const advance = savedAdj ? savedAdj.advance : 0;
      const previousBalance = paySummary.effectivePreviousBalance;
      const finalPayableAmount = paySummary.totalBillPayable;

      slips.push({
        customerCode: cust?.customerCode ?? code,
        customerName: cust?.customerName ?? sortedEntries[0].customerName,
        mobileNumber: cust?.mobileNumber ?? '',
        city: cust?.city ?? sortedEntries[0].city ?? '',
        morningLitre,
        eveningLitre,
        entries: sortedEntries,
        summary,
        advance,
        previousBalance,
        paidInMonth: paySummary.periodPaid,
        finalPayableAmount,
        remainingBalance: paySummary.remainingBalance,
      });
    }

    return slips.sort((a, b) =>
      a.customerCode.localeCompare(b.customerCode, undefined, { numeric: true })
    );
  }, [purchases, payments, customers, monthPrefix, monthlyAdjustments, selectedYear, selectedMonth]);

  const filteredSlips = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customerSlips.filter((s) => {
      if (slipScope === 'individual' && individualCustomerCode && s.customerCode !== individualCustomerCode) {
        return false;
      }
      if (!q) return true;
      return (
        s.customerCode.toLowerCase().includes(q) ||
        s.customerName.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q) ||
        s.mobileNumber.includes(q)
      );
    });
  }, [customerSlips, slipScope, individualCustomerCode, searchQuery]);

  const grandTotalLitre = useMemo(
    () => round2(filteredSlips.reduce((acc, s) => acc + s.summary.total.litre, 0)),
    [filteredSlips]
  );
  const grandTotalPayable = useMemo(
    () => round2(filteredSlips.reduce((acc, s) => acc + s.finalPayableAmount, 0)),
    [filteredSlips]
  );

  const handleSaveCustomerAdjustment = async (slip: CustomerMonthlySlipData) => {
    const draft = draftEdits[slip.customerCode];
    const adv = draft ? parseFloat(draft.advance) || 0 : slip.advance;
    const prev = draft ? parseFloat(draft.previousBalance) || 0 : slip.previousBalance;

    await onSaveAdjustment({
      id: `${slip.customerCode}__${selectedYear}-${selectedMonth}`,
      customerCode: slip.customerCode,
      year: selectedYear,
      month: selectedMonth,
      advance: round2(adv),
      previousBalance: round2(prev),
      updatedAt: new Date().toISOString(),
    });
    setSavedNotice(`${slip.customerName} (${slip.customerCode}) का Advance व Previous Balance सेव हो गया।`);
    setTimeout(() => setSavedNotice(null), 3500);
  };

  const handlePrintAll = () => {
    setSinglePrintCode(null);
    setTimeout(() => {
      triggerPlatformPrint(`Monthly_Payment_Slips_${selectedYear}_${selectedMonth}`);
    }, 50);
  };

  const handlePrintSingle = (code: string) => {
    setSinglePrintCode(code);
    setTimeout(() => {
      triggerPlatformPrint(`Monthly_Payment_Slip_${code}`);
      setSinglePrintCode(null);
    }, 80);
  };

  const handleExportAllPdf = async () => {
    const elements = filteredSlips
      .map((s) => slipRefs.current[s.customerCode])
      .filter((el): el is HTMLDivElement => Boolean(el));
    if (elements.length === 0) return;

    setExporting(true);
    try {
      await exportSlipElementsToPdf(
        elements,
        `Monthly_Payment_Slips_${selectedYear}_${String(selectedMonth).padStart(2, '0')}`
      );
    } finally {
      setExporting(false);
    }
  };

  const handleExportSinglePdf = async (slip: CustomerMonthlySlipData) => {
    const el = slipRefs.current[slip.customerCode];
    if (!el) return;
    setExporting(true);
    try {
      await exportSlipElementsToPdf(
        [el],
        `Payment_Slip_${slip.customerCode}_${selectedYear}_${String(selectedMonth).padStart(2, '0')}`
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="max-w-[1260px] mx-auto space-y-5">
      {/* Control Panel */}
      <div className="no-print bg-white border border-[#D1E5DF] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              Monthly Payment Slip (मासिक पेमेंट स्लिप)
            </h1>
            <p className="text-xs text-slate-600 mt-0.5">
              All Customers Payment Slip एक साथ या Individual Customer Slip जनरेट, प्रिंट व PDF में सेव करें
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={filteredSlips.length === 0}
              onClick={handlePrintAll}
              className="px-4 py-2 text-xs font-semibold bg-[#ECFDF5] hover:bg-[#D1FAE5] disabled:opacity-50 text-teal-900 border border-[#A7F3D0] rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print All Slips ({filteredSlips.length})</span>
            </button>
            <button
              type="button"
              disabled={filteredSlips.length === 0 || exporting}
              onClick={handleExportAllPdf}
              className="px-4 py-2 text-xs font-semibold bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{exporting ? 'Exporting PDF...' : 'Export All Slips (PDF)'}</span>
            </button>
          </div>
        </div>

        {savedNotice && (
          <div className="px-4 py-2.5 rounded-lg text-xs font-medium bg-[#ECFDF5] text-teal-900 border border-[#A7F3D0]">
            {savedNotice}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Month Select
            </label>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg"
            >
              {MONTHS_LIST.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Year Select
            </label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg font-mono-tabular"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Slip Mode
            </label>
            <select
              value={slipScope}
              onChange={(e) => setSlipScope(e.target.value as 'all' | 'individual')}
              className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg"
            >
              <option value="all">All Customers Payment Slip</option>
              <option value="individual">Individual Customer Payment Slip</option>
            </select>
          </div>

          {slipScope === 'individual' ? (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Select Customer
              </label>
              <select
                value={individualCustomerCode}
                onChange={(e) => setIndividualCustomerCode(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg"
              >
                <option value="">-- Select Customer --</option>
                {customerSlips.map((s) => (
                  <option key={s.customerCode} value={s.customerCode}>
                    {s.customerCode} - {s.customerName}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Search Customer
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Code या Name..."
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg"
                />
              </div>
            </div>
          )}

          <div className="flex items-center h-10">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={includeDailyEntries}
                onChange={(e) => setIncludeDailyEntries(e.target.checked)}
                className="rounded border-slate-300 text-teal-700"
              />
              <span>दैनिक एंट्री तालिका दिखाएं</span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#E6F0EC] text-xs">
          <div className="p-3 rounded-lg bg-[#FAFCFB] border border-[#D1E5DF]">
            <span className="text-slate-500 block">Selected Month &amp; Year</span>
            <span className="font-bold text-slate-900">
              {monthLabel} {selectedYear} · {filteredSlips.length} Slips
            </span>
          </div>
          <div className="p-3 rounded-lg bg-[#FAFCFB] border border-[#D1E5DF]">
            <span className="text-slate-500 block">Total Litre</span>
            <span className="font-bold text-teal-900 font-mono-tabular">
              {formatNumber(grandTotalLitre)} L
            </span>
          </div>
          <div className="p-3 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0]">
            <span className="text-teal-800 block font-semibold">Total Final Payable</span>
            <span className="font-bold text-teal-950 font-mono-tabular">
              {formatCurrency(grandTotalPayable)}
            </span>
          </div>
        </div>
      </div>

      {/* Generated Slips */}
      {filteredSlips.length === 0 ? (
        <div className="bg-white border border-[#D1E5DF] rounded-xl p-10 text-center text-slate-500">
          <FileCheck2 className="w-10 h-10 text-teal-700 mx-auto mb-2 opacity-60" />
          <p className="text-sm font-medium">
            {monthLabel} {selectedYear} के लिए कोई Milk Purchase एंट्री नहीं मिली।
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {filteredSlips.map((slip, idx) => {
            const hideForSinglePrint =
              singlePrintCode !== null && singlePrintCode !== slip.customerCode;

            const draft = draftEdits[slip.customerCode];
            const advanceVal = draft ? parseFloat(draft.advance) || 0 : slip.advance;
            const prevBalVal = draft ? parseFloat(draft.previousBalance) || 0 : slip.previousBalance;
            const liveFinalPayable = round2(
              slip.summary.total.amount + slip.summary.total.commission + prevBalVal - advanceVal
            );
            const liveRemainingBalance = round2(liveFinalPayable - slip.paidInMonth);

            return (
              <div
                key={slip.customerCode}
                className={`${hideForSinglePrint ? 'no-print' : ''} ${
                  idx < filteredSlips.length - 1 ? 'print-page-break' : ''
                }`}
              >
                {/* Individual Action + Advance / Previous Balance Editor Bar */}
                <div className="no-print flex flex-wrap items-center justify-between gap-3 mb-2 px-1">
                  <span className="text-xs font-semibold text-teal-900">
                    Slip #{idx + 1} · {slip.customerCode} - {slip.customerName}
                  </span>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5 text-xs">
                      <label className="text-slate-600 font-medium">Advance (₹):</label>
                      <input
                        type="number"
                        step="0.01"
                        value={draft?.advance ?? String(slip.advance)}
                        onChange={(e) =>
                          setDraftEdits((prev) => ({
                            ...prev,
                            [slip.customerCode]: {
                              advance: e.target.value,
                              previousBalance:
                                prev[slip.customerCode]?.previousBalance ??
                                String(slip.previousBalance),
                            },
                          }))
                        }
                        className="w-24 px-2 py-1 bg-white border border-[#C6DCD5] rounded font-mono-tabular"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 text-xs">
                      <label className="text-slate-600 font-medium">Prev. Balance (₹):</label>
                      <input
                        type="number"
                        step="0.01"
                        value={draft?.previousBalance ?? String(slip.previousBalance)}
                        onChange={(e) =>
                          setDraftEdits((prev) => ({
                            ...prev,
                            [slip.customerCode]: {
                              advance:
                                prev[slip.customerCode]?.advance ?? String(slip.advance),
                              previousBalance: e.target.value,
                            },
                          }))
                        }
                        className="w-24 px-2 py-1 bg-white border border-[#C6DCD5] rounded font-mono-tabular"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSaveCustomerAdjustment(slip)}
                      className="px-2.5 py-1.5 text-xs font-semibold bg-[#ECFDF5] hover:bg-[#D1FAE5] text-teal-900 border border-[#A7F3D0] rounded-md flex items-center gap-1 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save Adj.</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handlePrintSingle(slip.customerCode)}
                      className="px-3 py-1.5 text-xs font-medium bg-white hover:bg-[#ECFDF5] text-teal-900 border border-[#C6DCD5] rounded-md flex items-center gap-1 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Slip</span>
                    </button>

                    <button
                      type="button"
                      disabled={exporting}
                      onClick={() => handleExportSinglePdf(slip)}
                      className="px-3 py-1.5 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Save PDF</span>
                    </button>
                  </div>
                </div>

                {/* Printable Payment Slip Card */}
                <div
                  ref={(el) => {
                    slipRefs.current[slip.customerCode] = el;
                  }}
                  className="bg-white border border-[#B8D4CB] rounded-xl p-6 space-y-4 print-avoid-break"
                >
                  {/* Dairy Name Header */}
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-teal-700 pb-3">
                    <div>
                      <h2 className="text-lg font-bold text-teal-950">{settings.dairyName}</h2>
                      <p className="text-xs text-slate-600">{settings.dairyLocation}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-teal-800">
                        Monthly Payment Slip (मासिक पेमेंट स्लिप)
                      </p>
                      <p className="text-xs text-slate-700 font-medium">
                        Month: <strong>{monthLabel}</strong> · Year: <strong className="font-mono-tabular">{selectedYear}</strong>
                      </p>
                    </div>
                  </div>

                  {/* Customer Info Row */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#FAFCFB] border border-[#D1E5DF] rounded-lg p-3.5 text-xs">
                    <div>
                      <span className="text-slate-500 block">Customer Code</span>
                      <span className="font-bold text-teal-900 font-mono-tabular text-sm">
                        {slip.customerCode}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Customer Name</span>
                      <span className="font-bold text-slate-900 text-sm">{slip.customerName}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">City / Mobile</span>
                      <span className="font-medium text-slate-800">
                        {slip.city || '-'} {slip.mobileNumber ? `· ${slip.mobileNumber}` : ''}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Morning / Evening Litre</span>
                      <span className="font-bold text-slate-900 font-mono-tabular">
                        M: {formatNumber(slip.morningLitre)} L · E: {formatNumber(slip.eveningLitre)} L
                      </span>
                    </div>
                  </div>

                  {/* Milk Summary Table (Total Cow, Total Buffalo, Total SP, Total Litre, Avg Fat, Avg CLR) */}
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-xs">
                    <div className="p-3 bg-[#FAFCFB] border border-[#D1E5DF] rounded-lg">
                      <span className="text-slate-500 block">Total Cow Milk Litre</span>
                      <span className="text-sm font-bold font-mono-tabular text-slate-900">
                        {formatNumber(slip.summary.cow.litre)} L
                      </span>
                    </div>
                    <div className="p-3 bg-[#FAFCFB] border border-[#D1E5DF] rounded-lg">
                      <span className="text-slate-500 block">Total Buffalo Milk Litre</span>
                      <span className="text-sm font-bold font-mono-tabular text-slate-900">
                        {formatNumber(slip.summary.buffalo.litre)} L
                      </span>
                    </div>
                    <div className="p-3 bg-[#FAFCFB] border border-[#D1E5DF] rounded-lg">
                      <span className="text-slate-500 block">Total SP Milk Litre</span>
                      <span className="text-sm font-bold font-mono-tabular text-slate-900">
                        {formatNumber(slip.summary.sp.litre)} L
                      </span>
                    </div>
                    <div className="p-3 bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg">
                      <span className="text-teal-800 block font-semibold">Total Litre</span>
                      <span className="text-sm font-bold font-mono-tabular text-teal-950">
                        {formatNumber(slip.summary.total.litre)} L
                      </span>
                    </div>
                    <div className="p-3 bg-[#FAFCFB] border border-[#D1E5DF] rounded-lg">
                      <span className="text-slate-500 block">Average Fat</span>
                      <span className="text-sm font-bold font-mono-tabular text-slate-900">
                        {formatNumber(slip.summary.total.avgFat)}%
                      </span>
                    </div>
                    <div className="p-3 bg-[#FAFCFB] border border-[#D1E5DF] rounded-lg">
                      <span className="text-slate-500 block">Average CLR</span>
                      <span className="text-sm font-bold font-mono-tabular text-slate-900">
                        {formatNumber(slip.summary.total.avgClr)}
                      </span>
                    </div>
                  </div>

                  {/* Milk Type Detailed Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs sm:text-sm border border-[#D1E5DF]">
                      <thead className="bg-[#ECFDF5] text-teal-950">
                        <tr>
                          <th className="text-left px-3 py-2 font-semibold">Milk Type</th>
                          <th className="text-right px-3 py-2 font-semibold">Entries</th>
                          <th className="text-right px-3 py-2 font-semibold">Total Litre</th>
                          <th className="text-right px-3 py-2 font-semibold">Avg Fat / CLR</th>
                          <th className="text-right px-3 py-2 font-semibold">Avg Rate</th>
                          <th className="text-right px-3 py-2 font-semibold">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EDF3F1] font-mono-tabular">
                        <tr>
                          <td className="px-3 py-2 font-sans font-semibold text-slate-800">Cow Milk</td>
                          <td className="px-3 py-2 text-right">{slip.summary.cow.entries}</td>
                          <td className="px-3 py-2 text-right">{formatNumber(slip.summary.cow.litre)} L</td>
                          <td className="px-3 py-2 text-right">{formatNumber(slip.summary.cow.avgFat)}% Fat</td>
                          <td className="px-3 py-2 text-right">{formatCurrency(slip.summary.cow.avgRate)}</td>
                          <td className="px-3 py-2 text-right font-semibold">{formatCurrency(slip.summary.cow.amount)}</td>
                        </tr>
                        <tr>
                          <td className="px-3 py-2 font-sans font-semibold text-slate-800">Buffalo Milk</td>
                          <td className="px-3 py-2 text-right">{slip.summary.buffalo.entries}</td>
                          <td className="px-3 py-2 text-right">{formatNumber(slip.summary.buffalo.litre)} L</td>
                          <td className="px-3 py-2 text-right">{formatNumber(slip.summary.buffalo.avgFat)}% Fat</td>
                          <td className="px-3 py-2 text-right">{formatCurrency(slip.summary.buffalo.avgRate)}</td>
                          <td className="px-3 py-2 text-right font-semibold">{formatCurrency(slip.summary.buffalo.amount)}</td>
                        </tr>
                        <tr>
                          <td className="px-3 py-2 font-sans font-semibold text-slate-800">SP Milk</td>
                          <td className="px-3 py-2 text-right">{slip.summary.sp.entries}</td>
                          <td className="px-3 py-2 text-right">{formatNumber(slip.summary.sp.litre)} L</td>
                          <td className="px-3 py-2 text-right">{formatNumber(slip.summary.sp.avgClr)} CLR</td>
                          <td className="px-3 py-2 text-right">{formatCurrency(slip.summary.sp.avgRate)}</td>
                          <td className="px-3 py-2 text-right font-semibold">{formatCurrency(slip.summary.sp.amount)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* Optional Daily Entries Log */}
                  {includeDailyEntries && (
                    <div className="overflow-x-auto">
                      <p className="text-xs font-semibold text-slate-700 mb-1.5">
                        Daily Morning &amp; Evening Entries ({slip.entries.length} Slips)
                      </p>
                      <table className="w-full text-[11px] border border-[#E2ECE9]">
                        <thead className="bg-[#F4F7F6] text-slate-700">
                          <tr>
                            <th className="text-left px-2.5 py-1.5">Date</th>
                            <th className="text-left px-2.5 py-1.5">Session</th>
                            <th className="text-left px-2.5 py-1.5">Slip</th>
                            <th className="text-left px-2.5 py-1.5">Milk Type</th>
                            <th className="text-right px-2.5 py-1.5">Litre</th>
                            <th className="text-right px-2.5 py-1.5">Fat %</th>
                            <th className="text-right px-2.5 py-1.5">CLR</th>
                            <th className="text-right px-2.5 py-1.5">Rate</th>
                            <th className="text-right px-2.5 py-1.5">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EDF3F1] font-mono-tabular">
                          {slip.entries.map((e) => (
                            <tr key={e.id}>
                              <td className="px-2.5 py-1">{formatDisplayDate(e.date)}</td>
                              <td className="px-2.5 py-1 font-sans">{e.session}</td>
                              <td className="px-2.5 py-1">#{e.slipNo}</td>
                              <td className="px-2.5 py-1 font-sans">{e.milkType}</td>
                              <td className="px-2.5 py-1 text-right">{formatNumber(e.litre)}</td>
                              <td className="px-2.5 py-1 text-right">{formatNumber(e.fat, 1)}</td>
                              <td className="px-2.5 py-1 text-right">{formatNumber(e.clr, 1)}</td>
                              <td className="px-2.5 py-1 text-right">{formatNumber(e.rate)}</td>
                              <td className="px-2.5 py-1 text-right font-semibold">
                                {formatCurrency(e.amount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Financial Summary: Total Amount, Commission, Advance, Previous Balance, Total Payable, Paid, Remaining */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 pt-3 border-t border-[#D1E5DF] text-xs">
                    <div className="p-2.5 rounded-lg bg-[#FAFCFB] border border-[#D1E5DF]">
                      <span className="text-slate-500 block">Total Amount</span>
                      <span className="text-sm font-bold font-mono-tabular text-slate-900">
                        {formatCurrency(slip.summary.total.amount)}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#FAFCFB] border border-[#D1E5DF]">
                      <span className="text-slate-500 block">Commission (+)</span>
                      <span className="text-sm font-bold font-mono-tabular text-slate-900">
                        {formatCurrency(slip.summary.total.commission)}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#FAFCFB] border border-[#D1E5DF]">
                      <span className="text-slate-500 block">Advance (-)</span>
                      <span className="text-sm font-bold font-mono-tabular text-rose-700">
                        {formatCurrency(advanceVal)}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#FAFCFB] border border-[#D1E5DF]">
                      <span className="text-slate-500 block">Prev. Balance (+)</span>
                      <span className="text-sm font-bold font-mono-tabular text-slate-900">
                        {formatCurrency(prevBalVal)}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#FAFCFB] border border-[#D1E5DF]">
                      <span className="text-slate-600 block font-semibold">Total Bill Payable</span>
                      <span className="text-sm font-bold font-mono-tabular text-slate-900">
                        {formatCurrency(liveFinalPayable)}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#FAFCFB] border border-[#D1E5DF]">
                      <span className="text-slate-600 block font-semibold">Paid in Month (-)</span>
                      <span className="text-sm font-bold font-mono-tabular text-emerald-700">
                        {formatCurrency(slip.paidInMonth)}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#ECFDF5] border border-teal-700">
                      <span className="text-teal-900 block font-bold">
                        {liveRemainingBalance >= 0 ? 'Remaining Balance' : 'Advance Credit'}
                      </span>
                      <span className="text-base font-bold font-mono-tabular text-teal-950">
                        {formatCurrency(Math.abs(liveRemainingBalance))}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
