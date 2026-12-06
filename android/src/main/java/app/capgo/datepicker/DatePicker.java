package app.capgo.datepicker;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.DatePickerDialog;
import android.app.Dialog;
import android.app.TimePickerDialog;
import android.content.Context;
import android.content.res.Configuration;
import android.view.ContextThemeWrapper;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.NumberPicker;
import android.widget.TimePicker;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

class DatePicker {

    /**
     * Widest a picker dialog with the portrait layout (header above the calendar or clock) gets, so it
     * stays compact on unfolded foldables and tablets.
     */
    private static final int MAX_PORTRAIT_DIALOG_WIDTH_DP = 400;
    /**
     * Widest a picker dialog with the landscape layout (header beside the calendar or clock) gets. That
     * layout needs more room: the clock alone takes about 328dp with its margins.
     */
    private static final int MAX_LANDSCAPE_DIALOG_WIDTH_DP = 560;
    /** Space kept between the dialog and the screen edges on narrow screens. */
    private static final int DIALOG_MARGIN_DP = 16;

    private final DatePickerOptions options;
    private final Context context;
    private final int theme;
    private Dialog activeDialog;
    private DatePickerCallback activeCallback;

    DatePicker(DatePickerOptions options, Context context) {
        this.options = options;
        this.context = context;
        this.theme = DatePickerTheme.get(options.theme, context);
    }

    void open(DatePickerCallback callback) {
        activeCallback = callback;

        if (options.range) {
            launchRange(callback);
            return;
        }

        if (options.mode.equals("time") || options.mode.equals("countDownTimer")) {
            launchTime(options.date == null ? new Date() : options.date, callback);
            return;
        }

        launchDate(
            options.title,
            options.date == null ? new Date() : options.date,
            options.min,
            options.max,
            (selectedDate) -> {
                if (options.mode.equals("dateAndTime")) {
                    launchTime(selectedDate, callback);
                } else {
                    callback.resolveValue(DateParser.format(selectedDate, options));
                }
            },
            callback
        );
    }

    void dismissActive(boolean resolve) {
        if (resolve && activeCallback != null) {
            activeCallback.resolveValue(null);
        }

        if (activeDialog != null) {
            activeDialog.dismiss();
            activeDialog = null;
        }
    }

    private void launchRange(DatePickerCallback callback) {
        Date initialStart = options.start == null ? options.date : options.start;
        launchDate(
            titleOrDefault(options.startTitle, options.title, "Start date"),
            initialStart == null ? new Date() : initialStart,
            options.min,
            options.max,
            (startDate) -> {
                Date minEnd = latest(options.min, startDate);
                Date initialEnd = options.end == null ? startDate : options.end;
                launchDate(
                    titleOrDefault(options.endTitle, options.title, "End date"),
                    initialEnd,
                    minEnd,
                    options.max,
                    (endDate) -> {
                        // The end dialog's minimum only stops an earlier day; on the start day itself the
                        // end seed's time of day can still be earlier than the start. Never return an end
                        // before the start: clamp it to the start.
                        Date end = latest(startDate, endDate);
                        callback.resolveRange(DateParser.format(startDate, options), DateParser.format(end, options));
                    },
                    callback
                );
            },
            callback
        );
    }

    private void launchDate(String title, Date initialDate, Date min, Date max, DateSelection selection, DatePickerCallback callback) {
        Calendar initial = calendar(initialDate);
        launchDate(
            title,
            initial.get(Calendar.YEAR),
            initial.get(Calendar.MONTH),
            initial.get(Calendar.DAY_OF_MONTH),
            initialDate,
            min,
            max,
            selection,
            callback
        );
    }

