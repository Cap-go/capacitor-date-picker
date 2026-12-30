package app.capgo.datepicker;

import java.util.Calendar;
import java.util.Date;
import java.util.TimeZone;

/**
 * Turns a raw selection of an embedded picker into the value that is displayed, stored and emitted:
 * aligned to {@code minuteStep} and inside {@code min} / {@code max}.
 */
final class DatePickerSelection {

    private static final int MINUTES_PER_DAY = 24 * 60;
    private static final long MILLIS_PER_MINUTE = 60_000L;

    private enum Rounding {
        NEAREST,
        DOWN,
        UP
    }

    private DatePickerSelection() {}

    static Date normalize(Date candidate, DatePickerOptions options) {
        Date aligned = align(candidate, options, Rounding.NEAREST);
        Date max = boundFor(options.max, candidate, options);
        // Rounding can carry into the next day, where time-only bounds have to be applied again. A
        // candidate that was already past the maximum of its own day stays on that day.
        Date day = max != null && candidate.after(max) ? candidate : aligned;
        max = boundFor(options.max, day, options);
        Date min = boundFor(options.min, day, options);

        if (max != null && aligned.after(max)) {
            aligned = alignBound(max, options, Rounding.DOWN);
        }
        if (min != null && aligned.before(min)) {
            aligned = alignBound(min, options, Rounding.UP);
        }
        return aligned;
    }

    /**
     * A minute spinner moves by one minute, which nearest-step rounding would always undo. Turn that
     * single-minute move into a move to the adjacent allowed minute in the same direction. Allowed
     * minutes restart every hour, so that distance is shorter than a step when it does not divide 60.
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
        long direction = moved == 1 ? MILLIS_PER_MINUTE : -MILLIS_PER_MINUTE;
        truncateToMinute(from);
        from.setTimeInMillis(from.getTimeInMillis() + direction);
        return nextAllowed(from, options.minuteStep, direction);
    }

    static Calendar calendar(Date date, DatePickerOptions options) {
        Calendar calendar = Calendar.getInstance(options.timeZoneValue(), options.localeValue());
        calendar.setTime(date);
        return calendar;
    }

    /** Aligns a bound to the minute step, or keeps the bound itself when no step fits in the range. */
    private static Date alignBound(Date bound, DatePickerOptions options, Rounding rounding) {
        Date aligned = align(bound, options, rounding);
        Date min = boundFor(options.min, aligned, options);
        Date max = boundFor(options.max, aligned, options);
        boolean inRange = (min == null || !aligned.before(min)) && (max == null || !aligned.after(max));
        return inRange ? aligned : bound;
    }

    private static Date align(Date date, DatePickerOptions options, Rounding rounding) {
        int step = hasTime(options.mode) ? options.minuteStep : 1;
        if (step <= 1) {
            return date;
        }
        Calendar start = calendar(date, options);
        truncateToMinute(start);
        long minute = start.getTimeInMillis();
        Date down = nextAllowed((Calendar) start.clone(), step, -MILLIS_PER_MINUTE);
        if (rounding == Rounding.DOWN) {
            return down;
        }
        if (rounding == Rounding.UP && minute < date.getTime()) {
            start.setTimeInMillis(minute + MILLIS_PER_MINUTE);
        }
        Date up = nextAllowed(start, step, MILLIS_PER_MINUTE);
        if (rounding == Rounding.UP) {
            return up;
        }
        return minute - down.getTime() < up.getTime() - minute ? down : up;
    }

    /**
     * Walks in elapsed time to the first minute that is a multiple of {@code step}. Setting calendar
     * fields instead would move a time in a repeated DST hour to its other occurrence.
     */
    private static Date nextAllowed(Calendar calendar, int step, long direction) {
        while (calendar.get(Calendar.MINUTE) % step != 0) {
            calendar.setTimeInMillis(calendar.getTimeInMillis() + direction);
        }
        return calendar.getTime();
    }

    private static void truncateToMinute(Calendar calendar) {
        long partialMinute = calendar.get(Calendar.SECOND) * 1000L + calendar.get(Calendar.MILLISECOND);
        calendar.setTimeInMillis(calendar.getTimeInMillis() - partialMinute);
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
        TimeZone timeZone = options.timeZoneValue();
        Date applied = DatePicker.combineDateAndTime(
            timeZone,
            options.localeValue(),
            day.get(Calendar.YEAR),
            day.get(Calendar.MONTH),
            day.get(Calendar.DAY_OF_MONTH),
            bound
        );
        // In a repeated DST hour, use the occurrence that has the same offset as the selection.
        int offset = timeZone.getOffset(selected.getTime());
        long sameOffset = applied.getTime() + timeZone.getOffset(applied.getTime()) - offset;
        return timeZone.getOffset(sameOffset) == offset ? new Date(sameOffset) : applied;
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
