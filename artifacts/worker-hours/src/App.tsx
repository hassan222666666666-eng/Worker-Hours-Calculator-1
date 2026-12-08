import { useEffect, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { Calculator, Check, CircleHelp, Download, FileSpreadsheet, FileUp, Plus, Trash2, Users, X } from 'lucide-react';
import { MiniCalculator } from './components/MiniCalculator';
import { importWorkbook } from './lib/workbook';
import { calculateFinalPay, decimalHoursToHHMM, durationMinutesExceeded, formatDurationEntry, formatDurationTyping, parseDurationHHMM, payableDays, payableHours } from './lib/payroll';

type Worker = {
  id: string;
  employeeId: string;
  name: string;
  totalHours: number;
  hourlyRate: number;
  bonus: number;
  manualDuration: string;
  importedDates: string[] | null;
  incompleteDates: string[];
};
type SavedState = { rows: Worker[]; fileName: string; selectedWorkerId: string };
const STORAGE_KEY = 'daftar-worker-hours-v1';

function makeWorker(
  name = '',
  totalHours = 0,
  importedDates: string[] | null = null,
  incompleteDates: string[] = [],
  employeeId = '',
): Worker {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    employeeId,
    name,
    totalHours,
    hourlyRate: 0,
    bonus: 0,
    manualDuration: '',
    importedDates,
    incompleteDates,
  };
}

function formatNumber(value: number) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(Number.isFinite(value) ? value : 0);
}

function formatDuration(value: number) {
  const totalMinutes = Math.round(Math.max(0, Number.isFinite(value) ? value : 0) * 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const minuteLabel = minutes === 1 ? 'دقيقة' : minutes === 2 ? 'دقيقتان' : minutes >= 3 && minutes <= 10 ? 'دقائق' : 'دقيقة';
  return `${formatNumber(hours)} ساعة و${formatNumber(minutes)} ${minuteLabel}`;
}

function formatWorkdays(value: number) {
  const count = formatNumber(value);
  if (value === 1) return `${count} يوم واحد`;
  if (value === 2) return `${count} يومان`;
  if (value >= 3 && value <= 10) return `${count} أيام`;
  return `${count} يومًا`;
}

function manualHoursFor(worker: Pick<Worker, 'manualDuration'>) {
  return parseDurationHHMM(worker.manualDuration) ?? 0;
}

function payableHoursFor(worker: Worker) {
  return payableHours({ totalHours: worker.totalHours, manualHours: manualHoursFor(worker) });
}

function payableDaysFor(worker: Worker) {
  return payableDays({
    importedDates: worker.importedDates,
    incompleteDates: worker.incompleteDates,
    manualHours: manualHoursFor(worker),
  });
}

function finalPayFor(worker: Worker) {
  return calculateFinalPay({
    totalHours: worker.totalHours,
    manualHours: manualHoursFor(worker),
    hourlyRate: worker.hourlyRate,
    bonus: worker.bonus,
  });
}

function hasInvalidManualDuration(worker: Pick<Worker, 'manualDuration'>) {
  return durationMinutesExceeded(worker.manualDuration);
}

function isManualDurationReady(worker: Pick<Worker, 'manualDuration'>) {
  return parseDurationHHMM(worker.manualDuration) !== null;
}

function initialSavedState(): SavedState {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as SavedState | null;
    if (parsed && Array.isArray(parsed.rows)) {
      const rows = parsed.rows.map((row) => {
        const stored = row as Worker;
        const legacyManualHours = Math.max(0, Number((stored as Worker & { manualHours?: number }).manualHours) || 0);
        return {
          id: stored.id,
          employeeId: typeof stored.employeeId === 'string' ? stored.employeeId : '',
          name: stored.name ?? '',
          totalHours: Number(stored.totalHours) || 0,
          hourlyRate: Number(stored.hourlyRate) || 0,
          bonus: Number(stored.bonus) || 0,
          manualDuration: typeof stored.manualDuration === 'string'
            ? stored.manualDuration
            : legacyManualHours > 0 ? decimalHoursToHHMM(legacyManualHours) : '',
          importedDates: Array.isArray(stored.importedDates) ? stored.importedDates : null,
          incompleteDates: Array.isArray(stored.incompleteDates) ? stored.incompleteDates : [],
        };
      });
      const storedSelection = typeof parsed.selectedWorkerId === 'string' ? parsed.selectedWorkerId : '';
      const selectedWorkerId = rows.some((row) => row.id === storedSelection)
        ? storedSelection
        : rows.length === 1 ? rows[0].id : '';
      return {
        rows,
        fileName: parsed.fileName ?? '',
        selectedWorkerId,
      };
    }
  } catch { /* Use a clean state if browser storage is unavailable or malformed. */ }
  return { rows: [], fileName: '', selectedWorkerId: '' };
}

