export type PayrollInputs = {
  totalHours: number;
  manualHours: number;
  hourlyRate: number;
  bonus: number;
};

export type DayCountInputs = {
  importedDates: string[] | null;
  incompleteDates: string[];
  manualHours: number;
};

function toWesternNumerals(value: string): string {
  return value
    .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
    .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)));
}

function formatDigitsAsTime(digits: string, finalize: boolean): string {
  if (!digits) return '';
  if (digits.length <= 2) return finalize ? `${digits}:00` : digits;
  return `${digits.slice(0, -2)}:${digits.slice(-2)}`;
}

export function formatDurationEntry(value: string, finalize = false): string {
  const normalized = toWesternNumerals(value).trim().replace(/[^\d:.]/g, '');
  if (!normalized) return '';

  const separatorIndex = normalized.search(/[:.]/);
  if (separatorIndex < 0) return formatDigitsAsTime(normalized, finalize);

  const hours = normalized.slice(0, separatorIndex).replace(/\D/g, '');
  const minutes = normalized.slice(separatorIndex + 1).replace(/\D/g, '');
  if (!hours) return minutes ? `0:${minutes}` : '';
  if (!minutes) return finalize ? `${hours}:00` : `${hours}:`;
  if (minutes.length === 1) return finalize ? `${hours}:${minutes.padStart(2, '0')}` : `${hours}:${minutes}`;
  if (minutes.length === 2) return `${hours}:${minutes}`;
  return `${hours}:${minutes}`;
}

export function formatDurationTyping(
  value: string,
  previousValue: string,
  previousColonWasAutomatic: boolean,
): { value: string; colonWasAutomatic: boolean } {
  const appendedDigit = previousColonWasAutomatic
    && value.startsWith(previousValue)
    && value.length === previousValue.length + 1;
  const formatInput = appendedDigit ? value.replace(/[:.]/g, '') : value;
  const formatted = formatDurationEntry(formatInput);
  const colonWasAutomatic = !/[:.]/.test(formatInput) && formatted.includes(':') && value.length >= 3;
  return { value: formatted, colonWasAutomatic };
}

export function durationMinutesExceeded(value: string): boolean {
  const normalized = toWesternNumerals(value).trim().replace(/[^\d:.]/g, '');
  if (!normalized) return false;
  const separatorIndex = normalized.search(/[:.]/);
  const minutes = separatorIndex >= 0
    ? normalized.slice(separatorIndex + 1).replace(/\D/g, '')
    : normalized.replace(/\D/g, '').slice(-2);
  return minutes.length > 0 && Number(minutes) >= 60;
}

export function parseDurationHHMM(value: string): number | null {
  if (!value.trim()) return 0;
  const normalized = formatDurationEntry(value, true);
  const match = normalized.match(/^(\d+):(\d{2})$/);
  if (!match || Number(match[2]) > 59) return null;
  return Number(match[1]) + Number(match[2]) / 60;
}

export function decimalHoursToHHMM(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '';
  const totalMinutes = Math.round(value * 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function payableHours(worker: Pick<PayrollInputs, 'totalHours' | 'manualHours'>): number {
  return Math.max(0, Number(worker.totalHours) || 0) + Math.max(0, Number(worker.manualHours) || 0);
}

export function payableDays(worker: DayCountInputs): number | null {
  if (worker.importedDates === null) return null;
  const dates = new Set(worker.importedDates);
  if (worker.manualHours > 0) {
    if (worker.incompleteDates.length === 0) return dates.size + 1;
    const uncountedMissingDate = [...worker.incompleteDates].reverse().find((date) => !dates.has(date));
    if (uncountedMissingDate) dates.add(uncountedMissingDate);
  }
  return dates.size;
}

export function calculateFinalPay(worker: PayrollInputs): number {
  return payableHours(worker) * (Number(worker.hourlyRate) || 0) + (Number(worker.bonus) || 0);
}
