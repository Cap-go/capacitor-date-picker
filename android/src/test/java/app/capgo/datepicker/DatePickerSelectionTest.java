package app.capgo.datepicker;

import static org.junit.Assert.assertEquals;

import java.text.ParseException;
import java.util.Calendar;
import java.util.Date;
import org.junit.Test;

public class DatePickerSelectionTest {

    private static DatePickerOptions options(String mode, int step, String min, String max) throws ParseException {
        DatePickerOptions options = new DatePickerOptions();
        options.mode = mode;
        options.minuteStep = step;
        options.timezone = "UTC";
        options.locale = "en-US";
        options.format = "yyyy-MM-dd'T'HH:mm";
        options.min = DateParser.parse(min, options);
        options.max = DateParser.parse(max, options);
        return options;
    }

    private static String normalize(String value, DatePickerOptions options) throws ParseException {
        return DateParser.format(DatePickerSelection.normalize(DateParser.parse(value, options), options), options);
    }

    private static String spin(String from, String to, DatePickerOptions options) throws ParseException {
        Date moved = DatePickerSelection.expandSpinnerMove(DateParser.parse(from, options), DateParser.parse(to, options), options);
        return DateParser.format(DatePickerSelection.normalize(moved, options), options);
    }

    @Test
    public void snapsMinutesAndCarriesHourAndDay() throws ParseException {
        DatePickerOptions options = options("dateAndTime", 15, null, null);

        assertEquals("2026-05-27T10:00", normalize("2026-05-27T10:07", options));
        assertEquals("2026-05-27T10:15", normalize("2026-05-27T10:08", options));
        assertEquals("2026-05-27T11:00", normalize("2026-05-27T10:58", options));
        assertEquals("2026-05-28T00:00", normalize("2026-05-27T23:58", options));
    }

    @Test
    public void clampsTheCombinedInstantToTheBounds() throws ParseException {
        DatePickerOptions options = options("dateAndTime", 1, "2026-05-27T12:00", "2026-05-27T18:00");

        assertEquals("2026-05-27T12:00", normalize("2026-05-27T10:00", options));
        assertEquals("2026-05-27T13:00", normalize("2026-05-27T13:00", options));
        assertEquals("2026-05-27T18:00", normalize("2026-05-27T19:30", options));
    }

    @Test
    public void clampingKeepsTheMinuteStepWhenOneFits() throws ParseException {
        DatePickerOptions options = options("dateAndTime", 15, "2026-05-27T12:05", "2026-05-27T18:10");
        assertEquals("2026-05-27T12:15", normalize("2026-05-27T09:00", options));
        assertEquals("2026-05-27T18:00", normalize("2026-05-27T20:00", options));

        DatePickerOptions narrow = options("dateAndTime", 30, "2026-05-27T12:05", "2026-05-27T12:10");
        assertEquals("2026-05-27T12:05", normalize("2026-05-27T09:00", narrow));
        assertEquals("2026-05-27T12:10", normalize("2026-05-27T20:00", narrow));
    }

    private static void assertStable(String expected, String value, DatePickerOptions options) throws ParseException {
        assertEquals(expected, normalize(value, options));
        assertEquals(expected, normalize(expected, options));
    }

    @Test
    public void normalizingAgainKeepsTheValueWhenNoStepFits() throws ParseException {
        DatePickerOptions narrow = options("dateAndTime", 15, "2026-05-27T10:01", "2026-05-27T10:02");
        assertStable("2026-05-27T10:01", "2026-05-27T09:00", narrow);
        assertStable("2026-05-27T10:02", "2026-05-27T10:08", narrow);

        DatePickerOptions beforeMidnight = options("dateAndTime", 15, "2026-05-27T23:56", "2026-05-27T23:58");
        assertStable("2026-05-27T23:56", "2026-05-27T23:40", beforeMidnight);
        assertStable("2026-05-27T23:57", "2026-05-27T23:57", beforeMidnight);
        assertStable("2026-05-27T23:58", "2026-05-28T00:10", beforeMidnight);

        DatePickerOptions timeOnly = options("time", 15, "23:56", "23:58");
        assertStable("2026-05-27T23:56", "2026-05-27T12:00", timeOnly);
        assertStable("2026-05-27T23:58", "2026-05-27T23:59", timeOnly);
    }

    @Test
    public void appliesTimeOnlyBoundsToTheSelectedDay() throws ParseException {
        DatePickerOptions options = options("time", 1, "09:00", "18:00");

        assertEquals("2026-05-27T09:00", normalize("2026-05-27T07:30", options));
        assertEquals("2026-05-27T14:30", normalize("2026-05-27T14:30", options));
        assertEquals("2026-05-27T18:00", normalize("2026-05-27T20:00", options));
    }

    @Test
    public void spinnerMovesAdvanceByAFullStep() throws ParseException {
        DatePickerOptions options = options("dateAndTime", 15, null, null);

        assertEquals("2026-05-27T10:15", spin("2026-05-27T10:00", "2026-05-27T10:01", options));
        assertEquals("2026-05-27T11:00", spin("2026-05-27T10:45", "2026-05-27T10:46", options));
        assertEquals("2026-05-27T09:45", spin("2026-05-27T10:00", "2026-05-27T09:59", options));
        assertEquals("2026-05-27T13:00", spin("2026-05-27T10:00", "2026-05-27T13:00", options));
    }

