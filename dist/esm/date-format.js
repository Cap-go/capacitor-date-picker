export const DEFAULT_FORMAT = "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'";
/** Stands for an unquoted `L`, a month without padding, in a normalized format. */
const UNPADDED_MONTH = '\uE000';
export function inputTypeForMode(mode) {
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
export function inputValue(options) {
    var _a;
    const date = (_a = parseDate(options.date, options.format, options.mode, options.timezone)) !== null && _a !== void 0 ? _a : new Date();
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
export function minMaxValue(value, mode, format, timezone) {
    if (value === undefined) {
        return '';
    }
    return inputValue({ date: value, mode, format, timezone });
}
export function stepValue(options) {
    const minuteStep = sanitizeStep(options.minuteStep);
    if (minuteStep > 1) {
        return String(minuteStep * 60);
    }
    return '60';
}
/** Reads an HTML input value as wall-clock time in `timezone`, the inverse of `inputValue`. */
export function dateFromInput(value, mode, timezone) {
    if (value.length === 0) {
        return null;
    }
    if (timezone) {
        const fields = matchWallClock(value);
        if (fields === null) {
            return null;
        }
        const today = partsFromDate(new Date(), timezone);
        return instantFromWallClock(Object.assign(Object.assign(Object.assign({}, today), { hour: 12, minute: 0, second: 0, millisecond: 0 }), fields), timezone);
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
function parseDate(value, format, mode, timezone) {
    var _a;
    if (value === undefined || value.length === 0) {
        return null;
    }
    const instant = parseInstant(value);
    if (instant !== null) {
        return instant;
    }
    // Before generic parsing, which reads 03/05/2026 as March 5 whatever the format says.
    const fromFormat = parseByFormat(value, format, timezone);
    if (fromFormat !== null) {
        return fromFormat;
    }
    const native = new Date(value);
    // Without an offset the engine would read the device timezone instead of the configured one.
    const isInstant = !timezone || /(Z|GMT|UTC|[+-]\d{2}:?\d{2})$/i.test(value);
    if (!Number.isNaN(native.getTime()) && isInstant && !isDateOnly(value, mode)) {
        return native;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        const [year, month, day] = value.split('-').map(Number);
        return instantFromWallClock({ year, month, day, hour: 12, minute: 0, second: 0, millisecond: 0 }, timezone);
    }
    if (timezone) {
        const { year, month, day, hour = 0, minute = 0, second = 0, millisecond = 0 } = (_a = matchWallClock(value)) !== null && _a !== void 0 ? _a : {};
        if (year !== undefined && month !== undefined && day !== undefined) {
            return instantFromWallClock({ year, month, day, hour, minute, second, millisecond }, timezone);
        }
    }
    return Number.isNaN(native.getTime()) ? null : native;
}
/**
 * Reads an ISO 8601 timestamp with an offset, or returns null for any other value. Such a value is
 * an instant in every mode, even when the configured format would match its `Z` as literal text.
 * The native parsers follow the same rule.
 */
export function parseInstant(value) {
    const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(?:Z|([+-]\d{2}):?(\d{2})?)$/i.exec(value);
    if (match === null) {
        return null;
    }
    const [, dateTime, hours, minutes = '00'] = match;
    const instant = new Date(`${dateTime}${hours === undefined ? 'Z' : `${hours}:${minutes}`}`);
    return Number.isNaN(instant.getTime()) ? null : instant;
}
function parseByFormat(value, format, timezone) {
    const matched = matchFormat(value, format);
    if (matched === null || !isValid(matched)) {
        return null;
    }
    const hasDate = matched.year !== undefined || matched.month !== undefined || matched.day !== undefined;
    const parts = Object.assign({ year: 1970, month: 1, day: 1, 
        // Some DST changes skip midnight, so a date without an hour sits at noon to stay on its day.
        hour: hasDate ? 12 : 0, minute: 0, second: 0, millisecond: 0 }, matched);
    return instantFromWallClock(parts, formatTimezone(format, timezone));
}
/** Converts wall-clock fields in `timezone` (or the device timezone) to an instant. */
export function instantFromWallClock(parts, timezone) {
    if (!timezone) {
        return new Date(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second, parts.millisecond);
    }
    const wallClock = utcFromParts(parts);
    let instant = wallClock;
    // The second pass corrects the offset when the first guess lands across a DST change.
    for (let pass = 0; pass < 2; pass += 1) {
        instant += wallClock - utcFromParts(partsFromDate(new Date(instant), timezone));
    }
    return new Date(instant);
}
export function utcFromParts(parts) {
    return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second, parts.millisecond);
}
/** Reads the fields named by `format` from `value`, or returns null when it does not match. */
export function matchFormat(value, format) {
    const normalized = normalizeFormat(format);
    const tokens = ['yyyy', 'MM', UNPADDED_MONTH, 'dd', 'HH', 'mm', 'ss', 'SSS'];
    let pattern = '^';
    const groups = [];
    const tokenAt = (index) => tokens.find((candidate) => normalized.startsWith(candidate, index));
    let followsDigits = false;
    for (let index = 0; index < normalized.length;) {
        const token = tokenAt(index);
        if (token !== undefined) {
            index += token.length;
            const precedesDigits = tokenAt(index) !== undefined || /\d/.test(normalized.charAt(index));
            if (token === UNPADDED_MONTH) {
                pattern += '(\\d{1,2})';
            }
            else if (followsDigits || precedesDigits) {
                // Without a separator, as in yyyyMMdd, only the padded width tells where a field ends.
                pattern += `(\\d{${token.length}})`;
            }
            else {
                pattern += token === 'SSS' ? '(\\d{1,3})' : '(\\d{1,4})';
            }
            groups.push(token);
            followsDigits = true;
        }
        else {
            pattern += escapeRegExp(normalized[index]);
            followsDigits = /\d/.test(normalized[index]);
            index += 1;
        }
    }
    const match = new RegExp(`${pattern}$`).exec(value);
    if (match === null) {
        return null;
    }
    const parts = {};
    groups.forEach((group, index) => {
        const parsed = Number(match[index + 1]);
        if (group === 'yyyy')
            parts.year = parsed;
        if (group === 'MM' || group === UNPADDED_MONTH)
            parts.month = parsed;
        if (group === 'dd')
            parts.day = parsed;
        if (group === 'HH')
            parts.hour = parsed;
        if (group === 'mm')
            parts.minute = parsed;
        if (group === 'ss')
            parts.second = parsed;
        if (group === 'SSS')
            parts.millisecond = parsed;
    });
    return parts;
}
/** Whether the fields name a real calendar date and time. */
export function isValid(fields) {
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
/** Reads an ISO-like date and/or time without an offset, or returns null when it does not match. */
export function matchWallClock(value) {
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
/**
 * Timezone of the fields written and read with `format`. A full date and time ending in a literal `Z`
 * is a UTC timestamp; every other format holds wall-clock time in `timezone`.
 * The native parsers follow the same rule.
 */
export function formatTimezone(format, timezone) {
    const normalized = normalizeFormat(format);
    const isUtc = normalized.endsWith('Z') &&
        ['yyyy', 'dd', 'HH'].every((token) => normalized.includes(token)) &&
        ['MM', UNPADDED_MONTH].some((token) => normalized.includes(token));
    return isUtc ? 'UTC' : timezone;
}
export function formatDate(date, options) {
    const parts = partsFromDate(date, formatTimezone(options.format, options.timezone));
    const replacements = {
        yyyy: String(parts.year),
        MM: pad(parts.month),
        [UNPADDED_MONTH]: String(parts.month),
        dd: pad(parts.day),
        HH: pad(parts.hour),
        mm: pad(parts.minute),
        ss: pad(parts.second),
        SSS: pad(parts.millisecond, 3),
    };
    return normalizeFormat(options.format).replace(/yyyy|MM|\uE000|dd|HH|mm|ss|SSS/g, (token) => replacements[token]);
}
/** Offset in minutes of a fixed `GMT±HH[:MM]` / `UTC±HH[:MM]` timezone, which `Intl` rejects. */
function fixedOffsetMinutes(timezone) {
    var _a;
    const match = /^(?:GMT|UTC)([+-])(\d{1,2})(?::?([0-5]\d))?$/i.exec(timezone);
    if (match === null || Number(match[2]) > 23) {
        return null;
    }
    const minutes = Number(match[2]) * 60 + Number((_a = match[3]) !== null && _a !== void 0 ? _a : 0);
    return match[1] === '-' ? -minutes : minutes;
}
export function partsFromDate(date, timezone) {
    if (timezone !== undefined && timezone.length > 0) {
        const offset = fixedOffsetMinutes(timezone);
        if (offset !== null) {
            const shifted = new Date(date.getTime() + offset * 60000);
            return {
                year: shifted.getUTCFullYear(),
                month: shifted.getUTCMonth() + 1,
                day: shifted.getUTCDate(),
                hour: shifted.getUTCHours(),
                minute: shifted.getUTCMinutes(),
                second: shifted.getUTCSeconds(),
                millisecond: shifted.getUTCMilliseconds(),
            };
        }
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
            const values = {};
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
        }
        catch (_a) {
            return localParts(date);
        }
    }
    return localParts(date);
}
function localParts(date) {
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
function normalizeFormat(format) {
    return format
        .replace(/'[^']*'|L+/g, (run) => (run === 'LL' ? 'MM' : run === 'L' ? UNPADDED_MONTH : run))
        .replace(/YYYY/g, 'yyyy')
        .replace(/DD/g, 'dd')
        .replace(/Y/g, 'y')
        .replace(/D/g, 'd')
        .replace(/'/g, '');
}
export function sanitizeStep(step) {
    if (step === undefined || !Number.isFinite(step)) {
        return 1;
    }
    return Math.min(60, Math.max(1, Math.round(step)));
}
function isDateOnly(value, mode) {
    return mode === 'date' || /^\d{4}-\d{2}-\d{2}$/.test(value);
}
export function pad(value, length = 2) {
    return String(value).padStart(length, '0');
}
function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
//# sourceMappingURL=date-format.js.map