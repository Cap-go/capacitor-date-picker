import { expect, test } from 'bun:test';

test('the package can be imported without browser globals', () => {
  const entry = new URL('../src/index.ts', import.meta.url).href;
  const script = `
    if (typeof HTMLElement !== 'undefined') throw new Error('expected a runtime without a DOM');
    const { DatePicker, DatePickerSurface } = await import(${JSON.stringify(entry)});
    if (!DatePicker || typeof DatePickerSurface !== 'function') throw new Error('missing exports');
  `;
  const { exitCode, stderr } = Bun.spawnSync([process.execPath, '-e', script]);

  expect(stderr.toString()).toBe('');
  expect(exitCode).toBe(0);
});
