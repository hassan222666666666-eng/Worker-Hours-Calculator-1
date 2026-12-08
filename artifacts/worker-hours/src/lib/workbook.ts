import * as XLSX from 'xlsx';

export type ImportedWorker = {
  employeeId: string;
  name: string;
  totalHours: number;
  importedDates: string[] | null;
  incompleteDates: string[];
};

function numericCell(value: unknown): number {
  if (typeof value === 'number') return value;
  const raw = String(value ?? '').trim().replace(/[٫،]/g, '.').replace(/,/g, '');
  if (!raw) return 0;
  if (/^\d{1,3}:\d{2}(:\d{2})?$/.test(raw)) {
    const [hours = 0, minutes = 0, seconds = 0] = raw.split(':').map(Number);
    return hours + minutes / 60 + seconds / 3600;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeHeader(value: unknown): string {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[إأآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/[\s_\-ـ()[\]]/g, '');
}

function normalizeDate(value: unknown): string | null {
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }

  const raw = String(value ?? '').trim().replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
  const yearFirst = raw.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (yearFirst) {
    return `${yearFirst[1]}-${String(Number(yearFirst[2])).padStart(2, '0')}-${String(Number(yearFirst[3])).padStart(2, '0')}`;
  }

  const dayFirst = raw.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dayFirst) {
    return `${dayFirst[3]}-${String(Number(dayFirst[2])).padStart(2, '0')}-${String(Number(dayFirst[1])).padStart(2, '0')}`;
  }
  return null;
}

function findDateMarker(row: unknown[]): string | null {
  for (const value of row ?? []) {
    const raw = String(value ?? '').trim().replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
    const marker = raw.match(/(?:التاريخ|date)\s*[:：]\s*(\d{4}[-/.]\d{1,2}[-/.]\d{1,2})/i);
    if (marker) return normalizeDate(marker[1]);
  }
  return null;
}

function hasPunch(value: unknown): boolean {
  const raw = String(value ?? '').trim().replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
  return Boolean(raw) && !/^(0|0:00|00:00|00:00:00|--)$/i.test(raw);
}

