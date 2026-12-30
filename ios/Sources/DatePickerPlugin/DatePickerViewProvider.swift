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
    /// The last countdown selection; its duration cannot always be read back from the date. Updates that
    /// do not set a date keep it. An explicit date clears it, so the instant alone decides what is shown.
    private var countdown: CountdownSelection?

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
        if let date = surfaceOptions["date"], (try? DateParser.parse(date, options: updated)) != nil {
            countdown = nil
        }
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
        countdown = nil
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
        // UIKit does not support date limits in countdown mode; CountdownSelection applies them instead.
        let isCountdown = options.mode == "countDownTimer"
        picker.minimumDate = isCountdown ? nil : options.min
        picker.maximumDate = isCountdown ? nil : options.max

        applyMode()
        applyStyle()
        // The mode decides whether the selection is a date or a countdown duration.
        showSelection()
        applyTheme()
    }

    private func showSelection() {
        guard options.mode == "countDownTimer" else {
            if let date = options.date {
                picker.setDate(date, animated: false)
            }
            return
        }
        let selected = options.date == nil ? pickedWallClock() : selectedWallClock()
        let accepted = CountdownSelection.clamp(selected, options: options)
        if options.date != nil || accepted != selected {
            acceptCountdown(accepted)
        }
    }

    /// The selected day and duration as wall-clock time.
    private func selectedWallClock() -> TimeInterval {
        let date = options.date ?? Date()
        if let countdown, countdown.date == date, countdown.configuredTimeZone == options.timeZoneValue {
            return countdown.wallClock
        }
        return CountdownSelection.wallClock(of: date, in: options.timeZoneValue)
    }

    /// The duration shown by the picker on the selected day.
    private func pickedWallClock() -> TimeInterval {
        let duration = (picker.countDownDuration / 60).rounded(.down) * 60
        return CountdownSelection.startOfDay(selectedWallClock()) + duration
    }

    /// Stores a countdown selection and shows its duration in the picker.
    private func acceptCountdown(_ wallClock: TimeInterval) {
        let selection = CountdownSelection(
            wallClock: wallClock,
            timeZone: options.timeZoneValue,
            reference: options.date ?? Date()
        )
        countdown = selection
        options.date = selection.date
        if picker.countDownDuration != selection.duration {
            picker.countDownDuration = selection.duration
        }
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
        guard options.mode == "countDownTimer" else {
            options.date = picker.date
            onDateChange?(picker.date, options)
            onVisualChange?()
            return
        }
        acceptCountdown(CountdownSelection.clamp(pickedWallClock(), options: options))
        if let countdown {
            // Format in the timezone where the date reads as the selected duration.
            let eventOptions = options.clone()
            if countdown.timeZone != countdown.configuredTimeZone {
                eventOptions.timezone = countdown.timeZone.identifier
            }
            onDateChange?(countdown.date, eventOptions)
        }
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
