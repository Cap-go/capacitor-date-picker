import Foundation
import UIKit

@objc public class DatePicker: NSObject {
    @objc public func getPluginVersion() -> String {
        return "ios"
    }
}

final class DatePickerView: UIView {
    let picker = UIDatePicker()

    var onDone: ((Date) -> Void)?
    var onCancel: (() -> Void)?

    let options: DatePickerOptions
    let panel = UIView()
    let titleLabel = UILabel()
    private let doneButton = UIButton(type: .system)
    private let cancelButton = UIButton(type: .system)
    // The blur starts with no effect; animating `effect` (not `alpha`) is the supported way to fade a blur in.
    let blur = UIVisualEffectView(effect: nil)
    let blurEffect = UIBlurEffect(style: .dark)
    var isDismissing = false
    // The sheet runs to the screen edge so its background fills the home-indicator area;
    // the buttons stay above it through the panel's safe area.
    private lazy var bottomConstraint = panel.bottomAnchor.constraint(equalTo: bottomAnchor)
    private lazy var centerConstraint = panel.centerYAnchor.constraint(equalTo: centerYAnchor)

    init(options: DatePickerOptions) {
        self.options = options
        super.init(frame: .zero)
        build()
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        return nil
    }

    override func accessibilityPerformEscape() -> Bool {
        cancelTapped()
        return true
    }

