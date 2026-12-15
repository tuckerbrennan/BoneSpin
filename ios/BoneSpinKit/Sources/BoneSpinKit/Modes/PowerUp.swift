import Foundation

// Power Up (public/modes/powerup.js): five dice plus a power die.

func powerUp() -> Mode {
    let trio: ([Int]) -> Int = { d in maxOfAKind(d) >= 3 ? sum(d) : 0 }
    let quad: ([Int]) -> Int = { d in maxOfAKind(d) >= 4 ? sum(d) : 0 }
    let short: ([Int]) -> Int = { d in longestRun(d) >= 4 ? 30 : 0 }
    let long: ([Int]) -> Int = { d in longestRun(d) >= 5 ? 40 : 0 }
    var anyNum = Box(id: "anynum", name: "Any number", help: "The dice of one number (your best). Scores their total.") { d in
        let c = counts(d)
        return (1...6).map { $0 * c[$0] }.max() ?? 0
    }
    anyNum.section = .upper
    var bs2 = Box(id: "bs2", name: "BoneSpin 2", help: "All five the same, after BoneSpin 1. Scores 100.") { d in isFiveAlike(d) ? 100 : 0 }
    bs2.after = "bs1"
    var bs3 = Box(id: "bs3", name: "BoneSpin 3", help: "All five the same, after BoneSpin 2. Scores 150.") { d in isFiveAlike(d) ? 150 : 0 }
    bs3.after = "bs2"
    var m = Mode(id: "power-up", name: "Power Up",
                 blurb: "A sixth power die multiplies your score, doubles it into two boxes, freezes the turn or adds a roll.",
                 boxes: numberBoxes() + [
        anyNum,
        Box(id: "twopairs", name: "Two pairs", help: "Two different pairs. Scores those four dice.") { d in twoPairsScore(d) },
        Box(id: "trio1", name: "Trio 1", help: "3 or more the same. Scores all five dice.", trio),
        Box(id: "trio2", name: "Trio 2", help: "3 or more the same. Scores all five dice.", trio),
        Box(id: "quad1", name: "Quad 1", help: "4 or more the same. Scores all five dice.", quad),
        Box(id: "quad2", name: "Quad 2", help: "4 or more the same. Scores all five dice.", quad),
        Box(id: "pairtrio", name: "Pair + trio", help: "A trio and a pair of another number. Scores 25.") { d in isPairPlusTrio(d) ? 25 : 0 },
        Box(id: "short1", name: "Short ladder 1", help: "4 in a row. Scores 30.", short),
        Box(id: "short2", name: "Short ladder 2", help: "4 in a row. Scores 30.", short),
        Box(id: "long1", name: "Long ladder 1", help: "5 in a row. Scores 40.", long),
        Box(id: "long2", name: "Long ladder 2", help: "5 in a row. Scores 40.", long),
        Box(id: "anything", name: "Anything", help: "Any dice. Scores all five.") { d in sum(d) },
        Box(id: "bs1", name: "BoneSpin 1", help: "All five the same. Scores 50.") { d in isFiveAlike(d) ? 50 : 0 },
        bs2, bs3,
    ], rules: [
        "Five number dice and one power die, which rolls with the others and can be kept like any die. Roll up to three times a turn, then fill one open box. The card has 21 boxes.",
        "Power die: ×1, ×2 and ×3 multiply the box you score. Double: score the same dice in two boxes, each ×2. Freeze: your turn ends at once (×1). Power: ×3, and it gives you a fourth roll (the power die stays kept).",
        "Ones to Sixes add up that number; Any number scores the dice of whichever number you like best. Their bonus, counted after the power die: 50 at 150, 100 at 200, 200 at 300.",
        "Two pairs scores the four paired dice. There are two each of Trio, Quad (all five dice), Short ladder (30) and Long ladder (40). Pair + trio scores 25 and Anything all five dice.",
        "BoneSpin 1, 2 and 3 (all five the same) score 50, 100 and 150, filled in that order.",
    ])
    m.powerDie = true
    m.expectScale = 2
    m.upperBonus = .steps([(150, 50), (200, 100), (300, 200)])
    return m
}

/// The power die's faces, 1 to 6.
public enum PowerDie {
    public static let faces: [Int: String] = [1: "×1", 2: "×2", 3: "×3", 4: "Double", 5: "Freeze", 6: "Power"]
    public static let help: [Int: String] = [
        1: "Scores as written.", 2: "Doubles the box you score.", 3: "Triples the box you score.",
        4: "Score these dice in two boxes, each doubled.", 5: "Your turn ends now; scores as written.",
        6: "Triples the box you score, and gives you a fourth roll.",
    ]
    public static func mult(_ face: Int) -> Int { [1: 1, 2: 2, 3: 3, 4: 2, 5: 1, 6: 3][face] ?? 1 }
}
