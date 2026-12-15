import Foundation
import XCTest
@testable import BoneSpinKit

/// Replays games played by the JavaScript engine (Fixtures/, made by
/// ios/tools/make-fixtures.mjs) and checks the Swift port does exactly the same:
/// the same dice from the same seed, the same moves allowed and refused, the
/// same scores in every box, the same totals and standings, and the same bot
/// decisions (Hard).
final class ReplayTests: XCTestCase {
    struct Fixture: Decodable {
        var modeId: String
        var traces: [Trace]
    }
    struct Trace: Decodable {
        var modeId: String
        var settings: Settings
        var seed: UInt32
        var players: Int
        var steps: [Step]
        var bots: [BotCheck]
        var standings: [StandingRow]
    }
    struct Action: Decodable {
        var type: String
        var i: Int?
        var cell: String?
        var box: String?
    }
    struct Step: Decodable {
        var action: Action
        var ok: Bool
        var error: String?
        var dice: [Int]
        var rolled: [Bool]?
        var score: Int?
        var extra: Int?
        var instantWin: Bool?
        var second: Bool?
        var state: GameState?
        /// [cell id, score, extra, allowed (1/0)]
        var options: [[OptionValue]]?
    }
    enum OptionValue: Decodable, Equatable {
        case s(String), n(Int)
        init(from d: Decoder) throws {
            let c = try d.singleValueContainer()
            if let i = try? c.decode(Int.self) { self = .n(i) } else { self = .s(try c.decode(String.self)) }
        }
    }
    struct BotCheck: Decodable {
        var step: Int
        var bot: BotJSON
    }
    struct BotJSON: Decodable {
        var type: String
        var keep: [Bool]?
        var cell: String?
        var box: String?
    }
    struct StandingRow: Decodable {
        var index: Int
        var place: Int
        var total: Int
        var points: Int?
        var bonus: Int
        var extra: Int
    }

    static func fixture(_ id: String) throws -> Fixture {
        let url = try XCTUnwrap(Bundle.module.url(forResource: id, withExtension: "json", subdirectory: "Fixtures"),
                                "Missing fixture \(id).json: run node ios/tools/make-fixtures.mjs")
        return try JSONDecoder().decode(Fixture.self, from: Data(contentsOf: url))
    }

    func replay(_ id: String, file: StaticString = #filePath, line: UInt = #line) throws {
        let fx = try Self.fixture(id)
        XCTAssertFalse(fx.traces.isEmpty)
        for (ti, t) in fx.traces.enumerated() {
            let base = try XCTUnwrap(Modes.make(t.modeId))
            let players = (0..<t.players).map { Game.PlayerSeed(id: "p\($0)", name: "P\($0)") }
            var g = Game(mode: base, players: players, settings: t.settings, rand: .seeded(t.seed))
            let bots = Dictionary(grouping: t.bots, by: \.step)
            let where_ = "\(id) game \(ti) (\(t.settings))"
            for (si, step) in t.steps.enumerated() {
                let a = step.action
                let res: MoveResult
                switch a.type {
                case "roll": res = g.roll()
                case "hold": res = g.setHeld(a.i!)
                case "call": res = g.call(a.cell!)
                default: res = g.fill(a.box!)
                }
                let at = "\(where_), step \(si) \(a.type) \(a.box ?? a.cell ?? a.i.map(String.init) ?? "")"
                XCTAssertEqual(res.ok, step.ok, "\(at): ok", file: file, line: line)
                if !step.ok { XCTAssertEqual(res.error, step.error, at, file: file, line: line) }
                XCTAssertEqual(g.s.dice, step.dice, "\(at): dice", file: file, line: line)
                if let r = step.rolled { XCTAssertEqual(res.rolled, r, "\(at): rolled", file: file, line: line) }
                if let sc = step.score { XCTAssertEqual(res.score, sc, "\(at): score", file: file, line: line) }
                if let ex = step.extra { XCTAssertEqual(res.extra, ex, "\(at): extra", file: file, line: line) }
                XCTAssertEqual(res.instantWin, step.instantWin ?? false, at, file: file, line: line)
                XCTAssertEqual(res.second, step.second ?? false, at, file: file, line: line)
                if let st = step.state {
                    XCTAssertEqual(g.s, st, "\(at): state", file: file, line: line)
                    if g.s != st { return }   // the rest would only repeat the same difference
                }
                if let opts = step.options {
                    let mine = g.options.map { [OptionValue.s($0.id), .n($0.score), .n($0.extra), .n($0.allowed ? 1 : 0)] }
                    XCTAssertEqual(mine, opts, "\(at): options", file: file, line: line)
                }
                for check in bots[si] ?? [] {
                    let b = Bot.step(g, skill: "hard", rand: .seeded(1))
                    let want: BotStep
                    switch check.bot.type {
                    case "roll": want = .roll(keep: check.bot.keep!)
                    case "call": want = .call(check.bot.cell!)
                    default: want = .fill(check.bot.box!, gap: 0)
                    }
                    var got = b
                    if case let .fill(box, _) = b { got = .fill(box, gap: 0) }
                    XCTAssertEqual(got, want, "\(at): bot", file: file, line: line)
                }
            }
            XCTAssertTrue(g.isOver, "\(where_): game should be over", file: file, line: line)
            let st = g.standings
            XCTAssertEqual(st.map(\.index), t.standings.map(\.index), "\(where_): order", file: file, line: line)
            XCTAssertEqual(st.map(\.place), t.standings.map(\.place), "\(where_): places", file: file, line: line)
            XCTAssertEqual(st.map(\.totals.total), t.standings.map(\.total), "\(where_): totals", file: file, line: line)
            XCTAssertEqual(st.map(\.points), t.standings.map(\.points), "\(where_): points", file: file, line: line)
            XCTAssertEqual(st.map(\.totals.bonus), t.standings.map(\.bonus), "\(where_): bonus", file: file, line: line)
            XCTAssertEqual(st.map(\.totals.extra), t.standings.map(\.extra), "\(where_): extra", file: file, line: line)
        }
    }

    func testClassic() throws { try replay("classic") }
    func testTriple() throws { try replay("triple") }
    func testYacht() throws { try replay("yacht") }
    func testNordic() throws { try replay("nordic") }
    func testNordicOrder() throws { try replay("nordic-order") }
    func testBigSix() throws { try replay("big-six") }
    func testGenerala() throws { try replay("generala") }
    func testGoldenFifty() throws { try replay("golden-fifty") }
    func testColors() throws { try replay("colors") }
    func testRainbow() throws { try replay("rainbow") }
    func testBalut() throws { try replay("balut") }
    func testYamb() throws { try replay("yamb") }
    func testCheerio() throws { try replay("cheerio") }
    func testHooligan() throws { try replay("hooligan") }
    func testCrag() throws { try replay("crag") }
    func testPowerUp() throws { try replay("power-up") }

    /// Every playable mode has a fixture.
    func testEveryModeHasAFixture() throws {
        for m in Modes.playable { _ = try Self.fixture(m.id) }
        XCTAssertEqual(Modes.playable.count, 16)
    }
}
