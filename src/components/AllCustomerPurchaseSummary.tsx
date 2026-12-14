import {
  Calendar,
  Download,
  Eye,
  FileSpreadsheet,
  Filter,
  Printer,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';
import {
  AppSettings,
  Customer,
  CustomerPurchaseRate,
  MilkEntry,
  MilkType,
  SessionType,
} from '../types/dairy';
import {
  formatCurrency,
  formatDisplayDate,
  formatNumber,
  getTodayISO,
  round2,
} from '../utils/calculations';
import { ExcelCellValue, exportWorksheetToExcel } from '../utils/excelExport';
import { exportCustomerBillLandscapePdf } from '../utils/pdfExport';
import { triggerPlatformPrint } from '../utils/platformBridge';
import {
  buildAllCustomerPurchaseSummary,
  calculateKFat,
  CustomerPurchaseSummaryRow,
  DateCustomerPurchaseSummaryRow,
  resolvePurchaseEntryAmount,
  round3,
} from '../utils/purchaseSummary';

interface AllCustomerPurchaseSummaryProps {
  settings: AppSettings;
  customers: Customer[];
  purchaseRates: CustomerPurchaseRate[];
  purchases: MilkEntry[];
}

type GroupingMode = 'customer' | 'date_customer';

function formatKFat(val: number): string {
  const safe = Number.isFinite(val) ? val : 0;
  return safe.toFixed(3);
}

function getTypeShort(milkType: MilkType): 'Buffalo' | 'Cow' | 'SP' {
  if (milkType === 'Buffalo Milk') return 'Buffalo';
  if (milkType === 'Cow Milk') return 'Cow';
  return 'SP';
}

export const AllCustomerPurchaseSummary: React.FC<AllCustomerPurchaseSummaryProps> = ({
  settings,
  customers,
  purchaseRates,
  purchases,
}) => {
  const today = getTodayISO();
  const monthStart = `${today.slice(0, 7)}-01`;

  // Filters
  const [dateFrom, setDateFrom] = useState<string>(monthStart);
  const [dateTo, setDateTo] = useState<string>(today);
  const [sessionFilter, setSessionFilter] = useState<'All' | SessionType>('All');
  const [customerFilter, setCustomerFilter] = useState<string>('');
  const [milkTypeFilter, setMilkTypeFilter] = useState<'All' | MilkType>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [groupingMode, setGroupingMode] = useState<GroupingMode>('customer');

  // Drill-down detail modal
  const [selectedDetailRow, setSelectedDetailRow] = useState<
    CustomerPurchaseSummaryRow | DateCustomerPurchaseSummaryRow | null
  >(null);

  // Export status
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Print & PDF DOM refs
  const headerRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);

  const summaryData = useMemo(
    () =>
      buildAllCustomerPurchaseSummary({
        purchases,
        customers,
        purchaseRates,
        filters: {
          dateFrom,
          dateTo,
          session: sessionFilter,
          customerCode: customerFilter,
          milkType: milkTypeFilter,
          searchQuery,
        },
      }),
    [
      purchases,
      customers,
      purchaseRates,
      dateFrom,
      dateTo,
      sessionFilter,
      customerFilter,
      milkTypeFilter,
      searchQuery,
    ]
  );

  const { customerRows, dateCustomerRows, grandTotals } = summaryData;
  const activeRows = groupingMode === 'customer' ? customerRows : dateCustomerRows;

  const selectedCustomerName = useMemo(() => {
    if (!customerFilter) return 'All Customers (सभी ग्राहक)';
    const c = customers.find(
      (x) => x.customerCode.toLowerCase() === customerFilter.toLowerCase()
    );
    return c ? `${c.customerCode} - ${c.customerName}` : customerFilter;
  }, [customerFilter, customers]);

  const periodLabel = useMemo(() => {
    if (!dateFrom && !dateTo) return 'All Dates (सभी तिथियाँ)';
    if (dateFrom && dateTo) {
      return `${formatDisplayDate(dateFrom)} to ${formatDisplayDate(dateTo)}`;
    }
    if (dateFrom) return `From ${formatDisplayDate(dateFrom)}`;
    return `Up to ${formatDisplayDate(dateTo)}`;
  }, [dateFrom, dateTo]);

  const handleResetFilters = () => {
    setDateFrom('');
    setDateTo('');
    setSessionFilter('All');
    setCustomerFilter('');
    setMilkTypeFilter('All');
    setSearchQuery('');
    setFeedbackMsg(null);
  };

  const handleExportExcel = async () => {
    if (activeRows.length === 0) return;
    setExportingExcel(true);
    setFeedbackMsg(null);
    try {
      const isDateWise = groupingMode === 'date_customer';
      const headers = isDateWise
        ? [
            'Sr. No.',
            'Date',
            'Customer Code',
            'Customer Name',
            'Buffalo Milk Litre',
            'Buffalo K Fat',
            'Buffalo Amount (₹)',
            'Cow Milk Litre',
            'Cow K Fat',
            'Cow Amount (₹)',
            'SP Milk Litre',
            'SP Milk Amount (₹)',
            'Total Litre',
            'Total K Fat',
            'Grand Total Amount (₹)',
          ]
        : [
            'Sr. No.',
            'Customer Code',
            'Customer Name',
            'Buffalo Milk Litre',
            'Buffalo K Fat',
            'Buffalo Amount (₹)',
            'Cow Milk Litre',
            'Cow K Fat',
            'Cow Amount (₹)',
            'SP Milk Litre',
            'SP Milk Amount (₹)',
            'Total Litre',
            'Total K Fat',
            'Grand Total Amount (₹)',
          ];

      const rows: ExcelCellValue[][] = activeRows.map((r) => {
        const base: ExcelCellValue[] = [
          r.srNo,
          ...(isDateWise
            ? [formatDisplayDate((r as DateCustomerPurchaseSummaryRow).date)]
            : []),
          r.customerCode,
          r.customerName,
          r.buffaloLitre,
          r.buffaloKFat,
          r.buffaloAmount,
          r.cowLitre,
          r.cowKFat,
          r.cowAmount,
          r.spLitre,
          r.spAmount,
          r.totalLitre,
          r.totalKFat,
          r.grandTotalAmount,
        ];
        return base;
      });

      const footerRow: ExcelCellValue[] = [
        'GRAND TOTAL',
        ...(isDateWise ? [''] : []),
        `${grandTotals.totalCustomers} Customers`,
        `${grandTotals.totalEntries} Slips`,
        grandTotals.totalBuffaloLitre,
        grandTotals.totalBuffaloKFat,
        grandTotals.totalBuffaloAmount,
        grandTotals.totalCowLitre,
        grandTotals.totalCowKFat,
        grandTotals.totalCowAmount,
        grandTotals.totalSpLitre,
        grandTotals.totalSpAmount,
        grandTotals.totalLitre,
        grandTotals.totalKFat,
        grandTotals.totalPurchaseAmount,
      ];

      const fileDateSuffix = `${dateFrom || 'all'}_to_${dateTo || 'all'}`;
      await exportWorksheetToExcel(
        {
          sheetName: isDateWise ? 'Date-Customer Summary' : 'Customer Purchase Summary',
          titleRows: [
            [settings.dairyName, settings.dairyLocation || ''],
            [
              `All Customer Purchase Summary (${
                isDateWise ? 'Date Wise & Customer Wise' : 'Customer Wise'
              })`,
            ],
            [
              `Period: ${periodLabel}`,
              `Turn: ${sessionFilter}`,
              `Milk Type: ${milkTypeFilter}`,
              `Customer: ${selectedCustomerName}`,
            ],
          ],
          headers,
          rows,
          footerRow,
        },
        `All_Customer_Purchase_Summary_${fileDateSuffix}.xlsx`
      );
      setFeedbackMsg({
        type: 'success',
        text: 'Excel फाइल (.xlsx) सफलतापूर्वक डाउनलोड हो गई।',
      });
    } catch {
      setFeedbackMsg({
        type: 'error',
        text: 'Excel एक्सपोर्ट करने में समस्या आई। कृपया पुनः प्रयास करें।',
      });
    } finally {
      setExportingExcel(false);
    }
  };

  const handleExportPdf = async () => {
    if (!headerRef.current || !tableRef.current || !footerRef.current) return;
    if (activeRows.length === 0) return;

    setExportingPdf(true);
    setFeedbackMsg(null);
    try {
      const fileDateSuffix = `${dateFrom || 'all'}_to_${dateTo || 'all'}`;
      await exportCustomerBillLandscapePdf(
        {
          headerEl: headerRef.current,
          tableEl: tableRef.current,
          footerEl: footerRef.current,
          dairyName: settings.dairyName,
          customerLabel:
            groupingMode === 'date_customer'
              ? 'Date & Customer Wise'
              : 'Customer Wise',
          reportTitle: 'All Customer Purchase Summary',
        },
        `All_Customer_Purchase_Summary_${fileDateSuffix}.pdf`
      );
      setFeedbackMsg({
        type: 'success',
        text: 'A4 Landscape PDF सफलतापूर्वक डाउनलोड हो गई।',
      });
    } catch {
      setFeedbackMsg({
        type: 'error',
        text: 'PDF एक्सपोर्ट करने में समस्या आई। कृपया पुनः प्रयास करें।',
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const handlePrintReport = () => {
    // Ensure detail modal is closed during report printing
    if (selectedDetailRow) {
      setSelectedDetailRow(null);
    }
    const styleEl = document.createElement('style');
    styleEl.setAttribute('data-temp-landscape-print', 'true');
    styleEl.textContent = '@page { size: A4 landscape; margin: 8mm; }';
    document.head.appendChild(styleEl);

    const cleanup = () => {
      styleEl.remove();
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);

    triggerPlatformPrint('All_Customer_Purchase_Summary');
    setTimeout(cleanup, 1500);
  };

  // Detail modal calculated totals
  const detailModalTotals = useMemo(() => {
    if (!selectedDetailRow) return null;
    const entries = selectedDetailRow.entries;
    const totalLitre = round2(entries.reduce((s, e) => s + (Number(e.litre) || 0), 0));
    const totalKFat = round3(
      entries.reduce(
        (s, e) => s + calculateKFat(Number(e.litre) || 0, Number(e.fat) || 0),
        0
      )
    );
    const totalAmount = round2(
      entries.reduce((s, e) => s + resolvePurchaseEntryAmount(e, purchaseRates), 0)
    );
    const totalComm = round2(entries.reduce((s, e) => s + (Number(e.commission) || 0), 0));
    const totalNet = round2(totalAmount + totalComm);
    return { totalLitre, totalKFat, totalAmount, totalComm, totalNet };
  }, [selectedDetailRow, purchaseRates]);

  const isDateWiseMode = groupingMode === 'date_customer';

  return (
    <div className="space-y-4">
      {/* Customer Purchase Details Modal (Row Click Drill-Down) */}
      {selectedDetailRow && detailModalTotals && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#D1E5DF] rounded-xl w-full max-w-6xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
            {/* Modal Header */}
            <div className="px-5 py-3.5 bg-[#ECFDF5] border-b border-[#D1E5DF] flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-teal-700 text-white text-[11px] font-bold font-mono-tabular">
                    {selectedDetailRow.customerCode}
                  </span>
                  <h3 className="text-base font-bold text-teal-950">
                    {selectedDetailRow.customerName} — Purchase Details
                  </h3>
                  {'date' in selectedDetailRow && selectedDetailRow.date && (
                    <span className="px-2 py-0.5 rounded bg-white border border-[#A7F3D0] text-teal-900 text-[11px] font-semibold font-mono-tabular">
                      {formatDisplayDate(selectedDetailRow.date)}
                    </span>
                  )}
                </div>
                <p className="text-xs text-teal-800 mt-0.5">
                  {selectedDetailRow.city ? `${selectedDetailRow.city} · ` : ''}
                  {selectedDetailRow.entryCount} Slips · Period: {periodLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetailRow(null)}
                className="p-1.5 rounded-lg text-slate-600 hover:bg-white cursor-pointer"
                aria-label="Close Details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Summary Strip */}
            <div className="px-5 py-3 bg-[#F7FBF9] border-b border-[#D1E5DF] grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 text-xs">
              <div className="bg-white border border-[#D1E5DF] rounded-lg px-3 py-2">
                <p className="text-[11px] text-slate-500">Buffalo Litre / K Fat</p>
                <p className="font-bold font-mono-tabular text-slate-900">
                  {formatNumber(selectedDetailRow.buffaloLitre)} L /{' '}
                  {formatKFat(selectedDetailRow.buffaloKFat)}
                </p>
              </div>
              <div className="bg-white border border-[#D1E5DF] rounded-lg px-3 py-2">
                <p className="text-[11px] text-slate-500">Buffalo Amount</p>
                <p className="font-bold font-mono-tabular text-teal-800">
                  {formatCurrency(selectedDetailRow.buffaloAmount)}
                </p>
              </div>
              <div className="bg-white border border-[#D1E5DF] rounded-lg px-3 py-2">
                <p className="text-[11px] text-slate-500">Cow Litre / K Fat</p>
                <p className="font-bold font-mono-tabular text-slate-900">
                  {formatNumber(selectedDetailRow.cowLitre)} L /{' '}
                  {formatKFat(selectedDetailRow.cowKFat)}
                </p>
              </div>
              <div className="bg-white border border-[#D1E5DF] rounded-lg px-3 py-2">
                <p className="text-[11px] text-slate-500">Cow Amount</p>
                <p className="font-bold font-mono-tabular text-teal-800">
                  {formatCurrency(selectedDetailRow.cowAmount)}
                </p>
              </div>
              <div className="bg-white border border-[#D1E5DF] rounded-lg px-3 py-2">
                <p className="text-[11px] text-slate-500">SP Litre / Amount</p>
                <p className="font-bold font-mono-tabular text-slate-900">
                  {formatNumber(selectedDetailRow.spLitre)} L /{' '}
                  {formatCurrency(selectedDetailRow.spAmount)}
                </p>
              </div>
              <div className="bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg px-3 py-2">
                <p className="text-[11px] text-teal-900 font-semibold">Grand Total</p>
                <p className="font-extrabold font-mono-tabular text-teal-950">
                  {formatCurrency(selectedDetailRow.grandTotalAmount)}
                </p>
              </div>
            </div>

            {/* Slips Table */}
            <div className="flex-1 overflow-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-[#ECFDF5] text-teal-950 sticky top-0 z-10 border-b border-[#B8D4CB]">
                  <tr>
                    <th className="text-left px-3 py-2.5 border-r border-[#D1E5DF]">Sr.</th>
                    <th className="text-left px-3 py-2.5 border-r border-[#D1E5DF]">Slip #</th>
                    <th className="text-left px-3 py-2.5 border-r border-[#D1E5DF]">Date</th>
                    <th className="text-left px-3 py-2.5 border-r border-[#D1E5DF]">Turn</th>
                    <th className="text-left px-3 py-2.5 border-r border-[#D1E5DF]">Type</th>
                    <th className="text-right px-3 py-2.5 border-r border-[#D1E5DF]">Litre</th>
                    <th className="text-right px-3 py-2.5 border-r border-[#D1E5DF]">Fat</th>
                    <th className="text-right px-3 py-2.5 border-r border-[#D1E5DF]">CLR</th>
                    <th className="text-right px-3 py-2.5 border-r border-[#D1E5DF]">SNF</th>
                    <th className="text-right px-3 py-2.5 border-r border-[#D1E5DF]">K Fat</th>
                    <th className="text-right px-3 py-2.5 border-r border-[#D1E5DF]">Rate (₹/L)</th>
                    <th className="text-right px-3 py-2.5 border-r border-[#D1E5DF]">Amount (₹)</th>
                    <th className="text-right px-3 py-2.5 border-r border-[#D1E5DF]">Comm. (₹)</th>
                    <th className="text-right px-3 py-2.5">Net Amt (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4EFEA]">
                  {selectedDetailRow.entries.map((entry, idx) => {
                    const kFatVal = calculateKFat(entry.litre, entry.fat);
                    const amtVal = resolvePurchaseEntryAmount(entry, purchaseRates);
                    const netVal =
                      Number.isFinite(entry.netAmount) && entry.netAmount > 0
                        ? round2(entry.netAmount)
                        : round2(amtVal + (Number(entry.commission) || 0));
                    return (
                      <tr key={entry.id} className="hover:bg-[#F7FBF9]">
                        <td className="px-3 py-2 font-mono-tabular text-slate-600 border-r border-[#EDF5F1]">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2 font-mono-tabular font-semibold text-teal-800 border-r border-[#EDF5F1]">
                          #{entry.slipNo}
                        </td>
                        <td className="px-3 py-2 font-mono-tabular border-r border-[#EDF5F1] whitespace-nowrap">
                          {formatDisplayDate(entry.date)}
                        </td>
                        <td className="px-3 py-2 border-r border-[#EDF5F1]">{entry.session}</td>
                        <td className="px-3 py-2 font-semibold border-r border-[#EDF5F1]">
                          {getTypeShort(entry.milkType)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-tabular font-semibold border-r border-[#EDF5F1]">
                          {formatNumber(entry.litre)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-tabular border-r border-[#EDF5F1]">
                          {formatNumber(entry.fat, 1)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-tabular border-r border-[#EDF5F1]">
                          {formatNumber(entry.clr, 1)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-tabular border-r border-[#EDF5F1]">
                          {formatNumber(entry.snf, 2)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-tabular font-semibold text-teal-900 border-r border-[#EDF5F1]">
                          {formatKFat(kFatVal)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-tabular border-r border-[#EDF5F1]">
                          {formatNumber(entry.rate)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-tabular font-bold text-slate-900 border-r border-[#EDF5F1]">
                          {formatNumber(amtVal)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-tabular text-slate-600 border-r border-[#EDF5F1]">
                          {formatNumber(entry.commission)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-tabular font-bold text-teal-900">
                          {formatNumber(netVal)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-[#ECFDF5] border-t-2 border-teal-700 font-bold text-teal-950">
                  <tr>
                    <td colSpan={5} className="px-3 py-2.5 text-right border-r border-[#C6DCD5]">
                      Total ({selectedDetailRow.entries.length} Entries)
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-tabular border-r border-[#C6DCD5]">
                      {formatNumber(detailModalTotals.totalLitre)}
                    </td>
                    <td colSpan={3} className="px-3 py-2.5 border-r border-[#C6DCD5]" />
                    <td className="px-3 py-2.5 text-right font-mono-tabular border-r border-[#C6DCD5]">
                      {formatKFat(detailModalTotals.totalKFat)}
                    </td>
                    <td className="px-3 py-2.5 border-r border-[#C6DCD5]" />
                    <td className="px-3 py-2.5 text-right font-mono-tabular border-r border-[#C6DCD5]">
                      {formatCurrency(detailModalTotals.totalAmount)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-tabular border-r border-[#C6DCD5]">
                      {formatCurrency(detailModalTotals.totalComm)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-tabular">
                      {formatCurrency(detailModalTotals.totalNet)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3 bg-[#F4F7F6] border-t border-[#D1E5DF] flex items-center justify-between">
              <span className="text-[11px] text-slate-500">
                K Fat = Litre × Fat ÷ 100 · Saved Amount & Customer Rate Applied
              </span>
              <button
                type="button"
                onClick={() => setSelectedDetailRow(null)}
                className="px-4 py-1.5 text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white rounded-lg cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filters & Export Toolbar (Hidden in Print) */}
      <div className="no-print bg-white border border-[#D1E5DF] rounded-xl p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-center text-teal-800">
              <Filter className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                All Customer Purchase Summary (सभी ग्राहक खरीद सारांश)
              </h2>
              <p className="text-xs text-slate-500">
                सभी ग्राहकों का Cow, Buffalo, SP दूध, K Fat और Amount एक साथ देखें · किसी भी Customer Row पर क्लिक कर विस्तृत स्लिप देखें
              </p>
            </div>
          </div>

          {/* Grouping Mode Switch + Export Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[#C6DCD5] bg-[#F4F7F6] p-0.5">
              <button
                type="button"
                onClick={() => setGroupingMode('customer')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                  groupingMode === 'customer'
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                Customer Wise
              </button>
              <button
                type="button"
                onClick={() => setGroupingMode('date_customer')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                  groupingMode === 'date_customer'
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                Date & Customer Wise
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportExcel}
              disabled={exportingExcel || activeRows.length === 0}
              className="px-3.5 py-2 text-xs font-semibold bg-[#ECFDF5] hover:bg-[#D1FAE5] text-teal-900 border border-[#A7F3D0] rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 text-teal-700" />
              <span>{exportingExcel ? 'Exporting...' : 'Excel (.xlsx)'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportPdf}
              disabled={exportingPdf || activeRows.length === 0}
              className="px-3.5 py-2 text-xs font-semibold bg-white hover:bg-slate-50 text-teal-900 border border-[#B8D4CB] rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-teal-700" />
              <span>{exportingPdf ? 'Generating PDF...' : 'PDF (Landscape)'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrintReport}
              disabled={activeRows.length === 0}
              className="px-3.5 py-2 text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>Print (A4 Landscape)</span>
            </button>
          </div>
        </div>

        {/* Filter Inputs Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 pt-1 border-t border-[#E8F1EE]">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Date From
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#C6DCD5] rounded-lg font-mono-tabular"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Date To
            </label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#C6DCD5] rounded-lg font-mono-tabular"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Turn (Morning / Evening)
            </label>
            <select
              value={sessionFilter}
              onChange={(e) => setSessionFilter(e.target.value as 'All' | SessionType)}
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#C6DCD5] rounded-lg"
            >
              <option value="All">All (Morning + Evening)</option>
              <option value="Morning">Morning (सुबह)</option>
              <option value="Evening">Evening (शाम)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Customer Selection
            </label>
            <select
              value={customerFilter}
              onChange={(e) => setCustomerFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#C6DCD5] rounded-lg"
            >
              <option value="">All Customers ({customers.length})</option>
              {customers.map((c) => (
                <option key={c.id} value={c.customerCode}>
                  {c.customerCode} - {c.customerName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Milk Type
            </label>
            <select
              value={milkTypeFilter}
              onChange={(e) => setMilkTypeFilter(e.target.value as 'All' | MilkType)}
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#C6DCD5] rounded-lg"
            >
              <option value="All">All Milk Types</option>
              <option value="Buffalo Milk">Buffalo Milk</option>
              <option value="Cow Milk">Cow Milk</option>
              <option value="SP Milk">SP Milk</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Search Customer
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Code / Name..."
                className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-[#C6DCD5] rounded-lg"
              />
            </div>
          </div>
        </div>

        {/* Quick Period Shortcuts */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-500 mr-1 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" /> Quick Period:
            </span>
            <button
              type="button"
              onClick={() => {
                setDateFrom(today);
                setDateTo(today);
              }}
              className="px-2.5 py-1 text-[11px] font-semibold bg-[#F4F7F6] hover:bg-[#ECFDF5] text-slate-700 hover:text-teal-900 border border-[#D1E5DF] rounded-md cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => {
                setDateFrom(monthStart);
                setDateTo(today);
              }}
              className="px-2.5 py-1 text-[11px] font-semibold bg-[#F4F7F6] hover:bg-[#ECFDF5] text-slate-700 hover:text-teal-900 border border-[#D1E5DF] rounded-md cursor-pointer"
            >
              This Month
            </button>
            <button
              type="button"
              onClick={handleResetFilters}
              className="px-2.5 py-1 text-[11px] font-semibold bg-[#F4F7F6] hover:bg-[#ECFDF5] text-slate-700 hover:text-teal-900 border border-[#D1E5DF] rounded-md flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Show All Dates & Reset</span>
            </button>
          </div>

          {feedbackMsg && (
            <span
              className={`text-xs font-medium px-3 py-1 rounded-md border ${
                feedbackMsg.type === 'success'
                  ? 'bg-[#ECFDF5] text-teal-900 border-[#A7F3D0]'
                  : 'bg-red-50 text-red-700 border-red-200'
              }`}
            >
              {feedbackMsg.text}
            </span>
          )}
        </div>
      </div>

      {/* Printable & Exportable A4 Landscape Report Card */}
      <div className="print-landscape bg-white border border-[#D1E5DF] rounded-xl p-5 print:p-0 print:border-0 space-y-4">
        {/* Report Header (Captured for Print & PDF) */}
        <div ref={headerRef} className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-teal-700 pb-3">
            <div>
              <h2 className="text-xl font-bold text-slate-950">{settings.dairyName}</h2>
              {settings.dairyLocation && (
                <p className="text-xs text-slate-600 mt-0.5">{settings.dairyLocation}</p>
              )}
            </div>
            <div className="text-right">
              <p className="text-sm font-bold text-teal-900 uppercase tracking-wide">
                ALL CUSTOMER PURCHASE SUMMARY
              </p>
              <p className="text-xs text-slate-600">
                सभी ग्राहकों का दूध खरीद सारांश (
                {isDateWiseMode ? 'Date Wise & Customer Wise' : 'Customer Wise'})
              </p>
            </div>
          </div>

          {/* Filter Metadata Strip */}
          <div className="print-meta-grid-4 grid grid-cols-2 md:grid-cols-4 gap-2 bg-[#F7FBF9] border border-[#D1E5DF] rounded-lg px-3 py-2 text-xs">
            <div>
              <span className="text-[11px] text-slate-500 block">Period</span>
              <span className="font-semibold font-mono-tabular text-slate-900">
                {periodLabel}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">Turn / Milk Type</span>
              <span className="font-semibold text-slate-900">
                {sessionFilter} · {milkTypeFilter}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">Customer Filter</span>
              <span className="font-semibold text-slate-900 truncate block">
                {selectedCustomerName}
              </span>
            </div>
            <div className="md:text-right">
              <span className="text-[11px] text-slate-500 block">Customers / Slips</span>
              <span className="font-bold font-mono-tabular text-teal-900">
                {grandTotals.totalCustomers} Customers · {grandTotals.totalEntries} Slips
              </span>
            </div>
          </div>
        </div>

        {/* 14-Column Summary Table */}
        <div className="overflow-x-auto print-overflow-visible border border-[#C6DCD5] rounded-lg">
          <table ref={tableRef} className="w-full text-[11px] border-collapse">
            <thead className="bg-[#ECFDF5] text-teal-950 border-b-2 border-teal-700">
              <tr>
                <th className="text-left px-2 py-2.5 border-r border-[#C6DCD5] whitespace-nowrap">
                  Sr. No.
                </th>
                {isDateWiseMode && (
                  <th className="text-left px-2 py-2.5 border-r border-[#C6DCD5] whitespace-nowrap">
                    Date
                  </th>
                )}
                <th className="text-left px-2 py-2.5 border-r border-[#C6DCD5] whitespace-nowrap">
                  Customer Code
                </th>
                <th className="text-left px-2.5 py-2.5 border-r border-[#C6DCD5] min-w-[140px]">
                  Customer Name
                </th>
                <th className="text-right px-2 py-2.5 border-r border-[#C6DCD5] whitespace-nowrap">
                  Buffalo Milk Litre
                </th>
                <th className="text-right px-2 py-2.5 border-r border-[#C6DCD5] whitespace-nowrap">
                  Buffalo K Fat
                </th>
                <th className="text-right px-2 py-2.5 border-r border-[#C6DCD5] whitespace-nowrap">
                  Buffalo Amount
                </th>
                <th className="text-right px-2 py-2.5 border-r border-[#C6DCD5] whitespace-nowrap">
                  Cow Milk Litre
                </th>
                <th className="text-right px-2 py-2.5 border-r border-[#C6DCD5] whitespace-nowrap">
                  Cow K Fat
                </th>
                <th className="text-right px-2 py-2.5 border-r border-[#C6DCD5] whitespace-nowrap">
                  Cow Amount
                </th>
                <th className="text-right px-2 py-2.5 border-r border-[#C6DCD5] whitespace-nowrap">
                  SP Milk Litre
                </th>
                <th className="text-right px-2 py-2.5 border-r border-[#C6DCD5] whitespace-nowrap">
                  SP Milk Amount
                </th>
                <th className="text-right px-2 py-2.5 border-r border-[#C6DCD5] whitespace-nowrap bg-[#D1FAE5]/60">
                  Total Litre
                </th>
                <th className="text-right px-2 py-2.5 border-r border-[#C6DCD5] whitespace-nowrap bg-[#D1FAE5]/60">
                  Total K Fat
                </th>
                <th className="text-right px-2.5 py-2.5 whitespace-nowrap bg-[#D1FAE5]/80">
                  Grand Total Amount
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4EFEA]">
              {activeRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={isDateWiseMode ? 15 : 14}
                    className="px-4 py-10 text-center text-sm text-slate-500"
                  >
                    चुने गए फ़िल्टर ({periodLabel}) के लिए कोई Milk Purchase Entry नहीं मिली।
                  </td>
                </tr>
              ) : (
                activeRows.map((row) => {
                  const rowKey = isDateWiseMode
                    ? `${(row as DateCustomerPurchaseSummaryRow).date}__${row.customerCode}`
                    : row.customerCode;
                  return (
                    <tr
                      key={rowKey}
                      onClick={() => setSelectedDetailRow(row)}
                      title="Click to view detailed Customer Purchase Slips"
                      className="hover:bg-[#ECFDF5]/80 cursor-pointer transition-colors"
                    >
                      <td className="px-2 py-2 font-mono-tabular text-slate-600 border-r border-[#EDF5F1]">
                        {row.srNo}
                      </td>
                      {isDateWiseMode && (
                        <td className="px-2 py-2 font-mono-tabular text-slate-800 border-r border-[#EDF5F1] whitespace-nowrap">
                          {formatDisplayDate((row as DateCustomerPurchaseSummaryRow).date)}
                        </td>
                      )}
                      <td className="px-2 py-2 font-mono-tabular font-semibold text-teal-800 border-r border-[#EDF5F1] whitespace-nowrap">
                        {row.customerCode}
                      </td>
                      <td className="px-2.5 py-2 font-medium text-slate-900 border-r border-[#EDF5F1]">
                        <div className="flex items-center justify-between gap-1.5">
                          <span>{row.customerName}</span>
                          <Eye className="no-print w-3.5 h-3.5 text-teal-600 shrink-0 opacity-75" />
                        </div>
                      </td>
                      <td className="px-2 py-2 text-right font-mono-tabular border-r border-[#EDF5F1]">
                        {formatNumber(row.buffaloLitre)}
                      </td>
                      <td className="px-2 py-2 text-right font-mono-tabular text-slate-700 border-r border-[#EDF5F1]">
                        {formatKFat(row.buffaloKFat)}
                      </td>
                      <td className="px-2 py-2 text-right font-mono-tabular font-medium border-r border-[#EDF5F1]">
                        {formatNumber(row.buffaloAmount)}
                      </td>
                      <td className="px-2 py-2 text-right font-mono-tabular border-r border-[#EDF5F1]">
                        {formatNumber(row.cowLitre)}
                      </td>
                      <td className="px-2 py-2 text-right font-mono-tabular text-slate-700 border-r border-[#EDF5F1]">
                        {formatKFat(row.cowKFat)}
                      </td>
                      <td className="px-2 py-2 text-right font-mono-tabular font-medium border-r border-[#EDF5F1]">
                        {formatNumber(row.cowAmount)}
                      </td>
                      <td className="px-2 py-2 text-right font-mono-tabular border-r border-[#EDF5F1]">
                        {formatNumber(row.spLitre)}
                      </td>
                      <td className="px-2 py-2 text-right font-mono-tabular font-medium border-r border-[#EDF5F1]">
                        {formatNumber(row.spAmount)}
                      </td>
                      <td className="px-2 py-2 text-right font-mono-tabular font-semibold text-slate-900 border-r border-[#EDF5F1] bg-[#F7FBF9]">
                        {formatNumber(row.totalLitre)}
                      </td>
                      <td className="px-2 py-2 text-right font-mono-tabular font-semibold text-teal-900 border-r border-[#EDF5F1] bg-[#F7FBF9]">
                        {formatKFat(row.totalKFat)}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono-tabular font-bold text-teal-950 bg-[#ECFDF5]/60">
                        {formatCurrency(row.grandTotalAmount)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {activeRows.length > 0 && (
              <tfoot className="bg-[#ECFDF5] border-t-2 border-teal-700 font-bold text-teal-950">
                <tr>
                  <td
                    colSpan={isDateWiseMode ? 4 : 3}
                    className="px-2.5 py-2.5 text-right border-r border-[#B8D4CB]"
                  >
                    Grand Total ({grandTotals.totalCustomers} Customers / {grandTotals.totalEntries} Slips)
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono-tabular border-r border-[#B8D4CB]">
                    {formatNumber(grandTotals.totalBuffaloLitre)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono-tabular border-r border-[#B8D4CB]">
                    {formatKFat(grandTotals.totalBuffaloKFat)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono-tabular border-r border-[#B8D4CB]">
                    {formatNumber(grandTotals.totalBuffaloAmount)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono-tabular border-r border-[#B8D4CB]">
                    {formatNumber(grandTotals.totalCowLitre)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono-tabular border-r border-[#B8D4CB]">
                    {formatKFat(grandTotals.totalCowKFat)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono-tabular border-r border-[#B8D4CB]">
                    {formatNumber(grandTotals.totalCowAmount)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono-tabular border-r border-[#B8D4CB]">
                    {formatNumber(grandTotals.totalSpLitre)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono-tabular border-r border-[#B8D4CB]">
                    {formatNumber(grandTotals.totalSpAmount)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono-tabular border-r border-[#B8D4CB]">
                    {formatNumber(grandTotals.totalLitre)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono-tabular border-r border-[#B8D4CB]">
                    {formatKFat(grandTotals.totalKFat)}
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-mono-tabular bg-[#D1FAE5]">
                    {formatCurrency(grandTotals.totalPurchaseAmount)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Footer Grand Totals Summary Cards + Signature (Captured ONCE at end of Print/PDF) */}
        <div ref={footerRef} className="print-avoid-break space-y-4 pt-1">
          <div className="print-summary-grid-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <div className="bg-[#F7FBF9] border border-[#C6DCD5] rounded-lg px-3 py-2.5">
              <p className="text-[11px] font-semibold text-slate-600">Total Buffalo Litre</p>
              <p className="text-base font-bold font-mono-tabular text-slate-900 mt-0.5">
                {formatNumber(grandTotals.totalBuffaloLitre)} L
              </p>
              <p className="text-[11px] font-mono-tabular text-teal-800 mt-0.5">
                {formatCurrency(grandTotals.totalBuffaloAmount)}
              </p>
            </div>

            <div className="bg-[#F7FBF9] border border-[#C6DCD5] rounded-lg px-3 py-2.5">
              <p className="text-[11px] font-semibold text-slate-600">Total Cow Litre</p>
              <p className="text-base font-bold font-mono-tabular text-slate-900 mt-0.5">
                {formatNumber(grandTotals.totalCowLitre)} L
              </p>
              <p className="text-[11px] font-mono-tabular text-teal-800 mt-0.5">
                {formatCurrency(grandTotals.totalCowAmount)}
              </p>
            </div>

            <div className="bg-[#F7FBF9] border border-[#C6DCD5] rounded-lg px-3 py-2.5">
              <p className="text-[11px] font-semibold text-slate-600">Total SP Litre</p>
              <p className="text-base font-bold font-mono-tabular text-slate-900 mt-0.5">
                {formatNumber(grandTotals.totalSpLitre)} L
              </p>
              <p className="text-[11px] font-mono-tabular text-teal-800 mt-0.5">
                {formatCurrency(grandTotals.totalSpAmount)}
              </p>
            </div>

            <div className="bg-[#F7FBF9] border border-[#C6DCD5] rounded-lg px-3 py-2.5">
              <p className="text-[11px] font-semibold text-slate-600">Total Litre</p>
              <p className="text-base font-bold font-mono-tabular text-slate-900 mt-0.5">
                {formatNumber(grandTotals.totalLitre)} L
              </p>
              <p className="text-[11px] font-mono-tabular text-slate-500 mt-0.5">
                {grandTotals.totalEntries} Slips
              </p>
            </div>

            <div className="bg-[#F7FBF9] border border-[#C6DCD5] rounded-lg px-3 py-2.5">
              <p className="text-[11px] font-semibold text-slate-600">Total K Fat</p>
              <p className="text-base font-bold font-mono-tabular text-teal-900 mt-0.5">
                {formatKFat(grandTotals.totalKFat)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Litre × Fat ÷ 100</p>
            </div>

            <div className="bg-[#ECFDF5] border-2 border-teal-700 rounded-lg px-3 py-2.5">
              <p className="text-[11px] font-bold text-teal-900">Total Purchase Amount</p>
              <p className="text-lg font-extrabold font-mono-tabular text-teal-950 mt-0.5">
                {formatCurrency(grandTotals.totalPurchaseAmount)}
              </p>
              <p className="text-[11px] text-teal-800 mt-0.5">
                {grandTotals.totalCustomers} Customers
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-4 pt-3 border-t border-dashed border-[#B8D4CB] text-xs text-slate-600">
            <div>
              <p>Generated on {formatDisplayDate(today)}</p>
              <p className="text-[11px] text-slate-500">
                Formula: K Fat = Litre × Fat ÷ 100 · Amounts reflect saved entry & customer-wise rates
              </p>
            </div>
            <div className="text-right">
              <p className="font-semibold text-slate-900">
                For {settings.dairyName}
              </p>
              <p className="text-[11px] text-slate-500 mt-4">Authorized Signature</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