export async function importWorkbook(file: File): Promise<ImportedWorker[]> {
  const bytes = await file.arrayBuffer();
  const workbook = XLSX.read(bytes, { type: 'array', cellDates: true });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!firstSheet) throw new Error('لم نعثر على ورقة بيانات في هذا الملف.');
  const grid = XLSX.utils.sheet_to_json<unknown[]>(firstSheet, { header: 1, defval: '', raw: false });
  let headerRow = -1;
  let nameCol = -1;
  let hoursCol = -1;
  let idCol = -1;
  let dateCol = -1;
  let checkInCol = -1;
  let checkOutCol = -1;
  let fallbackHours: number[] = [];

  for (let r = 0; r < Math.min(grid.length, 30); r += 1) {
    const headers = (grid[r] ?? []).map(normalizeHeader);
    const possibleName = headers.findIndex((h) => /^(الاسم|اسمالعامل|اسم|employee|worker|name)/.test(h));
    const possibleId = headers.findIndex((h) => /^(رقمالموظف|معرفالموظف|employeeid|workerid)$/.test(h));
    if (possibleName < 0) continue;

    // Match complete total-hours labels only so a fractional-hours column cannot be selected by mistake.
    const total = headers.findIndex((h) =>
      /^(مجموعالساعات|اجماليالساعات|الساعاتالاجمالية|اجماليساعاتالعمل|ساعاتالعملالاجمالية|الوقتالاجمالي|totalhours|totalworkinghours|sumofhours)$/.test(h),
    );
    if (total < 0) continue;
    headerRow = r;
    nameCol = possibleName;
    hoursCol = total;
    idCol = possibleId;
    dateCol = headers.findIndex((h) => /^(التاريخ|تاريخ|date|workdate|attendancedate)$/.test(h));
    checkInCol = headers.findIndex((h) => /(تسجيلدخول|ساعةالدخول|checkin|clockin)/.test(h));
    checkOutCol = headers.findIndex((h) => /(تسجيلخروج|ساعةالخروج|checkout|clockout)/.test(h));
    break;
  }

  // Some attendance exports omit a grand total; only add columns clearly labelled as worked hours.
  if (headerRow < 0) {
    for (let r = 0; r < Math.min(grid.length, 30); r += 1) {
      const headers = (grid[r] ?? []).map(normalizeHeader);
      const possibleName = headers.findIndex((h) => /^(الاسم|اسمالعامل|اسم|employee|worker|name)/.test(h));
      if (possibleName < 0) continue;
      const possibleId = headers.findIndex((h) => /^(رقمالموظف|معرفالموظف|employeeid|workerid)$/.test(h));
      const columns = headers.map((h, i) => /ساعاتالعمل|اعتيادي\(h\)|regularhours|workhours/.test(h) ? i : -1).filter((i) => i >= 0);
      if (!columns.length) continue;
      headerRow = r;
      nameCol = possibleName;
      idCol = possibleId;
      dateCol = headers.findIndex((h) => /^(التاريخ|تاريخ|date|workdate|attendancedate)$/.test(h));
      checkInCol = headers.findIndex((h) => /(تسجيلدخول|ساعةالدخول|checkin|clockin)/.test(h));
      checkOutCol = headers.findIndex((h) => /(تسجيلخروج|ساعةالخروج|checkout|clockout)/.test(h));
      fallbackHours = columns;
      break;
    }
  }

  if (headerRow < 0) {
    throw new Error('لم يتم العثور على عمود الاسم وإجمالي الساعات. تحقق من عناوين الأعمدة في الملف.');
  }

  const totals = new Map<string, {
    employeeId: string;
    name: string;
    totalHours: number;
    importedDates: Set<string>;
    incompleteDates: Set<string>;
  }>();
  let currentBlockDate: string | null = null;
  let hasDateInformation = dateCol >= 0;
  for (const row of grid.slice(0, headerRow + 1)) {
    const dateMarker = findDateMarker(row ?? []);
    if (dateMarker) {
      currentBlockDate = dateMarker;
      hasDateInformation = true;
    }
  }

  for (const row of grid.slice(headerRow + 1)) {
    const rowDateMarker = findDateMarker(row ?? []);
    if (rowDateMarker) {
      currentBlockDate = rowDateMarker;
      hasDateInformation = true;
      continue;
    }

    const rowText = (row ?? []).map(normalizeHeader);
    if (rowText.some((cell) => /^(الاحصائيات|احصائيات|statistics|statistic|summary)$/.test(cell))) continue;

    const name = String(row?.[nameCol] ?? '').trim();
    const normalizedName = normalizeHeader(name);
    if (
      !name ||
      /^(الاسم|اسمالعامل|اسم|employee|worker|name)/.test(normalizedName) ||
      /^(الاحصائيات|احصائيات|statistics|statistic|summary|total|المجموع|الاجمالي)/.test(normalizedName)
    ) continue;

    const rowEmployeeId = idCol >= 0 ? String(row?.[idCol] ?? '').trim() : '';
    if (!rowEmployeeId && !name) continue;
    const hours = hoursCol >= 0
      ? numericCell(row?.[hoursCol])
      : fallbackHours.reduce((sum, col) => sum + numericCell(row?.[col]), 0);
    if (!Number.isFinite(hours) || hours < 0) continue;

    const checkInValue = String(row?.[checkInCol] ?? '').trim().replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
    const checkOutValue = String(row?.[checkOutCol] ?? '').trim().replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
    const checkIn = checkInCol >= 0 && hasPunch(checkInValue);
    const checkOut = checkOutCol >= 0 && hasPunch(checkOutValue);
    const incompletePunch = hours <= 0 && checkIn && (!checkOut || checkInValue === checkOutValue);
    if (hours <= 0 && !checkIn && !checkOut) continue;

    const employeeId = rowEmployeeId;
    const key = employeeId ? `id:${employeeId}` : `name:${name}`;
    let current = totals.get(key);
    if (!current) {
      current = { employeeId, name, totalHours: 0, importedDates: new Set(), incompleteDates: new Set() };
      totals.set(key, current);
    }

    current.totalHours += hours;
    const date = (dateCol >= 0 ? normalizeDate(row?.[dateCol]) : null) ?? currentBlockDate;
    if (date) hasDateInformation = true;
    if (date && hours > 0) current.importedDates.add(date);
    if (date && incompletePunch) current.incompleteDates.add(date);
  }

  if (!totals.size) throw new Error('تم فتح الملف لكن لم نجد أسماء عمال وساعات أو بصمات قابلة للاستيراد.');

  return Array.from(totals.values(), ({ employeeId, name, totalHours, importedDates, incompleteDates }) => ({
    employeeId,
    name,
    totalHours: Math.round(totalHours * 10_000) / 10_000,
    importedDates: hasDateInformation ? Array.from(importedDates).sort() : null,
    incompleteDates: Array.from(incompleteDates).sort(),
  }));
}
