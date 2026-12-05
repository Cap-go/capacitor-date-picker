import UIKit

// MARK: - Presentation

extension DatePickerView {
    var isInline: Bool {
        options.style == "inline"
    }

    private var hiddenPanelTransform: CGAffineTransform {
        if UIAccessibility.isReduceMotionEnabled {
            return .identity
        }
        return isInline
            ? CGAffineTransform(scaleX: 0.94, y: 0.94)
            : CGAffineTransform(translationX: 0, y: panel.bounds.height)
    }

    func present(in parent: UIView) {
        translatesAutoresizingMaskIntoConstraints = false
        parent.addSubview(self)
        NSLayoutConstraint.activate([
            leadingAnchor.constraint(equalTo: parent.leadingAnchor),
            trailingAnchor.constraint(equalTo: parent.trailingAnchor),
            topAnchor.constraint(equalTo: parent.topAnchor),
            bottomAnchor.constraint(equalTo: parent.bottomAnchor)
        ])

        layoutIfNeeded()
        // A bottom sheet slides in fully opaque, like a system sheet; the centered card fades and scales.
        panel.alpha = isInline || UIAccessibility.isReduceMotionEnabled ? 0 : 1
        panel.transform = hiddenPanelTransform

        let reduceMotion = UIAccessibility.isReduceMotionEnabled
        let interactive: UIView.AnimationOptions = [.allowUserInteraction, .beginFromCurrentState]

        UIView.animate(withDuration: 0.25, delay: 0, options: interactive.union(.curveEaseOut)) {
            self.blur.effect = self.blurEffect
        }

        if reduceMotion {
            UIView.animate(withDuration: 0.2, delay: 0, options: interactive.union(.curveEaseOut)) {
                self.panel.alpha = 1
            }
        } else {
            UIView.animate(
                withDuration: isInline ? 0.4 : 0.5,
                delay: 0,
                usingSpringWithDamping: isInline ? 0.82 : 0.9,
                initialSpringVelocity: 0,
                options: interactive
            ) {
                self.panel.alpha = 1
                self.panel.transform = .identity
            }
        }

        UIAccessibility.post(notification: .screenChanged, argument: titleLabel)
    }

    func dismiss(completion: (() -> Void)? = nil) {
        guard !isDismissing else {
            return
        }
        isDismissing = true
        // Ignore further taps (for example a fast double tap on Done) while leaving. The root view
        // stays enabled so it keeps absorbing touches instead of letting them reach the web view.
        panel.isUserInteractionEnabled = false
        blur.isUserInteractionEnabled = false

        let reduceMotion = UIAccessibility.isReduceMotionEnabled
        // Exits are quicker than entrances; beginFromCurrentState retargets a still-running present.
        UIView.animate(
            withDuration: isInline || reduceMotion ? 0.18 : 0.25,
            delay: 0,
            options: [.beginFromCurrentState, .curveEaseOut]
        ) {
            self.blur.effect = nil
            if self.isInline || reduceMotion {
                self.panel.alpha = 0
            }
            self.panel.transform = self.hiddenPanelTransform
        } completion: { _ in
            self.removeFromSuperview()
            completion?()
        }
    }
}

// MARK: - Layout

enum DatePickerLayout {
    /// Widest the bottom sheet gets, so Cancel and Done stay close together on wide screens such as
    /// an unfolded foldable or an iPad, instead of sitting at opposite edges of the display.
    static let maxSheetWidth: CGFloat = 600
    /// Widest the centered inline card gets.
    static let maxCardWidth: CGFloat = 390
    /// Space kept between the centered card and the safe area.
    static let cardMargin: CGFloat = 16
}

extension DatePickerView {
    func configurePanel() {
        panel.translatesAutoresizingMaskIntoConstraints = false
        panel.layer.cornerRadius = isInline ? 12 : 16
        panel.layer.cornerCurve = .continuous
        if !isInline {
            panel.layer.maskedCorners = [.layerMinXMinYCorner, .layerMaxXMinYCorner]
        }
        panel.layer.masksToBounds = true
        addSubview(panel)

        // Layout is relative to the safe area and uses constraints only (never a cached screen size),
        // so the picker re-lays out on a live fold, unfold or rotation and keeps clear of the status
        // bar, notch, Dynamic Island and the cover-screen camera of foldables.
        let safeArea = safeAreaLayoutGuide
        if isInline {
            let centerX = panel.centerXAnchor.constraint(equalTo: safeArea.centerXAnchor)
            let centerY = panel.centerYAnchor.constraint(equalTo: safeArea.centerYAnchor)
            // Centering gives way before the panel is allowed to cross the safe area.
            centerX.priority = .defaultHigh
            centerY.priority = .defaultHigh
            NSLayoutConstraint.activate([
                centerX,
                centerY,
                panel.widthAnchor.constraint(lessThanOrEqualToConstant: DatePickerLayout.maxCardWidth),
                panel.leadingAnchor.constraint(greaterThanOrEqualTo: safeArea.leadingAnchor, constant: DatePickerLayout.cardMargin),
                panel.trailingAnchor.constraint(lessThanOrEqualTo: safeArea.trailingAnchor, constant: -DatePickerLayout.cardMargin),
                panel.topAnchor.constraint(greaterThanOrEqualTo: safeArea.topAnchor, constant: DatePickerLayout.cardMargin),
                panel.bottomAnchor.constraint(lessThanOrEqualTo: safeArea.bottomAnchor, constant: -DatePickerLayout.cardMargin)
            ])
        } else {
            // The sheet runs to the bottom screen edge so its background fills the home-indicator area;
            // the buttons stay above it through the panel's safe area. It fills the width of a phone,
            // but is capped and centered on wide screens.
            let fillWidth = panel.widthAnchor.constraint(equalTo: widthAnchor)
            // Just below required: only the width cap may beat it, never the picker's content hugging.
            fillWidth.priority = UILayoutPriority(UILayoutPriority.required.rawValue - 1)
            NSLayoutConstraint.activate([
                panel.centerXAnchor.constraint(equalTo: centerXAnchor),
                fillWidth,
                panel.widthAnchor.constraint(lessThanOrEqualToConstant: DatePickerLayout.maxSheetWidth),
                panel.widthAnchor.constraint(lessThanOrEqualTo: widthAnchor),
                panel.topAnchor.constraint(greaterThanOrEqualTo: safeArea.topAnchor),
                panel.bottomAnchor.constraint(equalTo: bottomAnchor)
            ])
        }
    }
}
