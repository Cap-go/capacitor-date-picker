import Foundation

/// A countdown duration on a selected day.
///
/// Durations are handled as wall-clock seconds since 1970, where no DST change skips or repeats a time.
struct CountdownSelection {
    private static let day: TimeInterval = 86_400

    let wallClock: TimeInterval
    /// The instant that reads as `wallClock` in `timeZone`.
    let date: Date
    let configuredTimeZone: TimeZone
    /// The configured timezone, or the offset from before a DST change that skips `wallClock`.
    let timeZone: TimeZone

    var duration: TimeInterval {
        wallClock - CountdownSelection.startOfDay(wallClock)
    }

    /// Resolves `wallClock` in `timeZone`. A repeated time uses the occurrence with the offset of `reference`.
    init(wallClock: TimeInterval, timeZone configured: TimeZone, reference: Date) {
        let utc = Date(timeIntervalSince1970: wallClock)
        let offsetBefore = configured.secondsFromGMT(for: utc.addingTimeInterval(-CountdownSelection.day))
        let offsetAfter = configured.secondsFromGMT(for: utc.addingTimeInterval(CountdownSelection.day))
        let offsets = [configured.secondsFromGMT(for: reference), offsetBefore, offsetAfter]
        let valid = offsets.first { offset in
            configured.secondsFromGMT(for: utc.addingTimeInterval(-TimeInterval(offset))) == offset
        }

        self.wallClock = wallClock
        configuredTimeZone = configured
        date = utc.addingTimeInterval(-TimeInterval(valid ?? offsetBefore))
        timeZone = valid == nil ? TimeZone(secondsFromGMT: offsetBefore) ?? configured : configured
    }

    static func startOfDay(_ wallClock: TimeInterval) -> TimeInterval {
        (wallClock / day).rounded(.down) * day
    }

    /// The wall-clock minute shown for `date` in `timeZone`.
    static func wallClock(of date: Date, in timeZone: TimeZone) -> TimeInterval {
        let seconds = date.timeIntervalSince1970 + TimeInterval(timeZone.secondsFromGMT(for: date))
        return (seconds / 60).rounded(.down) * 60
    }

    /// Moves `wallClock` inside `min` / `max`, which `UIDatePicker` ignores in countdown mode. Uses the
    /// nearest minute step inside the range, or the bound itself when no step fits.
    static func clamp(_ wallClock: TimeInterval, options: DatePickerOptions) -> TimeInterval {
        let selectedDay = startOfDay(wallClock)
        let lower = bound(options.min, on: selectedDay, options: options)
        let upper = bound(options.max, on: selectedDay, options: options)
        let step = TimeInterval(options.minuteStep * 60)
        var result = wallClock

        if let upper, result > upper {
            let aligned = (upper / step).rounded(.down) * step
            result = aligned >= lower ?? aligned ? aligned : upper
        }
        if let lower, result < lower {
            let aligned = (lower / step).rounded(.up) * step
            let fits = aligned <= upper ?? aligned && startOfDay(aligned) == startOfDay(lower)
            result = fits ? aligned : lower
        }
        return result
    }

    /// Time-only bounds such as `01:00` parse to a placeholder day; apply them to the selected day.
    private static func bound(_ date: Date?, on selectedDay: TimeInterval, options: DatePickerOptions) -> TimeInterval? {
        guard let date else {
            return nil
        }
        let wallClock = wallClock(of: date, in: options.timeZoneValue)
        let boundDay = startOfDay(wallClock)
        // DateFormatter fills a missing date with January 1st of 2000, or of 1970 on some systems.
        let isTimeOnly = boundDay == 946_684_800 || boundDay == 0
        return isTimeOnly ? selectedDay + wallClock - boundDay : wallClock
    }
}
