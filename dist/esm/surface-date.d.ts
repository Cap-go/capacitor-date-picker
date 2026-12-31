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
export declare function parseSurfaceDate(value: string | undefined, options: SurfaceDateOptions, reference?: Date): Date | null;
/** Serializes an instant to the value expected by the HTML input used for `mode`. */
export declare function toInputValue(date: Date | null, mode: DatePickerSurfacePickerMode, timezone?: string): string;
/**
 * Serializes `min` and `max` to the bounds of the HTML input used for `mode`. When clocks go back
 * between them, the wall-clock times of the range do not run from `min` to `max`, so the bounds of a
 * date and time input widen to cover every time in the range. The caller has to compare instants.
 */
export declare function toInputRange(min: Date | null, max: Date | null, mode: DatePickerSurfacePickerMode, timezone?: string): {
    min: string;
    max: string;
};
/**
 * Reads the value of the HTML input used for `mode`; time-only input keeps the day of `reference`.
 * A time that is repeated when clocks go back resolves to the occurrence with the UTC offset of
 * `reference`, or to another one when `accepts` rejects it. Returns null when no occurrence is
 * accepted, or for a time that a DST change skips in the configured timezone.
 */
export declare function fromInputValue(value: string, options: SurfaceDateOptions, reference: Date, accepts?: (instant: Date) => boolean): Date | null;
/** Formats a selection the way the native pickers emit it. */
export declare function formatSurfaceDate(date: Date, options: SurfaceDateOptions): string;
export {};
