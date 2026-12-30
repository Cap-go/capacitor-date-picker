import { Capacitor } from '@capacitor/core';
import { NativeSurfaceClient, NativeViewController, } from '@capgo/capacitor-native-surface';
import { DatePicker } from './plugin';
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
/**
 * Helper controller for embedding a native iOS `UIDatePicker` / Android `DatePicker`
 * either inside a DOM `<canvas>` with stacked alpha (Mode A, `mode: 'canvas'`)
 * or directly inside an HTML form/container via `same-layer` hosting (Mode B, `mode: 'same-layer'`).
 */
export class DatePickerSurface {
    constructor(target, options = {}) {
        var _a, _b, _c, _d, _e;
        this.client = null;
        this.viewController = null;
        this.changeListener = null;
        this.webInput = null;
        this.started = false;
        this.target = target;
        this.options = options;
        this.mode = (_a = options.mode) !== null && _a !== void 0 ? _a : (target instanceof HTMLCanvasElement ? 'canvas' : 'same-layer');
        this.surfaceId = (_b = options.surfaceId) !== null && _b !== void 0 ? _b : `datepicker_${Math.random().toString(36).slice(2, 10)}`;
        this.config = {
            pickerMode: (_c = options.pickerMode) !== null && _c !== void 0 ? _c : 'date',
            style: (_d = options.style) !== null && _d !== void 0 ? _d : 'inline',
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
        var _a, _b;
        if (this.started)
            return;
        this.started = true;
        if (!Capacitor.isNativePlatform()) {
            this.startWebFallback();
            return;
        }
        this.changeListener = await DatePicker.addListener('datePickerChange', (event) => {
            var _a, _b;
            if (event.surfaceId === this.surfaceId) {
                (_b = (_a = this.options).onChange) === null || _b === void 0 ? void 0 : _b.call(_a, event);
            }
        });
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
        if (!(this.target instanceof HTMLCanvasElement)) {
            this.started = false;
            await this.cleanupListener();
            throw new Error('DatePickerSurface in "canvas" mode requires an HTMLCanvasElement target.');
        }
        this.client = new NativeSurfaceClient(this.target, Object.assign(Object.assign({}, this.options), { surfaceId: this.surfaceId, producer: 'date-picker', alpha: (_b = this.options.alpha) !== null && _b !== void 0 ? _b : true, options: nativeOptions }));
        await this.client.start();
    }
    /**
     * Stops the surface stream or unmounts the inline native view and cleans up listeners.
     */
    async stop() {
        if (!this.started)
            return;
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
    async setDate(date) {
        var _a;
        this.config.date = date;
        if (this.webInput) {
            this.webInput.value = toWebInputValue(date, (_a = this.config.pickerMode) !== null && _a !== void 0 ? _a : 'date');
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
    async update(config) {
        this.config = Object.assign(Object.assign({}, this.config), config);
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
    async sendCommand(command, payload) {
        if (!this.client) {
            return { result: {} };
        }
        return this.client.sendCommand(command, payload);
    }
    async cleanupListener() {
        if (this.changeListener) {
            await this.changeListener.remove().catch(() => undefined);
            this.changeListener = null;
        }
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
            var _a, _b;
            if (!input.value)
                return;
            const parsed = new Date(input.value);
            const timestamp = Number.isNaN(parsed.getTime()) ? Date.now() : parsed.getTime();
            this.config.date = input.value;
            (_b = (_a = this.options).onChange) === null || _b === void 0 ? void 0 : _b.call(_a, {
                surfaceId: this.surfaceId,
                value: input.value,
                timestamp,
            });
        });
        this.target.appendChild(input);
        this.webInput = input;
    }
    configureWebInput(input) {
        var _a, _b, _c;
        const pickerMode = (_a = this.config.pickerMode) !== null && _a !== void 0 ? _a : 'date';
        if (pickerMode === 'time' || pickerMode === 'countDownTimer') {
            input.type = 'time';
        }
        else if (pickerMode === 'yearAndMonth') {
            input.type = 'month';
        }
        else if (pickerMode === 'date') {
            input.type = 'date';
        }
        else {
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
        ctx.fillText(`Native DatePicker (${(_e = this.config.pickerMode) !== null && _e !== void 0 ? _e : 'date'})`, width / 2, height / 2 - 8 * dpr);
        ctx.fillStyle = isDark ? '#94a3b8' : '#475569';
        ctx.font = `400 ${Math.round(13 * dpr)}px system-ui, -apple-system, sans-serif`;
        ctx.fillText((_f = this.config.date) !== null && _f !== void 0 ? _f : new Date().toISOString().slice(0, 10), width / 2, height / 2 + 16 * dpr);
    }
}
function toWebInputValue(value, mode) {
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
//# sourceMappingURL=date-picker-surface.js.map