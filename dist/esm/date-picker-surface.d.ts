import type { NativeSurfaceClientOptions, NativeViewPlacement, SendSurfaceCommandResult } from '@capgo/capacitor-native-surface';
import type { DatePickerChangeEvent, DatePickerIosStyle, DatePickerSurfaceMode, DatePickerSurfacePickerMode, DatePickerTheme } from './definitions';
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
export interface DatePickerSurfaceOptions extends Omit<NativeSurfaceClientOptions, 'producer'>, DatePickerSurfaceConfig {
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
/**
 * Helper controller for embedding a native iOS `UIDatePicker` / Android `DatePicker`
 * either inside a DOM `<canvas>` with stacked alpha (Mode A, `mode: 'canvas'`)
 * or directly inside an HTML form/container via `same-layer` hosting (Mode B, `mode: 'same-layer'`).
 */
export declare class DatePickerSurface {
    readonly surfaceId: string;
    readonly mode: DatePickerSurfaceMode;
    private readonly target;
    private readonly options;
    private config;
    private client;
    private viewController;
    private changeListener;
    private webInput;
    private selection;
    private started;
    /** Identifies the current start or stop call, so an outdated startup can tell it was superseded. */
    private generation;
    private startPromise;
    private stopPromise;
    constructor(target: HTMLCanvasElement | HTMLElement, options?: DatePickerSurfaceOptions);
    /**
     * Starts the embedded native date picker surface (Mode A canvas stream or Mode B inline view),
     * or mounts a web preview fallback when running outside a native runtime.
     */
    start(): Promise<void>;
    private startWeb;
    private startNative;
    private createNativeResources;
    /**
     * Stops the surface stream or unmounts the inline native view and cleans up listeners.
     */
    stop(): Promise<void>;
    private releaseResources;
    /**
     * Programmatically updates the selected date on an active Mode A canvas surface (or web fallback).
     * Rejects when the native picker cannot apply the date.
     */
    setDate(date: string): Promise<void>;
    /**
     * Updates picker options (mode, style, date, min, max, theme, etc.) on an active Mode A canvas surface.
     */
    update(config: DatePickerSurfaceConfig): Promise<void>;
    /**
     * Shows or hides a Mode B (`same-layer`) inline native view without destroying its state.
     */
    setVisible(visible: boolean): Promise<void>;
    /**
     * Synchronizes the Mode B (`same-layer`) native view bounds with the current DOM layout.
     */
    syncGeometry(): Promise<void>;
    /**
     * Forces an immediate offscreen redraw when running in Mode A (`canvas`).
     */
    redraw(): Promise<void>;
    /**
     * Sends a raw command to the active Mode A `date-picker` producer.
     */
    sendCommand(command: string, payload?: Record<string, string>): Promise<SendSurfaceCommandResult>;
    private startWebFallback;
    /**
     * Wall-clock strings do not order instants around a DST change, so a date and time is also checked
     * as an instant. The other input types only constrain the part of the value they show.
     */
    private isInstantInRange;
    private matchesMinuteStep;
    private selectedDate;
    private configureWebInput;
    private drawWebCanvasFallback;
    /**
     * Without CSS dimensions a canvas is laid out at its backing size, so scaling the backing size by
     * the pixel ratio would enlarge it on every redraw. Pin the original layout size in that case.
     */
    private pinCanvasLayout;
}
