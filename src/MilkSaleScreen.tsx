import React, { useState, useRef } from 'react';
import './MilkSaleScreen.css';

interface SaleEntry {
  srNo: number;
  code: string;
  customerName: string;
  city: string;
  type: 'B' | 'C' | 'SP';
  litre: number;
  fat: number;
  kFat: number;
  lr: number;
  snf: number;
  rate: number;
  amount: number;
}

const INITIAL_ENTRIES: SaleEntry[] = [
  { srNo: 1, code: '6', customerName: 'Maji Pawar', city: 'Gundau', type: 'SP', litre: 475.0, fat: 0.0, kFat: 0.0, lr: 29, snf: 7.8, rate: 72.0, amount: 34200.0 },
  { srNo: 2, code: '43', customerName: 'Devaram Mokhatra', city: 'Gundau', type: 'SP', litre: 241.0, fat: 0.0, kFat: 0.0, lr: 27, snf: 7.4, rate: 70.0, amount: 16870.0 },
  { srNo: 3, code: '6', customerName: 'Maji Pawar', city: 'Gundau', type: 'B', litre: 93.0, fat: 5.5, kFat: 5.12, lr: 28, snf: 8.8, rate: 51.15, amount: 4756.95 },
  { srNo: 4, code: '43', customerName: 'Devaram Mokhatra', city: 'Gundau', type: 'B', litre: 38.0, fat: 5.8, kFat: 2.2, lr: 28, snf: 8.9, rate: 53.94, amount: 2049.72 },
];

