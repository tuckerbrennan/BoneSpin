import BoneSpinKit
import SwiftUI

// MARK: - Home screen card

/// "Play online" on the home screen: sign in, then create a room (with the mode
/// and settings chosen above) or join one by code.
struct OnlineCard: View {
    let modeId: String
    let settings: Settings
    @EnvironmentObject private var auth: AuthManager
    @EnvironmentObject private var online: OnlineSession
    @AppStorage(Keys.turnSeconds) private var turnSeconds = 60
    @State private var code = ""
    @State private var authError: String?

    var body: some View {
        CardBox {
            Text("Play online").font(.headline)
            if online.canConnect { signedIn } else { signedOut }
        }
    }

    private var signedOut: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Play friends on their own phones or computers. You need a BapStack Games account (the same one as TileDrop).")
                .font(.subheadline).foregroundStyle(Theme.muted)
            if let authError { Text(authError).font(.footnote).foregroundStyle(Theme.pink) }
            HStack(spacing: 10) {
                Button { signIn(signUp: false) } label: { Text("Sign in").frame(maxWidth: .infinity) }
                    .buttonStyle(PrimaryButtonStyle())
                Button { signIn(signUp: true) } label: { Text("Create an account").frame(maxWidth: .infinity) }
                    .buttonStyle(SecondaryButtonStyle())
            }
            .disabled(auth.busy)
        }
    }

    private var signedIn: some View {
        VStack(alignment: .leading, spacing: 14) {
            Picker("Turn timer", selection: $turnSeconds) {
                ForEach(turnSecondsOptions, id: \.self) { s in Text(s == 0 ? "No turn timer" : "\(s) seconds a turn").tag(s) }
            }
            Text("When time runs out, the dice showing are scored for you.").font(.caption).foregroundStyle(Theme.muted)
            if let error = online.toast, online.state.room == nil {
                Text(error).font(.footnote).foregroundStyle(Theme.pink)
            }
            Button {
                online.toast = nil
                Store.save(settings: settings, for: modeId)
                online.createRoom(mode: modeId, settings: settings, turnSeconds: turnSeconds)
            } label: { Text("Create an online room").frame(maxWidth: .infinity) }
                .buttonStyle(SecondaryButtonStyle())
                .disabled(!(Modes.make(modeId) != nil))
            HStack(spacing: 10) {
                TextField("Room code", text: $code)
                    .textInputAutocapitalization(.characters)
                    .autocorrectionDisabled()
                    .font(.headline.monospaced())
                    .padding(.horizontal, 12).padding(.vertical, 10)
                    .background(Theme.bg2, in: RoundedRectangle(cornerRadius: 10))
                    .overlay(RoundedRectangle(cornerRadius: 10).stroke(Theme.line))
                    .onChange(of: code) { _, v in
                        let clean = cleanRoomCode(v)
                        if clean != v { code = clean }
                    }
                    .submitLabel(.join)
                    .onSubmit(join)
                Button("Join", action: join)
                    .buttonStyle(SecondaryButtonStyle())
                    .disabled(code.count != 5)
            }
            if let email = auth.email, online.config.signInRequired {
                HStack {
                    Text("Signed in as \(email).").font(.footnote).foregroundStyle(Theme.muted).lineLimit(1)
                    Spacer()
                    Button("Sign out") {
                        online.disconnect()
                        Task { await auth.signOut() }
                    }
                    .font(.footnote).foregroundStyle(Theme.cyan)
                }
            }
        }
    }

    private func join() {
        guard code.count == 5 else { online.toast = "Room codes are 5 letters and numbers."; return }
        online.toast = nil
        online.join(code: code)
    }

    private func signIn(signUp: Bool) {
        authError = nil
        Task {
            do {
                try await auth.signIn(signUp: signUp)
                online.connect()
            } catch AuthError.cancelled {
                // Closed the sheet: nothing to say.
            } catch {
                authError = (error as? LocalizedError)?.errorDescription ?? "Sign-in didn't finish. Please try again."
            }
        }
    }
}

// MARK: - The room: lobby, then the game

/// Shown while in a room: the lobby until the host starts, then the table.
struct OnlineRoomView: View {
    @EnvironmentObject private var online: OnlineSession
    @State private var controller: GameController?

