import { registerPlugin } from '@capacitor/core';
export const DatePicker = registerPlugin('DatePicker', {
    web: () => import('./web').then((m) => new m.DatePickerWeb()),
});
//# sourceMappingURL=plugin.js.map