import {
  AppSettings,
  Customer,
  CustomerPayment,
  CustomerPurchaseRate,
  CustomerSaleRate,
  DairyBackupPayload,
  MilkEntry,
  MonthlyAdjustment,
  Trader,
} from '../types/dairy';

const DB_NAME = 'BrahmaniMilkDairyDB_v2';
const DB_VERSION = 2;

const STORES = {
  customers: 'customers',
  traders: 'traders',
  customerPurchaseRates: 'customerPurchaseRates',
  customerSaleRates: 'customerSaleRates',
  milkPurchases: 'milkPurchases',
  milkSales: 'milkSales',
  customerPayments: 'customerPayments',
  monthlyAdjustments: 'monthlyAdjustments',
  appSettings: 'appSettings',
} as const;

export const DEFAULT_APP_SETTINGS: AppSettings = {
  id: 'default',
  dairyName: 'Brahmani Milk Dairy, Gundau',
  dairyLocation: 'ब्राह्मणी मिल्क डेयरी, गुंदाऊ',
  printerFormat: 'A4',
  defaultCommission: 0,
  updatedAt: new Date().toISOString(),
};

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.customers)) {
        const s = db.createObjectStore(STORES.customers, { keyPath: 'id' });
        s.createIndex('customerCode', 'customerCode', { unique: true });
      }
      if (!db.objectStoreNames.contains(STORES.traders)) {
        const s = db.createObjectStore(STORES.traders, { keyPath: 'id' });
        s.createIndex('traderCode', 'traderCode', { unique: true });
      }
      if (!db.objectStoreNames.contains(STORES.customerPurchaseRates)) {
        db.createObjectStore(STORES.customerPurchaseRates, { keyPath: 'customerCode' });
      }
      if (!db.objectStoreNames.contains(STORES.customerSaleRates)) {
        db.createObjectStore(STORES.customerSaleRates, { keyPath: 'partyCode' });
      }
      if (!db.objectStoreNames.contains(STORES.milkPurchases)) {
        const s = db.createObjectStore(STORES.milkPurchases, { keyPath: 'id' });
        s.createIndex('date', 'date', { unique: false });
        s.createIndex('customerCode', 'customerCode', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.milkSales)) {
        const s = db.createObjectStore(STORES.milkSales, { keyPath: 'id' });
        s.createIndex('date', 'date', { unique: false });
        s.createIndex('customerCode', 'customerCode', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.customerPayments)) {
        const s = db.createObjectStore(STORES.customerPayments, { keyPath: 'id' });
        s.createIndex('date', 'date', { unique: false });
        s.createIndex('customerCode', 'customerCode', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.monthlyAdjustments)) {
        db.createObjectStore(STORES.monthlyAdjustments, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.appSettings)) {
        db.createObjectStore(STORES.appSettings, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

async function getAllFromStore<T>(storeName: string): Promise<T[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

async function getByKey<T>(storeName: string, key: string): Promise<T | undefined> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function putInStore<T>(storeName: string, value: T): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteFromStore(storeName: string, key: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function clearStore(storeName: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function initializeDatabase(): Promise<void> {
  await openDatabase();
  const existingSettings = await getByKey<AppSettings>(STORES.appSettings, 'default');
  if (!existingSettings) {
    await putInStore(STORES.appSettings, DEFAULT_APP_SETTINGS);
  }
}

// Customers
export async function getAllCustomers(): Promise<Customer[]> {
  const rows = await getAllFromStore<Customer>(STORES.customers);
  return rows.sort((a, b) =>
    a.customerCode.localeCompare(b.customerCode, undefined, { numeric: true })
  );
}

export async function saveCustomer(customer: Customer): Promise<void> {
  await putInStore(STORES.customers, customer);
}

export async function deleteCustomer(id: string): Promise<void> {
  await deleteFromStore(STORES.customers, id);
}

// Traders
export async function getAllTraders(): Promise<Trader[]> {
  const rows = await getAllFromStore<Trader>(STORES.traders);
  return rows.sort((a, b) =>
    a.traderCode.localeCompare(b.traderCode, undefined, { numeric: true })
  );
}

export async function saveTrader(trader: Trader): Promise<void> {
  await putInStore(STORES.traders, trader);
}

export async function deleteTrader(id: string): Promise<void> {
  await deleteFromStore(STORES.traders, id);
}

// Customer-Wise Purchase Rates
export async function getAllCustomerPurchaseRates(): Promise<CustomerPurchaseRate[]> {
  return getAllFromStore<CustomerPurchaseRate>(STORES.customerPurchaseRates);
}

export async function saveCustomerPurchaseRate(rate: CustomerPurchaseRate): Promise<void> {
  await putInStore(STORES.customerPurchaseRates, {
    ...rate,
    updatedAt: new Date().toISOString(),
  });
}

// Customer-Wise Sale Rates
export async function getAllCustomerSaleRates(): Promise<CustomerSaleRate[]> {
  return getAllFromStore<CustomerSaleRate>(STORES.customerSaleRates);
}

export async function saveCustomerSaleRate(rate: CustomerSaleRate): Promise<void> {
  await putInStore(STORES.customerSaleRates, {
    ...rate,
    updatedAt: new Date().toISOString(),
  });
}

// Milk Purchases
export async function getAllPurchases(): Promise<MilkEntry[]> {
  const rows = await getAllFromStore<MilkEntry>(STORES.milkPurchases);
  return rows.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.slipNo - a.slipNo;
  });
}

export async function savePurchase(entry: MilkEntry): Promise<void> {
  await putInStore(STORES.milkPurchases, entry);
}

export async function deletePurchase(id: string): Promise<void> {
  await deleteFromStore(STORES.milkPurchases, id);
}

// Milk Sales
export async function getAllSales(): Promise<MilkEntry[]> {
  const rows = await getAllFromStore<MilkEntry>(STORES.milkSales);
  return rows.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.slipNo - a.slipNo;
  });
}

export async function saveSale(entry: MilkEntry): Promise<void> {
  await putInStore(STORES.milkSales, entry);
}

export async function deleteSale(id: string): Promise<void> {
  await deleteFromStore(STORES.milkSales, id);
}

// Customer Payments
export async function getAllCustomerPayments(): Promise<CustomerPayment[]> {
  const rows = await getAllFromStore<CustomerPayment>(STORES.customerPayments);
  return rows.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.receiptNo - a.receiptNo;
  });
}