    var body: some View {
        Group {
            if let room = online.state.room, !room.inLobby, let controller {
                GameView(controller: controller, onClose: {})
            } else if let room = online.state.room {
                LobbyView(room: room)
            } else {
                Color.clear
            }
        }
        .background(Theme.bg.ignoresSafeArea())
        .onAppear(perform: sync)
        .onChange(of: online.state.gameSeq) { _, _ in sync() }
        .onChange(of: online.state.room?.status) { _, _ in sync() }
    }

    private func sync() {
        let st = online.state
        if st.room?.inLobby ?? true { controller = nil; return }
        if controller == nil && st.game != nil { controller = GameController(online: online) }
    }
}

struct LobbyView: View {
    let room: RoomInfo
    @EnvironmentObject private var online: OnlineSession
    @AppStorage(Keys.botSkill) private var botSkill = "normal"

    private var mode: Mode { Modes.byId(room.modeId) }
    private var isHost: Bool { online.state.isHost }

    private var settingNames: String {
        mode.settings.compactMap { s in
            s.options.first { $0.value == room.settings[s.id] }.map { "\(s.label): \($0.label)" }
        }.joined(separator: ". ")
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                HStack(alignment: .firstTextBaseline) {
                    Text("Room").font(.title2.weight(.heavy))
                    Text(room.code).font(.title2.weight(.heavy).monospaced()).foregroundStyle(Theme.yellow)
                    Spacer()
                    MoonFace().frame(width: 30, height: 30)
                }
                Text("\(mode.name). \(room.turnSeconds == 0 ? "No turn timer" : "\(room.turnSeconds) seconds a turn").\(settingNames.isEmpty ? "" : " " + settingNames + ".")")
                    .foregroundStyle(Theme.muted)
                ShareLink(item: online.inviteLink(room.code),
                          message: Text("Join my BoneSpin game (\(mode.name)). Room \(room.code)")) {
                    Label("Invite friends", systemImage: "square.and.arrow.up").frame(maxWidth: .infinity)
                }
                .buttonStyle(SecondaryButtonStyle())
                Text("Friends can join with the code \(room.code) in the app or on bonespin.bapstack.com.")
                    .font(.caption).foregroundStyle(Theme.muted)

                CardBox {
                    ForEach(room.players) { p in
                        HStack {
                            Text(seatText(p)).lineLimit(1)
                            Spacer()
                            if isHost && p.id != online.state.myId {
                                Button("Remove") { online.remove(p.id) }.font(.footnote).foregroundStyle(Theme.cyan)
                            }
                        }
                    }
                    if room.watchers > 0 { Text("\(room.watchers) watching").font(.caption).foregroundStyle(Theme.muted) }
                }

                if isHost {
                    HStack(spacing: 10) {
                        Picker("Bot skill", selection: $botSkill) {
                            Text("Easy bot").tag("easy"); Text("Normal bot").tag("normal"); Text("Hard bot").tag("hard")
                        }
                        .pickerStyle(.menu)
                        Spacer()
                        Button("Add bot") { online.addBot(skill: botSkill) }
                            .buttonStyle(SecondaryButtonStyle())
                            .disabled(room.players.count >= room.max)
                    }
                    Button { online.start() } label: {
                        Text(room.players.count < 2 ? "Waiting for players…" : "Start game (\(room.players.count) players)")
                            .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(PrimaryButtonStyle())
                    .disabled(room.players.count < 2)
                } else {
                    Text("Waiting for the host to start the game…").foregroundStyle(Theme.muted)
                }
                if let t = online.toast { Text(t).font(.footnote).foregroundStyle(Theme.pink) }
                Button { online.leave() } label: { Text("Leave room").frame(maxWidth: .infinity) }
                    .foregroundStyle(Theme.cyan)
                    .padding(.top, 4)
            }
            .padding(20)
            .frame(maxWidth: 560)
            .frame(maxWidth: .infinity)
        }
        .foregroundStyle(Theme.text)
        .overlay(alignment: .bottom) {
            if !online.state.connected {
                Text("Reconnecting…").font(.footnote.weight(.bold))
                    .padding(.vertical, 6).padding(.horizontal, 12)
                    .background(Theme.pink.opacity(0.9), in: Capsule())
                    .foregroundStyle(Theme.onYellow)
            }
        }
    }

    private func seatText(_ p: RoomInfo.Seat) -> String {
        var s = p.name
        if p.id == online.state.myId { s += " (you)" }
        if p.id == room.host { s += " · host" }
        if let b = p.bot { s += " · bot, \(b.skill)" } else if !p.connected { s += " · away" }
        return s
    }
}
