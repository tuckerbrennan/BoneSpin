import Foundation

// The online protocol, as spoken by server/hub.js. JSON objects with a "t" field.
//
// Client -> server: hello, create, join, addBot, remove, start, act, again, leave, ping
// Server -> client: welcome, authError, room, game, result, error
//
// When hub.js's messages change, change these too.

/// A room as the server describes it in a "room" message.
public struct RoomInfo: Codable, Equatable, Sendable {
    public struct Seat: Codable, Equatable, Sendable, Identifiable {
        public var id: String
        public var name: String
        public var bot: BotInfo?
        public var left: Bool
        public var connected: Bool
    }
    public var code: String
    public var host: String
    /// lobby | playing | over
    public var status: String
    public var modeId: String
    public var settings: Settings
    /// 0 = no turn timer.
    public var turnSeconds: Int
    /// Most players a room takes.
    public var max: Int
    public var players: [Seat]
    /// How many people are watching.
    public var watchers: Int

    public var inLobby: Bool { status == "lobby" }
}

/// What just happened in an online game (the "ev" of a "game" message).
public struct GameEvent: Codable, Equatable, Sendable {
    /// start | sync | roll | hold | call | fill | timeout | left
    public var type: String
    public var player: Int?
    public var rolled: [Bool]?
    public var cell: String?
    public var box: String?
    public var score: Int?
    public var extra: Int?
    public var instantWin: Bool?
    public var second: Bool?

    public init(type: String, player: Int? = nil, rolled: [Bool]? = nil, cell: String? = nil, box: String? = nil,
                score: Int? = nil, extra: Int? = nil, instantWin: Bool? = nil, second: Bool? = nil) {
        self.type = type; self.player = player; self.rolled = rolled; self.cell = cell; self.box = box
        self.score = score; self.extra = extra; self.instantWin = instantWin; self.second = second
    }

    public static let sync = GameEvent(type: "sync")
}

/// A "game" message: the whole game after each change.
public struct GameUpdate: Equatable, Sendable {
    public var code: String
    public var game: GameState
    public var ev: GameEvent
    /// When the turn clock runs out, in the server's clock (ms), or 0.
    public var turnEndsAt: Int
    /// The server's clock when it sent this (ms).
    public var now: Int
}

public enum ServerMessage: Equatable, Sendable {
    case welcome(id: String, token: String, signedIn: Bool)
    case room(RoomInfo)
    case game(GameUpdate)
    case result(req: Int?, ok: Bool, error: String?)
    /// removed: the host took you out of the room.
    case error(String, removed: Bool)
    case authError(String)
    /// A message type this app doesn't know yet (the server is newer than the app).
    case unknown(String)

    private struct Envelope: Decodable { var t: String }
    private struct Welcome: Decodable { var id: String; var token: String; var signedIn: Bool? }
    private struct RoomMsg: Decodable { var room: RoomInfo }
    private struct GameMsg: Decodable {
        var code: String?; var game: GameState; var ev: GameEvent?; var turnEndsAt: Int?; var now: Int?
    }
    private struct ResultMsg: Decodable { var req: Int?; var ok: Bool; var error: String? }
    private struct ErrorMsg: Decodable { var error: String?; var removed: Bool? }

    public static func decode(_ data: Data) throws -> ServerMessage {
        let d = JSONDecoder()
        let t = try d.decode(Envelope.self, from: data).t
        switch t {
        case "welcome":
            let m = try d.decode(Welcome.self, from: data)
            return .welcome(id: m.id, token: m.token, signedIn: m.signedIn ?? false)
        case "room": return .room(try d.decode(RoomMsg.self, from: data).room)
        case "game":
            let m = try d.decode(GameMsg.self, from: data)
            return .game(GameUpdate(code: m.code ?? "", game: m.game, ev: m.ev ?? .sync, turnEndsAt: m.turnEndsAt ?? 0, now: m.now ?? 0))
        case "result":
            let m = try d.decode(ResultMsg.self, from: data)
            return .result(req: m.req, ok: m.ok, error: m.error)
        case "error":
            let m = try d.decode(ErrorMsg.self, from: data)
            return .error(m.error ?? "Something went wrong", removed: m.removed ?? false)
        case "authError": return .authError(try d.decode(ErrorMsg.self, from: data).error ?? "Please sign in again")
        default: return .unknown(t)
        }
    }
}

/// A move in an online game.
public enum Action: Equatable, Sendable {
    case roll
    /// Keep or release die i (the power die is index mode.dice). nil toggles.
    case hold(Int, Bool?)
    case call(String)
    case fill(String)

    var json: [String: Any] {
        switch self {
        case .roll: return ["type": "roll"]
        case let .hold(i, v):
            var o: [String: Any] = ["type": "hold", "i": i]
            if let v { o["value"] = v }
            return o
        case let .call(c): return ["type": "call", "cell": c]
        case let .fill(b): return ["type": "fill", "box": b]
        }
    }
}

public enum ActResult: Equatable, Sendable {
    case success
    case failure(String)
    public var ok: Bool { self == .success }
}

public enum ClientMessage: Equatable, Sendable {
    case hello(name: String, token: String?, idToken: String?)
    case create(name: String, mode: String, settings: Settings, turnSeconds: Int)
    case join(code: String, name: String)
    case addBot(skill: String)
    case remove(id: String)
    case start
    case act(Action, req: Int)
    /// Back to the lobby with the same people, after a game ends (host only).
    case again
    case leave
    case ping(req: Int)

    /// The JSON the server expects.
    public func encoded() -> Data {
        var o: [String: Any]
        switch self {
        case let .hello(name, token, idToken):
            o = ["t": "hello", "name": name]
            if let token { o["token"] = token }
            if let idToken { o["idToken"] = idToken }
        case let .create(name, mode, settings, turnSeconds):
            o = ["t": "create", "name": name, "mode": mode, "settings": settings, "turnSeconds": turnSeconds]
        case let .join(code, name): o = ["t": "join", "code": code, "name": name]
        case let .addBot(skill): o = ["t": "addBot", "skill": skill]
        case let .remove(id): o = ["t": "remove", "id": id]
        case .start: o = ["t": "start"]
        case let .act(action, req): o = ["t": "act", "action": action.json, "req": req]
        case .again: o = ["t": "again"]
        case .leave: o = ["t": "leave"]
        case let .ping(req): o = ["t": "ping", "req": req]
        }
        // Only plain strings, numbers, booleans, arrays and dictionaries go in, so this can't fail.
        return (try? JSONSerialization.data(withJSONObject: o, options: [.sortedKeys])) ?? Data("{}".utf8)
    }
}

/// Room codes are 5 letters and numbers; this cleans what the player typed.
public func cleanRoomCode(_ s: String) -> String {
    String(s.uppercased().filter { ("A"..."Z").contains($0) || ("0"..."9").contains($0) }.prefix(5))
}

/// Turn timer choices (TURN_SECONDS in hub.js).
public let turnSecondsOptions = [0, 30, 60, 90, 120]
