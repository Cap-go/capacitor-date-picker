#if canImport(CapgoNativeSurfaceCore)
import CapgoNativeSurfaceCore
#elseif canImport(CapgoCapacitorNativeSurface)
import CapgoCapacitorNativeSurface
#endif
import Foundation
import UIKit

#if canImport(CapgoNativeSurfaceCore) || canImport(CapgoCapacitorNativeSurface)
@MainActor
final class DatePickerSurfaceView: UIView {
    let surfaceId: String
    let picker = StyledSurfaceDatePicker()
    private(set) var options: DatePickerOptions

    var onDateChange: ((Date, DatePickerOptions) -> Void)?
    var onVisualChange: (() -> Void)?

    private var pickerFontColor: UIColor?

    init(surfaceId: String, options: DatePickerOptions) {
        self.surfaceId = surfaceId
        self.options = options
        super.init(frame: .zero)
        setupView()
        applyOptions(options)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        return nil
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        if let pickerFontColor {
            DatePickerTheming.applyFontColor(pickerFontColor, to: picker)
        }
    }

    func apply(surfaceOptions: [String: String]) {
        let updated = options.merged(withSurfaceOptions: surfaceOptions)
        applyOptions(updated)
        setNeedsLayout()
        layoutIfNeeded()
        onVisualChange?()
    }

    @discardableResult
    func setDate(string: String) -> Bool {
        guard let parsed = try? DateParser.parse(string, options: options) else {
            return false
        }
        options.date = parsed
        showSelection()
        setNeedsLayout()
        layoutIfNeeded()
        onVisualChange?()
        return true
    }

    private func setupView() {
        backgroundColor = .clear
        isOpaque = false
        clipsToBounds = true

        picker.translatesAutoresizingMaskIntoConstraints = false
        picker.addTarget(self, action: #selector(handleValueChanged), for: .valueChanged)
        addSubview(picker)

        let widthConstraint = picker.widthAnchor.constraint(equalTo: widthAnchor)
        widthConstraint.priority = .defaultLow
        let heightConstraint = picker.heightAnchor.constraint(equalTo: heightAnchor)
        heightConstraint.priority = .defaultLow

        NSLayoutConstraint.activate([
            picker.centerXAnchor.constraint(equalTo: centerXAnchor),
            picker.centerYAnchor.constraint(equalTo: centerYAnchor),
            picker.leadingAnchor.constraint(greaterThanOrEqualTo: leadingAnchor),
            picker.trailingAnchor.constraint(lessThanOrEqualTo: trailingAnchor),
            picker.topAnchor.constraint(greaterThanOrEqualTo: topAnchor),
            picker.bottomAnchor.constraint(lessThanOrEqualTo: bottomAnchor),
            widthConstraint,
            heightConstraint
        ])
    }

    private func applyOptions(_ nextOptions: DatePickerOptions) {
        options = nextOptions

        picker.timeZone = options.timeZoneValue
        picker.locale = pickerLocale()
        var calendar = Calendar(identifier: .gregorian)
        calendar.locale = picker.locale
        calendar.timeZone = options.timeZoneValue
        picker.calendar = calendar
        picker.minuteInterval = options.minuteStep
        picker.minimumDate = options.min
        picker.maximumDate = options.max

        applyMode()
        applyStyle()
        // The mode decides whether the selection is a date or a countdown duration.
        showSelection()
        applyTheme()
    }

    private func showSelection() {
        guard let date = options.date else {
            return
        }
        guard options.mode == "countDownTimer" else {
            picker.setDate(date, animated: false)
            return
        }
        let time = selectionCalendar.dateComponents([.hour, .minute], from: date)
        picker.countDownDuration = TimeInterval((time.hour ?? 0) * 3600 + (time.minute ?? 0) * 60)
    }

    /// The picker selection as a date. A countdown duration becomes that time of day on the selected day.
    private func currentSelection() -> Date {
        guard options.mode == "countDownTimer" else {
            return picker.date
        }
        let minutes = Int(picker.countDownDuration) / 60
        let day = options.date ?? Date()
        return selectionCalendar.date(bySettingHour: minutes / 60, minute: minutes % 60, second: 0, of: day) ?? day
    }

    private var selectionCalendar: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = options.timeZoneValue
        return calendar
    }

