import Foundation

// Generala and Golden Fifty (public/modes/generala.js).

private func isStraight(_ d: [Int], wrap: Bool) -> Bool {
    if isExactly(d, [1, 2, 3, 4, 5]) || isExactly(d, [2, 3, 4, 5, 6]) { return true }
    // Wrapping from 6 to 1 (like 3-4-5-6-1): any five different numbers.
    return wrap && counts(d).filter { $0 == 1 }.count == 5
}

private func servedBonus(_ ctx: ScoreContext) -> Int {
    ctx.served ? Int(ctx.settings["served"] ?? "") ?? 5 : 0
}

func generala() -> Mode {
    var m = Mode(id: "generala", name: "Generala",
                 blurb: "Ten boxes, a bonus for combos made on the first roll, and a served five-alike wins on the spot.",
                 boxes: numberBoxes() + [
        Box(id: "straight", name: "Straight", section: .lower, help: "1-2-3-4-5 or 2-3-4-5-6. Scores 20, more if served.") { d, ctx in
            isStraight(d, wrap: ctx.settings["wrap"] == "on") ? 20 + servedBonus(ctx) : 0 },
        Box(id: "fullhouse", name: "Full house", section: .lower, help: "A trio and a pair of another number. Scores 30, more if served.") { d, ctx in
            isPairPlusTrio(d) ? 30 + servedBonus(ctx) : 0 },
        Box(id: "poker", name: "Poker", section: .lower, help: "4 the same. Scores 40, more if served.") { d, ctx in
            topKind(d, 4) > 0 ? 40 + servedBonus(ctx) : 0 },
        Box(id: "generala", name: "Generala", section: .lower, help: "All five the same. Scores 50; made on the first roll, it wins the game.",
            instantWin: true) { d, ctx in
            isFiveAlike(d) ? Int(ctx.settings["generala"] ?? "") ?? 50 : 0 },
        Box(id: "double", name: "Double Generala", section: .lower, help: "A second five-alike, once Generala has scored. Scores 100.",
            enabled: { $0["double"] == "on" }) { d, ctx in
            isFiveAlike(d) && (ctx.filled("generala") ?? 0) > 0 ? 100 : 0 },
    ], rules: [
        "You have 10 turns. Roll the five dice up to three times a turn, keeping any dice you like between rolls, then fill one open box. You can always write zero in any open box instead.",
        "Ones to Sixes add up the dice showing that number. There's no bonus and no chance box.",
        "Straight (1-2-3-4-5 or 2-3-4-5-6) scores 20, Full house (a trio and a pair) 30, Poker (four the same) 40, Generala (all five the same) 50.",
        "Served: a straight, full house or poker made on the turn's first roll scores 5 more. A Generala made on the first roll wins the game on the spot, as long as your Generala box is still open.",
        "Settings: a bigger served bonus, Generala worth 60, an eleventh box for a Double Generala (100, once Generala has scored), and straights that wrap from 6 to 1.",
    ])
    m.settings = [
        option("served", "Served bonus", "5", [("5", "+5"), ("10", "+10")],
               help: "Extra points for a straight, full house or poker made on the first roll."),
        option("generala", "Generala scores", "50", [("50", "50"), ("60", "60")]),
        option("double", "Double Generala", "off", [("off", "Off (10 boxes)"), ("on", "On (11 boxes)")]),
        option("wrap", "Straights wrap 6 to 1", "off", [("off", "No"), ("on", "Yes (like 3-4-5-6-1)")]),
    ]
    return m
}

func goldenFifty() -> Mode {
    var m = Mode(id: "golden-fifty", name: "Golden Fifty",
                 blurb: "Generala's German cousin: make a big combo early and the rolls you didn't need are saved.",
                 boxes: numberBoxes() + [
        Box(id: "low", name: "Low straight", help: "1-2-3-4-5. Scores 15.", banks: true) { d in isExactly(d, [1, 2, 3, 4, 5]) ? 15 : 0 },
        Box(id: "high", name: "High straight", help: "2-3-4-5-6. Scores 25.", banks: true) { d in isExactly(d, [2, 3, 4, 5, 6]) ? 25 : 0 },
        Box(id: "fullhouse", name: "Full house", help: "A trio and a pair of another number. Scores 30.", banks: true) { d in isPairPlusTrio(d) ? 30 : 0 },
        Box(id: "fifty", name: "Five alike", help: "All five the same. Scores 50.", banks: true) { d in isFiveAlike(d) ? 50 : 0 },
    ], rules: [
        "You have 10 turns. Roll the five dice up to three times a turn, keeping any dice you like between rolls, then fill one open box. A box the dice don't fit scores zero.",
        "Ones to Sixes add up the dice showing that number. Low straight (1-2-3-4-5) scores 15, High straight (2-3-4-5-6) 25, Full house 30, Five alike 50.",
        "Spare rolls: score a straight, full house or five alike before using all three rolls, and the rolls you didn't use are saved. Spend them on any later turn; there's no limit, and they last to the end of the game.",
    ])
    m.bank = .combo
    m.bankValue = 3
    return m
}
