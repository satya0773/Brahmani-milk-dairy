import {
  Banknote,
  Droplets,
  IndianRupee,
  Moon,
  ReceiptText,
  ShoppingBag,
  Sun,
  Truck,
  Users,
} from 'lucide-react';
import React from 'react';
import {
  AppSettings,
  Customer,
  CustomerPayment,
  MilkEntry,
  NavRoute,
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

interface DashboardHomeProps {
  settings: AppSettings;
  customers: Customer[];
  traders: Trader[];
  purchases: MilkEntry[];
  sales: MilkEntry[];
  payments?: CustomerPayment[];
  onNavigate: (route: NavRoute) => void;
}

export const DashboardHome: React.FC<DashboardHomeProps> = ({
  settings,
  customers,
  traders,
  purchases,
  sales,
  payments = [],
  onNavigate,
}) => {
  const today = getTodayISO();
  const todayPurchases = purchases.filter((p) => p.date === today);
  const todaySales = sales.filter((s) => s.date === today);
  const todayPaymentsTotal = round2(
    payments.filter((p) => p.date === today).reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
  );
  const totalCustomerPayable = round2(
    customers.reduce((sum, c) => {
      const bal = getCustomerBalanceSummary(c, purchases, payments);
      return sum + bal.payableOutstanding;
    }, 0)
  );

  const purSum = summarizeMilkEntries(todayPurchases);
  const salSum = summarizeMilkEntries(todaySales);

  // Morning & Evening summaries (Purchase + Sale separated clearly)
  const morningPurchases = summarizeMilkEntries(
    todayPurchases.filter((p) => p.session === 'Morning')
  );
  const morningSales = summarizeMilkEntries(
    todaySales.filter((s) => s.session === 'Morning')
  );
  const eveningPurchases = summarizeMilkEntries(
    todayPurchases.filter((p) => p.session === 'Evening')
  );
  const eveningSales = summarizeMilkEntries(
    todaySales.filter((s) => s.session === 'Evening')
  );

  const todayTotalAmount = round2(purSum.total.netAmount + salSum.total.netAmount);
  const cowTotalLitre = round2(purSum.cow.litre + salSum.cow.litre);
  const buffaloTotalLitre = round2(purSum.buffalo.litre + salSum.buffalo.litre);
  const spTotalLitre = round2(purSum.sp.litre + salSum.sp.litre);

  return (
    <div className="space-y-6 max-w-[1380px] mx-auto">
      {/* Header Banner */}
      <div className="bg-white border border-[#D1E5DF] rounded-xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{settings.dairyName}</h1>
          <p className="text-sm text-slate-600 mt-1">
            {settings.dairyLocation} · Date:{' '}
            <span className="font-mono-tabular font-semibold">{formatDisplayDate(today)}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('milk-purchase')}
            className="px-4 py-2 text-sm font-semibold bg-teal-700 hover:bg-teal-800 text-white rounded-lg transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Droplets className="w-4 h-4" />
            <span>Milk Purchase</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('milk-sale')}
            className="px-4 py-2 text-sm font-semibold bg-[#ECFDF5] hover:bg-[#D1FAE5] text-teal-900 border border-[#A7F3D0] rounded-lg transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <ShoppingBag className="w-4 h-4 text-teal-700" />
            <span>Milk Sale</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('customer-payments')}
            className="px-4 py-2 text-sm font-semibold bg-white hover:bg-[#ECFDF5] text-teal-900 border border-[#A7F3D0] rounded-lg transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Banknote className="w-4 h-4 text-teal-700" />
            <span>Customer Payment</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('monthly-payment-slip')}
            className="px-4 py-2 text-sm font-medium bg-white hover:bg-[#F4F7F6] text-slate-800 border border-[#D1E5DF] rounded-lg transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <ReceiptText className="w-4 h-4 text-teal-700" />
            <span>Monthly Payment Slip</span>
          </button>
        </div>
      </div>

      {/* Primary 5 KPI Cards: Today's Milk Purchase, Today's Milk Sale, Total Customers, Total Traders, Today's Total Amount */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-[#D1E5DF] rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Today&apos;s Milk Purchase</span>
            <Droplets className="w-4 h-4 text-teal-700" />
          </div>
          <p className="text-2xl font-bold text-teal-900 mt-1.5 font-mono-tabular">
            {formatNumber(purSum.total.litre)} L
          </p>
          <p className="text-xs font-semibold text-teal-700 mt-1 font-mono-tabular">
            {formatCurrency(purSum.total.netAmount)} ({purSum.total.entries} Slips)
          </p>
        </div>

        <div className="bg-white border border-[#D1E5DF] rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Today&apos;s Milk Sale</span>
            <ShoppingBag className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="text-2xl font-bold text-emerald-900 mt-1.5 font-mono-tabular">
            {formatNumber(salSum.total.litre)} L
          </p>
          <p className="text-xs font-semibold text-emerald-700 mt-1 font-mono-tabular">
            {formatCurrency(salSum.total.netAmount)} ({salSum.total.entries} Slips)
          </p>
        </div>

        <div className="bg-white border border-[#D1E5DF] rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Customers</span>
            <Users className="w-4 h-4 text-teal-700" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-1.5 font-mono-tabular">
            {customers.length}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('customer-master')}
            className="text-xs font-medium text-teal-700 hover:underline mt-1 cursor-pointer"
          >
            Customer Master →
          </button>
        </div>

        <div className="bg-white border border-[#D1E5DF] rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Traders</span>
            <Truck className="w-4 h-4 text-teal-700" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-1.5 font-mono-tabular">
            {traders.length}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('trader-master')}
            className="text-xs font-medium text-teal-700 hover:underline mt-1 cursor-pointer"
          >
            Trader Master →
          </button>
        </div>

        <div className="bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-teal-900">
            <span>Today&apos;s Total Amount</span>
            <IndianRupee className="w-4 h-4 text-teal-800" />
          </div>
          <p className="text-2xl font-bold text-teal-950 mt-1.5 font-mono-tabular">
            {formatCurrency(todayTotalAmount)}
          </p>
          <p className="text-[11px] text-teal-800 mt-1 font-mono-tabular">
            Pur {formatCurrency(purSum.total.netAmount)} + Sale {formatCurrency(salSum.total.netAmount)}
          </p>
        </div>
      </div>

      {/* Morning Milk Summary & Evening Milk Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-[#D1E5DF] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#ECFDF5] border-b border-[#D1E5DF] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sun className="w-4 h-4 text-teal-700" />
              <h2 className="text-sm font-bold text-teal-950">Morning Milk Summary (सुबह)</h2>
            </div>
            <span className="text-xs font-mono-tabular font-semibold text-teal-800">
              {morningPurchases.total.entries + morningSales.total.entries} Entries
            </span>
          </div>
          <div className="p-5 grid grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded-lg bg-[#FAFCFB] border border-[#E2ECE9]">
              <p className="text-slate-500">Morning Purchase</p>
              <p className="text-lg font-bold text-teal-900 font-mono-tabular mt-1">
                {formatNumber(morningPurchases.total.litre)} L
              </p>
              <p className="text-slate-700 font-mono-tabular mt-0.5">
                {formatCurrency(morningPurchases.total.netAmount)}
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-[#FAFCFB] border border-[#E2ECE9]">
              <p className="text-slate-500">Morning Sale</p>
              <p className="text-lg font-bold text-emerald-800 font-mono-tabular mt-1">
                {formatNumber(morningSales.total.litre)} L
              </p>
              <p className="text-slate-700 font-mono-tabular mt-0.5">
                {formatCurrency(morningSales.total.netAmount)}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white border border-[#D1E5DF] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#ECFDF5] border-b border-[#D1E5DF] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Moon className="w-4 h-4 text-teal-700" />
              <h2 className="text-sm font-bold text-teal-950">Evening Milk Summary (शाम)</h2>
            </div>
            <span className="text-xs font-mono-tabular font-semibold text-teal-800">
              {eveningPurchases.total.entries + eveningSales.total.entries} Entries
            </span>
          </div>
          <div className="p-5 grid grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded-lg bg-[#FAFCFB] border border-[#E2ECE9]">
              <p className="text-slate-500">Evening Purchase</p>
              <p className="text-lg font-bold text-teal-900 font-mono-tabular mt-1">
                {formatNumber(eveningPurchases.total.litre)} L
              </p>
              <p className="text-slate-700 font-mono-tabular mt-0.5">
                {formatCurrency(eveningPurchases.total.netAmount)}
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-[#FAFCFB] border border-[#E2ECE9]">
              <p className="text-slate-500">Evening Sale</p>
              <p className="text-lg font-bold text-emerald-800 font-mono-tabular mt-1">
                {formatNumber(eveningSales.total.litre)} L
              </p>
              <p className="text-slate-700 font-mono-tabular mt-0.5">
                {formatCurrency(eveningSales.total.netAmount)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Cow Milk Total, Buffalo Milk Total, SP Milk Total */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-[#D1E5DF] rounded-xl p-5">
          <div className="flex items-center justify-between pb-2.5 border-b border-[#EDF3F1]">
            <h3 className="text-sm font-bold text-slate-900">Cow Milk Total</h3>
            <span className="text-sm font-bold text-teal-800 font-mono-tabular">
              {formatNumber(cowTotalLitre)} L
            </span>
          </div>
          <div className="mt-3 space-y-1.5 text-xs font-mono-tabular">
            <div className="flex justify-between">
              <span className="font-sans text-slate-600">Purchase:</span>
              <span>
                {formatNumber(purSum.cow.litre)} L · {formatCurrency(purSum.cow.netAmount)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="font-sans text-slate-600">Sale:</span>
              <span>
                {formatNumber(salSum.cow.litre)} L · {formatCurrency(salSum.cow.netAmount)}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white border border-[#D1E5DF] rounded-xl p-5">
          <div className="flex items-center justify-between pb-2.5 border-b border-[#EDF3F1]">
            <h3 className="text-sm font-bold text-slate-900">Buffalo Milk Total</h3>
            <span className="text-sm font-bold text-teal-800 font-mono-tabular">
              {formatNumber(buffaloTotalLitre)} L
            </span>
          </div>
          <div className="mt-3 space-y-1.5 text-xs font-mono-tabular">
            <div className="flex justify-between">
              <span className="font-sans text-slate-600">Purchase:</span>
              <span>
                {formatNumber(purSum.buffalo.litre)} L · {formatCurrency(purSum.buffalo.netAmount)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="font-sans text-slate-600">Sale:</span>
              <span>
                {formatNumber(salSum.buffalo.litre)} L · {formatCurrency(salSum.buffalo.netAmount)}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white border border-[#D1E5DF] rounded-xl p-5">
          <div className="flex items-center justify-between pb-2.5 border-b border-[#EDF3F1]">
            <h3 className="text-sm font-bold text-slate-900">SP Milk Total</h3>
            <span className="text-sm font-bold text-teal-800 font-mono-tabular">
              {formatNumber(spTotalLitre)} L
            </span>
          </div>
          <div className="mt-3 space-y-1.5 text-xs font-mono-tabular">
            <div className="flex justify-between">
              <span className="font-sans text-slate-600">Purchase:</span>
              <span>
                {formatNumber(purSum.sp.litre)} L · {formatCurrency(purSum.sp.netAmount)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="font-sans text-slate-600">Sale:</span>
              <span>
                {formatNumber(salSum.sp.litre)} L · {formatCurrency(salSum.sp.netAmount)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Customer Payment & Outstanding Overview */}
      <div className="bg-white border border-[#D1E5DF] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <span className="text-xs text-slate-500 block">Today&apos;s Customer Payments Paid</span>
            <span className="text-lg font-bold font-mono-tabular text-emerald-700">
              {formatCurrency(todayPaymentsTotal)}
            </span>
          </div>
          <div className="h-8 w-px bg-[#E2ECE9] hidden sm:block" />
          <div>
            <span className="text-xs text-slate-500 block">Total Customer Payable Outstanding</span>
            <span className="text-lg font-bold font-mono-tabular text-teal-950">
              {formatCurrency(totalCustomerPayable)}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('customer-payments')}
            className="px-3.5 py-2 text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white rounded-lg cursor-pointer"
          >
            New Payment Entry →
          </button>
          <button
            type="button"
            onClick={() => onNavigate('customer-ledger')}
            className="px-3.5 py-2 text-xs font-semibold bg-[#ECFDF5] hover:bg-[#D1FAE5] text-teal-900 border border-[#A7F3D0] rounded-lg cursor-pointer"
          >
            Customer Ledger →
          </button>
        </div>
      </div>
    </div>
  );
};
