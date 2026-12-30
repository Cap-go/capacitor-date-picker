package app.capgo.datepicker;

import static org.junit.Assert.assertEquals;

import java.text.ParseException;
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
    public void dateModeIgnoresTheMinuteStep() throws ParseException {
        assertEquals("2026-05-27T10:07", normalize("2026-05-27T10:07", options("date", 15, null, null)));
    }
}
