package app.capgo.datepicker;

import static org.junit.Assert.assertEquals;

import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import org.junit.Test;

public class DatePickerDateTimeTest {

    private static final TimeZone NEW_YORK = TimeZone.getTimeZone("America/New_York");

    private static Date at(int year, int month, int day, int hour, int minute) {
        Calendar calendar = Calendar.getInstance(NEW_YORK, Locale.US);
        calendar.clear();
        calendar.set(year, month, day, hour, minute, 0);
        return calendar.getTime();
    }

    private static Calendar inNewYork(Date date) {
        Calendar calendar = Calendar.getInstance(NEW_YORK, Locale.US);
        calendar.setTime(date);
        return calendar;
    }

    @Test
    public void keepsWallClockTimeOfTheSeedOnAnotherDay() {
        Date seed = at(2026, Calendar.MAY, 27, 9, 30);
        Calendar result = inNewYork(DatePicker.combineDateAndTime(NEW_YORK, Locale.US, 2026, Calendar.JUNE, 3, seed));

        assertEquals(2026, result.get(Calendar.YEAR));
        assertEquals(Calendar.JUNE, result.get(Calendar.MONTH));
        assertEquals(3, result.get(Calendar.DAY_OF_MONTH));
        assertEquals(9, result.get(Calendar.HOUR_OF_DAY));
        assertEquals(30, result.get(Calendar.MINUTE));
    }

    @Test
    public void keepsTimeAcrossTheSpringForwardDay() {
        // 02:30 does not exist on March 8, 2026 in New York (clocks jump from 02:00 to 03:00).
        // The dialog rebuild keeps the original seed instead of the normalized intermediate date,
        // so picking March 9 afterwards still yields 02:30.
        Date seed = at(2026, Calendar.MARCH, 7, 2, 30);

        Calendar onGapDay = inNewYork(DatePicker.combineDateAndTime(NEW_YORK, Locale.US, 2026, Calendar.MARCH, 8, seed));
        assertEquals(8, onGapDay.get(Calendar.DAY_OF_MONTH));

        Calendar afterRebuild = inNewYork(DatePicker.combineDateAndTime(NEW_YORK, Locale.US, 2026, Calendar.MARCH, 9, seed));
        assertEquals(9, afterRebuild.get(Calendar.DAY_OF_MONTH));
        assertEquals(2, afterRebuild.get(Calendar.HOUR_OF_DAY));
        assertEquals(30, afterRebuild.get(Calendar.MINUTE));
    }

    @Test
    public void rangeEndOnTheStartDayIsNeverBeforeTheStart() {
        Date start = at(2026, Calendar.MAY, 27, 18, 0);
        Date earlierSameDayEnd = at(2026, Calendar.MAY, 27, 9, 0);

        assertEquals(start, DatePicker.latest(start, earlierSameDayEnd));
    }

    @Test
    public void rangeEndAfterTheStartIsKept() {
        Date start = at(2026, Calendar.MAY, 27, 18, 0);
        Date laterEnd = at(2026, Calendar.MAY, 28, 9, 0);

        assertEquals(laterEnd, DatePicker.latest(start, laterEnd));
        assertEquals(laterEnd, DatePicker.latest(null, laterEnd));
    }
}
