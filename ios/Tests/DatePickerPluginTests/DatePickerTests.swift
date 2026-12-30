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

        surfaceView.picker.sendActions(for: .valueChanged)
        XCTAssertEqual("dp-1", emittedSurfaceId)
        XCTAssertEqual("2026-05-27", emittedValue)

        provider.destroyView(surfaceId: "dp-1", view: surfaceView)
    }

    func testSurfaceProducerUsesExpectedProducerType() {
        let producer = DatePickerSurfaceProducer(viewProvider: DatePickerViewProvider())
        XCTAssertEqual("date-picker", producer.producerType)
    }
}
