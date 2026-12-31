package app.capgo.datepicker;

import android.content.Context;
import app.capgo.nativesurface.core.NativeSurfaceManager;
import app.capgo.nativesurface.core.NativeSurfaceProducerFactory;
import app.capgo.nativesurface.core.NativeSurfaceRegistry;
import app.capgo.nativesurface.plugin.CapacitorNativeSurfacePlugin;
import com.getcapacitor.Bridge;
import java.lang.ref.WeakReference;

final class DatePickerSurfaceRegistration {

    private DatePickerSurfaceRegistration() {}

    /** Registers the embedded date picker surface. Returns the cleanup to run when the plugin is destroyed. */
    static Runnable register(Context context, Bridge bridge, DatePickerOptions baseOptions, WeakReference<DatePickerPlugin> pluginRef) {
        // Apps turn this on with plugins.DatePicker.nativeSurface; they never register NativeSurface themselves.
        CapacitorNativeSurfacePlugin.ensureRegistered(bridge);
        Context appContext = context != null ? context.getApplicationContext() : null;
        if (appContext != null) {
            NativeSurfaceManager.setApplicationContext(appContext);
        }
        // The registry is process-wide and has no unregister API, so nothing registered may reference this plugin.
        DatePickerViewProvider provider = createViewProvider(baseOptions, pluginRef);
        NativeSurfaceRegistry.registerViewProvider(provider);
        NativeSurfaceRegistry.registerProducer(
            DatePickerSurfaceProducer.PRODUCER_TYPE,
            (NativeSurfaceProducerFactory) () -> new DatePickerSurfaceProducer(provider)
        );
        return provider::detach;
    }

    /** Static, so the provider captures the options snapshot and the weak reference only. */
    static DatePickerViewProvider createViewProvider(DatePickerOptions baseOptions, WeakReference<DatePickerPlugin> pluginRef) {
        return new DatePickerViewProvider(
            () -> baseOptions,
            (surfaceId, formattedValue, timestampMs) -> {
                DatePickerPlugin plugin = pluginRef.get();
                if (plugin != null) {
                    plugin.notifyDateChanged(surfaceId, formattedValue, timestampMs);
                }
            }
        );
    }
}