    /**
     * Opens a date dialog showing {@code year}/{@code month}/{@code day}. The time of day of the
     * selected date always comes from {@code timeSeed}, kept apart from the displayed day, so reopening
     * the dialog (see {@code rebuildNarrower}) never shifts the time, for example across a DST change.
     */
    private void launchDate(
        String title,
        int year,
        int month,
        int day,
        Date timeSeed,
        Date min,
        Date max,
        DateSelection selection,
        DatePickerCallback callback
    ) {
        DatePickerDialog dialog = new DatePickerDialog(
            localizedContext(),
            theme,
            (view, selectedYear, selectedMonth, selectedDay) ->
                selection.onSelected(
                    combineDateAndTime(options.timeZoneValue(), options.localeValue(), selectedYear, selectedMonth, selectedDay, timeSeed)
                ),
            year,
            month,
            day
        );

        if (title != null) {
            dialog.setTitle(title);
        }
        if (min != null) {
            dialog.getDatePicker().setMinDate(min.getTime());
        }
        if (max != null) {
            dialog.getDatePicker().setMaxDate(max.getTime());
        }

        // The framework calendar keeps the cell widths of its month pages when its window gets narrower
        // while it is open, which clips the last weekday column. Reopen it at the new width instead,
        // keeping the date the user has selected so far.
        Runnable rebuildNarrower = () -> {
            android.widget.DatePicker picker = dialog.getDatePicker();
            // Commit a value typed into a spinner field (spinner themes) before reading it, as the
            // framework's own OK handler does; otherwise the rebuild would drop the pending edit.
            picker.clearFocus();
            int shownYear = picker.getYear();
            int shownMonth = picker.getMonth();
            int shownDay = picker.getDayOfMonth();
            dialog.dismiss();
            launchDate(title, shownYear, shownMonth, shownDay, timeSeed, min, max, selection, callback);
        };
        configureDialog(dialog, callback, rebuildNarrower);
        showDialog(dialog);
    }

    private void launchTime(Date initialDate, DatePickerCallback callback) {
        Calendar calendar = calendar(initialDate);
        int minute = minuteForStep(calendar.get(Calendar.MINUTE), false).minute;

        TimePickerDialog dialog = new TimePickerDialog(
            localizedContext(),
            theme,
            (view, hourOfDay, selectedMinute) -> {
                MinuteValue minuteValue = minuteForStep(selectedMinute, true);
                calendar.set(Calendar.HOUR_OF_DAY, (hourOfDay + minuteValue.hourCarry) % 24);
                calendar.set(Calendar.MINUTE, minuteValue.minute);
                calendar.set(Calendar.SECOND, 0);
                calendar.set(Calendar.MILLISECOND, 0);
                callback.resolveValue(DateParser.format(calendar.getTime(), options));
            },
            calendar.get(Calendar.HOUR_OF_DAY),
            minute,
            options.is24h
        );

        if (options.title != null) {
            dialog.setTitle(options.title);
        }

        dialog.setOnShowListener((view) -> {
            configureButtons(dialog, callback);
            applyMinuteStep(dialog, minute);
            fillDialogWidth(dialog, null);
        });
        dialog.setOnCancelListener((view) -> callback.resolveValue(null));
        showDialog(dialog);
    }

    private void configureDialog(DatePickerDialog dialog, DatePickerCallback callback, Runnable rebuildNarrower) {
        dialog.setOnShowListener((view) -> {
            configureButtons(dialog, callback);
            fillDialogWidth(dialog, rebuildNarrower);
        });
        dialog.setOnCancelListener((view) -> callback.resolveValue(null));
    }

    private void configureButtons(AlertDialog dialog, DatePickerCallback callback) {
        Button doneButton = dialog.getButton(Dialog.BUTTON_POSITIVE);
        Button cancelButton = dialog.getButton(Dialog.BUTTON_NEGATIVE);

        if (doneButton != null && options.doneText != null) {
            doneButton.setText(options.doneText);
        }
        if (cancelButton != null) {
            if (options.cancelText != null) {
                cancelButton.setText(options.cancelText);
            }
            cancelButton.setOnClickListener((view) -> {
                callback.resolveValue(null);
                dialog.dismiss();
            });
        }
    }

    private void showDialog(Dialog dialog) {
        activeDialog = dialog;
        dialog.setOnDismissListener((view) -> {
            if (activeDialog == dialog) {
                activeDialog = null;
            }
        });
        dialog.show();
    }

