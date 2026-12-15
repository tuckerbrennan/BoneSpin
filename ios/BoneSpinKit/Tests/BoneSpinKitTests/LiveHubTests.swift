import Foundation
import XCTest
@testable import BoneSpinKit

/// Plays real games against a running BoneSpin server (server/server.js).
/// Skipped unless BONESPIN_HUB is set:
///
///     cd server && npm install && npm start             # in one terminal
///     cd ios/BoneSpinKit
///     BONESPIN_HUB=ws://localhost:8788/ws swift test     # in another
///
/// The local server has no sign-in, so guests can play.
final class LiveHubTests: XCTestCase {
    var hub: URL!

    override func setUpWithError() throws {
        guard let s = ProcessInfo.processInfo.environment["BONESPIN_HUB"], let u = URL(string: s) else {
            throw XCTSkip("Set BONESPIN_HUB=ws://localhost:8788/ws to play against a running server")
        }
        hub = u
    }

    /// One player's connection and what it has heard.
    final class Player: @unchecked Sendable {
        let name: String
        let conn: OnlineConnection
        private let lock = NSLock()
        private var _state = OnlineState()
        private var _log: [ServerMessage] = []
        var listener: Task<Void, Never>?

        var state: OnlineState { lock.lock(); defer { lock.unlock() }; return _state }
        var log: [ServerMessage] { lock.lock(); defer { lock.unlock() }; return _log }

        init(_ name: String, url: URL, token: String? = nil) {
            self.name = name
            conn = OnlineConnection(url: url, requestTimeout: 5) { .hello(name: name, token: token, idToken: nil) }
            listener = Task { [conn] in
                for await e in conn.events {
                    self.lock.lock()
                    self._state.apply(e)
                    if case .message(let m) = e { self._log.append(m) }
                    self.lock.unlock()
                }
            }
        }

        func start() async { await conn.start() }

        /// Wait until the state passes the check.
        func until(_ what: String, timeout: TimeInterval = 10, _ check: (OnlineState) -> Bool) async throws {
            let end = Date().addingTimeInterval(timeout)
            while Date() < end {
                if check(state) { return }
                try await Task.sleep(nanoseconds: 20_000_000)
            }
            XCTFail("\(name): timed out waiting for \(what)")
            throw CancellationError()
        }

        func close() async {
            await conn.close()
            listener?.cancel()
        }
    }

    /// Two people (and the server's checks) through a whole game of Crag: create,
    /// add and remove a bot, join, start, every move checked by the server, and the
    /// final standings agree with the Swift engine.
    func testTwoPlayersPlayAWholeGame() async throws {
        let ann = Player("Ann", url: hub)
        let ben = Player("Ben", url: hub)
        await ann.start()
        try await ann.until("welcome") { $0.myId != nil && $0.connected }
        await ann.conn.send(.create(name: "Ann", mode: "crag", settings: [:], turnSeconds: 0))
        try await ann.until("room") { $0.room?.inLobby == true }
        let code = ann.state.room!.code
        XCTAssertEqual(code.count, 5)
        XCTAssertEqual(ann.state.room?.modeId, "crag")
        XCTAssertTrue(ann.state.isHost)

        await ann.conn.send(.addBot(skill: "easy"))
        try await ann.until("bot seat") { $0.room?.players.count == 2 }
        let botId = ann.state.room!.players[1].id
        XCTAssertEqual(ann.state.room?.players[1].bot?.skill, "easy")
        await ann.conn.send(.remove(id: botId))
        try await ann.until("bot removed") { $0.room?.players.count == 1 }

        await ben.start()
        try await ben.until("welcome") { $0.myId != nil }
        await ben.conn.send(.join(code: code.lowercased(), name: "Ben"))
        try await ben.until("joined") { $0.room?.code == code && $0.room?.players.count == 2 }
        try await ann.until("Ben in the lobby") { $0.room?.players.count == 2 }

        await ann.conn.send(.start)
        try await ann.until("game") { $0.game != nil }
        try await ben.until("game") { $0.game != nil }

        // Play: whoever's turn it is asks the Swift bot for a move and sends it.
        var moves = 0
        while moves < 400 {
            let st = ann.state
            guard let gs = st.game, gs.status == "playing" else { break }
            let p = gs.turn == ann.state.mySeat ? ann : ben
            let g = try Game(state: p.state.game!)
            let action: Action
            switch Bot.step(g, skill: "hard") {
            case .roll(let keep):
                if let i = keep.indices.first(where: { i in
                    i < g.mode.dice && keep[i] != g.s.held[i] && g.hasRolled && !g.s.locked[i]
                }) {
                    action = .hold(i, keep[i])
                } else { action = .roll }
            case .call(let c): action = .call(c)
            case .fill(let box, _): action = .fill(box)
            }
            let seq = gs.seq
            let r = await p.conn.request(action)
            XCTAssertEqual(r, .success, "\(p.name) \(action) at seq \(seq)")
            if r != .success { break }
            try await p.until("the move to arrive") { ($0.game?.seq ?? 0) > seq }
            moves += 1
        }
        try await ann.until("game over") { $0.game?.status == "over" && $0.room?.status == "over" }
        try await ben.until("game over") { $0.game?.status == "over" }
        let final = try Game(state: ann.state.game!)
        XCTAssertEqual(final.standings.count, 2)
        XCTAssertTrue(final.s.players.allSatisfy { p in final.cells.allSatisfy { p.value($0.id) != nil } })
        XCTAssertEqual(ann.state.game, ben.state.game)

        // Not your turn / no game: refused with the server's words.
        let late = await ben.conn.request(.roll)
        XCTAssertEqual(late, .failure("No game in progress"))

        // Back to the lobby with the same people.
        await ann.conn.send(.again)
        try await ben.until("lobby again") { $0.room?.inLobby == true && $0.game == nil }

        await ann.close()
        await ben.close()
    }

