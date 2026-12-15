import Foundation

// Colors (public/modes/colors.js) and Rainbow (rainbow.js).

/// Colors: opposite faces share a color.
public let colorOfFace: [Int: String] = [1: "black", 6: "black", 2: "red", 5: "red", 3: "green", 4: "green"]
private let colorPairs = [(1, 6), (2, 5), (3, 4)]

func colors() -> Mode {
    let oneColor: ([Int]) -> Bool = { d in d.allSatisfy { colorOfFace[$0] == colorOfFace[d[0]] } }
    let twoPairsSameColor: ([Int]) -> Bool = { d in let c = counts(d); return colorPairs.contains { c[$0.0] >= 2 && c[$0.1] >= 2 } }
    let fullHouseSameColor: ([Int]) -> Bool = { d in
        let c = counts(d)
        return colorPairs.contains { (c[$0.0] == 3 && c[$0.1] == 2) || (c[$0.0] == 2 && c[$0.1] == 3) }
    }
    var m = Mode(id: "colors", name: "Colors",
                 blurb: "Opposite faces share a color. Flushes, same-color combos and a three-step bonus.",
                 boxes: numberBoxes() + [
        Box(id: "twopairs", name: "2 pairs, 1 color", help: "Two pairs, all four dice one color. Scores all five dice.") { d in twoPairsSameColor(d) ? sum(d) : 0 },
        Box(id: "three", name: "Three alike", help: "3 or more the same. Scores all five dice.") { d in maxOfAKind(d) >= 3 ? sum(d) : 0 },
        Box(id: "straight", name: "Straight", help: "5 in a row. Scores 30.") { d in longestRun(d) >= 5 ? 30 : 0 },
        Box(id: "flush", name: "Flush", help: "All five one color. Scores 35.") { d in oneColor(d) ? 35 : 0 },
        Box(id: "fullhouse", name: "Full house", help: "A trio and a pair. Scores all five dice + 15.") { d in isPairPlusTrio(d) ? sum(d) + 15 : 0 },
        Box(id: "fhcolor", name: "Full house, 1 color", help: "A full house all in one color. Scores all five dice + 20.") { d in fullHouseSameColor(d) ? sum(d) + 20 : 0 },
        Box(id: "four", name: "Four alike", help: "4 or more the same. Scores all five dice + 25.") { d in maxOfAKind(d) >= 4 ? sum(d) + 25 : 0 },
        Box(id: "anything", name: "Anything", help: "Any dice. Scores all five.") { d in sum(d) },
        Box(id: "five", name: "Five alike", help: "All five the same. Scores all five dice + 50.") { d in isFiveAlike(d) ? sum(d) + 50 : 0 },
    ], rules: [
        "Each die's pips are colored, and opposite faces match: 1 and 6 are black, 2 and 5 are red, 3 and 4 are green.",
        "You have 15 turns. Roll up to three times a turn, keeping any dice you like between rolls, then fill one open box. A box the dice don't fit scores zero.",
        "Ones to Sixes add up the dice showing that number. Their bonus has three steps: 35 at 63 to 70, 55 at 71 to 77, 75 at 78 or more.",
        "2 pairs, 1 color needs two pairs with all four dice one color (like 2-2-5-5), and scores all five dice. Three alike and Anything score all five dice. Straight (5 in a row) scores 30, Flush (all five one color) 35.",
        "Full house scores all five dice + 15, or + 20 if it's all one color (like 1-1-1-6-6). Four alike scores all five + 25, Five alike all five + 50.",
    ])
    m.faceColor = { v, _ in colorOfFace[v] ?? "" }
    m.upperBonus = .steps([(63, 35), (71, 55), (78, 75)])
    return m
}

public let rainbowColors = ["red", "blue", "green", "yellow", "purple"]

/// Die i paints face v. Each die starts its colors at a different place, so
/// across the five dice every number comes up in every color.
public func rainbowColor(_ v: Int, _ i: Int) -> String { rainbowColors[(v - 1 + i) % 5] }

private func colorCounts(_ ctx: ScoreContext) -> [Int] {
    var c: [String: Int] = [:]
    for k in ctx.colors ?? [] { c[k, default: 0] += 1 }
    return c.values.sorted(by: >)
}