function App() {
  const [saved] = useState(initialSavedState);
  const [rows, setRows] = useState<Worker[]>(saved.rows);
  const [fileName, setFileName] = useState(saved.fileName);
  const [selectedWorkerId, setSelectedWorkerId] = useState(saved.selectedWorkerId);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [activeCalculatorFor, setActiveCalculatorFor] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const autoColonWorkerId = useRef<string | null>(null);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ rows, fileName, selectedWorkerId })); } catch { /* Storage may be disabled. */ }
  }, [rows, fileName, selectedWorkerId]);

  const currentWorker = rows.find((row) => row.id === selectedWorkerId) ?? (rows.length === 1 ? rows[0] : undefined);
  const currentWorkerIndex = currentWorker ? rows.findIndex((row) => row.id === currentWorker.id) : -1;
  const visibleRows = currentWorker ? [currentWorker] : [];
  const invalidCurrentDuration = currentWorker ? !isManualDurationReady(currentWorker) : false;
  const totalPayroll = currentWorker && !invalidCurrentDuration ? finalPayFor(currentWorker) : 0;
  const totalHours = currentWorker && !invalidCurrentDuration ? payableHoursFor(currentWorker) : 0;

  function updateRow(id: string, field: 'name' | 'totalHours' | 'hourlyRate' | 'bonus', value: string) {
    setRows((current) => current.map((row) => row.id === id
      ? { ...row, [field]: field === 'name' ? value : value === '' ? 0 : Math.max(0, Number(value) || 0) }
      : row));
  }

  function updateManualDuration(id: string, value: string) {
    setRows((current) => current.map((row) => row.id === id ? { ...row, manualDuration: value } : row));
  }

  function toggleCalculator(workerId: string) {
    setActiveCalculatorFor((current) => current === workerId ? null : workerId);
  }

  function addWorker() {
    const worker = makeWorker();
    setRows((current) => [...current, worker]);
    setSelectedWorkerId(worker.id);
  }

  function removeWorker(id: string) {
    const remaining = rows.filter((row) => row.id !== id);
    setRows(remaining);
    if (selectedWorkerId === id) setSelectedWorkerId(remaining.length === 1 ? remaining[0].id : '');
    setActiveCalculatorFor(null);
  }

  async function handleFile(file?: File) {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const imported = (await importWorkbook(file)).map((worker) =>
        makeWorker(worker.name, worker.totalHours, worker.importedDates, worker.incompleteDates, worker.employeeId),
      );
      setRows(imported);
      setFileName(file.name);
      setSelectedWorkerId(imported.length === 1 ? imported[0].id : '');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'تعذر قراءة الملف. حاول استخدام ملف Excel آخر.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  function clearAll() {
    setRows([]);
    setFileName('');
    setSelectedWorkerId('');
    setError('');
    setActiveCalculatorFor(null);
  }

  function exportExcel() {
    if (!currentWorker || !isManualDurationReady(currentWorker)) return;
    const data = [currentWorker].map((row, i) => ({
      'ت': i + 1,
      'رقم الموظف': row.employeeId,
      'اسم العامل': row.name,
      'ساعات الملف': Number(row.totalHours) || 0,
      'أيام العمل من الملف': row.importedDates === null ? 'غير متاح' : row.importedDates.length,
      'أيام بلا بصمة خروج': row.incompleteDates.length,
      'ساعات اليوم المضافة يدويًا': row.manualDuration || '00:00',
      'أيام العمل بعد الإضافة': payableDaysFor(row) ?? 'غير متاح',
      'إجمالي ساعات الأجر': payableHoursFor(row),
      'أجر الساعة (دينار)': Number(row.hourlyRate) || 0,
      'أجر الساعات (دينار)': payableHoursFor(row) * (Number(row.hourlyRate) || 0),
      'المكافأة (دينار)': Number(row.bonus) || 0,
      'الأجر النهائي (دينار)': finalPayFor(row),
    }));
    const worksheet = XLSX.utils.json_to_sheet(data);
    worksheet['!cols'] = [{ wch: 6 }, { wch: 16 }, { wch: 28 }, { wch: 16 }, { wch: 18 }, { wch: 20 }, { wch: 20 }, { wch: 20 }, { wch: 22 }, { wch: 18 }, { wch: 22 }, { wch: 22 }];
    worksheet['!views'] = [{ rightToLeft: true }];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'أجور العمال');
    XLSX.writeFile(workbook, 'كشف_أجور_العمال.xlsx');
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark"><Calculator size={19} strokeWidth={2.2} /></span>
          <span>حساب ساعات وأجور العمال</span>
        </div>
        <span className="currency-chip">العملة: دينار عراقي</span>
      </header>

      <main className="page">
        <section className="intro">
          <div>
            <div className="eyebrow">دفتر الأجور · IRAQ</div>
            <h1>من ساعات الحضور إلى أجر واضح.</h1>
            <p>استورد ملف الدوام، راجع ساعات كل عامل، واحسب المستحقات بسهولة.</p>
          </div>
          {currentWorker && !invalidCurrentDuration && (
            <div className="summary-pill">
              <div><small>أجر العامل المحدد</small><strong>{formatNumber(totalPayroll)}</strong></div>
              <span className="currency-chip">د.ع</span>
            </div>
          )}
        </section>

        {error && <div className="notice" role="alert">{error}</div>}

        <section
          className={`upload-card${dragging ? ' dragging' : ''}`}
          onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => { event.preventDefault(); setDragging(false); void handleFile(event.dataTransfer.files[0]); }}
          aria-label="استيراد ملف Excel"
        >
          <input
            ref={fileRef}
            className="file-input"
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={(event) => void handleFile(event.target.files?.[0])}
          />
          <div className="upload-content">
            <div className="upload-icon">{fileName ? <Check size={22} /> : <FileSpreadsheet size={21} />}</div>
            {fileName ? (
              <>
                <div className="upload-title">تم استيراد الملف <span className="file-name">{fileName}</span></div>
                <div className="upload-sub">تم جمع ساعات كل عامل وأيام الدوام التي ظهرت في الملف · البيانات على هذا الجهاز</div>
                <div className="actions">
                  <button className="btn" type="button" onClick={() => fileRef.current?.click()}><FileUp size={14} /> تغيير الملف</button>
                  <button className="btn subtle" type="button" onClick={clearAll}><X size={14} /> مسح البيانات</button>
                </div>
              </>
            ) : (
              <>
                <div className="upload-title">{busy ? 'جارٍ قراءة الملف…' : 'ابدأ باستيراد كشف الحضور'}</div>
                <div className="upload-sub">ملفات Excel بصيغة .xlsx أو .xls · تبقى بياناتك على جهازك</div>
                <div className="actions">
                  <button className="btn primary" type="button" disabled={busy} onClick={() => fileRef.current?.click()}><FileUp size={15} /> اختيار ملف Excel</button>
                </div>
              </>
            )}
          </div>
        </section>

        {rows.length > 1 && (
          <div className="worker-picker">
            <label htmlFor="worker-picker">اختر العامل الذي تريد حساب أجره</label>
            <select id="worker-picker" value={selectedWorkerId} onChange={(event) => setSelectedWorkerId(event.target.value)}>
              <option value="">اختر عاملًا</option>
              {rows.map((row, index) => (
                <option key={row.id} value={row.id}>
                  {row.name || `عامل ${formatNumber(index + 1)}`}
                  {row.employeeId ? ` · ${row.employeeId}` : ''}
                </option>
              ))}
            </select>
          </div>
        )}

        <section className="table-card">
          <div className="table-head">
            <div className="table-title">حساب ساعات وأجر العامل <span className="count-badge">{formatNumber(rows.length)} في الملف</span></div>
            <button className="btn primary" type="button" onClick={addWorker}><Plus size={15} /> إضافة عامل</button>
          </div>
          {rows.length === 0 ? (
            <div className="empty-table">
              <div>
                <div className="empty-symbol"><Users size={21} /></div>
                <h3>لا يوجد عمال بعد</h3>
                <p>استورد ملف الدوام أو أضف عاملاً يدويًا للبدء بحساب الأجر.</p>
                <button className="btn" type="button" onClick={addWorker}><Plus size={14} /> إضافة أول عامل</button>
              </div>
            </div>
          ) : currentWorker ? (
            <>
              <div className="table-scroll">
                <table>
                  <thead><tr><th>#</th><th>اسم العامل</th><th>ساعات الملف</th><th>ساعات مضافة</th><th>أجر الساعة</th><th>المكافأة</th><th>الأجر النهائي</th><th>حذف</th></tr></thead>
                  <tbody>
                    {visibleRows.map((row) => (
                      <tr key={row.id}>
                        <td className="row-number">1</td>
                        <td><input aria-label="اسم العامل" className="field" type="text" placeholder="اكتب اسم العامل" value={row.name} onChange={(event) => updateRow(row.id, 'name', event.target.value)} /></td>
                        <td>
                          <div className="hours-cell">
                            <input aria-label="ساعات الملف بالعشري" className="field numeric" type="number" lang="en" min="0" step="0.01" value={row.totalHours || ''} placeholder="0" onChange={(event) => updateRow(row.id, 'totalHours', event.target.value)} />
                            <div className="hours-meta">
                              {row.importedDates === null
                                ? <span className="duration-readout">أيام الملف غير متاحة · {formatDuration(row.totalHours)}</span>
                                : <span className="duration-readout">{formatWorkdays(row.importedDates.length)} · {formatDuration(row.totalHours)}</span>}
                              {row.incompleteDates.length > 0 && (
                                <span className="incomplete-note">يوجد يوم بلا ساعات محسوبة؛ أدخل مدته في خانة الساعات المضافة.</span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="manual-entry">
                            <div className="manual-hours-row">
                              <input
                                aria-label="ساعات اليوم الناقص"
                                className="field numeric manual-duration-field"
                                type="text"
                                inputMode="numeric"
                                lang="en"
                                dir="ltr"
                                autoComplete="off"
                                value={row.manualDuration}
                                placeholder="02:30"
                                aria-invalid={hasInvalidManualDuration(row)}
                                onChange={(event) => {
                                  const input = event.currentTarget;
                                  const result = formatDurationTyping(
                                    input.value,
                                    row.manualDuration,
                                    autoColonWorkerId.current === row.id,
                                  );
                                  autoColonWorkerId.current = result.colonWasAutomatic ? row.id : null;
                                  updateManualDuration(row.id, result.value);
                                  requestAnimationFrame(() => {
                                    if (document.activeElement === input) input.setSelectionRange(result.value.length, result.value.length);
                                  });
                                }}
                                onBlur={(event) => {
                                  const value = event.currentTarget.value;
                                  autoColonWorkerId.current = null;
                                  updateManualDuration(row.id, formatDurationEntry(value, true));
                                }}
                              />
                              <button
                                className="calculator-toggle"
                                type="button"
                                aria-label={`فتح الحاسبة للعامل ${row.name || 'المحدد'}`}
                                aria-expanded={activeCalculatorFor === row.id}
                                title="حاسبة عادية"
                                onClick={() => toggleCalculator(row.id)}
                              >
                                <Calculator size={15} />
                              </button>
                            </div>
                            <small className="manual-hint">اختياري · أرقام فقط: 1230 = 12:30، و230 = 2:30</small>
                            {activeCalculatorFor === row.id && (
                              <MiniCalculator
                                onUseResult={(result) => {
                                  updateManualDuration(row.id, decimalHoursToHHMM(result));
                                  setActiveCalculatorFor(null);
                                }}
                              />
                            )}
                            {hasInvalidManualDuration(row) && (
                              <small className="manual-error">الدقائق يجب أن تكون أقل من 60، ولن يُحسب هذا الوقت.</small>
                            )}
                          </div>
                        </td>
                        <td><input aria-label="أجر الساعة" className="field numeric" type="number" lang="en" min="0" step="250" value={row.hourlyRate || ''} placeholder="0" onChange={(event) => updateRow(row.id, 'hourlyRate', event.target.value)} /></td>
                        <td><input aria-label="المكافأة الاختيارية" className="field numeric" type="number" lang="en" min="0" step="1" value={row.bonus || ''} placeholder="0" onChange={(event) => updateRow(row.id, 'bonus', event.target.value)} /></td>
                        <td className="pay-cell">
                          {!isManualDurationReady(row) ? '—' : <>{formatNumber(finalPayFor(row))}<span>د.ع</span></>}
                        </td>
                        <td><button className="btn danger" type="button" aria-label={`حذف ${row.name || 'العامل'}`} onClick={() => removeWorker(row.id)}><Trash2 size={15} /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="table-foot">
                <div className="foot-note">الأجر النهائي = (ساعات الملف + ساعات اليوم المضافة) × أجر الساعة + المكافأة</div>
                <div className="total-box">
                  <span>إجمالي ساعات الأجر <bdi>{invalidCurrentDuration ? 'أدخل الوقت بصيغة صحيحة' : formatDuration(totalHours)}</bdi></span>
                  <strong>{invalidCurrentDuration ? '—' : <>{formatNumber(totalPayroll)} <small>د.ع</small></>}</strong>
                </div>
                <button className="btn" type="button" disabled={!isManualDurationReady(currentWorker)} onClick={exportExcel}><Download size={15} /> تنزيل كشف Excel</button>
              </div>
            </>
          ) : (
            <div className="empty-table select-worker-message">
              <div>
                <div className="empty-symbol"><Users size={21} /></div>
                <h3>اختر عاملًا واحدًا للعرض</h3>
                <p>تم استيراد {formatNumber(rows.length)} عمال. اختر اسمًا من القائمة أعلاه؛ تبقى بيانات الآخرين محفوظة ويمكنك اختيارهم لاحقًا.</p>
              </div>
            </div>
          )}
        </section>
        <div className="workbook-note"><CircleHelp size={13} style={{ verticalAlign: 'middle', marginLeft: 5 }} /> يعرض عاملًا واحدًا للحساب في كل مرة، ويحسب اليوم إذا كان مجموع ساعاته أكبر من صفر.</div>
      </main>
      <footer className="footer">حساب واضح. بيانات تبقى عندك.</footer>
    </div>
  );
}

export default App;
