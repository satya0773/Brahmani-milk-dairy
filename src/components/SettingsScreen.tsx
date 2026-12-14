import { FileArchive, Monitor, Printer, Save, Smartphone } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { AppSettings } from '../types/dairy';
import {
  downloadAndroidSourceZip,
  downloadWindowsSourceZip,
} from '../utils/exportProjectZip';

interface SettingsScreenProps {
  settings: AppSettings;
  onSave: (settings: AppSettings) => Promise<void>;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({ settings, onSave }) => {
  const [dairyName, setDairyName] = useState(settings.dairyName);
  const [dairyLocation, setDairyLocation] = useState(settings.dairyLocation);
  const [printerFormat, setPrinterFormat] = useState<'A4' | '80mm'>(settings.printerFormat);
  const [defaultCommission, setDefaultCommission] = useState(String(settings.defaultCommission));
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [zippingWin, setZippingWin] = useState(false);
  const [zippingAndroid, setZippingAndroid] = useState(false);

  useEffect(() => {
    setDairyName(settings.dairyName);
    setDairyLocation(settings.dairyLocation);
    setPrinterFormat(settings.printerFormat);
    setDefaultCommission(String(settings.defaultCommission));
  }, [settings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSave({
      id: 'default',
      dairyName: dairyName.trim() || 'Brahmani Milk Dairy, Gundau',
      dairyLocation: dairyLocation.trim() || 'ब्राह्मणी मिल्क डेयरी, गुंदाऊ',
      printerFormat,
      defaultCommission: parseFloat(defaultCommission) || 0,
      updatedAt: new Date().toISOString(),
    });
    setStatusMsg('सेटिंग्स सफलतापूर्वक सेव हो गईं।');
  };

  const handleDownloadWindowsZip = async () => {
    setZippingWin(true);
    try {
      await downloadWindowsSourceZip();
      setStatusMsg('Brahmani_Milk_Dairy_Windows_Source.zip सफलतापूर्वक डाउनलोड हो गई।');
    } catch {
      setStatusMsg('Windows Source ZIP बनाने में त्रुटि हुई।');
    } finally {
      setZippingWin(false);
    }
  };

  const handleDownloadAndroidZip = async () => {
    setZippingAndroid(true);
    try {
      await downloadAndroidSourceZip();
      setStatusMsg('Brahmani_Milk_Dairy_Android_Source.zip सफलतापूर्वक डाउनलोड हो गई।');
    } catch {
      setStatusMsg('Android Source ZIP बनाने में त्रुटि हुई।');
    } finally {
      setZippingAndroid(false);
    }
  };

  return (
    <div className="max-w-[1120px] mx-auto space-y-5">
      <form onSubmit={handleSubmit} className="bg-white border border-[#D1E5DF] rounded-xl overflow-hidden">
        <div className="px-6 py-4 bg-[#ECFDF5] border-b border-[#D1E5DF]">
          <h1 className="text-lg font-bold text-teal-950">Settings (सॉफ्टवेयर सेटिंग्स)</h1>
          <p className="text-xs text-teal-800 mt-0.5">
            डेयरी का नाम, प्रिंटर फॉर्मेट और डिफ़ॉल्ट कमीशन सेट करें
          </p>
        </div>

        <div className="p-6 space-y-5">
          {statusMsg && (
            <div className="px-4 py-2.5 rounded-lg text-sm font-medium bg-[#ECFDF5] text-teal-900 border border-[#A7F3D0]">
              {statusMsg}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Dairy Name (डेयरी का नाम)
              </label>
              <input
                type="text"
                value={dairyName}
                onChange={(e) => setDairyName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#C6DCD5] rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Dairy Center Location / Sub-title
              </label>
              <input
                type="text"
                value={dairyLocation}
                onChange={(e) => setDairyLocation(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#C6DCD5] rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Default Printer Layout
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPrinterFormat('A4')}
                  className={`py-2 px-3 text-xs font-semibold rounded-lg border flex items-center justify-center gap-2 cursor-pointer ${
                    printerFormat === 'A4'
                      ? 'bg-teal-700 text-white border-teal-800'
                      : 'bg-white text-slate-700 border-[#C6DCD5]'
                  }`}
                >
                  <Printer className="w-4 h-4" />
                  <span>A4 Sheet Printer</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrinterFormat('80mm')}
                  className={`py-2 px-3 text-xs font-semibold rounded-lg border flex items-center justify-center gap-2 cursor-pointer ${
                    printerFormat === '80mm'
                      ? 'bg-teal-700 text-white border-teal-800'
                      : 'bg-white text-slate-700 border-[#C6DCD5]'
                  }`}
                >
                  <Printer className="w-4 h-4" />
                  <span>Normal / 80mm Slip</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Default Commission (₹)
              </label>
              <input
                type="number"
                step="0.01"
                value={defaultCommission}
                onChange={(e) => setDefaultCommission(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#C6DCD5] rounded-lg focus:outline-none focus:border-teal-700 font-mono-tabular"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              className="px-6 py-2.5 text-sm font-semibold bg-teal-700 hover:bg-teal-800 text-white rounded-lg flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Save Settings</span>
            </button>
          </div>
        </div>
      </form>

      {/* Dual Source ZIP Export: Windows Desktop EXE + Android Studio / Capacitor APK */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Windows Source ZIP */}
        <div className="bg-white border border-[#D1E5DF] rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-teal-800 flex items-center justify-center shrink-0">
                  <Monitor className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Windows 10 / 11 Source Code ZIP
                  </h2>
                  <p className="text-xs text-slate-600">
                    Electron + Installer EXE + Portable EXE + Desktop Shortcut
                  </p>
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              इसमें पूरा React/TypeScript प्रोजेक्ट, <code className="bg-[#F4F7F6] px-1 py-0.5 rounded font-mono-tabular">electron/</code>,{' '}
              <code className="bg-[#F4F7F6] px-1 py-0.5 rounded font-mono-tabular">electron-builder.json</code>,{' '}
              <code className="bg-[#F4F7F6] px-1 py-0.5 rounded font-mono-tabular">BUILD_WINDOWS_EXE.bat</code> और{' '}
              <code className="bg-[#F4F7F6] px-1 py-0.5 rounded font-mono-tabular">README_WINDOWS.md</code> शामिल हैं।
            </p>

            <div className="bg-slate-900 text-emerald-300 rounded-lg p-3.5 text-[11px] font-mono-tabular space-y-1 overflow-x-auto">
              <p>1. npm install</p>
              <p>2. npm run dist:win</p>
              <p className="text-slate-400">Output: release/*.exe (Installer + Portable)</p>
            </div>
          </div>

          <button
            type="button"
            disabled={zippingWin}
            onClick={handleDownloadWindowsZip}
            title="Download Brahmani_Milk_Dairy_Windows_Source.zip"
            className="w-full py-2.5 px-4 text-sm font-semibold bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white rounded-lg flex items-center justify-center gap-2 cursor-pointer overflow-hidden"
          >
            <FileArchive className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {zippingWin
                ? 'Windows ZIP बन रही है...'
                : 'Download Brahmani_Milk_Dairy_Windows_Source.zip'}
            </span>
          </button>
        </div>

        {/* Android Source ZIP */}
        <div className="bg-white border border-[#D1E5DF] rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-teal-800 flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Android Tablet / APK Source Code ZIP
                  </h2>
                  <p className="text-xs text-slate-600">
                    Capacitor + Full Android Studio Project + 12&quot; Tablet Layout
                  </p>
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              इसमें पूरा React/TypeScript प्रोजेक्ट, <code className="bg-[#F4F7F6] px-1 py-0.5 rounded font-mono-tabular">capacitor.config.json</code>, पूरा{' '}
              <code className="bg-[#F4F7F6] px-1 py-0.5 rounded font-mono-tabular">android/</code> Studio Gradle फ़ोल्डर,{' '}
              <code className="bg-[#F4F7F6] px-1 py-0.5 rounded font-mono-tabular">BUILD_ANDROID_APK.bat</code> और{' '}
              <code className="bg-[#F4F7F6] px-1 py-0.5 rounded font-mono-tabular">README_ANDROID.md</code> शामिल हैं।
            </p>

            <div className="bg-slate-900 text-emerald-300 rounded-lg p-3.5 text-[11px] font-mono-tabular space-y-1 overflow-x-auto">
              <p>1. npm install &amp;&amp; npm run cap:sync</p>
              <p>2. npx cap open android  (or BUILD_ANDROID_APK.bat)</p>
              <p className="text-slate-400">Output: android/app/build/outputs/apk/debug/app-debug.apk</p>
            </div>
          </div>

          <button
            type="button"
            disabled={zippingAndroid}
            onClick={handleDownloadAndroidZip}
            title="Download Brahmani_Milk_Dairy_Android_Source.zip"
            className="w-full py-2.5 px-4 text-sm font-semibold bg-[#ECFDF5] hover:bg-[#D1FAE5] disabled:opacity-60 text-teal-900 border border-[#A7F3D0] rounded-lg flex items-center justify-center gap-2 cursor-pointer overflow-hidden"
          >
            <FileArchive className="w-4 h-4 text-teal-700 shrink-0" />
            <span className="truncate">
              {zippingAndroid
                ? 'Android ZIP बन रही है...'
                : 'Download Brahmani_Milk_Dairy_Android_Source.zip'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
