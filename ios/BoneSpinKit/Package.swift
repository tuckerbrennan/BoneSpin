// swift-tools-version:5.9
// BoneSpinKit: the BoneSpin rules, every mode, the bots and the online client,
// ported from public/{engine,bot}.js and public/modes/. No UI, so it builds and
// tests on macOS, iOS and Linux (`swift test`).
import PackageDescription

let package = Package(
    name: "BoneSpinKit",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [
        .library(name: "BoneSpinKit", targets: ["BoneSpinKit"]),
    ],
    targets: [
        .target(name: "BoneSpinKit"),
        .testTarget(name: "BoneSpinKitTests", dependencies: ["BoneSpinKit"],
                    resources: [.copy("Fixtures")]),
    ]
)
