import Foundation

// Balut (public/modes/balut.js): seven boxes, each filled four times; match points.

private func balutPoints(_ player: PlayerState, _ cells: [Cell], _ settings: Settings, _ total: Int) -> Int? {
    if settings["scoring"] == "plain" { return nil }
    func of(_ box: String) -> [Int?] { cells.filter { $0.box.id == box }.map { player.card[$0.id] ?? nil } }
    func total4(_ box: String) -> Int { of(box).reduce(0) { $0 + ($1 ?? 0) } }
    func allMade(_ box: String) -> Bool { of(box).allSatisfy { ($0 ?? 0) > 0 } }
    var p = 0
    if total4("fours") >= 52 { p += 2 }
    if total4("fives") >= 65 { p += 2 }
    if total4("sixes") >= 78 { p += 2 }
    if allMade("straight") { p += 4 }
    if allMade("fullhouse") { p += 3 }
    if total4("choice") >= 100 { p += 2 }
    p += 2 * of("balut").filter { ($0 ?? 0) > 0 }.count
    if total < 300 { p -= 2 } else if total < 350 { p -= 1 } else if total >= 400 { p += min(6, 1 + (total - 400) / 50) }
    return p
}

func balut() -> Mode {
    let plain: (ScoreContext) -> Bool = { $0.settings["scoring"] == "plain" }
    var m = Mode(id: "balut", name: "Balut", blurb: "Seven boxes, each filled four times. Match points decide the winner.",
                 boxes: [
        numberBox(4), numberBox(5), numberBox(6),
        Box(id: "straight", name: "Straight", section: .lower, help: "1-2-3-4-5 scores 15, 2-3-4-5-6 scores 20.") { d, ctx in
            isExactly(d, [1, 2, 3, 4, 5]) ? (plain(ctx) ? 50 : 15) : isExactly(d, [2, 3, 4, 5, 6]) ? (plain(ctx) ? 50 : 20) : 0 },
        Box(id: "fullhouse", name: "Full house", help: "A trio and a pair of another number. Scores all five dice.") { d in isPairPlusTrio(d) ? sum(d) : 0 },
        Box(id: "choice", name: "Choice", help: "Any dice. Scores all five.") { d in sum(d) },
        Box(id: "balut", name: "Balut", section: .lower, help: "All five the same. Scores 20 + all five dice.") { d, ctx in
            isFiveAlike(d) ? (plain(ctx) ? 30 : 20 + sum(d)) : 0 },
    ], rules: [
        "Your card has seven boxes, and you fill each one four times, so the game is 28 turns. Roll up to three times a turn, keeping any dice you like between rolls, then fill one open box. A box the dice don't fit scores zero.",
        "Fours, Fives and Sixes add up the dice showing that number. Straight: 1-2-3-4-5 scores 15, 2-3-4-5-6 scores 20. Full house and Choice score all five dice. Balut (all five the same) scores 20 plus the dice.",
        "At the end your card earns match points, and the most points wins (score breaks ties): 2 each for Fours totaling 52+, Fives 65+, Sixes 78+; 4 if all four straights are made; 3 if all four full houses are made; 2 for Choice totaling 100+; 2 for every Balut.",
        "Your total score adds points too: under 300 is -2, 300 to 349 is -1, 350 to 399 is 0, 400 to 449 is +1, and one more for every 50 above that, up to +6 at 650.",
        "The Plain score setting drops match points: straights score 50, a Balut 30, and the highest total wins.",
    ])
    m.columns = (1...4).map { Column(mult: 1, label: String($0)) }
    m.points = balutPoints
    m.settings = [option("scoring", "Scoring", "points", [("points", "Match points (traditional)"), ("plain", "Plain score")],
                         help: "Plain score: straights 50, Balut 30, highest total wins.")]
    return m
}
