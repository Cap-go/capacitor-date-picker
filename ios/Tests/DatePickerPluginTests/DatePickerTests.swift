#if canImport(CapgoNativeSurfaceCore)
import CapgoNativeSurfaceCore
#elseif canImport(CapgoCapacitorNativeSurface)
import CapgoCapacitorNativeSurface
#endif
import UIKit
import XCTest
@testable import DatePickerPlugin

class DatePickerTests: XCTestCase {
    func testFontColorOptionIsStoredOnIosOptions() {
        let options = DatePickerOptions()
        options.fontColor = "#FF5500"
        XCTAssertEqual("#FF5500", options.fontColor)
    }

    func testApplyFontColorUsesPublicLabelAndTintAPIs() {
        let picker = UIDatePicker()
        let wrapper = UIView()
        let label = UILabel()
        wrapper.addSubview(label)
        picker.addSubview(wrapper)

        let color = UIColor.red
        DatePickerTheming.applyFontColor(color, to: picker)

        XCTAssertEqual(color, picker.tintColor)
        XCTAssertEqual(color, label.textColor)
    }

    func testDatePickerViewReappliesFontColorInLayoutSubviews() {
        let options = DatePickerOptions()
        options.style = "wheels"
        options.fontColor = "#FF5500"
        options.titleFontColor = "#000000"

        let view = DatePickerView(options: options)
        let dynamicWrapper = UIView()
        let dynamicLabel = UILabel()
        dynamicWrapper.addSubview(dynamicLabel)
        view.picker.addSubview(dynamicWrapper)

        view.layoutSubviews()

        let expectedColor = UIColor(hex: "#FF5500")
        XCTAssertEqual(expectedColor, view.picker.tintColor)
        XCTAssertEqual(expectedColor, dynamicLabel.textColor)
        XCTAssertEqual(UIColor(hex: "#000000"), view.titleLabel.textColor)
    }

    func testDatePickerViewWithoutFontColorLeavesPickerLabelsUntouched() {
        let options = DatePickerOptions()
        let view = DatePickerView(options: options)
        let dynamicLabel = UILabel()
        dynamicLabel.textColor = .systemGreen
        view.picker.addSubview(dynamicLabel)

        view.layoutSubviews()

        XCTAssertEqual(.systemGreen, dynamicLabel.textColor)
    }

    func testStyledPickerReappliesFontColorInItsOwnLayout() {
        let options = DatePickerOptions()
        options.style = "wheels"
        options.fontColor = "#FF5500"

        let view = DatePickerView(options: options)
        let label = UILabel()
        label.textColor = .systemGreen
        view.picker.addSubview(label)

        view.picker.layoutSubviews()

        XCTAssertEqual(UIColor(hex: "#FF5500"), label.textColor)
    }

    func testStyledPickerReappliesFontColorOnDidMoveToWindow() {
        let options = DatePickerOptions()
        options.style = "wheels"
        options.fontColor = "#FF5500"

        let view = DatePickerView(options: options)
        let label = UILabel()
        label.textColor = .systemGreen
        view.picker.tintColor = .systemBlue
        view.picker.addSubview(label)

        let window = UIWindow()
        window.addSubview(view)
        defer { view.removeFromSuperview() }

        let expectedColor = UIColor(hex: "#FF5500")
        XCTAssertEqual(expectedColor, view.picker.tintColor)
        XCTAssertEqual(expectedColor, label.textColor)
    }

    func testMomentStyleDateFormatDoesNotShiftDateOnlyValues() throws {
        let options = DatePickerOptions()
        options.format = "YYYY-MM-DD"
        options.timezone = "GMT+2"

        let parsed = try XCTUnwrap(DateParser.parse("2025-07-01", options: options))
        XCTAssertEqual("2025-07-01", DateParser.format(parsed, options: options))
    }

    @MainActor
    func testViewProviderCreatesConfiguredDatePickerAndEmitsChange() {
        let provider = DatePickerViewProvider()
        var emittedSurfaceId: String?
        var emittedValue: String?
        provider.onDateChange = { surfaceId, date, options in
            emittedSurfaceId = surfaceId
            emittedValue = DateParser.format(date, options: options)
        }

        let created = provider.createView(surfaceId: "dp-1", options: [
            "mode": "date",
            "style": "wheels",
            "theme": "dark",
            "format": "yyyy-MM-dd",
            "date": "2026-05-27",
            "min": "2026-01-01",
            "max": "2026-12-31"
        ])

        guard let surfaceView = created as? DatePickerSurfaceView else {
            return XCTFail("Expected DatePickerSurfaceView")
        }

        XCTAssertEqual("date-picker-view", provider.viewType)
        XCTAssertEqual(.date, surfaceView.picker.datePickerMode)
        XCTAssertEqual(.wheels, surfaceView.picker.preferredDatePickerStyle)
        XCTAssertEqual(.dark, surfaceView.overrideUserInterfaceStyle)
        XCTAssertNotNil(surfaceView.picker.minimumDate)
        XCTAssertNotNil(surfaceView.picker.maximumDate)

        // UIControl.sendActions needs a running UIApplication, which a package test bundle does not have.
        XCTAssertEqual(["handleValueChanged"], surfaceView.picker.actions(forTarget: surfaceView, forControlEvent: .valueChanged))
        surfaceView.handleValueChanged()
        XCTAssertEqual("dp-1", emittedSurfaceId)
        XCTAssertEqual("2026-05-27", emittedValue)

        provider.destroyView(surfaceId: "dp-1", view: surfaceView)
    }

