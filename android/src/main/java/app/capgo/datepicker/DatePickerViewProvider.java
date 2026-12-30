package app.capgo.datepicker;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Color;
import android.view.ContextThemeWrapper;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TimePicker;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import app.capgo.nativesurface.core.NativeViewProvider;
import java.text.ParseException;
import java.util.Calendar;
import java.util.Date;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Mode B {@link NativeViewProvider} hosting an inline Android {@link android.widget.DatePicker}
 * and/or {@link TimePicker} ({@code viewType = "date-picker-view"}).
 */
public final class DatePickerViewProvider implements NativeViewProvider {

    public static final String VIEW_TYPE = "date-picker-view";

    public interface OnDateChangeListener {
        void onDateChanged(@NonNull String surfaceId, @NonNull String formattedValue, long timestampMs);
    }

    public interface BaseOptionsSupplier {
        @NonNull
        DatePickerOptions get();
    }

    private final BaseOptionsSupplier baseOptionsSupplier;
    private final OnDateChangeListener onDateChangeListener;
    private final ConcurrentHashMap<String, DatePickerSurfaceView> activeViews = new ConcurrentHashMap<>();

    public DatePickerViewProvider(@NonNull BaseOptionsSupplier baseOptionsSupplier, @Nullable OnDateChangeListener onDateChangeListener) {
        this.baseOptionsSupplier = baseOptionsSupplier;
        this.onDateChangeListener = onDateChangeListener;
    }

    @NonNull
    @Override
    public String getViewType() {
        return VIEW_TYPE;
    }

    @NonNull
    @Override
    public View createView(@NonNull Context context, @NonNull String surfaceId, @NonNull Map<String, String> options) {
        DatePickerOptions resolved = baseOptionsSupplier.get().copyWithSurfaceOptions(options);
        DatePickerSurfaceView view = new DatePickerSurfaceView(context, surfaceId, resolved, onDateChangeListener);
        activeViews.put(surfaceId, view);
        return view;
    }

    @Override
    public void destroyView(@NonNull String surfaceId, @NonNull View view) {
        activeViews.remove(surfaceId);
    }

    @Nullable
    DatePickerSurfaceView getActiveView(@NonNull String surfaceId) {
        return activeViews.get(surfaceId);
    }

    static final class DatePickerSurfaceView extends FrameLayout {

        private final String surfaceId;
        private final OnDateChangeListener onDateChangeListener;
        private DatePickerOptions options;
        private Calendar selectedCalendar;
        private boolean updatingProgrammatically = false;

        @Nullable
        private Runnable onVisualChange;

        DatePickerSurfaceView(
            @NonNull Context context,
            @NonNull String surfaceId,
            @NonNull DatePickerOptions initialOptions,
            @Nullable OnDateChangeListener onDateChangeListener
        ) {
            super(context);
            this.surfaceId = surfaceId;
            this.options = initialOptions;
            this.onDateChangeListener = onDateChangeListener;
            this.selectedCalendar = calendarFor(initialOptions.date != null ? initialOptions.date : new Date(), initialOptions);
            rebuildView();
        }

        void setOnVisualChange(@Nullable Runnable onVisualChange) {
            this.onVisualChange = onVisualChange;
        }

        void applyOptions(@NonNull Map<String, String> surfaceOptions) {
            this.options = this.options.copyWithSurfaceOptions(surfaceOptions);
            if (surfaceOptions.containsKey("date") && this.options.date != null) {
                this.selectedCalendar = calendarFor(this.options.date, this.options);
            } else {
                this.selectedCalendar = calendarFor(this.selectedCalendar.getTime(), this.options);
            }
            rebuildView();
            notifyVisualChange();
        }

        boolean setDate(@NonNull String dateString) {
            try {
                Date parsed = DateParser.parse(dateString, options);
                if (parsed == null) {
                    return false;
                }
                options.date = parsed;
                selectedCalendar = calendarFor(parsed, options);
                rebuildView();
                notifyVisualChange();
                return true;
            } catch (ParseException ignored) {
                return false;
            }
        }

        private void rebuildView() {
            updatingProgrammatically = true;
            try {
                removeAllViews();
                applyBackground();

                Context themedContext = themedLocalizedContext(getContext(), options);
                String mode = options.mode != null ? options.mode : "dateAndTime";

                if (mode.equals("time") || mode.equals("countDownTimer")) {
                    TimePicker timePicker = buildTimePicker(themedContext);
                    addView(
                        timePicker,
                        new LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER)
                    );
                } else if (mode.equals("date") || mode.equals("yearAndMonth")) {
                    android.widget.DatePicker datePicker = buildDatePicker(themedContext);
                    addView(
                        datePicker,
                        new LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER)
                    );
                } else {
                    ScrollView scrollView = new ScrollView(themedContext);
                    scrollView.setFillViewport(true);
                    LinearLayout stack = new LinearLayout(themedContext);
                    stack.setOrientation(LinearLayout.VERTICAL);
                    stack.setGravity(Gravity.CENTER_HORIZONTAL);

                    android.widget.DatePicker datePicker = buildDatePicker(themedContext);
                    TimePicker timePicker = buildTimePicker(themedContext);
                    stack.addView(
                        datePicker,
                        new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT)
                    );
                    stack.addView(
                        timePicker,
                        new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT)
                    );

