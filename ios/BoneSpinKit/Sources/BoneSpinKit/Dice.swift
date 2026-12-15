import Foundation

// Dice helpers and random numbers, ported from public/engine.js and
// public/modes/common.js. Dice are 1...faces; 0 means "not rolled yet".

/// counts[v] = how many dice show v (index 0 unused).
public func counts(_ dice: [Int], faces: Int = 6) -> [Int] {
    var c = [Int](repeating: 0, count: faces + 1)
    for d in dice where d >= 0 && d <= faces { c[d] += 1 }
    return c
}

public func sum(_ dice: [Int]) -> Int { dice.reduce(0, +) }

public func maxOfAKind(_ dice: [Int]) -> Int { counts(dice).max() ?? 0 }

/// Longest run of consecutive numbers among the dice.
public func longestRun(_ dice: [Int], faces: Int = 6) -> Int {
    let c = counts(dice, faces: faces)
    var best = 0, run = 0
    for v in stride(from: 1, through: faces, by: 1) {
        run = c[v] > 0 ? run + 1 : 0
        best = max(best, run)
    }
    return best
}

public func isFiveAlike(_ dice: [Int]) -> Bool {
    guard let first = dice.first else { return false }
    return dice.allSatisfy { $0 == first }
}

/// A trio plus a pair of a different number (five dice).
public func isPairPlusTrio(_ dice: [Int]) -> Bool {
    let c = counts(dice).filter { $0 > 0 }.sorted()
    return c == [2, 3]
}

/// Exactly these numbers, once each (order doesn't matter).
public func isExactly(_ dice: [Int], _ values: [Int]) -> Bool {
    dice.count == values.count && dice.sorted() == values.sorted()
}

/// The highest number with at least n of a kind, or 0.
public func topKind(_ dice: [Int], _ n: Int) -> Int {
    let c = counts(dice)
    for v in stride(from: 6, through: 1, by: -1) where c[v] >= n { return v }
    return 0
}

/// Numbers with at least n of a kind, highest first.
public func kinds(_ dice: [Int], _ n: Int) -> [Int] {
    let c = counts(dice)
    return stride(from: 6, through: 1, by: -1).filter { c[$0] >= n }
}

/// The dice include every number from `from` to `to`.
public func hasRun(_ dice: [Int], _ from: Int, _ to: Int) -> Bool {
    let c = counts(dice)
    return (from...to).allSatisfy { c[$0] > 0 }
}

// MARK: - Random numbers

/// A source of numbers in [0, 1), like the `rand` functions in engine.js.
/// A class so a game and its copies can share one stream.
public final class RandomSource: @unchecked Sendable {
    private let next: () -> Double
    public init(_ next: @escaping () -> Double) { self.next = next }
    public func callAsFunction() -> Double { next() }

    /// Fair random numbers for real games.
    public static func fair() -> RandomSource {
        RandomSource {
            var g = SystemRandomNumberGenerator()
            return Double(UInt32.random(in: 0...UInt32.max, using: &g)) / 4_294_967_296
        }
    }

    /// The same small seeded generator as engine.js (mulberry32), so a seed
    /// gives the same dice here and in the JavaScript tests.
    public static func seeded(_ seed: UInt32) -> RandomSource {
        var a = seed
        return RandomSource {
            a = a &+ 0x6D2B_79F5
            var t = a
            t = (t ^ (t >> 15)) &* (t | 1)
            t ^= t &+ ((t ^ (t >> 7)) &* (t | 61))
            return Double(t ^ (t >> 14)) / 4_294_967_296
        }
    }
}

public func rollDie(_ rand: RandomSource, faces: Int = 6) -> Int {
    1 + Int((rand() * Double(faces)).rounded(.down))
}

/// Milliseconds since 1970, like Date.now() in JavaScript.
public func nowMs() -> Int { Int((Date().timeIntervalSince1970 * 1000).rounded()) }
