import Foundation

// Nordic and Nordic in Order (public/modes/nordic.js).

private func nordicBoxes() -> [Box] {
    numberBoxes() + [
        Box(id: "pair", name: "One pair", help: "2 the same. Scores the highest pair.") { d in topKind(d, 2) * 2 },
        Box(id: "twopairs", name: "Two pairs", help: "Two pairs of different numbers. Scores those four dice.") { d in twoPairsScore(d) },
        Box(id: "three", name: "Three alike", help: "3 the same. Scores those three dice.") { d in topKind(d, 3) * 3 },
        Box(id: "four", name: "Four alike", help: "4 the same. Scores those four dice.") { d in topKind(d, 4) * 4 },
        Box(id: "small", name: "Small straight", help: "1-2-3-4-5. Scores 15.") { d in isExactly(d, [1, 2, 3, 4, 5]) ? 15 : 0 },
        Box(id: "large", name: "Large straight", help: "2-3-4-5-6. Scores 20.") { d in isExactly(d, [2, 3, 4, 5, 6]) ? 20 : 0 },
        Box(id: "fullhouse", name: "Full house", help: "A trio and a pair of another number. Scores all five dice.") { d in isPairPlusTrio(d) ? sum(d) : 0 },
        Box(id: "chance", name: "Chance", help: "Any dice. Scores all five.") { d in sum(d) },
        Box(id: "fivealike", name: "Five alike", help: "All five the same. Scores 50.") { d in isFiveAlike(d) ? 50 : 0 },
    ]
}

private let kindRule = "One pair scores the highest pair; Two pairs needs two different pairs and scores those four dice. Three alike and Four alike score only the matching dice. Small straight is exactly 1-2-3-4-5 (15), Large straight exactly 2-3-4-5-6 (20). Full house (a trio and a pair of another number) and Chance score all five dice. Five alike scores 50."

func nordic() -> Mode {
    var m = Mode(id: "nordic", name: "Nordic",
                 blurb: "Fifteen boxes with pairs and two pairs. Kind boxes count only the matching dice.",
                 boxes: nordicBoxes(), rules: [
        "You have 15 turns. Roll the five dice up to three times a turn, keeping any dice you like between rolls, then fill one open box. A box the dice don't fit scores zero.",
        "Ones to Sixes add up the dice showing that number. If they total 63 or more, you earn a 50 bonus.",
        kindRule,
        "The best possible score is 374.",
    ])
    m.upperBonus = .threshold(63, bonus: 50)
    return m
}

func nordicOrder() -> Mode {
    var m = Mode(id: "nordic-order", name: "Nordic in Order",
                 blurb: "Nordic's boxes, filled strictly top to bottom: Ones on turn 1, Twos on turn 2, and so on.",
                 boxes: nordicBoxes(), rules: [
        "Nordic's 15 boxes, but there's no choosing: you fill them strictly from the top. Turn 1 goes in Ones, turn 2 in Twos, through Five alike on turn 15. Dice that don't fit score zero.",
        "If Ones to Sixes total 42 or more (two of each is exactly 42), you earn a 50 bonus.",
        kindRule,
    ])
    m.columns = [Column(mult: 1, order: .down)]
    m.upperBonus = .threshold(42, bonus: 50)
    return m
}
