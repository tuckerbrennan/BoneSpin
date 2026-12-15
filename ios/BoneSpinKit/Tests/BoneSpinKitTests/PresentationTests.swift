import Foundation
import XCTest
@testable import BoneSpinKit

/// What the game screen says, as on the website.
final class PresentationTests: XCTestCase {
    func game(_ mode: String, _ settings: Settings = [:], players: Int = 2, seed: UInt32 = 3) -> Game {
        Game(mode: Modes.byId(mode), players: (0..<players).map { Game.PlayerSeed(id: "p\($0)", name: "P\($0)") },
             settings: settings, rand: .seeded(seed))
    }

    func testStatusThroughATurn() {
        var g = game("classic")
        var t = TableView(game: g, me: 0)
        XCTAssertEqual(t.status, StatusLine(strong: "Your turn.", rest: " Roll the dice.", mine: true))
        XCTAssertEqual(t.rollButton, RollButton(label: "Roll", left: nil, enabled: true))
        XCTAssertEqual(t.roundLabel, "Turn 1 of 13")
        g.roll()
        t = TableView(game: g, me: 0)
        XCTAssertEqual(t.status.strong, "Tap dice to keep them,")
        XCTAssertEqual(t.rollButton, RollButton(label: "Roll again", left: 2, enabled: true))
        XCTAssertEqual(t.dice.count, 5)
        XCTAssertTrue(t.dice.allSatisfy(\.enabled))
        let other = TableView(game: g, me: 1)
        XCTAssertEqual(other.status, StatusLine(strong: "P0", rest: " is rolling (2 left)…", mine: false))
        XCTAssertFalse(other.rollButton.enabled)
        XCTAssertTrue(other.dice.allSatisfy { !$0.enabled })
        let picks = t.picking
        XCTAssertEqual(picks.count, 13)
        let d = t.dataColumns(view: 0)
        XCTAssertEqual(d.map(\.label), ["You", "P1"])
        if case .pick = t.show(box: "anything", in: d[0], picking: picks, best: t.bestScore(picks), calls: t.calls) {} else { XCTFail("Anything is pickable") }
        XCTAssertEqual(t.show(box: "anything", in: d[1], picking: picks, best: 0, calls: []), .empty)
        g.fill("anything")
        t = TableView(game: g, me: 0)
        XCTAssertEqual(t.status.strong, "P1")
        XCTAssertEqual(t.toast(for: GameEvent(type: "fill", player: 0, box: "anything", score: 17, extra: 0)), "You: 17 in Anything")
    }

    func testCardRows() {
        let t = TableView(game: game("classic"), me: 0)
        XCTAssertEqual(t.rows.map(\.id), ["box:ones", "box:twos", "box:threes", "box:fours", "box:fives", "box:sixes",
            "sum:numbers", "sum:bonus", "box:trio", "box:quad", "box:pairtrio", "box:short", "box:long", "box:bonespin",
            "box:anything", "sum:extra", "sum:total"])
        let d = t.dataColumns(view: 0)[0]
        XCTAssertEqual(t.sumText("numbers", in: d), "0/63")
        XCTAssertEqual(t.sumText("bonus", in: d), "")
        let y = TableView(game: game("yamb", ["hand": "on"], players: 1), me: 0)
        XCTAssertTrue(y.multiColumn)
        XCTAssertEqual(y.dataColumns(view: 0).map(\.label), ["↓", "↑", "Free", "Hand", "Call"])
        XCTAssertTrue(y.rows.contains(.sum(id: "middle", label: "Middle", total: false)))
        let tr = TableView(game: game("triple"), me: 0)
        XCTAssertEqual(tr.rows.last?.id, "sum:counts")
        XCTAssertEqual(tr.cellName("ones@2"), "Ones (column ×3)")
        let r = TableView(game: game("rainbow"), me: 0)
        XCTAssertTrue(r.rows.contains(.sum(id: "colorBonus", label: "Color bonus", total: false)))
    }

    func testHooliganCallsAndPowerDie() {
        var g = game("hooligan", players: 1)
        g.roll()
        var t = TableView(game: g, me: 0)
        XCTAssertEqual(t.status.strong, "Call a box")
        XCTAssertEqual(t.rollButton.label, "Roll all again")
        let d = t.dataColumns(view: 0)[0]
        XCTAssertEqual(t.show(box: "ones", in: d, picking: t.picking, best: 0, calls: t.calls), .call)
        var p = game("power-up", players: 1)
        p.roll()
        t = TableView(game: p, me: 0)
        XCTAssertEqual(t.dice.count, 6)
        XCTAssertNotNil(t.dice[5].power)
        XCTAssertTrue(t.status.rest.contains("Power die:"))
        XCTAssertEqual(t.roundLabel, "Turn 1")
    }

    func testGameOver() {
        var g = game("crag", players: 1)
        while !g.isOver { g.roll(); g.fill(g.options.first(where: \.allowed)!.id) }
        let t = TableView(game: g, me: 0)
        XCTAssertEqual(t.gameOverTitle, "You scored \(t.score(0))")
        XCTAssertEqual(t.roundLabel, "Game over")
        XCTAssertEqual(t.rollButton.label, "Game over")
        XCTAssertTrue(t.status.strong.hasPrefix("You scored"))
    }
}
