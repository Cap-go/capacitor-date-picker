package app.capgo.datepicker;

import static org.junit.Assert.assertEquals;

import java.text.ParseException;
import org.junit.Test;

public class DateParserTest {

    private static DatePickerOptions options(String format) {
        DatePickerOptions options = new DatePickerOptions();
        options.timezone = "Asia/Kolkata";
        options.locale = "en-US";
        options.format = format;
        return options;
    }

    @Test
    public void timestampsWithAnOffsetAreInstants() throws ParseException {
        long instant = 1779922800000L; // 2026-05-27T23:00:00Z
        String[] formats = {DatePickerOptions.DEFAULT_FORMAT, "yyyy-MM-dd'T'HH:mm:ss'Z'", "yyyy-MM-dd"};
        String[] values = {
            "2026-05-27T23:00:00.000Z",
            "2026-05-27T23:00:00Z",
            "2026-05-27T23:00Z",
            "2026-05-28T01:00:00.000+02:00",
            "2026-05-28T01:00:00+0200",
            "2026-05-28T01:00:00+02"
        };
        for (String format : formats) {
            for (String value : values) {
                assertEquals(value, instant, DateParser.parse(value, options(format)).getTime());
            }
        }
    }

    @Test
    public void otherValuesAreWallClockTimes() throws ParseException {
        DatePickerOptions options = options("yyyy-MM-dd'T'HH:mm");
        for (String value : new String[] {"2026-05-27T23:00", "2026-05-27T23:00:00", "2026-05-27T23:00:00.000"}) {
            assertEquals("2026-05-27T23:00", DateParser.format(DateParser.parse(value, options), options));
        }
        assertEquals("2026-05-27T12:00", DateParser.format(DateParser.parse("2026-05-27", options), options));
    }
}
