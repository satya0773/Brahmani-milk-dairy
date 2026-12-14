import { Download, Printer, ReceiptText, Search } from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';
import {
  AppSettings,
  Customer,
  CustomerPayment,
  MilkEntry,
  MilkType,
  NavRoute,
  SessionType,
  Trader,
} from '../types/dairy';
import {
  formatCurrency,
  formatDisplayDate,
  formatNumber,
  getTodayISO,
  round2,
  summarizeMilkEntries,
} from '../utils/calculations';
import { getCustomerBalanceSummary } from '../utils/paymentLedger';
import { exportElementToPdf } from '../utils/pdfExport';
import { triggerPlatformPrint } from '../utils/platformBridge';

export type StandardReportType =
  | 'purchase'
  | 'sale'
  | 'customer-bill'
  | 'trader-bill'
  | 'daily-summary'
  | 'date-wise'
  | 'monthly';

interface StandardReportsProps {
  reportType: StandardReportType;
  settings: AppSettings;
  customers: Customer[];
  traders: Trader[];
  purchases: MilkEntry[];
  sales: MilkEntry[];
  payments?: CustomerPayment[];
  onNavigate?: (route: NavRoute) => void;
}

export const StandardReports: React.FC<StandardReportsProps> = ({
  reportType,
  settings,
  customers,
  traders,
  purchases,
  sales,
  payments = [],
  onNavigate,
}) => {
  const today = getTodayISO();
  const monthStart = `${today.slice(0, 7)}-01`;

  const [dateFrom, setDateFrom] = useState(
    reportType === 'daily-summary' ? today : monthStart
  );
  const [dateTo, setDateTo] = useState(today);
  const [sessionFilter, setSessionFilter] = useState<'All' | SessionType>('All');
  const [milkTypeFilter, setMilkTypeFilter] = useState<'All' | MilkType>('All');
  const [selectedPartyCode, setSelectedPartyCode] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [exporting, setExporting] = useState(false);

  const printRef = useRef<HTMLDivElement>(null);

  const titles: Record<StandardReportType, { en: string; hi: string }> = {
    purchase: { en: 'Milk Purchase Report', hi: 'दूध खरीद रिपोर्ट' },
    sale: { en: 'Milk Sale Report', hi: 'दूध बिक्री रिपोर्ट' },
    'customer-bill': { en: 'Customer Bill', hi: 'ग्राहक बिल' },
    'trader-bill': { en: 'Trader Bill', hi: 'व्यापारी बिल' },
    'daily-summary': { en: 'Daily Summary', hi: 'दैनिक सारांश' },
    'date-wise': { en: 'Date Wise Report', hi: 'तिथि वार रिपोर्ट' },
    monthly: { en: 'Monthly Report', hi: 'मासिक रिपोर्ट' },
  };

  const filterEntry = (e: MilkEntry) => {
    if (dateFrom && e.date < dateFrom) return false;
    if (dateTo && e.date > dateTo) return false;
    if (sessionFilter !== 'All' && e.session !== sessionFilter) return false;
    if (milkTypeFilter !== 'All' && e.milkType !== milkTypeFilter) return false;
    if (selectedPartyCode && e.customerCode !== selectedPartyCode) return false;

    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      String(e.slipNo).includes(q) ||
      e.customerCode.toLowerCase().includes(q) ||
      e.customerName.toLowerCase().includes(q) ||
      e.milkType.toLowerCase().includes(q) ||
      e.session.toLowerCase().includes(q) ||
      e.city.toLowerCase().includes(q)
    );
  };

  const filteredPurchases = useMemo(
    () => purchases.filter(filterEntry),
    [purchases, dateFrom, dateTo, sessionFilter, milkTypeFilter, selectedPartyCode, searchQuery]
  );

  const filteredSales = useMemo(
    () => sales.filter(filterEntry),
    [sales, dateFrom, dateTo, sessionFilter, milkTypeFilter, selectedPartyCode, searchQuery]
  );

  const dateWiseRows = useMemo(() => {
    const map = new Map<
      string,
      {
        date: string;
        purLitre: number;
        purAmount: number;
        salLitre: number;
        salAmount: number;
        purCount: number;
        salCount: number;
      }
    >();

    for (const p of filteredPurchases) {
      const existing = map.get(p.date) ?? {
        date: p.date,
        purLitre: 0,
        purAmount: 0,
        salLitre: 0,
        salAmount: 0,
        purCount: 0,
        salCount: 0,
      };
      existing.purLitre = round2(existing.purLitre + p.litre);
      existing.purAmount = round2(existing.purAmount + p.netAmount);
      existing.purCount += 1;
      map.set(p.date, existing);
    }

    for (const s of filteredSales) {
      const existing = map.get(s.date) ?? {
        date: s.date,
        purLitre: 0,
        purAmount: 0,
        salLitre: 0,
        salAmount: 0,
        purCount: 0,
        salCount: 0,
      };
      existing.salLitre = round2(existing.salLitre + s.litre);
      existing.salAmount = round2(existing.salAmount + s.netAmount);
      existing.salCount += 1;
      map.set(s.date, existing);
    }

    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [filteredPurchases, filteredSales]);

  // Customer-wise monthly summary for Monthly Report (including Paid & Closing Balance)
  const monthlyCustomerRows = useMemo(() => {
    const map = new Map<
      string,
      {
        customerCode: string;
        customerName: string;
        cowLitre: number;
        buffaloLitre: number;
        spLitre: number;
        totalLitre: number;
        totalAmount: number;
        commission: number;
        netAmount: number;
        periodPaid: number;
        closingBalance: number;
        entries: number;
      }
    >();

    for (const p of filteredPurchases) {
      const existing = map.get(p.customerCode) ?? {
        customerCode: p.customerCode,
        customerName: p.customerName,
        cowLitre: 0,
        buffaloLitre: 0,
        spLitre: 0,
        totalLitre: 0,
        totalAmount: 0,
        commission: 0,
        netAmount: 0,
        periodPaid: 0,
        closingBalance: 0,
        entries: 0,
      };
      if (p.milkType === 'Cow Milk') existing.cowLitre = round2(existing.cowLitre + p.litre);
      if (p.milkType === 'Buffalo Milk') existing.buffaloLitre = round2(existing.buffaloLitre + p.litre);
      if (p.milkType === 'SP Milk') existing.spLitre = round2(existing.spLitre + p.litre);
      existing.totalLitre = round2(existing.totalLitre + p.litre);
      existing.totalAmount = round2(existing.totalAmount + p.amount);
      existing.commission = round2(existing.commission + p.commission);
      existing.netAmount = round2(existing.netAmount + p.netAmount);
      existing.entries += 1;
      map.set(p.customerCode, existing);
    }

    for (const row of map.values()) {
      const cust = customers.find(
        (c) => c.customerCode.toLowerCase() === row.customerCode.toLowerCase()
      );
      const periodPaid = round2(
        payments
          .filter((pay) => {
            if (pay.customerCode.toLowerCase() !== row.customerCode.toLowerCase()) return false;
            if (dateFrom && pay.date < dateFrom) return false;
            if (dateTo && pay.date > dateTo) return false;
            return true;
          })
          .reduce((sum, pay) => sum + (Number(pay.amount) || 0), 0)
      );
      row.periodPaid = periodPaid;
      row.closingBalance = getCustomerBalanceSummary(cust, purchases, payments).netOutstanding;
    }

    return Array.from(map.values()).sort((a, b) =>
      a.customerCode.localeCompare(b.customerCode, undefined, { numeric: true })
    );
  }, [filteredPurchases, customers, purchases, payments, dateFrom, dateTo]);

  const monthlyTotalPaid = useMemo(
    () => round2(monthlyCustomerRows.reduce((s, r) => s + r.periodPaid, 0)),
    [monthlyCustomerRows]
  );

  const purSummary = useMemo(() => summarizeMilkEntries(filteredPurchases), [filteredPurchases]);
  const salSummary = useMemo(() => summarizeMilkEntries(filteredSales), [filteredSales]);

  const activeLedger =
    reportType === 'sale' || reportType === 'trader-bill' ? filteredSales : filteredPurchases;
  const activeSummary =
    reportType === 'sale' || reportType === 'trader-bill' ? salSummary : purSummary;

  const partyOptions = useMemo(() => {
    if (reportType === 'trader-bill') {
      return traders.map((t) => ({ code: t.traderCode, name: t.traderName }));
    }
    if (reportType === 'sale') {
      return [
        ...customers.map((c) => ({ code: c.customerCode, name: c.customerName })),
        ...traders.map((t) => ({ code: t.traderCode, name: t.traderName })),
      ];
    }
    return customers.map((c) => ({ code: c.customerCode, name: c.customerName }));
  }, [reportType, customers, traders]);

  const handleExportPdf = async () => {
    if (!printRef.current) return;
    setExporting(true);
    try {
      await exportElementToPdf(
        printRef.current,
        `${titles[reportType].en.replace(/\s+/g, '_')}_${dateFrom}_to_${dateTo}`
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="max-w-[1380px] mx-auto space-y-4">
      {/* Filter & Action Toolbar */}
      <div className="no-print bg-white border border-[#D1E5DF] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              {titles[reportType].en} ({titles[reportType].hi})
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">{settings.dairyName}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {reportType === 'monthly' && onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('monthly-payment-slip')}
                className="px-4 py-2 text-xs font-semibold bg-white hover:bg-[#ECFDF5] text-teal-800 border border-[#C6DCD5] rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <ReceiptText className="w-4 h-4" />
                <span>Monthly Payment Slip</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => triggerPlatformPrint(`Brahmani_Dairy_${reportType}`)}
              className="px-4 py-2 text-xs font-semibold bg-[#ECFDF5] hover:bg-[#D1FAE5] text-teal-900 border border-[#A7F3D0] rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print</span>
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportPdf}
              className="px-4 py-2 text-xs font-semibold bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{exporting ? 'Generating PDF...' : 'PDF Export'}</span>
            </button>
          </div>
        </div>

        {/* All 4 Filters: Date Range, Morning/Evening, Customer Wise, Milk Type Wise + Search */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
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
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Morning / Evening
            </label>
            <select
              value={sessionFilter}
              onChange={(e) => setSessionFilter(e.target.value as 'All' | SessionType)}
              className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg"
            >
              <option value="All">All (Morning + Evening)</option>
              <option value="Morning">Morning</option>
              <option value="Evening">Evening</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Milk Type
            </label>
            <select
              value={milkTypeFilter}
              onChange={(e) => setMilkTypeFilter(e.target.value as 'All' | MilkType)}
              className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg"
            >
              <option value="All">All Milk Types</option>
              <option value="Buffalo Milk">Buffalo Milk</option>
              <option value="Cow Milk">Cow Milk</option>
              <option value="SP Milk">SP Milk</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {reportType === 'trader-bill' ? 'Trader Wise' : 'Customer Wise'}
            </label>
            <select
              value={selectedPartyCode}
              onChange={(e) => setSelectedPartyCode(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg"
            >
              <option value="">All Parties</option>
              {partyOptions.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.code} - {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Search</label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Printable & PDF Exportable Report Sheet */}
      <div ref={printRef} className="bg-white border border-[#D1E5DF] rounded-xl p-6 space-y-5">
        <div className="border-b-2 border-teal-700 pb-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-teal-950">{settings.dairyName}</h2>
            <p className="text-xs text-slate-600 mt-0.5">{settings.dairyLocation}</p>
            <p className="text-sm font-bold text-slate-900 mt-2">
              {titles[reportType].en} ({titles[reportType].hi})
            </p>
          </div>
          <div className="text-right text-xs text-slate-700 space-y-0.5 font-mono-tabular">
            <p>
              Date: <strong>{formatDisplayDate(dateFrom)}</strong> to{' '}
              <strong>{formatDisplayDate(dateTo)}</strong>
            </p>
            <p className="font-sans">
              Session: <strong>{sessionFilter}</strong> · Milk: <strong>{milkTypeFilter}</strong>
            </p>
          </div>
        </div>

        {/* Report 5: Daily Summary */}
        {reportType === 'daily-summary' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="border border-[#D1E5DF] rounded-lg overflow-hidden">
                <div className="px-4 py-2.5 bg-[#ECFDF5] border-b border-[#D1E5DF] font-bold text-sm text-teal-950">
                  Milk Purchase Summary
                </div>
                <table className="w-full text-xs sm:text-sm">
                  <thead className="bg-[#F4F7F6]">
                    <tr>
                      <th className="text-left px-3 py-2">Type</th>
                      <th className="text-right px-3 py-2">Slips</th>
                      <th className="text-right px-3 py-2">Litre</th>
                      <th className="text-right px-3 py-2">Avg Fat/CLR</th>
                      <th className="text-right px-3 py-2">Net Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF3F1] font-mono-tabular">
                    <tr>
                      <td className="px-3 py-2 font-sans font-medium">Buffalo Milk</td>
                      <td className="px-3 py-2 text-right">{purSummary.buffalo.entries}</td>
                      <td className="px-3 py-2 text-right">{formatNumber(purSummary.buffalo.litre)}</td>
                      <td className="px-3 py-2 text-right">{formatNumber(purSummary.buffalo.avgFat)}%</td>
                      <td className="px-3 py-2 text-right">{formatCurrency(purSummary.buffalo.netAmount)}</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-sans font-medium">Cow Milk</td>
                      <td className="px-3 py-2 text-right">{purSummary.cow.entries}</td>
                      <td className="px-3 py-2 text-right">{formatNumber(purSummary.cow.litre)}</td>
                      <td className="px-3 py-2 text-right">{formatNumber(purSummary.cow.avgFat)}%</td>
                      <td className="px-3 py-2 text-right">{formatCurrency(purSummary.cow.netAmount)}</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-sans font-medium">SP Milk</td>
                      <td className="px-3 py-2 text-right">{purSummary.sp.entries}</td>
                      <td className="px-3 py-2 text-right">{formatNumber(purSummary.sp.litre)}</td>
                      <td className="px-3 py-2 text-right">{formatNumber(purSummary.sp.avgClr)} CLR</td>
                      <td className="px-3 py-2 text-right">{formatCurrency(purSummary.sp.netAmount)}</td>
                    </tr>
                  </tbody>
                  <tfoot className="bg-[#ECFDF5] font-bold font-mono-tabular border-t border-[#D1E5DF]">
                    <tr>
                      <td className="px-3 py-2 font-sans">Total Purchase</td>
                      <td className="px-3 py-2 text-right">{purSummary.total.entries}</td>
                      <td className="px-3 py-2 text-right">{formatNumber(purSummary.total.litre)}</td>
                      <td className="px-3 py-2 text-right">-</td>
                      <td className="px-3 py-2 text-right">{formatCurrency(purSummary.total.netAmount)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="border border-[#D1E5DF] rounded-lg overflow-hidden">
                <div className="px-4 py-2.5 bg-[#ECFDF5] border-b border-[#D1E5DF] font-bold text-sm text-teal-950">
                  Milk Sale Summary
                </div>
                <table className="w-full text-xs sm:text-sm">
                  <thead className="bg-[#F4F7F6]">
                    <tr>
                      <th className="text-left px-3 py-2">Type</th>
                      <th className="text-right px-3 py-2">Slips</th>
                      <th className="text-right px-3 py-2">Litre</th>
                      <th className="text-right px-3 py-2">Avg Fat/CLR</th>
                      <th className="text-right px-3 py-2">Net Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF3F1] font-mono-tabular">
                    <tr>
                      <td className="px-3 py-2 font-sans font-medium">Buffalo Milk</td>
                      <td className="px-3 py-2 text-right">{salSummary.buffalo.entries}</td>
                      <td className="px-3 py-2 text-right">{formatNumber(salSummary.buffalo.litre)}</td>
                      <td className="px-3 py-2 text-right">{formatNumber(salSummary.buffalo.avgFat)}%</td>
                      <td className="px-3 py-2 text-right">{formatCurrency(salSummary.buffalo.netAmount)}</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-sans font-medium">Cow Milk</td>
                      <td className="px-3 py-2 text-right">{salSummary.cow.entries}</td>
                      <td className="px-3 py-2 text-right">{formatNumber(salSummary.cow.litre)}</td>
                      <td className="px-3 py-2 text-right">{formatNumber(salSummary.cow.avgFat)}%</td>
                      <td className="px-3 py-2 text-right">{formatCurrency(salSummary.cow.netAmount)}</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-sans font-medium">SP Milk</td>
                      <td className="px-3 py-2 text-right">{salSummary.sp.entries}</td>
                      <td className="px-3 py-2 text-right">{formatNumber(salSummary.sp.litre)}</td>
                      <td className="px-3 py-2 text-right">{formatNumber(salSummary.sp.avgClr)} CLR</td>
                      <td className="px-3 py-2 text-right">{formatCurrency(salSummary.sp.netAmount)}</td>
                    </tr>
                  </tbody>
                  <tfoot className="bg-[#ECFDF5] font-bold font-mono-tabular border-t border-[#D1E5DF]">
                    <tr>
                      <td className="px-3 py-2 font-sans">Total Sale</td>
                      <td className="px-3 py-2 text-right">{salSummary.total.entries}</td>
                      <td className="px-3 py-2 text-right">{formatNumber(salSummary.total.litre)}</td>
                      <td className="px-3 py-2 text-right">-</td>
                      <td className="px-3 py-2 text-right">{formatCurrency(salSummary.total.netAmount)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Report 6: Date Wise Report */}
        {reportType === 'date-wise' && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm border border-[#D1E5DF]">
              <thead className="bg-[#ECFDF5] text-teal-950">
                <tr>
                  <th className="text-left px-3 py-2.5">Date</th>
                  <th className="text-right px-3 py-2.5">Purchase Slips</th>
                  <th className="text-right px-3 py-2.5">Purchase Litre</th>
                  <th className="text-right px-3 py-2.5">Purchase Net Amount</th>
                  <th className="text-right px-3 py-2.5">Sale Slips</th>
                  <th className="text-right px-3 py-2.5">Sale Litre</th>
                  <th className="text-right px-3 py-2.5">Sale Net Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF3F1] font-mono-tabular">
                {dateWiseRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center font-sans text-slate-500">
                      चयनित फ़िल्टर में कोई रिकॉर्ड नहीं मिला।
                    </td>
                  </tr>
                ) : (
                  dateWiseRows.map((row) => (
                    <tr key={row.date} className="hover:bg-[#F7FBF9]">
                      <td className="px-3 py-2 font-semibold">{formatDisplayDate(row.date)}</td>
                      <td className="px-3 py-2 text-right">{row.purCount}</td>
                      <td className="px-3 py-2 text-right">{formatNumber(row.purLitre)} L</td>
                      <td className="px-3 py-2 text-right text-teal-800 font-semibold">
                        {formatCurrency(row.purAmount)}
                      </td>
                      <td className="px-3 py-2 text-right">{row.salCount}</td>
                      <td className="px-3 py-2 text-right">{formatNumber(row.salLitre)} L</td>
                      <td className="px-3 py-2 text-right text-emerald-700 font-semibold">
                        {formatCurrency(row.salAmount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot className="bg-[#ECFDF5] font-bold font-mono-tabular border-t border-[#D1E5DF]">
                <tr>
                  <td className="px-3 py-2.5 font-sans">Grand Total</td>
                  <td className="px-3 py-2.5 text-right">{purSummary.total.entries}</td>
                  <td className="px-3 py-2.5 text-right">{formatNumber(purSummary.total.litre)} L</td>
                  <td className="px-3 py-2.5 text-right">{formatCurrency(purSummary.total.netAmount)}</td>
                  <td className="px-3 py-2.5 text-right">{salSummary.total.entries}</td>
                  <td className="px-3 py-2.5 text-right">{formatNumber(salSummary.total.litre)} L</td>
                  <td className="px-3 py-2.5 text-right">{formatCurrency(salSummary.total.netAmount)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {/* Report 7: Monthly Report */}
        {reportType === 'monthly' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-3.5 bg-[#FAFCFB] border border-[#D1E5DF] rounded-lg">
                <span className="text-slate-500 block">Total Purchase</span>
                <span className="text-base font-bold font-mono-tabular text-teal-900">
                  {formatNumber(purSummary.total.litre)} L · {formatCurrency(purSummary.total.netAmount)}
                </span>
              </div>
              <div className="p-3.5 bg-[#FAFCFB] border border-[#D1E5DF] rounded-lg">
                <span className="text-slate-500 block">Total Sale</span>
                <span className="text-base font-bold font-mono-tabular text-emerald-800">
                  {formatNumber(salSummary.total.litre)} L · {formatCurrency(salSummary.total.netAmount)}
                </span>
              </div>
              <div className="p-3.5 bg-[#FAFCFB] border border-[#D1E5DF] rounded-lg">
                <span className="text-slate-500 block">Customer Payments (Period)</span>
                <span className="text-base font-bold font-mono-tabular text-emerald-700">
                  {formatCurrency(monthlyTotalPaid)}
                </span>
              </div>
              <div className="p-3.5 bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg">
                <span className="text-teal-800 block font-semibold">Customers Active</span>
                <span className="text-base font-bold font-mono-tabular text-teal-950">
                  {monthlyCustomerRows.length} Customers
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm border border-[#D1E5DF]">
                <thead className="bg-[#ECFDF5] text-teal-950">
                  <tr>
                    <th className="text-left px-3 py-2.5">Code</th>
                    <th className="text-left px-3 py-2.5">Customer Name</th>
                    <th className="text-right px-3 py-2.5">Entries</th>
                    <th className="text-right px-3 py-2.5">Buffalo (L)</th>
                    <th className="text-right px-3 py-2.5">Cow (L)</th>
                    <th className="text-right px-3 py-2.5">SP (L)</th>
                    <th className="text-right px-3 py-2.5">Total Litre</th>
                    <th className="text-right px-3 py-2.5">Net Payable</th>
                    <th className="text-right px-3 py-2.5">Paid (Period)</th>
                    <th className="text-right px-3 py-2.5">Live Outstanding</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF3F1] font-mono-tabular">
                  {monthlyCustomerRows.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="px-4 py-8 text-center font-sans text-slate-500">
                        चयनित अवधि के लिए कोई मासिक रिकॉर्ड नहीं मिला।
                      </td>
                    </tr>
                  ) : (
                    monthlyCustomerRows.map((row) => (
                      <tr key={row.customerCode} className="hover:bg-[#F7FBF9]">
                        <td className="px-3 py-2 font-semibold text-teal-800">{row.customerCode}</td>
                        <td className="px-3 py-2 font-sans font-medium">{row.customerName}</td>
                        <td className="px-3 py-2 text-right">{row.entries}</td>
                        <td className="px-3 py-2 text-right">{formatNumber(row.buffaloLitre)}</td>
                        <td className="px-3 py-2 text-right">{formatNumber(row.cowLitre)}</td>
                        <td className="px-3 py-2 text-right">{formatNumber(row.spLitre)}</td>
                        <td className="px-3 py-2 text-right font-semibold">{formatNumber(row.totalLitre)}</td>
                        <td className="px-3 py-2 text-right font-semibold text-slate-900">
                          {formatCurrency(row.netAmount)}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-emerald-700">
                          {formatCurrency(row.periodPaid)}
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-bold ${
                            row.closingBalance < 0 ? 'text-amber-800' : 'text-teal-950'
                          }`}
                        >
                          {row.closingBalance >= 0
                            ? formatCurrency(row.closingBalance)
                            : `${formatCurrency(Math.abs(row.closingBalance))} Adv`}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Reports 1, 2, 3, 4: Detailed Ledger & Bills */}
        {(reportType === 'purchase' ||
          reportType === 'sale' ||
          reportType === 'customer-bill' ||
          reportType === 'trader-bill') && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 bg-[#FAFCFB] border border-[#D1E5DF] rounded-lg">
                <span className="text-slate-500 block">Buffalo Milk</span>
                <span className="font-bold font-mono-tabular text-slate-900">
                  {formatNumber(activeSummary.buffalo.litre)} L · {formatCurrency(activeSummary.buffalo.netAmount)}
                </span>
              </div>
              <div className="p-3 bg-[#FAFCFB] border border-[#D1E5DF] rounded-lg">
                <span className="text-slate-500 block">Cow Milk</span>
                <span className="font-bold font-mono-tabular text-slate-900">
                  {formatNumber(activeSummary.cow.litre)} L · {formatCurrency(activeSummary.cow.netAmount)}
                </span>
              </div>
              <div className="p-3 bg-[#FAFCFB] border border-[#D1E5DF] rounded-lg">
                <span className="text-slate-500 block">SP Milk</span>
                <span className="font-bold font-mono-tabular text-slate-900">
                  {formatNumber(activeSummary.sp.litre)} L · {formatCurrency(activeSummary.sp.netAmount)}
                </span>
              </div>
              <div className="p-3 bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg">
                <span className="text-teal-800 block font-semibold">Grand Net Total</span>
                <span className="font-bold font-mono-tabular text-teal-950">
                  {formatNumber(activeSummary.total.litre)} L · {formatCurrency(activeSummary.total.netAmount)}
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm border border-[#D1E5DF]">
                <thead className="bg-[#ECFDF5] text-teal-950">
                  <tr>
                    <th className="text-left px-3 py-2">Slip</th>
                    <th className="text-left px-3 py-2">Date</th>
                    <th className="text-left px-3 py-2">Session</th>
                    <th className="text-left px-3 py-2">Code</th>
                    <th className="text-left px-3 py-2">Party Name</th>
                    <th className="text-left px-3 py-2">Milk Type</th>
                    <th className="text-right px-3 py-2">Litre</th>
                    <th className="text-right px-3 py-2">Fat</th>
                    <th className="text-right px-3 py-2">CLR</th>
                    <th className="text-right px-3 py-2">SNF</th>
                    <th className="text-right px-3 py-2">Rate</th>
                    <th className="text-right px-3 py-2">Amount</th>
                    <th className="text-right px-3 py-2">Comm.</th>
                    <th className="text-right px-3 py-2">Net Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF3F1]">
                  {activeLedger.length === 0 ? (
                    <tr>
                      <td colSpan={14} className="px-4 py-8 text-center text-slate-500">
                        चयनित फ़िल्टर में कोई एंट्री उपलब्ध नहीं है।
                      </td>
                    </tr>
                  ) : (
                    activeLedger.map((row) => (
                      <tr key={row.id} className="hover:bg-[#F7FBF9]">
                        <td className="px-3 py-2 font-mono-tabular">#{row.slipNo}</td>
                        <td className="px-3 py-2 font-mono-tabular whitespace-nowrap">
                          {formatDisplayDate(row.date)}
                        </td>
                        <td className="px-3 py-2">{row.session}</td>
                        <td className="px-3 py-2 font-mono-tabular">{row.customerCode}</td>
                        <td className="px-3 py-2 font-medium">{row.customerName}</td>
                        <td className="px-3 py-2 whitespace-nowrap">{row.milkType}</td>
                        <td className="px-3 py-2 text-right font-mono-tabular">{formatNumber(row.litre)}</td>
                        <td className="px-3 py-2 text-right font-mono-tabular">{formatNumber(row.fat, 1)}</td>
                        <td className="px-3 py-2 text-right font-mono-tabular">{formatNumber(row.clr, 1)}</td>
                        <td className="px-3 py-2 text-right font-mono-tabular">{formatNumber(row.snf)}</td>
                        <td className="px-3 py-2 text-right font-mono-tabular">{formatNumber(row.rate)}</td>
                        <td className="px-3 py-2 text-right font-mono-tabular">{formatCurrency(row.amount)}</td>
                        <td className="px-3 py-2 text-right font-mono-tabular">{formatCurrency(row.commission)}</td>
                        <td className="px-3 py-2 text-right font-mono-tabular font-semibold">
                          {formatCurrency(row.netAmount)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot className="bg-[#ECFDF5] font-bold font-mono-tabular border-t border-[#D1E5DF]">
                  <tr>
                    <td colSpan={6} className="px-3 py-2.5 font-sans">
                      Total ({activeSummary.total.entries} Slips)
                    </td>
                    <td className="px-3 py-2.5 text-right">{formatNumber(activeSummary.total.litre)}</td>
                    <td className="px-3 py-2.5 text-right">{formatNumber(activeSummary.total.avgFat, 1)}</td>
                    <td className="px-3 py-2.5 text-right">{formatNumber(activeSummary.total.avgClr, 1)}</td>
                    <td className="px-3 py-2.5 text-right">{formatNumber(activeSummary.total.avgSnf)}</td>
                    <td className="px-3 py-2.5 text-right">{formatNumber(activeSummary.total.avgRate)}</td>
                    <td className="px-3 py-2.5 text-right">{formatCurrency(activeSummary.total.amount)}</td>
                    <td className="px-3 py-2.5 text-right">{formatCurrency(activeSummary.total.commission)}</td>
                    <td className="px-3 py-2.5 text-right">{formatCurrency(activeSummary.total.netAmount)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
