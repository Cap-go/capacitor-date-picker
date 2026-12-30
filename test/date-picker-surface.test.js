import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';

const GLOBALS = ['window', 'document', 'HTMLElement', 'HTMLCanvasElement', 'HTMLInputElement'];
const original = {};
let DatePickerSurface;

beforeAll(async () => {
  const window = new Window();
  GLOBALS.forEach((name) => {
    original[name] = globalThis[name];
    globalThis[name] = name === 'window' ? window : window[name];
  });
  ({ DatePickerSurface } = await import('../src/index'));
});

afterAll(() => {
  GLOBALS.forEach((name) => {
    if (original[name] === undefined) delete globalThis[name];
    else globalThis[name] = original[name];
  });
});

async function mount(options) {
  const events = [];
  const target = document.createElement('div');
  const surface = new DatePickerSurface(target, { ...options, onChange: (event) => events.push(event.value) });
  await surface.start();
  const input = target.querySelector('input');
  const pick = (value) => {
    input.value = value;
    input.dispatchEvent(new window.Event('change'));
    return input.value;
  };
  return { surface, input, events, pick };
}

const TIME = { pickerMode: 'time', format: 'HH:mm', timezone: 'UTC', date: '10:00' };

describe('web input constraints', () => {
  test('rejects dates outside min/max and restores the last valid value', async () => {
    const { events, pick } = await mount({
      pickerMode: 'date',
      format: 'yyyy-MM-dd',
      timezone: 'UTC',
      date: '2026-05-27',
      min: '2026-05-01',
      max: '2026-05-31',
    });

    expect(pick('2026-04-30')).toBe('2026-05-27');
    expect(pick('2026-06-01')).toBe('2026-05-27');
    expect(events).toEqual([]);

    expect(pick('2026-05-31')).toBe('2026-05-31');
    expect(pick('2026-06-01')).toBe('2026-05-31');
    expect(events).toEqual(['2026-05-31']);
  });

  test('rejects minutes that do not match minuteStep', async () => {
    const { input, events, pick } = await mount({ ...TIME, minuteStep: 15 });

    expect(input.step).toBe('900');
    expect(pick('10:07')).toBe('10:00');
    expect(events).toEqual([]);
    expect(pick('10:45')).toBe('10:45');
    expect(events).toEqual(['10:45']);
  });

  test('keeps clock-aligned steps when min is not aligned', async () => {
    const { input, events, pick } = await mount({ ...TIME, min: '09:10', max: '17:00', minuteStep: 15 });

    expect(input.min).toBe('09:15');
    expect(pick('09:20')).toBe('10:00');
    expect(pick('09:15')).toBe('09:15');
    expect(events).toEqual(['09:15']);
  });

  test('keeps an unaligned min when no step fits in the range', async () => {
    const { input, pick } = await mount({ ...TIME, min: '12:05', max: '12:10', minuteStep: 30 });

    expect(input.min).toBe('12:05');
    expect(pick('12:05')).toBe('12:05');
  });

  test('restarts steps that do not divide an hour every hour', async () => {
    const { input, pick } = await mount({ ...TIME, minuteStep: 7 });

    expect(input.step).toBe('60');
    expect(pick('10:07')).toBe('10:07');
    expect(pick('10:08')).toBe('10:07');
  });
});

test('displays the configured GMT offset and emits the matching instant', async () => {
  const { input } = await mount({ pickerMode: 'time', timezone: 'GMT+05:30', date: '2026-05-27T12:00:00Z' });
  expect(input.value).toBe('17:30');
});

describe('DST changes in the configured timezone', () => {
  const NEW_YORK = {
    pickerMode: 'dateAndTime',
    format: "yyyy-MM-dd'T'HH:mm",
    timezone: 'America/New_York',
  };

  test('rejects a skipped time and restores the last valid value', async () => {
    const { events, pick } = await mount({
      ...NEW_YORK,
      date: '2026-03-08T01:50',
      min: '2026-03-08T01:45',
      max: '2026-03-08T03:15',
    });

    expect(pick('2026-03-08T02:30')).toBe('2026-03-08T01:50');
    expect(events).toEqual([]);
    expect(pick('2026-03-08T01:45')).toBe('2026-03-08T01:45');
    expect(pick('2026-03-08T03:15')).toBe('2026-03-08T03:15');
    expect(events).toEqual(['2026-03-08T01:45', '2026-03-08T03:15']);
  });

  test('rejects a skipped time in a time-only input', async () => {
    const { events, pick } = await mount({ ...NEW_YORK, pickerMode: 'time', date: '2026-03-08T01:50' });

    expect(pick('02:30')).toBe('01:50');
    expect(events).toEqual([]);
  });

  test('rejects an instant before min in a repeated hour', async () => {
    const { events, pick } = await mount({
      ...NEW_YORK,
      date: '2026-11-01T03:00',
      min: '2026-11-01T01:30:00-05:00',
    });

    // 01:45 resolves to its first occurrence, 45 minutes before min.
    expect(pick('2026-11-01T01:45')).toBe('2026-11-01T03:00');
    expect(events).toEqual([]);
    expect(pick('2026-11-01T02:00')).toBe('2026-11-01T02:00');
  });

  test('keeps the minute that contains min selectable', async () => {
    const { pick } = await mount({ ...NEW_YORK, date: '2026-05-27T12:30', min: '2026-05-27T12:05:30-04:00' });
    expect(pick('2026-05-27T12:05')).toBe('2026-05-27T12:05');
  });
});
