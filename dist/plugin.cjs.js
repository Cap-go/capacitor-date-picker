'use strict';

var core = require('@capacitor/core');

const DatePicker = core.registerPlugin('DatePicker', {
    web: () => Promise.resolve().then(function () { return web; }).then((m) => new m.DatePickerWeb()),
});

const DEFAULT_FORMAT = "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'";
/** Stands for an unquoted `L`, a month without padding, in a normalized format. */
const UNPADDED_MONTH = '\uE000';
function inputTypeForMode(mode) {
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
function inputValue(options) {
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
function minMaxValue(value, mode, format, timezone) {
    if (value === undefined) {
        return '';
    }
    return inputValue({ date: value, mode, format, timezone });
}
function stepValue(options) {
    const minuteStep = sanitizeStep(options.minuteStep);
    if (minuteStep > 1) {
        return String(minuteStep * 60);
    }
    return '60';
}
/** Reads an HTML input value as wall-clock time in `timezone`, the inverse of `inputValue`. */
function dateFromInput(value, mode, timezone) {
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
function parseInstant(value) {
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
function instantFromWallClock(parts, timezone) {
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
function utcFromParts(parts) {
    return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second, parts.millisecond);
}
/** Reads the fields named by `format` from `value`, or returns null when it does not match. */
function matchFormat(value, format) {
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
/** Reads an ISO-like date and/or time without an offset, or returns null when it does not match. */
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
/**
 * Timezone of the fields written and read with `format`. A full date and time ending in a literal `Z`
 * is a UTC timestamp; every other format holds wall-clock time in `timezone`.
 * The native parsers follow the same rule.
 */
function formatTimezone(format, timezone) {
    const normalized = normalizeFormat(format);
    const isUtc = normalized.endsWith('Z') &&
        ['yyyy', 'dd', 'HH'].every((token) => normalized.includes(token)) &&
        ['MM', UNPADDED_MONTH].some((token) => normalized.includes(token));
    return isUtc ? 'UTC' : timezone;
}
function formatDate(date, options) {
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
function partsFromDate(date, timezone) {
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
function sanitizeStep(step) {
    if (step === undefined || !Number.isFinite(step)) {
        return 1;
    }
    return Math.min(60, Math.max(1, Math.round(step)));
}
function isDateOnly(value, mode) {
    return mode === 'date' || /^\d{4}-\d{2}-\d{2}$/.test(value);
}
function pad(value, length = 2) {
    return String(value).padStart(length, '0');
}
function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Parses a configured surface date, min or max. ISO timestamps with an offset are instants, then the
 * explicit `format` wins, then other ISO values.
 * Values without an offset are wall-clock times in the configured timezone, and time-only values
 * apply to the day of `reference`.
 */
function parseSurfaceDate(value, options, reference = new Date()) {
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
function toInputValue(date, mode, timezone) {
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
const DAY = 86400000;
/**
 * Serializes `min` and `max` to the bounds of the HTML input used for `mode`. When clocks go back
 * between them, the wall-clock times of the range do not run from `min` to `max`, so the bounds of a
 * date and time input widen to cover every time in the range. The caller has to compare instants.
 */
function toInputRange(min, max, mode, timezone) {
    var _a, _b;
    const range = { min: toInputValue(min, mode, timezone), max: toInputValue(max, mode, timezone) };
    if (inputTypeForMode(mode) !== 'datetime-local') {
        return range;
    }
    // A clock change only reorders times close to it, so searching one day next to each bound is enough.
    if (min !== null) {
        const rollback = findRollback(min.getTime(), Math.min(min.getTime() + DAY, (_a = max === null || max === void 0 ? void 0 : max.getTime()) !== null && _a !== void 0 ? _a : Infinity), timezone);
        const first = toInputValue(rollback, mode, timezone);
        if (first !== '' && first < range.min)
            range.min = first;
    }
    if (max !== null) {
        const rollback = findRollback(Math.max(max.getTime() - DAY, (_b = min === null || min === void 0 ? void 0 : min.getTime()) !== null && _b !== void 0 ? _b : -Infinity), max.getTime(), timezone);
        const last = toInputValue(rollback && new Date(rollback.getTime() - 1), mode, timezone);
        if (last > range.max)
            range.max = last;
    }
    return range;
}
/** Offset of the wall clock from UTC at an instant, in milliseconds. */
function offsetAt(time, timezone) {
    return utcFromParts(partsFromDate(new Date(time), timezone)) - time;
}
/** Finds the first instant after clocks go back between two instants. */
function findRollback(from, to, timezone) {
    const offset = offsetAt(to, timezone);
    if (from >= to || offsetAt(from, timezone) <= offset) {
        return null;
    }
    let before = from;
    let after = to;
    while (after - before > 1) {
        const middle = Math.floor((before + after) / 2);
        if (offsetAt(middle, timezone) > offset)
            before = middle;
        else
            after = middle;
    }
    return new Date(after);
}
/**
 * Reads the value of the HTML input used for `mode`; time-only input keeps the day of `reference`.
 * A time that is repeated when clocks go back resolves to the occurrence with the UTC offset of
 * `reference`, or to another one when `accepts` rejects it. Returns null when no occurrence is
 * accepted, or for a time that a DST change skips in the configured timezone.
 */
function fromInputValue(value, options, reference, accepts = () => true) {
    var _a;
    const fields = matchWallClock(value);
    if (fields === null || !isValid(fields)) {
        return null;
    }
    const instant = instantFromFields(fields, options.timezone, reference);
    const offset = offsetAt(instant.getTime(), options.timezone);
    // A repeated time matches once with the offset before the clock change and once with the one after.
    const others = [-DAY, DAY].map((distance) => new Date(instant.getTime() + offset - offsetAt(instant.getTime() + distance, options.timezone)));
    const matches = (candidate) => {
        const actual = partsFromDate(candidate, options.timezone);
        return Object.keys(fields).every((field) => fields[field] === actual[field]);
    };
    const candidates = [instant, ...others].filter((candidate) => matches(candidate) && accepts(candidate));
    const referenceOffset = offsetAt(reference.getTime(), options.timezone);
    const sameOffset = candidates.find((candidate) => offsetAt(candidate.getTime(), options.timezone) === referenceOffset);
    return (_a = sameOffset !== null && sameOffset !== void 0 ? sameOffset : candidates[0]) !== null && _a !== void 0 ? _a : null;
}
/** Formats a selection the way the native pickers emit it. */
function formatSurfaceDate(date, options) {
    return formatDate(date, { format: options.format || DEFAULT_FORMAT, timezone: options.timezone });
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

function serializePickerConfig(config) {
    const payload = {};
    if (config.pickerMode !== undefined)
        payload.mode = config.pickerMode;
    if (config.style !== undefined)
        payload.style = config.style;
    if (config.date !== undefined)
        payload.date = config.date;
    if (config.min !== undefined)
        payload.min = config.min;
    if (config.max !== undefined)
        payload.max = config.max;
    if (config.theme !== undefined)
        payload.theme = config.theme;
    if (config.format !== undefined)
        payload.format = config.format;
    if (config.locale !== undefined)
        payload.locale = config.locale;
    if (config.timezone !== undefined)
        payload.timezone = config.timezone;
    if (config.is24h !== undefined)
        payload.is24h = config.is24h ? 'true' : 'false';
    if (config.minuteStep !== undefined)
        payload.minuteStep = String(config.minuteStep);
    if (config.bgColor !== undefined)
        payload.bgColor = config.bgColor;
    if (config.fontColor !== undefined)
        payload.fontColor = config.fontColor;
    return payload;
}
/** Input values, `min` and `max` share one zero-padded format, so they compare as strings. */
function isInRange({ type, value, min, max }) {
    const afterMin = min === '' || value >= min;
    const beforeMax = max === '' || value <= max;
    // HTML lets a time range cross midnight.
    return type === 'time' && min !== '' && max !== '' && min > max ? afterMin || beforeMax : afterMin && beforeMax;
}
/**
 * Moves an input `min` up to the next minute step, because HTML uses `min` as the step base.
 * A date and time, or a time range that crosses midnight, carries into the next day. Keeps `min`
 * unchanged when no step fits before `max` or before the end of the day of a time-only input.
 */
function alignMinToStep(min, max, minuteStep) {
    const match = /^(?:(\d{4}-\d{2}-\d{2})T)?(\d{2}):(\d{2})$/.exec(min);
    if (match === null)
        return min;
    const [, day, hours, minutes] = match;
    const crossesMidnight = day === undefined && max !== '' && min > max;
    const minute = Math.min(60, Math.ceil(Number(minutes) / minuteStep) * minuteStep);
    const hour = Number(hours) + Math.floor(minute / 60);
    if (hour > 23 && day === undefined)
        return crossesMidnight ? '00:00' : min;
    const time = `${pad(hour % 24)}:${pad(minute % 60)}`;
    const aligned = day === undefined ? time : `${hour > 23 ? nextDay(day) : day}T${time}`;
    return max !== '' && !crossesMidnight && aligned > max ? min : aligned;
}
function nextDay(day) {
    const date = new Date(`${day}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + 1);
    return date.toISOString().slice(0, 10);
}
/**
 * Helper controller for embedding a native iOS `UIDatePicker` / Android `DatePicker`
 * either inside a DOM `<canvas>` with stacked alpha (Mode A, `mode: 'canvas'`)
 * or directly inside an HTML form/container via `same-layer` hosting (Mode B, `mode: 'same-layer'`).
 */
class DatePickerSurface {
    constructor(target, options = {}) {
        var _a, _b, _c, _d, _e;
        this.client = null;
        this.viewController = null;
        this.changeListener = null;
        this.webInput = null;
        this.selection = null;
        this.started = false;
        /** Identifies the current start or stop call, so an outdated startup can tell it was superseded. */
        this.generation = 0;
        this.startPromise = null;
        this.stopPromise = null;
        this.target = target;
        this.options = options;
        this.mode = (_a = options.mode) !== null && _a !== void 0 ? _a : (target instanceof HTMLCanvasElement ? 'canvas' : 'same-layer');
        this.surfaceId = (_b = options.surfaceId) !== null && _b !== void 0 ? _b : `datepicker_${Math.random().toString(36).slice(2, 10)}`;
        this.config = {
            pickerMode: (_c = options.pickerMode) !== null && _c !== void 0 ? _c : 'date',
            style: (_d = options.style) !== null && _d !== void 0 ? _d : (options.pickerMode === 'countDownTimer' ? undefined : 'inline'),
            date: options.date,
            min: options.min,
            max: options.max,
            theme: (_e = options.theme) !== null && _e !== void 0 ? _e : 'light',
            format: options.format,
            locale: options.locale,
            timezone: options.timezone,
            is24h: options.is24h,
            minuteStep: options.minuteStep,
            bgColor: options.bgColor,
            fontColor: options.fontColor,
        };
    }
    /**
     * Starts the embedded native date picker surface (Mode A canvas stream or Mode B inline view),
     * or mounts a web preview fallback when running outside a native runtime.
     */
    async start() {
        if (this.started) {
            await this.startPromise;
            return;
        }
        this.started = true;
        if (!core.Capacitor.isNativePlatform()) {
            this.generation += 1;
            const attempt = this.startWeb(this.generation, this.stopPromise);
            this.startPromise = attempt;
            try {
                await attempt;
            }
            finally {
                if (this.startPromise === attempt) {
                    this.startPromise = null;
                }
            }
            return;
        }
        this.generation += 1;
        const attempt = this.startNative(this.generation, this.stopPromise);
        this.startPromise = attempt;
        try {
            await attempt;
        }
        finally {
            if (this.startPromise === attempt) {
                this.startPromise = null;
            }
        }
    }
    async startWeb(generation, pendingStop) {
        try {
            await pendingStop;
            if (generation !== this.generation)
                return;
            this.startWebFallback();
        }
        catch (error) {
            await this.releaseResources();
            if (generation === this.generation) {
                this.started = false;
            }
            throw error;
        }
    }
    async startNative(generation, pendingStop) {
        try {
            await pendingStop;
            if (generation !== this.generation)
                return;
            await this.createNativeResources(generation);
        }
        catch (error) {
            // Leave nothing behind, so a later start() can retry.
            await this.releaseResources();
            if (generation === this.generation) {
                this.started = false;
            }
            throw error;
        }
    }
    async createNativeResources(generation) {
        var _a, _b;
        if (this.mode === 'canvas' && !(this.target instanceof HTMLCanvasElement)) {
            throw new Error('DatePickerSurface in "canvas" mode requires an HTMLCanvasElement target.');
        }
        this.changeListener = await DatePicker.addListener('datePickerChange', (event) => {
            var _a, _b;
            if (event.surfaceId === this.surfaceId) {
                (_b = (_a = this.options).onChange) === null || _b === void 0 ? void 0 : _b.call(_a, event);
            }
        });
        // Loaded on demand: the module needs browser globals, and importing this package must work during SSR.
        const { NativeSurfaceClient, NativeViewController } = await import('@capgo/capacitor-native-surface');
        // stop() waits for this startup and then releases whatever it created.
        if (generation !== this.generation)
            return;
        const nativeOptions = Object.assign(Object.assign({}, this.options.options), serializePickerConfig(this.config));
        if (this.mode === 'same-layer') {
            this.viewController = new NativeViewController(this.target, {
                surfaceId: this.surfaceId,
                viewType: 'date-picker-view',
                placement: (_a = this.options.placement) !== null && _a !== void 0 ? _a : 'same-layer',
                scrollContainer: this.options.scrollContainer,
                options: nativeOptions,
            });
            await this.viewController.mount();
            return;
        }
        this.client = new NativeSurfaceClient(this.target, Object.assign(Object.assign({}, this.options), { surfaceId: this.surfaceId, producer: 'date-picker', alpha: (_b = this.options.alpha) !== null && _b !== void 0 ? _b : true, options: nativeOptions }));
        await this.client.start();
    }
    /**
     * Stops the surface stream or unmounts the inline native view and cleans up listeners.
     */
    async stop() {
        if (!this.started) {
            await this.stopPromise;
            return;
        }
        this.started = false;
        this.generation += 1;
        const pendingStart = this.startPromise;
        const attempt = (async () => {
            // A startup error is reported by start(); here it only has to settle before the cleanup.
            await (pendingStart === null || pendingStart === void 0 ? void 0 : pendingStart.catch(() => undefined));
            await this.releaseResources();
        })();
        this.stopPromise = attempt;
        try {
            await attempt;
        }
        finally {
            if (this.stopPromise === attempt) {
                this.stopPromise = null;
            }
        }
    }
    async releaseResources() {
        const { changeListener, webInput, viewController, client } = this;
        this.changeListener = null;
        this.webInput = null;
        this.viewController = null;
        this.client = null;
        webInput === null || webInput === void 0 ? void 0 : webInput.remove();
        await (changeListener === null || changeListener === void 0 ? void 0 : changeListener.remove().catch(() => undefined));
        await (viewController === null || viewController === void 0 ? void 0 : viewController.unmount());
        await (client === null || client === void 0 ? void 0 : client.stop());
    }
    /**
     * Programmatically updates the selected date on an active Mode A canvas surface (or web fallback).
     * Rejects when the native picker cannot apply the date.
     */
    async setDate(date) {
        if (this.client) {
            const { result } = await this.client.sendCommand('setDate', { date });
            if ((result === null || result === void 0 ? void 0 : result.ok) === false) {
                throw new Error(typeof result.error === 'string' ? result.error : `Unable to set date: ${date}`);
            }
        }
        this.config.date = date;
        if (this.webInput) {
            this.configureWebInput(this.webInput);
            return;
        }
        if (!core.Capacitor.isNativePlatform()) {
            this.drawWebCanvasFallback();
        }
    }
    /**
     * Updates picker options (mode, style, date, min, max, theme, etc.) on an active Mode A canvas surface.
     */
    async update(config) {
        this.config = Object.assign(Object.assign({}, this.config), config);
        if (this.webInput) {
            this.configureWebInput(this.webInput);
            return;
        }
        if (!core.Capacitor.isNativePlatform()) {
            this.drawWebCanvasFallback();
            return;
        }
        if (this.client) {
            await this.client.sendCommand('update', serializePickerConfig(config));
        }
    }
    /**
     * Shows or hides a Mode B (`same-layer`) inline native view without destroying its state.
     */
    async setVisible(visible) {
        if (this.viewController) {
            await this.viewController.setVisible(visible);
        }
        if (this.webInput) {
            this.webInput.style.display = visible ? '' : 'none';
        }
    }
    /**
     * Synchronizes the Mode B (`same-layer`) native view bounds with the current DOM layout.
     */
    async syncGeometry() {
        if (this.viewController) {
            await this.viewController.syncGeometry();
        }
    }
    /**
     * Forces an immediate offscreen redraw when running in Mode A (`canvas`).
     */
    async redraw() {
        if (!core.Capacitor.isNativePlatform()) {
            this.drawWebCanvasFallback();
            return;
        }
        if (this.client) {
            await this.client.sendCommand('redraw');
        }
    }
    /**
     * Sends a raw command to the active Mode A `date-picker` producer.
     */
    async sendCommand(command, payload) {
        if (!this.client) {
            return { result: {} };
        }
        return this.client.sendCommand(command, payload);
    }
    startWebFallback() {
        if (this.target instanceof HTMLCanvasElement) {
            this.drawWebCanvasFallback();
            return;
        }
        const input = document.createElement('input');
        input.setAttribute('data-capgo-date-picker-surface', this.surfaceId);
        input.style.boxSizing = 'border-box';
        input.style.width = '100%';
        input.style.minHeight = '44px';
        input.style.padding = '10px 12px';
        input.style.font = 'inherit';
        input.style.borderRadius = '8px';
        input.style.border = '1px solid rgba(148, 163, 184, 0.45)';
        this.configureWebInput(input);
        input.addEventListener('change', () => {
            var _a, _b, _c;
            if (!input.value)
                return;
            const current = this.selectedDate();
            const selected = fromInputValue(input.value, this.config, current !== null && current !== void 0 ? current : new Date(), (instant) => this.isInstantInRange(input, instant));
            if (selected === null || !input.checkValidity() || !isInRange(input) || !this.matchesMinuteStep(input)) {
                // Restore last valid value so the visible input stays within min/max/minuteStep bounds.
                input.value = current ? toInputValue(current, (_a = this.config.pickerMode) !== null && _a !== void 0 ? _a : 'date', this.config.timezone) : '';
                return;
            }
            this.config.date = selected.toISOString();
            this.selection = { source: this.config.date, date: selected };
            (_c = (_b = this.options).onChange) === null || _c === void 0 ? void 0 : _c.call(_b, {
                surfaceId: this.surfaceId,
                value: formatSurfaceDate(selected, this.config),
                timestamp: selected.getTime(),
            });
        });
        this.target.appendChild(input);
        this.webInput = input;
    }
    /**
     * Wall-clock strings do not order instants around a DST change, so a date and time is also checked
     * as an instant. The other input types only constrain the part of the value they show.
     */
    isInstantInRange(input, selected) {
        if (input.type !== 'datetime-local')
            return true;
        const min = parseSurfaceDate(this.config.min, this.config, selected);
        const max = parseSurfaceDate(this.config.max, this.config, selected);
        // The input has no seconds, so the minute that contains min is selectable.
        const afterMin = min === null || selected.getTime() > min.getTime() - 60000;
        return afterMin && (max === null || selected <= max);
    }
    matchesMinuteStep(input) {
        var _a;
        const minute = (_a = /(?:^|T)\d{2}:(\d{2})/.exec(input.value)) === null || _a === void 0 ? void 0 : _a[1];
        // An unaligned min is only kept when no step fits in the range, so it stays selectable.
        return (minute === undefined || input.value === input.min || Number(minute) % sanitizeStep(this.config.minuteStep) === 0);
    }
    selectedDate() {
        // A value picked in the web input is already an instant; do not read it with the custom format.
        if (this.selection !== null && this.selection.source === this.config.date) {
            return this.selection.date;
        }
        return parseSurfaceDate(this.config.date, this.config);
    }
    configureWebInput(input) {
        var _a, _b, _c;
        const pickerMode = (_a = this.config.pickerMode) !== null && _a !== void 0 ? _a : 'date';
        const { timezone } = this.config;
        const selected = this.selectedDate();
        const reference = selected !== null && selected !== void 0 ? selected : new Date();
        input.type = inputTypeForMode(pickerMode);
        const min = parseSurfaceDate(this.config.min, this.config, reference);
        const max = parseSurfaceDate(this.config.max, this.config, reference);
        const range = toInputRange(min, max, pickerMode, timezone);
        input.min = range.min;
        input.max = range.max;
        if (input.type === 'time' || input.type === 'datetime-local') {
            const minuteStep = sanitizeStep(this.config.minuteStep);
            // HTML counts steps continuously from min, native pickers restart them every hour.
            input.step = stepValue({ minuteStep: 60 % minuteStep === 0 ? minuteStep : 1 });
            input.min = alignMinToStep(input.min, input.max, minuteStep);
        }
        else {
            // Date and month inputs count steps in days and months.
            input.removeAttribute('step');
        }
        if (this.config.date) {
            input.value = toInputValue(selected, pickerMode, timezone);
        }
        const isDark = this.config.theme === 'dark';
        input.style.colorScheme = isDark ? 'dark' : this.config.theme === 'auto' ? 'light dark' : 'light';
        input.style.background = (_b = this.config.bgColor) !== null && _b !== void 0 ? _b : (isDark ? '#1c1c1e' : '#ffffff');
        input.style.color = (_c = this.config.fontColor) !== null && _c !== void 0 ? _c : (isDark ? '#f2f2f7' : '#111827');
    }
    drawWebCanvasFallback() {
        var _a, _b, _c, _d, _e, _f;
        if (!(this.target instanceof HTMLCanvasElement))
            return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const rect = this.target.getBoundingClientRect();
        const width = (_a = this.options.width) !== null && _a !== void 0 ? _a : Math.max(240, Math.round((rect.width || 320) * dpr));
        const height = (_b = this.options.height) !== null && _b !== void 0 ? _b : Math.max(160, Math.round((rect.height || 240) * dpr));
        this.target.width = width;
        this.target.height = height;
        this.pinCanvasLayout(rect);
        const ctx = this.target.getContext('2d', { alpha: true });
        if (!ctx)
            return;
        ctx.clearRect(0, 0, width, height);
        const isDark = this.config.theme === 'dark';
        const alpha = (_c = this.options.alpha) !== null && _c !== void 0 ? _c : true;
        if (!alpha || this.config.bgColor) {
            ctx.fillStyle = (_d = this.config.bgColor) !== null && _d !== void 0 ? _d : (isDark ? '#1c1c1e' : '#ffffff');
            ctx.fillRect(0, 0, width, height);
        }
        const inset = Math.round(16 * dpr);
        const cardW = width - inset * 2;
        const cardH = height - inset * 2;
        ctx.fillStyle = isDark ? 'rgba(28, 28, 30, 0.92)' : 'rgba(255, 255, 255, 0.94)';
        ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.35)' : 'rgba(15, 23, 42, 0.14)';
        ctx.lineWidth = Math.max(1, dpr);
        ctx.beginPath();
        ctx.roundRect(inset, inset, cardW, cardH, 16 * dpr);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = isDark ? '#f8fafc' : '#0f172a';
        ctx.font = `600 ${Math.round(15 * dpr)}px system-ui, -apple-system, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(`Native DatePicker (${(_e = this.config.pickerMode) !== null && _e !== void 0 ? _e : 'date'})`, width / 2, height / 2 - 8 * dpr);
        ctx.fillStyle = isDark ? '#94a3b8' : '#475569';
        ctx.font = `400 ${Math.round(13 * dpr)}px system-ui, -apple-system, sans-serif`;
        ctx.fillText((_f = this.config.date) !== null && _f !== void 0 ? _f : new Date().toISOString().slice(0, 10), width / 2, height / 2 + 16 * dpr);
    }
    /**
     * Without CSS dimensions a canvas is laid out at its backing size, so scaling the backing size by
     * the pixel ratio would enlarge it on every redraw. Pin the original layout size in that case.
     */
    pinCanvasLayout(before) {
        const after = this.target.getBoundingClientRect();
        if (this.options.width === undefined && before.width > 0 && Math.abs(after.width - before.width) > 1) {
            this.target.style.width = `${before.width}px`;
        }
        if (this.options.height === undefined && before.height > 0 && Math.abs(after.height - before.height) > 1) {
            this.target.style.height = `${before.height}px`;
        }
    }
}

const STYLE_ID = 'capgo-date-picker-style';
const EASE_OUT = 'cubic-bezier(0.23,1,0.32,1)';
const ENTER_MS = 240;
const EXIT_MS = 150;
const STYLES = `
.capgo-dp-overlay{position:fixed;inset:0;z-index:2147483647;box-sizing:border-box;display:flex;align-items:center;justify-content:center;padding:max(16px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(16px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left));background:rgba(0,0,0,.38);font:16px system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;overscroll-behavior:contain;touch-action:pinch-zoom;-webkit-tap-highlight-color:transparent;opacity:0;transition:opacity ${ENTER_MS}ms ${EASE_OUT};color-scheme:light;--dp-bg:#fff;--dp-fg:#111;--dp-muted:#424852;--dp-border:#b8bec8;--dp-btn:#f1f3f5;--dp-btn-hover:#e6e9ed;--dp-btn-active:#dde1e6;--dp-accent:#2563eb;--dp-accent-hover:#1d55d0;--dp-accent-active:#1a4bb8;--dp-accent-fg:#fff;--dp-shadow:0 18px 48px rgba(0,0,0,.24)}
.capgo-dp-overlay[data-theme=dark]{color-scheme:dark;--dp-bg:#1c1c1e;--dp-fg:#f2f2f7;--dp-muted:#aeaeb2;--dp-border:#48484a;--dp-btn:#2c2c2e;--dp-btn-hover:#3a3a3c;--dp-btn-active:#444446;--dp-shadow:0 18px 48px rgba(0,0,0,.6)}
@media (prefers-color-scheme:dark){.capgo-dp-overlay[data-theme=auto]{color-scheme:dark;--dp-bg:#1c1c1e;--dp-fg:#f2f2f7;--dp-muted:#aeaeb2;--dp-border:#48484a;--dp-btn:#2c2c2e;--dp-btn-hover:#3a3a3c;--dp-btn-active:#444446;--dp-shadow:0 18px 48px rgba(0,0,0,.6)}}
.capgo-dp-overlay[data-state=open]{opacity:1}
.capgo-dp-overlay[data-state=closing]{opacity:0;pointer-events:none;transition-duration:${EXIT_MS}ms}
.capgo-dp-dialog{box-sizing:border-box;width:min(360px,100%);max-height:100%;overflow:auto;overscroll-behavior:contain;touch-action:pan-y pinch-zoom;border-radius:8px;background:var(--dp-bg);color:var(--dp-fg);box-shadow:var(--dp-shadow);padding:16px;outline:none;transform:translateY(8px) scale(.96);transition:transform ${ENTER_MS}ms ${EASE_OUT}}
.capgo-dp-overlay[data-state=open] .capgo-dp-dialog{transform:none}
.capgo-dp-overlay[data-state=closing] .capgo-dp-dialog{transform:scale(.97);transition-duration:${EXIT_MS}ms}
.capgo-dp-title{font-weight:600;margin:0 0 12px;font-size:inherit}
.capgo-dp-body{display:grid;gap:12px}
.capgo-dp-label{display:block;font-size:13px;margin-bottom:4px;color:var(--dp-muted)}
.capgo-dp-input{box-sizing:border-box;width:100%;min-height:44px;font:inherit;padding:10px 12px;border:1px solid var(--dp-border);border-radius:6px;background:var(--dp-bg);color:var(--dp-fg);touch-action:manipulation}
.capgo-dp-input:focus-visible{outline:2px solid var(--dp-accent);outline-offset:1px}
.capgo-dp-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}
.capgo-dp-button{font:inherit;min-height:44px;min-width:64px;padding:0 16px;border:0;border-radius:6px;background:var(--dp-btn);color:var(--dp-fg);cursor:pointer;touch-action:manipulation;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;transition:transform 120ms ${EASE_OUT},background-color 120ms ${EASE_OUT}}
.capgo-dp-button[data-variant=primary]{background:var(--dp-accent);color:var(--dp-accent-fg);font-weight:600}
@media (hover:hover){.capgo-dp-button:hover{background:var(--dp-btn-hover)}.capgo-dp-button[data-variant=primary]:hover{background:var(--dp-accent-hover)}}
.capgo-dp-button:active{transform:scale(.97);background:var(--dp-btn-active)}
.capgo-dp-button[data-variant=primary]:active{background:var(--dp-accent-active)}
.capgo-dp-button:focus-visible{outline:2px solid var(--dp-accent);outline-offset:2px}
@media (prefers-reduced-motion:reduce){.capgo-dp-overlay{transition-duration:120ms}.capgo-dp-overlay .capgo-dp-dialog,.capgo-dp-overlay[data-state] .capgo-dp-dialog{transform:none;transition:none}.capgo-dp-button,.capgo-dp-button:active{transform:none}}
`;
const FOCUSABLE = 'button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
let titleCounter = 0;
class DatePickerWeb extends core.WebPlugin {
    async present(options = {}) {
        const normalized = normalizeOptions(options);
        if (normalized.mode === 'range') {
            const range = await this.presentRange(normalized);
            return { value: range.value };
        }
        return new Promise((resolve) => {
            var _a, _b, _c;
            const input = createInput(normalized);
            input.setAttribute('aria-label', (_a = nonBlank(normalized.title)) !== null && _a !== void 0 ? _a : defaultInputLabel(normalized.mode));
            const overlay = this.createOverlay(normalized.title, normalized.theme);
            const actions = createActions(normalized);
            (_b = overlay.querySelector('[data-capgo-picker-body]')) === null || _b === void 0 ? void 0 : _b.append(input);
            (_c = overlay.querySelector('[data-capgo-picker-actions]')) === null || _c === void 0 ? void 0 : _c.append(actions.cancel, actions.done);
            const close = (value) => {
                var _a;
                // A stale action on an overlay that is already closing (for example Enter on its
                // still-focused Done button) must not close the picker that replaced it.
                if (((_a = this.activePicker) === null || _a === void 0 ? void 0 : _a.overlay) === overlay) {
                    this.closeActive();
                }
                resolve({ value });
            };
            actions.cancel.addEventListener('click', () => close(null));
            actions.done.addEventListener('click', () => {
                const date = dateFromInput(input.value, normalized.mode, normalized.timezone);
                close(date === null ? null : formatDate(date, normalized));
            });
            this.openOverlay(overlay, () => close(null));
            this.focusInput(overlay, input);
        });
    }
    async presentRange(options = {}) {
        const normalized = normalizeOptions(Object.assign(Object.assign({}, options), { mode: 'date' }));
        return new Promise((resolve) => {
            var _a, _b, _c, _d;
            const start = createInput(Object.assign(Object.assign({}, normalized), { date: (_a = options.start) !== null && _a !== void 0 ? _a : options.date, title: options.startTitle }));
            const end = createInput(Object.assign(Object.assign({}, normalized), { date: options.end, title: options.endTitle }));
            const overlay = this.createOverlay(normalized.title, normalized.theme);
            const actions = createActions(normalized);
            const body = overlay.querySelector('[data-capgo-picker-body]');
            body === null || body === void 0 ? void 0 : body.append(wrapInput((_b = options.startTitle) !== null && _b !== void 0 ? _b : 'Start', start), wrapInput((_c = options.endTitle) !== null && _c !== void 0 ? _c : 'End', end));
            (_d = overlay.querySelector('[data-capgo-picker-actions]')) === null || _d === void 0 ? void 0 : _d.append(actions.cancel, actions.done);
            const close = (result) => {
                var _a;
                // A stale action on an overlay that is already closing (for example Enter on its
                // still-focused Done button) must not close the picker that replaced it.
                if (((_a = this.activePicker) === null || _a === void 0 ? void 0 : _a.overlay) === overlay) {
                    this.closeActive();
                }
                resolve(result);
            };
            actions.cancel.addEventListener('click', () => close(emptyRange()));
            actions.done.addEventListener('click', () => {
                const startDate = dateFromInput(start.value, 'date', normalized.timezone);
                const endDate = dateFromInput(end.value, 'date', normalized.timezone);
                const startValue = startDate === null ? null : formatDate(startDate, normalized);
                const endValue = endDate === null ? null : formatDate(endDate, normalized);
                close({
                    start: startValue,
                    end: endValue,
                    value: startValue !== null && endValue !== null ? `${startValue}/${endValue}` : null,
                });
            });
            this.openOverlay(overlay, () => close(emptyRange()));
            this.focusInput(overlay, start);
        });
    }
    async hide() {
        // Resolve the pending call with an empty result, matching iOS and Android.
        this.dismissActive();
    }
    async getPluginVersion() {
        return {
            version: 'web',
        };
    }
    createOverlay(title, theme) {
        ensureStyles();
        const overlay = document.createElement('div');
        overlay.className = 'capgo-dp-overlay';
        overlay.dataset.theme = theme === 'dark' || theme === 'auto' ? theme : 'light';
        const dialog = document.createElement('div');
        dialog.className = 'capgo-dp-dialog';
        dialog.setAttribute('role', 'dialog');
        dialog.setAttribute('aria-modal', 'true');
        dialog.tabIndex = -1;
        const headingText = nonBlank(title);
        if (headingText !== undefined) {
            const heading = document.createElement('h2');
            heading.id = `capgo-dp-title-${++titleCounter}`;
            heading.className = 'capgo-dp-title';
            heading.textContent = headingText;
            dialog.setAttribute('aria-labelledby', heading.id);
            dialog.append(heading);
        }
        else {
            dialog.setAttribute('aria-label', 'Date picker');
        }
        const body = document.createElement('div');
        body.dataset.capgoPickerBody = 'true';
        body.className = 'capgo-dp-body';
        const actions = document.createElement('div');
        actions.dataset.capgoPickerActions = 'true';
        actions.className = 'capgo-dp-actions';
        dialog.append(body, actions);
        overlay.append(dialog);
        // Only treat a press that both starts and ends on the backdrop as a dismiss,
        // so dragging into or out of the dialog (for example while selecting text) does not close it.
        // A click on a drag between dialog and backdrop targets their common ancestor (the overlay),
        // so the release point is checked explicitly instead of trusting the click target.
        let pressStartedOnBackdrop = false;
        let pressEndedOnBackdrop = false;
        const resetPress = () => {
            pressStartedOnBackdrop = false;
            pressEndedOnBackdrop = false;
        };
        overlay.addEventListener('pointerdown', (event) => {
            pressStartedOnBackdrop = event.target === overlay;
            pressEndedOnBackdrop = false;
        });
        overlay.addEventListener('pointerup', (event) => {
            pressEndedOnBackdrop = document.elementFromPoint(event.clientX, event.clientY) === overlay;
        });
        overlay.addEventListener('pointercancel', resetPress);
        overlay.addEventListener('click', (event) => {
            if (event.target === overlay && pressStartedOnBackdrop && pressEndedOnBackdrop) {
                this.dismissActive();
            }
            resetPress();
        });
        overlay.addEventListener('keydown', (event) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                this.dismissActive();
                return;
            }
            if (event.key === 'Tab') {
                trapFocus(dialog, event);
            }
        });
        return overlay;
    }
    openOverlay(overlay, resolveEmpty) {
        // A new picker replaces the visible one; settle the previous call like native does.
        this.dismissActive();
        const focused = deepActiveElement();
        const previousFocus = focused instanceof HTMLElement ? focused : null;
        this.activePicker = { overlay, resolveEmpty, previousFocus };
        document.body.append(overlay);
        // Commit the initial (hidden) styles so the enter transition runs, then open.
        void overlay.offsetWidth;
        overlay.dataset.state = 'open';
    }
    focusInput(overlay, input) {
        requestAnimationFrame(() => {
            var _a, _b;
            // Skip if the picker was hidden or replaced before this frame; focusing a closing
            // overlay would steal focus back from the restored opener.
            if (((_a = this.activePicker) === null || _a === void 0 ? void 0 : _a.overlay) !== overlay) {
                return;
            }
            input.focus({ preventScroll: true });
            try {
                (_b = input.showPicker) === null || _b === void 0 ? void 0 : _b.call(input);
            }
            catch (_c) {
                // showPicker throws without transient user activation (for example when
                // present() is called programmatically); the focused input still works.
            }
        });
    }
    dismissActive() {
        var _a;
        (_a = this.activePicker) === null || _a === void 0 ? void 0 : _a.resolveEmpty();
    }
    closeActive() {
        const active = this.activePicker;
        if (active === undefined) {
            return;
        }
        this.activePicker = undefined;
        const { overlay, previousFocus } = active;
        overlay.dataset.state = 'closing';
        // Take the closing overlay out of focus order and the accessibility tree right away, so Tab
        // during the exit transition cannot land in it (pointer-events:none only blocks pointers).
        overlay.inert = true;
        overlay.setAttribute('aria-hidden', 'true');
        let removed = false;
        const remove = () => {
            if (!removed) {
                removed = true;
                overlay.remove();
            }
        };
        overlay.addEventListener('transitionend', (event) => {
            if (event.target === overlay && event.propertyName === 'opacity') {
                remove();
            }
        });
        // Fallback for reduced motion, hidden tabs, or interrupted transitions.
        window.setTimeout(remove, EXIT_MS + 100);
        if (previousFocus !== null && previousFocus.isConnected && this.activePicker === undefined) {
            previousFocus.focus({ preventScroll: true });
        }
    }
}
function ensureStyles() {
    if (document.getElementById(STYLE_ID) !== null) {
        return;
    }
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = STYLES;
    document.head.append(style);
}
/** The focused element, following open shadow roots down to the actual control. */
function deepActiveElement() {
    var _a;
    let active = document.activeElement;
    while ((_a = active === null || active === void 0 ? void 0 : active.shadowRoot) === null || _a === void 0 ? void 0 : _a.activeElement) {
        active = active.shadowRoot.activeElement;
    }
    return active;
}
function trapFocus(container, event) {
    const focusable = Array.from(container.querySelectorAll(FOCUSABLE));
    if (focusable.length === 0) {
        event.preventDefault();
        container.focus();
        return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !container.contains(active))) {
        event.preventDefault();
        last.focus();
    }
    else if (!event.shiftKey && (active === last || !container.contains(active))) {
        event.preventDefault();
        first.focus();
    }
}
function defaultInputLabel(mode) {
    if (mode === 'time' || mode === 'countDownTimer') {
        return 'Time';
    }
    if (mode === 'yearAndMonth') {
        return 'Month';
    }
    if (mode === 'date') {
        return 'Date';
    }
    return 'Date and time';
}
function normalizeOptions(options) {
    var _a, _b;
    const platform = options;
    const merged = Object.assign(Object.assign({}, options), { format: (_a = platform.format) !== null && _a !== void 0 ? _a : DEFAULT_FORMAT, mode: (_b = platform.mode) !== null && _b !== void 0 ? _b : 'dateAndTime', minuteStep: sanitizeStep(platform.minuteStep) });
    return merged;
}
function createInput(options) {
    const input = document.createElement('input');
    input.type = inputTypeForMode(options.mode);
    input.value = inputValue(options);
    input.min = minMaxValue(options.min, options.mode, options.format, options.timezone);
    input.max = minMaxValue(options.max, options.mode, options.format, options.timezone);
    input.step = stepValue(options);
    input.className = 'capgo-dp-input';
    return input;
}
function createActions(options) {
    var _a, _b;
    const cancel = createButton((_a = options.cancelText) !== null && _a !== void 0 ? _a : 'Cancel');
    const done = createButton((_b = options.doneText) !== null && _b !== void 0 ? _b : 'OK');
    done.dataset.variant = 'primary';
    return { cancel, done };
}
function createButton(label) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.className = 'capgo-dp-button';
    return button;
}
function wrapInput(label, input) {
    const wrapper = document.createElement('label');
    const text = document.createElement('span');
    text.textContent = label;
    text.className = 'capgo-dp-label';
    wrapper.append(text, input);
    return wrapper;
}
function nonBlank(value) {
    return value !== undefined && value.trim().length > 0 ? value : undefined;
}
function emptyRange() {
    return {
        start: null,
        end: null,
        value: null,
    };
}

var web = /*#__PURE__*/Object.freeze({
    __proto__: null,
    DatePickerWeb: DatePickerWeb
});

exports.DatePicker = DatePicker;
exports.DatePickerSurface = DatePickerSurface;
//# sourceMappingURL=plugin.cjs.js.map