private let rainbowExpect: [String: Double] = [
    "ones": 2.1, "twos": 4.2, "threes": 6.3, "fours": 8.4, "fives": 10.5, "sixes": 12.6,
    "reds": 8.5, "blues": 8.5, "greens": 8.5, "yellows": 8.5, "purples": 8.5,
    "trio": 15.2, "quad": 5.6, "pairtrio": 9.1, "long": 10.4, "five": 2.3,
    "fourcolor": 6.6, "painted": 12.2, "flush": 3, "rainbow": 13.1, "anything": 23.3,
]

func rainbow() -> Mode {
    let colorBoxes = rainbowColors.map { color in
        Box(id: color + "s", name: color.prefix(1).uppercased() + color.dropFirst() + "s", section: .color,
            help: "Add up the \(color) dice.") { d, ctx in
            var t = 0
            for (i, v) in d.enumerated() where ctx.colors?[i] == color { t += v }
            return t
        }
    }
    var boxes = numberBoxes() + colorBoxes + [
        Box(id: "trio", name: "Trio", help: "3 or more the same number. Scores all five dice.") { d in maxOfAKind(d) >= 3 ? sum(d) : 0 },
        Box(id: "quad", name: "Quad", help: "4 or more the same number. Scores all five dice.") { d in maxOfAKind(d) >= 4 ? sum(d) : 0 },
        Box(id: "pairtrio", name: "Pair + trio", help: "A trio and a pair of another number. Scores 25.") { d in isPairPlusTrio(d) ? 25 : 0 },
        Box(id: "long", name: "Long ladder", help: "5 numbers in a row. Scores 40.") { d in longestRun(d) >= 5 ? 40 : 0 },
        Box(id: "five", name: "Five alike", help: "All five the same number. Scores 50.") { d in isFiveAlike(d) ? 50 : 0 },
        Box(id: "fourcolor", name: "Four of a color", section: .lower, help: "4 or more dice one color. Scores all five dice.") { d, ctx in
            (colorCounts(ctx).first ?? 0) >= 4 ? sum(d) : 0 },
        Box(id: "painted", name: "Painted house", section: .lower, help: "Three dice of one color and two of another. Scores 25.") { _, ctx in
            colorCounts(ctx) == [3, 2] ? 25 : 0 },
        Box(id: "flush", name: "Flush", section: .lower, help: "All five dice one color. Scores 45.") { _, ctx in
            colorCounts(ctx).first == 5 ? 45 : 0 },
        Box(id: "rainbow", name: "Rainbow", section: .lower, help: "Five different colors. Scores 35.") { _, ctx in
            colorCounts(ctx).count == 5 ? 35 : 0 },
        Box(id: "anything", name: "Anything", help: "Any dice. Scores all five.") { d in sum(d) },
    ]
    for i in boxes.indices { boxes[i].expect = rainbowExpect[boxes[i].id] }
    var m = Mode(id: "rainbow", name: "Rainbow",
                 blurb: "Every die has a color as well as a number. Color boxes, flushes and a rainbow of five colors.",
                 boxes: boxes, rules: [
        "Every face shows a number and one of five colors: red, blue, green, yellow or purple. Each die paints its faces in a different order, so any number can come up in any color.",
        "You have 21 turns. Roll the five dice up to three times a turn, keeping any dice you like between rolls, then fill one open box. A box the dice don't fit scores zero.",
        "Ones to Sixes add up the dice showing that number, with a 35 bonus at 63. Reds, Blues, Greens, Yellows and Purples add up the dice of that color, with a 25 bonus when those five boxes reach 75.",
        "Trio and Quad (3 or 4 of a number) score all five dice. Pair + trio scores 25, Long ladder (5 in a row) 40, Five alike 50. Anything scores any dice.",
        "Four of a color scores all five dice. Painted house (three dice of one color, two of another) scores 25, Flush (all one color) 45, Rainbow (five different colors) 35.",
    ])
    m.colorStyleFace = true
    m.ordered = true
    m.faceColor = rainbowColor
    m.upperBonus = .threshold(63, bonus: 35)
    m.colorBonus = .threshold(75, bonus: 25)
    return m
}
