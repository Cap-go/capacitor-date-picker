import { WebPlugin } from '@capacitor/core';
import { DEFAULT_FORMAT, dateFromInput, formatDate, inputTypeForMode, inputValue, minMaxValue, sanitizeStep, stepValue, } from './date-format';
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
const FOCUSABLE = 'button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
let titleCounter = 0;
export class DatePickerWeb extends WebPlugin {
    async present(options = {}) {
        const normalized = normalizeOptions(options);
        if (normalized.mode === 'range') {
            const range = await this.presentRange(normalized);
            return { value: range.value };
        }
        return new Promise((resolve) => {
            var _a, _b, _c;
            const input = createInput(normalized);
            input.setAttribute('aria-label', (_a = nonBlank(normalized.title)) !== null && _a !== void 0 ? _a : defaultInputLabel(normalized.mode));
            const overlay = this.createOverlay(normalized.title, normalized.theme);
            const actions = createActions(normalized);
            (_b = overlay.querySelector('[data-capgo-picker-body]')) === null || _b === void 0 ? void 0 : _b.append(input);
            (_c = overlay.querySelector('[data-capgo-picker-actions]')) === null || _c === void 0 ? void 0 : _c.append(actions.cancel, actions.done);
            const close = (value) => {
                var _a;
                // A stale action on an overlay that is already closing (for example Enter on its
                // still-focused Done button) must not close the picker that replaced it.
                if (((_a = this.activePicker) === null || _a === void 0 ? void 0 : _a.overlay) === overlay) {
                    this.closeActive();
                }
                resolve({ value });
            };
            actions.cancel.addEventListener('click', () => close(null));
            actions.done.addEventListener('click', () => {
                const date = dateFromInput(input.value, normalized.mode, normalized.timezone);
                close(date === null ? null : formatDate(date, normalized));
            });
            this.openOverlay(overlay, () => close(null));
            this.focusInput(overlay, input);
        });
    }
    async presentRange(options = {}) {
        const normalized = normalizeOptions(Object.assign(Object.assign({}, options), { mode: 'date' }));
        return new Promise((resolve) => {
            var _a, _b, _c, _d;
            const start = createInput(Object.assign(Object.assign({}, normalized), { date: (_a = options.start) !== null && _a !== void 0 ? _a : options.date, title: options.startTitle }));
            const end = createInput(Object.assign(Object.assign({}, normalized), { date: options.end, title: options.endTitle }));
            const overlay = this.createOverlay(normalized.title, normalized.theme);
            const actions = createActions(normalized);
            const body = overlay.querySelector('[data-capgo-picker-body]');
            body === null || body === void 0 ? void 0 : body.append(wrapInput((_b = options.startTitle) !== null && _b !== void 0 ? _b : 'Start', start), wrapInput((_c = options.endTitle) !== null && _c !== void 0 ? _c : 'End', end));
            (_d = overlay.querySelector('[data-capgo-picker-actions]')) === null || _d === void 0 ? void 0 : _d.append(actions.cancel, actions.done);
            const close = (result) => {
                var _a;
                // A stale action on an overlay that is already closing (for example Enter on its
                // still-focused Done button) must not close the picker that replaced it.
                if (((_a = this.activePicker) === null || _a === void 0 ? void 0 : _a.overlay) === overlay) {
                    this.closeActive();
                }
                resolve(result);
            };
            actions.cancel.addEventListener('click', () => close(emptyRange()));
            actions.done.addEventListener('click', () => {
                const startDate = dateFromInput(start.value, 'date', normalized.timezone);
                const endDate = dateFromInput(end.value, 'date', normalized.timezone);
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
    async hide() {
        // Resolve the pending call with an empty result, matching iOS and Android.
        this.dismissActive();
    }
    async getPluginVersion() {
        return {
            version: 'web',
        };
    }
    createOverlay(title, theme) {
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
        }
        else {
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
        const resetPress = () => {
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
    openOverlay(overlay, resolveEmpty) {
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
    focusInput(overlay, input) {
        requestAnimationFrame(() => {
            var _a, _b;
            // Skip if the picker was hidden or replaced before this frame; focusing a closing
            // overlay would steal focus back from the restored opener.
            if (((_a = this.activePicker) === null || _a === void 0 ? void 0 : _a.overlay) !== overlay) {
                return;
            }
            input.focus({ preventScroll: true });
            try {
                (_b = input.showPicker) === null || _b === void 0 ? void 0 : _b.call(input);
            }
            catch (_c) {
                // showPicker throws without transient user activation (for example when
                // present() is called programmatically); the focused input still works.
            }
        });
    }
    dismissActive() {
        var _a;
        (_a = this.activePicker) === null || _a === void 0 ? void 0 : _a.resolveEmpty();
    }
    closeActive() {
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
        const remove = () => {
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
function ensureStyles() {
    if (document.getElementById(STYLE_ID) !== null) {
        return;
    }
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = STYLES;
    document.head.append(style);
}
/** The focused element, following open shadow roots down to the actual control. */
function deepActiveElement() {
    var _a;
    let active = document.activeElement;
    while ((_a = active === null || active === void 0 ? void 0 : active.shadowRoot) === null || _a === void 0 ? void 0 : _a.activeElement) {
        active = active.shadowRoot.activeElement;
    }
    return active;
}
function trapFocus(container, event) {
    const focusable = Array.from(container.querySelectorAll(FOCUSABLE));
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
    }
    else if (!event.shiftKey && (active === last || !container.contains(active))) {
        event.preventDefault();
        first.focus();
    }
}
function defaultInputLabel(mode) {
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
function normalizeOptions(options) {
    var _a, _b;
    const platform = options;
    const merged = Object.assign(Object.assign({}, options), { format: (_a = platform.format) !== null && _a !== void 0 ? _a : DEFAULT_FORMAT, mode: (_b = platform.mode) !== null && _b !== void 0 ? _b : 'dateAndTime', minuteStep: sanitizeStep(platform.minuteStep) });
    return merged;
}
function createInput(options) {
    const input = document.createElement('input');
    input.type = inputTypeForMode(options.mode);
    input.value = inputValue(options);
    input.min = minMaxValue(options.min, options.mode, options.format, options.timezone);
    input.max = minMaxValue(options.max, options.mode, options.format, options.timezone);
    input.step = stepValue(options);
    input.className = 'capgo-dp-input';
    return input;
}
function createActions(options) {
    var _a, _b;
    const cancel = createButton((_a = options.cancelText) !== null && _a !== void 0 ? _a : 'Cancel');
    const done = createButton((_b = options.doneText) !== null && _b !== void 0 ? _b : 'OK');
    done.dataset.variant = 'primary';
    return { cancel, done };
}
function createButton(label) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.className = 'capgo-dp-button';
    return button;
}
function wrapInput(label, input) {
    const wrapper = document.createElement('label');
    const text = document.createElement('span');
    text.textContent = label;
    text.className = 'capgo-dp-label';
    wrapper.append(text, input);
    return wrapper;
}
function nonBlank(value) {
    return value !== undefined && value.trim().length > 0 ? value : undefined;
}
function emptyRange() {
    return {
        start: null,
        end: null,
        value: null,
    };
}
//# sourceMappingURL=web.js.map