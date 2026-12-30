package app.capgo.datepicker;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Color;
import android.view.ContextThemeWrapper;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.NumberPicker;
import android.widget.ScrollView;
import android.widget.TimePicker;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import app.capgo.nativesurface.core.NativeViewProvider;
import java.text.ParseException;
import java.util.Calendar;
import java.util.Date;
import java.util.Map;
import java.util.TimeZone;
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

    @Nullable
    private volatile OnDateChangeListener onDateChangeListener;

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
        DatePickerSurfaceView view = new DatePickerSurfaceView(context, surfaceId, resolved, this::dispatchDateChange);
        activeViews.put(surfaceId, view);
        return view;
    }

    @Override
    public void destroyView(@NonNull String surfaceId, @NonNull View view) {
        activeViews.remove(surfaceId);
    }

    private void dispatchDateChange(@NonNull String surfaceId, @NonNull String formattedValue, long timestampMs) {
        OnDateChangeListener listener = onDateChangeListener;
        if (listener != null) {
            listener.onDateChanged(surfaceId, formattedValue, timestampMs);
        }
    }

    /** Drops the listener and the views, which hold the Activity context, when the owning plugin is destroyed. */
    void detach() {
        onDateChangeListener = null;
        activeViews.clear();
    }

    boolean isDetached() {
        return onDateChangeListener == null && activeViews.isEmpty();
    }

    @Nullable
    DatePickerSurfaceView getActiveView(@NonNull String surfaceId) {
        return activeViews.get(surfaceId);
    }

    static final class DatePickerSurfaceView extends FrameLayout {

        private static final long TYPING_SYNC_DELAY_MS = 800L;

        private final String surfaceId;
        private final OnDateChangeListener onDateChangeListener;
        private DatePickerOptions options;
        private Calendar selectedCalendar;
        private boolean updatingProgrammatically = false;
        private final Runnable syncWidgets = this::syncWidgets;

        @Nullable
        private android.widget.DatePicker activeDatePicker;

        @Nullable
        private TimePicker activeTimePicker;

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
            this.selectedCalendar = selectionFor(initialOptions.date != null ? initialOptions.date : new Date(), initialOptions);
            rebuildView();
        }

        void setOnVisualChange(@Nullable Runnable onVisualChange) {
            this.onVisualChange = onVisualChange;
        }

        void applyOptions(@NonNull Map<String, String> surfaceOptions) {
            this.options = this.options.copyWithSurfaceOptions(surfaceOptions);
            if (surfaceOptions.containsKey("date") && this.options.date != null) {
                this.selectedCalendar = selectionFor(this.options.date, this.options);
            } else {
                this.selectedCalendar = selectionFor(this.selectedCalendar.getTime(), this.options);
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
                selectedCalendar = selectionFor(parsed, options);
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
                removeCallbacks(syncWidgets);
                activeDatePicker = null;
                activeTimePicker = null;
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
                datePicker.setMinDate(widgetDay(options.min, false));
            }
            if (options.max != null) {
                datePicker.setMaxDate(widgetDay(options.max, true));
            }
            datePicker.init(
                selectedCalendar.get(Calendar.YEAR),
                selectedCalendar.get(Calendar.MONTH),
                selectedCalendar.get(Calendar.DAY_OF_MONTH),
                (view, year, monthOfYear, dayOfMonth) -> {
                    if (updatingProgrammatically) {
                        return;
                    }
                    commitSelection(
                        DatePicker.combineDateAndTime(
                            options.timeZoneValue(),
                            options.localeValue(),
                            year,
                            monthOfYear,
                            dayOfMonth,
                            selectedCalendar.getTime()
                        )
                    );
                }
            );
            activeDatePicker = datePicker;
            return datePicker;
        }

        private TimePicker buildTimePicker(@NonNull Context themedContext) {
            TimePicker timePicker = new TimePicker(themedContext);
            timePicker.setIs24HourView(options.is24h);
            timePicker.setHour(selectedCalendar.get(Calendar.HOUR_OF_DAY));
            timePicker.setMinute(selectedCalendar.get(Calendar.MINUTE));
            timePicker.setOnTimeChangedListener((view, hourOfDay, minute) -> {
                if (updatingProgrammatically) {
                    return;
                }
                Calendar candidate = (Calendar) selectedCalendar.clone();
                candidate.set(Calendar.HOUR_OF_DAY, hourOfDay);
                candidate.set(Calendar.MINUTE, minute);
                candidate.set(Calendar.SECOND, 0);
                candidate.set(Calendar.MILLISECOND, 0);
                Date selected = candidate.getTime();
                if (hasMinuteSpinner(view) && !isTyping(view)) {
                    selected = DatePickerSelection.expandSpinnerMove(selectedCalendar.getTime(), selected, options);
                }
                commitSelection(selected);
            });
            activeTimePicker = timePicker;
            return timePicker;
        }

        /** Stores the normalized selection, shows it in the widgets, and emits it when it changed. */
        private void commitSelection(@NonNull Date candidate) {
            Date updated = DatePickerSelection.normalize(candidate, options);
            boolean changed = !updated.equals(selectedCalendar.getTime());
            selectedCalendar.setTime(updated);
            options.date = updated;

            removeCallbacks(syncWidgets);
            if (activeTimePicker != null && isTyping(activeTimePicker)) {
                // Rewriting a field between two typed digits would make values such as 45 impossible to enter.
                postDelayed(syncWidgets, TYPING_SYNC_DELAY_MS);
            } else {
                syncWidgets();
            }

            if (changed) {
                emitChange(updated);
            }
            notifyVisualChange();
        }

        private void syncWidgets() {
            boolean wasUpdating = updatingProgrammatically;
            updatingProgrammatically = true;
            try {
                if (activeDatePicker != null) {
                    activeDatePicker.updateDate(
                        selectedCalendar.get(Calendar.YEAR),
                        selectedCalendar.get(Calendar.MONTH),
                        selectedCalendar.get(Calendar.DAY_OF_MONTH)
                    );
                }
                if (activeTimePicker != null) {
                    activeTimePicker.setHour(selectedCalendar.get(Calendar.HOUR_OF_DAY));
                    activeTimePicker.setMinute(selectedCalendar.get(Calendar.MINUTE));
                }
            } finally {
                updatingProgrammatically = wasUpdating;
            }
        }

        private static boolean isTyping(@NonNull TimePicker timePicker) {
            return timePicker.isAttachedToWindow() && timePicker.findFocus() instanceof EditText;
        }

        private static boolean hasMinuteSpinner(@NonNull TimePicker timePicker) {
            int minuteId = timePicker.getResources().getIdentifier("minute", "id", "android");
            return minuteId != 0 && timePicker.findViewById(minuteId) instanceof NumberPicker;
        }

        /** The framework widget reads its limits in the device timezone; keep the configured calendar day. */
        private long widgetDay(@NonNull Date bound, boolean endOfDay) {
            Calendar source = DatePickerSelection.calendar(bound, options);
            Calendar day = Calendar.getInstance(TimeZone.getDefault());
            day.clear();
            day.set(source.get(Calendar.YEAR), source.get(Calendar.MONTH), source.get(Calendar.DAY_OF_MONTH));
            if (endOfDay) {
                day.add(Calendar.DAY_OF_MONTH, 1);
                day.add(Calendar.MILLISECOND, -1);
            }
            return day.getTimeInMillis();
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

        private static Calendar selectionFor(@NonNull Date date, @NonNull DatePickerOptions options) {
            return DatePickerSelection.calendar(DatePickerSelection.normalize(date, options), options);
        }

        private static Context themedLocalizedContext(@NonNull Context base, @NonNull DatePickerOptions options) {
            int themeRes = DatePickerTheme.get(options.theme, base);
            Configuration configuration = new Configuration(base.getResources().getConfiguration());
            configuration.setLocale(options.localeValue());
            ContextThemeWrapper wrapper = new ContextThemeWrapper(base, themeRes);
            wrapper.applyOverrideConfiguration(configuration);
            return wrapper;
        }
    }
}
