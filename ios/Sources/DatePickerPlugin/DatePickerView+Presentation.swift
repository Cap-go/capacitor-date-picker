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
