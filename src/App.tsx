/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import { BackupScreen } from './components/BackupScreen';
import { CustomerBillReport } from './components/CustomerBillReport';
import { CustomerEntry } from './components/CustomerEntry';
import { CustomerPaymentWorkspace } from './components/CustomerPaymentWorkspace';
import { DashboardHome } from './components/DashboardHome';
import { MasterMenu } from './components/MasterMenu';
import { MilkTransactionWorkspace } from './components/MilkTransactionWorkspace';
import { MonthlyPaymentSlip } from './components/MonthlyPaymentSlip';
import { OpeningScreen } from './components/OpeningScreen';
import { ReportsHub } from './components/ReportsHub';
import { SettingsScreen } from './components/SettingsScreen';
import { StandardReports } from './components/StandardReports';
import { TraderEntry } from './components/TraderEntry';
import {
  DEFAULT_APP_SETTINGS,
  deleteCustomer,
  deleteCustomerPayment,
  deletePurchase,
  deleteSale,
  deleteTrader,
  getAllCustomerPayments,
  getAllCustomerPurchaseRates,
  getAllCustomers,
  getAllCustomerSaleRates,
  getAllMonthlyAdjustments,
  getAllPurchases,
  getAllSales,
  getAllTraders,
  getAppSettings,
  initializeDatabase,
  saveAppSettings,
  saveCustomer,
  saveCustomerPayment,
  saveCustomerPurchaseRate,
  saveCustomerSaleRate,
  saveMonthlyAdjustment,
  savePurchase,
  saveSale,
  saveTrader,
} from './db/dairyDb';
import {
  AppSettings,
  Customer,
  CustomerPayment,
  CustomerPurchaseRate,
  CustomerSaleRate,
  MilkEntry,
  MonthlyAdjustment,
  NavRoute,
  Trader,
} from './types/dairy';
import { getTodayISO, summarizeMilkEntries } from './utils/calculations';
import './utils/platformBridge';

