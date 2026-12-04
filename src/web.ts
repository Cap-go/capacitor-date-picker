import { WebPlugin } from '@capacitor/core';

import type {
  DatePickerMode,
  DatePickerOptions,
  DatePickerPlugin,
  DatePickerRangeOptions,
  DatePickerRangeResult,
  DatePickerResult,
  PluginVersionResult,
} from './definitions';

const DEFAULT_FORMAT = "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'";

type PickerInput = HTMLInputElement & { showPicker?: () => void };

interface ActivePicker {
  overlay: HTMLDivElement;
  resolveEmpty: () => void;
  previousFocus: HTMLElement | null;
}

interface DateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  millisecond: number;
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

const FOCUSABLE =
  'button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

let titleCounter = 0;

export class DatePickerWeb extends WebPlugin implements DatePickerPlugin {
  private activePicker?: ActivePicker;

  async present(options: DatePickerOptions = {}): Promise<DatePickerResult> {
    const normalized = normalizeOptions(options);

    if (normalized.mode === 'range') {
      const range = await this.presentRange(normalized);
      return { value: range.value };
    }

    return new Promise<DatePickerResult>((resolve) => {
      const input = createInput(normalized);
      input.setAttribute('aria-label', nonBlank(normalized.title) ?? defaultInputLabel(normalized.mode));
      const overlay = this.createOverlay(normalized.title, normalized.theme);
      const actions = createActions(normalized);

      overlay.querySelector('[data-capgo-picker-body]')?.append(input);
      overlay.querySelector('[data-capgo-picker-actions]')?.append(actions.cancel, actions.done);

      const close = (value: string | null): void => {
        // A stale action on an overlay that is already closing (for example Enter on its
        // still-focused Done button) must not close the picker that replaced it.
        if (this.activePicker?.overlay === overlay) {
          this.closeActive();
        }
        resolve({ value });
      };

      actions.cancel.addEventListener('click', () => close(null));
      actions.done.addEventListener('click', () => {
        const date = dateFromInput(input.value, normalized.mode);
        close(date === null ? null : formatDate(date, normalized));
      });

      this.openOverlay(overlay, () => close(null));
      this.focusInput(overlay, input);
    });
  }