    private func applyMode() {
        switch options.mode {
        case "yearAndMonth":
            if #available(iOS 17.4, *) {
                // Like countdown mode, UIKit supports this mode only with the wheels style.
                picker.preferredDatePickerStyle = .wheels
                picker.datePickerMode = .yearAndMonth
            } else {
                picker.datePickerMode = .date
            }
        case "time":
            picker.datePickerMode = .time
        case "countDownTimer":
            // UIKit raises an exception for countdown mode with the inline or compact style, so the
            // wheels style must be active before the mode changes.
            picker.preferredDatePickerStyle = .wheels
            picker.datePickerMode = .countDownTimer
        case "date":
            picker.datePickerMode = .date
        default:
            picker.datePickerMode = .dateAndTime
        }
    }

    private func applyStyle() {
        if options.mode == "countDownTimer" {
            picker.preferredDatePickerStyle = .wheels
            return
        }
        if #available(iOS 17.4, *), options.mode == "yearAndMonth" {
            picker.preferredDatePickerStyle = .wheels
            return
        }
        switch options.style {
        case "wheels":
            picker.preferredDatePickerStyle = .wheels
        case "compact":
            picker.preferredDatePickerStyle = .compact
        case "automatic":
            picker.preferredDatePickerStyle = .automatic
        default:
            picker.preferredDatePickerStyle = .inline
        }
    }

    private func applyTheme() {
        let dark = options.theme == "dark"
        let followsSystem = options.theme == "auto"
        let interfaceStyle: UIUserInterfaceStyle = followsSystem ? .unspecified : (dark ? .dark : .light)
        overrideUserInterfaceStyle = interfaceStyle
        picker.overrideUserInterfaceStyle = interfaceStyle

        backgroundColor = UIColor(hex: options.bgColor) ?? .clear
        pickerFontColor = UIColor(hex: options.fontColor)
        picker.fontColorOverride = pickerFontColor
        if let pickerFontColor {
            DatePickerTheming.applyFontColor(pickerFontColor, to: picker)
        }
    }

    private func pickerLocale() -> Locale {
        if options.is24h && (options.mode == "time" || options.mode == "dateAndTime") {
            return Locale(identifier: "en_GB")
        }
        return options.localeValue
    }

    @objc func handleValueChanged() {
        let selected = currentSelection()
        options.date = selected
        onDateChange?(selected, options)
        onVisualChange?()
    }
}

final class StyledSurfaceDatePicker: UIDatePicker {
    var fontColorOverride: UIColor?

    override func layoutSubviews() {
        super.layoutSubviews()
        if let fontColorOverride {
            DatePickerTheming.applyLabelTextColor(fontColorOverride, in: self)
        }
    }

    override func didMoveToWindow() {
        super.didMoveToWindow()
        if window != nil, let fontColorOverride {
            DatePickerTheming.applyFontColor(fontColorOverride, to: self)
        }
    }
}

/// Mode B `NativeViewProvider` hosting a genuine inline/wheel/compact `UIDatePicker` (`date-picker-view`).
public final class DatePickerViewProvider: NativeViewProvider {
    public let viewType = "date-picker-view"

    var onDateChange: ((String, Date, DatePickerOptions) -> Void)?
    private let baseOptionsProvider: () -> DatePickerOptions
    @MainActor private var activeViews: [String: DatePickerSurfaceView] = [:]

    init(baseOptionsProvider: @escaping () -> DatePickerOptions = { DatePickerOptions() }) {
        self.baseOptionsProvider = baseOptionsProvider
    }

    @MainActor
    public func createView(surfaceId: String, options: [String: String]) -> UIView {
        let resolved = baseOptionsProvider().merged(withSurfaceOptions: options)
        let view = DatePickerSurfaceView(surfaceId: surfaceId, options: resolved)
        view.onDateChange = { [weak self] date, currentOptions in
            self?.onDateChange?(surfaceId, date, currentOptions)
        }
        activeViews[surfaceId] = view
        return view
    }

    @MainActor
    public func destroyView(surfaceId: String, view: UIView) {
        activeViews.removeValue(forKey: surfaceId)
    }

    @MainActor
    func updateView(surfaceId: String, options: [String: String]) -> Bool {
        guard let view = activeViews[surfaceId] else {
            return false
        }
        view.apply(surfaceOptions: options)
        return true
    }
}
#endif
