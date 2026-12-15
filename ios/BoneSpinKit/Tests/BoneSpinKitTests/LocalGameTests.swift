import Foundation
import XCTest
@testable import BoneSpinKit

/// Games on the device: bots play through to the end, the save fits the website's
/// format, and a saved game carries on (an app restart or a reboot).
@MainActor
final class LocalGameTests: XCTestCase {
    /// You (played by the Hard bot here) against two bots, in a few modes, start to finish.
    func testWholeGamesAgainstBots() async throws {
        for modeId in ["crag", "classic", "power-up", "hooligan", "golden-fifty"] {
            let lg = LocalGame(opts: LocalOptions(modeId: modeId, name: "Me", opponents: 2, skill: "easy", fast: true))
            lg.pace = { _, _ in 0 }
            var saves = 0, lastSave: SavedLocalGame?? = nil
            lg.onSave = { saves += 1; lastSave = $0 }
            lg.begin()
            var n = 0
            while !lg.game.isOver && n < 20_000 {
                n += 1
                if lg.isMyTurn {
                    switch Bot.step(lg.game, skill: "hard") {
                    case .roll(let keep):
                        if lg.game.hasRolled, let i = keep.indices.first(where: { i in
                            let now = i < lg.game.mode.dice ? lg.game.s.held[i] : (lg.game.s.power?.held ?? false)
                            let locked = i < lg.game.mode.dice ? lg.game.s.locked[i] : (lg.game.s.power?.locked ?? false)
                            return now != keep[i] && !locked
                        }) {
                            XCTAssertTrue(lg.toggle(i).ok, "\(modeId): hold \(i)")
                        } else { XCTAssertTrue(lg.roll().ok, "\(modeId): roll") }
                    case .call(let c): XCTAssertTrue(lg.call(c).ok, "\(modeId): call")
                    case .fill(let b, _): XCTAssertTrue(lg.fill(b).ok, "\(modeId): fill \(b)")
                    }
                } else {
                    try await Task.sleep(nanoseconds: 1_000_000)
                }
            }
            XCTAssertTrue(lg.game.isOver, "\(modeId) finished")
            XCTAssertGreaterThan(saves, 10)
            XCTAssertEqual(lastSave, .some(nil), "\(modeId): a finished game isn't kept")
            XCTAssertEqual(lg.game.standings.count, 3)
            lg.stop()
        }
    }

    func testSavedGameCarriesOn() async throws {
        let lg = LocalGame(opts: LocalOptions(modeId: "yamb", name: "Me", opponents: 1, settings: ["hand": "on"]))
        var saved: SavedLocalGame?
        lg.onSave = { saved = $0 }
        lg.begin()
        lg.roll()
        lg.toggle(0)
        lg.stop()
        // Through JSON, as the app keeps it.
        let data = try JSONEncoder().encode(XCTUnwrap(saved))
        let back = try JSONDecoder().decode(SavedLocalGame.self, from: data)
        let again = try LocalGame(saved: back)
        XCTAssertEqual(again.game.s, lg.game.s)
        XCTAssertEqual(again.game.mode.columns.count, 5, "the Hand column comes back with the settings")
        XCTAssertEqual(again.opts.settings["hand"], "on")
        XCTAssertTrue(again.isMyTurn)
        XCTAssertEqual(again.game.s.rollsUsed, 1)
        XCTAssertEqual(again.game.s.held[0], true)
    }

    /// The website's save ({ opts, game, at }) reads here too.
    func testReadsTheWebsitesSave() async throws {
        let fx = try ReplayTests.fixture("classic")
        let state = try XCTUnwrap(fx.traces[0].steps.compactMap(\.state).first)
        var gameJSON = try XCTUnwrap(JSONSerialization.jsonObject(with: JSONEncoder().encode(state)) as? [String: Any])
        gameJSON["players"] = (gameJSON["players"] as? [[String: Any]])?.map { var p = $0; p["bot"] = NSNull(); return p }
        let web: [String: Any] = [
            "opts": ["modeId": "classic", "name": "P0", "opponents": 1, "skill": "normal", "fast": false, "settings": [:] as [String: String]],
            "game": gameJSON, "at": 1_765_000_000_000,
        ]
        let saved = try JSONDecoder().decode(SavedLocalGame.self, from: JSONSerialization.data(withJSONObject: web))
        XCTAssertNoThrow(try LocalGame(saved: saved))
    }

    func testModeMenu() async {
        XCTAssertEqual(Modes.menu.count, 20)
        XCTAssertEqual(Modes.menu.filter(\.playable).count, 16)
        XCTAssertEqual(Modes.menu.first?.id, "classic")
        XCTAssertEqual(Modes.byId("nope").id, "classic")
        // Never a trademarked name anywhere in the modes.
        for m in Modes.playable {
            let text = ([m.name, m.blurb] + m.rules + m.boxes.flatMap { [$0.name, $0.help] }).joined(separator: " ").lowercased()
            for bad in ["yahtzee", "yatzy", "kismet", "hasbro"] { XCTAssertFalse(text.contains(bad), "\(m.id) mentions \(bad)") }
        }
    }
}
