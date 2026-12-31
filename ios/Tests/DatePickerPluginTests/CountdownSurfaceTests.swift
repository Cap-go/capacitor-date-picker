import UIKit
import XCTest
@testable import DatePickerPlugin

class CountdownSurfaceTests: XCTestCase {
    @MainActor
    func testCountdownSurfaceAlwaysUsesWheels() {
        let provider = DatePickerViewProvider()
        for style in ["", "inline", "compact", "automatic", "wheels"] {
            let created = provider.createView(surfaceId: "dp-countdown", options: ["mode": "countDownTimer", "style": style])
            let picker = (created as? DatePickerSurfaceView)?.picker
            XCTAssertEqual(.countDownTimer, picker?.datePickerMode)
            XCTAssertEqual(.wheels, picker?.preferredDatePickerStyle)
        }
    }

    @MainActor
    func testCountdownSurfaceUsesAndEmitsTheDuration() throws {
        let provider = DatePickerViewProvider()
        var emittedValue: String?
        provider.onDateChange = { _, date, options in
            emittedValue = DateParser.format(date, options: options)
        }
        let created = provider.createView(surfaceId: "dp-duration", options: [
            "mode": "countDownTimer",
            "format": "HH:mm",
            "timezone": "GMT+05:30",
            "date": "01:30"
        ])
        let view = try XCTUnwrap(created as? DatePickerSurfaceView)
        XCTAssertEqual(90 * 60, view.picker.countDownDuration)

        view.picker.countDownDuration = 135 * 60
        view.handleValueChanged()
        XCTAssertEqual("02:15", emittedValue)

        XCTAssertTrue(view.setDate(string: "01:30"))
        XCTAssertEqual(90 * 60, view.picker.countDownDuration)
        view.handleValueChanged()
        XCTAssertEqual("01:30", emittedValue)
    }

    @MainActor
    func testCountdownSurfaceKeepsDurationsSkippedByADstChange() throws {
        let provider = DatePickerViewProvider()
        var emitted: (value: String, date: Date)?
        provider.onDateChange = { _, date, options in
            emitted = (DateParser.format(date, options: options), date)
        }
        let created = provider.createView(surfaceId: "dp-gap", options: [
            "mode": "countDownTimer",
            "format": "HH:mm",
            "timezone": "America/New_York",
            "date": "2026-03-08T06:30:00Z"
        ])
        let view = try XCTUnwrap(created as? DatePickerSurfaceView)
        XCTAssertEqual(90 * 60, view.picker.countDownDuration)

        view.picker.countDownDuration = 135 * 60
        view.handleValueChanged()
        XCTAssertEqual("02:15", emitted?.value)
        XCTAssertEqual(ISO8601DateFormatter().date(from: "2026-03-08T07:15:00Z"), emitted?.date)

        view.apply(surfaceOptions: ["theme": "dark"])
        XCTAssertEqual(135 * 60, view.picker.countDownDuration)

        view.picker.countDownDuration = 200 * 60
        view.handleValueChanged()
        XCTAssertEqual("03:20", emitted?.value)
    }

    @MainActor
    func testExplicitDatesShowTheInstantAfterADurationSkippedByADstChange() throws {
        let gap = "2026-03-08T07:15:00Z"
        let updates: [(DatePickerSurfaceView) -> Void] = [
            { XCTAssertTrue($0.setDate(string: gap)) },
            { $0.apply(surfaceOptions: ["date": gap]) }
        ]
        for update in updates {
            let provider = DatePickerViewProvider()
            var emitted: (value: String, date: Date)?
            provider.onDateChange = { _, date, options in
                emitted = (DateParser.format(date, options: options), date)
            }
            let created = provider.createView(surfaceId: "dp-gap-explicit", options: [
                "mode": "countDownTimer",
                "format": "HH:mm",
                "timezone": "America/New_York",
                "date": "2026-03-08T06:30:00Z"
            ])
            let view = try XCTUnwrap(created as? DatePickerSurfaceView)
            view.picker.countDownDuration = 135 * 60
            view.handleValueChanged()
            XCTAssertEqual("02:15", emitted?.value)

            view.apply(surfaceOptions: ["date": "not a date"])
            XCTAssertEqual(135 * 60, view.picker.countDownDuration)

            update(view)
            XCTAssertEqual(195 * 60, view.picker.countDownDuration)
            view.handleValueChanged()
            XCTAssertEqual("03:15", emitted?.value)
            XCTAssertEqual(ISO8601DateFormatter().date(from: gap), emitted?.date)
        }
    }

