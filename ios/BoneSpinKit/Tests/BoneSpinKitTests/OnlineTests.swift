import Foundation
import XCTest
@testable import BoneSpinKit

/// The online client without a server: real server messages (Fixtures/online-messages.json,
/// captured by ios/tools/capture-online.mjs), what the app sends, and sign-in helpers.
final class OnlineTests: XCTestCase {
    func messages(_ who: String) throws -> [Data] {
        let url = try XCTUnwrap(Bundle.module.url(forResource: "online-messages", withExtension: "json", subdirectory: "Fixtures"))
        let all = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: [Any]])
        return try all[who, default: []].map { try JSONSerialization.data(withJSONObject: $0) }
    }

    /// Every message the server sent in a whole game decodes, and the state ends where the game did.
    func testServerMessagesDecodeAndBuildTheState() throws {
        for who in ["ann", "ben"] {
            var st = OnlineState()
            var games = 0, unknown = 0
            for d in try messages(who) {
                let m = try ServerMessage.decode(d)
                if case .unknown = m { unknown += 1 }
                if case .game(let u) = m {
                    games += 1
                    // Every game the server sends rebuilds with the Swift engine.
                    XCTAssertNoThrow(try Game(state: u.game))
                }
                st.apply(m, now: 1000)
            }
            XCTAssertEqual(unknown, 0, who)
            XCTAssertGreaterThan(games, 20, who)
            XCTAssertNotNil(st.myId, who)
            XCTAssertNotNil(st.token, who)
            XCTAssertEqual(st.room?.inLobby, true, "\(who): back in the lobby after 'again'")
            XCTAssertNil(st.game, "\(who): the lobby clears the old game")
            XCTAssertEqual(st.room?.players.count, 2)
            XCTAssertEqual(st.room?.modeId, "crag")
        }
    }

    /// The last game message is a finished game everyone agrees on.
    func testFinishedGame() throws {
        var last: GameState?
        var sawFill = false
        for d in try messages("ben") {
            if case .game(let u) = try ServerMessage.decode(d) {
                last = u.game
                if u.ev.type == "fill" { sawFill = true; XCTAssertNotNil(u.ev.box); XCTAssertNotNil(u.ev.score) }
            }
        }
        let g = try Game(state: XCTUnwrap(last))
        XCTAssertTrue(g.isOver)
        XCTAssertTrue(sawFill)
        XCTAssertEqual(g.standings.count, 2)
    }

    func testErrorsAndResults() throws {
        XCTAssertEqual(try ServerMessage.decode(Data(#"{"t":"error","error":"No room with that code"}"#.utf8)),
                       .error("No room with that code", removed: false))
        XCTAssertEqual(try ServerMessage.decode(Data(#"{"t":"error","error":"The host removed you from the room","removed":true}"#.utf8)),
                       .error("The host removed you from the room", removed: true))
        XCTAssertEqual(try ServerMessage.decode(Data(#"{"t":"result","req":3,"ok":false,"error":"It's not your turn"}"#.utf8)),
                       .result(req: 3, ok: false, error: "It's not your turn"))
        XCTAssertEqual(try ServerMessage.decode(Data(#"{"t":"authError","error":"Sign in to play online"}"#.utf8)),
                       .authError("Sign in to play online"))
        XCTAssertEqual(try ServerMessage.decode(Data(#"{"t":"chat","text":"hi"}"#.utf8)), .unknown("chat"))

        var st = OnlineState()
        st.room = RoomInfo(code: "ABCDE", host: "x", status: "playing", modeId: "classic", settings: [:], turnSeconds: 0,
                           max: 6, players: [], watchers: 0)
        st.apply(.error("The host removed you from the room", removed: true))
        XCTAssertNil(st.room)
    }

    /// The turn clock is kept as time left, whatever the server's clock says.
    func testTurnClockUsesTimeLeft() throws {
        let game = try XCTUnwrap(messages("ann").lazy.compactMap { d -> GameUpdate? in
            if case .game(let u) = try? ServerMessage.decode(d) { return u } else { return nil }
        }.first)
        var u = game
        u.now = 5_000_000
        u.turnEndsAt = 5_030_000
        var st = OnlineState()
        st.apply(.game(u), now: 100)
        XCTAssertEqual(st.turnEndsAt, 30_100)
        u.turnEndsAt = 0
        st.apply(.game(u), now: 100)
        XCTAssertEqual(st.turnEndsAt, 0)
    }

    func json(_ m: ClientMessage) -> [String: Any] {
        (try? JSONSerialization.jsonObject(with: m.encoded())) as? [String: Any] ?? [:]
    }

    func testWhatTheAppSends() {
        XCTAssertEqual(String(decoding: ClientMessage.hello(name: "Ann", token: "tok", idToken: nil).encoded(), as: UTF8.self),
                       #"{"name":"Ann","t":"hello","token":"tok"}"#)
        let create = json(.create(name: "Ann", mode: "yamb", settings: ["dice": "6"], turnSeconds: 60))
        XCTAssertEqual(create["t"] as? String, "create")
        XCTAssertEqual(create["mode"] as? String, "yamb")
        XCTAssertEqual(create["settings"] as? [String: String], ["dice": "6"])
        XCTAssertEqual(create["turnSeconds"] as? Int, 60)
        let hold = json(.act(.hold(2, true), req: 4))
        XCTAssertEqual(hold["req"] as? Int, 4)
        let a = hold["action"] as? [String: Any]
        XCTAssertEqual(a?["type"] as? String, "hold")
        XCTAssertEqual(a?["i"] as? Int, 2)
        XCTAssertEqual(a?["value"] as? Bool, true)
        XCTAssertNil((json(.act(.hold(1, nil), req: 1))["action"] as? [String: Any])?["value"], "nil toggles")
        XCTAssertEqual((json(.act(.fill("ones"), req: 1))["action"] as? [String: Any])?["box"] as? String, "ones")
        XCTAssertEqual((json(.act(.call("max@3"), req: 1))["action"] as? [String: Any])?["cell"] as? String, "max@3")
        XCTAssertEqual(json(.addBot(skill: "hard"))["skill"] as? String, "hard")
        XCTAssertEqual(json(.ping(req: 9))["t"] as? String, "ping")
        XCTAssertEqual(json(.again)["t"] as? String, "again")
    }

    func testRoomCodes() {
        XCTAssertEqual(cleanRoomCode(" ab-c d9xyz"), "ABCD9")
        XCTAssertEqual(cleanRoomCode("é1"), "1")
    }

    /// RFC 7636's example: the PKCE challenge for a known verifier.
    func testPKCEChallenge() {
        let p = PKCE(verifier: "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk", state: "s")
        XCTAssertEqual(p.challenge, "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM")
        XCTAssertEqual(PKCE.make().verifier.count, 43)
    }

    func testSignInLinks() throws {
        let p = PKCE(verifier: "v", state: "st")
        let u = CognitoAuth.authorizeURL(.bonespin, pkce: p)
        let items = URLComponents(url: u, resolvingAgainstBaseURL: false)?.queryItems ?? []
        XCTAssertEqual(u.host, "tiledrop-bapstack.auth.us-east-2.amazoncognito.com")
        XCTAssertEqual(items.first { $0.name == "redirect_uri" }?.value, "bonespin://auth")
        XCTAssertEqual(items.first { $0.name == "client_id" }?.value, "323b0msbllsogg9o3h0717nvvl")
        XCTAssertEqual(CognitoAuth.authorizeURL(.bonespin, pkce: p, signUp: true).path, "/signup")
        XCTAssertEqual(try CognitoAuth.code(fromCallback: URL(string: "bonespin://auth?code=abc&state=st")!, pkce: p), "abc")
        XCTAssertThrowsError(try CognitoAuth.code(fromCallback: URL(string: "bonespin://auth?code=abc&state=other")!, pkce: p))
        XCTAssertThrowsError(try CognitoAuth.code(fromCallback: URL(string: "bonespin://auth?error=access_denied")!, pkce: p))
    }
}
