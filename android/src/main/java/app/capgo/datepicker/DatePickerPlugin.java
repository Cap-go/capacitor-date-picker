package app.capgo.datepicker;

import android.app.Activity;
import android.content.Context;
import app.capgo.nativesurface.core.NativeSurfaceManager;
import app.capgo.nativesurface.core.NativeSurfaceProducerFactory;
import app.capgo.nativesurface.core.NativeSurfaceRegistry;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.lang.ref.WeakReference;
import java.text.ParseException;

@CapacitorPlugin(name = "DatePicker")
public class DatePickerPlugin extends Plugin {

    private final String pluginVersion = "9.1.3";
    private DatePickerOptions options;
    private DatePicker activePicker;
    private DatePickerViewProvider viewProvider;

    @Override
    public void load() {
        super.load();
        options = DatePickerOptions.fromConfig(getConfig());
        Context appContext = getContext() != null ? getContext().getApplicationContext() : null;
        if (appContext != null) {
            NativeSurfaceManager.setApplicationContext(appContext);
        }
        // The registry is process-wide and has no unregister API, so nothing registered may reference this plugin.
        DatePickerViewProvider provider = createViewProvider(options, new WeakReference<>(this));
        viewProvider = provider;
        NativeSurfaceRegistry.registerViewProvider(provider);
        NativeSurfaceRegistry.registerProducer(
            DatePickerSurfaceProducer.PRODUCER_TYPE,
            (NativeSurfaceProducerFactory) () -> new DatePickerSurfaceProducer(provider)
        );
    }

    @Override
    protected void handleOnDestroy() {
        if (viewProvider != null) {
            viewProvider.detach();
            viewProvider = null;
        }
        super.handleOnDestroy();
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

    private void notifyDateChanged(String surfaceId, String formattedValue, long timestampMs) {
        JSObject payload = new JSObject();
        payload.put("surfaceId", surfaceId);
        payload.put("value", formattedValue);
        payload.put("timestamp", timestampMs);
        notifyListeners("datePickerChange", payload);
    }

    @PluginMethod
    public void present(PluginCall call) {
        open(call, false);
    }

    @PluginMethod
    public void presentRange(PluginCall call) {
        open(call, true);
    }

    @PluginMethod
    public void hide(PluginCall call) {
        runOnUiThread(call, () -> {
            if (activePicker != null) {
                activePicker.dismissActive(true);
                activePicker = null;
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void getPluginVersion(PluginCall call) {
        JSObject response = new JSObject();
        response.put("version", pluginVersion);
        call.resolve(response);
    }

    private void open(PluginCall call, boolean range) {
        runOnUiThread(call, () -> openOnUiThread(call, range));
    }

    private void openOnUiThread(PluginCall call, boolean range) {
        try {
            if (activePicker != null) {
                activePicker.dismissActive(true);
                activePicker = null;
            }

            Activity activity = getActivity();
            if (activity == null || activity.isFinishing() || activity.isDestroyed()) {
                call.reject("Unable to access a running Android activity");
                return;
            }

            DatePickerOptions callOptions = options.copyWithCall(call, range);
            activePicker = new DatePicker(callOptions, activity);
            activePicker.open(new Callback(call, range));
        } catch (ParseException exception) {
            call.reject(exception.getMessage());
        } catch (RuntimeException exception) {
            activePicker = null;
            call.reject(exception.getMessage());
        }
    }

    private void runOnUiThread(PluginCall call, Runnable action) {
        Activity activity = getActivity();
        if (activity == null || activity.isFinishing() || activity.isDestroyed()) {
            call.reject("Unable to access a running Android activity");
            return;
        }
        activity.runOnUiThread(action);
    }

    private final class Callback implements DatePickerCallback {

        private final PluginCall call;
        private final boolean range;

        private Callback(PluginCall call, boolean range) {
            this.call = call;
            this.range = range;
        }

        @Override
        public void resolveValue(String value) {
            JSObject response = new JSObject();
            if (range) {
                response.put("start", JSObject.NULL);
                response.put("end", JSObject.NULL);
                response.put("value", JSObject.NULL);
            } else {
                response.put("value", value == null ? JSObject.NULL : value);
            }
            activePicker = null;
            call.resolve(response);
        }

        @Override
        public void resolveRange(String start, String end) {
            JSObject response = new JSObject();
            response.put("start", start == null ? JSObject.NULL : start);
            response.put("end", end == null ? JSObject.NULL : end);
            response.put("value", start == null || end == null ? JSObject.NULL : start + "/" + end);
            activePicker = null;
            call.resolve(response);
        }

        @Override
        public void reject(String message) {
            activePicker = null;
            call.reject(message);
        }
    }
}
