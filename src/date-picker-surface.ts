import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import type {
  NativeSurfaceClient,
  NativeSurfaceClientOptions,
  NativeViewController,
  NativeViewPlacement,
  SendSurfaceCommandResult,
} from '@capgo/capacitor-native-surface';

import { inputTypeForMode, pad, sanitizeStep, stepValue } from './date-format';
import type {
  DatePickerChangeEvent,
  DatePickerIosStyle,
  DatePickerSurfaceMode,
  DatePickerSurfacePickerMode,
  DatePickerTheme,
} from './definitions';
import { DatePicker } from './plugin';
import { formatSurfaceDate, fromInputValue, parseSurfaceDate, toInputRange, toInputValue } from './surface-date';

/**
 * Dynamic picker options that can be applied when creating or updating a `DatePickerSurface`.
 */
export interface DatePickerSurfaceConfig {
  /**
   * Picker mode (`'date'`, `'time'`, `'dateAndTime'`, `'countDownTimer'`, or `'yearAndMonth'`).
   *
   * @default 'date'
   */
  pickerMode?: DatePickerSurfacePickerMode;
  /**
   * iOS `UIDatePicker` style (`'inline'`, `'wheels'`, `'compact'`, or `'automatic'`).
   * `countDownTimer` always uses `'wheels'`, the only style iOS supports for it.
   *
   * @default 'inline'
   */
  style?: DatePickerIosStyle;
  /**
   * Initial or updated selected date/time string.
   */
  date?: string;
  /**
   * Minimum selectable date/time string.
   */
  min?: string;
  /**
   * Maximum selectable date/time string.
   */
  max?: string;
  /**
   * Picker color theme (`'light'`, `'dark'`, `'auto'`, or Android theme resource name).
   *
   * @default 'light'
   */
  theme?: DatePickerTheme;
  /**
   * Output and custom input date format.
   */
  format?: string;
  /**
   * Locale identifier (e.g. `'en-US'`, `'fr-FR'`).
   */
  locale?: string;
  /**
   * IANA timezone identifier, GMT offset, or `'UTC'`.
   */
  timezone?: string;
  /**
   * Force 24-hour time formatting where supported.
   */
  is24h?: boolean;
  /**
   * Minute increment for time pickers (e.g. `15`).
   */
  minuteStep?: number;
  /**
   * Optional background color hex string (defaults to transparent).
   */
  bgColor?: string;
  /**
   * Optional iOS picker font/tint color hex string.
   */
  fontColor?: string;
}

/**
 * Configuration options for `DatePickerSurface`.
 */
export interface DatePickerSurfaceOptions
  extends Omit<NativeSurfaceClientOptions, 'producer'>, DatePickerSurfaceConfig {
  /**
   * Rendering mode:
   * - `'canvas'`: Mode A offscreen native picker streamed into `<canvas>` with stacked alpha (`producer: 'date-picker'`).
   * - `'same-layer'`: Mode B genuine inline native picker hosted via `NativeViewController` (`viewType: 'date-picker-view'`).
   *
   * Defaults to `'canvas'` when the target is an `HTMLCanvasElement`, otherwise `'same-layer'`.
   */
  mode?: DatePickerSurfaceMode;
  /**
   * Mode B placement strategy when `mode` is `'same-layer'`.
   *
   * @default 'same-layer'
   */
  placement?: NativeViewPlacement;
  /**
   * Optional enclosing overflow scroll container for Mode B `'same-layer'` attachment.
   */
  scrollContainer?: HTMLElement | null;
  /**
   * Callback invoked whenever the user changes the selected date or time.
   */
  onChange?: (event: DatePickerChangeEvent) => void;
}

function serializePickerConfig(config: DatePickerSurfaceConfig): Record<string, string> {
  const payload: Record<string, string> = {};
  if (config.pickerMode !== undefined) payload.mode = config.pickerMode;
  if (config.style !== undefined) payload.style = config.style;
  if (config.date !== undefined) payload.date = config.date;
  if (config.min !== undefined) payload.min = config.min;
  if (config.max !== undefined) payload.max = config.max;
  if (config.theme !== undefined) payload.theme = config.theme;
  if (config.format !== undefined) payload.format = config.format;
  if (config.locale !== undefined) payload.locale = config.locale;
  if (config.timezone !== undefined) payload.timezone = config.timezone;
  if (config.is24h !== undefined) payload.is24h = config.is24h ? 'true' : 'false';
  if (config.minuteStep !== undefined) payload.minuteStep = String(config.minuteStep);
  if (config.bgColor !== undefined) payload.bgColor = config.bgColor;
  if (config.fontColor !== undefined) payload.fontColor = config.fontColor;
  return payload;
}