    @Test
    public void appliesTimeOnlyBoundsToTheDayReachedByRounding() throws ParseException {
        DatePickerOptions minOnly = options("time", 15, "09:00", null);
        assertEquals("2026-05-28T09:00", normalize("2026-05-27T23:58", minOnly));
        assertEquals("2026-05-28T09:00", normalize("2026-05-28T09:00", minOnly));

        assertEquals("2026-05-27T18:00", normalize("2026-05-27T23:58", options("time", 15, "09:00", "18:00")));
        assertEquals("2026-05-27T18:00", normalize("2026-05-27T23:58", options("time", 15, null, "18:00")));
        // No step fits between 23:55 and midnight, so the minimum itself is the only valid choice.
        assertEquals("2026-05-27T23:55", normalize("2026-05-27T23:40", options("time", 15, "23:55", null)));
    }

    @Test
    public void spinnerMovesReachEveryAllowedMinuteWhenTheStepDoesNotDivideAnHour() throws ParseException {
        DatePickerOptions options = options("dateAndTime", 45, null, null);

        assertEquals("2026-05-27T10:45", spin("2026-05-27T10:00", "2026-05-27T10:01", options));
        assertEquals("2026-05-27T11:00", spin("2026-05-27T10:45", "2026-05-27T10:46", options));
        assertEquals("2026-05-27T10:45", spin("2026-05-27T11:00", "2026-05-27T10:59", options));
        assertEquals("2026-05-27T10:00", spin("2026-05-27T10:45", "2026-05-27T10:44", options));
        assertEquals("2026-05-28T00:00", spin("2026-05-27T23:45", "2026-05-27T23:46", options));
        assertEquals("2026-05-27T23:45", spin("2026-05-28T00:00", "2026-05-27T23:59", options));
    }

    private static DatePickerOptions newYork(String mode, String min, String max) throws ParseException {
        DatePickerOptions options = options(mode, 15, null, null);
        options.timezone = "America/New_York";
        options.format = "yyyy-MM-dd'T'HH:mmXXX";
        options.min = DateParser.parse(min, options);
        options.max = DateParser.parse(max, options);
        return options;
    }

    @Test
    public void keepsTheOccurrenceInARepeatedHour() throws ParseException {
        DatePickerOptions options = newYork("dateAndTime", null, null);
        assertEquals("2026-11-01T01:30-04:00", normalize("2026-11-01T01:30-04:00", options));
        assertEquals("2026-11-01T01:30-05:00", normalize("2026-11-01T01:30-05:00", options));
        assertEquals("2026-11-01T01:30-04:00", normalize("2026-11-01T01:33-04:00", options));

        DatePickerOptions timeOnly = newYork("time", "01:30", "01:50");
        assertEquals("2026-11-01T01:30-04:00", normalize("2026-11-01T01:30-04:00", timeOnly));
        assertEquals("2026-11-01T01:30-05:00", normalize("2026-11-01T01:10-05:00", timeOnly));
        assertEquals("2026-11-01T01:45-04:00", normalize("2026-11-01T01:58-04:00", timeOnly));
    }

    @Test
    public void neverPassesTheMaximumInARepeatedHour() throws ParseException {
        DatePickerOptions options = newYork("dateAndTime", null, "2026-11-01T01:50-04:00");
        assertEquals("2026-11-01T01:45-04:00", normalize("2026-11-01T01:50-04:00", options));
        assertEquals("2026-11-01T01:45-04:00", normalize("2026-11-01T01:45-05:00", options));

        DatePickerOptions narrow = newYork("dateAndTime", "2026-11-01T01:46-04:00", "2026-11-01T01:50-04:00");
        assertEquals("2026-11-01T01:50-04:00", normalize("2026-11-01T01:45-05:00", narrow));
    }

    @Test
    public void staysOnTheDayWhenTheNextDayHasNoAllowedValue() throws ParseException {
        DatePickerOptions endsNextMorning = options("time", 15, "09:00", "2026-05-28T05:00");
        assertEquals("2026-05-27T23:45", normalize("2026-05-27T23:58", endsNextMorning));

        DatePickerOptions lateMin = options("time", 15, "23:55", null);
        assertEquals("2026-05-27T23:55", normalize("2026-05-27T23:55", lateMin));
        assertEquals("2026-05-27T23:55", normalize("2026-05-27T23:58", lateMin));
    }

    private static String pickTime(String previous, int hour, int minute, DatePickerOptions options) throws ParseException {
        Date candidate = DatePickerSelection.withTime(DateParser.parse(previous, options), hour, minute, options);
        return DateParser.format(DatePickerSelection.normalize(candidate, options), options);
    }

    @Test
    public void pickingATimeKeepsTheOccurrenceInARepeatedHour() throws ParseException {
        DatePickerOptions options = newYork("time", null, null);

        assertEquals("2026-11-01T01:45-04:00", pickTime("2026-11-01T01:30-04:00", 1, 45, options));
        assertEquals("2026-11-01T01:45-05:00", pickTime("2026-11-01T01:30-05:00", 1, 45, options));
        assertEquals("2026-11-01T12:00-05:00", pickTime("2026-11-01T01:30-04:00", 12, 0, options));
        assertEquals("2026-03-08T03:30-04:00", pickTime("2026-03-08T01:30-05:00", 2, 30, options));
    }

    @Test
    public void pickingADayKeepsTheOccurrenceInARepeatedHour() throws ParseException {
        DatePickerOptions options = newYork("dateAndTime", null, null);
        Date first = DateParser.parse("2026-11-01T01:30-04:00", options);

        assertEquals(first, DatePickerSelection.withDay(first, 2026, Calendar.NOVEMBER, 1, options));
        Date nextDay = DatePickerSelection.withDay(first, 2026, Calendar.NOVEMBER, 2, options);
        assertEquals("2026-11-02T01:30-05:00", DateParser.format(nextDay, options));
    }

    @Test
    public void dateModeIgnoresTheMinuteStep() throws ParseException {
        assertEquals("2026-05-27T10:07", normalize("2026-05-27T10:07", options("date", 15, null, null)));
    }
}