    func testSurfaceProducerUsesExpectedProducerType() {
        let producer = DatePickerSurfaceProducer(viewProvider: DatePickerViewProvider())
        XCTAssertEqual("date-picker", producer.producerType)
    }

    func testTimestampsWithAnOffsetAreInstants() throws {
        let options = DatePickerOptions()
        options.timezone = "Asia/Kolkata"
        let expected = try XCTUnwrap(ISO8601DateFormatter().date(from: "2026-05-27T23:00:00Z"))
        for format in [DatePickerOptions.defaultFormat, "yyyy-MM-dd'T'HH:mm:ss'Z'", "yyyy-MM-dd'T'HH:mm'Z'"] {
            options.format = format
            for value in ["2026-05-27T23:00:00.000Z", "2026-05-27T23:00:00Z", "2026-05-27T23:00Z", "2026-05-28T01:00:00+02:00"] {
                XCTAssertEqual(expected, try DateParser.parse(value, options: options), value)
            }
        }
    }

    func testFormatsEndingInALiteralZRoundTripInUTC() throws {
        let instant = try XCTUnwrap(ISO8601DateFormatter().date(from: "2026-05-27T12:00:00Z"))
        let cases = [
            (DatePickerOptions.defaultFormat, "2026-05-27T12:00:00.000Z"),
            ("yyyy-MM-dd'T'HH:mm:ss'Z'", "2026-05-27T12:00:00Z"),
            ("dd/MM/yyyy HH:mm'Z'", "27/05/2026 12:00Z"),
            ("yyyy-MM-dd HH:mm'Z'", "2026-05-27 12:00Z"),
            ("yyyy-LL-dd HH:mm'Z'", "2026-05-27 12:00Z")
        ]
        let options = DatePickerOptions()
        options.locale = "en_US_POSIX"
        for timezone in ["Asia/Kolkata", "America/New_York"] {
            options.timezone = timezone
            for (format, expected) in cases {
                options.format = format
                let emitted = DateParser.format(instant, options: options)
                XCTAssertEqual(expected, emitted)
                XCTAssertEqual(instant, try DateParser.parse(emitted, options: options), "\(timezone) \(format)")
            }
        }
    }

    func testOtherFormatsStayInTheConfiguredTimezone() throws {
        let instant = try XCTUnwrap(ISO8601DateFormatter().date(from: "2026-05-27T23:00:00Z"))
        let options = DatePickerOptions()
        options.locale = "en_US_POSIX"
        options.timezone = "Asia/Kolkata"
        for (format, expected) in [
            ("yyyy-MM-dd'Z'", "2026-05-28Z"),
            ("HH:mm'Z'", "04:30Z"),
            ("yyyy-MM-dd'T'HH:mmZ", "2026-05-28T04:30+0530")
        ] {
            options.format = format
            XCTAssertEqual(expected, DateParser.format(instant, options: options))
        }
    }

    @MainActor
    func testYearAndMonthSurfaceAlwaysUsesWheels() throws {
        guard #available(iOS 17.4, *) else {
            throw XCTSkip("yearAndMonth falls back to date before iOS 17.4")
        }
        let provider = DatePickerViewProvider()
        for style in ["", "inline", "compact", "automatic", "wheels"] {
            let created = provider.createView(surfaceId: "dp-month", options: ["mode": "yearAndMonth", "style": style])
            let picker = (created as? DatePickerSurfaceView)?.picker
            XCTAssertEqual(.yearAndMonth, picker?.datePickerMode)
            XCTAssertEqual(.wheels, picker?.preferredDatePickerStyle)
        }
    }

    @MainActor
    func testSurfaceCanSwitchBetweenInlineDateAndYearAndMonth() throws {
        guard #available(iOS 17.4, *) else {
            throw XCTSkip("yearAndMonth falls back to date before iOS 17.4")
        }
        let options = DatePickerOptions().merged(withSurfaceOptions: ["mode": "date", "style": "inline"])
        let view = DatePickerSurfaceView(surfaceId: "dp-month-switch", options: options)

        view.apply(surfaceOptions: ["mode": "yearAndMonth"])
        XCTAssertEqual(.yearAndMonth, view.picker.datePickerMode)
        XCTAssertEqual(.wheels, view.picker.preferredDatePickerStyle)

        view.apply(surfaceOptions: ["mode": "date"])
        XCTAssertEqual(.date, view.picker.datePickerMode)
        XCTAssertEqual(.inline, view.picker.preferredDatePickerStyle)
    }

    @MainActor
    func testSetDateCommandReportsRejectedDates() {
        let producer = DatePickerSurfaceProducer(viewProvider: DatePickerViewProvider())
        XCTAssertEqual(false, producer.handleCommand("setDate", payload: ["date": "2026-05-27"])?["ok"] as? Bool)

        let config = NativeSurfaceConfig(
            surfaceId: "dp-command",
            width: 320,
            height: 320,
            fps: 30,
            bitrate: 1_000_000,
            stackedAlpha: true,
            options: ["mode": "date"]
        )
        let view = producer.makeView(config: config)
        XCTAssertNotNil(view)
        XCTAssertEqual(true, producer.handleCommand("setDate", payload: ["date": "2026-05-27"])?["ok"] as? Bool)
        XCTAssertEqual(false, producer.handleCommand("setDate", payload: ["date": "not-a-date"])?["ok"] as? Bool)
    }
}