export async function saveCustomerPayment(payment: CustomerPayment): Promise<void> {
  await putInStore(STORES.customerPayments, payment);
}

export async function deleteCustomerPayment(id: string): Promise<void> {
  await deleteFromStore(STORES.customerPayments, id);
}

// Monthly Adjustments (Advance & Previous Balance)
export async function getAllMonthlyAdjustments(): Promise<MonthlyAdjustment[]> {
  return getAllFromStore<MonthlyAdjustment>(STORES.monthlyAdjustments);
}

export async function saveMonthlyAdjustment(adj: MonthlyAdjustment): Promise<void> {
  await putInStore(STORES.monthlyAdjustments, {
    ...adj,
    updatedAt: new Date().toISOString(),
  });
}

// App Settings
export async function getAppSettings(): Promise<AppSettings> {
  const row = await getByKey<AppSettings>(STORES.appSettings, 'default');
  return row ?? DEFAULT_APP_SETTINGS;
}

export async function saveAppSettings(settings: AppSettings): Promise<void> {
  await putInStore(STORES.appSettings, {
    ...settings,
    id: 'default',
    updatedAt: new Date().toISOString(),
  });
}

const DEVICE_ID_STORAGE_KEY = 'brahmani_dairy_device_id';

export function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && existing.trim()) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return 'local-device';
  }
}

function detectPlatformTag(): string {
  if (typeof window !== 'undefined' && (window as { electronAPI?: { isElectron?: boolean } }).electronAPI?.isElectron) {
    return 'Windows Electron';
  }
  if (typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent)) {
    return 'Android Tablet/Mobile';
  }
  return 'Web Browser';
}

// Backup & Restore
export async function exportFullBackup(): Promise<DairyBackupPayload> {
  const [
    customers,
    traders,
    customerPurchaseRates,
    customerSaleRates,
    milkPurchases,
    milkSales,
    customerPayments,
    monthlyAdjustments,
    appSettings,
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

  return {
    version: 3,
    exportedAt: new Date().toISOString(),
    dairyName: appSettings.dairyName,
    deviceId: getOrCreateDeviceId(),
    devicePlatform: detectPlatformTag(),
    syncVersion: 1,
    customers,
    traders,
    customerPurchaseRates,
    customerSaleRates,
    milkPurchases,
    milkSales,
    customerPayments,
    monthlyAdjustments,
    appSettings,
  };
}

export async function importFullBackup(payload: DairyBackupPayload): Promise<void> {
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.customers)) {
    throw new Error('Invalid backup file structure');
  }

  await Promise.all([
    clearStore(STORES.customers),
    clearStore(STORES.traders),
    clearStore(STORES.customerPurchaseRates),
    clearStore(STORES.customerSaleRates),
    clearStore(STORES.milkPurchases),
    clearStore(STORES.milkSales),
    clearStore(STORES.customerPayments),
    clearStore(STORES.monthlyAdjustments),
  ]);

  for (const c of payload.customers || []) await putInStore(STORES.customers, c);
  for (const t of payload.traders || []) await putInStore(STORES.traders, t);
  for (const r of payload.customerPurchaseRates || [])
    await putInStore(STORES.customerPurchaseRates, r);
  for (const r of payload.customerSaleRates || [])
    await putInStore(STORES.customerSaleRates, r);
  for (const p of payload.milkPurchases || []) await putInStore(STORES.milkPurchases, p);
  for (const s of payload.milkSales || []) await putInStore(STORES.milkSales, s);
  for (const pay of payload.customerPayments || [])
    await putInStore(STORES.customerPayments, pay);
  for (const m of payload.monthlyAdjustments || [])
    await putInStore(STORES.monthlyAdjustments, m);
  if (payload.appSettings) {
    await putInStore(STORES.appSettings, { ...payload.appSettings, id: 'default' });
  }
}