    private func build() {
        backgroundColor = .clear
        // Keep VoiceOver inside the picker instead of reading the web view behind it.
        accessibilityViewIsModal = true
        blur.translatesAutoresizingMaskIntoConstraints = false
        addSubview(blur)
        NSLayoutConstraint.activate([
            blur.leadingAnchor.constraint(equalTo: leadingAnchor),
            blur.trailingAnchor.constraint(equalTo: trailingAnchor),
            blur.topAnchor.constraint(equalTo: topAnchor),
            blur.bottomAnchor.constraint(equalTo: bottomAnchor)
        ])

        let tap = UITapGestureRecognizer(target: self, action: #selector(cancelTapped))
        blur.addGestureRecognizer(tap)
        blur.isAccessibilityElement = true
        blur.accessibilityLabel = options.cancelText
        blur.accessibilityTraits = .button

        configurePanel()
        configureTitle()
        configurePicker()
        configureButtons()
        configureTheme()
    }

    private func configurePanel() {
        panel.translatesAutoresizingMaskIntoConstraints = false
        panel.layer.cornerRadius = isInline ? 12 : 16
        panel.layer.cornerCurve = .continuous
        if !isInline {
            panel.layer.maskedCorners = [.layerMinXMinYCorner, .layerMaxXMinYCorner]
        }
        panel.layer.masksToBounds = true
        addSubview(panel)

        let width = options.style == "inline"
            ? panel.widthAnchor.constraint(lessThanOrEqualToConstant: 390)
            : panel.widthAnchor.constraint(equalTo: widthAnchor)
        width.priority = .required

        NSLayoutConstraint.activate([
            panel.centerXAnchor.constraint(equalTo: centerXAnchor),
            width
        ])

        if options.style == "inline" {
            centerConstraint.isActive = true
            panel.leadingAnchor.constraint(greaterThanOrEqualTo: leadingAnchor, constant: 16).isActive = true
            panel.trailingAnchor.constraint(lessThanOrEqualTo: trailingAnchor, constant: -16).isActive = true
        } else {
            bottomConstraint.isActive = true
        }
    }

    private func configureTitle() {
        titleLabel.translatesAutoresizingMaskIntoConstraints = false
        titleLabel.textAlignment = .center
        titleLabel.font = .preferredFont(forTextStyle: .headline)
        titleLabel.adjustsFontForContentSizeCategory = true
        // Wrap, but cap at 3 lines (tail-truncated) so a long title cannot push the picker offscreen.
        titleLabel.numberOfLines = 3
        titleLabel.accessibilityTraits = .header
        titleLabel.text = titleText(for: picker.date)
        panel.addSubview(titleLabel)

        NSLayoutConstraint.activate([
            titleLabel.leadingAnchor.constraint(equalTo: panel.leadingAnchor, constant: 16),
            titleLabel.trailingAnchor.constraint(equalTo: panel.trailingAnchor, constant: -16),
            titleLabel.topAnchor.constraint(equalTo: panel.topAnchor, constant: 12),
            titleLabel.heightAnchor.constraint(greaterThanOrEqualToConstant: 28)
        ])
    }

    private func configurePicker() {
        picker.translatesAutoresizingMaskIntoConstraints = false
        picker.date = options.date ?? Date()
        picker.minimumDate = options.min
        picker.maximumDate = options.max
        picker.timeZone = options.timeZoneValue
        picker.locale = pickerLocale()
        var calendar = Calendar(identifier: .gregorian)
        calendar.locale = picker.locale
        calendar.timeZone = options.timeZoneValue
        picker.calendar = calendar
        picker.minuteInterval = options.minuteStep
        applyMode()
        applyStyle()
        picker.addTarget(self, action: #selector(dateChanged), for: .valueChanged)
        panel.addSubview(picker)

        NSLayoutConstraint.activate([
            picker.leadingAnchor.constraint(equalTo: panel.leadingAnchor, constant: 8),
            picker.trailingAnchor.constraint(equalTo: panel.trailingAnchor, constant: -8),
            picker.topAnchor.constraint(equalTo: titleLabel.bottomAnchor, constant: 8)
        ])
    }

    private func configureButtons() {
        let separator = UIView()
        separator.translatesAutoresizingMaskIntoConstraints = false
        separator.backgroundColor = .separator

        let stack = UIStackView(arrangedSubviews: [cancelButton, doneButton])
        stack.translatesAutoresizingMaskIntoConstraints = false
        stack.axis = .horizontal
        stack.distribution = .fillEqually

        cancelButton.setTitle(options.cancelText, for: .normal)
        doneButton.setTitle(options.doneText, for: .normal)
        // Done is the primary action: semibold like UIKit bar buttons; both follow Dynamic Type.
        let bodyFont = UIFont.preferredFont(forTextStyle: .body)
        cancelButton.titleLabel?.font = bodyFont
        doneButton.titleLabel?.font = UIFontMetrics(forTextStyle: .body).scaledFont(for: .systemFont(ofSize: 17, weight: .semibold))
        for button in [cancelButton, doneButton] {
            button.titleLabel?.adjustsFontForContentSizeCategory = true
            button.titleLabel?.adjustsFontSizeToFitWidth = true
            button.titleLabel?.minimumScaleFactor = 0.7
        }
        cancelButton.addTarget(self, action: #selector(cancelTapped), for: .touchUpInside)
        doneButton.addTarget(self, action: #selector(doneTapped), for: .touchUpInside)

        panel.addSubview(separator)
        panel.addSubview(stack)

        NSLayoutConstraint.activate([
            separator.leadingAnchor.constraint(equalTo: panel.leadingAnchor),
            separator.trailingAnchor.constraint(equalTo: panel.trailingAnchor),
            separator.topAnchor.constraint(equalTo: picker.bottomAnchor, constant: 8),
            separator.heightAnchor.constraint(equalToConstant: 1 / UIScreen.main.scale),
            stack.leadingAnchor.constraint(equalTo: panel.leadingAnchor),
            stack.trailingAnchor.constraint(equalTo: panel.trailingAnchor),
            stack.topAnchor.constraint(equalTo: separator.bottomAnchor),
            stack.heightAnchor.constraint(greaterThanOrEqualToConstant: 44),
            stack.bottomAnchor.constraint(equalTo: panel.safeAreaLayoutGuide.bottomAnchor)
        ])
    }

    private func configureTheme() {
        let dark = options.theme == "dark"
        let followsSystem = options.theme == "auto"
        let titleFont = UIColor(hex: options.titleFontColor) ?? (dark ? .white : .label)
        let defaultTitleBackground: UIColor = followsSystem ? .secondarySystemBackground : .systemBackground
        let titleBackground = UIColor(hex: options.titleBgColor) ?? (dark ? UIColor(white: 0.08, alpha: 1) : defaultTitleBackground)
        let panelBackground = UIColor(hex: options.bgColor) ?? titleBackground
        let buttonBackground = UIColor(hex: options.buttonBgColor) ?? panelBackground
        let buttonFont = UIColor(hex: options.buttonFontColor) ?? (dark ? .white : .systemBlue)

        let style: UIUserInterfaceStyle = followsSystem ? .unspecified : (dark ? .dark : .light)
        overrideUserInterfaceStyle = style
        picker.overrideUserInterfaceStyle = style
        if let fontColor = UIColor(hex: options.fontColor) {
            applyPickerTextColorIfSupported(fontColor)
        }

        panel.backgroundColor = panelBackground
        titleLabel.textColor = titleFont
        titleLabel.backgroundColor = titleBackground
        cancelButton.backgroundColor = buttonBackground
        doneButton.backgroundColor = buttonBackground
        cancelButton.setTitleColor(buttonFont, for: .normal)
        doneButton.setTitleColor(buttonFont, for: .normal)
    }

    private func applyMode() {
        if options.mode == "yearAndMonth" {
            if #available(iOS 17.4, *) {
                picker.datePickerMode = .yearAndMonth
            } else {
                picker.datePickerMode = UIDatePicker.Mode(rawValue: 4269) ?? .date
            }
            return
        }

        if options.mode == "time" {
            picker.datePickerMode = .time
        } else if options.mode == "countDownTimer" {
            picker.datePickerMode = .countDownTimer
        } else if options.mode == "dateAndTime", options.mergedDateAndTime || options.style == "inline" {
            picker.datePickerMode = .dateAndTime
        } else {
            picker.datePickerMode = .date
        }
    }

    private func applyStyle() {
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

    private func pickerLocale() -> Locale {
        if options.is24h && (options.mode == "time" || options.mode == "dateAndTime") {
            return Locale(identifier: "en_GB")
        }
        return options.localeValue
    }

    private func titleText(for date: Date) -> String {
        if let title = options.title {
            return title
        }

        let formatter = DateFormatter()
        formatter.locale = options.localeValue
        formatter.timeZone = options.timeZoneValue

        if options.mode == "time" {
            formatter.dateFormat = options.is24h ? "HH:mm" : "h:mm a"
        } else if options.mode == "yearAndMonth" {
            formatter.dateFormat = "LLLL yyyy"
        } else if options.mode == "date" || options.mode == "range" {
            formatter.dateStyle = .medium
        } else {
            formatter.dateFormat = options.is24h ? "EEE, MMM d, yyyy HH:mm" : "EEE, MMM d, yyyy h:mm a"
        }
        return formatter.string(from: date)
    }

    @objc private func dateChanged() {
        titleLabel.text = titleText(for: picker.date)
    }

    @objc private func doneTapped() {
        if options.mode == "dateAndTime",
           picker.datePickerMode == .date,
           !options.mergedDateAndTime,
           options.style != "inline" {
            let selected = picker.date
            // Cross-fade to the time step and let the panel resize smoothly instead of jumping.
            UIView.transition(
                with: panel,
                duration: UIAccessibility.isReduceMotionEnabled ? 0.15 : 0.2,
                options: [.transitionCrossDissolve, .allowUserInteraction]
            ) {
                self.picker.datePickerMode = .time
                self.picker.setDate(selected, animated: false)
                self.titleLabel.text = self.titleText(for: selected)
                self.layoutIfNeeded()
            }
            UIAccessibility.post(notification: .layoutChanged, argument: picker)
            return
        }

        onDone?(picker.date)
    }

    @objc private func cancelTapped() {
        onCancel?()
    }
}

private extension DatePickerView {
    func applyPickerTextColorIfSupported(_ color: UIColor) {
        if picker.responds(to: UIDatePickerPrivateThemeAPI.setTextColorSelector) {
            // appstore-2.5.2-allow: UIDatePicker private textColor KVC preserves wheel label color; static key constant
            picker.setValue(color, forKey: UIDatePickerPrivateThemeAPI.textColorKey)
            return
        }
        picker.tintColor = color
    }
}

private enum UIDatePickerPrivateThemeAPI {
    static let textColorKey = "textColor"
    // appstore-2.5.2-allow: compile-time Selector for private setter responds(to:) check
    static let setTextColorSelector = Selector("setTextColor:")
}
