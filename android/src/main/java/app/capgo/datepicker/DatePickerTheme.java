package app.capgo.datepicker;

import android.content.Context;
import android.content.res.Configuration;

final class DatePickerTheme {

    // DeviceDefault follows the device's own dialog styling: Material You shapes and dynamic
    // color on Android 12+, and the OEM look elsewhere, instead of the frozen API 21 Material theme.
    static final int LIGHT = android.R.style.Theme_DeviceDefault_Light_Dialog_Alert;
    static final int DARK = android.R.style.Theme_DeviceDefault_Dialog_Alert;

    private DatePickerTheme() {}

    static int get(String theme, Context context) {
        int builtIn = builtIn(theme, isNightMode(context));
        if (builtIn != 0) {
            return builtIn;
        }

        int resourceId = context.getResources().getIdentifier(theme, "style", context.getPackageName());
        return resourceId == 0 ? LIGHT : resourceId;
    }

    /**
     * Resolves the built-in theme keys. Returns 0 when {@code theme} is a custom style resource name.
     */
    static int builtIn(String theme, boolean nightMode) {
        if (theme == null || theme.equals("light")) {
            return LIGHT;
        }
        if (theme.equals("dark")) {
            return DARK;
        }
        if (theme.equals("auto")) {
            return nightMode ? DARK : LIGHT;
        }
        if (theme.equals("spinnerLight")) {
            return android.R.style.Theme_Holo_Light_Dialog;
        }
        if (theme.equals("spinnerDark")) {
            return android.R.style.Theme_Holo_Dialog;
        }
        return 0;
    }

    private static boolean isNightMode(Context context) {
        int uiMode = context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return uiMode == Configuration.UI_MODE_NIGHT_YES;
    }
}
