package app.capgo.datepicker;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import app.capgo.nativesurface.core.AndroidViewSurfaceProducer;
import app.capgo.nativesurface.core.NativeSurfaceConfig;
import java.lang.ref.WeakReference;
import java.util.HashMap;
import java.util.Map;

/**
 * Mode A {@link AndroidViewSurfaceProducer} rendering a native Android DatePicker/TimePicker
 * offscreen into a DOM {@code <canvas>} with stacked alpha and MotionEvent touch forwarding
 * ({@code producerType = "date-picker"}).
 */
public final class DatePickerSurfaceProducer extends AndroidViewSurfaceProducer {

    public static final String PRODUCER_TYPE = "date-picker";

    private final DatePickerViewProvider viewProvider;

    @Nullable
    private Handler mainHandler;

    private WeakReference<DatePickerViewProvider.DatePickerSurfaceView> surfaceViewRef;

    public DatePickerSurfaceProducer(@NonNull DatePickerViewProvider viewProvider) {
        super(PRODUCER_TYPE);
        this.viewProvider = viewProvider;
    }

    private Handler getMainHandler() {
        if (mainHandler == null) {
            mainHandler = new Handler(Looper.getMainLooper());
        }
        return mainHandler;
    }

    @Nullable
    @Override
    protected View makeView(@NonNull Context context, @NonNull NativeSurfaceConfig config) {
        View view = viewProvider.createView(context, config.getSurfaceId(), config.getOptions());
        if (view instanceof DatePickerViewProvider.DatePickerSurfaceView) {
            DatePickerViewProvider.DatePickerSurfaceView surfaceView = (DatePickerViewProvider.DatePickerSurfaceView) view;
            surfaceView.setOnVisualChange(this::setNeedsRender);
            surfaceViewRef = new WeakReference<>(surfaceView);
        }
        return view;
    }

    @Override
    protected void destroyView(@NonNull View view, @NonNull NativeSurfaceConfig config) {
        surfaceViewRef = null;
        viewProvider.destroyView(config.getSurfaceId(), view);
    }

    @Nullable
    @Override
    public Map<String, Object> handleCommand(@NonNull String command, @NonNull Map<String, String> payload) {
        if ("setDate".equals(command)) {
            String dateValue = payload.get("date");
            if (dateValue == null || dateValue.isEmpty()) {
                Map<String, Object> error = new HashMap<>();
                error.put("ok", false);
                error.put("error", "date is required");
                return error;
            }
            getMainHandler().post(() -> {
                DatePickerViewProvider.DatePickerSurfaceView view = surfaceViewRef != null ? surfaceViewRef.get() : null;
                if (view != null) {
                    view.setDate(dateValue);
                    setNeedsRender();
                }
            });
            Map<String, Object> ok = new HashMap<>();
            ok.put("ok", true);
            return ok;
        }
        if ("update".equals(command) || "configure".equals(command)) {
            Map<String, String> copy = new HashMap<>(payload);
            getMainHandler().post(() -> {
                DatePickerViewProvider.DatePickerSurfaceView view = surfaceViewRef != null ? surfaceViewRef.get() : null;
                if (view != null) {
                    view.applyOptions(copy);
                    setNeedsRender();
                }
            });
            Map<String, Object> ok = new HashMap<>();
            ok.put("ok", true);
            return ok;
        }
        if ("redraw".equals(command) || "refresh".equals(command)) {
            setNeedsRender();
            Map<String, Object> ok = new HashMap<>();
            ok.put("ok", true);
            return ok;
        }
        return super.handleCommand(command, payload);
    }
}
