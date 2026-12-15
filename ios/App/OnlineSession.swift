import BoneSpinKit
import Combine
import Foundation
import SwiftUI

/// Where the online game server is.
struct ServerConfig {
    var url: URL
    /// Sent as the Origin header: the live server only accepts BoneSpin's own web addresses.
    var origin: String?
    var signInRequired: Bool
    /// The web address invite links point at.
    var site: String

    static let prod = ServerConfig(url: URL(string: "wss://tiledrop.bapstack.com/bonespin/ws")!,
                                   origin: "https://bonespin.bapstack.com", signInRequired: true,
                                   site: "https://bonespin.bapstack.com/")
    static let dev = ServerConfig(url: URL(string: "wss://tiledrop.bapstack.com/bonespin-dev/ws")!,
                                  origin: "https://dev.bonespin.bapstack.com", signInRequired: true,
                                  site: "https://dev.bonespin.bapstack.com/")

    /// Launch arguments for testing (Product > Scheme > Edit Scheme > Arguments):
    /// `-bonespin.server dev` plays on Dev; `-bonespin.serverURL ws://localhost:8788/ws`
    /// plays on a local server (cd server && npm start), where guests can play.
    static var current: ServerConfig {
        let d = UserDefaults.standard
        if let s = d.string(forKey: "bonespin.serverURL"), let u = URL(string: s) {
            return ServerConfig(url: u, origin: nil, signInRequired: false, site: "http://localhost:8788/")
        }
        return d.string(forKey: "bonespin.server") == "dev" ? .dev : .prod
    }
}

/// The app's online connection and what it knows: your seat, the room and its game.
@MainActor
final class OnlineSession: ObservableObject {
    @Published private(set) var state: OnlineState
    /// A short message to show (an error from the server).
    @Published var toast: String?

    let config: ServerConfig
    private let auth: AuthManager
    private var connection: OnlineConnection?
    private var listener: Task<Void, Never>?

    init(auth: AuthManager, config: ServerConfig = .current) {
        self.auth = auth
        self.config = config
        state = OnlineState(token: UserDefaults.standard.string(forKey: Keys.session))
    }

    var name: String { Store.name }
    var canConnect: Bool { !config.signInRequired || auth.isSignedIn }
    var isConnected: Bool { connection != nil }
    /// We have a seat to go back to (the server remembers it by this token or the account).
    var hasSession: Bool { state.token != nil }

    /// Connect (if not already). With a saved token the server puts us back in our room.
    func connect() {
        guard connection == nil, canConnect else { return }
        let c = OnlineConnection(url: config.url, origin: config.origin) { [weak self] in
            await self?.hello() ?? .hello(name: "Player", token: nil, idToken: nil)
        }
        connection = c
        listener = Task { [weak self] in
            for await e in c.events { self?.handle(e) }
        }
        Task { await c.start() }
    }

    /// Coming back to the app: reconnect at once if the line dropped while away.
    func nudge() {
        guard let c = connection else { return }
        Task { await c.nudge() }
    }

    /// Hang up (signing out, or the account changed).
    func disconnect() {
        listener?.cancel()
        listener = nil
        if let c = connection { Task { await c.close() } }
        connection = nil
        state = OnlineState(token: nil)
        UserDefaults.standard.removeObject(forKey: Keys.session)
    }

    private func hello() async -> ClientMessage {
        let idToken = config.signInRequired ? await auth.idToken() : nil
        return .hello(name: name, token: state.token, idToken: idToken)
    }

    private func handle(_ e: OnlineConnection.Event) {
        let before = state
        state.apply(e)
        if state.token != before.token { UserDefaults.standard.set(state.token, forKey: Keys.session) }
        guard case .message(let m) = e else { return }
        switch m {
        case let .error(text, _):
            toast = text
        case .authError(let text):
            disconnect()
            toast = text
        default:
            break
        }
    }

    private func send(_ m: ClientMessage) {
        connect()
        guard let c = connection else { return }
        Task { await c.send(m) }
    }

    // MARK: What the screens do

    func createRoom(mode: String, settings: Settings, turnSeconds: Int) {
        send(.create(name: name, mode: mode, settings: settings, turnSeconds: turnSeconds))
    }
    func join(code: String) { send(.join(code: cleanRoomCode(code), name: name)) }
    func addBot(skill: String) { send(.addBot(skill: skill)) }
    func remove(_ id: String) { send(.remove(id: id)) }
    func start() { send(.start) }
    func again() { send(.again) }

    func leave() {
        send(.leave)
        state.leftRoom()
    }

    func act(_ action: Action) async -> ActResult {
        guard let c = connection else { return .failure("Not connected") }
        return await c.request(action)
    }

    func inviteLink(_ code: String) -> URL {
        var c = URLComponents(string: config.site)!
        c.queryItems = [URLQueryItem(name: "room", value: code)]
        return c.url!
    }
}
