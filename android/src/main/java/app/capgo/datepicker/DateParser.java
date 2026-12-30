package app.capgo.datepicker;

import java.text.ParseException;
import java.text.ParsePosition;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class DateParser {

    private static final Pattern DATE_ONLY = Pattern.compile("^(\\d{4})-(\\d{2})-(\\d{2})$");
    private static final String[] INSTANT_FORMATS = {
        "yyyy-MM-dd'T'HH:mm:ss.SSSXXX",
        "yyyy-MM-dd'T'HH:mm:ss.SSSXX",
        "yyyy-MM-dd'T'HH:mm:ss.SSSX",
        "yyyy-MM-dd'T'HH:mm:ssXXX",
        "yyyy-MM-dd'T'HH:mm:ssXX",
        "yyyy-MM-dd'T'HH:mm:ssX",
        "yyyy-MM-dd'T'HH:mmXXX",
        "yyyy-MM-dd'T'HH:mmXX",
        "yyyy-MM-dd'T'HH:mmX"
    };
    private static final String[] FALLBACK_FORMATS = {
        "yyyy-MM-dd'T'HH:mm:ss.SSS",
        "yyyy-MM-dd'T'HH:mm:ss",
        "yyyy-MM-dd'T'HH:mm",
        "yyyy-MM-dd",
        "HH:mm:ss",
        "HH:mm"
    };

    private DateParser() {}

    static Date parse(String value, DatePickerOptions options) throws ParseException {
        if (value == null || value.isEmpty()) {
            return null;
        }

        Matcher dateOnly = DATE_ONLY.matcher(value);
        if (dateOnly.matches()) {
            return dateOnly(
                Integer.parseInt(dateOnly.group(1)),
                Integer.parseInt(dateOnly.group(2)),
                Integer.parseInt(dateOnly.group(3)),
                options
            );
        }

        // An ISO timestamp with an offset is an instant in every mode, like on iOS and web, even when the
        // configured format would match its Z as literal text.
        for (String instantFormat : INSTANT_FORMATS) {
            Date instant = parseWithFormat(value, instantFormat, options);
            if (instant != null) {
                return instant;
            }
        }

        String format = normalizeFormat(options.format);
        Date formatted = parseWithFormat(value, format, options);
        if (formatted != null) {
            return formatted;
        }

        for (String fallback : FALLBACK_FORMATS) {
            Date parsed = parseWithFormat(value, fallback, options);
            if (parsed != null) {
                return parsed;
            }
        }

        throw new ParseException("Unable to parse date: " + value, 0);
    }

    static String format(Date date, DatePickerOptions options) {
        if (date == null) {
            return null;
        }

        String format = normalizeFormat(options.format);
        SimpleDateFormat dateFormat = new SimpleDateFormat(format, options.localeValue());
        dateFormat.setTimeZone(formatTimeZone(format, options));
        return dateFormat.format(date);
    }

    static String normalizeFormat(String format) {
        if (format == null || format.isEmpty()) {
            return DatePickerOptions.DEFAULT_FORMAT;
        }

        return format.replace("YYYY", "yyyy").replace("DD", "dd").replace("sss", "SSS");
    }

    /**
     * A full date and time ending in a literal Z is a UTC timestamp; every other format holds wall-clock
     * time in the configured timezone. The iOS and web parsers follow the same rule.
     */
    private static TimeZone formatTimeZone(String format, DatePickerOptions options) {
        String fields = format.replaceAll("'[^']*'", "");
        boolean isUtc =
            format.endsWith("Z'") &&
            fields.contains("y") &&
            fields.matches(".*[ML].*") &&
            fields.contains("d") &&
            fields.matches(".*[HhKk].*");
        return isUtc ? TimeZone.getTimeZone("UTC") : options.timeZoneValue();
    }

    private static Date parseWithFormat(String value, String format, DatePickerOptions options) {
        SimpleDateFormat dateFormat = new SimpleDateFormat(format, options.localeValue());
        dateFormat.setLenient(false);
        dateFormat.setTimeZone(formatTimeZone(format, options));

        ParsePosition position = new ParsePosition(0);
        Date parsed = dateFormat.parse(value, position);
        if (parsed == null || position.getIndex() != value.length()) {
            return null;
        }

        return parsed;
    }

    private static Date dateOnly(int year, int month, int day, DatePickerOptions options) {
        Calendar calendar = Calendar.getInstance(options.timeZoneValue(), options.localeValue());
        calendar.clear();
        calendar.set(Calendar.YEAR, year);
        calendar.set(Calendar.MONTH, month - 1);
        calendar.set(Calendar.DAY_OF_MONTH, day);
        calendar.set(Calendar.HOUR_OF_DAY, 12);
        return calendar.getTime();
    }
}
