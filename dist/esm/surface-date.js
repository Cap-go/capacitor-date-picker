import { DEFAULT_FORMAT, formatDate, inputTypeForMode, matchFormat, pad, partsFromDate, } from './date-format';
/**
 * Parses a configured surface date, min or max. The explicit `format` wins, then ISO values.
 * Values without an offset are wall-clock times in the configured timezone, and time-only values
 * apply to the day of `reference`.
 */
export function parseSurfaceDate(value, options, reference = new Date()) {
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
/** Reads the value of the HTML input used for `mode`; time-only input keeps the day of `reference`. */
export function fromInputValue(value, options, reference) {
    const fields = matchWallClock(value);
    return fields !== null && isValid(fields) ? instantFromFields(fields, options.timezone, reference) : null;
}
/** Formats a selection the way the native pickers emit it. */
export function formatSurfaceDate(date, options) {
    return formatDate(date, { format: options.format || DEFAULT_FORMAT, timezone: options.timezone });
}
function matchWallClock(value) {
    const match = /^(?:(\d{4,})-(\d{2})(?:-(\d{2}))?)?(?:(?:^|T| )(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3})\d*)?)?)?$/.exec(value);
    if (match === null) {
        return null;
    }
    const [, year, month, day, hour, minute, second, fraction] = match;
    const fields = {};
    if (year !== undefined) {
        fields.year = Number(year);
        fields.month = Number(month);
        fields.day = Number(day !== null && day !== void 0 ? day : 1);
    }
    if (hour !== undefined) {
        fields.hour = Number(hour);
        fields.minute = Number(minute);
        fields.second = Number(second !== null && second !== void 0 ? second : 0);
        fields.millisecond = Number((fraction !== null && fraction !== void 0 ? fraction : '0').padEnd(3, '0'));
    }
    return fields;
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
    const wallClock = utcFromParts(parts);
    let instant = wallClock;
    // The second pass corrects the offset when the first guess lands across a DST change.
    for (let pass = 0; pass < 2; pass += 1) {
        instant += wallClock - utcFromParts(partsFromDate(new Date(instant), timezone));
    }
    return new Date(instant);
}
function utcFromParts(parts) {
    return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second, parts.millisecond);
}
//# sourceMappingURL=surface-date.js.map