  async presentRange(options: DatePickerRangeOptions = {}): Promise<DatePickerRangeResult> {
    const normalized = normalizeOptions({ ...options, mode: 'date' });

    return new Promise<DatePickerRangeResult>((resolve) => {
      const start = createInput({ ...normalized, date: options.start ?? options.date, title: options.startTitle });
      const end = createInput({ ...normalized, date: options.end, title: options.endTitle });
      const overlay = this.createOverlay(normalized.title, normalized.theme);
      const actions = createActions(normalized);
      const body = overlay.querySelector('[data-capgo-picker-body]');

      body?.append(wrapInput(options.startTitle ?? 'Start', start), wrapInput(options.endTitle ?? 'End', end));
      overlay.querySelector('[data-capgo-picker-actions]')?.append(actions.cancel, actions.done);

      const close = (result: DatePickerRangeResult): void => {
        // A stale action on an overlay that is already closing (for example Enter on its
        // still-focused Done button) must not close the picker that replaced it.
        if (this.activePicker?.overlay === overlay) {
          this.closeActive();
        }
        resolve(result);
      };

      actions.cancel.addEventListener('click', () => close(emptyRange()));
      actions.done.addEventListener('click', () => {
        const startDate = dateFromInput(start.value, 'date');
        const endDate = dateFromInput(end.value, 'date');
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

  async hide(): Promise<void> {
    // Resolve the pending call with an empty result, matching iOS and Android.
    this.dismissActive();
  }

  async getPluginVersion(): Promise<PluginVersionResult> {
    return {
      version: 'web',
    };
  }

  private createOverlay(title?: string, theme?: string): HTMLDivElement {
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
    } else {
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
    const resetPress = (): void => {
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

  private openOverlay(overlay: HTMLDivElement, resolveEmpty: () => void): void {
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

  private focusInput(overlay: HTMLDivElement, input: PickerInput): void {
    requestAnimationFrame(() => {
      // Skip if the picker was hidden or replaced before this frame; focusing a closing
      // overlay would steal focus back from the restored opener.
      if (this.activePicker?.overlay !== overlay) {
        return;
      }
      input.focus({ preventScroll: true });
      try {
        input.showPicker?.();
      } catch {
        // showPicker throws without transient user activation (for example when
        // present() is called programmatically); the focused input still works.
      }
    });
  }

  private dismissActive(): void {
    this.activePicker?.resolveEmpty();
  }

  private closeActive(): void {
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
    const remove = (): void => {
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

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID) !== null) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = STYLES;
  document.head.append(style);
}

/** The focused element, following open shadow roots down to the actual control. */
function deepActiveElement(): Element | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active;
}

function trapFocus(container: HTMLElement, event: KeyboardEvent): void {
  const focusable = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE));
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
  } else if (!event.shiftKey && (active === last || !container.contains(active))) {
    event.preventDefault();
    first.focus();
  }
}

function defaultInputLabel(mode: DatePickerMode): string {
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

function normalizeOptions<T extends DatePickerOptions>(
  options: T,
): T & Required<Pick<DatePickerOptions, 'format' | 'mode'>> {
  const platform = options;
  const merged = {
    ...options,
    format: platform.format ?? DEFAULT_FORMAT,
    mode: platform.mode ?? 'dateAndTime',
    minuteStep: sanitizeStep(platform.minuteStep),
  };

  return merged as T & Required<Pick<DatePickerOptions, 'format' | 'mode'>>;
}

function createInput(options: DatePickerOptions & { mode: DatePickerMode; format: string }): PickerInput {
  const input = document.createElement('input') as PickerInput;
  input.type = inputTypeForMode(options.mode);
  input.value = inputValue(options);
  input.min = minMaxValue(options.min, options.mode, options.format);
  input.max = minMaxValue(options.max, options.mode, options.format);
  input.step = stepValue(options);
  input.className = 'capgo-dp-input';
  return input;
}

function createActions(options: DatePickerOptions): { cancel: HTMLButtonElement; done: HTMLButtonElement } {
  const cancel = createButton(options.cancelText ?? 'Cancel');
  const done = createButton(options.doneText ?? 'OK');
  done.dataset.variant = 'primary';
  return { cancel, done };
}

function createButton(label: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.className = 'capgo-dp-button';
  return button;
}

function wrapInput(label: string, input: HTMLInputElement): HTMLLabelElement {
  const wrapper = document.createElement('label');
  const text = document.createElement('span');
  text.textContent = label;
  text.className = 'capgo-dp-label';
  wrapper.append(text, input);
  return wrapper;
}

function nonBlank(value: string | undefined): string | undefined {
  return value !== undefined && value.trim().length > 0 ? value : undefined;
}

function inputTypeForMode(mode: DatePickerMode): string {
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

function inputValue(options: DatePickerOptions & { mode: DatePickerMode; format: string }): string {
  const date = parseDate(options.date, options.format, options.mode) ?? new Date();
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

function minMaxValue(value: string | undefined, mode: DatePickerMode, format: string): string {
  if (value === undefined) {
    return '';
  }
  return inputValue({ date: value, mode, format });
}

function stepValue(options: DatePickerOptions): string {
  const minuteStep = sanitizeStep(options.minuteStep);
  if (minuteStep > 1) {
    return String(minuteStep * 60);
  }
  return '60';
}

function dateFromInput(value: string, mode: DatePickerMode): Date | null {
  if (value.length === 0) {
    return null;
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

function parseDate(value: string | undefined, format: string, mode: DatePickerMode): Date | null {
  if (value === undefined || value.length === 0) {
    return null;
  }

  const native = new Date(value);
  if (!Number.isNaN(native.getTime()) && !isDateOnly(value, mode)) {
    return native;
  }

  const fromFormat = parseByFormat(value, format);
  if (fromFormat !== null) {
    return fromFormat;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day, 12, 0, 0, 0);
  }

  return Number.isNaN(native.getTime()) ? null : native;
}

function parseByFormat(value: string, format: string): Date | null {
  const normalized = normalizeFormat(format);
  const tokens = ['yyyy', 'MM', 'dd', 'HH', 'mm', 'ss', 'SSS'];
  let pattern = '^';
  const groups: string[] = [];

  for (let index = 0; index < normalized.length; ) {
    const token = tokens.find((candidate) => normalized.startsWith(candidate, index));
    if (token !== undefined) {
      pattern += token === 'SSS' ? '(\\d{1,3})' : '(\\d{1,4})';
      groups.push(token);
      index += token.length;
    } else {
      pattern += escapeRegExp(normalized[index]);
      index += 1;
    }
  }

  const match = new RegExp(`${pattern}$`).exec(value);
  if (match === null) {
    return null;
  }

  const parts: DateParts = { year: 1970, month: 1, day: 1, hour: 0, minute: 0, second: 0, millisecond: 0 };
  groups.forEach((group, index) => {
    const parsed = Number(match[index + 1]);
    if (group === 'yyyy') parts.year = parsed;
    if (group === 'MM') parts.month = parsed;
    if (group === 'dd') parts.day = parsed;
    if (group === 'HH') parts.hour = parsed;
    if (group === 'mm') parts.minute = parsed;
    if (group === 'ss') parts.second = parsed;
    if (group === 'SSS') parts.millisecond = parsed;
  });

  return new Date(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second, parts.millisecond);
}

function formatDate(date: Date, options: DatePickerOptions & { format: string }): string {
  const parts = partsFromDate(date, options.timezone);
  const replacements: Record<string, string> = {
    yyyy: String(parts.year),
    MM: pad(parts.month),
    dd: pad(parts.day),
    HH: pad(parts.hour),
    mm: pad(parts.minute),
    ss: pad(parts.second),
    SSS: pad(parts.millisecond, 3),
  };

  return normalizeFormat(options.format).replace(/yyyy|MM|dd|HH|mm|ss|SSS/g, (token) => replacements[token]);
}

function partsFromDate(date: Date, timezone?: string): DateParts {
  if (timezone !== undefined && timezone.length > 0) {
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
      const values: Record<string, string> = {};
      formatter.formatToParts(date).forEach((part) => {
        values[part.type] = part.value;
      });
      return {
        year: Number(values.year),
        month: Number(values.month),
        day: Number(values.day),
        hour: Number(values.hour),
        minute: Number(values.minute),
        second: Number(values.second),
        millisecond: date.getMilliseconds(),
      };
    } catch {
      return localParts(date);
    }
  }

  return localParts(date);
}

function localParts(date: Date): DateParts {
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

function normalizeFormat(format: string): string {
  return format.replace(/YYYY/g, 'yyyy').replace(/DD/g, 'dd').replace(/Y/g, 'y').replace(/D/g, 'd').replace(/'/g, '');
}

function sanitizeStep(step: number | undefined): number {
  if (step === undefined || !Number.isFinite(step)) {
    return 1;
  }
  return Math.min(60, Math.max(1, Math.round(step)));
}

function isDateOnly(value: string, mode: DatePickerMode): boolean {
  return mode === 'date' || /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function emptyRange(): DatePickerRangeResult {
  return {
    start: null,
    end: null,
    value: null,
  };
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0');
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
