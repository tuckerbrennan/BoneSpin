import Foundation

// Cheerio and Crag (public/modes/small.js), Hooligan (hooligan.js).

/// In a number box, each 1 counts as the box's number if at least one die
/// really shows it. An honest five-alike (no wild ones) scores double.
private func cheerioNumber(_ face: Int) -> Box {
    let plural = ["", "", "twos", "threes", "fours", "fives", "sixes"]
    return numberBox(face, help: face == 1 ? "Add up the ones. Five ones score 10." : "Add up the \(plural[face]); ones count too if one real \(face) shows.") { d, _ in
        let c = counts(d)
        if c[face] == 5 { return face * 10 }
        if face == 1 { return c[1] }
        return c[face] > 0 ? face * (c[face] + c[1]) : 0
    }
}

private func cheerioRun(_ d: [Int]) -> Int {
    if isExactly(d, [1, 2, 3, 4, 5]) || isExactly(d, [2, 3, 4, 5, 6]) { return 50 }
    let ones = d.filter { $0 == 1 }.count
    let rest = d.filter { $0 != 1 }
    if ones == 0 || Set(rest).count != rest.count { return 0 }
    // Wild ones fill the gaps in a 1-5 or 2-6 run.
    for (lo, hi) in [(1, 5), (2, 6)] where rest.allSatisfy({ $0 >= lo && $0 <= hi }) { return 25 }
    return 0
}

func cheerio() -> Mode {
    Mode(id: "cheerio", name: "Cheerio", blurb: "Seven quick turns. Ones are wild, and an honest five-alike scores double.",
         boxes: (1...6).map(cheerioNumber) + [
            Box(id: "cheerio", name: "Cheerio", help: "A run of five. Honest 1-5 or 2-6 scores 50; with a wild 1, 25.", cheerioRun),
         ], rules: [
        "A quick game of 7 turns. Roll up to three times a turn, keeping any dice you like between rolls, then fill one open box. A box the dice don't fit scores zero.",
        "Ones are wild in the number boxes: each 1 counts as the box's number, as long as at least one die really shows that number. So 5-5-1-3-1 in Fives scores 20.",
        "An honest five-alike, with no wild ones, scores double: five 6s score 60. Five 1s score 10.",
        "Cheerio is a run of five. An honest 1-2-3-4-5 or 2-3-4-5-6 scores 50; a run that needs a wild 1 to fill a gap scores 25.",
    ])
}

func crag() -> Mode {
    Mode(id: "crag", name: "Crag", blurb: "Three dice and one reroll. Thirteen boxes, from straights to the Crag.",
         dice: 3, rolls: 2, boxes: numberBoxes() + [
            Box(id: "crag", name: "Crag", help: "A pair and a total of 13 (6-6-1, 5-5-3, 4-4-5). Scores 50.") { d in
                sum(d) == 13 && counts(d).contains(2) ? 50 : 0 },
            Box(id: "thirteen", name: "Thirteen", help: "A total of 13. Scores 26.") { d in sum(d) == 13 ? 26 : 0 },
            Box(id: "three", name: "Three alike", help: "All three the same. Scores 25.") { d in isFiveAlike(d) ? 25 : 0 },
            Box(id: "low", name: "Low straight", help: "1-2-3. Scores 20.") { d in isExactly(d, [1, 2, 3]) ? 20 : 0 },
            Box(id: "high", name: "High straight", help: "4-5-6. Scores 20.") { d in isExactly(d, [4, 5, 6]) ? 20 : 0 },
            Box(id: "odd", name: "Odd straight", help: "1-3-5. Scores 20.") { d in isExactly(d, [1, 3, 5]) ? 20 : 0 },
            Box(id: "even", name: "Even straight", help: "2-4-6. Scores 20.") { d in isExactly(d, [2, 4, 6]) ? 20 : 0 },
         ], rules: [
        "Crag uses three dice. You have 13 turns, and each turn you roll, then may reroll any of the dice once. Then fill one open box; a box the dice don't fit scores zero.",
        "Crag is a pair with a total of 13 (6-6-1, 5-5-3 or 4-4-5) and scores 50. Thirteen is any total of 13 and scores 26. Three alike scores 25.",
        "Four straights score 20 each: Low (1-2-3), High (4-5-6), Odd (1-3-5) and Even (2-4-6).",
        "Ones to Sixes add up the dice showing that number.",
    ])
}

func hooligan() -> Mode {
    // Called number box: what an earlier five-match already scored, plus the
    // matching dice showing now (unless they were just scored).
    let number: (Int) -> Box = { face in
        numberBox(face, help: "Call it, and every \(face) you roll is set aside. Scores \(face) for each.") { d, ctx in
            ctx.tally + (ctx.tallied ? 0 : counts(d)[face] * face)
        }
    }
    var m = Mode(id: "hooligan", name: "Hooligan",
                 blurb: "Seven turns. Call your box after the first roll; matching dice are set aside as you go.",
                 boxes: (1...6).map(number) + [
        Box(id: "hooligan", name: "Hooligan", help: "A straight, 1-5 or 2-6. Scores 20.") { d in
            isExactly(d, [1, 2, 3, 4, 5]) || isExactly(d, [2, 3, 4, 5, 6]) ? 20 : 0 },
    ], rules: [
        "A quick game of 7 turns, with three rolls a turn. Your boxes are Ones to Sixes and Hooligan.",
        "After a roll you must call the box you're going for before you can keep any dice. If you don't like any, roll all five again instead (that uses a roll).",
        "Call a number, and every die showing it is set aside and can't be rolled again; you roll the rest. Each roll, new matches are set aside too. The box scores the number for each die set aside.",
        "Set all five aside with a roll still to go, and they score at once. Then all five are rolled again, and new matches keep adding to the same box.",
        "Call Hooligan, and you keep dice as you like, going for a straight (1-2-3-4-5 or 2-3-4-5-6). It scores 20.",
        "If you never call, after your last roll you fill any open box with what you have.",
    ])
    m.call = .any
    return m
}
