import type { LearningTrack } from '../../types';
import { IMPORT_SCHEMAS, type ImportColumnSpec, type ImportEntityKey } from './importSchemas';

export interface ParsedRowIssue {
  row: number;
  message: string;
}

export interface ParsedSpreadsheetResult {
  fileName: string;
  totalRows: number;
  validRows: Record<string, unknown>[];
  previewRows: Array<{ rowNumber: number; data: Record<string, unknown>; error?: string }>;
  issues: ParsedRowIssue[];
  matchedHeaders: string[];
  unmatchedHeaders: string[];
}

function normalizeKey(raw: string): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\uFEFF]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/** Converts Excel serial dates, JS Date objects, or string dates cleanly into YYYY-MM-DD. */
function coerceDate(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 20000 && raw < 90000) {
    // Excel serial date (days since 1899-12-30)
    const utcMillis = Math.round((raw - 25569) * 86400 * 1000);
    const d = new Date(utcMillis);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  const s = String(raw).trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const parsed = Date.parse(s);
  if (!Number.isNaN(parsed)) return new Date(parsed).toISOString().slice(0, 10);
  return null;
}

function coerceTime(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number' && raw >= 0 && raw < 1) {
    // Excel fractional day time
    const totalMins = Math.round(raw * 24 * 60);
    const h = Math.floor(totalMins / 60) % 24;
    const m = totalMins % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  const s = String(raw).trim();
  const m24 = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (m24) {
    const h = Math.min(23, Math.max(0, Number(m24[1])));
    const m = Math.min(59, Math.max(0, Number(m24[2])));
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  const m12 = s.match(/^(\d{1,2}):(\d{2})\s*(am|pm)$/i);
  if (m12) {
    let h = Number(m12[1]) % 12;
    if (m12[3].toLowerCase() === 'pm') h += 12;
    return `${String(h).padStart(2, '0')}:${m12[2]}`;
  }
  return null;
}

function coerceBoolean(raw: unknown): boolean | undefined {
  if (raw === null || raw === undefined || raw === '') return undefined;
  if (typeof raw === 'boolean') return raw;
  const s = String(raw).trim().toLowerCase();
  if (['true', 'yes', 'y', '1', 'on'].includes(s)) return true;
  if (['false', 'no', 'n', '0', 'off'].includes(s)) return false;
  return undefined;
}

function coerceNumber(raw: unknown): number | undefined {
  if (raw === null || raw === undefined || raw === '') return undefined;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const cleaned = String(raw).replace(/[$,%\s,]/g, '').trim();
  if (!cleaned) return undefined;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : undefined;
}

function coerceList(raw: unknown): string[] {
  if (raw === null || raw === undefined || raw === '') return [];
  if (Array.isArray(raw)) return raw.map((x) => String(x).trim()).filter(Boolean);
  return String(raw)
    .split(/[;,]/)
    .map((x) => x.trim())
    .filter(Boolean);
}

function coerceEnum(raw: unknown, allowed: string[]): string | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const s = String(raw).trim().toLowerCase();
  // Friendly synonyms
  const synMap: Record<string, string> = {
    done: 'completed',
    finished: 'completed',
    todo: 'to do',
    'to-do': 'to do',
    wip: 'in progress',
    ongoing: 'in progress',
    income: 'revenue',
    cost: 'expense',
    med: 'medium',
    urgent: 'critical',
  };
  const lookup = synMap[s] ?? s;
  const exact = allowed.find((opt) => opt.toLowerCase() === lookup);
  return exact ?? null;
}

function findColumnForHeader(header: string, columns: ImportColumnSpec[]): ImportColumnSpec | null {
  const norm = normalizeKey(header);
  if (!norm) return null;
  for (const col of columns) {
    if (normalizeKey(col.key) === norm || normalizeKey(col.header) === norm) return col;
    if (col.aliases?.some((a) => normalizeKey(a) === norm)) return col;
  }
  return null;
}

