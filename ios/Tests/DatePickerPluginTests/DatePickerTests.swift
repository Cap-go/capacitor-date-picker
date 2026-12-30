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
