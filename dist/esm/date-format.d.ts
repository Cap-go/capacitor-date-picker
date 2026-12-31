import type { DatePickerMode, DatePickerOptions } from './definitions';
export declare const DEFAULT_FORMAT = "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'";
export interface DateParts {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
    second: number;
    millisecond: number;
}
export declare function inputTypeForMode(mode: DatePickerMode): string;
export declare function inputValue(options: DatePickerOptions & {
    mode: DatePickerMode;
    format: string;
}): string;
export declare function minMaxValue(value: string | undefined, mode: DatePickerMode, format: string, timezone?: string): string;
export declare function stepValue(options: DatePickerOptions): string;
/** Reads an HTML input value as wall-clock time in `timezone`, the inverse of `inputValue`. */
export declare function dateFromInput(value: string, mode: DatePickerMode, timezone?: string): Date | null;
/**
 * Reads an ISO 8601 timestamp with an offset, or returns null for any other value. Such a value is
 * an instant in every mode, even when the configured format would match its `Z` as literal text.
 * The native parsers follow the same rule.
 */
export declare function parseInstant(value: string): Date | null;
/** Converts wall-clock fields in `timezone` (or the device timezone) to an instant. */
export declare function instantFromWallClock(parts: DateParts, timezone: string | undefined): Date;
export declare function utcFromParts(parts: DateParts): number;
/** Reads the fields named by `format` from `value`, or returns null when it does not match. */
export declare function matchFormat(value: string, format: string): Partial<DateParts> | null;
/** Whether the fields name a real calendar date and time. */
export declare function isValid(fields: Partial<DateParts>): boolean;
/** Reads an ISO-like date and/or time without an offset, or returns null when it does not match. */
export declare function matchWallClock(value: string): Partial<DateParts> | null;
/**
 * Timezone of the fields written and read with `format`. A full date and time ending in a literal `Z`
 * is a UTC timestamp; every other format holds wall-clock time in `timezone`.
 * The native parsers follow the same rule.
 */
export declare function formatTimezone(format: string, timezone: string | undefined): string | undefined;
export declare function formatDate(date: Date, options: DatePickerOptions & {
    format: string;
}): string;
export declare function partsFromDate(date: Date, timezone?: string): DateParts;
export declare function sanitizeStep(step: number | undefined): number;
export declare function pad(value: number, length?: number): string;
