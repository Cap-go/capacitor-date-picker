// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "CapgoCapacitorDatePicker",
    platforms: [.iOS(.v16)],
    products: [
        .library(
            name: "CapgoCapacitorDatePicker",
            targets: ["DatePickerPlugin"])
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor.git", from: "9.0.0"),
        .package(url: "https://github.com/Cap-go/capacitor-native-surface.git", from: "9.1.1"), // native-surface (configured by sync hook)
    ],
    targets: [
        .target(
            name: "DatePickerPlugin",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor"),
                .product(name: "CapgoNativeSurfaceCore", package: "capacitor-native-surface"), // native-surface (configured by sync hook)
                .product(name: "CapgoCapacitorNativeSurface", package: "capacitor-native-surface"), // native-surface (configured by sync hook)
            ],
            path: "ios/Sources/DatePickerPlugin"),
        .testTarget(
            name: "DatePickerPluginTests",
            dependencies: [
                "DatePickerPlugin",
                .product(name: "CapgoNativeSurfaceCore", package: "capacitor-native-surface"), // native-surface (configured by sync hook)
            ],
            path: "ios/Tests/DatePickerPluginTests")
    ]
)
