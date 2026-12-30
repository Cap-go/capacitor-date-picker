#if canImport(CapgoNativeSurfaceCore)
import CapgoNativeSurfaceCore
#elseif canImport(CapgoCapacitorNativeSurface)
import CapgoCapacitorNativeSurface
#endif
import Foundation
import UIKit

#if canImport(CapgoNativeSurfaceCore) || canImport(CapgoCapacitorNativeSurface)
/// Mode A `UIViewSurfaceProducer` streaming a native `UIDatePicker` into a DOM `<canvas>`
/// with stacked alpha transparency and pointer forwarding (`producer: "date-picker"`).
public final class DatePickerSurfaceProducer: UIViewSurfaceProducer {
    private let viewProvider: DatePickerViewProvider
    private weak var surfaceView: DatePickerSurfaceView?

    init(viewProvider: DatePickerViewProvider) {
        self.viewProvider = viewProvider
        super.init(producerType: "date-picker")
    }

    @MainActor
    override public func makeView(config: NativeSurfaceConfig) -> UIView? {
        let view = viewProvider.createView(surfaceId: config.surfaceId, options: config.options)
        if let datePickerView = view as? DatePickerSurfaceView {
            datePickerView.onVisualChange = { [weak self] in
                self?.setNeedsRender()
            }
            surfaceView = datePickerView
        }
        return view
    }

    @MainActor
    override public func destroyView(_ view: UIView, config: NativeSurfaceConfig) {
        surfaceView = nil
        viewProvider.destroyView(surfaceId: config.surfaceId, view: view)
    }

    override public func handleCommand(_ command: String, payload: [String: String]) -> [String: Any]? {
        switch command {
        case "setDate":
            guard let dateValue = payload["date"], !dateValue.isEmpty else {
                return ["ok": false, "error": "date is required"]
            }
            Task { @MainActor [weak self] in
                guard let self, let view = self.surfaceView else { return }
                _ = view.setDate(string: dateValue)
                self.setNeedsRender()
            }
            return ["ok": true]
        case "update", "configure":
            Task { @MainActor [weak self] in
                guard let self, let view = self.surfaceView else { return }
                view.apply(surfaceOptions: payload)
                self.setNeedsRender()
            }
            return ["ok": true]
        case "redraw", "refresh":
            setNeedsRender()
            return ["ok": true]
        default:
            return super.handleCommand(command, payload: payload)
        }
    }
}
#endif