    func testCountdownStaysOnItsDayWhenADstChangeSkipsMidnight() throws {
        let santiago = try XCTUnwrap(TimeZone(identifier: "America/Santiago"))
        let noon = try XCTUnwrap(ISO8601DateFormatter().date(from: "2026-09-06T15:00:00Z"))
        let day = CountdownSelection.startOfDay(CountdownSelection.wallClock(of: noon, in: santiago))
        let selection = CountdownSelection(wallClock: day + 15 * 60, timeZone: santiago, reference: noon)

        XCTAssertEqual(15 * 60, selection.duration)
        XCTAssertEqual(-4 * 3600, selection.timeZone.secondsFromGMT())
        XCTAssertEqual(day, CountdownSelection.startOfDay(CountdownSelection.wallClock(of: selection.date, in: santiago)))
    }

    @MainActor
    func testCountdownSurfaceEnforcesItsBounds() throws {
        let provider = DatePickerViewProvider()
        var emittedValue: String?
        provider.onDateChange = { _, date, options in
            emittedValue = DateParser.format(date, options: options)
        }
        let created = provider.createView(surfaceId: "dp-bounds", options: [
            "mode": "countDownTimer",
            "format": "HH:mm",
            "timezone": "UTC",
            "date": "03:30",
            "min": "01:00",
            "max": "02:00"
        ])
        let view = try XCTUnwrap(created as? DatePickerSurfaceView)
        XCTAssertEqual(120 * 60, view.picker.countDownDuration)

        view.picker.countDownDuration = 180 * 60
        view.handleValueChanged()
        XCTAssertEqual("02:00", emittedValue)
        XCTAssertEqual(120 * 60, view.picker.countDownDuration)

        view.picker.countDownDuration = 75 * 60
        view.handleValueChanged()
        XCTAssertEqual("01:15", emittedValue)

        XCTAssertTrue(view.setDate(string: "00:30"))
        XCTAssertEqual(60 * 60, view.picker.countDownDuration)

        view.apply(surfaceOptions: ["min": "01:30"])
        XCTAssertEqual(90 * 60, view.picker.countDownDuration)
    }

    func testCountdownBoundsKeepTheMinuteStepWhenOneFits() {
        func clamp(_ date: String, min: String, max: String, step: String) -> String {
            let options = DatePickerOptions().merged(withSurfaceOptions: [
                "mode": "countDownTimer", "format": "yyyy-MM-dd HH:mm", "timezone": "UTC",
                "date": date, "min": min, "max": max, "minuteStep": step
            ])
            let wallClock = CountdownSelection.wallClock(of: options.date ?? Date(), in: options.timeZoneValue)
            let clamped = CountdownSelection.clamp(wallClock, options: options)
            return DateParser.format(Date(timeIntervalSince1970: clamped), options: options)
        }

        XCTAssertEqual("2026-05-27 01:15", clamp("2026-05-27 00:30", min: "01:05", max: "02:10", step: "15"))
        XCTAssertEqual("2026-05-27 02:00", clamp("2026-05-27 05:00", min: "01:05", max: "02:10", step: "15"))
        XCTAssertEqual("2026-05-27 01:05", clamp("2026-05-27 00:30", min: "01:05", max: "01:10", step: "30"))
        XCTAssertEqual("2026-05-27 01:10", clamp("2026-05-27 05:00", min: "01:05", max: "01:10", step: "30"))
        XCTAssertEqual("2026-05-27 23:55", clamp("2026-05-27 05:00", min: "23:55", max: "", step: "15"))
        XCTAssertEqual("2026-05-27 02:00", clamp("2026-05-27 05:00", min: "", max: "2026-05-27 02:00", step: "1"))
    }

    @MainActor
    func testSurfaceCanSwitchBetweenInlineDateAndCountdown() {
        let options = DatePickerOptions().merged(withSurfaceOptions: ["mode": "date", "style": "inline"])
        let view = DatePickerSurfaceView(surfaceId: "dp-switch", options: options)

        view.apply(surfaceOptions: ["mode": "countDownTimer"])
        XCTAssertEqual(.countDownTimer, view.picker.datePickerMode)
        XCTAssertEqual(.wheels, view.picker.preferredDatePickerStyle)

        view.apply(surfaceOptions: ["mode": "date"])
        XCTAssertEqual(.date, view.picker.datePickerMode)
        XCTAssertEqual(.inline, view.picker.preferredDatePickerStyle)
    }
}