                    scrollView.addView(stack, new LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
                    addView(scrollView, new LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
                }
            } finally {
                updatingProgrammatically = false;
            }
            requestLayout();
            invalidate();
        }

        private void applyBackground() {
            if (options.bgColor != null && !options.bgColor.isEmpty()) {
                try {
                    setBackgroundColor(Color.parseColor(options.bgColor));
                    return;
                } catch (IllegalArgumentException ignored) {
                    // Fall through to transparent background.
                }
            }
            setBackgroundColor(Color.TRANSPARENT);
        }

        private android.widget.DatePicker buildDatePicker(@NonNull Context themedContext) {
            android.widget.DatePicker datePicker = new android.widget.DatePicker(themedContext);
            if (options.min != null) {
                datePicker.setMinDate(options.min.getTime());
            }
            if (options.max != null) {
                datePicker.setMaxDate(options.max.getTime());
            }
            datePicker.init(
                selectedCalendar.get(Calendar.YEAR),
                selectedCalendar.get(Calendar.MONTH),
                selectedCalendar.get(Calendar.DAY_OF_MONTH),
                (view, year, monthOfYear, dayOfMonth) -> {
                    if (updatingProgrammatically) {
                        return;
                    }
                    Date updated = DatePicker.combineDateAndTime(
                        options.timeZoneValue(),
                        options.localeValue(),
                        year,
                        monthOfYear,
                        dayOfMonth,
                        selectedCalendar.getTime()
                    );
                    selectedCalendar.setTime(updated);
                    options.date = updated;
                    emitChange(updated);
                    notifyVisualChange();
                }
            );
            return datePicker;
        }

        private TimePicker buildTimePicker(@NonNull Context themedContext) {
            TimePicker timePicker = new TimePicker(themedContext);
            timePicker.setIs24HourView(options.is24h);
            int initialHour = selectedCalendar.get(Calendar.HOUR_OF_DAY);
            int initialMinute = snapMinute(selectedCalendar.get(Calendar.MINUTE), options.minuteStep);
            timePicker.setHour(initialHour);
            timePicker.setMinute(initialMinute);
            timePicker.setOnTimeChangedListener((view, hourOfDay, minute) -> {
                if (updatingProgrammatically) {
                    return;
                }
                int snapped = snapMinute(minute, options.minuteStep);
                selectedCalendar.set(Calendar.HOUR_OF_DAY, hourOfDay);
                selectedCalendar.set(Calendar.MINUTE, snapped);
                selectedCalendar.set(Calendar.SECOND, 0);
                selectedCalendar.set(Calendar.MILLISECOND, 0);
                Date updated = selectedCalendar.getTime();
                options.date = updated;
                emitChange(updated);
                notifyVisualChange();
            });
            return timePicker;
        }

        private void emitChange(@NonNull Date date) {
            if (onDateChangeListener == null) {
                return;
            }
            String formatted = DateParser.format(date, options);
            if (formatted != null) {
                onDateChangeListener.onDateChanged(surfaceId, formatted, date.getTime());
            }
        }

        private void notifyVisualChange() {
            if (onVisualChange != null) {
                onVisualChange.run();
            }
        }

        private static Calendar calendarFor(@NonNull Date date, @NonNull DatePickerOptions options) {
            Calendar calendar = Calendar.getInstance(options.timeZoneValue(), options.localeValue());
            calendar.setTime(date);
            return calendar;
        }

        private static Context themedLocalizedContext(@NonNull Context base, @NonNull DatePickerOptions options) {
            int themeRes = DatePickerTheme.get(options.theme, base);
            Configuration configuration = new Configuration(base.getResources().getConfiguration());
            configuration.setLocale(options.localeValue());
            ContextThemeWrapper wrapper = new ContextThemeWrapper(base, themeRes);
            wrapper.applyOverrideConfiguration(configuration);
            return wrapper;
        }

        private static int snapMinute(int minute, int step) {
            if (step <= 1) {
                return minute;
            }
            int snapped = Math.round((float) minute / step) * step;
            return Math.min(59, Math.max(0, snapped % 60));
        }
    }
}
