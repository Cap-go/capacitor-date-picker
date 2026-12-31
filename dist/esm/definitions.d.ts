import type { PluginListenerHandle } from '@capacitor/core';
export type DatePickerMode = 'time' | 'date' | 'dateAndTime' | 'countDownTimer' | 'yearAndMonth' | 'range';
export type DatePickerTheme = 'light' | 'dark' | 'auto' | string;
export type DatePickerIosStyle = 'wheels' | 'inline' | 'compact' | 'automatic';
/**
 * Embedded rendering mode for `DatePickerSurface`.
 * - `'canvas'`: Mode A offscreen native picker streamed into a DOM `<canvas>` with stacked alpha.
 * - `'same-layer'`: Mode B genuine inline native `UIDatePicker` / Android `DatePicker` hosted via `NativeViewController`.
 */
export type DatePickerSurfaceMode = 'canvas' | 'same-layer';
/**
 * Picker modes supported by embedded `DatePickerSurface` views.
 */
export type DatePickerSurfacePickerMode = Exclude<DatePickerMode, 'range'>;
/**
 * Capacitor config for `plugins.DatePicker`.
 */
export interface DatePickerConfig extends DatePickerBaseOptions {
    /**
     * Config defaults applied on iOS only.
     */
    ios?: DatePickerIosOptions;
    /**
     * Config defaults applied on Android only.
     */
    android?: DatePickerAndroidOptions;
    /**
     * Default title of the range picker's start step.
     */
    startTitle?: string;
    /**
     * Default title of the range picker's end step.
     */
    endTitle?: string;
    /**
     * Compile in the embedded pickers (`DatePickerSurface`, built on Native Surface).
     * Disabled by default. Run `bunx cap sync` and rebuild the native app after changing it.
     * Nothing else to install: the sync hook adds the native code on Android and on iOS with Swift Package
     * Manager. CocoaPods apps add the Podfile entries from the README.
     * @default false
     */
    nativeSurface?: boolean;
}
export interface DatePickerBaseOptions {
    /**
     * Output and custom input format. Common Unicode/Java patterns and Moment-style
     * aliases such as YYYY-MM-DD are accepted. A full date and time format ending in a
     * literal `Z`, like the default, reads and writes UTC; other formats use `timezone`.
     *
     * @default "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'"
     */
    format?: string;
    /**
     * Locale identifier. If omitted, the device/browser locale is used.
     */
    locale?: string;
    /**
     * Picker mode. On iOS, `yearAndMonth` requires iOS 17.4+ (public `UIDatePicker.Mode.yearAndMonth`) and falls back to `date` on older iOS versions to avoid undocumented UIKit raw values.
     *
     * @default "dateAndTime"
     */
    mode?: DatePickerMode;
    /**
     * Picker theme. `light` and `dark` force a color scheme. `auto` follows the
     * system light/dark setting (iOS, Android, and the web
     * `prefers-color-scheme` media query). On Android, any other value is treated
     * as a dialog theme resource name.
     *
     * @default "light"
     */
    theme?: DatePickerTheme;
    /**
     * IANA timezone identifier, GMT offset, or UTC. Date-only values stay on the
     * chosen calendar day instead of drifting across timezones. ISO values with an
     * offset, such as `2026-05-27T23:00:00Z`, are instants in every mode, even when
     * `format` contains a literal `Z`; other values are wall-clock times.
     */
    timezone?: string;
    /**
     * Dialog title.
     */
    title?: string;
    /**
     * Done button text.
     *
     * @default "OK"
     */
    doneText?: string;
    /**
     * Cancel button text.
     *
     * @default "Cancel"
     */
    cancelText?: string;
    /**
     * Force a 24-hour time picker where the platform allows it.
     */
    is24h?: boolean;
    /**
     * Minute increment for time and dateAndTime modes. For example, 15 yields
     * 00, 15, 30, and 45.
     *
     * @default 1
     */
    minuteStep?: number;
}
export interface DatePickerIosOptions extends DatePickerBaseOptions {
    /**
     * iOS picker style.
     *
     * @default "inline"
     */
    style?: DatePickerIosStyle;
    titleFontColor?: string;
    titleBgColor?: string;
    bgColor?: string;
    /**
     * Picker text color on iOS (applied via `UIDatePicker.tintColor` and `UILabel.textColor` in the picker view hierarchy).
     */
    fontColor?: string;
    buttonBgColor?: string;
    buttonFontColor?: string;
    /**
     * Show date and time in one UIDatePicker when possible.
     */
    mergedDateAndTime?: boolean;
}
export interface DatePickerAndroidOptions extends DatePickerBaseOptions {
    /**
     * Android dialog theme resource name or built-in theme key.
     */
    theme?: DatePickerTheme;
}
export interface DatePickerOptions extends DatePickerBaseOptions {
    /**
     * Minimum selectable value.
     */
    min?: string;
    /**
     * Maximum selectable value.
     */
    max?: string;
    /**
     * Initial selected value.
     */
    date?: string;
    /**
     * Platform-specific iOS options override top-level options.
     */
    ios?: DatePickerIosOptions;
    /**
     * Platform-specific Android options override top-level options.
     */
    android?: DatePickerAndroidOptions;
}
export interface DatePickerRangeOptions extends DatePickerOptions {
    /**
     * Initial range start value.
     */
    start?: string;
    /**
     * Initial range end value.
     */
    end?: string;
    /**
     * Title used while choosing the start date.
     */
    startTitle?: string;
    /**
     * Title used while choosing the end date.
     */
    endTitle?: string;
}
export interface DatePickerResult {
    /**
     * Formatted value. Null means the picker was dismissed.
     */
    value: string | null;
}
export interface DatePickerRangeResult {
    /**
     * Formatted start value. Null means the picker was dismissed.
     */
    start: string | null;
    /**
     * Formatted end value. Null means the picker was dismissed.
     */
    end: string | null;
    /**
     * Convenience "start/end" value when both dates are selected.
     */
    value: string | null;
}
export interface PluginVersionResult {
    version: string;
}
/**
 * Event payload emitted when an embedded native `DatePickerSurface` selection changes.
 */
export interface DatePickerChangeEvent {
    /**
     * Identifier of the surface or inline native view that changed.
     */
    surfaceId: string;
    /**
     * Formatted selected date/time string.
     */
    value: string;
    /**
     * Unix timestamp in milliseconds for the selected date/time.
     */
    timestamp: number;
}
export interface DatePickerPlugin {
    /**
     * Present the date picker.
     */
    present(options?: DatePickerOptions): Promise<DatePickerResult>;
    /**
     * Present a range picker. Native platforms use two native date selections;
     * web shows start and end controls in one dialog.
     */
    presentRange(options?: DatePickerRangeOptions): Promise<DatePickerRangeResult>;
    /**
     * Close the currently visible picker, if any.
     */
    hide(): Promise<void>;
    /**
     * Returns the platform implementation version marker.
     */
    getPluginVersion(): Promise<PluginVersionResult>;
    /**
     * Subscribe to selection changes emitted by embedded native `DatePickerSurface` pickers.
     */
    addListener(eventName: 'datePickerChange', listenerFunc: (event: DatePickerChangeEvent) => void): Promise<PluginListenerHandle>;
    /**
     * Remove all listeners attached to this plugin.
     */
    removeAllListeners(): Promise<void>;
}