    /**
     * Sizes the dialog to the screen it is on: the full width minus a margin on a phone, but capped on a
     * wide screen such as an unfolded foldable or a tablet, where a full-width dialog would leave the
     * fixed-width calendar or clock stranded in a huge empty card. The cap follows the layout variant the
     * dialog was inflated with (the landscape variant puts the header beside the picker and needs more
     * room); that variant does not change while the dialog is open, so it is read once here.
     * The width is recomputed whenever the activity window resizes (fold, unfold, rotation,
     * multi-window), because the activity keeps running and the dialog is not recreated. When the dialog
     * would get narrower and {@code rebuildNarrower} is set, that action runs instead (after the current
     * layout pass), for pickers that cannot re-lay out at a smaller width.
     */
    private void fillDialogWidth(Dialog dialog, Runnable rebuildNarrower) {
        Window window = dialog.getWindow();
        // A dialog dismissed between show() and this on-show callback must not register the host
        // listener: its dismiss listener has already run, so nothing would ever remove it.
        if (window == null || !dialog.isShowing()) {
            return;
        }
        boolean landscapeLayout = dialog.getContext().getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE;
        int maxWidthDp = landscapeLayout ? MAX_LANDSCAPE_DIALOG_WIDTH_DP : MAX_PORTRAIT_DIALOG_WIDTH_DP;
        int[] currentWidth = {applyDialogWidth(window, maxWidthDp)};

        View host = hostDecorView();
        if (host == null) {
            return;
        }
        View.OnLayoutChangeListener resizeListener = (view, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom) -> {
            if (right - left == oldRight - oldLeft || !dialog.isShowing()) {
                return;
            }
            int width = dialogWidth(maxWidthDp);
            if (rebuildNarrower != null && width < currentWidth[0]) {
                view.post(() -> {
                    if (dialog.isShowing()) {
                        rebuildNarrower.run();
                    }
                });
                return;
            }
            currentWidth[0] = applyDialogWidth(window, maxWidthDp);
        };
        host.addOnLayoutChangeListener(resizeListener);
        dialog.setOnDismissListener((view) -> {
            host.removeOnLayoutChangeListener(resizeListener);
            if (activeDialog == dialog) {
                activeDialog = null;
            }
        });
    }

    /** Applies {@link #dialogWidth(int)} to the window and returns it. */
    private int applyDialogWidth(Window window, int maxWidthDp) {
        int width = dialogWidth(maxWidthDp);
        window.setLayout(width, WindowManager.LayoutParams.WRAP_CONTENT);
        return width;
    }

    /** The host width minus the side margins, capped at {@code maxWidthDp}. */
    private int dialogWidth(int maxWidthDp) {
        float density = context.getResources().getDisplayMetrics().density;
        int available = hostWidth() - Math.round(2 * DIALOG_MARGIN_DP * density);
        int maxWidth = Math.round(maxWidthDp * density);
        return available > 0 ? Math.min(available, maxWidth) : WindowManager.LayoutParams.MATCH_PARENT;
    }

    private int hostWidth() {
        View host = hostDecorView();
        if (host != null && host.getWidth() > 0) {
            return host.getWidth();
        }
        return context.getResources().getDisplayMetrics().widthPixels;
    }

    private View hostDecorView() {
        if (context instanceof Activity) {
            Window window = ((Activity) context).getWindow();
            return window == null ? null : window.getDecorView();
        }
        return null;
    }

    private void applyMinuteStep(TimePickerDialog dialog, int initialMinute) {
        if (options.minuteStep <= 1) {
            return;
        }

        int minutePickerId = context.getResources().getIdentifier("minute", "id", "android");
        NumberPicker minutePicker = dialog.findViewById(minutePickerId);
        if (minutePicker == null) {
            return;
        }

        int[] values = minuteValues();
        String[] labels = new String[values.length];
        for (int i = 0; i < values.length; i++) {
            labels[i] = String.format(Locale.US, "%02d", values[i]);
        }

        int selectedIndex = nearestMinuteIndex(values, initialMinute);
        minutePicker.setDisplayedValues(null);
        minutePicker.setMinValue(0);
        minutePicker.setMaxValue(values.length - 1);
        minutePicker.setDisplayedValues(labels);
        minutePicker.setValue(selectedIndex);

        int timePickerId = context.getResources().getIdentifier("timePicker", "id", "android");
        TimePicker timePicker = dialog.findViewById(timePickerId);
        if (timePicker != null) {
            timePicker.setMinute(values[selectedIndex]);
        }

        minutePicker.setOnValueChangedListener((picker, oldValue, newValue) -> {
            if (timePicker != null) {
                timePicker.setMinute(values[newValue]);
            }
        });
    }

