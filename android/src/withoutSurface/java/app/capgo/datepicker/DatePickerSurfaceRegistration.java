package app.capgo.datepicker;

import android.content.Context;
import com.getcapacitor.Bridge;
import java.lang.ref.WeakReference;

final class DatePickerSurfaceRegistration {

    private DatePickerSurfaceRegistration() {}

    static Runnable register(Context context, Bridge bridge, DatePickerOptions baseOptions, WeakReference<DatePickerPlugin> pluginRef) {
        // Built without Native Surface: set plugins.DatePicker.nativeSurface to true and run cap sync to add it.
        return null;
    }
}