/** Input values, `min` and `max` share one zero-padded format, so they compare as strings. */
function isInRange({ type, value, min, max }: HTMLInputElement): boolean {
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
function alignMinToStep(min: string, max: string, minuteStep: number): string {
  const match = /^(?:(\d{4}-\d{2}-\d{2})T)?(\d{2}):(\d{2})$/.exec(min);
  if (match === null) return min;
  const [, day, hours, minutes] = match;
  const crossesMidnight = day === undefined && max !== '' && min > max;
  const minute = Math.min(60, Math.ceil(Number(minutes) / minuteStep) * minuteStep);
  const hour = Number(hours) + Math.floor(minute / 60);
  if (hour > 23 && day === undefined) return crossesMidnight ? '00:00' : min;

  const time = `${pad(hour % 24)}:${pad(minute % 60)}`;
  const aligned = day === undefined ? time : `${hour > 23 ? nextDay(day) : day}T${time}`;
  return max !== '' && !crossesMidnight && aligned > max ? min : aligned;
}

function nextDay(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

/**
 * Helper controller for embedding a native iOS `UIDatePicker` / Android `DatePicker`
 * either inside a DOM `<canvas>` with stacked alpha (Mode A, `mode: 'canvas'`)
 * or directly inside an HTML form/container via `same-layer` hosting (Mode B, `mode: 'same-layer'`).
 */
export class DatePickerSurface {
  public readonly surfaceId: string;
  public readonly mode: DatePickerSurfaceMode;

  private readonly target: HTMLElement;
  private readonly options: DatePickerSurfaceOptions;
  private config: DatePickerSurfaceConfig;

  private client: NativeSurfaceClient | null = null;
  private viewController: NativeViewController | null = null;
  private changeListener: PluginListenerHandle | null = null;
  private webInput: HTMLInputElement | null = null;
  private selection: { source: string; date: Date } | null = null;
  private started = false;
  /** Identifies the current start or stop call, so an outdated startup can tell it was superseded. */
  private generation = 0;
  private startPromise: Promise<void> | null = null;
  private stopPromise: Promise<void> | null = null;

  constructor(target: HTMLCanvasElement | HTMLElement, options: DatePickerSurfaceOptions = {}) {
    this.target = target;
    this.options = options;
    this.mode = options.mode ?? (target instanceof HTMLCanvasElement ? 'canvas' : 'same-layer');
    this.surfaceId = options.surfaceId ?? `datepicker_${Math.random().toString(36).slice(2, 10)}`;
    this.config = {
      pickerMode: options.pickerMode ?? 'date',
      style: options.style ?? (options.pickerMode === 'countDownTimer' ? undefined : 'inline'),
      date: options.date,
      min: options.min,
      max: options.max,
      theme: options.theme ?? 'light',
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
  public async start(): Promise<void> {
    if (this.started) {
      await this.startPromise;
      return;
    }
    this.started = true;

    if (!Capacitor.isNativePlatform()) {
      this.generation += 1;
      const attempt = this.startWeb(this.generation, this.stopPromise);
      this.startPromise = attempt;
      try {
        await attempt;
      } finally {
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
    } finally {
      if (this.startPromise === attempt) {
        this.startPromise = null;
      }
    }
  }

  private async startWeb(generation: number, pendingStop: Promise<void> | null): Promise<void> {
    try {
      await pendingStop;
      if (generation !== this.generation) return;
      this.startWebFallback();
    } catch (error) {
      await this.releaseResources();
      if (generation === this.generation) {
        this.started = false;
      }
      throw error;
    }
  }

  private async startNative(generation: number, pendingStop: Promise<void> | null): Promise<void> {
    try {
      await pendingStop;
      if (generation !== this.generation) return;
      await this.createNativeResources(generation);
    } catch (error) {
      // Leave nothing behind, so a later start() can retry.
      await this.releaseResources();
      if (generation === this.generation) {
        this.started = false;
      }
      throw error;
    }
  }

  private async createNativeResources(generation: number): Promise<void> {
    if (this.mode === 'canvas' && !(this.target instanceof HTMLCanvasElement)) {
      throw new Error('DatePickerSurface in "canvas" mode requires an HTMLCanvasElement target.');
    }

    this.changeListener = await DatePicker.addListener('datePickerChange', (event: DatePickerChangeEvent) => {
      if (event.surfaceId === this.surfaceId) {
        this.options.onChange?.(event);
      }
    });
    // Loaded on demand: the module needs browser globals, and importing this package must work during SSR.
    const { NativeSurfaceClient, NativeViewController } = await import('@capgo/capacitor-native-surface');
    // stop() waits for this startup and then releases whatever it created.
    if (generation !== this.generation) return;

    const nativeOptions: Record<string, string> = {
      ...this.options.options,
      ...serializePickerConfig(this.config),
    };

    if (this.mode === 'same-layer') {
      this.viewController = new NativeViewController(this.target, {
        surfaceId: this.surfaceId,
        viewType: 'date-picker-view',
        placement: this.options.placement ?? 'same-layer',
        scrollContainer: this.options.scrollContainer,
        options: nativeOptions,
      });
      await this.viewController.mount();
      return;
    }

    this.client = new NativeSurfaceClient(this.target as HTMLCanvasElement, {
      ...this.options,
      surfaceId: this.surfaceId,
      producer: 'date-picker',
      alpha: this.options.alpha ?? true,
      options: nativeOptions,
    });
    await this.client.start();
  }

  /**
   * Stops the surface stream or unmounts the inline native view and cleans up listeners.
   */
  public async stop(): Promise<void> {
    if (!this.started) {
      await this.stopPromise;
      return;
    }
    this.started = false;
    this.generation += 1;

    const pendingStart = this.startPromise;
    const attempt = (async () => {
      // A startup error is reported by start(); here it only has to settle before the cleanup.
      await pendingStart?.catch(() => undefined);
      await this.releaseResources();
    })();
    this.stopPromise = attempt;
    try {
      await attempt;
    } finally {
      if (this.stopPromise === attempt) {
        this.stopPromise = null;
      }
    }
  }

  private async releaseResources(): Promise<void> {
    const { changeListener, webInput, viewController, client } = this;
    this.changeListener = null;
    this.webInput = null;
    this.viewController = null;
    this.client = null;

    webInput?.remove();
    await changeListener?.remove().catch(() => undefined);
    await viewController?.unmount();
    await client?.stop();
  }

  /**
   * Programmatically updates the selected date on an active Mode A canvas surface (or web fallback).
   * Rejects when the native picker cannot apply the date.
   */
  public async setDate(date: string): Promise<void> {
    if (this.client) {
      const { result } = await this.client.sendCommand('setDate', { date });
      if (result?.ok === false) {
        throw new Error(typeof result.error === 'string' ? result.error : `Unable to set date: ${date}`);
      }
    }
    this.config.date = date;

    if (this.webInput) {
      this.configureWebInput(this.webInput);
      return;
    }

    if (!Capacitor.isNativePlatform()) {
      this.drawWebCanvasFallback();
    }
  }

  /**
   * Updates picker options (mode, style, date, min, max, theme, etc.) on an active Mode A canvas surface.
   */
  public async update(config: DatePickerSurfaceConfig): Promise<void> {
    this.config = { ...this.config, ...config };

    if (this.webInput) {
      this.configureWebInput(this.webInput);
      return;
    }

    if (!Capacitor.isNativePlatform()) {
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
  public async setVisible(visible: boolean): Promise<void> {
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
  public async syncGeometry(): Promise<void> {
    if (this.viewController) {
      await this.viewController.syncGeometry();
    }
  }

  /**
   * Forces an immediate offscreen redraw when running in Mode A (`canvas`).
   */
  public async redraw(): Promise<void> {
    if (!Capacitor.isNativePlatform()) {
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
  public async sendCommand(command: string, payload?: Record<string, string>): Promise<SendSurfaceCommandResult> {
    if (!this.client) {
      return { result: {} };
    }
    return this.client.sendCommand(command, payload);
  }

  private startWebFallback(): void {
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
      if (!input.value) return;
      const current = this.selectedDate();
      const selected = fromInputValue(input.value, this.config, current ?? new Date());
      if (
        selected === null ||
        !input.checkValidity() ||
        !isInRange(input) ||
        !this.isInstantInRange(input, selected) ||
        !this.matchesMinuteStep(input)
      ) {
        // Restore last valid value so the visible input stays within min/max/minuteStep bounds.
        input.value = current ? toInputValue(current, this.config.pickerMode ?? 'date', this.config.timezone) : '';
        return;
      }
      this.config.date = selected.toISOString();
      this.selection = { source: this.config.date, date: selected };
      this.options.onChange?.({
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
  private isInstantInRange(input: HTMLInputElement, selected: Date): boolean {
    if (input.type !== 'datetime-local') return true;
    const min = parseSurfaceDate(this.config.min, this.config, selected);
    const max = parseSurfaceDate(this.config.max, this.config, selected);
    // The input has no seconds, so the minute that contains min is selectable.
    const afterMin = min === null || selected.getTime() > min.getTime() - 60_000;
    return afterMin && (max === null || selected <= max);
  }

  private matchesMinuteStep(input: HTMLInputElement): boolean {
    const minute = /(?:^|T)\d{2}:(\d{2})/.exec(input.value)?.[1];
    // An unaligned min is only kept when no step fits in the range, so it stays selectable.
    return (
      minute === undefined || input.value === input.min || Number(minute) % sanitizeStep(this.config.minuteStep) === 0
    );
  }

  private selectedDate(): Date | null {
    // A value picked in the web input is already an instant; do not read it with the custom format.
    if (this.selection !== null && this.selection.source === this.config.date) {
      return this.selection.date;
    }
    return parseSurfaceDate(this.config.date, this.config);
  }

  private configureWebInput(input: HTMLInputElement): void {
    const pickerMode = this.config.pickerMode ?? 'date';
    const { timezone } = this.config;
    const selected = this.selectedDate();
    const reference = selected ?? new Date();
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
    } else {
      // Date and month inputs count steps in days and months.
      input.removeAttribute('step');
    }
    if (this.config.date) {
      input.value = toInputValue(selected, pickerMode, timezone);
    }

    const isDark = this.config.theme === 'dark';
    input.style.colorScheme = isDark ? 'dark' : this.config.theme === 'auto' ? 'light dark' : 'light';
    input.style.background = this.config.bgColor ?? (isDark ? '#1c1c1e' : '#ffffff');
    input.style.color = this.config.fontColor ?? (isDark ? '#f2f2f7' : '#111827');
  }

  private drawWebCanvasFallback(): void {
    if (!(this.target instanceof HTMLCanvasElement)) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.target.getBoundingClientRect();
    const width = this.options.width ?? Math.max(240, Math.round((rect.width || 320) * dpr));
    const height = this.options.height ?? Math.max(160, Math.round((rect.height || 240) * dpr));
    this.target.width = width;
    this.target.height = height;
    this.pinCanvasLayout(rect);

    const ctx = this.target.getContext('2d', { alpha: true });
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);

    const isDark = this.config.theme === 'dark';
    const alpha = this.options.alpha ?? true;
    if (!alpha || this.config.bgColor) {
      ctx.fillStyle = this.config.bgColor ?? (isDark ? '#1c1c1e' : '#ffffff');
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
    ctx.fillText(`Native DatePicker (${this.config.pickerMode ?? 'date'})`, width / 2, height / 2 - 8 * dpr);

    ctx.fillStyle = isDark ? '#94a3b8' : '#475569';
    ctx.font = `400 ${Math.round(13 * dpr)}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(this.config.date ?? new Date().toISOString().slice(0, 10), width / 2, height / 2 + 16 * dpr);
  }

  /**
   * Without CSS dimensions a canvas is laid out at its backing size, so scaling the backing size by
   * the pixel ratio would enlarge it on every redraw. Pin the original layout size in that case.
   */
  private pinCanvasLayout(before: DOMRect): void {
    const after = this.target.getBoundingClientRect();
    if (this.options.width === undefined && before.width > 0 && Math.abs(after.width - before.width) > 1) {
      this.target.style.width = `${before.width}px`;
    }
    if (this.options.height === undefined && before.height > 0 && Math.abs(after.height - before.height) > 1) {
      this.target.style.height = `${before.height}px`;
    }
  }
}
