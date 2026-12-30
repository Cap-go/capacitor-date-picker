import {
  DEFAULT_FORMAT,
  type DateParts,
  formatDate,
  inputTypeForMode,
  matchFormat,
  pad,
  partsFromDate,
} from './date-format';
import type { DatePickerSurfacePickerMode } from './definitions';

interface SurfaceDateOptions {
  format?: string;
  timezone?: string;
}

/**
 * Parses a configured surface date, min or max. The explicit `format` wins, then ISO values.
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

  const formatted = options.format ? matchFormat(value, options.format) : null;
  if (formatted !== null && isValid(formatted)) {
    return instantFromFields(formatted, options.timezone, reference);
  }

  if (/T.*(Z|[+-]\d{2}:?\d{2})$/i.test(value)) {
    const instant = new Date(value);
    return Number.isNaN(instant.getTime()) ? null : instant;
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

/** Reads the value of the HTML input used for `mode`; time-only input keeps the day of `reference`. */
export function fromInputValue(value: string, options: SurfaceDateOptions, reference: Date): Date | null {
  const fields = matchWallClock(value);
  return fields !== null && isValid(fields) ? instantFromFields(fields, options.timezone, reference) : null;
}

/** Formats a selection the way the native pickers emit it. */
export function formatSurfaceDate(date: Date, options: SurfaceDateOptions): string {
  return formatDate(date, { format: options.format || DEFAULT_FORMAT, timezone: options.timezone });
}

function matchWallClock(value: string): Partial<DateParts> | null {
  const match =
    /^(?:(\d{4,})-(\d{2})(?:-(\d{2}))?)?(?:(?:^|T| )(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3})\d*)?)?)?$/.exec(value);
  if (match === null) {
    return null;
  }
  const [, year, month, day, hour, minute, second, fraction] = match;
  const fields: Partial<DateParts> = {};
  if (year !== undefined) {
    fields.year = Number(year);
    fields.month = Number(month);
    fields.day = Number(day ?? 1);
  }
  if (hour !== undefined) {
    fields.hour = Number(hour);
    fields.minute = Number(minute);
    fields.second = Number(second ?? 0);
    fields.millisecond = Number((fraction ?? '0').padEnd(3, '0'));
  }
  return fields;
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

  const wallClock = utcFromParts(parts);
  let instant = wallClock;
  // The second pass corrects the offset when the first guess lands across a DST change.
  for (let pass = 0; pass < 2; pass += 1) {
    instant += wallClock - utcFromParts(partsFromDate(new Date(instant), timezone));
  }
  return new Date(instant);
}

function utcFromParts(parts: DateParts): number {
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second, parts.millisecond);
}
