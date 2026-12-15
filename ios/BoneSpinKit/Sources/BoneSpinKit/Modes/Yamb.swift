import Foundation

// Yamb (public/modes/yamb.js): 13 rows in Down, Up, Free and Called columns.

func yamb() -> Mode {
    let straightScore: (ScoreContext) -> Int = { $0.rollNumber <= 1 ? 66 : $0.rollNumber == 2 ? 56 : 46 }
    // How much the middle score, (Max - Min) x Ones, is likely to be worth per point.
    let onesWeight: ((String) -> Int?) -> Double = { get in get("ones").map(Double.init) ?? 2.5 }
    let spread: ((String) -> Int?) -> Double = { get in max(0, Double(get("max") ?? 24) - Double(get("min") ?? 10)) }

    var numbers = numberBoxes()
    numbers[0].help = "Add up the ones. They also multiply the middle score."
    numbers[0].botExtra = { score, get in (Double(score) - 2.5) * spread(get) }
    var maxBox = Box(id: "max", name: "Max", section: .middle, help: "Any dice: all five. Aim high.", expect: 0) { d in sum(d) }
    maxBox.botExtra = { score, get in (Double(score) - 23) * onesWeight(get) }
    var minBox = Box(id: "min", name: "Min", section: .middle, help: "Any dice: all five. Aim low.", expect: 0) { d in sum(d) }
    minBox.bestLow = true
    minBox.botExtra = { score, get in (11 - Double(score)) * onesWeight(get) }
    var twoPairs = Box(id: "twopairs", name: "Two pairs", help: "Two different pairs. Scores those four dice + 10.") { d in twoPairsScore(d, plus: 10) }
    twoPairs.enabled = { $0["twoPairs"] == "on" }

    let columns = [
        Column(mult: 1, order: .down, label: "↓", name: "Down"),
        Column(mult: 1, order: .up, label: "↑", name: "Up"),
        Column(mult: 1, label: "Free", name: "Free"),
    ]
    let called = Column(mult: 1, order: .called, label: "Call", name: "Called")
    let hand = Column(mult: 1, order: .hand, label: "Hand", name: "Hand")

    var m = Mode(id: "yamb", name: "Yamb",
                 blurb: "Thirteen rows in four columns: down, up, free and called. A straight is worth more the sooner you make it.",
                 boxes: numbers + [maxBox, minBox, twoPairs,
        Box(id: "trio", name: "Trio", help: "3 the same. Scores those three dice + 10.") { d in let v = topKind(d, 3); return v > 0 ? v * 3 + 10 : 0 },
        Box(id: "straight", name: "Straight", section: .lower, help: "1-5 or 2-6. Scores 66 on the first roll, 56 on the second, 46 on the third.") { d, ctx in
            isExactly(d, [1, 2, 3, 4, 5]) || isExactly(d, [2, 3, 4, 5, 6]) ? straightScore(ctx) : 0 },
        Box(id: "fullhouse", name: "Full house", help: "A trio and a pair of another number. Scores all five + 30.") { d in isPairPlusTrio(d) ? sum(d) + 30 : 0 },
        Box(id: "poker", name: "Poker", help: "4 the same. Scores those four dice + 40.") { d in let v = topKind(d, 4); return v > 0 ? v * 4 + 40 : 0 },
        Box(id: "yamb", name: "Yamb", help: "All five the same. Scores all five + 50.") { d in isFiveAlike(d) ? sum(d) + 50 : 0 },
    ], rules: [
        "Your card has 13 rows in four columns, and you fill one box a turn, so the game is 52 turns. Roll up to three times a turn, keeping any dice you like between rolls.",
        "The ↓ column fills from the top down and the ↑ column from the bottom up. Free takes any row. Called: right after your first roll you may call one of its rows; the turn then has to go there, zero if you miss. Once ↓, ↑ and Free are full, every turn is called.",
        "Ones to Sixes add up that number, with a 30 bonus at 60 in each column. Max and Min both score all five dice; they aren't added themselves, but the column earns (Max − Min) × Ones.",
        "Trio scores the three dice + 10. Straight (1-5 or 2-6) scores 66 on your first roll, 56 on your second, 46 on your third. Full house scores all five + 30, Poker (four alike) the four + 40, Yamb (five alike) all five + 50.",
        "Settings: six dice (your best five count), a Hand column that only takes first-roll dice, a Two pairs row (the pairs + 10), and a stepped number bonus (30 at 60, 40 at 70, 50 at 80).",
    ])
    m.rollDependent = true
    m.columns = columns + [called]
    m.upperBonus = .threshold(60, bonus: 30)
    m.middle = { get in
        guard let mx = get("max"), let mn = get("min"), let ones = get("ones") else { return 0 }
        return max(0, mx - mn) * ones
    }
    m.settings = [
        option("dice", "Dice", "5", [("5", "5 dice"), ("6", "6 dice (best five count)")]),
        option("hand", "Hand column", "off", [("off", "Off"), ("on", "On (first roll only)")],
               help: "A fifth column that only takes dice from your first roll."),
        option("twoPairs", "Two pairs row", "off", [("off", "Off"), ("on", "On")]),
        option("bonusSteps", "Number bonus", "single", [("single", "30 at 60"), ("steps", "30 at 60, 40 at 70, 50 at 80")]),
    ]
    m.variant = { base, s in
        var v = base
        let six = s["dice"] == "6"
        v.dice = six ? 6 : 5
        v.bestFive = six
        v.columns = columns + (s["hand"] == "on" ? [hand] : []) + [called]
        v.upperBonus = s["bonusSteps"] == "steps" ? .steps([(60, 30), (70, 40), (80, 50)]) : .threshold(60, bonus: 30)
        return v
    }
    return m
}
