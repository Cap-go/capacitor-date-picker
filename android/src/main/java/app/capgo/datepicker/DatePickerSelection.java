package app.capgo.datepicker;

import java.util.Calendar;
import java.util.Date;

/**
 * Turns a raw selection of an embedded picker into the value that is displayed, stored and emitted:
 * aligned to {@code minuteStep} and inside {@code min} / {@code max}.
 */
final class DatePickerSelection {

    private static final int MINUTES_PER_DAY = 24 * 60;

    private enum Rounding {
        NEAREST,
        DOWN,
        UP
    }

    private DatePickerSelection() {}

    static Date normalize(Date candidate, DatePickerOptions options) {
        int step = hasTime(options.mode) ? options.minuteStep : 1;
        Date min = boundFor(options.min, candidate, options);
        Date max = boundFor(options.max, candidate, options);

        Date aligned = align(candidate, step, options, Rounding.NEAREST);
        if (max != null && aligned.after(max)) {
            aligned = align(max, step, options, Rounding.DOWN);
            if (min != null && aligned.before(min)) {
                aligned = max;
            }
        }
        if (min != null && aligned.before(min)) {
            aligned = align(min, step, options, Rounding.UP);
            if (max != null && aligned.after(max)) {
                aligned = min;
            }
        }
        return aligned;
    }

    /**
     * A minute spinner moves by one minute, which nearest-step rounding would always undo. Turn that
     * single-minute move into a full step in the same direction.
     */
    static Date expandSpinnerMove(Date previous, Date candidate, DatePickerOptions options) {
        if (options.minuteStep <= 1) {
            return candidate;
        }
        Calendar from = calendar(previous, options);
        int moved = Math.floorMod(minuteOfDay(calendar(candidate, options)) - minuteOfDay(from), MINUTES_PER_DAY);
        if (moved != 1 && moved != MINUTES_PER_DAY - 1) {
            return candidate;
        }
        from.add(Calendar.MINUTE, moved == 1 ? options.minuteStep : -options.minuteStep);
        return from.getTime();
    }

    static Calendar calendar(Date date, DatePickerOptions options) {
        Calendar calendar = Calendar.getInstance(options.timeZoneValue(), options.localeValue());
        calendar.setTime(date);
        return calendar;
    }

    private static Date align(Date date, int step, DatePickerOptions options, Rounding rounding) {
        if (step <= 1) {
            return date;
        }
        Calendar calendar = calendar(date, options);
        int minute = calendar.get(Calendar.MINUTE);
        boolean partialMinute = calendar.get(Calendar.SECOND) > 0 || calendar.get(Calendar.MILLISECOND) > 0;
        int steps;
        if (rounding == Rounding.DOWN) {
            steps = minute / step;
        } else if (rounding == Rounding.UP) {
            steps = (minute + (partialMinute ? 1 : 0) + step - 1) / step;
        } else {
            steps = Math.round((float) minute / step);
        }

        int snapped = steps * step;
        calendar.set(Calendar.SECOND, 0);
        calendar.set(Calendar.MILLISECOND, 0);
        calendar.set(Calendar.MINUTE, snapped >= 60 ? 0 : snapped);
        if (snapped >= 60) {
            calendar.add(Calendar.HOUR_OF_DAY, 1);
        }
        return calendar.getTime();
    }

    /** Time-only bounds such as {@code 18:00} parse to 1970-01-01; apply them to the selected day. */
    private static Date boundFor(Date bound, Date selected, DatePickerOptions options) {
        if (bound == null || !isTimeOnly(options.mode)) {
            return bound;
        }
        Calendar boundCalendar = calendar(bound, options);
        if (boundCalendar.get(Calendar.YEAR) != 1970 || boundCalendar.get(Calendar.DAY_OF_YEAR) != 1) {
            return bound;
        }
        Calendar day = calendar(selected, options);
        return DatePicker.combineDateAndTime(
            options.timeZoneValue(),
            options.localeValue(),
            day.get(Calendar.YEAR),
            day.get(Calendar.MONTH),
            day.get(Calendar.DAY_OF_MONTH),
            bound
        );
    }

    private static int minuteOfDay(Calendar calendar) {
        return calendar.get(Calendar.HOUR_OF_DAY) * 60 + calendar.get(Calendar.MINUTE);
    }

    private static boolean isTimeOnly(String mode) {
        return "time".equals(mode) || "countDownTimer".equals(mode);
    }

    private static boolean hasTime(String mode) {
        return !"date".equals(mode) && !"yearAndMonth".equals(mode);
    }
}
