import { Database, Download, RefreshCw, ShieldAlert, Upload } from 'lucide-react';
import React, { useRef, useState } from 'react';
import {
  clearAllOperationalData,
  exportFullBackup,
  getOrCreateDeviceId,
  importFullBackup,
  mergeSyncBackup,
} from '../db/dairyDb';
import { DairyBackupPayload } from '../types/dairy';
import { getTodayISO } from '../utils/calculations';
import { getDevicePlatformLabel, saveOrShareFile } from '../utils/platformBridge';
import { ConfirmDialog } from './ConfirmDialog';

interface BackupScreenProps {
  customerCount: number;
  traderCount: number;
  purchaseCount: number;
  saleCount: number;
  paymentCount?: number;
  onDataReload: () => Promise<void>;
}

export const BackupScreen: React.FC<BackupScreenProps> = ({
  customerCount,
  traderCount,
  purchaseCount,
  saleCount,
  paymentCount = 0,
  onDataReload,
}) => {
  const restoreInputRef = useRef<HTMLInputElement>(null);
  const syncInputRef = useRef<HTMLInputElement>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [pendingRestore, setPendingRestore] = useState<DairyBackupPayload | null>(null);
  const [pendingSync, setPendingSync] = useState<DairyBackupPayload | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const deviceId = getOrCreateDeviceId();
  const platformLabel = getDevicePlatformLabel();

  const handleDownloadBackup = async () => {
    try {
      const payload = await exportFullBackup();
      const jsonString = JSON.stringify(payload, null, 2);
      await saveOrShareFile({
        fileName: `Brahmani_Milk_Dairy_Gundau_Backup_${getTodayISO()}.json`,
        data: jsonString,
        mimeType: 'application/json;charset=utf-8',
      });
      setStatusMsg({
        type: 'success',
        text: 'पूरे डेटाबेस की Backup फ़ाइल सफलतापूर्वक सेव/डाउनलोड हो गई।',
      });
    } catch {
      setStatusMsg({ type: 'error', text: 'Backup बनाने में त्रुटि हुई।' });
    }
  };

  const parseBackupFile = async (file: File): Promise<DairyBackupPayload | null> => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as DairyBackupPayload;
      if (!parsed || !Array.isArray(parsed.customers) || !Array.isArray(parsed.milkPurchases)) {
        setStatusMsg({
          type: 'error',
          text: 'अमान्य बैकअप फ़ाइल। कृपया सही Dairy Backup (.json) फ़ाइल चुनें।',
        });
        return null;
      }
      return parsed;
    } catch {
      setStatusMsg({
        type: 'error',
        text: 'फ़ाइल पढ़ने में त्रुटि। कृपया वैध JSON बैकअप फ़ाइल चुनें।',
      });
      return null;
    }
  };

  const handleRestoreFileChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const parsed = await parseBackupFile(file);
    if (parsed) setPendingRestore(parsed);
    if (restoreInputRef.current) restoreInputRef.current.value = '';
  };

  const handleSyncFileChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const parsed = await parseBackupFile(file);
    if (parsed) setPendingSync(parsed);
    if (syncInputRef.current) syncInputRef.current.value = '';
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore) return;
    try {
      await importFullBackup(pendingRestore);
      await onDataReload();
      setPendingRestore(null);
      setStatusMsg({
        type: 'success',
        text: 'Backup डेटा सफलतापूर्वक Restore हो गया।',
      });
    } catch {
      setPendingRestore(null);
      setStatusMsg({ type: 'error', text: 'डेटा Restore करने में त्रुटि हुई।' });
    }
  };

  const handleConfirmSyncMerge = async () => {
    if (!pendingSync) return;
    try {
      const res = await mergeSyncBackup(pendingSync);
      await onDataReload();
      setPendingSync(null);
      setStatusMsg({
        type: 'success',
        text: `Smart Device Sync पूरा: ${res.added} नए रिकॉर्ड जोड़े गए, ${res.updated} अपडेट हुए, ${res.preserved} पुराने रिकॉर्ड सुरक्षित रखे गए।`,
      });
    } catch {
      setPendingSync(null);
      setStatusMsg({ type: 'error', text: 'Device Sync करने में त्रुटि हुई।' });
    }
  };

  const handleClearAll = async () => {
    await clearAllOperationalData();
    await onDataReload();
    setConfirmClearOpen(false);
    setStatusMsg({
      type: 'success',
      text: 'सभी रिकॉर्ड साफ कर दिए गए।',
    });
  };

  return (
    <div className="max-w-[1160px] mx-auto space-y-5">
      <div className="bg-white border border-[#D1E5DF] rounded-xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              Database Backup, Restore &amp; Multi-Device Sync (डेटा बैकअप व सिंक)
            </h1>
            <p className="text-xs text-slate-600 mt-1">
              अपना सारा डेटा सुरक्षित रखने के लिए नियमित रूप से Backup लें और Windows व Android के बीच सुरक्षित Sync करें।
            </p>
          </div>
          <div className="text-xs text-slate-500 font-mono-tabular md:text-right">
            <span>Device: {platformLabel}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>ID: {deviceId.slice(0, 8)}</span>
          </div>
        </div>

        {statusMsg && (
          <div
            className={`mt-4 px-4 py-2.5 rounded-lg text-sm font-medium border ${
              statusMsg.type === 'success'
                ? 'bg-[#ECFDF5] text-teal-900 border-[#A7F3D0]'
                : 'bg-rose-50 text-rose-800 border-rose-200'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5 mt-5">
          <div className="p-4 bg-[#FAFCFB] border border-[#D1E5DF] rounded-lg">
            <span className="text-xs text-slate-500 block">Customers</span>
            <span className="text-xl font-bold font-mono-tabular text-teal-900">{customerCount}</span>
          </div>
          <div className="p-4 bg-[#FAFCFB] border border-[#D1E5DF] rounded-lg">
            <span className="text-xs text-slate-500 block">Traders</span>
            <span className="text-xl font-bold font-mono-tabular text-teal-900">{traderCount}</span>
          </div>
          <div className="p-4 bg-[#FAFCFB] border border-[#D1E5DF] rounded-lg">
            <span className="text-xs text-slate-500 block">Milk Purchase Slips</span>
            <span className="text-xl font-bold font-mono-tabular text-teal-900">{purchaseCount}</span>
          </div>
          <div className="p-4 bg-[#FAFCFB] border border-[#D1E5DF] rounded-lg">
            <span className="text-xs text-slate-500 block">Milk Sale Slips</span>
            <span className="text-xl font-bold font-mono-tabular text-teal-900">{saleCount}</span>
          </div>
          <div className="p-4 bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg">
            <span className="text-xs text-teal-800 font-semibold block">Customer Payments</span>
            <span className="text-xl font-bold font-mono-tabular text-teal-950">{paymentCount}</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white border border-[#D1E5DF] rounded-xl p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="w-11 h-11 rounded-lg bg-[#ECFDF5] text-teal-800 flex items-center justify-center mb-3">
              <Download className="w-5 h-5" />
            </div>
            <h2 className="text-base font-bold text-slate-900">1. Create Full Backup (बैकअप लें)</h2>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              Customers, Traders, Rates, Milk Purchase, Milk Sale, Customer Payments, Adjustments एवं Settings को एक JSON फ़ाइल में सेव करें।
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="w-full py-2.5 px-4 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download Backup (.json)</span>
          </button>
        </div>

        <div className="bg-white border border-[#D1E5DF] rounded-xl p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="w-11 h-11 rounded-lg bg-[#ECFDF5] text-teal-800 flex items-center justify-center mb-3">
              <RefreshCw className="w-5 h-5" />
            </div>
            <h2 className="text-base font-bold text-slate-900">
              2. Device Sync Merge (Windows ↔ Android)
            </h2>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              दूसरी डिवाइस (Windows या Android Tablet) का Backup चुनें — पुराने रिकॉर्ड बिना हटाए केवल नए व अपडेटेड रिकॉर्ड सुरक्षित रूप से जुड़ जाएंगे।
            </p>
          </div>
          <div>
            <input
              ref={syncInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleSyncFileChosen}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => syncInputRef.current?.click()}
              className="w-full py-2.5 px-4 bg-[#ECFDF5] hover:bg-[#D1FAE5] text-teal-900 border border-[#A7F3D0] text-sm font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Smart Merge Sync (.json)</span>
            </button>
          </div>
        </div>

        <div className="bg-white border border-[#D1E5DF] rounded-xl p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="w-11 h-11 rounded-lg bg-[#ECFDF5] text-teal-800 flex items-center justify-center mb-3">
              <Upload className="w-5 h-5" />
            </div>
            <h2 className="text-base font-bold text-slate-900">3. Full Restore (डेटा रिस्टोर)</h2>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              पहले से सेव की गई Backup (.json) फ़ाइल को चुनकर पूरा डेटाबेस इस डिवाइस पर वापस रिस्टोर करें।
            </p>
          </div>
          <div>
            <input
              ref={restoreInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleRestoreFileChosen}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => restoreInputRef.current?.click()}
              className="w-full py-2.5 px-4 bg-white hover:bg-[#F4F7F6] text-teal-900 border border-[#B8D4CB] text-sm font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Restore Backup (.json)</span>
            </button>
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#D1E5DF] rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Database className="w-5 h-5 text-teal-700 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-slate-900">Database Reset</h3>
            <p className="text-xs text-slate-600 mt-0.5">
              आवश्यकता होने पर सभी एंट्री हटाकर नया डेटाबेस शुरू करें (पहले Backup डाउनलोड करना न भूलें)।
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setConfirmClearOpen(true)}
          className="px-4 py-2 text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>Clear All Data</span>
        </button>
      </div>

      <ConfirmDialog
        open={Boolean(pendingSync)}
        title="Device Sync Merge की पुष्टि करें"
        message={`इस फ़ाइल (${pendingSync?.devicePlatform || 'Other Device'}) में ${
          pendingSync?.customers.length ?? 0
        } Customers, ${pendingSync?.milkPurchases.length ?? 0} Purchase Slips, ${
          pendingSync?.milkSales.length ?? 0
        } Sale Slips और ${
          pendingSync?.customerPayments?.length ?? 0
        } Payments हैं। कोई भी मौजूदा रिकॉर्ड डिलीट नहीं होगा — केवल नए/अपडेटेड रिकॉर्ड सुरक्षित जोड़े जाएंगे।`}
        confirmLabel="Merge & Sync Now"
        destructive={false}
        onCancel={() => setPendingSync(null)}
        onConfirm={handleConfirmSyncMerge}
      />

      <ConfirmDialog
        open={Boolean(pendingRestore)}
        title="Backup Restore की पुष्टि करें"
        message={`इस Backup में ${pendingRestore?.customers.length ?? 0} Customers, ${
          pendingRestore?.traders.length ?? 0
        } Traders, ${pendingRestore?.milkPurchases.length ?? 0} Purchase Slips और ${
          pendingRestore?.milkSales.length ?? 0
        } Sale Slips हैं। क्या आप वर्तमान डेटा को इस Backup से बदलना चाहते हैं?`}
        confirmLabel="Restore Backup"
        destructive={false}
        onCancel={() => setPendingRestore(null)}
        onConfirm={handleConfirmRestore}
      />

      <ConfirmDialog
        open={confirmClearOpen}
        title="सभी डेटा हटाएं?"
        message="यह क्रिया सभी Customers, Traders, Rates, Milk Purchases और Milk Sales को हटा देगी।"
        confirmLabel="Clear Everything"
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={handleClearAll}
      />
    </div>
  );
};
