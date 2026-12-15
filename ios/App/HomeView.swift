import BoneSpinKit
import SwiftUI

/// The start menu, like the website's: your name, the mode and its settings,
/// bots, then Play online. A game in progress opens again by itself, so an app
/// switch, the app being closed or a reboot drops you back into it.
struct HomeView: View {
    @EnvironmentObject private var auth: AuthManager
    @EnvironmentObject private var online: OnlineSession

    @AppStorage(Keys.name) private var name = "You"
    @AppStorage(Keys.mode) private var modeId = "classic"
    @AppStorage(Keys.opponents) private var opponents = 1
    @AppStorage(Keys.skill) private var skill = "normal"
    @AppStorage(Keys.speed) private var speed = "human"
    @State private var settings: Settings = [:]
    @State private var controller: GameController?
    @State private var lastOptions: LocalOptions?
    @State private var hasSaved = Store.savedGame != nil
    @State private var showRules = false
    @State private var booted = false

    private var mode: Mode { Modes.byId(modeId) }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 18) {
                    header
                    if hasSaved {
                        Button(action: resume) {
                            Label("Back to your game", systemImage: "play.fill").frame(maxWidth: .infinity)
                        }
                        .buttonStyle(PrimaryButtonStyle())
                    }
                    setupCard
                    OnlineCard(modeId: modeId, settings: settings)
                    Button("How to play \(mode.name)") { showRules = true }
                        .foregroundStyle(Theme.cyan)
                }
                .padding(20)
                .frame(maxWidth: 560)
                .frame(maxWidth: .infinity)
            }
            .background(Theme.bg.ignoresSafeArea())
            .foregroundStyle(Theme.text)
        }
        .onAppear(perform: boot)
        .onChange(of: modeId) { _, _ in settings = Store.settings(for: mode) }
        .onChange(of: settings) { _, s in Store.save(settings: s, for: modeId) }
        .fullScreenCover(item: $controller, onDismiss: { hasSaved = Store.savedGame != nil }) { c in
            GameView(controller: c, onClose: { controller = nil }, onPlayAgain: playAgain)
        }
        .fullScreenCover(isPresented: inRoom) {
            OnlineRoomView()
                .environmentObject(online)
        }
        .sheet(isPresented: $showRules) { RulesView(mode: mode) }
    }

    private var header: some View {
        VStack(spacing: 8) {
            MoonFace().frame(width: 72, height: 72)
                .shadow(color: Theme.purple.opacity(0.55), radius: 10)
            Text("BoneSpin").font(.system(size: 40, weight: .heavy, design: .rounded))
            Text("Roll five dice up to three times and fill your card")
                .font(.subheadline).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
            HStack(spacing: 8) {
                ForEach(1...5, id: \.self) { v in
                    DieView(face: DieFace(id: v, value: [5, 2, 6, 3, 1][v - 1], held: false, locked: false, enabled: false), size: 34)
                }
            }
            .padding(.top, 6)
        }
        .padding(.top, 12)
    }

    private var setupCard: some View {
        CardBox {
            Text("Play on this phone").font(.headline)
            LabeledContent("Your name") {
                TextField("You", text: $name)
                    .multilineTextAlignment(.trailing)
                    .textInputAutocapitalization(.words)
                    .autocorrectionDisabled()
                    .onChange(of: name) { _, v in if v.count > 16 { name = String(v.prefix(16)) } }
            }
            Picker("Game mode", selection: $modeId) {
                ForEach(Modes.menu, id: \.id) { m in
                    Text(m.playable ? m.name : "\(m.name) (coming soon)").tag(m.id).disabled(!m.playable)
                }
            }
            Text(mode.blurb).font(.footnote).foregroundStyle(Theme.muted)
            Picker("Opponents", selection: $opponents) {
                ForEach(0...5, id: \.self) { n in Text(n == 0 ? "None (solo)" : "\(n) bot\(n == 1 ? "" : "s")").tag(n) }
            }
            if opponents > 0 {
                Picker("Bot skill", selection: $skill) {
                    Text("Easy").tag("easy"); Text("Normal").tag("normal"); Text("Hard").tag("hard")
                }
                .pickerStyle(.segmented)
                Picker("Bot speed", selection: $speed) {
                    Text("Like a person").tag("human"); Text("Fast").tag("fast")
                }
            }
            ModeSettingsView(mode: mode, settings: $settings)
            Button(action: startGame) {
                Text(hasSaved ? "Start a new game" : "Start game").frame(maxWidth: .infinity)
            }
            .buttonStyle(PrimaryButtonStyle())
        }
    }

    /// The online room covers the home screen while we're in one.
    private var inRoom: Binding<Bool> {
        Binding(get: { online.state.room != nil && controller == nil },
                set: { shown in if !shown && online.state.room != nil { online.leave() } })
    }

    private func boot() {
        settings = Store.settings(for: mode)
        guard !booted else { return }
        booted = true
        // Carry on with the game on this device, if there is one.
        if Store.savedGame != nil { resume() }
        // An online seat from before: the server puts us back in our room.
        if online.canConnect && online.hasSession { online.connect() }
    }

    private func startGame() {
        let n = name.trimmingCharacters(in: .whitespaces)
        let opts = LocalOptions(modeId: modeId, name: n.isEmpty ? "You" : String(n.prefix(16)), opponents: opponents,
                                skill: skill, fast: speed == "fast", settings: settings)
        if online.state.room != nil { online.leave() }
        open(opts)
    }

    private func open(_ opts: LocalOptions) {
        Store.saveGame(nil)
        lastOptions = opts
        controller = GameController(local: LocalGame(opts: opts))
    }

    private func playAgain() {
        guard let opts = lastOptions ?? controller?.local?.opts else { return }
        controller = nil
        // A moment for the old screen to go before the new one opens.
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 350_000_000)
            open(opts)
        }
    }

    private func resume() {
        guard let saved = Store.savedGame else { hasSaved = false; return }
        do {
            let lg = try LocalGame(saved: saved)
            lastOptions = saved.opts
            controller = GameController(local: lg, resumed: true)
        } catch {
            // An old save that no longer fits its mode.
            Store.saveGame(nil)
            hasSaved = false
        }
    }
}

/// Pickers for a mode's settings (wild rule, served bonus, dice count...).
struct ModeSettingsView: View {
    let mode: Mode
    @Binding var settings: Settings

    var body: some View {
        ForEach(mode.settings, id: \.id) { opt in
            VStack(alignment: .leading, spacing: 2) {
                Picker(opt.label, selection: Binding(
                    get: { settings[opt.id] ?? opt.defaultValue },
                    set: { settings[opt.id] = $0 })) {
                    ForEach(opt.options, id: \.value) { o in Text(o.label).tag(o.value) }
                }
                if let help = opt.help { Text(help).font(.caption).foregroundStyle(Theme.muted) }
            }
        }
    }
}
