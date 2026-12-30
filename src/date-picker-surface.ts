import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import {
  NativeSurfaceClient,
  NativeViewController,
  type NativeSurfaceClientOptions,
  type NativeViewPlacement,
  type SendSurfaceCommandResult,
} from '@capgo/capacitor-native-surface';

import type {
  DatePickerChangeEvent,
  DatePickerIosStyle,
  DatePickerSurfaceMode,
  DatePickerSurfacePickerMode,
  DatePickerTheme,
} from './definitions';
import { DatePicker } from './plugin';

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
  private started = false;

  constructor(target: HTMLCanvasElement | HTMLElement, options: DatePickerSurfaceOptions = {}) {
    this.target = target;
    this.options = options;
    this.mode = options.mode ?? (target instanceof HTMLCanvasElement ? 'canvas' : 'same-layer');
    this.surfaceId = options.surfaceId ?? `datepicker_${Math.random().toString(36).slice(2, 10)}`;
    this.config = {
      pickerMode: options.pickerMode ?? 'date',
      style: options.style ?? 'inline',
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
    if (this.started) return;
    this.started = true;

    if (!Capacitor.isNativePlatform()) {
      this.startWebFallback();
      return;
    }

    this.changeListener = await DatePicker.addListener('datePickerChange', (event: DatePickerChangeEvent) => {
      if (event.surfaceId === this.surfaceId) {
        this.options.onChange?.(event);
      }
    });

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

    if (!(this.target instanceof HTMLCanvasElement)) {
      this.started = false;
      await this.cleanupListener();
      throw new Error('DatePickerSurface in "canvas" mode requires an HTMLCanvasElement target.');
    }

    this.client = new NativeSurfaceClient(this.target, {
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
    if (!this.started) return;
    this.started = false;

    await this.cleanupListener();

    if (this.webInput) {
      this.webInput.remove();
      this.webInput = null;
    }

    if (this.viewController) {
      await this.viewController.unmount();
      this.viewController = null;
    }

    if (this.client) {
      await this.client.stop();
      this.client = null;
    }
  }

  /**
   * Programmatically updates the selected date on an active Mode A canvas surface (or web fallback).
   */
  public async setDate(date: string): Promise<void> {
    this.config.date = date;

    if (this.webInput) {
      this.webInput.value = toWebInputValue(date, this.config.pickerMode ?? 'date');
      return;
    }

    if (!Capacitor.isNativePlatform()) {
      this.drawWebCanvasFallback();
      return;
    }

    if (this.client) {
      await this.client.sendCommand('setDate', { date });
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

  private async cleanupListener(): Promise<void> {
    if (this.changeListener) {
      await this.changeListener.remove().catch(() => undefined);
      this.changeListener = null;
    }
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
      const parsed = new Date(input.value);
      const timestamp = Number.isNaN(parsed.getTime()) ? Date.now() : parsed.getTime();
      this.config.date = input.value;
      this.options.onChange?.({
        surfaceId: this.surfaceId,
        value: input.value,
        timestamp,
      });
    });

    this.target.appendChild(input);
    this.webInput = input;
  }

  private configureWebInput(input: HTMLInputElement): void {
    const pickerMode = this.config.pickerMode ?? 'date';
    if (pickerMode === 'time' || pickerMode === 'countDownTimer') {
      input.type = 'time';
    } else if (pickerMode === 'yearAndMonth') {
      input.type = 'month';
    } else if (pickerMode === 'date') {
      input.type = 'date';
    } else {
      input.type = 'datetime-local';
    }

    if (this.config.date) {
      input.value = toWebInputValue(this.config.date, pickerMode);
    }
    if (this.config.min) {
      input.min = toWebInputValue(this.config.min, pickerMode);
    }
    if (this.config.max) {
      input.max = toWebInputValue(this.config.max, pickerMode);
    }
    if (this.config.minuteStep && this.config.minuteStep > 1) {
      input.step = String(this.config.minuteStep * 60);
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

    const ctx = this.target.getContext('2d', { alpha: true });
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);

    const isDark = this.config.theme === 'dark';
    const alpha = this.options.alpha ?? true;
    if (!alpha || this.config.bgColor) {
      ctx.fillStyle = this.config.bgColor ?? (isDark ? '#1c1c1e' : '#ffffff');
      ctx.fillRect(0, 0, width, height);
    }

    const pad = Math.round(16 * dpr);
    const cardW = width - pad * 2;
    const cardH = height - pad * 2;
    ctx.fillStyle = isDark ? 'rgba(28, 28, 30, 0.92)' : 'rgba(255, 255, 255, 0.94)';
    ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.35)' : 'rgba(15, 23, 42, 0.14)';
    ctx.lineWidth = Math.max(1, dpr);
    ctx.beginPath();
    ctx.roundRect(pad, pad, cardW, cardH, 16 * dpr);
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
}

function toWebInputValue(value: string, mode: DatePickerSurfacePickerMode): string {
  if (mode === 'date') {
    return value.slice(0, 10);
  }
  if (mode === 'yearAndMonth') {
    return value.slice(0, 7);
  }
  if (mode === 'time' || mode === 'countDownTimer') {
    const timeMatch = /(\d{2}:\d{2})/.exec(value);
    return timeMatch ? timeMatch[1] : value;
  }
  return value.slice(0, 16);
}
