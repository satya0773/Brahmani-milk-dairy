import {
  Banknote,
  BookOpen,
  CalendarDays,
  CalendarRange,
  Droplets,
  FileSpreadsheet,
  Receipt,
  ReceiptText,
  ShoppingBag,
} from 'lucide-react';
import React from 'react';
import { NavRoute } from '../types/dairy';

interface ReportsHubProps {
  onNavigate: (route: NavRoute) => void;
}

export const ReportsHub: React.FC<ReportsHubProps> = ({ onNavigate }) => {
  const reports: {
    index: string;
    route: NavRoute;
    title: string;
    hindi: string;
    desc: string;
    icon: React.ReactNode;
  }[] = [
    {
      index: '01',
      route: 'report-purchase',
      title: 'Milk Purchase Report',
      hindi: 'दूध खरीद रिपोर्ट',
      desc: 'Date Range, Morning/Evening, Customer Wise एवं Milk Type Wise खरीद रिपोर्ट, Print व PDF।',
      icon: <Droplets className="w-6 h-6" />,
    },
    {
      index: '02',
      route: 'report-sale',
      title: 'Milk Sale Report',
      hindi: 'दूध बिक्री रिपोर्ट',
      desc: 'Date Range, Morning/Evening, Customer/Trader Wise एवं Milk Type Wise बिक्री रिपोर्ट।',
      icon: <ShoppingBag className="w-6 h-6" />,
    },
    {
      index: '03',
      route: 'report-customer-bill',
      title: 'Customer Bill',
      hindi: 'ग्राहक बिल',
      desc: 'चयनित ग्राहक का Morning/Evening एवं Milk Type अनुसार विस्तृत बिल।',
      icon: <Receipt className="w-6 h-6" />,
    },
    {
      index: '04',
      route: 'report-trader-bill',
      title: 'Trader Bill',
      hindi: 'व्यापारी बिल',
      desc: 'चयनित व्यापारी का दूध बिक्री बिल, Print एवं PDF Export।',
      icon: <FileSpreadsheet className="w-6 h-6" />,
    },
    {
      index: '05',
      route: 'report-daily-summary',
      title: 'Daily Summary',
      hindi: 'दैनिक सारांश',
      desc: 'Cow, Buffalo एवं SP Milk की खरीद बनाम बिक्री का दैनिक सारांश।',
      icon: <CalendarDays className="w-6 h-6" />,
    },
    {
      index: '06',
      route: 'report-date-wise',
      title: 'Date Wise Report',
      hindi: 'तिथि वार रिपोर्ट',
      desc: 'तिथि अनुसार कुल खरीद, कुल बिक्री, लीटर और Net Amount रिपोर्ट।',
      icon: <CalendarRange className="w-6 h-6" />,
    },
    {
      index: '07',
      route: 'report-monthly',
      title: 'Monthly Report',
      hindi: 'मासिक रिपोर्ट',
      desc: 'पूरे महीने की Customer Wise व Milk Type Wise खरीद-बिक्री मासिक रिपोर्ट।',
      icon: <ReceiptText className="w-6 h-6" />,
    },
    {
      index: '08',
      route: 'report-customer-payments',
      title: 'Customer Payment Report',
      hindi: 'ग्राहक पेमेंट रिपोर्ट',
      desc: 'Date-wise एवं Customer-wise पेमेंट सारांश, Cash/Bank/UPI व बकाया रिपोर्ट।',
      icon: <Banknote className="w-6 h-6" />,
    },
  ];

  return (
    <div className="max-w-[1220px] mx-auto space-y-5">
      <div className="bg-white border border-[#D1E5DF] rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Reports (रिपोर्ट्स)</h1>
          <p className="text-sm text-slate-600 mt-1">
            Date Range, Morning/Evening, Customer Wise एवं Milk Type Filter, Print व PDF Export।
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('customer-ledger')}
            className="px-4 py-2 text-sm font-semibold bg-[#ECFDF5] hover:bg-[#D1FAE5] text-teal-900 border border-[#A7F3D0] rounded-lg flex items-center gap-2 cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
            <span>Customer Ledger</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('monthly-payment-slip')}
            className="px-4 py-2 text-sm font-semibold bg-teal-700 hover:bg-teal-800 text-white rounded-lg flex items-center gap-2 cursor-pointer"
          >
            <ReceiptText className="w-4 h-4" />
            <span>Open Monthly Payment Slip</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {reports.map((rep) => (
          <button
            key={rep.route}
            type="button"
            onClick={() => onNavigate(rep.route)}
            className="text-left p-6 rounded-xl border bg-white hover:bg-[#ECFDF5] border-[#D1E5DF] hover:border-teal-600 transition-all cursor-pointer flex flex-col justify-between gap-4"
          >
            <div className="flex items-start justify-between">
              <div className="w-12 h-12 rounded-lg flex items-center justify-center bg-[#E6F7F2] text-teal-800">
                {rep.icon}
              </div>
              <span className="text-xs font-mono-tabular font-semibold text-teal-800">
                Report {rep.index}
              </span>
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">{rep.title}</h2>
              <p className="text-xs font-semibold text-teal-700 mt-0.5">{rep.hindi}</p>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">{rep.desc}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};
