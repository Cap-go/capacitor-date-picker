package app.capgo.datepicker;

import static org.junit.Assert.assertEquals;

import java.text.ParseException;
import java.util.Date;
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

    @Test
    public void formatsEndingInALiteralZRoundTripInUtc() throws ParseException {
        Date instant = new Date(1779883200000L); // 2026-05-27T12:00:00Z
        String[][] cases = {
            {DatePickerOptions.DEFAULT_FORMAT, "2026-05-27T12:00:00.000Z"},
            {"yyyy-MM-dd'T'HH:mm:ss'Z'", "2026-05-27T12:00:00Z"},
            {"dd/MM/yyyy HH:mm'Z'", "27/05/2026 12:00Z"},
            {"yyyy-MM-dd HH:mm'Z'", "2026-05-27 12:00Z"},
            {"yyyy-LL-dd HH:mm'Z'", "2026-05-27 12:00Z"}
        };
        for (String timezone : new String[] {"Asia/Kolkata", "America/New_York"}) {
            for (String[] testCase : cases) {
                DatePickerOptions options = options(testCase[0]);
                options.timezone = timezone;
                String emitted = DateParser.format(instant, options);
                assertEquals(testCase[1], emitted);
                assertEquals(instant, DateParser.parse(emitted, options));
            }
        }
    }

    @Test
    public void otherFormatsStayInTheConfiguredTimezone() {
        Date instant = new Date(1779922800000L); // 2026-05-27T23:00:00Z
        assertEquals("2026-05-28Z", DateParser.format(instant, options("yyyy-MM-dd'Z'")));
        assertEquals("04:30Z", DateParser.format(instant, options("HH:mm'Z'")));
        assertEquals("2026-05-28T04:30+0530", DateParser.format(instant, options("yyyy-MM-dd'T'HH:mmZ")));
    }
}
