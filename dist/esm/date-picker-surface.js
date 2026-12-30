import { Capacitor } from '@capacitor/core';
import { inputTypeForMode, pad, sanitizeStep, stepValue } from './date-format';
import { DatePicker } from './plugin';
import { formatSurfaceDate, fromInputValue, parseSurfaceDate, toInputRange, toInputValue } from './surface-date';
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
/** Input values, `min` and `max` share one zero-padded format, so they compare as strings. */
function isInRange({ type, value, min, max }) {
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
function alignMinToStep(min, max, minuteStep) {
    const match = /^(?:(\d{4}-\d{2}-\d{2})T)?(\d{2}):(\d{2})$/.exec(min);
    if (match === null)
        return min;
    const [, day, hours, minutes] = match;
    const crossesMidnight = day === undefined && max !== '' && min > max;
    const minute = Math.min(60, Math.ceil(Number(minutes) / minuteStep) * minuteStep);
    const hour = Number(hours) + Math.floor(minute / 60);
    if (hour > 23 && day === undefined)
        return crossesMidnight ? '00:00' : min;
    const time = `${pad(hour % 24)}:${pad(minute % 60)}`;
    const aligned = day === undefined ? time : `${hour > 23 ? nextDay(day) : day}T${time}`;
    return max !== '' && !crossesMidnight && aligned > max ? min : aligned;
}
function nextDay(day) {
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
    constructor(target, options = {}) {
        var _a, _b, _c, _d, _e;
        this.client = null;
        this.viewController = null;
        this.changeListener = null;
        this.webInput = null;
        this.selection = null;
        this.started = false;
        /** Identifies the current start or stop call, so an outdated startup can tell it was superseded. */
        this.generation = 0;
        this.startPromise = null;
        this.stopPromise = null;
        this.target = target;
        this.options = options;
        this.mode = (_a = options.mode) !== null && _a !== void 0 ? _a : (target instanceof HTMLCanvasElement ? 'canvas' : 'same-layer');
        this.surfaceId = (_b = options.surfaceId) !== null && _b !== void 0 ? _b : `datepicker_${Math.random().toString(36).slice(2, 10)}`;
        this.config = {
            pickerMode: (_c = options.pickerMode) !== null && _c !== void 0 ? _c : 'date',
            style: (_d = options.style) !== null && _d !== void 0 ? _d : (options.pickerMode === 'countDownTimer' ? undefined : 'inline'),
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
            }
            finally {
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
        }
        finally {
            if (this.startPromise === attempt) {
                this.startPromise = null;
            }
        }
    }
    async startWeb(generation, pendingStop) {
        try {
            await pendingStop;
            if (generation !== this.generation)
                return;
            this.startWebFallback();
        }
        catch (error) {
            await this.releaseResources();
            if (generation === this.generation) {
                this.started = false;
            }
            throw error;
        }
    }
    async startNative(generation, pendingStop) {
        try {
            await pendingStop;
            if (generation !== this.generation)
                return;
            await this.createNativeResources(generation);
        }
        catch (error) {
            // Leave nothing behind, so a later start() can retry.
            await this.releaseResources();
            if (generation === this.generation) {
                this.started = false;
            }
            throw error;
        }
    }
    async createNativeResources(generation) {
        var _a, _b;
        if (this.mode === 'canvas' && !(this.target instanceof HTMLCanvasElement)) {
            throw new Error('DatePickerSurface in "canvas" mode requires an HTMLCanvasElement target.');
        }
        this.changeListener = await DatePicker.addListener('datePickerChange', (event) => {
            var _a, _b;
            if (event.surfaceId === this.surfaceId) {
                (_b = (_a = this.options).onChange) === null || _b === void 0 ? void 0 : _b.call(_a, event);
            }
        });
        // Loaded on demand: the module needs browser globals, and importing this package must work during SSR.
        const { NativeSurfaceClient, NativeViewController } = await import('@capgo/capacitor-native-surface');
        // stop() waits for this startup and then releases whatever it created.
        if (generation !== this.generation)
            return;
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
        this.client = new NativeSurfaceClient(this.target, Object.assign(Object.assign({}, this.options), { surfaceId: this.surfaceId, producer: 'date-picker', alpha: (_b = this.options.alpha) !== null && _b !== void 0 ? _b : true, options: nativeOptions }));
        await this.client.start();
    }
    /**
     * Stops the surface stream or unmounts the inline native view and cleans up listeners.
     */
    async stop() {
        if (!this.started) {
            await this.stopPromise;
            return;
        }
        this.started = false;
        this.generation += 1;
        const pendingStart = this.startPromise;
        const attempt = (async () => {
            // A startup error is reported by start(); here it only has to settle before the cleanup.
            await (pendingStart === null || pendingStart === void 0 ? void 0 : pendingStart.catch(() => undefined));
            await this.releaseResources();
        })();
        this.stopPromise = attempt;
        try {
            await attempt;
        }
        finally {
            if (this.stopPromise === attempt) {
                this.stopPromise = null;
            }
        }
    }
    async releaseResources() {
        const { changeListener, webInput, viewController, client } = this;
        this.changeListener = null;
        this.webInput = null;
        this.viewController = null;
        this.client = null;
        webInput === null || webInput === void 0 ? void 0 : webInput.remove();
        await (changeListener === null || changeListener === void 0 ? void 0 : changeListener.remove().catch(() => undefined));
        await (viewController === null || viewController === void 0 ? void 0 : viewController.unmount());
        await (client === null || client === void 0 ? void 0 : client.stop());
    }
    /**
     * Programmatically updates the selected date on an active Mode A canvas surface (or web fallback).
     * Rejects when the native picker cannot apply the date.
     */
    async setDate(date) {
        if (this.client) {
            const { result } = await this.client.sendCommand('setDate', { date });
            if ((result === null || result === void 0 ? void 0 : result.ok) === false) {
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
            var _a, _b, _c;
            if (!input.value)
                return;
            const current = this.selectedDate();
            const selected = fromInputValue(input.value, this.config, current !== null && current !== void 0 ? current : new Date());
            if (selected === null ||
                !input.checkValidity() ||
                !isInRange(input) ||
                !this.isInstantInRange(input, selected) ||
                !this.matchesMinuteStep(input)) {
                // Restore last valid value so the visible input stays within min/max/minuteStep bounds.
                input.value = current ? toInputValue(current, (_a = this.config.pickerMode) !== null && _a !== void 0 ? _a : 'date', this.config.timezone) : '';
                return;
            }
            this.config.date = selected.toISOString();
            this.selection = { source: this.config.date, date: selected };
            (_c = (_b = this.options).onChange) === null || _c === void 0 ? void 0 : _c.call(_b, {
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
    isInstantInRange(input, selected) {
        if (input.type !== 'datetime-local')
            return true;
        const min = parseSurfaceDate(this.config.min, this.config, selected);
        const max = parseSurfaceDate(this.config.max, this.config, selected);
        // The input has no seconds, so the minute that contains min is selectable.
        const afterMin = min === null || selected.getTime() > min.getTime() - 60000;
        return afterMin && (max === null || selected <= max);
    }
    matchesMinuteStep(input) {
        var _a;
        const minute = (_a = /(?:^|T)\d{2}:(\d{2})/.exec(input.value)) === null || _a === void 0 ? void 0 : _a[1];
        // An unaligned min is only kept when no step fits in the range, so it stays selectable.
        return (minute === undefined || input.value === input.min || Number(minute) % sanitizeStep(this.config.minuteStep) === 0);
    }
    selectedDate() {
        // A value picked in the web input is already an instant; do not read it with the custom format.
        if (this.selection !== null && this.selection.source === this.config.date) {
            return this.selection.date;
        }
        return parseSurfaceDate(this.config.date, this.config);
    }
    configureWebInput(input) {
        var _a, _b, _c;
        const pickerMode = (_a = this.config.pickerMode) !== null && _a !== void 0 ? _a : 'date';
        const { timezone } = this.config;
        const selected = this.selectedDate();
        const reference = selected !== null && selected !== void 0 ? selected : new Date();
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
        }
        else {
            // Date and month inputs count steps in days and months.
            input.removeAttribute('step');
        }
        if (this.config.date) {
            input.value = toInputValue(selected, pickerMode, timezone);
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
        this.pinCanvasLayout(rect);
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
        ctx.fillText(`Native DatePicker (${(_e = this.config.pickerMode) !== null && _e !== void 0 ? _e : 'date'})`, width / 2, height / 2 - 8 * dpr);
        ctx.fillStyle = isDark ? '#94a3b8' : '#475569';
        ctx.font = `400 ${Math.round(13 * dpr)}px system-ui, -apple-system, sans-serif`;
        ctx.fillText((_f = this.config.date) !== null && _f !== void 0 ? _f : new Date().toISOString().slice(0, 10), width / 2, height / 2 + 16 * dpr);
    }
    /**
     * Without CSS dimensions a canvas is laid out at its backing size, so scaling the backing size by
     * the pixel ratio would enlarge it on every redraw. Pin the original layout size in that case.
     */
    pinCanvasLayout(before) {
        const after = this.target.getBoundingClientRect();
        if (this.options.width === undefined && before.width > 0 && Math.abs(after.width - before.width) > 1) {
            this.target.style.width = `${before.width}px`;
        }
        if (this.options.height === undefined && before.height > 0 && Math.abs(after.height - before.height) > 1) {
            this.target.style.height = `${before.height}px`;
        }
    }
}
//# sourceMappingURL=date-picker-surface.js.map