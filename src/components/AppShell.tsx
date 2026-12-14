import {
  Banknote,
  BookOpen,
  ChevronDown,
  ChevronRight,
  DatabaseBackup,
  Droplets,
  FileBarChart2,
  FolderKanban,
  Home,
  LogOut,
  Menu,
  ReceiptText,
  Settings,
  ShoppingBag,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import { AppSettings, NavRoute } from '../types/dairy';

interface AppShellProps {
  currentRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  onExit: () => void;
  settings: AppSettings;
  children: React.ReactNode;
}

const ROUTE_TITLES: Record<NavRoute, { title: string; breadcrumb: string }> = {
  opening: { title: 'Opening Screen', breadcrumb: 'Welcome' },
  dashboard: { title: 'Dashboard', breadcrumb: 'Dashboard' },
  master: { title: 'Master', breadcrumb: 'Master' },
  'customer-master': { title: 'Customer Master', breadcrumb: 'Master / Customer Master' },
  'trader-master': { title: 'Trader Master', breadcrumb: 'Master / Trader Master' },
  'milk-purchase': { title: 'Milk Purchase', breadcrumb: 'Milk Purchase' },
  'milk-sale': { title: 'Milk Sale', breadcrumb: 'Milk Sale' },
  'customer-payments': { title: 'Customer Payments', breadcrumb: 'Customer Payments' },
  'customer-ledger': { title: 'Customer Ledger', breadcrumb: 'Customer Ledger' },
  reports: { title: 'Reports', breadcrumb: 'Reports' },
  'report-purchase': { title: 'Milk Purchase Report', breadcrumb: 'Reports / Milk Purchase Report' },
  'report-sale': { title: 'Milk Sale Report', breadcrumb: 'Reports / Milk Sale Report' },
  'report-customer-bill': { title: 'Customer Bill', breadcrumb: 'Reports / Customer Bill' },
  'report-trader-bill': { title: 'Trader Bill', breadcrumb: 'Reports / Trader Bill' },
  'report-daily-summary': { title: 'Daily Summary', breadcrumb: 'Reports / Daily Summary' },
  'report-date-wise': { title: 'Date Wise Report', breadcrumb: 'Reports / Date Wise Report' },
  'report-monthly': { title: 'Monthly Report', breadcrumb: 'Reports / Monthly Report' },
  'report-customer-payments': {
    title: 'Customer Payment Report',
    breadcrumb: 'Reports / Customer Payment Report',
  },
  'monthly-payment-slip': { title: 'Monthly Payment Slip', breadcrumb: 'Monthly Payment Slip' },
  backup: { title: 'Backup & Restore', breadcrumb: 'Backup' },
  settings: { title: 'Settings', breadcrumb: 'Settings' },
};

export const AppShell: React.FC<AppShellProps> = ({
  currentRoute,
  onNavigate,
  onExit,
  settings,
  children,
}) => {
  const [masterOpen, setMasterOpen] = useState(true);
  const [reportsOpen, setReportsOpen] = useState(true);
  const [tabletDrawerOpen, setTabletDrawerOpen] = useState(false);

  const meta = ROUTE_TITLES[currentRoute] ?? ROUTE_TITLES.dashboard;

  const handleNavigateAndClose = (nextRoute: NavRoute) => {
    onNavigate(nextRoute);
    setTabletDrawerOpen(false);
  };

  const isMasterActive = ['master', 'customer-master', 'trader-master'].includes(currentRoute);

  const isReportsActive = [
    'reports',
    'report-purchase',
    'report-sale',
    'report-customer-bill',
    'report-trader-bill',
    'report-daily-summary',
    'report-date-wise',
    'report-monthly',
    'report-customer-payments',
  ].includes(currentRoute);

  return (
    <div className="min-h-screen flex bg-[#F4F7F6] text-slate-900 print-block-flow">
      {/* Tablet Portrait / Mobile Drawer Backdrop */}
      {tabletDrawerOpen && (
        <div
          className="no-print fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setTabletDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar (Persistent on Desktop & 12-inch Tablet Landscape; Slide-over Drawer on Portrait/Mobile) */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-50 w-64 shrink-0 bg-white border-r border-[#D1E5DF] flex flex-col justify-between select-none transition-transform duration-200 lg:static lg:translate-x-0 ${
          tabletDrawerOpen ? 'translate-x-0 shadow-xl' : '-translate-x-full'
        }`}
      >
        <div className="overflow-y-auto">
          {/* Brand Header */}
          <div className="px-5 py-4 border-b border-[#D1E5DF] bg-[#ECFDF5] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
                <Droplets className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-teal-950 truncate">{settings.dairyName}</h2>
                <p className="text-[11px] text-teal-700 truncate">{settings.dairyLocation}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTabletDrawerOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-teal-900 hover:bg-white cursor-pointer"
              aria-label="Close Navigation Menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Primary Navigation */}
          <nav className="p-3 space-y-1">
            {/* Dashboard */}
            <button
              type="button"
              onClick={() => handleNavigateAndClose('dashboard')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                currentRoute === 'dashboard'
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-700 hover:bg-[#ECFDF5] hover:text-teal-900'
              }`}
            >
              <Home className="w-4 h-4 shrink-0" />
              <span>Dashboard</span>
            </button>

            {/* Master (STRICTLY ONLY Customer Master & Trader Master) */}
            <div>
              <div className="flex items-center">
                <button
                  type="button"
                  onClick={() => {
                    handleNavigateAndClose('master');
                    setMasterOpen(true);
                  }}
                  className={`flex-1 flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isMasterActive
                      ? 'bg-[#E6F7F2] text-teal-900 font-semibold'
                      : 'text-slate-700 hover:bg-[#ECFDF5] hover:text-teal-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <FolderKanban className="w-4 h-4 shrink-0 text-teal-700" />
                    <span>Master</span>
                  </span>
                </button>
                <button
                  type="button"
                  aria-label="Toggle Master Menu"
                  onClick={() => setMasterOpen((prev) => !prev)}
                  className="p-2 text-slate-500 hover:text-teal-700 cursor-pointer"
                >
                  {masterOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                </button>
              </div>

              {masterOpen && (
                <div className="mt-1 ml-4 pl-3 border-l border-[#D1E5DF] space-y-0.5">
                  <button
                    type="button"
                    onClick={() => handleNavigateAndClose('customer-master')}
                    className={`w-full text-left px-3 py-1.5 rounded-md text-[13px] transition-colors cursor-pointer whitespace-nowrap ${
                      currentRoute === 'customer-master'
                        ? 'bg-teal-700 text-white font-medium'
                        : 'text-slate-600 hover:bg-[#ECFDF5] hover:text-teal-900'
                    }`}
                  >
                    1. Customer Master
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavigateAndClose('trader-master')}
                    className={`w-full text-left px-3 py-1.5 rounded-md text-[13px] transition-colors cursor-pointer whitespace-nowrap ${
                      currentRoute === 'trader-master'
                        ? 'bg-teal-700 text-white font-medium'
                        : 'text-slate-600 hover:bg-[#ECFDF5] hover:text-teal-900'
                    }`}
                  >
                    2. Trader Master
                  </button>
                </div>
              )}
            </div>

            {/* Milk Purchase */}
            <button
              type="button"
              onClick={() => handleNavigateAndClose('milk-purchase')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                currentRoute === 'milk-purchase'
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-700 hover:bg-[#ECFDF5] hover:text-teal-900'
              }`}
            >
              <Droplets className="w-4 h-4 shrink-0" />
              <span>Milk Purchase</span>
            </button>

            {/* Milk Sale */}
            <button
              type="button"
              onClick={() => handleNavigateAndClose('milk-sale')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                currentRoute === 'milk-sale'
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-700 hover:bg-[#ECFDF5] hover:text-teal-900'
              }`}
            >
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span>Milk Sale</span>
            </button>

            {/* Customer Payments */}
            <button
              type="button"
              onClick={() => handleNavigateAndClose('customer-payments')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                currentRoute === 'customer-payments'
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-700 hover:bg-[#ECFDF5] hover:text-teal-900'
              }`}
            >
              <Banknote className="w-4 h-4 shrink-0" />
              <span>Customer Payments</span>
            </button>

            {/* Customer Ledger */}
            <button
              type="button"
              onClick={() => handleNavigateAndClose('customer-ledger')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                currentRoute === 'customer-ledger'
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-700 hover:bg-[#ECFDF5] hover:text-teal-900'
              }`}
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>Customer Ledger</span>
            </button>

            {/* Monthly Payment Slip */}
            <button
              type="button"
              onClick={() => handleNavigateAndClose('monthly-payment-slip')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                currentRoute === 'monthly-payment-slip'
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-700 hover:bg-[#ECFDF5] hover:text-teal-900'
              }`}
            >
              <ReceiptText className="w-4 h-4 shrink-0" />
              <span>Monthly Payment Slip</span>
            </button>

            {/* Reports */}
            <div>
              <div className="flex items-center">
                <button
                  type="button"
                  onClick={() => {
                    handleNavigateAndClose('reports');
                    setReportsOpen(true);
                  }}
                  className={`flex-1 flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isReportsActive
                      ? 'bg-[#E6F7F2] text-teal-900 font-semibold'
                      : 'text-slate-700 hover:bg-[#ECFDF5] hover:text-teal-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <FileBarChart2 className="w-4 h-4 shrink-0 text-teal-700" />
                    <span>Reports</span>
                  </span>
                </button>
                <button
                  type="button"
                  aria-label="Toggle Reports Menu"
                  onClick={() => setReportsOpen((prev) => !prev)}
                  className="p-2 text-slate-500 hover:text-teal-700 cursor-pointer"
                >
                  {reportsOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                </button>
              </div>

              {reportsOpen && (
                <div className="mt-1 ml-4 pl-3 border-l border-[#D1E5DF] space-y-0.5">
                  {[
                    { route: 'report-purchase' as NavRoute, label: '1. Milk Purchase Report' },
                    { route: 'report-sale' as NavRoute, label: '2. Milk Sale Report' },
                    { route: 'report-customer-bill' as NavRoute, label: '3. Customer Bill' },
                    { route: 'report-trader-bill' as NavRoute, label: '4. Trader Bill' },
                    { route: 'report-daily-summary' as NavRoute, label: '5. Daily Summary' },
                    { route: 'report-date-wise' as NavRoute, label: '6. Date Wise Report' },
                    { route: 'report-monthly' as NavRoute, label: '7. Monthly Report' },
                    { route: 'report-customer-payments' as NavRoute, label: '8. Payment Report' },
                  ].map((item) => (
                    <button
                      key={item.route}
                      type="button"
                      onClick={() => handleNavigateAndClose(item.route)}
                      className={`w-full text-left px-3 py-1.5 rounded-md text-[13px] transition-colors cursor-pointer truncate ${
                        currentRoute === item.route
                          ? 'bg-teal-700 text-white font-medium'
                          : 'text-slate-600 hover:bg-[#ECFDF5] hover:text-teal-900'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Backup */}
            <button
              type="button"
              onClick={() => handleNavigateAndClose('backup')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                currentRoute === 'backup'
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-700 hover:bg-[#ECFDF5] hover:text-teal-900'
              }`}
            >
              <DatabaseBackup className="w-4 h-4 shrink-0" />
              <span>Backup &amp; Restore</span>
            </button>

            {/* Settings */}
            <button
              type="button"
              onClick={() => handleNavigateAndClose('settings')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                currentRoute === 'settings'
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-700 hover:bg-[#ECFDF5] hover:text-teal-900'
              }`}
            >
              <Settings className="w-4 h-4 shrink-0" />
              <span>Settings</span>
            </button>
          </nav>
        </div>

        {/* Exit */}
        <div className="p-3 border-t border-[#D1E5DF]">
          <button
            type="button"
            onClick={onExit}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-rose-700 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Exit</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col print-block-flow">
        {/* Top Bar Contract */}
        <header className="no-print h-14 bg-white border-b border-[#D1E5DF] px-4 md:px-6 flex items-center justify-between gap-4 md:gap-8 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setTabletDrawerOpen(true)}
              className="lg:hidden min-w-[40px] min-h-[40px] -ml-1 flex items-center justify-center rounded-lg text-teal-900 hover:bg-[#ECFDF5] border border-[#D1E5DF] cursor-pointer shrink-0"
              aria-label="Open Navigation Menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm sm:text-base font-bold text-teal-950 whitespace-nowrap shrink-0">
              {settings.dairyName}
            </span>
            <span className="text-slate-300 hidden sm:inline" aria-hidden="true">/</span>
            <span className="text-sm font-medium text-slate-600 truncate hidden sm:inline">{meta.breadcrumb}</span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleNavigateAndClose('milk-purchase')}
              className="px-3.5 py-2 text-xs font-semibold rounded-md bg-teal-700 hover:bg-teal-800 text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              + Milk Purchase
            </button>
          </div>
        </header>

        {/* Active Screen Viewport */}
        <main className="flex-1 p-4 md:p-5 lg:p-6 overflow-y-auto print-container">{children}</main>
      </div>
    </div>
  );
};
