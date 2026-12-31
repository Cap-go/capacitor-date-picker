import { describe, expect, test } from 'bun:test';

import { DEFAULT_FORMAT, dateFromInput, formatDate, inputValue, minMaxValue } from '../src/date-format';
import { formatSurfaceDate, fromInputValue, parseSurfaceDate, toInputValue } from '../src/surface-date';

const NOON = '2026-05-27T12:00:00Z';
const FORMAT = "yyyy-MM-dd'T'HH:mm";

test('returns null for a wall-clock time skipped by a DST change', () => {
  const options = { timezone: 'America/New_York' };
  expect(fromInputValue('2026-03-08T02:30', options, new Date(0))).toBeNull();
  expect(fromInputValue('2026-03-08T01:45', options, new Date(0)).toISOString()).toBe('2026-03-08T06:45:00.000Z');
  expect(fromInputValue('2026-03-08T03:00', options, new Date(0)).toISOString()).toBe('2026-03-08T07:00:00.000Z');
});

describe('fixed GMT/UTC offsets', () => {
  test.each([
    ['GMT+05:30', '17:30'],
    ['UTC+05:30', '17:30'],
    ['GMT+0530', '17:30'],
    ['GMT-04:00', '08:00'],
    ['GMT-4', '08:00'],
    ['UTC', '12:00'],
    ['Asia/Kolkata', '17:30'],
  ])('%s displays and reads back the same instant', (timezone, time) => {
    const instant = parseSurfaceDate(NOON, { timezone });
    const value = toInputValue(instant, 'dateAndTime', timezone);

    expect(value).toBe(`2026-05-27T${time}`);
    expect(formatSurfaceDate(instant, { timezone, format: FORMAT })).toBe(value);
    expect(fromInputValue(value, { timezone }, new Date(0)).getTime()).toBe(Date.parse(NOON));
    expect(parseSurfaceDate(value, { timezone }).getTime()).toBe(Date.parse(NOON));
  });

  test.each(['GMT+05:30', 'GMT-04:00', 'America/New_York'])('modal picker round-trips in %s', (timezone) => {
    const options = { date: NOON, mode: 'dateAndTime', format: FORMAT, timezone };
    const value = inputValue(options);
    const picked = dateFromInput(value, 'dateAndTime', timezone);

    expect(picked.getTime()).toBe(Date.parse(NOON));
    expect(formatDate(picked, options)).toBe(value);
    expect(minMaxValue(NOON, 'dateAndTime', FORMAT, timezone)).toBe(value);
    // A value without an offset is already wall-clock time in the configured timezone.
    expect(inputValue({ ...options, date: '2026-05-27T09:15' })).toBe('2026-05-27T09:15');
    expect(inputValue({ ...options, date: '2026-05-27', mode: 'date' })).toBe('2026-05-27');
    expect(formatDate(dateFromInput('10:45', 'time', timezone), { format: 'HH:mm', timezone })).toBe('10:45');
  });

  test('crosses the date line', () => {
    expect(toInputValue(new Date('2026-05-27T20:00:00Z'), 'date', 'GMT+05:30')).toBe('2026-05-28');
    expect(toInputValue(new Date('2026-05-27T02:00:00Z'), 'date', 'GMT-04:00')).toBe('2026-05-26');
  });
});

describe('timestamps with an offset', () => {
  test.each([
    '2026-05-27T23:00:00.000Z',
    '2026-05-27T23:00:00Z',
    '2026-05-27T23:00Z',
    '2026-05-28T01:00:00.000+02:00',
    '2026-05-28T01:00:00+0200',
    '2026-05-28T01:00:00+02',
  ])('%s is the same instant in every mode', (date) => {
    const timezone = 'Asia/Kolkata';
    for (const format of [DEFAULT_FORMAT, "yyyy-MM-dd'T'HH:mm:ss'Z'", 'yyyy-MM-dd']) {
      expect(inputValue({ date, mode: 'date', format, timezone })).toBe('2026-05-28');
      expect(inputValue({ date, mode: 'dateAndTime', format, timezone })).toBe('2026-05-28T04:30');
      expect(parseSurfaceDate(date, { format, timezone }).toISOString()).toBe('2026-05-27T23:00:00.000Z');
    }
  });
});

test('keeps date-only values on their day when a DST change skips midnight', () => {
  const options = { mode: 'date', timezone: 'America/Santiago' };
  for (const day of ['05', '06', '07']) {
    expect(inputValue({ ...options, format: 'yyyy-MM-dd', date: `2026-09-${day}` })).toBe(`2026-09-${day}`);
    expect(inputValue({ ...options, format: 'dd/MM/yyyy', date: `${day}/09/2026` })).toBe(`2026-09-${day}`);
    expect(minMaxValue(`2026-09-${day}`, 'date', 'yyyy-MM-dd', options.timezone)).toBe(`2026-09-${day}`);
  }
  // An explicit hour is kept.
  const format = 'dd/MM/yyyy HH:mm';
  expect(inputValue({ ...options, mode: 'dateAndTime', format, date: '07/09/2026 00:00' })).toBe('2026-09-07T00:00');
});