export default function MilkSaleScreen({ onExit }: { onExit?: () => void }) {
  const [date, setDate] = useState('2026-12-11');
  const [shift, setShift] = useState<'Morning' | 'Evening'>('Morning');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [commission, setCommission] = useState('');
  const [litreRate, setLitreRate] = useState('');

  const [milkType, setMilkType] = useState<'B' | 'C' | 'SP'>('B');
  const [litre, setLitre] = useState('');
  const [fat, setFat] = useState('');
  const [lr, setLr] = useState('');
  const [snf, setSnf] = useState('');
  const [rate, setRate] = useState('');

  const [entries, setEntries] = useState<SaleEntry[]>(INITIAL_ENTRIES);
  const [selectedRow, setSelectedRow] = useState<number | null>(null);

  const codeRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const litreRef = useRef<HTMLInputElement>(null);
  const fatRef = useRef<HTMLInputElement>(null);
  const lrRef = useRef<HTMLInputElement>(null);
  const snfRef = useRef<HTMLInputElement>(null);
  const rateRef = useRef<HTMLInputElement>(null);

  const numLitre = parseFloat(litre) || 0;
  const numFat = parseFloat(fat) || 0;
  const numRate = parseFloat(rate) || parseFloat(litreRate) || 0;
  const calculatedAmount = +(numLitre * numRate).toFixed(2);
  const calculatedKFat = +((numLitre * numFat) / 100).toFixed(2);

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    nextRef?: React.RefObject<HTMLInputElement | null>,
    isLast?: boolean
  ) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (isLast) {
        handleSave();
      } else if (nextRef?.current) {
        nextRef.current.focus();
      }
    }
  };

  const handleSave = () => {
    if (!code || !name || numLitre <= 0) return;

    const newEntry: SaleEntry = {
      srNo: entries.length + 1,
      code,
      customerName: name,
      city,
      type: milkType,
      litre: numLitre,
      fat: numFat,
      kFat: calculatedKFat,
      lr: parseFloat(lr) || 0,
      snf: parseFloat(snf) || 0,
      rate: numRate,
      amount: calculatedAmount,
    };

    setEntries([...entries, newEntry]);
    setCode('');
    setName('');
    setLitre('');
    setFat('');
    setLr('');
    setSnf('');
    setRate('');
    codeRef.current?.focus();
  };

  const handleDelete = () => {
    if (selectedRow === null) return;
    const updated = entries
      .filter((item) => item.srNo !== selectedRow)
      .map((item, idx) => ({ ...item, srNo: idx + 1 }));
    setEntries(updated);
    setSelectedRow(null);
  };

  const getSummary = (t: 'B' | 'C' | 'SP') => {
    const filtered = entries.filter((e) => e.type === t);
    const totalL = filtered.reduce((acc, cur) => acc + cur.litre, 0);
    const totalKFat = filtered.reduce((acc, cur) => acc + cur.kFat, 0);
    const totalAmt = filtered.reduce((acc, cur) => acc + cur.amount, 0);
    return {
      litre: totalL.toFixed(1),
      kFat: totalKFat.toFixed(2),
      amount: totalAmt.toFixed(2),
      cust: filtered.length,
    };
  };

  const buffSummary = getSummary('B');
  const cowSummary = getSummary('C');
  const spSummary = getSummary('SP');

  const grandLitre = entries.reduce((a, b) => a + b.litre, 0).toFixed(1);
  const grandKFat = entries.reduce((a, b) => a + b.kFat, 0).toFixed(2);
  const grandAmount = entries.reduce((a, b) => a + b.amount, 0).toFixed(2);
  const avgFat = entries.length
    ? (entries.reduce((a, b) => a + b.fat, 0) / entries.length).toFixed(1)
    : '0.0';

  return (
    <div className="bmd-screen">
      <header className="bmd-header">
        <div className="bmd-header-left">
          <div className="bmd-splash-badge">🥛</div>
          <span className="bmd-brand-title">Brahmani Milk Dairy, Gundau</span>
        </div>

        <div className="bmd-header-center">
          <span className="bmd-leaf">🌿</span>
          <div className="bmd-title-pill">Milk Sale</div>
          <span className="bmd-leaf">🌿</span>
        </div>

        <div className="bmd-header-right">
          <span className="bmd-cows">🐄🐄</span>
          <div className="bmd-win-controls">
            <button className="win-btn win-min" title="Minimize">—</button>
            <button className="win-btn win-max" title="Maximize">□</button>
            <button className="win-btn win-close" onClick={onExit} title="Close">✕</button>
          </div>
        </div>
      </header>

      <div className="bmd-upper-grid">
        <section className="bmd-form-card">
          <div className="bmd-form-row">
            <label className="bmd-label">Date:</label>
            <input
              type="date"
              className="bmd-input bmd-date-input"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
            <label className="bmd-check-label">
              <input
                type="checkbox"
                checked={shift === 'Morning'}
                onChange={() => setShift('Morning')}
              />
              Morning
            </label>
            <label className="bmd-check-label">
              <input
                type="checkbox"
                checked={shift === 'Evening'}
                onChange={() => setShift('Evening')}
              />
              Evening
            </label>
          </div>

          <div className="bmd-form-row">
            <label className="bmd-label">Code:</label>
            <input
              ref={codeRef}
              type="text"
              className="bmd-input bmd-code-input"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => handleKeyDown(e, nameRef)}
            />
          </div>

          <div className="bmd-form-row">
            <label className="bmd-label">Name:</label>
            <input
              ref={nameRef}
              type="text"
              className="bmd-input bmd-name-input"
              placeholder="Customer Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => handleKeyDown(e, litreRef)}
            />
          </div>

          <div className="bmd-form-row bmd-compact-row">
            <label className="bmd-label">City:</label>
            <input
              type="text"
              className="bmd-input bmd-city-input"
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
            <span className="bmd-sub-label">Commission</span>
            <input
              type="text"
              className="bmd-input bmd-tiny-input"
              value={commission}
              onChange={(e) => setCommission(e.target.value)}
            />
            <span className="bmd-sub-label">Litre Rate</span>
            <input
              type="text"
              className="bmd-input bmd-tiny-input"
              value={litreRate}
              onChange={(e) => setLitreRate(e.target.value)}
            />
          </div>

          <table className="bmd-entry-strip">
            <thead>
              <tr>
                <th>Type</th>
                <th>Litre</th>
                <th>Fat</th>
                <th>L.R.</th>
                <th>S.N.F.</th>
                <th>Rate</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <select
                    value={milkType}
                    onChange={(e) => setMilkType(e.target.value as 'B' | 'C' | 'SP')}
                  >
                    <option value="B">B</option>
                    <option value="C">C</option>
                    <option value="SP">SP</option>
                  </select>
                </td>
                <td>
                  <input
                    ref={litreRef}
                    type="number"
                    value={litre}
                    onChange={(e) => setLitre(e.target.value)}
                    onKeyDown={(e) => handleKeyDown(e, fatRef)}
                  />
                </td>
                <td>
                  <input
                    ref={fatRef}
                    type="number"
                    value={fat}
                    onChange={(e) => setFat(e.target.value)}
                    onKeyDown={(e) => handleKeyDown(e, lrRef)}
                  />
                </td>
                <td>
                  <input
                    ref={lrRef}
                    type="number"
                    value={lr}
                    onChange={(e) => setLr(e.target.value)}
                    onKeyDown={(e) => handleKeyDown(e, snfRef)}
                  />
                </td>
                <td>
                  <input
                    ref={snfRef}
                    type="number"
                    value={snf}
                    onChange={(e) => setSnf(e.target.value)}
                    onKeyDown={(e) => handleKeyDown(e, rateRef)}
                  />
                </td>
                <td>
                  <input
                    ref={rateRef}
                    type="number"
                    value={rate}
                    onChange={(e) => setRate(e.target.value)}
                    onKeyDown={(e) => handleKeyDown(e, undefined, true)}
                  />
                </td>
                <td className="bmd-amount-cell">
                  {calculatedAmount > 0 ? calculatedAmount.toFixed(2) : ''}
                </td>
              </tr>
            </tbody>
          </table>

          <div className="bmd-btn-row">
            <button className="bmd-action-btn" onClick={handleSave}>Save</button>
            <button className="bmd-action-btn" onClick={handleDelete}>Delete</button>
            <button className="bmd-action-btn" onClick={() => window.print()}>Duplicate Slip</button>
            <button className="bmd-action-btn" onClick={onExit}>Exit</button>
          </div>
        </section>

        <section className="bmd-right-stack">
          <div className="bmd-preview-box">
            <table className="bmd-preview-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Party</th>
                  <th>Litre</th>
                  <th>Fat</th>
                  <th>Rate</th>
                  <th>Amount</th>
                  <th>B/C</th>
                </tr>
              </thead>
              <tbody>
                {[0, 1, 2, 3].map((idx) => {
                  const item = entries[entries.length - 1 - idx];
                  return (
                    <tr key={idx}>
                      <td>{item ? date : '\u00A0'}</td>
                      <td>{item ? item.customerName : ''}</td>
                      <td>{item ? item.litre.toFixed(1) : ''}</td>
                      <td>{item ? item.fat.toFixed(1) : ''}</td>
                      <td>{item ? item.rate.toFixed(2) : ''}</td>
                      <td>{item ? item.amount.toFixed(2) : ''}</td>
                      <td>{item ? item.type : ''}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="bmd-tunk-box">
            <div className="bmd-tunk-header">
              <span>Tunk Detail</span>
              <span>Total Fat : {avgFat}</span>
            </div>
            <table className="bmd-tunk-table">
              <thead>
                <tr>
                  <th></th>
                  <th>Litre</th>
                  <th>K.Fat</th>
                  <th>Amount</th>
                  <th>Cust</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="tunk-label">Buffalow</td>
                  <td>{buffSummary.litre}</td>
                  <td>{buffSummary.kFat}</td>
                  <td>{buffSummary.amount}</td>
                  <td>{buffSummary.cust}</td>
                </tr>
                <tr>
                  <td className="tunk-label">Cow</td>
                  <td>{cowSummary.litre}</td>
                  <td>{cowSummary.kFat}</td>
                  <td>{cowSummary.amount}</td>
                  <td>{cowSummary.cust}</td>
                </tr>
                <tr>
                  <td className="tunk-label">SP</td>
                  <td>{spSummary.litre}</td>
                  <td>{spSummary.kFat}</td>
                  <td>{spSummary.amount}</td>
                  <td>{spSummary.cust}</td>
                </tr>
                <tr className="tunk-total-row">
                  <td>Total :</td>
                  <td>{grandLitre}</td>
                  <td>{grandKFat}</td>
                  <td>{grandAmount}</td>
                  <td>{entries.length}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="bmd-main-table-wrap">
        <table className="bmd-main-table">
          <thead>
            <tr>
              <th>Sr.No.</th>
              <th>Code</th>
              <th>Customer Name</th>
              <th>Litre</th>
              <th>Fat</th>
              <th>K.Fat</th>
              <th>L.R.</th>
              <th>S.N.F.</th>
              <th>Rate</th>
              <th>Amount</th>
              <th>B/C</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((row) => (
              <tr
                key={row.srNo}
                className={selectedRow === row.srNo ? 'bmd-row-selected' : ''}
                onClick={() => setSelectedRow(row.srNo)}
              >
                <td>{row.srNo}</td>
                <td>{row.code}</td>
                <td className="text-left">{row.customerName}</td>
                <td>{row.litre.toFixed(1)}</td>
                <td>{row.fat.toFixed(1)}</td>
                <td>{row.kFat.toFixed(2)}</td>
                <td>{row.lr}</td>
                <td>{row.snf.toFixed(1)}</td>
                <td>{row.rate.toFixed(2)}</td>
                <td>{row.amount.toFixed(2)}</td>
                <td>{row.type}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <footer className="bmd-footer">
        <div className="bmd-red-ribbon">
          <span className="bmd-manual-tag">■ MANUAL RATE</span>
          <span className="bmd-footer-title">Brahmani Milk Dairy, Gundau</span>
          <span className="bmd-footer-spacer"></span>
        </div>
      </footer>
    </div>
  );
}
