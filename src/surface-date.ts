import {
  DEFAULT_FORMAT,
  type DateParts,
  formatDate,
  formatTimezone,
  inputTypeForMode,
  instantFromWallClock,
  isValid,
  matchFormat,
  matchWallClock,
  pad,
  parseInstant,
  partsFromDate,
  utcFromParts,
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

const DAY = 86_400_000;

/**
 * Serializes `min` and `max` to the bounds of the HTML input used for `mode`. When clocks go back
 * between them, the wall-clock times of the range do not run from `min` to `max`, so the bounds of a
 * date and time input widen to cover every time in the range. The caller has to compare instants.
 */
export function toInputRange(
  min: Date | null,
  max: Date | null,
  mode: DatePickerSurfacePickerMode,
  timezone?: string,
): { min: string; max: string } {
  const range = { min: toInputValue(min, mode, timezone), max: toInputValue(max, mode, timezone) };
  if (inputTypeForMode(mode) !== 'datetime-local') {
    return range;
  }
  // A clock change only reorders times close to it, so searching one day next to each bound is enough.
  if (min !== null) {
    const rollback = findRollback(min.getTime(), Math.min(min.getTime() + DAY, max?.getTime() ?? Infinity), timezone);
    const first = toInputValue(rollback, mode, timezone);
    if (first !== '' && first < range.min) range.min = first;
  }
  if (max !== null) {
    const rollback = findRollback(Math.max(max.getTime() - DAY, min?.getTime() ?? -Infinity), max.getTime(), timezone);
    const last = toInputValue(rollback && new Date(rollback.getTime() - 1), mode, timezone);
    if (last > range.max) range.max = last;
  }
  return range;
}

/** Offset of the wall clock from UTC at an instant, in milliseconds. */
function offsetAt(time: number, timezone: string | undefined): number {
  return utcFromParts(partsFromDate(new Date(time), timezone)) - time;
}

/** Finds the first instant after clocks go back between two instants. */
function findRollback(from: number, to: number, timezone: string | undefined): Date | null {
  const offset = offsetAt(to, timezone);
  if (from >= to || offsetAt(from, timezone) <= offset) {
    return null;
  }
  let before = from;
  let after = to;
  while (after - before > 1) {
    const middle = Math.floor((before + after) / 2);
    if (offsetAt(middle, timezone) > offset) before = middle;
    else after = middle;
  }
  return new Date(after);
}

/**
 * Reads the value of the HTML input used for `mode`; time-only input keeps the day of `reference`.
 * A time that is repeated when clocks go back resolves to the occurrence with the UTC offset of
 * `reference`, or to another one when `accepts` rejects it. Returns null when no occurrence is
 * accepted, or for a time that a DST change skips in the configured timezone.
 */
export function fromInputValue(
  value: string,
  options: SurfaceDateOptions,
  reference: Date,
  accepts: (instant: Date) => boolean = () => true,
): Date | null {
  const fields = matchWallClock(value);
  if (fields === null || !isValid(fields)) {
    return null;
  }
  const instant = instantFromFields(fields, options.timezone, reference);
  const offset = offsetAt(instant.getTime(), options.timezone);
  // A repeated time matches once with the offset before the clock change and once with the one after.
  const others = [-DAY, DAY].map(
    (distance) => new Date(instant.getTime() + offset - offsetAt(instant.getTime() + distance, options.timezone)),
  );
  const matches = (candidate: Date) => {
    const actual = partsFromDate(candidate, options.timezone);
    return (Object.keys(fields) as (keyof DateParts)[]).every((field) => fields[field] === actual[field]);
  };
  const candidates = [instant, ...others].filter((candidate) => matches(candidate) && accepts(candidate));
  const referenceOffset = offsetAt(reference.getTime(), options.timezone);
  const sameOffset = candidates.find(
    (candidate) => offsetAt(candidate.getTime(), options.timezone) === referenceOffset,
  );
  return sameOffset ?? candidates[0] ?? null;
}

/** Formats a selection the way the native pickers emit it. */
export function formatSurfaceDate(date: Date, options: SurfaceDateOptions): string {
  return formatDate(date, { format: options.format || DEFAULT_FORMAT, timezone: options.timezone });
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
