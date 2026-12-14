import { ArrowRight, BarChart3, Database, Droplets, IndianRupee, ShieldCheck, Users } from 'lucide-react';
import React, { useState } from 'react';
import dairyPlantHero from '../assets/images/dairy_plant_tanker_1797278054997.jpg';
import { AppSettings, NavRoute } from '../types/dairy';
import { formatCurrency, formatNumber } from '../utils/calculations';

interface OpeningScreenProps {
  settings: AppSettings;
  todayPurchaseLitre: number;
  todayPurchaseAmount: number;
  todaySaleLitre: number;
  todaySaleAmount: number;
  customerCount: number;
  traderCount: number;
  onEnter: (route: NavRoute) => void;
}

export const OpeningScreen: React.FC<OpeningScreenProps> = ({
  settings,
  todayPurchaseLitre,
  todayPurchaseAmount,
  todaySaleLitre,
  todaySaleAmount,
  customerCount,
  traderCount,
  onEnter,
}) => {
  const [imgError, setImgError] = useState(false);

  return (
    <div className="min-h-screen bg-[#F4F7F6] text-slate-900 flex flex-col">
      <div className="h-1.5 bg-gradient-to-r from-teal-700 via-teal-600 to-emerald-500 w-full" />

      <main className="flex-1 flex items-center justify-center p-6 lg:p-10">
        <div className="w-full max-w-[1260px] bg-white border border-[#D1E5DF] rounded-xl overflow-hidden shadow-sm">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-5 p-8 lg:p-10 flex flex-col justify-between bg-white border-b lg:border-b-0 lg:border-r border-[#D1E5DF]">
              <div>
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-11 h-11 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
                    <Droplets className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-teal-700 tracking-wide">
                      Milk Dairy Management Software
                    </p>
                    <p className="text-xs text-slate-500">{settings.dairyLocation}</p>
                  </div>
                </div>

                <h1 className="text-3xl lg:text-[34px] font-bold text-slate-900 leading-tight mb-4 text-balance">
                  {settings.dairyName}
                </h1>

                <p className="text-sm text-slate-600 leading-relaxed mb-8">
                  Complete Windows Desktop &amp; Android Tablet Dairy Management — Customer &amp; Trader Master,
                  Customer-Wise Rate Setup, Milk Purchase &amp; Milk Sale, Reports एवं Monthly Payment Slips.
                </p>

                <button
                  type="button"
                  onClick={() => onEnter('dashboard')}
                  className="w-full py-3.5 px-6 bg-teal-700 hover:bg-teal-800 active:bg-teal-900 text-white font-semibold text-base rounded-lg transition-colors flex items-center justify-center gap-2.5 cursor-pointer shadow-sm"
                >
                  <span>Open Dashboard · सॉफ्टवेयर खोलें</span>
                  <ArrowRight className="w-5 h-5" />
                </button>

                <div className="grid grid-cols-2 gap-3 mt-4">
                  <button
                    type="button"
                    onClick={() => onEnter('milk-purchase')}
                    className="py-2.5 px-4 bg-[#ECFDF5] hover:bg-[#D1FAE5] text-teal-900 border border-[#A7F3D0] rounded-lg text-sm font-medium transition-colors text-center cursor-pointer whitespace-nowrap"
                  >
                    Milk Purchase
                  </button>
                  <button
                    type="button"
                    onClick={() => onEnter('milk-sale')}
                    className="py-2.5 px-4 bg-[#ECFDF5] hover:bg-[#D1FAE5] text-teal-900 border border-[#A7F3D0] rounded-lg text-sm font-medium transition-colors text-center cursor-pointer whitespace-nowrap"
                  >
                    Milk Sale
                  </button>
                  <button
                    type="button"
                    onClick={() => onEnter('monthly-payment-slip')}
                    className="py-2.5 px-4 bg-[#F4F7F6] hover:bg-slate-200/70 text-slate-800 border border-[#D1E5DF] rounded-lg text-sm font-medium transition-colors text-center cursor-pointer whitespace-nowrap"
                  >
                    Monthly Slips
                  </button>
                  <button
                    type="button"
                    onClick={() => onEnter('backup')}
                    className="py-2.5 px-4 bg-[#F4F7F6] hover:bg-slate-200/70 text-slate-800 border border-[#D1E5DF] rounded-lg text-sm font-medium transition-colors text-center cursor-pointer whitespace-nowrap"
                  >
                    Backup &amp; Restore
                  </button>
                </div>
              </div>

              <div className="mt-8 pt-5 border-t border-[#E2ECE9] flex items-center justify-between text-xs text-slate-500">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-teal-700" />
                  <span>Offline Local Database</span>
                </span>
                <span>हिंदी &amp; English Ready</span>
              </div>
            </div>

            <div className="lg:col-span-7 relative min-h-[340px] lg:min-h-[480px] bg-[#E6F7F2] overflow-hidden">
              {!imgError ? (
                <img
                  src={dairyPlantHero}
                  alt="Brahmani Milk Dairy, Gundau – Dairy Processing Plant and Milk Tanker"
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-10 bg-gradient-to-br from-teal-800 via-teal-700 to-emerald-600 text-white text-center">
                  <Database className="w-16 h-16 mb-4 opacity-90" />
                  <p className="text-xl font-bold">{settings.dairyName}</p>
                  <p className="text-sm text-emerald-100 mt-1">{settings.dairyLocation}</p>
                </div>
              )}

              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-transparent p-6 text-white">
                <p className="text-xs font-medium text-emerald-200 tracking-wide">
                  Dairy Processing Plant &amp; Milk Tanker Operations
                </p>
                <p className="text-lg font-semibold mt-0.5">{settings.dairyName}</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 border-t border-[#D1E5DF] bg-[#FAFCFB] divide-y lg:divide-y-0 lg:divide-x divide-[#D1E5DF]">
            <div className="p-5">
              <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                <span>Today&apos;s Milk Purchase</span>
                <Droplets className="w-4 h-4 text-teal-700" />
              </div>
              <p className="text-xl font-bold text-slate-900 font-mono-tabular">
                {formatNumber(todayPurchaseLitre)} L
              </p>
              <p className="text-xs text-teal-700 font-medium mt-0.5 font-mono-tabular">
                {formatCurrency(todayPurchaseAmount)}
              </p>
            </div>

            <div className="p-5">
              <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                <span>Today&apos;s Milk Sale</span>
                <IndianRupee className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-xl font-bold text-slate-900 font-mono-tabular">
                {formatNumber(todaySaleLitre)} L
              </p>
              <p className="text-xs text-emerald-700 font-medium mt-0.5 font-mono-tabular">
                {formatCurrency(todaySaleAmount)}
              </p>
            </div>

            <div className="p-5">
              <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                <span>Total Customers</span>
                <Users className="w-4 h-4 text-teal-700" />
              </div>
              <p className="text-xl font-bold text-slate-900 font-mono-tabular">{customerCount}</p>
              <p className="text-xs text-slate-500 mt-0.5">Customer Master</p>
            </div>

            <div className="p-5">
              <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                <span>Total Traders</span>
                <BarChart3 className="w-4 h-4 text-teal-700" />
              </div>
              <p className="text-xl font-bold text-slate-900 font-mono-tabular">{traderCount}</p>
              <p className="text-xs text-slate-500 mt-0.5">Trader Master</p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
