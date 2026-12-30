import { DEFAULT_FORMAT, formatDate, formatTimezone, inputTypeForMode, instantFromWallClock, matchFormat, matchWallClock, pad, parseInstant, partsFromDate, } from './date-format';
/**
 * Parses a configured surface date, min or max. ISO timestamps with an offset are instants, then the
 * explicit `format` wins, then other ISO values.
 * Values without an offset are wall-clock times in the configured timezone, and time-only values
 * apply to the day of `reference`.
 */
export function parseSurfaceDate(value, options, reference = new Date()) {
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
export function toInputValue(date, mode, timezone) {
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
export function fromInputValue(value, options, reference) {
    const fields = matchWallClock(value);
    if (fields === null || !isValid(fields)) {
        return null;
    }
    const instant = instantFromFields(fields, options.timezone, reference);
    const actual = partsFromDate(instant, options.timezone);
    const exists = Object.keys(fields).every((field) => fields[field] === actual[field]);
    return exists ? instant : null;
}
/** Formats a selection the way the native pickers emit it. */
export function formatSurfaceDate(date, options) {
    return formatDate(date, { format: options.format || DEFAULT_FORMAT, timezone: options.timezone });
}
function isValid(fields) {
    const { year = 2000, month = 1, day = 1, hour = 0, minute = 0, second = 0 } = fields;
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return (Object.keys(fields).length > 0 &&
        year >= 1000 &&
        month >= 1 &&
        month <= 12 &&
        day >= 1 &&
        day <= lastDay &&
        hour <= 23 &&
        minute <= 59 &&
        second <= 59);
}
function instantFromFields(fields, timezone, reference) {
    var _a, _b, _c, _d, _e, _f, _g;
    const hasDate = fields.year !== undefined || fields.month !== undefined || fields.day !== undefined;
    const day = partsFromDate(reference, timezone);
    const parts = {
        year: (_a = fields.year) !== null && _a !== void 0 ? _a : day.year,
        month: (_b = fields.month) !== null && _b !== void 0 ? _b : (hasDate ? 1 : day.month),
        day: (_c = fields.day) !== null && _c !== void 0 ? _c : (hasDate ? 1 : day.day),
        // Date-only values sit at noon so they stay on the same calendar day.
        hour: (_d = fields.hour) !== null && _d !== void 0 ? _d : 12,
        minute: (_e = fields.minute) !== null && _e !== void 0 ? _e : 0,
        second: (_f = fields.second) !== null && _f !== void 0 ? _f : 0,
        millisecond: (_g = fields.millisecond) !== null && _g !== void 0 ? _g : 0,
    };
    return instantFromWallClock(parts, timezone);
}
//# sourceMappingURL=surface-date.js.map