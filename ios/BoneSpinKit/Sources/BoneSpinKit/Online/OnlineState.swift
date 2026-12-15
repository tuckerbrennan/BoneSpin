import Foundation

/// What the app knows about its online session, built up from server messages.
/// Kept free of UI so it can be tested on its own.
public struct OnlineState: Equatable, Sendable {
    public var connected = false
    /// This player's id on the server (from "welcome").
    public var myId: String?
    /// Lets the server put us back in our seat after a reconnect, an app restart or a
    /// reboot. Keep it between launches.
    public var token: String?
    public var signedIn = false
    public var room: RoomInfo?
    /// The latest game in this room, and when its turn clock ends in this device's clock (ms, 0 = none).
    public var game: GameState?
    public var lastEvent: GameEvent?
    public var turnEndsAt = 0
    /// Bumps with every game message, so screens can react to each one.
    public var gameSeq = 0
    /// The latest error from the server, for a toast.
    public var lastError: String?
    /// Set when the server wants the player to sign in (again).
    public var authError: String?

    public init(token: String? = nil) { self.token = token }

    public var isHost: Bool { myId != nil && room?.host == myId }
    /// Our seat in the game, or nil while watching.
    public var mySeat: Int? {
        guard let game, let myId else { return nil }
        return game.players.firstIndex { $0.id == myId }
    }

    public mutating func apply(_ event: OnlineConnection.Event, now: Int = nowMs()) {
        switch event {
        case .connected: connected = true
        case .disconnected: connected = false
        case .message(let m): apply(m, now: now)
        }
    }

    public mutating func apply(_ message: ServerMessage, now: Int = nowMs()) {
        switch message {
        case let .welcome(id, token, signedIn):
            myId = id
            self.token = token
            self.signedIn = signedIn
            authError = nil
        case .room(let r):
            if room?.code != r.code || r.inLobby { game = nil; lastEvent = nil; turnEndsAt = 0 }
            room = r
        case .game(let u):
            // A game message for another room (we just left it): ignore.
            if let room, !u.code.isEmpty, u.code != room.code { return }
            game = u.game
            lastEvent = u.ev
            // The server's clock may differ from ours: keep only how long is left.
            turnEndsAt = u.turnEndsAt > 0 ? now + (u.turnEndsAt - u.now) : 0
            gameSeq += 1
        case let .error(e, removed):
            lastError = e
            if removed { leftRoom() }
        case .authError(let e):
            authError = e
        case .result, .unknown:
            break
        }
    }

    /// We left (the server doesn't confirm a leave).
    public mutating func leftRoom() {
        room = nil
        game = nil
        lastEvent = nil
        turnEndsAt = 0
    }
}