    /// The saved token puts you back in your seat (an app restart or a reboot),
    /// and a nudge keeps a live connection working.
    func testComingBackWithTheSavedToken() async throws {
        let ann = Player("Ann", url: hub)
        await ann.start()
        try await ann.until("welcome") { $0.myId != nil }
        await ann.conn.send(.create(name: "Ann", mode: "classic", settings: ["wildRule": "free", "nonsense": "x"], turnSeconds: 30))
        try await ann.until("room") { $0.room != nil }
        let room = ann.state.room!
        XCTAssertEqual(room.settings, ["wildRule": "free", "extraBonus": "on"], "the server keeps only real settings")
        XCTAssertEqual(room.turnSeconds, 30)
        await ann.conn.send(.addBot(skill: "normal"))
        try await ann.until("bot") { $0.room?.players.count == 2 }
        await ann.conn.send(.start)
        try await ann.until("game") { $0.game != nil && $0.turnEndsAt > 0 }
        XCTAssertEqual(ann.state.mySeat, 0)
        let r = await ann.conn.request(.roll)
        XCTAssertEqual(r, .success)
        try await ann.until("rolled") { ($0.game?.rollsUsed ?? 0) == 1 }

        await ann.conn.nudge()
        let r2 = await ann.conn.request(.hold(0, true))
        XCTAssertEqual(r2, .success, "still connected after a nudge")

        let id = ann.state.myId, token = ann.state.token
        await ann.close()

        let again = Player("Ann", url: hub, token: token)
        await again.start()
        try await again.until("welcome back") { $0.myId == id && $0.room?.code == room.code && $0.game != nil }
        XCTAssertEqual(again.state.game?.rollsUsed, 1, "the turn carries on where it was")
        XCTAssertEqual(again.state.lastEvent?.type, "sync")
        await again.conn.send(.leave)
        await again.close()
    }

    func testUnknownRoomAndBadMoves() async throws {
        let ann = Player("Ann", url: hub)
        await ann.start()
        try await ann.until("welcome") { $0.myId != nil }
        await ann.conn.send(.join(code: "ZZZZZ", name: "Ann"))
        try await ann.until("error") { $0.lastError != nil }
        XCTAssertEqual(ann.state.lastError, "No room with that code")
        let r = await ann.conn.request(.fill("ones"))
        XCTAssertEqual(r, .failure("No game in progress"))
        await ann.close()
    }
}