    private int[] minuteValues() {
        int length = Math.max(1, (int) Math.ceil(60d / options.minuteStep));
        int[] values = new int[length];
        for (int i = 0; i < length; i++) {
            values[i] = Math.min(59, i * options.minuteStep);
        }
        return values;
    }

    private int nearestMinuteIndex(int[] values, int minute) {
        int selectedIndex = 0;
        int smallestDistance = 60;
        for (int i = 0; i < values.length; i++) {
            int distance = Math.abs(values[i] - minute);
            if (distance < smallestDistance) {
                selectedIndex = i;
                smallestDistance = distance;
            }
        }
        return selectedIndex;
    }

    private MinuteValue minuteForStep(int minute, boolean roundUp) {
        if (options.minuteStep <= 1) {
            return new MinuteValue(minute, 0);
        }

        int snapped = roundUp
            ? Math.round((float) minute / options.minuteStep) * options.minuteStep
            : (minute / options.minuteStep) * options.minuteStep;
        if (snapped >= 60) {
            return new MinuteValue(0, 1);
        }
        return new MinuteValue(snapped, 0);
    }

    /**
     * The given calendar day at the time of day of {@code timeSeed}, both read in {@code timeZone}.
     * Fields are set on a calendar instead of adding millisecond offsets, so a DST change between the
     * two days keeps the wall-clock time.
     */
    static Date combineDateAndTime(TimeZone timeZone, Locale locale, int year, int month, int day, Date timeSeed) {
        Calendar seed = Calendar.getInstance(timeZone, locale);
        seed.setTime(timeSeed);
        Calendar combined = Calendar.getInstance(timeZone, locale);
        combined.clear();
        combined.set(year, month, day, seed.get(Calendar.HOUR_OF_DAY), seed.get(Calendar.MINUTE), seed.get(Calendar.SECOND));
        combined.set(Calendar.MILLISECOND, seed.get(Calendar.MILLISECOND));
        return combined.getTime();
    }

    private Calendar calendar(Date date) {
        Calendar calendar = Calendar.getInstance(options.timeZoneValue(), options.localeValue());
        calendar.setTime(date);
        return calendar;
    }

    /**
     * A themed context with the requested locale, built from the activity's current configuration each
     * time a dialog opens, so a dialog opened after a fold, unfold or rotation sees the current screen
     * size instead of the one captured when the picker was first opened.
     */
    private Context localizedContext() {
        return localizedContext(context, options.localeValue(), theme);
    }

    private Context localizedContext(Context base, Locale locale, int theme) {
        Configuration configuration = new Configuration(base.getResources().getConfiguration());
        configuration.setLocale(locale);
        ContextThemeWrapper wrapper = new ContextThemeWrapper(base, theme);
        wrapper.applyOverrideConfiguration(configuration);
        return wrapper;
    }

    /** The later of the two dates; {@code second} when {@code first} is null. */
    static Date latest(Date first, Date second) {
        if (first == null) {
            return second;
        }
        return first.after(second) ? first : second;
    }

    private String titleOrDefault(String value, String fallback, String defaultValue) {
        if (value != null) {
            return value;
        }
        return fallback == null ? defaultValue : fallback;
    }

    private interface DateSelection {
        void onSelected(Date date);
    }

    private static final class MinuteValue {

        private final int minute;
        private final int hourCarry;

        private MinuteValue(int minute, int hourCarry) {
            this.minute = minute;
            this.hourCarry = hourCarry;
        }
    }
}