function localOffsetDateIso(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function resolveTemplateValue(raw: string | undefined): string {
  if (!raw) return '';
  if (raw === '__TODAY__') return localOffsetDateIso(0);
  if (raw === '__TOMORROW__') return localOffsetDateIso(1);
  return raw;
}

/** Downloads a real 2-sheet Excel (.xlsx) template containing Data examples + Instructions sheet. */
export async function downloadExcelTemplate(entityKey: ImportEntityKey, track: LearningTrack = 'tech'): Promise<void> {
  const XLSX = await import('xlsx');
  const schema = IMPORT_SCHEMAS[entityKey];
  const samples = schema.sampleRows[track] ?? schema.sampleRows.tech;

  const headers = schema.columns.map((c) => c.header);
  const dataAoa: string[][] = [
    headers,
    ...samples.map((row) => schema.columns.map((c) => resolveTemplateValue(row[c.key]))),
  ];

  const dataSheet = XLSX.utils.aoa_to_sheet(dataAoa);
  dataSheet['!cols'] = schema.columns.map((c) => ({
    wch: Math.min(40, Math.max(16, c.header.length + 4, c.example.length + 4)),
  }));

  const instructionAoa: string[][] = [
    ['Column Header', 'Required', 'Format / Allowed Values', 'Instructions', 'Example'],
    ...schema.columns.map((c) => [
      c.header,
      c.required ? 'YES (Required)' : 'Optional',
      c.allowedValues ? c.allowedValues.join(' | ') : c.type === 'date' ? 'YYYY-MM-DD' : c.type === 'boolean' ? 'TRUE / FALSE' : c.type === 'list' ? 'Comma or semicolon separated' : c.type,
      c.instruction,
      c.example,
    ]),
    [],
    ['HOW TO IMPORT:', '1. Fill your rows in the "Data" sheet (you may overwrite or delete the 2 sample rows).', '', '', ''],
    ['', '2. Keep Row 1 column headers intact so AYUOB OS maps every column automatically.', '', '', ''],
    ['', '3. Save as .xlsx or .csv and upload it using the "Import CSV / Excel" button.', '', '', ''],
  ];

  const instSheet = XLSX.utils.aoa_to_sheet(instructionAoa);
  instSheet['!cols'] = [{ wch: 24 }, { wch: 16 }, { wch: 34 }, { wch: 48 }, { wch: 28 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, dataSheet, 'Data');
  XLSX.utils.book_append_sheet(wb, instSheet, 'Instructions');
  XLSX.writeFile(wb, `${schema.filePrefix}.xlsx`);
}

function csvEscape(val: string): string {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** Downloads a clean UTF-8 BOM CSV template ready for Excel, Google Sheets, or any text editor. */
export function downloadCsvTemplate(entityKey: ImportEntityKey, track: LearningTrack = 'tech'): void {
  const schema = IMPORT_SCHEMAS[entityKey];
  const samples = schema.sampleRows[track] ?? schema.sampleRows.tech;

  const lines: string[] = [
    schema.columns.map((c) => csvEscape(c.header)).join(','),
    ...samples.map((row) => schema.columns.map((c) => csvEscape(resolveTemplateValue(row[c.key]))).join(',')),
  ];

  const blob = new Blob([`\uFEFF${lines.join('\r\n')}\r\n`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${schema.filePrefix}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Parses an uploaded .xlsx, .xls, or .csv file into validated API payloads + preview rows. */
export async function parseSpreadsheetFile(file: File, entityKey: ImportEntityKey): Promise<ParsedSpreadsheetResult> {
  const XLSX = await import('xlsx');
  const schema = IMPORT_SCHEMAS[entityKey];

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheetName = workbook.SheetNames.find((n) => n.toLowerCase() === 'data') ?? workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) {
    throw new Error('Could not find a readable worksheet in this file.');
  }

  const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', blankrows: false });
  if (rawMatrix.length < 2) {
    throw new Error('The file must contain a header row and at least one data row.');
  }

  const rawHeaders = (rawMatrix[0] ?? []).map((h) => String(h ?? '').trim());
  const colMap = new Map<number, ImportColumnSpec>();
  const matchedHeaders: string[] = [];
  const unmatchedHeaders: string[] = [];

  rawHeaders.forEach((h, idx) => {
    if (!h) return;
    const spec = findColumnForHeader(h, schema.columns);
    if (spec) {
      colMap.set(idx, spec);
      matchedHeaders.push(spec.header);
    } else {
      unmatchedHeaders.push(h);
    }
  });

  const validRows: Record<string, unknown>[] = [];
  const previewRows: ParsedSpreadsheetResult['previewRows'] = [];
  const issues: ParsedRowIssue[] = [];

  for (let r = 1; r < rawMatrix.length; r += 1) {
    const cells = rawMatrix[r] ?? [];
    const hasAnyValue = cells.some((v) => String(v ?? '').trim() !== '');
    if (!hasAnyValue) continue;

    const rowNumber = r + 1;
    const payload: Record<string, unknown> = {};
    let rowErr: string | undefined;

    for (const [colIdx, spec] of colMap.entries()) {
      const rawVal = cells[colIdx];
      if (rawVal === '' || rawVal === null || rawVal === undefined) continue;

      if (spec.type === 'string') {
        const s = String(rawVal).trim();
        if (s) payload[spec.key] = s;
      } else if (spec.type === 'number') {
        const num = coerceNumber(rawVal);
        if (num === undefined) {
          rowErr = `${spec.header} must be a valid number (got "${String(rawVal)}").`;
          break;
        }
        payload[spec.key] = num;
      } else if (spec.type === 'boolean') {
        const b = coerceBoolean(rawVal);
        if (b !== undefined) payload[spec.key] = b;
      } else if (spec.type === 'date') {
        const iso = coerceDate(rawVal);
        if (!iso) {
          rowErr = `${spec.header} must be a valid date like YYYY-MM-DD (got "${String(rawVal)}").`;
          break;
        }
        payload[spec.key] = iso;
      } else if (spec.type === 'time') {
        const t = coerceTime(rawVal);
        if (t) payload[spec.key] = t;
      } else if (spec.type === 'list') {
        payload[spec.key] = coerceList(rawVal);
      } else if (spec.type === 'enum' && spec.allowedValues) {
        const matched = coerceEnum(rawVal, spec.allowedValues);
        if (!matched) {
          rowErr = `${spec.header} must be one of: ${spec.allowedValues.join(', ')} (got "${String(rawVal)}").`;
          break;
        }
        payload[spec.key] = matched;
      }
    }

    // Check required fields
    if (!rowErr) {
      for (const spec of schema.columns) {
        if (spec.required && (payload[spec.key] === undefined || payload[spec.key] === '' || payload[spec.key] === null)) {
          rowErr = `Missing required field "${spec.header}".`;
          break;
        }
      }
    }

    // Special post-transforms for Calendar (combine start_date + start_time -> start_at / end_at, preserve Reminder & Repeat metadata)
    if (!rowErr && entityKey === 'calendar') {
      const sDate = String(payload.start_date);
      const sTime = typeof payload.start_time === 'string' ? payload.start_time : '09:00';
      const eDate = typeof payload.end_date === 'string' ? payload.end_date : sDate;
      const allDay = payload.all_day === true;
      const startObj = new Date(`${sDate}T${allDay ? '00:00' : sTime}:00`);
      const endObj = typeof payload.end_time === 'string'
        ? new Date(`${eDate}T${allDay ? '23:59' : payload.end_time}:00`)
        : new Date(startObj.getTime() + 60 * 60 * 1000);
      payload.start_at = startObj.toISOString();
      payload.end_at = endObj.toISOString();
      payload.all_day = allDay;

      // Normalize optional Reminder & Repeat fields into structured description lines (parsed by Phone Calendar .ics VALARM & RRULE)
      const extras: string[] = [];
      if (typeof payload.reminder === 'string' && payload.reminder.trim()) {
        const rawRem = payload.reminder.trim();
        if (!/^none$/i.test(rawRem)) {
          if (/^\d+$/.test(rawRem)) {
            const mins = Number(rawRem);
            extras.push(
              mins === 0
                ? 'Reminder: At time of event'
                : mins >= 1440 && mins % 1440 === 0
                  ? `Reminder: ${mins / 1440} day before`
                  : mins >= 60 && mins % 60 === 0
                    ? `Reminder: ${mins / 60} hour before`
                    : `Reminder: ${mins} minutes before`,
            );
          } else {
            extras.push(`Reminder: ${rawRem}`);
          }
        }
      }
      if (typeof payload.repeat === 'string' && payload.repeat.trim()) {
        const rep = payload.repeat.trim().toLowerCase();
        if (rep.includes('daily')) extras.push('Repeat: Daily');
        else if (rep.includes('weekly')) extras.push('Repeat: Weekly');
        else if (rep.includes('monthly')) extras.push('Repeat: Monthly');
      }
      if (extras.length > 0) {
        const baseDesc = typeof payload.description === 'string' ? payload.description.trim() : '';
        payload.description = [baseDesc, extras.join(' · ')].filter(Boolean).join('\n\n');
      }

      delete payload.start_date;
      delete payload.start_time;
      delete payload.end_date;
      delete payload.end_time;
      delete payload.reminder;
      delete payload.repeat;
    }

    // Special post-transforms for Tasks (support Due Time, Reminder, Recurring, Subtasks & automatic Add to Calendar)
    if (!rowErr && entityKey === 'tasks') {
      const extras: string[] = [];
      if (typeof payload.reminder === 'string' && payload.reminder.trim()) {
        const rawRem = payload.reminder.trim();
        if (!/^none$/i.test(rawRem)) {
          if (/^\d+$/.test(rawRem)) {
            const mins = Number(rawRem);
            extras.push(
              mins === 0
                ? 'Reminder: At time of event'
                : mins >= 1440 && mins % 1440 === 0
                  ? `Reminder: ${mins / 1440} day before`
                  : mins >= 60 && mins % 60 === 0
                    ? `Reminder: ${mins / 60} hour before`
                    : `Reminder: ${mins} minutes before`,
            );
          } else {
            extras.push(`Reminder: ${rawRem}`);
          }
        }
      }
      if (typeof payload.recurring === 'string' && payload.recurring.trim()) {
        const rep = payload.recurring.trim().toLowerCase();
        if (rep.includes('daily')) extras.push('Repeat: Daily');
        else if (rep.includes('weekly')) extras.push('Repeat: Weekly');
        else if (rep.includes('monthly')) extras.push('Repeat: Monthly');
      }
      if (extras.length > 0) {
        const baseDesc = typeof payload.description === 'string' ? payload.description.trim() : '';
        payload.description = [baseDesc, extras.join(' · ')].filter(Boolean).join('\n\n');
      }

      if (typeof payload.due_date === 'string' && payload.due_date) {
        payload.start_date = payload.due_date;
        const shouldCal = payload.add_to_calendar === true || (payload.add_to_calendar !== false && typeof payload.due_time === 'string');
        if (shouldCal) {
          const tStr = typeof payload.due_time === 'string' ? payload.due_time : '09:00';
          const estMins = typeof payload.estimated_minutes === 'number' && payload.estimated_minutes > 0 ? payload.estimated_minutes : 60;
          const startObj = new Date(`${payload.due_date}T${tStr}:00`);
          if (!Number.isNaN(startObj.getTime())) {
            payload.calendar_start_at = startObj.toISOString();
            payload.calendar_end_at = new Date(startObj.getTime() + estMins * 60 * 1000).toISOString();
            payload.calendar_all_day = typeof payload.due_time !== 'string';
            payload.add_to_calendar = true;
          }
        }
      }

      if (Array.isArray(payload.subtasks)) {
        payload.subtasks = (payload.subtasks as string[])
          .map((t) => String(t).trim())
          .filter(Boolean)
          .slice(0, 30)
          .map((title) => ({ title: title.slice(0, 200) }));
      }

      delete payload.due_time;
      delete payload.reminder;
      delete payload.recurring;
    }

    if (!rowErr && entityKey === 'achievements' && typeof payload.earned_at === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(payload.earned_at)) {
      payload.earned_at = new Date(`${payload.earned_at}T12:00:00`).toISOString();
    }

    if (!rowErr && entityKey === 'transactions' && typeof payload.currency === 'string') {
      payload.currency = payload.currency.toUpperCase().slice(0, 3);
    }

    if (rowErr) {
      issues.push({ row: rowNumber, message: rowErr });
    } else {
      validRows.push(payload);
    }

    previewRows.push({ rowNumber, data: payload, error: rowErr });
  }

  return {
    fileName: file.name,
    totalRows: previewRows.length,
    validRows,
    previewRows,
    issues,
    matchedHeaders: [...new Set(matchedHeaders)],
    unmatchedHeaders,
  };
}
