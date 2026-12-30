import type { DatePickerMode, DatePickerOptions } from './definitions';

export const DEFAULT_FORMAT = "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'";

export interface DateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  millisecond: number;
}

export function inputTypeForMode(mode: DatePickerMode): string {
  if (mode === 'time' || mode === 'countDownTimer') {
    return 'time';
  }
  if (mode === 'yearAndMonth') {
    return 'month';
  }
  if (mode === 'date') {
    return 'date';
  }
  return 'datetime-local';
}

export function inputValue(options: DatePickerOptions & { mode: DatePickerMode; format: string }): string {
  const date = parseDate(options.date, options.format, options.mode) ?? new Date();
  const parts = partsFromDate(date, options.timezone);

  if (options.mode === 'time' || options.mode === 'countDownTimer') {
    return `${pad(parts.hour)}:${pad(parts.minute)}`;
  }
  if (options.mode === 'yearAndMonth') {
    return `${parts.year}-${pad(parts.month)}`;
  }
  if (options.mode === 'date') {
    return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
  }
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`;
}

export function minMaxValue(value: string | undefined, mode: DatePickerMode, format: string): string {
  if (value === undefined) {
    return '';
  }
  return inputValue({ date: value, mode, format });
}

export function stepValue(options: DatePickerOptions): string {
  const minuteStep = sanitizeStep(options.minuteStep);
  if (minuteStep > 1) {
    return String(minuteStep * 60);
  }
  return '60';
}

export function dateFromInput(value: string, mode: DatePickerMode): Date | null {
  if (value.length === 0) {
    return null;
  }
  if (mode === 'time' || mode === 'countDownTimer') {
    const [hour = '0', minute = '0', second = '0'] = value.split(':');
    const date = new Date();
    date.setHours(Number(hour), Number(minute), Number(second), 0);
    return date;
  }
  if (mode === 'yearAndMonth') {
    const [year, month] = value.split('-').map(Number);
    return new Date(year, month - 1, 1, 12, 0, 0, 0);
  }
  if (mode === 'date') {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day, 12, 0, 0, 0);
  }
  return new Date(value);
}

function parseDate(value: string | undefined, format: string, mode: DatePickerMode): Date | null {
  if (value === undefined || value.length === 0) {
    return null;
  }

  const native = new Date(value);
  if (!Number.isNaN(native.getTime()) && !isDateOnly(value, mode)) {
    return native;
  }

  const fromFormat = parseByFormat(value, format);
  if (fromFormat !== null) {
    return fromFormat;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day, 12, 0, 0, 0);
  }

  return Number.isNaN(native.getTime()) ? null : native;
}

function parseByFormat(value: string, format: string): Date | null {
  const matched = matchFormat(value, format);
  if (matched === null) {
    return null;
  }

  const parts: DateParts = { year: 1970, month: 1, day: 1, hour: 0, minute: 0, second: 0, millisecond: 0, ...matched };
  return new Date(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second, parts.millisecond);
}

/** Reads the fields named by `format` from `value`, or returns null when it does not match. */
export function matchFormat(value: string, format: string): Partial<DateParts> | null {
  const normalized = normalizeFormat(format);
  const tokens = ['yyyy', 'MM', 'dd', 'HH', 'mm', 'ss', 'SSS'];
  let pattern = '^';
  const groups: string[] = [];

  for (let index = 0; index < normalized.length; ) {
    const token = tokens.find((candidate) => normalized.startsWith(candidate, index));
    if (token !== undefined) {
      pattern += token === 'SSS' ? '(\\d{1,3})' : '(\\d{1,4})';
      groups.push(token);
      index += token.length;
    } else {
      pattern += escapeRegExp(normalized[index]);
      index += 1;
    }
  }

  const match = new RegExp(`${pattern}$`).exec(value);
  if (match === null) {
    return null;
  }

  const parts: Partial<DateParts> = {};
  groups.forEach((group, index) => {
    const parsed = Number(match[index + 1]);
    if (group === 'yyyy') parts.year = parsed;
    if (group === 'MM') parts.month = parsed;
    if (group === 'dd') parts.day = parsed;
    if (group === 'HH') parts.hour = parsed;
    if (group === 'mm') parts.minute = parsed;
    if (group === 'ss') parts.second = parsed;
    if (group === 'SSS') parts.millisecond = parsed;
  });

  return parts;
}

export function formatDate(date: Date, options: DatePickerOptions & { format: string }): string {
  const parts = partsFromDate(date, options.timezone);
  const replacements: Record<string, string> = {
    yyyy: String(parts.year),
    MM: pad(parts.month),
    dd: pad(parts.day),
    HH: pad(parts.hour),
    mm: pad(parts.minute),
    ss: pad(parts.second),
    SSS: pad(parts.millisecond, 3),
  };

  return normalizeFormat(options.format).replace(/yyyy|MM|dd|HH|mm|ss|SSS/g, (token) => replacements[token]);
}

export function partsFromDate(date: Date, timezone?: string): DateParts {
  if (timezone !== undefined && timezone.length > 0) {
    try {
      const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      });
      const values: Record<string, string> = {};
      formatter.formatToParts(date).forEach((part) => {
        values[part.type] = part.value;
      });
      return {
        year: Number(values.year),
        month: Number(values.month),
        day: Number(values.day),
        // Some engines format midnight as 24 with hour12 disabled.
        hour: Number(values.hour) % 24,
        minute: Number(values.minute),
        second: Number(values.second),
        millisecond: date.getMilliseconds(),
      };
    } catch {
      return localParts(date);
    }
  }

  return localParts(date);
}

function localParts(date: Date): DateParts {
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
    hour: date.getHours(),
    minute: date.getMinutes(),
    second: date.getSeconds(),
    millisecond: date.getMilliseconds(),
  };
}

function normalizeFormat(format: string): string {
  return format.replace(/YYYY/g, 'yyyy').replace(/DD/g, 'dd').replace(/Y/g, 'y').replace(/D/g, 'd').replace(/'/g, '');
}

export function sanitizeStep(step: number | undefined): number {
  if (step === undefined || !Number.isFinite(step)) {
    return 1;
  }
  return Math.min(60, Math.max(1, Math.round(step)));
}

function isDateOnly(value: string, mode: DatePickerMode): boolean {
  return mode === 'date' || /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0');
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
