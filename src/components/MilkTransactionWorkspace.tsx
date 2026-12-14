import {
  Copy,
  Edit3,
  FilePlus2,
  LogOut,
  Printer,
  Save,
  Search,
  Sliders,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import {
  AppSettings,
  Customer,
  CustomerPurchaseRate,
  CustomerSaleRate,
  MilkEntry,
  MilkType,
  SessionType,
  Trader,
} from '../types/dairy';
import {
  calculateEntryAmounts,
  calculatePurchaseRateFromCustomerSetup,
  calculateSaleRateFromCustomerSetup,
  calculateSnf,
  formatCurrency,
  formatDisplayDate,
  formatNumber,
  getTodayISO,
  round2,
  summarizeMilkEntries,
} from '../utils/calculations';
import { triggerPlatformPrint } from '../utils/platformBridge';
import { AllCustomerPurchaseSummary } from './AllCustomerPurchaseSummary';
import { ConfirmDialog } from './ConfirmDialog';

interface MilkTransactionWorkspaceProps {
  mode: 'purchase' | 'sale';
  settings: AppSettings;
  customers: Customer[];
  traders: Trader[];
  purchaseRates: CustomerPurchaseRate[];
  saleRates: CustomerSaleRate[];
  entries: MilkEntry[];
  onSaveEntry: (entry: MilkEntry) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  onSavePurchaseRate: (rate: CustomerPurchaseRate) => Promise<void>;
  onSaveSaleRate: (rate: CustomerSaleRate) => Promise<void>;
  onExit: () => void;
}

export const MilkTransactionWorkspace: React.FC<MilkTransactionWorkspaceProps> = ({
  mode,
  settings,
  customers,
  traders,
  purchaseRates,
  saleRates,
  entries,
  onSaveEntry,
  onDeleteEntry,
  onSavePurchaseRate,
  onSaveSaleRate,
  onExit,
}) => {
  const isPurchase = mode === 'purchase';
  const titleText = isPurchase ? 'Milk Purchase' : 'Milk Sale';
  const titleHindi = isPurchase ? 'दूध खरीद' : 'दूध बिक्री';

  const getNextSlipNo = (list: MilkEntry[]) => {
    const base = isPurchase ? 1000 : 2000;
    const maxSlip = list.reduce((max, item) => (item.slipNo > max ? item.slipNo : max), base);
    return maxSlip + 1;
  };

  // Form states
  const [editingId, setEditingId] = useState<string | null>(null);
  const [slipNo, setSlipNo] = useState<number>(() => getNextSlipNo(entries));
  const [date, setDate] = useState<string>(getTodayISO());
  const [session, setSession] = useState<SessionType>('Morning');
  const [partyType, setPartyType] = useState<'Customer' | 'Trader'>('Customer');
  const [customerCode, setCustomerCode] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [city, setCity] = useState('');
  const [milkType, setMilkType] = useState<MilkType>('Buffalo Milk');
  const [litre, setLitre] = useState('');
  const [fat, setFat] = useState('');
  const [clr, setClr] = useState('');
  const [snf, setSnf] = useState('');
  const [snfManuallyEdited, setSnfManuallyEdited] = useState(false);

  const [isManualRate, setIsManualRate] = useState(false);
  const [manualRate, setManualRate] = useState('');
  const [rateManuallyPreserved, setRateManuallyPreserved] = useState(false);
  const [commission, setCommission] = useState(String(settings.defaultCommission || 0));

  // Sub-view inside Milk Purchase: Entry vs All Customer Purchase Summary
  const [purchaseViewTab, setPurchaseViewTab] = useState<'entry' | 'summary'>('entry');

  useEffect(() => {
    if (!isPurchase) {
      setPurchaseViewTab('entry');
    }
  }, [isPurchase]);

  // Ledger filters
  const [ledgerViewMode, setLedgerViewMode] = useState<'date' | 'customer' | 'all'>('date');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Dialog states
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [duplicateWarningEntry, setDuplicateWarningEntry] = useState<MilkEntry | null>(null);
  const [printPreviewEntry, setPrintPreviewEntry] = useState<{
    entry: MilkEntry;
    duplicate: boolean;
  } | null>(null);

  // In-screen Customer-Wise Rate Setup modal state
  const [rateModalOpen, setRateModalOpen] = useState(false);
  const [rateTargetCode, setRateTargetCode] = useState('');
  const [rateField1, setRateField1] = useState(''); // Buffalo Fat Rate (Pur) / Buffalo Sale Rate (Sale)
  const [rateField2, setRateField2] = useState(''); // Cow Fat Rate (Pur) / Cow Sale Rate (Sale)
  const [rateField3, setRateField3] = useState(''); // SP CLR Rate (Pur) / SP Sale Rate (Sale)
  const [rateEditingExisting, setRateEditingExisting] = useState(false);
  const [rateModalMsg, setRateModalMsg] = useState<string | null>(null);

  // Party Directory
  const partyDirectory = useMemo(() => {
    if (isPurchase) {
      return customers.map((c) => ({
        code: c.customerCode,
        name: c.customerName,
        city: c.city || '',
        type: 'Customer' as const,
      }));
    }
    return [
      ...customers.map((c) => ({
        code: c.customerCode,
        name: c.customerName,
        city: c.city || '',
        type: 'Customer' as const,
      })),
      ...traders.map((t) => ({
        code: t.traderCode,
        name: t.traderName,
        city: t.city || '',
        type: 'Trader' as const,
      })),
    ];
  }, [isPurchase, customers, traders]);

  // Customer's saved rate lookup
  const activeCustomerPurchaseRate = useMemo(
    () =>
      purchaseRates.find(
        (r) => r.customerCode.toLowerCase() === customerCode.trim().toLowerCase()
      ),
    [purchaseRates, customerCode]
  );

  const activeCustomerSaleRate = useMemo(
    () =>
      saleRates.find(
        (r) => r.partyCode.toLowerCase() === customerCode.trim().toLowerCase()
      ),
    [saleRates, customerCode]
  );

  const numLitre = parseFloat(litre) || 0;
  const numFat = parseFloat(fat) || 0;
  const numClr = parseFloat(clr) || 0;
  const numCommission = parseFloat(commission) || 0;

  // Auto SNF when Fat / CLR changes
  useEffect(() => {
    if (!snfManuallyEdited) {
      const computedSnf = calculateSnf(numFat, numClr);
      setSnf(computedSnf > 0 ? String(computedSnf) : '');
    }
  }, [numFat, numClr, snfManuallyEdited]);

  // Auto Rate from Customer's saved Rate Setup
  const autoCalculatedRate = useMemo(() => {
    if (isPurchase) {
      return calculatePurchaseRateFromCustomerSetup(
        milkType,
        numFat,
        numClr,
        activeCustomerPurchaseRate
      );
    }
    return calculateSaleRateFromCustomerSetup(milkType, activeCustomerSaleRate);
  }, [isPurchase, milkType, numFat, numClr, activeCustomerPurchaseRate, activeCustomerSaleRate]);

  // Preserving old entry rate when editing unless user modifies Fat/CLR/MilkType/Customer or toggles Manual Rate
  const effectiveRate = isManualRate || rateManuallyPreserved
    ? parseFloat(manualRate) || 0
    : autoCalculatedRate;

  const { amount: computedAmount, netAmount: computedNetAmount } = useMemo(
    () => calculateEntryAmounts(numLitre, effectiveRate, numCommission),
    [numLitre, effectiveRate, numCommission]
  );

  const handlePartyCodeChange = (codeInput: string) => {
    setCustomerCode(codeInput);
    setRateManuallyPreserved(false);
    const match = partyDirectory.find(
      (p) => p.code.toLowerCase() === codeInput.trim().toLowerCase()
    );
    if (match) {
      setCustomerName(match.name);
      setCity(match.city);
      setPartyType(match.type);
    }
  };

  const handlePartySelect = (selectedCode: string) => {
    setRateManuallyPreserved(false);
    const match = partyDirectory.find((p) => p.code === selectedCode);
    if (match) {
      setCustomerCode(match.code);
      setCustomerName(match.name);
      setCity(match.city);
      setPartyType(match.type);
    } else {
      setCustomerCode('');
      setCustomerName('');
      setCity('');
    }
  };

  const resetForm = (nextList?: MilkEntry[]) => {
    setEditingId(null);
    setSlipNo(getNextSlipNo(nextList ?? entries));
    setCustomerCode('');
    setCustomerName('');
    setCity('');
    setLitre('');
    setFat('');
    setClr('');
    setSnf('');
    setSnfManuallyEdited(false);
    setIsManualRate(false);
    setManualRate('');
    setRateManuallyPreserved(false);
    setCommission(String(settings.defaultCommission || 0));
  };

  const loadEntryIntoForm = (entry: MilkEntry) => {
    setEditingId(entry.id);
    setSlipNo(entry.slipNo);
    setDate(entry.date);
    setSession(entry.session);
    setPartyType(entry.partyType);
    setCustomerCode(entry.customerCode);
    setCustomerName(entry.customerName);
    setCity(entry.city);
    setMilkType(entry.milkType);
    setLitre(String(entry.litre));
    setFat(entry.fat ? String(entry.fat) : '');
    setClr(entry.clr ? String(entry.clr) : '');
    setSnf(entry.snf ? String(entry.snf) : '');
    setSnfManuallyEdited(true);
    setIsManualRate(entry.isManualRate);
    // Keep saved rate intact (old records never change rate automatically!)
    setManualRate(String(entry.rate));
    setRateManuallyPreserved(true);
    setCommission(String(entry.commission));
    setStatusMsg(null);
  };

  const buildEntryRecord = (): MilkEntry | null => {
    if (!date) {
      setStatusMsg({ type: 'error', text: 'कृपया सही Date चुनें।' });
      return null;
    }
    if (!customerCode.trim() || !customerName.trim()) {
      setStatusMsg({
        type: 'error',
        text: 'कृपया Customer / Party चुनें या Code व Name दर्ज करें।',
      });
      return null;
    }
    if (numLitre <= 0) {
      setStatusMsg({ type: 'error', text: 'कृपया Litre (मात्रा) 0 से अधिक दर्ज करें।' });
      return null;
    }
    if (isPurchase && !isManualRate && !rateManuallyPreserved) {
      if ((milkType === 'Buffalo Milk' || milkType === 'Cow Milk') && numFat <= 0) {
        setStatusMsg({
          type: 'error',
          text: `${milkType} के लिए Fat (%) दर्ज करें या Manual Rate उपयोग करें।`,
        });
        return null;
      }
      if (milkType === 'SP Milk' && numClr <= 0) {
        setStatusMsg({
          type: 'error',
          text: 'SP Milk के लिए CLR दर्ज करें या Manual Rate उपयोग करें।',
        });
        return null;
      }
    }
    if (effectiveRate <= 0) {
      setStatusMsg({
        type: 'error',
        text: isPurchase
          ? 'Rate 0 है। कृपया ऊपर "Rate Setup" से इस Customer का Rate सेट करें या Manual Rate चालू करें।'
          : 'Sale Rate 0 है। कृपया "Sale Rate Setup" से इस Customer का Sale Rate सेट करें या Manual Rate चालू करें।',
      });
      return null;
    }

    const now = new Date().toISOString();
    const existing = editingId ? entries.find((e) => e.id === editingId) : undefined;

    return {
      id: editingId ?? `${mode}-${Date.now()}`,
      slipNo,
      date,
      session,
      partyType,
      customerCode: customerCode.trim(),
      customerName: customerName.trim(),
      city: city.trim(),
      milkType,
      litre: round2(numLitre),
      fat: round2(numFat),
      clr: round2(numClr),
      snf: round2(parseFloat(snf) || 0),
      rate: round2(effectiveRate),
      amount: round2(computedAmount),
      commission: round2(numCommission),
      netAmount: round2(computedNetAmount),
      isManualRate,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
  };

  const commitSave = async (record: MilkEntry) => {
    await onSaveEntry(record);
    const updatedEntries = editingId
      ? entries.map((e) => (e.id === editingId ? record : e))
      : [record, ...entries];

    setStatusMsg({
      type: 'success',
      text: `Slip #${record.slipNo} (${record.customerName} · ${record.milkType} · ${formatNumber(record.litre)} L · Net ${formatCurrency(record.netAmount)}) सेव हो गई।`,
    });
    resetForm(updatedEntries);
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const record = buildEntryRecord();
    if (!record) return;

    // Duplicate Record Prevention check for new entries
    if (!editingId) {
      const duplicate = entries.find(
        (item) =>
          item.date === record.date &&
          item.session === record.session &&
          item.customerCode.toLowerCase() === record.customerCode.toLowerCase() &&
          item.milkType === record.milkType
      );
      if (duplicate) {
        setDuplicateWarningEntry(record);
        return;
      }
    }

    await commitSave(record);
  };

  const handleDuplicateSlip = () => {
    if (editingId) {
      const selected = entries.find((e) => e.id === editingId);
      if (selected) {
        setPrintPreviewEntry({ entry: selected, duplicate: true });
        return;
      }
    }
    const daySessionEntries = entries.filter((e) => e.date === date && e.session === session);
    const target = daySessionEntries[0] ?? entries[0];
    if (!target) {
      setStatusMsg({ type: 'error', text: 'Duplicate Slip के लिए पहले कोई एंट्री चुनें।' });
      return;
    }
    setPrintPreviewEntry({ entry: target, duplicate: true });
  };

  const handleCloneAsNewEntry = (source: MilkEntry) => {
    setEditingId(null);
    setSlipNo(getNextSlipNo(entries));
    setDate(getTodayISO());
    setSession(source.session);
    setPartyType(source.partyType);
    setCustomerCode(source.customerCode);
    setCustomerName(source.customerName);
    setCity(source.city);
    setMilkType(source.milkType);
    setLitre(String(source.litre));
    setFat(source.fat ? String(source.fat) : '');
    setClr(source.clr ? String(source.clr) : '');
    setSnf(source.snf ? String(source.snf) : '');
    setSnfManuallyEdited(true);
    setIsManualRate(source.isManualRate);
    setManualRate(String(source.rate));
    setRateManuallyPreserved(true);
    setCommission(String(source.commission));
    setPrintPreviewEntry(null);
    setStatusMsg({
      type: 'success',
      text: `Slip #${source.slipNo} की कॉपी लोड हो गई। Save दबाकर नई एंट्री सेव करें।`,
    });
  };

  // In-Screen Customer Rate Setup Modal helpers
  const loadTargetRateIntoModal = (code: string) => {
    setRateTargetCode(code);
    setRateModalMsg(null);
    if (isPurchase) {
      const found = purchaseRates.find(
        (r) => r.customerCode.toLowerCase() === code.toLowerCase()
      );
      if (found) {
        setRateField1(String(found.buffaloFatRate));
        setRateField2(String(found.cowFatRate));
        setRateField3(String(found.spClrRate));
        setRateEditingExisting(true);
      } else {
        setRateField1('');
        setRateField2('');
        setRateField3('');
        setRateEditingExisting(false);
      }
    } else {
      const found = saleRates.find(
        (r) => r.partyCode.toLowerCase() === code.toLowerCase()
      );
      if (found) {
        setRateField1(String(found.buffaloSaleRate));
        setRateField2(String(found.cowSaleRate));
        setRateField3(String(found.spSaleRate));
        setRateEditingExisting(true);
      } else {
        setRateField1('');
        setRateField2('');
        setRateField3('');
        setRateEditingExisting(false);
      }
    }
  };

  const openRateModal = () => {
    const initialCode = customerCode || partyDirectory[0]?.code || '';
    loadTargetRateIntoModal(initialCode);
    setRateModalOpen(true);
  };

  const handleSaveCustomerRateModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rateTargetCode) {
      setRateModalMsg('कृपया पहले Customer चुनें।');
      return;
    }
    const v1 = parseFloat(rateField1) || 0;
    const v2 = parseFloat(rateField2) || 0;
    const v3 = parseFloat(rateField3) || 0;

    if (v1 <= 0 && v2 <= 0 && v3 <= 0) {
      setRateModalMsg('कृपया कम से कम एक रेट 0 से अधिक दर्ज करें।');
      return;
    }

    const party = partyDirectory.find((p) => p.code === rateTargetCode);
    const partyName = party?.name ?? rateTargetCode;

    if (isPurchase) {
      await onSavePurchaseRate({
        customerCode: rateTargetCode,
        customerName: partyName,
        buffaloFatRate: round2(v1),
        cowFatRate: round2(v2),
        spClrRate: round2(v3),
        updatedAt: new Date().toISOString(),
      });
    } else {
      await onSaveSaleRate({
        partyCode: rateTargetCode,
        partyName,
        buffaloSaleRate: round2(v1),
        cowSaleRate: round2(v2),
        spSaleRate: round2(v3),
        updatedAt: new Date().toISOString(),
      });
    }

    setRateEditingExisting(true);
    setRateModalMsg(
      `"${partyName}" के रेट सफलतापूर्वक सेव हो गए (केवल नई एंट्री पर लागू होंगे, पुराने रिकॉर्ड नहीं बदलेंगे)।`
    );
  };

  // Tank & Party summaries
  const tankEntries = useMemo(
    () => entries.filter((e) => e.date === date && e.session === session),
    [entries, date, session]
  );
  const tankSummary = useMemo(() => summarizeMilkEntries(tankEntries), [tankEntries]);

  const partyDayEntries = useMemo(() => {
    if (!customerCode.trim()) return [];
    return entries.filter(
      (e) =>
        e.date === date &&
        e.customerCode.toLowerCase() === customerCode.trim().toLowerCase()
    );
  }, [entries, date, customerCode]);
  const partyDaySummary = useMemo(() => summarizeMilkEntries(partyDayEntries), [partyDayEntries]);

  const ledgerRows = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return entries.filter((item) => {
      if (ledgerViewMode === 'date' && item.date !== date) return false;
      if (
        ledgerViewMode === 'customer' &&
        customerCode.trim() &&
        item.customerCode.toLowerCase() !== customerCode.trim().toLowerCase()
      ) {
        return false;
      }
      if (!q) return true;
      return (
        String(item.slipNo).includes(q) ||
        item.customerCode.toLowerCase().includes(q) ||
        item.customerName.toLowerCase().includes(q) ||
        item.milkType.toLowerCase().includes(q) ||
        item.session.toLowerCase().includes(q)
      );
    });
  }, [entries, ledgerViewMode, date, customerCode, ledgerSearch]);

  return (
    <div className="max-w-[1400px] mx-auto space-y-4">
      {/* IN-SCREEN CUSTOMER-WISE RATE SETUP MODAL */}
      {rateModalOpen && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#D1E5DF] rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-6 py-4 bg-[#ECFDF5] border-b border-[#D1E5DF] flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-teal-950">
                  {isPurchase
                    ? 'Customer-Wise Purchase Rate Setup'
                    : 'Customer-Wise Sale Rate Setup'}
                </h2>
                <p className="text-xs text-teal-800 mt-0.5">
                  {isPurchase
                    ? 'हर Customer के लिए Buffalo (प्रति 1 Fat), Cow (प्रति 1 Fat) और SP (प्रति 1 CLR) रेट सेट करें'
                    : 'हर Customer / Trader के लिए Buffalo, Cow और SP Milk का प्रति लीटर Sale Rate सेट करें'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRateModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-600 hover:bg-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              {rateModalMsg && (
                <div className="px-4 py-2.5 rounded-lg text-xs font-medium bg-[#ECFDF5] text-teal-900 border border-[#A7F3D0]">
                  {rateModalMsg}
                </div>
              )}

              <form onSubmit={handleSaveCustomerRateModal} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div className="sm:col-span-2 lg:col-span-4">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Customer Select
                    </label>
                    <select
                      value={rateTargetCode}
                      onChange={(e) => loadTargetRateIntoModal(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg"
                    >
                      <option value="">-- Customer चुनें --</option>
                      {partyDirectory.map((p) => (
                        <option key={`${p.type}-${p.code}`} value={p.code}>
                          {p.code} - {p.name} ({p.type})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isPurchase
                        ? 'Buffalo Milk Rate (₹ / 1 Fat)'
                        : 'Buffalo Sale Rate (₹ / Litre)'}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={rateField1}
                      onChange={(e) => setRateField1(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg font-mono-tabular font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isPurchase
                        ? 'Cow Milk Rate (₹ / 1 Fat)'
                        : 'Cow Sale Rate (₹ / Litre)'}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={rateField2}
                      onChange={(e) => setRateField2(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg font-mono-tabular font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isPurchase
                        ? 'SP Milk Rate (₹ / 1 CLR)'
                        : 'SP Sale Rate (₹ / Litre)'}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={rateField3}
                      onChange={(e) => setRateField3(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg font-mono-tabular font-semibold"
                    />
                  </div>

                  <div className="flex items-end">
                    <button
                      type="submit"
                      className="w-full py-2 px-4 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>{rateEditingExisting ? 'Update Rate' : 'Save Rate'}</span>
                    </button>
                  </div>
                </div>
              </form>

              {/* Saved Customer Rates List */}
              <div className="border border-[#D1E5DF] rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 bg-[#F4F7F6] border-b border-[#D1E5DF] flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">
                    Saved Customer Rates ({isPurchase ? purchaseRates.length : saleRates.length})
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Edit Rate पर क्लिक करके रेट बदलें (पुराने बिल नहीं बदलेंगे)
                  </span>
                </div>
                <div className="overflow-x-auto max-h-60">
                  <table className="w-full text-xs">
                    <thead className="bg-[#ECFDF5] text-teal-950">
                      <tr>
                        <th className="text-left px-3 py-2">Code</th>
                        <th className="text-left px-3 py-2">Name</th>
                        <th className="text-right px-3 py-2">
                          {isPurchase ? 'Buffalo (₹/Fat)' : 'Buffalo (₹/L)'}
                        </th>
                        <th className="text-right px-3 py-2">
                          {isPurchase ? 'Cow (₹/Fat)' : 'Cow (₹/L)'}
                        </th>
                        <th className="text-right px-3 py-2">
                          {isPurchase ? 'SP (₹/CLR)' : 'SP (₹/L)'}
                        </th>
                        <th className="text-right px-3 py-2">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDF3F1]">
                      {isPurchase ? (
                        purchaseRates.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                              अभी कोई Customer Rate सेव नहीं है।
                            </td>
                          </tr>
                        ) : (
                          purchaseRates.map((r) => (
                            <tr key={r.customerCode} className="hover:bg-[#F7FBF9]">
                              <td className="px-3 py-2 font-mono-tabular font-semibold text-teal-800">
                                {r.customerCode}
                              </td>
                              <td className="px-3 py-2 font-medium">{r.customerName}</td>
                              <td className="px-3 py-2 text-right font-mono-tabular">
                                ₹{formatNumber(r.buffaloFatRate)}
                              </td>
                              <td className="px-3 py-2 text-right font-mono-tabular">
                                ₹{formatNumber(r.cowFatRate)}
                              </td>
                              <td className="px-3 py-2 text-right font-mono-tabular">
                                ₹{formatNumber(r.spClrRate)}
                              </td>
                              <td className="px-3 py-2 text-right">
                                <button
                                  type="button"
                                  onClick={() => loadTargetRateIntoModal(r.customerCode)}
                                  className="px-2.5 py-1 bg-[#ECFDF5] hover:bg-[#D1FAE5] text-teal-900 rounded font-medium cursor-pointer"
                                >
                                  Edit Rate
                                </button>
                              </td>
                            </tr>
                          ))
                        )
                      ) : saleRates.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                            अभी कोई Sale Rate सेव नहीं है।
                          </td>
                        </tr>
                      ) : (
                        saleRates.map((r) => (
                          <tr key={r.partyCode} className="hover:bg-[#F7FBF9]">
                            <td className="px-3 py-2 font-mono-tabular font-semibold text-teal-800">
                              {r.partyCode}
                            </td>
                            <td className="px-3 py-2 font-medium">{r.partyName}</td>
                            <td className="px-3 py-2 text-right font-mono-tabular">
                              ₹{formatNumber(r.buffaloSaleRate)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono-tabular">
                              ₹{formatNumber(r.cowSaleRate)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono-tabular">
                              ₹{formatNumber(r.spSaleRate)}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <button
                                type="button"
                                onClick={() => loadTargetRateIntoModal(r.partyCode)}
                                className="px-2.5 py-1 bg-[#ECFDF5] hover:bg-[#D1FAE5] text-teal-900 rounded font-medium cursor-pointer"
                              >
                                Edit Rate
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SLIP PRINT PREVIEW MODAL */}
      {printPreviewEntry && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#D1E5DF] rounded-xl w-full max-w-md overflow-hidden shadow-xl">
            <div className="no-print px-5 py-3.5 bg-[#ECFDF5] border-b border-[#D1E5DF] flex items-center justify-between">
              <h3 className="text-sm font-bold text-teal-950">
                {printPreviewEntry.duplicate ? 'Duplicate Slip' : 'Milk Slip'}
              </h3>
              <button
                type="button"
                onClick={() => setPrintPreviewEntry(null)}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Close ✕
              </button>
            </div>

            <div className="p-6 text-sm text-slate-900 space-y-3">
              <div className="text-center border-b border-dashed border-slate-400 pb-3">
                <h2 className="text-base font-bold">{settings.dairyName}</h2>
                <p className="text-xs text-slate-600">
                  {titleText} ({titleHindi})
                </p>
                {printPreviewEntry.duplicate && (
                  <p className="text-xs font-bold tracking-widest text-teal-800 mt-1 border border-teal-700 inline-block px-2 py-0.5 rounded">
                    DUPLICATE SLIP
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-y-1.5 text-xs">
                <div>
                  <span className="text-slate-500">Slip No:</span>{' '}
                  <span className="font-bold font-mono-tabular">#{printPreviewEntry.entry.slipNo}</span>
                </div>
                <div className="text-right">
                  <span className="text-slate-500">Date:</span>{' '}
                  <span className="font-semibold font-mono-tabular">
                    {formatDisplayDate(printPreviewEntry.entry.date)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Session:</span>{' '}
                  <span className="font-semibold">{printPreviewEntry.entry.session}</span>
                </div>
                <div className="text-right">
                  <span className="text-slate-500">Code:</span>{' '}
                  <span className="font-bold font-mono-tabular">{printPreviewEntry.entry.customerCode}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-500">Name:</span>{' '}
                  <span className="font-bold">{printPreviewEntry.entry.customerName}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-500">City:</span>{' '}
                  <span>{printPreviewEntry.entry.city || '-'}</span>
                </div>
              </div>

              <div className="border-t border-b border-dashed border-slate-400 py-2.5 space-y-1.5 font-mono-tabular text-xs">
                <div className="flex justify-between">
                  <span className="font-sans text-slate-600">Milk Type</span>
                  <span className="font-bold font-sans">{printPreviewEntry.entry.milkType}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-slate-600">Litre</span>
                  <span className="font-bold">{formatNumber(printPreviewEntry.entry.litre)} L</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-slate-600">Fat / CLR / SNF</span>
                  <span>
                    {formatNumber(printPreviewEntry.entry.fat)}% / {formatNumber(printPreviewEntry.entry.clr)} /{' '}
                    {formatNumber(printPreviewEntry.entry.snf)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-slate-600">Rate / Litre</span>
                  <span>{formatCurrency(printPreviewEntry.entry.rate)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-slate-600">Amount</span>
                  <span>{formatCurrency(printPreviewEntry.entry.amount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-slate-600">Commission</span>
                  <span>{formatCurrency(printPreviewEntry.entry.commission)}</span>
                </div>
              </div>

              <div className="flex justify-between items-center text-base font-bold text-teal-900 pt-1">
                <span>Net Amount</span>
                <span className="font-mono-tabular">{formatCurrency(printPreviewEntry.entry.netAmount)}</span>
              </div>
            </div>

            <div className="no-print px-5 py-3.5 bg-[#F4F7F6] border-t border-[#D1E5DF] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleCloneAsNewEntry(printPreviewEntry.entry)}
                className="px-3 py-2 text-xs font-medium bg-white hover:bg-slate-100 text-teal-800 border border-[#D1E5DF] rounded-lg cursor-pointer"
              >
                Duplicate Entry
              </button>
              <button
                type="button"
                onClick={() => triggerPlatformPrint(`Milk_Slip_${printPreviewEntry.entry.slipNo}`)}
                className="px-4 py-2 text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Slip</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Screen Bar with In-Screen Rate Setup Button */}
      <div className="no-print bg-white border border-[#D1E5DF] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="px-3 py-1 rounded-md bg-teal-700 text-white text-xs font-bold">
            {isPurchase ? 'PURCHASE' : 'SALE'}
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              {titleText} ({titleHindi})
            </h1>
            <p className="text-xs text-slate-500">
              {settings.dairyName} · Slip #{slipNo} {editingId ? '(Editing Mode)' : '(New Entry)'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Active Selected Customer's Saved Rate Preview */}
          {customerCode && (
            <div className="text-xs text-slate-700 font-mono-tabular">
              {isPurchase ? (
                activeCustomerPurchaseRate ? (
                  <span>
                    Saved Rates ({customerCode}): Buf ₹{formatNumber(activeCustomerPurchaseRate.buffaloFatRate)}/Fat · Cow ₹
                    {formatNumber(activeCustomerPurchaseRate.cowFatRate)}/Fat · SP ₹
                    {formatNumber(activeCustomerPurchaseRate.spClrRate)}/CLR
                  </span>
                ) : (
                  <span className="text-amber-700 font-sans font-medium">
                    इस Customer का Rate सेट नहीं है — Rate Setup से सेट करें
                  </span>
                )
              ) : activeCustomerSaleRate ? (
                <span>
                  Sale Rates ({customerCode}): Buf ₹{formatNumber(activeCustomerSaleRate.buffaloSaleRate)}/L · Cow ₹
                  {formatNumber(activeCustomerSaleRate.cowSaleRate)}/L · SP ₹
                  {formatNumber(activeCustomerSaleRate.spSaleRate)}/L
                </span>
              ) : (
                <span className="text-amber-700 font-sans font-medium">
                  इस Party का Sale Rate सेट नहीं है — Sale Rate Setup से सेट करें
                </span>
              )}
            </div>
          )}

          {/* SUB-VIEW SWITCHER INSIDE MILK PURCHASE */}
          {isPurchase && (
            <div className="inline-flex rounded-lg border border-[#C6DCD5] bg-[#F4F7F6] p-0.5">
              <button
                type="button"
                onClick={() => setPurchaseViewTab('entry')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                  purchaseViewTab === 'entry'
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>Milk Purchase Entry</span>
              </button>
              <button
                type="button"
                onClick={() => setPurchaseViewTab('summary')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                  purchaseViewTab === 'summary'
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>All Customer Purchase Summary</span>
              </button>
            </div>
          )}

          {/* RATE SETUP BUTTON INSIDE MILK PURCHASE / MILK SALE */}
          <button
            type="button"
            onClick={openRateModal}
            className="px-4 py-2 text-xs font-semibold bg-[#ECFDF5] hover:bg-[#D1FAE5] text-teal-900 border border-[#A7F3D0] rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Sliders className="w-4 h-4 text-teal-700" />
            <span>{isPurchase ? 'Rate Setup (Customer Wise)' : 'Sale Rate Setup'}</span>
          </button>
        </div>
      </div>

      {isPurchase && purchaseViewTab === 'summary' ? (
        <AllCustomerPurchaseSummary
          settings={settings}
          customers={customers}
          purchaseRates={purchaseRates}
          purchases={entries}
        />
      ) : (
        <>
          {/* Main Split Workspace */}
          <div className="no-print grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT: Entry Form */}
        <form
          onSubmit={handleSaveSubmit}
          className="xl:col-span-8 bg-white border border-[#D1E5DF] rounded-xl overflow-hidden"
        >
          <div className="px-5 py-3 bg-[#ECFDF5] border-b border-[#D1E5DF] flex items-center justify-between">
            <span className="text-sm font-bold text-teal-950">
              {titleText} Entry Form
            </span>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setStatusMsg(null);
              }}
              className="px-3 py-1 text-xs font-semibold bg-white hover:bg-slate-50 text-teal-800 border border-[#C6DCD5] rounded-md flex items-center gap-1 cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>New Slip</span>
            </button>
          </div>

          <div className="p-5 space-y-4">
            {statusMsg && (
              <div
                className={`px-4 py-2.5 rounded-lg text-sm font-medium border ${
                  statusMsg.type === 'success'
                    ? 'bg-[#ECFDF5] text-teal-900 border-[#A7F3D0]'
                    : 'bg-rose-50 text-rose-800 border-rose-200'
                }`}
              >
                {statusMsg.text}
              </div>
            )}

            {/* Row 1: Date, Session, Customer Select */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Date (दिनांक)
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg focus:outline-none focus:border-teal-700 font-mono-tabular"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Morning / Evening
                </label>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F4F7F6] border border-[#D1E5DF] rounded-lg">
                  {(['Morning', 'Evening'] as SessionType[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSession(s)}
                      className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        session === s
                          ? 'bg-teal-700 text-white'
                          : 'text-slate-700 hover:bg-white'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Customer Select
                </label>
                <select
                  value={customerCode}
                  onChange={(e) => handlePartySelect(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg focus:outline-none focus:border-teal-700"
                >
                  <option value="">-- Customer चुनें --</option>
                  {partyDirectory.map((p) => (
                    <option key={`${p.type}-${p.code}`} value={p.code}>
                      {p.code} - {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Row 2: Customer Code, Customer Name, City */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Customer Code <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={customerCode}
                  onChange={(e) => handlePartyCodeChange(e.target.value)}
                  placeholder="C101"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg focus:outline-none focus:border-teal-700 font-mono-tabular font-semibold"
                />
              </div>

              <div className="sm:col-span-5">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Customer Name <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="ग्राहक का नाम"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg focus:outline-none focus:border-teal-700 font-medium"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  City
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Gundau"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
            </div>

            {/* Row 3: Milk Type */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Milk Type
              </label>
              <div className="grid grid-cols-3 gap-2 p-1 bg-[#F4F7F6] border border-[#D1E5DF] rounded-lg">
                {(['Buffalo Milk', 'Cow Milk', 'SP Milk'] as MilkType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setMilkType(t);
                      setRateManuallyPreserved(false);
                    }}
                    className={`py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                      milkType === t
                        ? 'bg-teal-700 text-white'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {/* Row 4: Litre, Fat, CLR, SNF, Rate */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 p-4 bg-[#FAFCFB] border border-[#D1E5DF] rounded-xl">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Litre <span className="text-rose-600">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={litre}
                  onChange={(e) => setLitre(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-2.5 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg focus:outline-none focus:border-teal-700 font-mono-tabular font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Fat %
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={fat}
                  onChange={(e) => {
                    setFat(e.target.value);
                    setRateManuallyPreserved(false);
                  }}
                  placeholder="0.0"
                  className="w-full px-2.5 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg focus:outline-none focus:border-teal-700 font-mono-tabular font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  CLR
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={clr}
                  onChange={(e) => {
                    setClr(e.target.value);
                    setSnfManuallyEdited(false);
                    setRateManuallyPreserved(false);
                  }}
                  placeholder="0"
                  className="w-full px-2.5 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg focus:outline-none focus:border-teal-700 font-mono-tabular font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  SNF
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={snf}
                  onChange={(e) => {
                    setSnf(e.target.value);
                    setSnfManuallyEdited(true);
                  }}
                  placeholder="0.00"
                  className="w-full px-2.5 py-2 text-sm bg-white border border-[#C6DCD5] rounded-lg focus:outline-none focus:border-teal-700 font-mono-tabular"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Rate (₹/L) {isManualRate ? '(Manual)' : '(Auto)'}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={isManualRate || rateManuallyPreserved ? manualRate : formatNumber(autoCalculatedRate)}
                  readOnly={!isManualRate}
                  onChange={(e) => setManualRate(e.target.value)}
                  className={`w-full px-2.5 py-2 text-sm border rounded-lg font-mono-tabular font-bold ${
                    isManualRate
                      ? 'bg-amber-50 border-amber-400 text-slate-900 focus:outline-none'
                      : 'bg-[#ECFDF5] border-[#A7F3D0] text-teal-950 cursor-not-allowed'
                  }`}
                />
              </div>
            </div>

            {/* Row 5: Amount, Commission, Net Amount */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Amount (Litre × Rate)
                </label>
                <input
                  type="text"
                  readOnly
                  value={formatCurrency(computedAmount)}
                  className="w-full px-3 py-2.5 text-sm bg-[#F4F7F6] border border-[#D1E5DF] text-slate-900 rounded-lg font-mono-tabular font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Commission (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={commission}
                  onChange={(e) => setCommission(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm bg-white border border-[#C6DCD5] rounded-lg focus:outline-none focus:border-teal-700 font-mono-tabular font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Net Amount (Amount + Commission)
                </label>
                <input
                  type="text"
                  readOnly
                  value={formatCurrency(computedNetAmount)}
                  className="w-full px-3 py-2.5 text-sm bg-teal-700 border border-teal-800 text-white rounded-lg font-mono-tabular font-bold"
                />
              </div>
            </div>

            {/* Action Buttons */}
            <div className="pt-2 flex flex-wrap items-center gap-2.5">
              <button
                type="submit"
                className="px-5 py-2.5 text-sm font-semibold bg-teal-700 hover:bg-teal-800 text-white rounded-lg flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{editingId ? 'Update & Save' : 'Save'}</span>
              </button>

              <button
                type="button"
                disabled={!editingId}
                onClick={() => setDeleteConfirmOpen(true)}
                className="px-4 py-2.5 text-sm font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 disabled:opacity-45 disabled:cursor-not-allowed rounded-lg flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete</span>
              </button>

              <button
                type="button"
                onClick={handleDuplicateSlip}
                className="px-4 py-2.5 text-sm font-medium bg-[#ECFDF5] hover:bg-[#D1FAE5] text-teal-900 border border-[#A7F3D0] rounded-lg flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Copy className="w-4 h-4" />
                <span>{isPurchase ? 'Duplicate Slip' : 'Duplicate Entry'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!isManualRate) {
                    setManualRate(String(effectiveRate || ''));
                    setIsManualRate(true);
                  } else {
                    setIsManualRate(false);
                    setRateManuallyPreserved(false);
                  }
                }}
                className={`px-4 py-2.5 text-sm font-semibold border rounded-lg transition-colors cursor-pointer ${
                  isManualRate
                    ? 'bg-amber-500 hover:bg-amber-600 text-white border-amber-600'
                    : 'bg-white hover:bg-slate-50 text-slate-800 border-[#C6DCD5]'
                }`}
              >
                Manual Rate: {isManualRate ? 'ON' : 'OFF'}
              </button>

              <button
                type="button"
                onClick={onExit}
                className="ml-auto px-4 py-2.5 text-sm font-medium bg-[#F4F7F6] hover:bg-slate-200 text-slate-800 border border-[#D1E5DF] rounded-lg flex items-center gap-2 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Exit</span>
              </button>
            </div>
          </div>
        </form>

        {/* RIGHT: Party Slip Details, Buffalo Tank Details, Cow Tank Details, SP Tank Details, Total Litre & Amount */}
        <div className="xl:col-span-4 space-y-3.5">
          {/* Party Slip Details */}
          <div className="bg-white border border-[#D1E5DF] rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 bg-[#ECFDF5] border-b border-[#D1E5DF] flex items-center justify-between">
              <h2 className="text-xs font-bold text-teal-950 uppercase tracking-wide">
                Party Slip Details
              </h2>
              <span className="text-xs font-mono-tabular font-semibold text-teal-700">
                Slip #{slipNo}
              </span>
            </div>
            <div className="p-4 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Party Name:</span>
                <span className="font-semibold text-slate-900">{customerName || '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Code / City:</span>
                <span className="font-mono-tabular text-slate-800">
                  {customerCode || '-'} · {city || '-'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Date Entries ({formatDisplayDate(date)}):</span>
                <span className="font-mono-tabular font-semibold">{partyDaySummary.total.entries}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Party Total Litre:</span>
                <span className="font-mono-tabular font-semibold text-teal-800">
                  {formatNumber(partyDaySummary.total.litre)} L
                </span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-[#EDF3F1]">
                <span className="font-semibold text-slate-700">Party Net Amount:</span>
                <span className="font-mono-tabular font-bold text-teal-900">
                  {formatCurrency(partyDaySummary.total.netAmount)}
                </span>
              </div>
            </div>
          </div>

          {/* Buffalo, Cow, SP Tank Details */}
          <div className="bg-white border border-[#D1E5DF] rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 bg-[#E6F7F2] border-b border-[#D1E5DF] flex items-center justify-between">
              <h2 className="text-xs font-bold text-teal-950 uppercase tracking-wide">
                Tank Details ({session})
              </h2>
              <span className="text-xs font-mono-tabular text-teal-800">
                {formatDisplayDate(date)}
              </span>
            </div>

            <div className="divide-y divide-[#EDF3F1] text-xs">
              <div className="px-4 py-2.5 flex items-center justify-between">
                <div>
                  <p className="font-bold text-slate-900">Buffalo Tank Details</p>
                  <p className="text-slate-500 font-mono-tabular">
                    {tankSummary.buffalo.entries} entries · Avg Fat {formatNumber(tankSummary.buffalo.avgFat)}%
                  </p>
                </div>
                <div className="text-right font-mono-tabular">
                  <p className="font-bold text-teal-900">{formatNumber(tankSummary.buffalo.litre)} L</p>
                  <p className="text-slate-600">{formatCurrency(tankSummary.buffalo.netAmount)}</p>
                </div>
              </div>

              <div className="px-4 py-2.5 flex items-center justify-between">
                <div>
                  <p className="font-bold text-slate-900">Cow Tank Details</p>
                  <p className="text-slate-500 font-mono-tabular">
                    {tankSummary.cow.entries} entries · Avg Fat {formatNumber(tankSummary.cow.avgFat)}%
                  </p>
                </div>
                <div className="text-right font-mono-tabular">
                  <p className="font-bold text-teal-900">{formatNumber(tankSummary.cow.litre)} L</p>
                  <p className="text-slate-600">{formatCurrency(tankSummary.cow.netAmount)}</p>
                </div>
              </div>

              <div className="px-4 py-2.5 flex items-center justify-between">
                <div>
                  <p className="font-bold text-slate-900">SP Tank Details</p>
                  <p className="text-slate-500 font-mono-tabular">
                    {tankSummary.sp.entries} entries · Avg CLR {formatNumber(tankSummary.sp.avgClr)}
                  </p>
                </div>
                <div className="text-right font-mono-tabular">
                  <p className="font-bold text-teal-900">{formatNumber(tankSummary.sp.litre)} L</p>
                  <p className="text-slate-600">{formatCurrency(tankSummary.sp.netAmount)}</p>
                </div>
              </div>
            </div>

            {/* Session Total Litre & Total Amount */}
            <div className="p-4 bg-[#ECFDF5] border-t border-[#D1E5DF] grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-teal-800 block font-semibold">Total Litre ({session})</span>
                <span className="text-lg font-bold text-teal-950 font-mono-tabular">
                  {formatNumber(tankSummary.total.litre)} L
                </span>
              </div>
              <div className="text-right">
                <span className="text-teal-800 block font-semibold">Total Amount ({session})</span>
                <span className="text-lg font-bold text-teal-950 font-mono-tabular">
                  {formatCurrency(tankSummary.total.netAmount)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM: Customer Wise Entry List & Ledger */}
      <div className="no-print bg-white border border-[#D1E5DF] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 bg-[#FAFCFB] border-b border-[#D1E5DF] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-sm font-bold text-slate-900">
              {titleText} Entry List ({ledgerRows.length})
            </h2>
            <div className="flex items-center gap-1 p-0.5 bg-[#E6F7F2] rounded-lg border border-[#C6DCD5]">
              <button
                type="button"
                onClick={() => setLedgerViewMode('date')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  ledgerViewMode === 'date' ? 'bg-teal-700 text-white' : 'text-teal-900'
                }`}
              >
                Selected Date
              </button>
              <button
                type="button"
                onClick={() => setLedgerViewMode('customer')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  ledgerViewMode === 'customer' ? 'bg-teal-700 text-white' : 'text-teal-900'
                }`}
              >
                Customer Wise
              </button>
              <button
                type="button"
                onClick={() => setLedgerViewMode('all')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  ledgerViewMode === 'all' ? 'bg-teal-700 text-white' : 'text-teal-900'
                }`}
              >
                All Entries
              </button>
            </div>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={ledgerSearch}
              onChange={(e) => setLedgerSearch(e.target.value)}
              placeholder="Slip, Code, Name या Milk खोजें..."
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-[#C6DCD5] rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead className="bg-[#ECFDF5] text-xs text-teal-950 border-b border-[#D1E5DF]">
              <tr>
                <th className="text-left px-3 py-2.5 font-semibold">Slip</th>
                <th className="text-left px-3 py-2.5 font-semibold">Date</th>
                <th className="text-left px-3 py-2.5 font-semibold">Session</th>
                <th className="text-left px-3 py-2.5 font-semibold">Code</th>
                <th className="text-left px-3 py-2.5 font-semibold">Customer Name</th>
                <th className="text-left px-3 py-2.5 font-semibold">Milk Type</th>
                <th className="text-right px-3 py-2.5 font-semibold">Litre</th>
                <th className="text-right px-3 py-2.5 font-semibold">Fat</th>
                <th className="text-right px-3 py-2.5 font-semibold">CLR</th>
                <th className="text-right px-3 py-2.5 font-semibold">SNF</th>
                <th className="text-right px-3 py-2.5 font-semibold">Rate</th>
                <th className="text-right px-3 py-2.5 font-semibold">Amount</th>
                <th className="text-right px-3 py-2.5 font-semibold">Comm.</th>
                <th className="text-right px-3 py-2.5 font-semibold">Net Amount</th>
                <th className="text-right px-3 py-2.5 font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF3F1]">
              {ledgerRows.length === 0 ? (
                <tr>
                  <td colSpan={15} className="px-4 py-8 text-center text-slate-500">
                    कोई एंट्री नहीं मिली। ऊपर फॉर्म से नई {titleText} एंट्री सेव करें।
                  </td>
                </tr>
              ) : (
                ledgerRows.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => loadEntryIntoForm(row)}
                    className={`cursor-pointer hover:bg-[#F7FBF9] transition-colors ${
                      editingId === row.id ? 'bg-[#ECFDF5]' : ''
                    }`}
                  >
                    <td className="px-3 py-2 font-mono-tabular font-semibold text-teal-800">
                      #{row.slipNo}
                    </td>
                    <td className="px-3 py-2 font-mono-tabular text-slate-700 whitespace-nowrap">
                      {formatDisplayDate(row.date)}
                    </td>
                    <td className="px-3 py-2 text-slate-700">{row.session}</td>
                    <td className="px-3 py-2 font-mono-tabular font-medium">{row.customerCode}</td>
                    <td className="px-3 py-2 font-medium text-slate-900">{row.customerName}</td>
                    <td className="px-3 py-2 font-medium text-teal-800 whitespace-nowrap">{row.milkType}</td>
                    <td className="px-3 py-2 text-right font-mono-tabular">{formatNumber(row.litre)}</td>
                    <td className="px-3 py-2 text-right font-mono-tabular">{formatNumber(row.fat, 1)}</td>
                    <td className="px-3 py-2 text-right font-mono-tabular">{formatNumber(row.clr, 1)}</td>
                    <td className="px-3 py-2 text-right font-mono-tabular">{formatNumber(row.snf)}</td>
                    <td className="px-3 py-2 text-right font-mono-tabular">{formatNumber(row.rate)}</td>
                    <td className="px-3 py-2 text-right font-mono-tabular">{formatCurrency(row.amount)}</td>
                    <td className="px-3 py-2 text-right font-mono-tabular">{formatCurrency(row.commission)}</td>
                    <td className="px-3 py-2 text-right font-mono-tabular font-bold text-slate-900">
                      {formatCurrency(row.netAmount)}
                    </td>
                    <td
                      className="px-3 py-2 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => loadEntryIntoForm(row)}
                        className="p-1.5 text-teal-700 hover:bg-[#ECFDF5] rounded mr-1 cursor-pointer"
                        title="Edit"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrintPreviewEntry({ entry: row, duplicate: false })}
                        className="p-1.5 text-slate-700 hover:bg-slate-100 rounded cursor-pointer"
                        title="Print Slip"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={deleteConfirmOpen}
        title="एंट्री डिलीट करें?"
        message={`क्या आप वाकई Slip #${slipNo} (${customerName}) को स्थायी रूप से हटाना चाहते हैं?`}
        confirmLabel="Delete"
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={async () => {
          if (editingId) {
            await onDeleteEntry(editingId);
            setDeleteConfirmOpen(false);
            resetForm();
            setStatusMsg({ type: 'success', text: `Slip #${slipNo} डिलीट हो गई।` });
          }
        }}
      />

      {/* Duplicate Entry Prevention Warning */}
      <ConfirmDialog
        open={Boolean(duplicateWarningEntry)}
        title="Duplicate Entry चेतावनी"
        message={`${duplicateWarningEntry?.date} (${duplicateWarningEntry?.session}) के लिए ${duplicateWarningEntry?.customerName} की ${duplicateWarningEntry?.milkType} एंट्री पहले से मौजूद है। क्या आप इसे फिर भी सेव करना चाहते हैं?`}
        confirmLabel="फिर भी Save करें"
        cancelLabel="Cancel"
        destructive={false}
        onCancel={() => setDuplicateWarningEntry(null)}
        onConfirm={async () => {
          if (duplicateWarningEntry) {
            const target = duplicateWarningEntry;
            setDuplicateWarningEntry(null);
            await commitSave(target);
          }
        }}
      />
    </div>
  );
};
