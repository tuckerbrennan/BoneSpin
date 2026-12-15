import Foundation

// Classic and Triple Play (public/modes/classic.js, triple.js) and Yacht (yacht.js).

private let classicExpect: [String: Double] = ["ones": 2.1, "twos": 5.3, "threes": 8.6, "fours": 12.2, "fives": 15.7, "sixes": 19.2]

func classicBoxes() -> [Box] {
    numberBoxes().map { var b = $0; b.expect = classicExpect[b.id]; return b } + [
        Box(id: "trio", name: "Trio", help: "3 or more the same. Scores all five dice.", expect: 21.7) { d in maxOfAKind(d) >= 3 ? sum(d) : 0 },
        Box(id: "quad", name: "Quad", help: "4 or more the same. Scores all five dice.", expect: 13.1) { d in maxOfAKind(d) >= 4 ? sum(d) : 0 },
        Box(id: "pairtrio", name: "Pair + trio", section: .lower, help: "A trio and a pair of another number. Scores 25.", expect: 22.6) { d, ctx in
            ctx.wild || isPairPlusTrio(d) ? 25 : 0 },
        Box(id: "short", name: "Short ladder", section: .lower, help: "4 numbers in a row. Scores 30.", expect: 29.5) { d, ctx in
            ctx.wild || longestRun(d) >= 4 ? 30 : 0 },
        Box(id: "long", name: "Long ladder", section: .lower, help: "5 numbers in a row. Scores 40.", expect: 32.7) { d, ctx in
            ctx.wild || longestRun(d) >= 5 ? 40 : 0 },
        Box(id: "bonespin", name: "BoneSpin", help: "All five the same. Scores 50.", expect: 16.9) { d in isFiveAlike(d) ? 50 : 0 },
        Box(id: "anything", name: "Anything", help: "Any dice. Scores all five.", expect: 22.0) { d in sum(d) },
    ]
}

let fiveAlikeSettings = [
    option("wildRule", "Wild five-alike", "forced", [("forced", "Number box first"), ("free", "Free choice")],
           help: "After the BoneSpin box is filled, where another five-alike may go."),
    option("extraBonus", "Extra BoneSpin bonus", "on", [("on", "On (+100)"), ("off", "Off")],
           help: "Each later five-alike earns +100 while the BoneSpin box holds 50."),
]

func classic() -> Mode {
    var m = Mode(id: "classic", name: "Classic",
                 blurb: "Five dice, three rolls, thirteen boxes. Fill every box for the highest total.",
                 boxes: classicBoxes(), rules: [
        "You have 13 turns. On each turn roll the five dice up to three times. Between rolls, tap dice to keep them; you can change your mind before the next roll, and you can stop early.",
        "End every turn by filling one open box with the dice you have. If they don't fit the box you pick, it scores zero. Every box is filled once, and the highest total wins.",
        "Ones to Sixes add up the dice showing that number. If those six boxes total 63 or more (three of each is exactly 63), you earn a 35 bonus.",
        "Trio and Quad need 3 or 4 of the same number and score all five dice. Pair + trio scores 25, Short ladder (4 in a row) 30, Long ladder (5 in a row) 40, BoneSpin (all five the same) 50. Anything takes any dice and scores their total.",
        "Extra BoneSpin: once your BoneSpin box holds 50, every later five-alike earns +100 on top of the box you score it in. If your BoneSpin box holds 0, there's no extra bonus.",
        "Wild five-alike: when your BoneSpin box is already filled, another five-alike must go in its number box if that is open. If not, put it in any open box from Trio down, where Pair + trio and both ladders count as made. If those are all full too, write zero in an open number box. The Free choice setting lets you put it anywhere.",
    ])
    m.upperBonus = .threshold(63, bonus: 35)
    m.fiveAlike = FiveAlikeRule(box: "bonespin", score: 50, extra: 100, wild: true)
    m.settings = fiveAlikeSettings
    return m
}

func triple() -> Mode {
    var m = Mode(id: "triple", name: "Triple Play",
                 blurb: "Classic boxes in three columns worth x1, x2 and x3. Pick the box and the column every turn.",
                 boxes: classicBoxes(), rules: [
        "Classic, three times over: your card has three columns of the 13 Classic boxes, so the game is 39 turns. Each turn you pick both the box and the column.",
        "Each column is scored like a Classic card, with its own 35 bonus when its Ones to Sixes reach 63. Your final score is column 1, plus twice column 2, plus three times column 3.",
        "Extra BoneSpin: a five-alike earns +100 in a column whose BoneSpin box already holds 50 (and that +100 is multiplied with the column).",
        "Wild five-alike: once all three BoneSpin boxes are filled, another five-alike must go in an open number box for its number. If there isn't one, any open box from Trio down, where Pair + trio and both ladders count as made. Otherwise, zero in an open number box. Free choice lets you put it anywhere.",
    ])
    m.columns = [Column(mult: 1, label: "×1"), Column(mult: 2, label: "×2"), Column(mult: 3, label: "×3")]
    m.upperBonus = .threshold(63, bonus: 35)
    m.fiveAlike = FiveAlikeRule(box: "bonespin", score: 50, extra: 100, wild: true)
    m.settings = fiveAlikeSettings
    return m
}

func yacht() -> Mode {
    Mode(id: "yacht", name: "Yacht", blurb: "The 1938 original: twelve boxes, no bonuses. A full house scores its dice.",
         boxes: numberBoxes() + [
            Box(id: "fullhouse", name: "Full house", help: "A trio and a pair of another number. Scores all five dice.") { d in isPairPlusTrio(d) ? sum(d) : 0 },
            Box(id: "four", name: "Four of a kind", help: "4 or more the same. Scores those four dice.") { d in topKind(d, 4) * 4 },
            Box(id: "little", name: "Little straight", help: "1-2-3-4-5. Scores 30.") { d in isExactly(d, [1, 2, 3, 4, 5]) ? 30 : 0 },
            Box(id: "big", name: "Big straight", help: "2-3-4-5-6. Scores 30.") { d in isExactly(d, [2, 3, 4, 5, 6]) ? 30 : 0 },
            Box(id: "choice", name: "Choice", help: "Any dice. Scores all five.") { d in sum(d) },
            Box(id: "yacht", name: "Yacht", help: "All five the same. Scores 50.") { d in isFiveAlike(d) ? 50 : 0 },
         ], rules: [
        "You have 12 turns. Roll the five dice up to three times a turn, keeping any dice you like between rolls, then fill one open box. A box the dice don't fit scores zero.",
        "Ones to Sixes add up the dice showing that number. There's no bonus for them.",
        "Full house (a trio and a pair of another number) scores all five dice. Four of a kind scores just those four dice. Little straight (1-2-3-4-5) and Big straight (2-3-4-5-6) score 30 each. Choice scores any dice. Yacht (all five the same) scores 50.",
        "No bonuses and no wild dice. The best possible score is 297.",
    ])
}
