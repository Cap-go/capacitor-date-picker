import {
  DEFAULT_FORMAT,
  type DateParts,
  formatDate,
  formatTimezone,
  inputTypeForMode,
  instantFromWallClock,
  matchFormat,
  matchWallClock,
  pad,
  parseInstant,
  partsFromDate,
} from './date-format';
import type { DatePickerSurfacePickerMode } from './definitions';

interface SurfaceDateOptions {
  format?: string;
  timezone?: string;
}

/**
 * Parses a configured surface date, min or max. ISO timestamps with an offset are instants, then the
 * explicit `format` wins, then other ISO values.
 * Values without an offset are wall-clock times in the configured timezone, and time-only values
 * apply to the day of `reference`.
 */
export function parseSurfaceDate(
  value: string | undefined,
  options: SurfaceDateOptions,
  reference: Date = new Date(),
): Date | null {
  if (!value) {
    return null;
  }

  const instant = parseInstant(value);
  if (instant !== null) {
    return instant;
  }

  const formatted = options.format ? matchFormat(value, options.format) : null;
  if (options.format && formatted !== null && isValid(formatted)) {
    return instantFromFields(formatted, formatTimezone(options.format, options.timezone), reference);
  }

  const wallClock = matchWallClock(value);
  if (wallClock !== null) {
    return isValid(wallClock) ? instantFromFields(wallClock, options.timezone, reference) : null;
  }

  const native = new Date(value);
  return Number.isNaN(native.getTime()) ? null : native;
}

/** Serializes an instant to the value expected by the HTML input used for `mode`. */
export function toInputValue(date: Date | null, mode: DatePickerSurfacePickerMode, timezone?: string): string {
  if (date === null) {
    return '';
  }
  const parts = partsFromDate(date, timezone);
  const month = `${pad(parts.year, 4)}-${pad(parts.month)}`;
  const day = `${month}-${pad(parts.day)}`;
  const time = `${pad(parts.hour)}:${pad(parts.minute)}`;
  switch (inputTypeForMode(mode)) {
    case 'time':
      return time;
    case 'month':
      return month;
    case 'date':
      return day;
    default:
      return `${day}T${time}`;
  }
}

/**
 * Reads the value of the HTML input used for `mode`; time-only input keeps the day of `reference`.
 * Returns null for a wall-clock time that a DST change skips in the configured timezone.
 */
export function fromInputValue(value: string, options: SurfaceDateOptions, reference: Date): Date | null {
  const fields = matchWallClock(value);
  if (fields === null || !isValid(fields)) {
    return null;
  }
  const instant = instantFromFields(fields, options.timezone, reference);
  const actual = partsFromDate(instant, options.timezone);
  const exists = (Object.keys(fields) as (keyof DateParts)[]).every((field) => fields[field] === actual[field]);
  return exists ? instant : null;
}

/** Formats a selection the way the native pickers emit it. */
export function formatSurfaceDate(date: Date, options: SurfaceDateOptions): string {
  return formatDate(date, { format: options.format || DEFAULT_FORMAT, timezone: options.timezone });
}

function isValid(fields: Partial<DateParts>): boolean {
  const { year = 2000, month = 1, day = 1, hour = 0, minute = 0, second = 0 } = fields;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return (
    Object.keys(fields).length > 0 &&
    year >= 1000 &&
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= lastDay &&
    hour <= 23 &&
    minute <= 59 &&
    second <= 59
  );
}

function instantFromFields(fields: Partial<DateParts>, timezone: string | undefined, reference: Date): Date {
  const hasDate = fields.year !== undefined || fields.month !== undefined || fields.day !== undefined;
  const day = partsFromDate(reference, timezone);
  const parts: DateParts = {
    year: fields.year ?? day.year,
    month: fields.month ?? (hasDate ? 1 : day.month),
    day: fields.day ?? (hasDate ? 1 : day.day),
    // Date-only values sit at noon so they stay on the same calendar day.
    hour: fields.hour ?? 12,
    minute: fields.minute ?? 0,
    second: fields.second ?? 0,
    millisecond: fields.millisecond ?? 0,
  };

  return instantFromWallClock(parts, timezone);
}