describe.each(['Asia/Kolkata', 'America/New_York', 'GMT+05:30'])('formats ending in a literal Z in %s', (timezone) => {
  test.each([
    [DEFAULT_FORMAT, '2026-05-27T12:00:00.000Z'],
    ["yyyy-MM-dd'T'HH:mm:ss'Z'", '2026-05-27T12:00:00Z'],
    ["dd/MM/yyyy HH:mm'Z'", '27/05/2026 12:00Z'],
    ["yyyy-LL-dd HH:mm'Z'", '2026-05-27 12:00Z'],
    ["dd/L/yyyy HH:mm'Z'", '27/5/2026 12:00Z'],
    ["dd/L/yyyy 'L' HH:mm'Z'", '27/5/2026 L 12:00Z'],
    // Generic Date parsing would read this one as March 5.
    ["dd/MM/yyyy HH:mm'Z'", '03/05/2026 12:00Z', '2026-05-03T12:00:00.000Z'],
  ])('%s emits %s and round-trips', (format, expected, iso = '2026-05-27T12:00:00.000Z') => {
    const instant = Date.parse(iso);
    const options = { format, timezone };
    const local = toInputValue(new Date(instant), 'dateAndTime', timezone);
    const picked = fromInputValue(local, options, new Date(0));
    const emitted = formatSurfaceDate(picked, options);

    expect(emitted).toBe(expected);
    expect(parseSurfaceDate(emitted, options).getTime()).toBe(instant);
    // Modal picker.
    expect(formatDate(dateFromInput(local, 'dateAndTime', timezone), options)).toBe(expected);
    expect(inputValue({ date: emitted, mode: 'dateAndTime', ...options })).toBe(local);
  });

  test('partial formats stay in the configured timezone', () => {
    const picked = new Date('2026-05-27T23:00:00Z');
    const [day, time] = toInputValue(picked, 'dateAndTime', timezone).split('T');
    expect(formatDate(picked, { format: "yyyy-MM-dd'Z'", timezone })).toBe(`${day}Z`);
    expect(formatDate(picked, { format: "HH:mm'Z'", timezone })).toBe(`${time}Z`);
  });
});

test('the modal picker reads the configured format before generic parsing', () => {
  const format = "dd/MM/yyyy HH:mm'Z'";
  const options = { mode: 'dateAndTime', format, timezone: 'Asia/Kolkata' };
  expect(inputValue({ ...options, date: '03/05/2026 12:00Z' })).toBe('2026-05-03T17:30');
  expect(minMaxValue('03/05/2026 12:00Z', 'dateAndTime', format, 'Asia/Kolkata')).toBe('2026-05-03T17:30');
  expect(inputValue({ mode: 'dateAndTime', format: 'dd/MM/yyyy HH:mm', date: '03/05/2026 12:00' })).toBe(
    '2026-05-03T12:00',
  );
  // Fields that are out of range for the format fall back instead of rolling over to another month.
  expect(inputValue({ ...options, date: '05/27/2026 12:00Z' })).toBe('2026-05-27T17:30');
});

describe('compact formats without separators', () => {
  const timezone = 'Asia/Kolkata';

  test.each([
    ['yyyyLLdd', '20260115', '2026-01-15T12:00'],
    ['yyyyLLdd', '20260527', '2026-05-27T12:00'],
    ['yyyyMMdd', '20260115', '2026-01-15T12:00'],
    ['yyyyMMdd', '20260527', '2026-05-27T12:00'],
    ['ddMMyyyy', '15012026', '2026-01-15T12:00'],
    ['yyyyLdd', '2026115', '2026-01-15T12:00'],
    ['yyyyLdd', '20261115', '2026-11-15T12:00'],
    ['yyyyMMddHHmmss', '20260115093005', '2026-01-15T09:30'],
    ['yyyyMMddHHmmssSSS', '20260527093005007', '2026-05-27T09:30'],
    ["yyyyMMdd'T'HHmmss'Z'", '20260527T120000Z', '2026-05-27T17:30'],
  ])('%s reads %s and round-trips', (format, date, expected) => {
    const options = { format, timezone };
    const parsed = parseSurfaceDate(date, options);

    expect(toInputValue(parsed, 'dateAndTime', timezone)).toBe(expected);
    expect(formatSurfaceDate(parsed, options)).toBe(date);
    // Modal picker.
    expect(inputValue({ ...options, date, mode: 'dateAndTime' })).toBe(expected);
    expect(minMaxValue(date, 'date', format, timezone)).toBe(expected.slice(0, 10));
    expect(formatDate(parsed, options)).toBe(date);
  });

  test('separated fields still accept single digits', () => {
    const options = { format: 'dd/MM/yyyy', timezone };
    expect(toInputValue(parseSurfaceDate('5/3/2026', options), 'date', timezone)).toBe('2026-03-05');
    expect(inputValue({ ...options, date: '5/3/2026', mode: 'date' })).toBe('2026-03-05');
    expect(inputValue({ format: 'dd/MM/yyyy HH:mm', timezone, date: '5/3/2026 9:05', mode: 'dateAndTime' })).toBe(
      '2026-03-05T09:05',
    );
  });
});
