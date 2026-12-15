import BoneSpinKit
import SwiftUI

@main
struct BoneSpinApp: App {
    @StateObject private var auth: AuthManager
    @StateObject private var online: OnlineSession
    @Environment(\.scenePhase) private var scenePhase

    init() {
        let auth = AuthManager()
        _auth = StateObject(wrappedValue: auth)
        _online = StateObject(wrappedValue: OnlineSession(auth: auth))
    }

    var body: some Scene {
        WindowGroup {
            HomeView()
                .environmentObject(auth)
                .environmentObject(online)
                .preferredColorScheme(.dark)
                .tint(Theme.yellow)
        }
        .onChange(of: scenePhase) { _, phase in
            // Back from another app or a locked phone: check the line at once.
            if phase == .active { online.nudge() }
        }
    }
}