export interface SyncMergeResult {
  added: number;
  updated: number;
  preserved: number;
}

function isIncomingNewer(incomingUpdatedAt?: string, existingUpdatedAt?: string): boolean {
  if (!incomingUpdatedAt) return false;
  if (!existingUpdatedAt) return true;
  return incomingUpdatedAt > existingUpdatedAt;
}

/**
 * Non-destructive Windows <-> Android device sync merge:
 * Adds missing records and updates records only when incoming updatedAt is newer.
 * Never deletes any existing record.
 */
export async function mergeSyncBackup(payload: DairyBackupPayload): Promise<SyncMergeResult> {
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.customers)) {
    throw new Error('Invalid backup file structure');
  }

  let added = 0;
  let updated = 0;
  let preserved = 0;

  const [
    existingCustomers,
    existingTraders,
    existingPurRates,
    existingSaleRates,
    existingPurchases,
    existingSales,
    existingPayments,
    existingAdjustments,
  ] = await Promise.all([
    getAllCustomers(),
    getAllTraders(),
    getAllCustomerPurchaseRates(),
    getAllCustomerSaleRates(),
    getAllPurchases(),
    getAllSales(),
    getAllCustomerPayments(),
    getAllMonthlyAdjustments(),
  ]);

  const mergeByKey = async <T extends { updatedAt?: string }>(
    storeName: string,
    existingList: T[],
    incomingList: T[] | undefined,
    getKey: (item: T) => string
  ) => {
    const map = new Map<string, T>();
    for (const item of existingList) {
      map.set(getKey(item).toLowerCase(), item);
    }
    for (const incoming of incomingList || []) {
      const k = getKey(incoming).toLowerCase();
      const current = map.get(k);
      if (!current) {
        await putInStore(storeName, incoming);
        map.set(k, incoming);
        added += 1;
      } else if (isIncomingNewer(incoming.updatedAt, current.updatedAt)) {
        await putInStore(storeName, incoming);
        map.set(k, incoming);
        updated += 1;
      } else {
        preserved += 1;
      }
    }
  };

  await mergeByKey(STORES.customers, existingCustomers, payload.customers, (c) => c.customerCode || c.id);
  await mergeByKey(STORES.traders, existingTraders, payload.traders, (t) => t.traderCode || t.id);
  await mergeByKey(
    STORES.customerPurchaseRates,
    existingPurRates,
    payload.customerPurchaseRates,
    (r) => r.customerCode
  );
  await mergeByKey(
    STORES.customerSaleRates,
    existingSaleRates,
    payload.customerSaleRates,
    (r) => r.partyCode
  );
  await mergeByKey(STORES.milkPurchases, existingPurchases, payload.milkPurchases, (p) => p.id);
  await mergeByKey(STORES.milkSales, existingSales, payload.milkSales, (s) => s.id);
  await mergeByKey(STORES.customerPayments, existingPayments, payload.customerPayments, (p) => p.id);
  await mergeByKey(
    STORES.monthlyAdjustments,
    existingAdjustments,
    payload.monthlyAdjustments,
    (m) => m.id
  );

  return { added, updated, preserved };
}

export async function clearAllOperationalData(): Promise<void> {
  await Promise.all([
    clearStore(STORES.customers),
    clearStore(STORES.traders),
    clearStore(STORES.customerPurchaseRates),
    clearStore(STORES.customerSaleRates),
    clearStore(STORES.milkPurchases),
    clearStore(STORES.milkSales),
    clearStore(STORES.customerPayments),
    clearStore(STORES.monthlyAdjustments),
  ]);
}
