import Foundation

// Big Six (public/modes/bigsix.js): six dice, 20 boxes, saved rolls.

/// Best trio + pair of different numbers, as the five dice' total.
private func bigSixFullHouse(_ d: [Int]) -> Int {
    let c = counts(d)
    var best = 0
    for t in 1...6 where c[t] >= 3 {
        for p in 1...6 where p != t && c[p] >= 2 { best = max(best, 3 * t + 2 * p) }
    }
    return best
}

func bigSix() -> Mode {
    var m = Mode(id: "big-six", name: "Big Six",
                 blurb: "Six dice and twenty boxes. Rolls you don't use are saved for later turns.",
                 dice: 6, boxes: numberBoxes() + [
        Box(id: "pair", name: "One pair", help: "2 the same. Scores the highest pair.") { d in topKind(d, 2) * 2 },
        Box(id: "twopairs", name: "Two pairs", help: "Two pairs of different numbers. Scores the best four dice.") { d in twoPairsScore(d) },
        Box(id: "threepairs", name: "Three pairs", help: "Three pairs of different numbers. Scores all six dice.") { d in kinds(d, 2).count == 3 ? sum(d) : 0 },
        Box(id: "three", name: "Three alike", help: "3 the same. Scores those three dice.") { d in topKind(d, 3) * 3 },
        Box(id: "four", name: "Four alike", help: "4 the same. Scores those four dice.") { d in topKind(d, 4) * 4 },
        Box(id: "five", name: "Five alike", help: "5 the same. Scores those five dice.") { d in topKind(d, 5) * 5 },
        Box(id: "small", name: "Small straight", help: "1-2-3-4-5 among your dice. Scores 15.") { d in hasRun(d, 1, 5) ? 15 : 0 },
        Box(id: "large", name: "Large straight", help: "2-3-4-5-6 among your dice. Scores 20.") { d in hasRun(d, 2, 6) ? 20 : 0 },
        Box(id: "full", name: "Full straight", section: .lower, help: "1-2-3-4-5-6. Scores 30 (or 21, a setting).") { d, ctx in
            hasRun(d, 1, 6) ? (ctx.settings["fullStraight"] == "21" ? 21 : 30) : 0 },
        Box(id: "fullhouse", name: "Full house", help: "A trio and a pair of another number. Scores those five dice.") { d in bigSixFullHouse(d) },
        Box(id: "castle", name: "Castle", help: "Two trios. Scores all six dice.") { d in kinds(d, 3).count == 2 ? sum(d) : 0 },
        Box(id: "tower", name: "Tower", help: "Four the same and a pair of another number. Scores all six dice.") { d in
            let c = counts(d)
            return (1...6).contains { c[$0] == 4 } && (1...6).contains { c[$0] == 2 } ? sum(d) : 0
        },
        Box(id: "chance", name: "Chance", help: "Any dice. Scores all six.") { d in sum(d) },
        Box(id: "bigsix", name: "Big Six", help: "All six the same. Scores 100.") { d in isFiveAlike(d) ? 100 : 0 },
    ], rules: [
        "You roll six dice and have 20 turns. Up to three rolls a turn, keeping any dice you like between rolls, then fill one open box. A box the dice don't fit scores zero.",
        "Saved rolls: if you stop before using all three rolls, the rolls you didn't use are saved. You can spend them on any later turn, so a turn can run past three rolls.",
        "Ones to Sixes add up the dice showing that number. If they total 84 or more (four of each), you earn a 100 bonus.",
        "One pair, Three alike, Four alike and Five alike score only the matching dice. Two pairs scores the best two different pairs. Three pairs, Castle (two trios), Tower (four the same and a pair) and Chance score all six dice. Full house scores the trio and pair.",
        "Small straight 1-5 scores 15, Large straight 2-6 scores 20, Full straight 1-6 scores 30. Big Six (all six the same) scores 100.",
    ])
    m.bank = .always
    m.bankValue = 4
    m.upperBonus = .threshold(84, bonus: 100)
    m.settings = [option("fullStraight", "Full straight", "30", [("30", "Scores 30"), ("21", "Scores 21")])]
    return m
}
