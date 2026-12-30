import { DEFAULT_FORMAT, formatDate, formatTimezone, inputTypeForMode, instantFromWallClock, isValid, matchFormat, matchWallClock, pad, parseInstant, partsFromDate, utcFromParts, } from './date-format';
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
const DAY = 86400000;
/**
 * Serializes `min` and `max` to the bounds of the HTML input used for `mode`. When clocks go back
 * between them, the wall-clock times of the range do not run from `min` to `max`, so the bounds of a
 * date and time input widen to cover every time in the range. The caller has to compare instants.
 */
export function toInputRange(min, max, mode, timezone) {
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
export function fromInputValue(value, options, reference, accepts = () => true) {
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
export function formatSurfaceDate(date, options) {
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
//# sourceMappingURL=surface-date.js.map