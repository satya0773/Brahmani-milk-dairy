import { Edit3, Plus, Printer, RotateCcw, Save, Search, Trash2 } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { AppSettings, Trader } from '../types/dairy';
import { triggerPlatformPrint } from '../utils/platformBridge';
import { ConfirmDialog } from './ConfirmDialog';

interface TraderEntryProps {
  settings: AppSettings;
  traders: Trader[];
  onSave: (trader: Trader) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const generateNextCode = (traders: Trader[]) => {
  let maxNum = 200;
  for (const t of traders) {
    const match = t.traderCode.match(/\d+/);
    if (match) {
      const n = parseInt(match[0], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `T${maxNum + 1}`;
};

export const TraderEntry: React.FC<TraderEntryProps> = ({
  settings,
  traders,
  onSave,
  onDelete,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [traderCode, setTraderCode] = useState(() => generateNextCode(traders));
  const [traderName, setTraderName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Trader | null>(null);

  const resetForm = (nextList?: Trader[]) => {
    setEditingId(null);
    setTraderCode(generateNextCode(nextList ?? traders));
    setTraderName('');
    setMobileNumber('');
    setCity('');
    setAddress('');
  };

  const handleEdit = (t: Trader) => {
    setEditingId(t.id);
    setTraderCode(t.traderCode);
    setTraderName(t.traderName);
    setMobileNumber(t.mobileNumber);
    setCity(t.city);
    setAddress(t.address);
    setStatusMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = traderCode.trim();
    const name = traderName.trim();
    const mobile = mobileNumber.trim();

    if (!code) {
      setStatusMsg({ type: 'error', text: 'कृपया Trader Code दर्ज करें।' });
      return;
    }
    if (!name) {
      setStatusMsg({ type: 'error', text: 'कृपया Trader Name दर्ज करें।' });
      return;
    }
    if (mobile && !/^\d{10}$/.test(mobile)) {
      setStatusMsg({ type: 'error', text: 'Mobile Number 10 अंकों का होना चाहिए।' });
      return;
    }

    const duplicateCode = traders.find(
      (t) => t.traderCode.toLowerCase() === code.toLowerCase() && t.id !== editingId
    );
    if (duplicateCode) {
      setStatusMsg({ type: 'error', text: `Trader Code "${code}" पहले से मौजूद है।` });
      return;
    }

    const now = new Date().toISOString();
    const existing = editingId ? traders.find((t) => t.id === editingId) : undefined;

    const record: Trader = {
      id: editingId ?? `trad-${Date.now()}`,
      traderCode: code,
      traderName: name,
      mobileNumber: mobile,
      city: city.trim(),
      address: address.trim(),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    await onSave(record);
    setStatusMsg({
      type: 'success',
      text: editingId
        ? `Trader "${name}" सफलतापूर्वक अपडेट हो गया।`
        : `Trader "${name}" सफलतापूर्वक सेव हो गया।`,
    });
    const updatedList = editingId
      ? traders.map((t) => (t.id === editingId ? record : t))
      : [...traders, record];
    resetForm(updatedList);
  };

  const filteredTraders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return traders;
    return traders.filter(
      (t) =>
        t.traderCode.toLowerCase().includes(q) ||
        t.traderName.toLowerCase().includes(q) ||
        t.mobileNumber.toLowerCase().includes(q) ||
        t.city.toLowerCase().includes(q) ||
        t.address.toLowerCase().includes(q)
    );
  }, [traders, searchQuery]);

  return (
    <div className="max-w-[1320px] mx-auto space-y-5">
      <div className="hidden print:block text-center border-b border-slate-400 pb-3 mb-4">
        <h1 className="text-xl font-bold">{settings.dairyName}</h1>
        <p className="text-sm">Trader Master Directory</p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="no-print bg-white border border-[#D1E5DF] rounded-xl overflow-hidden"
      >
        <div className="px-6 py-4 bg-[#ECFDF5] border-b border-[#D1E5DF] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-teal-950">Trader Master (व्यापारी मास्टर)</h1>
            <p className="text-xs text-teal-800 mt-0.5">
              Trader Code, Trader Name, Mobile Number, City एवं Address दर्ज करें
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => resetForm()}
              className="px-3.5 py-2 text-xs font-medium bg-white hover:bg-slate-50 text-slate-700 border border-[#D1E5DF] rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Trader</span>
            </button>
            <button
              type="button"
              onClick={() => triggerPlatformPrint('Trader_Master_List')}
              className="px-3.5 py-2 text-xs font-medium bg-white hover:bg-slate-50 text-teal-800 border border-[#D1E5DF] rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print List</span>
            </button>
          </div>
        </div>

        <div className="p-6">
          {statusMsg && (
            <div
              className={`mb-4 px-4 py-2.5 rounded-lg text-sm font-medium border ${
                statusMsg.type === 'success'
                  ? 'bg-[#ECFDF5] text-teal-900 border-[#A7F3D0]'
                  : 'bg-rose-50 text-rose-800 border-rose-200'
              }`}
            >
              {statusMsg.text}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Trader Code <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                value={traderCode}
                onChange={(e) => setTraderCode(e.target.value)}
                placeholder="T201"
                className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg focus:outline-none focus:border-teal-700 font-mono-tabular"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Trader Name <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                value={traderName}
                onChange={(e) => setTraderName(e.target.value)}
                placeholder="हिंदी या English में व्यापारी का नाम"
                className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Mobile Number
              </label>
              <input
                type="text"
                maxLength={10}
                value={mobileNumber}
                onChange={(e) => setMobileNumber(e.target.value.replace(/\D/g, ''))}
                placeholder="10 Digit Mobile"
                className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg focus:outline-none focus:border-teal-700 font-mono-tabular"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                City (शहर)
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Sanchore"
                className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div className="md:col-span-3 lg:col-span-5">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Address (पूरा पता)
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="पूरा पता दर्ज करें"
                className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-[#E6F0EC] flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="px-5 py-2.5 text-sm font-semibold bg-teal-700 hover:bg-teal-800 text-white rounded-lg flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{editingId ? 'Update Trader' : 'Save Trader'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setStatusMsg(null);
              }}
              className="px-4 py-2.5 text-sm font-medium bg-[#F4F7F6] hover:bg-slate-200 text-slate-700 border border-[#D1E5DF] rounded-lg flex items-center gap-2 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Clear</span>
            </button>
          </div>
        </div>
      </form>

      <div className="bg-white border border-[#D1E5DF] rounded-xl overflow-hidden">
        <div className="no-print px-5 py-3.5 border-b border-[#D1E5DF] bg-[#FAFCFB] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-800">
            Trader List ({filteredTraders.length})
          </h2>
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Code, Name, Mobile या City से खोजें..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#ECFDF5] text-xs text-teal-950 border-b border-[#D1E5DF]">
              <tr>
                <th className="text-left px-4 py-3 font-semibold">Code</th>
                <th className="text-left px-4 py-3 font-semibold">Trader Name</th>
                <th className="text-left px-4 py-3 font-semibold">Mobile Number</th>
                <th className="text-left px-4 py-3 font-semibold">City</th>
                <th className="text-left px-4 py-3 font-semibold">Address</th>
                <th className="no-print text-right px-4 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF3F1]">
              {filteredTraders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    कोई Trader रिकॉर्ड नहीं है। ऊपर फॉर्म से नया Trader जोड़ें।
                  </td>
                </tr>
              ) : (
                filteredTraders.map((t) => (
                  <tr
                    key={t.id}
                    className={`hover:bg-[#F7FBF9] transition-colors ${
                      editingId === t.id ? 'bg-[#ECFDF5]' : ''
                    }`}
                  >
                    <td className="px-4 py-2.5 font-mono-tabular font-semibold text-teal-800">
                      {t.traderCode}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{t.traderName}</td>
                    <td className="px-4 py-2.5 font-mono-tabular text-slate-700">
                      {t.mobileNumber || '-'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">{t.city || '-'}</td>
                    <td className="px-4 py-2.5 text-slate-600">{t.address || '-'}</td>
                    <td className="no-print px-4 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleEdit(t)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-teal-800 bg-[#ECFDF5] hover:bg-[#D1FAE5] rounded-md mr-1.5 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(t)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Trader हटाएं?"
        message={`क्या आप वाकई "${deleteTarget?.traderName}" (${deleteTarget?.traderCode}) को हटाना चाहते हैं?`}
        confirmLabel="Delete Trader"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await onDelete(deleteTarget.id);
            if (editingId === deleteTarget.id) resetForm();
            setDeleteTarget(null);
            setStatusMsg({ type: 'success', text: 'Trader रिकॉर्ड हटाया गया।' });
          }
        }}
      />
    </div>
  );
};
