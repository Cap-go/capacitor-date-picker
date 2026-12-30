import Foundation

enum DateParser {
    private static let fallbackFormats = [
        "yyyy-MM-dd'T'HH:mm:ss.SSSXXXXX",
        "yyyy-MM-dd'T'HH:mm:ssXXXXX",
        "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
        "yyyy-MM-dd'T'HH:mm:ss'Z'",
        "yyyy-MM-dd'T'HH:mm:ss.SSS",
        "yyyy-MM-dd'T'HH:mm:ss",
        "yyyy-MM-dd'T'HH:mm",
        "yyyy-MM-dd",
        "HH:mm:ss",
        "HH:mm"
    ]

    static func parse(_ value: String?, options: DatePickerOptions) throws -> Date? {
        guard let value, !value.isEmpty else {
            return nil
        }

        if let dateOnly = parseDateOnly(value, options: options) {
            return dateOnly
        }

        // An ISO timestamp with an offset is an instant in every mode, like on Android and web, even when
        // the configured format would match its Z as literal text.
        if let isoDate = parseISO(value) {
            return isoDate
        }

        if let formatted = parse(value, format: normalizeFormat(options.format), options: options) {
            return formatted
        }

        for format in fallbackFormats {
            if let formatted = parse(value, format: format, options: options) {
                return formatted
            }
        }

        throw DatePickerError.parse("Unable to parse date: \(value)")
    }

    static func format(_ date: Date, options: DatePickerOptions) -> String {
        let formatter = DateFormatter()
        let format = normalizeFormat(options.format)
        formatter.dateFormat = format
        formatter.locale = options.localeValue
        formatter.timeZone = formatTimeZone(format, options: options)
        return formatter.string(from: date)
    }

    static func normalizeFormat(_ format: String?) -> String {
        guard let format, !format.isEmpty else {
            return DatePickerOptions.defaultFormat
        }

        return format
            .replacingOccurrences(of: "YYYY", with: "yyyy")
            .replacingOccurrences(of: "DD", with: "dd")
            .replacingOccurrences(of: "sss", with: "SSS")
    }

    /// A full date and time ending in a literal Z is a UTC timestamp; every other format holds wall-clock
    /// time in the configured timezone. The Android and web parsers follow the same rule.
    private static func formatTimeZone(_ format: String, options: DatePickerOptions) -> TimeZone {
        let fields = format.replacingOccurrences(of: "'[^']*'", with: "", options: .regularExpression)
        let isUTC = format.hasSuffix("Z'")
            && ["y", "d"].allSatisfy { fields.contains($0) }
            && fields.contains { "ML".contains($0) }
            && fields.contains { "HhKk".contains($0) }
        return isUTC ? TimeZone(secondsFromGMT: 0) ?? options.timeZoneValue : options.timeZoneValue
    }

    private static func parse(_ value: String, format: String, options: DatePickerOptions) -> Date? {
        let formatter = DateFormatter()
        formatter.dateFormat = format
        formatter.locale = options.localeValue
        formatter.timeZone = formatTimeZone(format, options: options)
        formatter.isLenient = false
        return formatter.date(from: value)
    }

    private static func parseISO(_ value: String) -> Date? {
        let fractional = ISO8601DateFormatter()
        fractional.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let date = fractional.date(from: value) {
            return date
        }

        let standard = ISO8601DateFormatter()
        standard.formatOptions = [.withInternetDateTime]
        if let date = standard.date(from: value) {
            return date
        }

        let withoutSeconds = DateFormatter()
        withoutSeconds.locale = Locale(identifier: "en_US_POSIX")
        withoutSeconds.dateFormat = "yyyy-MM-dd'T'HH:mmXXXXX"
        return withoutSeconds.date(from: value)
    }

    private static func parseDateOnly(_ value: String, options: DatePickerOptions) -> Date? {
        let parts = value.split(separator: "-")
        guard parts.count == 3,
              let year = Int(parts[0]),
              let month = Int(parts[1]),
              let day = Int(parts[2]) else {
            return nil
        }

        var calendar = Calendar(identifier: .gregorian)
        calendar.locale = options.localeValue
        calendar.timeZone = options.timeZoneValue

        var components = DateComponents()
        components.calendar = calendar
        components.timeZone = options.timeZoneValue
        components.year = year
        components.month = month
        components.day = day
        components.hour = 12
        return calendar.date(from: components)
    }
}

enum DatePickerError: Error {
    case parse(String)
}