export default function App() {
  const [loading, setLoading] = useState(true);
  const [route, setRoute] = useState<NavRoute>('opening');

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [traders, setTraders] = useState<Trader[]>([]);
  const [purchaseRates, setPurchaseRates] = useState<CustomerPurchaseRate[]>([]);
  const [saleRates, setSaleRates] = useState<CustomerSaleRate[]>([]);
  const [purchases, setPurchases] = useState<MilkEntry[]>([]);
  const [sales, setSales] = useState<MilkEntry[]>([]);
  const [payments, setPayments] = useState<CustomerPayment[]>([]);
  const [monthlyAdjustments, setMonthlyAdjustments] = useState<MonthlyAdjustment[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);

  const loadAllData = useCallback(async () => {
    const [
      custList,
      tradList,
      purRates,
      salRates,
      purList,
      salList,
      payList,
      adjList,
      appSet,
    ] = await Promise.all([
      getAllCustomers(),
      getAllTraders(),
      getAllCustomerPurchaseRates(),
      getAllCustomerSaleRates(),
      getAllPurchases(),
      getAllSales(),
      getAllCustomerPayments(),
      getAllMonthlyAdjustments(),
      getAppSettings(),
    ]);
    setCustomers(custList);
    setTraders(tradList);
    setPurchaseRates(purRates);
    setSaleRates(salRates);
    setPurchases(purList);
    setSales(salList);
    setPayments(payList);
    setMonthlyAdjustments(adjList);
    setSettings(appSet);
  }, []);

  useEffect(() => {
    (async () => {
      await initializeDatabase();
      await loadAllData();
      setLoading(false);
    })();
  }, [loadAllData]);

  const handleExit = () => {
    if (window.electronAPI?.quitApp) {
      window.electronAPI.quitApp();
      return;
    }
    setRoute('opening');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F7F6] flex items-center justify-center">
        <div className="bg-white border border-[#D1E5DF] rounded-xl px-8 py-6 text-center">
          <p className="text-base font-bold text-teal-900">Brahmani Milk Dairy, Gundau</p>
          <p className="text-xs text-slate-500 mt-1">Loading local database...</p>
        </div>
      </div>
    );
  }

  const today = getTodayISO();
  const todayPurchaseSummary = summarizeMilkEntries(purchases.filter((p) => p.date === today));
  const todaySaleSummary = summarizeMilkEntries(sales.filter((s) => s.date === today));

  if (route === 'opening') {
    return (
      <OpeningScreen
        settings={settings}
        todayPurchaseLitre={todayPurchaseSummary.total.litre}
        todayPurchaseAmount={todayPurchaseSummary.total.netAmount}
        todaySaleLitre={todaySaleSummary.total.litre}
        todaySaleAmount={todaySaleSummary.total.netAmount}
        customerCount={customers.length}
        traderCount={traders.length}
        onEnter={(nextRoute) => setRoute(nextRoute)}
      />
    );
  }

  return (
    <AppShell
      currentRoute={route}
      onNavigate={setRoute}
      onExit={handleExit}
      settings={settings}
    >
      {route === 'dashboard' && (
        <DashboardHome
          settings={settings}
          customers={customers}
          traders={traders}
          purchases={purchases}
          sales={sales}
          payments={payments}
          onNavigate={setRoute}
        />
      )}

      {route === 'master' && (
        <MasterMenu
          onNavigate={setRoute}
          customerCount={customers.length}
          traderCount={traders.length}
        />
      )}

      {route === 'customer-master' && (
        <CustomerEntry
          settings={settings}
          customers={customers}
          onSave={async (customer) => {
            await saveCustomer(customer);
            setCustomers(await getAllCustomers());
          }}
          onDelete={async (id) => {
            await deleteCustomer(id);
            setCustomers(await getAllCustomers());
          }}
        />
      )}

      {route === 'trader-master' && (
        <TraderEntry
          settings={settings}
          traders={traders}
          onSave={async (trader) => {
            await saveTrader(trader);
            setTraders(await getAllTraders());
          }}
          onDelete={async (id) => {
            await deleteTrader(id);
            setTraders(await getAllTraders());
          }}
        />
      )}

      {route === 'milk-purchase' && (
        <MilkTransactionWorkspace
          mode="purchase"
          settings={settings}
          customers={customers}
          traders={traders}
          purchaseRates={purchaseRates}
          saleRates={saleRates}
          entries={purchases}
          onSaveEntry={async (entry) => {
            await savePurchase(entry);
            setPurchases(await getAllPurchases());
          }}
          onDeleteEntry={async (id) => {
            await deletePurchase(id);
            setPurchases(await getAllPurchases());
          }}
          onSavePurchaseRate={async (rate) => {
            await saveCustomerPurchaseRate(rate);
            setPurchaseRates(await getAllCustomerPurchaseRates());
          }}
          onSaveSaleRate={async (rate) => {
            await saveCustomerSaleRate(rate);
            setSaleRates(await getAllCustomerSaleRates());
          }}
          onExit={() => setRoute('dashboard')}
        />
      )}

      {route === 'milk-sale' && (
        <MilkTransactionWorkspace
          mode="sale"
          settings={settings}
          customers={customers}
          traders={traders}
          purchaseRates={purchaseRates}
          saleRates={saleRates}
          entries={sales}
          onSaveEntry={async (entry) => {
            await saveSale(entry);
            setSales(await getAllSales());
          }}
          onDeleteEntry={async (id) => {
            await deleteSale(id);
            setSales(await getAllSales());
          }}
          onSavePurchaseRate={async (rate) => {
            await saveCustomerPurchaseRate(rate);
            setPurchaseRates(await getAllCustomerPurchaseRates());
          }}
          onSaveSaleRate={async (rate) => {
            await saveCustomerSaleRate(rate);
            setSaleRates(await getAllCustomerSaleRates());
          }}
          onExit={() => setRoute('dashboard')}
        />
      )}

      {(route === 'customer-payments' ||
        route === 'customer-ledger' ||
        route === 'report-customer-payments') && (
        <CustomerPaymentWorkspace
          settings={settings}
          customers={customers}
          purchases={purchases}
          payments={payments}
          initialTab={
            route === 'customer-ledger'
              ? 'ledger'
              : route === 'report-customer-payments'
              ? 'reports'
              : 'entry'
          }
          onSavePayment={async (payment) => {
            await saveCustomerPayment(payment);
            setPayments(await getAllCustomerPayments());
          }}
          onDeletePayment={async (id) => {
            await deleteCustomerPayment(id);
            setPayments(await getAllCustomerPayments());
          }}
        />
      )}

      {route === 'reports' && <ReportsHub onNavigate={setRoute} />}

      {route === 'report-purchase' && (
        <StandardReports
          reportType="purchase"
          settings={settings}
          customers={customers}
          traders={traders}
          purchases={purchases}
          sales={sales}
          payments={payments}
        />
      )}

      {route === 'report-sale' && (
        <StandardReports
          reportType="sale"
          settings={settings}
          customers={customers}
          traders={traders}
          purchases={purchases}
          sales={sales}
          payments={payments}
        />
      )}

      {route === 'report-customer-bill' && (
        <CustomerBillReport
          settings={settings}
          customers={customers}
          purchaseRates={purchaseRates}
          purchases={purchases}
          payments={payments}
          monthlyAdjustments={monthlyAdjustments}
          onSaveAdjustment={async (adj) => {
            await saveMonthlyAdjustment(adj);
            setMonthlyAdjustments(await getAllMonthlyAdjustments());
          }}
        />
      )}

      {route === 'report-trader-bill' && (
        <StandardReports
          reportType="trader-bill"
          settings={settings}
          customers={customers}
          traders={traders}
          purchases={purchases}
          sales={sales}
          payments={payments}
        />
      )}

      {route === 'report-daily-summary' && (
        <StandardReports
          reportType="daily-summary"
          settings={settings}
          customers={customers}
          traders={traders}
          purchases={purchases}
          sales={sales}
          payments={payments}
        />
      )}

      {route === 'report-date-wise' && (
        <StandardReports
          reportType="date-wise"
          settings={settings}
          customers={customers}
          traders={traders}
          purchases={purchases}
          sales={sales}
          payments={payments}
        />
      )}

      {route === 'report-monthly' && (
        <StandardReports
          reportType="monthly"
          settings={settings}
          customers={customers}
          traders={traders}
          purchases={purchases}
          sales={sales}
          payments={payments}
          onNavigate={setRoute}
        />
      )}

      {route === 'monthly-payment-slip' && (
        <MonthlyPaymentSlip
          settings={settings}
          customers={customers}
          purchases={purchases}
          payments={payments}
          monthlyAdjustments={monthlyAdjustments}
          onSaveAdjustment={async (adj) => {
            await saveMonthlyAdjustment(adj);
            setMonthlyAdjustments(await getAllMonthlyAdjustments());
          }}
        />
      )}

      {route === 'backup' && (
        <BackupScreen
          customerCount={customers.length}
          traderCount={traders.length}
          purchaseCount={purchases.length}
          saleCount={sales.length}
          paymentCount={payments.length}
          onDataReload={loadAllData}
        />
      )}

      {route === 'settings' && (
        <SettingsScreen
          settings={settings}
          onSave={async (updated) => {
            await saveAppSettings(updated);
            setSettings(await getAppSettings());
          }}
        />
      )}
    </AppShell>
  );
}
