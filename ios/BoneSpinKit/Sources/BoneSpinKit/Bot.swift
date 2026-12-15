import Foundation

// BoneSpin bots, ported from public/bot.js.
//
// Hard: for the current card, values every possible final hand (best open
// box, measured against what that box usually earns), then works back over
// the rolls left to find which dice to keep. Normal: the same, with noise.
// Easy: chases its most common number.
//
// Number dice are tracked as sorted hands (252 for five dice). Rainbow's dice
// also have colors, so there each die is tracked on its own (7,776 hands).
//
// When bot.js changes, change this file too. The arithmetic follows the
// JavaScript step by step so both pick the same moves (BotTests checks this).

/// A bot's next step.
public enum BotStep: Equatable, Sendable {
    /// Keep these dice (then the power die, if any) and roll the rest.
    case roll(keep: [Bool])
    case call(String)
    /// Score in this cell. `gap`: how close the runner-up was (bots think longer on close calls).
    case fill(String, gap: Double)
}

public enum Bot {
    // MARK: Hands as sorted multisets

    final class Table {
        let hands: [[Int]]
        let handIndex: [String: Int]
        let handProb: [Double]
        let keeps: [[Int]]
        let trans: [[(Int, Double)]]
        let subKeeps: [[Int]]

        init(n: Int, faces: Int) {
            hands = multisets(n, faces)
            var hi: [String: Int] = [:]
            for (i, h) in hands.enumerated() { hi[key(h)] = i }
            handIndex = hi
            handProb = hands.map { probOf($0, faces) }
            var keeps: [[Int]] = []
            for k in 0...n { keeps += multisets(k, faces) }
            self.keeps = keeps
            let outcomes = (0...n).map { k in multisets(k, faces).map { ($0, probOf($0, faces)) } }
            trans = keeps.map { kp in outcomes[n - kp.count].map { o, p in (hi[key((kp + o).sorted())]!, p) } }
            var ki: [String: Int] = [:]
            for (i, k) in keeps.enumerated() { ki[key(k)] = i }
            subKeeps = hands.map { h in
                let c = counts(h, faces: faces)
                var found: [Int] = []
                func walk(_ v: Int, _ acc: [Int]) {
                    if v > faces { found.append(ki[key(acc)]!); return }
                    for m in 0...c[v] { walk(v + 1, m > 0 ? acc + [Int](repeating: v, count: m) : acc) }
                }
                walk(1, [])
                return found
            }
        }
    }

    static func multisets(_ n: Int, _ faces: Int, _ minV: Int = 1) -> [[Int]] {
        if n == 0 { return [[]] }
        var out: [[Int]] = []
        if minV > faces { return out }
        for v in minV...faces { for rest in multisets(n - 1, faces, v) { out.append([v] + rest) } }
        return out
    }

    static func key(_ a: [Int]) -> String { a.map(String.init).joined() }

    static func fact(_ n: Int) -> Double { var f = 1.0; if n >= 2 { for i in 2...n { f *= Double(i) } }; return f }

    /// Probability of rolling exactly this multiset with fair dice.
    static func probOf(_ ms: [Int], _ faces: Int) -> Double {
        let c = counts(ms, faces: faces)
        var ways = fact(ms.count)
        for n in c { ways /= fact(n) }
        return ways / pow(Double(faces), Double(ms.count))
    }

    private static let lock = NSLock()
    private static var tables: [String: Table] = [:]

    static func tableFor(_ n: Int, _ faces: Int) -> Table {
        let id = "\(n):\(faces)"
        lock.lock(); defer { lock.unlock() }
        if let t = tables[id] { return t }
        let t = Table(n: n, faces: faces)
        tables[id] = t
        return t
    }

    /// e[keep] = the average of V over the dice rolled after that keep.
    static func keepAverages(_ t: Table, _ V: [Double]) -> [Double] {
        t.trans.map { tr in var s = 0.0; for (h, pr) in tr { s += pr * V[h] }; return s }
    }

    /// Expected value over `rolls` rolls when a hand is worth stop[h] (keep the best dice each time).
    static func lookAhead(_ t: Table, _ stop: [Double], _ rolls: Int) -> Double {
        var V = stop
        if rolls > 1 {
            for _ in 1..<rolls {
                let e = keepAverages(t, V)
                V = t.hands.indices.map { h in var m = stop[h]; for k in t.subKeeps[h] where e[k] > m { m = e[k] }; return m }
            }
        }
        var a = 0.0
        for h in t.hands.indices { a += t.handProb[h] * V[h] }
        return a
    }

    // MARK: Hands as each die on its own (Rainbow)

    final class OrderedTable {
        let n: Int
        let size: Int
        let pow6: [Int]
        let dice: [[Int]]
        init(n: Int) {
            self.n = n
            var p: [Int] = []
            var x = 1
            for _ in 0..<n { p.append(x); x *= 6 }
            size = x
            pow6 = p
            dice = (0..<x).map { s in p.map { 1 + (s / $0) % 6 } }
        }
        func index(_ d: [Int]) -> Int { var a = 0; for (i, v) in d.enumerated() { a += (v - 1) * pow6[i] }; return a }
    }

    private static var orderedTables: [Int: OrderedTable] = [:]

    static func orderedTableFor(_ n: Int) -> OrderedTable {
        lock.lock(); defer { lock.unlock() }
        if let t = orderedTables[n] { return t }
        let t = OrderedTable(n: n)
        orderedTables[n] = t
        return t
    }

    /// A[mask][s]: the average of V over every way of rerolling the dice in mask.
    static func rerollAverages(_ t: OrderedTable, _ V: [Double]) -> [[Double]] {
        var A: [[Double]] = [V]
        for m in 1..<(1 << t.n) {
            let d = (m & -m).trailingZeroBitCount             // lowest die in the mask
            let prev = A[m & (m - 1)], p = t.pow6[d]
            var out = [Double](repeating: 0, count: t.size)
            for s in 0..<t.size {
                let base = s - ((s / p) % 6) * p
                var a = 0.0
                for v in 0..<6 { a += prev[base + v * p] }
                out[s] = a / 6
            }
            A.append(out)
        }
        return A
    }

    /// V[r][s]: a hand's value with r rolls left, keeping the best dice each time.
    static func orderedLevels(_ t: OrderedTable, _ stop: [Double], _ rolls: Int) -> [[Double]] {
        var V: [[Double]] = [stop]
        if rolls >= 1 {
            for r in 1...rolls {
                let A = rerollAverages(t, V[r - 1])
                var out = [Double](repeating: 0, count: t.size)
                for s in 0..<t.size {
                    var m = stop[s]
                    for k in 1..<A.count where A[k][s] > m { m = A[k][s] }
                    out[s] = m
                }
                V.append(out)
            }
        }
        return V
    }

    // MARK: Hooligan's called numbers

    /// Chance that exactly k of n dice show a given face.
    static func binom(_ n: Int, _ k: Int) -> Double {
        (fact(n) / (fact(k) * fact(n - k))) * pow(1.0 / 6, Double(k)) * pow(5.0 / 6, Double(n - k))
    }

    private static var hooliganMemo: [String: Double] = [:]
    private static let memoLock = NSLock()

    /// Expected score of a called number with k dice set aside and r rolls left.
    /// Five set aside with a roll to spare score at once, and all five roll again.
    static func hooliganValue(_ face: Int, _ k: Int, _ r: Int, _ n: Int = 5) -> Double {
        if k == n && r > 0 { return Double(face * n) + rollAll(face, r, n) }
        if r == 0 { return Double(face * k) }
        let id = "\(face):\(k):\(r):\(n)"
        memoLock.lock()
        let hit = hooliganMemo[id]
        memoLock.unlock()
        if let hit { return hit }
        let free = n - k
        var v = 0.0
        for m in 0...free { v += binom(free, m) * hooliganValue(face, k + m, r - 1, n) }
        memoLock.lock()
        hooliganMemo[id] = v
        memoLock.unlock()
        return v
    }

    /// All n dice rolled with r rolls left.
    static func rollAll(_ face: Int, _ r: Int, _ n: Int) -> Double {
        var v = 0.0
        for m in 0...n { v += binom(n, m) * hooliganValue(face, m, r - 1, n) }
        return v
    }

    // MARK: What a box usually earns

    private static var expects: [String: Double] = [:]
    private static let expectLock = NSLock()

    static func settingsKey(_ s: Settings) -> String { s.keys.sorted().map { "\($0)=\(s[$0]!)" }.joined(separator: ",") }

    /// A box's hand-tuned `expect`, or what a whole turn spent chasing it would
    /// score on average (times the mode's usual multiplier).
    public static func expectOf(_ mode: Mode, _ settings: Settings, _ box: Box) -> Double {
        if let e = box.expect { return e }
        let id = "\(mode.id)|\(mode.dice)|\(settingsKey(settings))|\(box.id)"
        expectLock.lock()
        let hit = expects[id]
        expectLock.unlock()
        if let hit { return hit }
        func ctx(_ colors: [String]?) -> ScoreContext {
            var c = ScoreContext()
            c.settings = settings; c.rollNumber = 2; c.colors = colors
            return c
        }
        var e: Double
        if mode.call == .any, let face = box.face {
            e = 0                                         // Hooligan: weigh each count on the first roll
            for k in 0...mode.dice { e += binom(mode.dice, k) * hooliganValue(face, k, mode.rolls - 1, mode.dice) }
        } else if mode.ordered, let fc = mode.faceColor {
            let t = orderedTableFor(mode.dice)
            let stop = t.dice.map { d in Double(box.score(d, ctx(d.enumerated().map { fc($0.element, $0.offset) }))) }
            let V = orderedLevels(t, stop, mode.rolls - 1)
            var a = 0.0
            for v in V[mode.rolls - 1] { a += v }
            e = a / Double(t.size)
        } else {
            let t = tableFor(mode.dice, mode.faces)
            let c = ctx(nil)
            let score: ([Int]) -> Double = { h in
                if mode.bestFive && h.count > 5 {
                    let vals = h.indices.map { skip -> Int in var f = h; f.remove(at: skip); return box.score(f, c) }
                    return Double(box.bestLow ? vals.min()! : vals.max()!)
                }
                return Double(box.score(h, c))
            }
            e = lookAhead(t, t.hands.map(score), mode.rolls)
        }
        e *= mode.expectScale
        expectLock.lock()
        expects[id] = e
        expectLock.unlock()
        return e
    }

    // MARK: Valuing a final hand

    struct Value { var id: String; var score: Int; var value: Double }

    /// The values of every allowed cell for these dice.
    static func cellValues(_ g: Game, _ dice: [Int], _ turn: TurnInfo, _ colTotals: [Totals.ColumnTotal]) -> [Value] {
        let mode = g.mode
        let p = g.current
        let cols = mode.columns
        let ncols = cols.count
        let ub = mode.upperBonus, cb = mode.colorBonus
        let thr = ub?.target ?? 0
        let bonusV = ub?.firstBonus ?? 0
        let opts = Game.options(cells: g.cells, card: p.card, dice: dice, mode: mode, settings: g.s.settings, turn: turn)
        var out: [Value] = []
        for o in opts where o.allowed {
            let box = o.cell.box
            let ci = o.cell.col
            let mult = Double(cols[ci].mult)
            // Middle boxes (Yamb's Max and Min) count only through botExtra.
            let base = box.section == .middle ? 0 : Double(o.score) - expectOf(mode, g.s.settings, box)
            var v = mult * (base + Double(o.extra))
            if let be = box.botExtra { v += be(o.score) { p.value(cellId($0, col: ci, ncols: ncols)) } }
            if ub != nil && box.section == .upper {
                let upperNow = colTotals[ci].upper
                if upperNow < thr {
                    let pace = ((Double(box.face ?? 0) == 0 ? 3.5 : Double(box.face!)) * Double(thr)) / 21 * mode.expectScale
                    v += mult * (Double(o.score) - pace) * 0.5                       // ahead of or behind the bonus pace
                    if upperNow + o.score >= thr { v += mult * Double(bonusV) * 0.9 } // this box earns the bonus
                }
            }
            if let cb, box.section == .color {
                let colorNow = colTotals[ci].color
                if colorNow < cb.target {
                    v += (Double(o.score) - Double(cb.target) / 5) * 0.5
                    if colorNow + o.score >= cb.target { v += Double(cb.firstBonus) * 0.9 }
                }
            }
            if mode.bank != nil, let saved = turn.saved { v += mode.bankValue * Double(saved(o.score, box)) }
            if box.instantWin && turn.served && isFiveAlike(dice) && o.score > 0 { v += 10000 }
            out.append(Value(id: o.id, score: o.score, value: v))
        }
        return out
    }

    /// Rolls saved if the turn ends with `r` rolls still available.
    static func savedRolls(_ g: Game, _ r: Int) -> (Int, Box) -> Int {
        let avail = g.rollsAvailable
        let normalLeft = max(0, g.s.rollsLeft - (avail - r))   // this turn's own rolls are used first
        let bankedLeft = r - normalLeft
        let bank = g.mode.bank
        return { score, box in bank == .always || (bank == .combo && box.banks && score > 0) ? r : bankedLeft }
    }

    static func gauss(_ rand: RandomSource) -> Double {
        let u = rand()
        return (-2 * log(u == 0 ? 1e-9 : u)).squareRoot() * cos(2 * Double.pi * rand())
    }

    /// The turn as it would look with r rolls still available.
    static func turnAt(_ g: Game, _ r: Int, _ called: String?) -> TurnInfo {
        let total = g.s.rollsUsed + g.rollsAvailable
        var t = g.turnInfo
        t.served = total - r == 1
        t.rollNumber = total - r
        t.called = called
        t.saved = savedRolls(g, r)
        return t
    }

    /// Best cell for the current dice, plus how close the runner-up is.
    public static func chooseBox(_ g: Game, rand: RandomSource = .fair(), noise: Double = 0) -> (box: String, gap: Double) {
        let tot = g.totals(g.current).columns
        var vals = cellValues(g, g.s.dice, turnAt(g, g.rollsAvailable, g.s.called), tot)
            .map { ($0.id, $0.value + (noise != 0 ? gauss(rand) * noise : 0)) }
        vals = stableSorted(vals) { $0.1 > $1.1 }
        return (vals[0].0, vals.count > 1 ? vals[0].1 - vals[1].1 : 99)
    }

    // MARK: Plans: hand values for each number of rolls left

    final class Plan {
        let t: Table
        let stops: [[Double]]
        let E: [[Double]?]
        init(t: Table, stops: [[Double]], E: [[Double]?]) { self.t = t; self.stops = stops; self.E = E }
    }

    final class OrderedPlan {
        let t: OrderedTable
        let stop: [Double]
        let V: [[Double]]
        init(t: OrderedTable, stop: [Double], V: [[Double]]) { self.t = t; self.stop = stop; self.V = V }
    }

    private static var cache: [String: AnyObject] = [:]
    private static let cacheLock = NSLock()

    private static func remembered(_ id: String) -> AnyObject? {
        cacheLock.lock(); defer { cacheLock.unlock() }
        return cache[id]
    }

    private static func remember(_ id: String, _ value: AnyObject) {
        cacheLock.lock(); defer { cacheLock.unlock() }
        if cache.count > 40 { cache.removeAll() }
        cache[id] = value
    }

    static func planId(_ g: Game, _ called: String?) -> String {
        let p = g.current
        let card = g.cells.map { p.value($0.id).map(String.init) ?? "-" }.joined(separator: ",")
        return [g.s.modeId, settingsKey(g.s.settings), String(g.s.turn), card, p.extra.map(String.init).joined(separator: ","),
                String(p.banked), String(g.s.rollsLeft), String(g.s.rollsUsed + g.rollsAvailable), called ?? "",
                g.s.power.map { String($0.face) } ?? ""].joined(separator: "|")
    }

    /// Sorted-hand plan: stops[r][h] and E[r][keep] for this card.
    static func plan(_ g: Game, _ called: String?) -> Plan {
        let id = "m|" + planId(g, called)
        if let p = remembered(id) as? Plan { return p }
        let mode = g.mode
        let avail = g.rollsAvailable
        let t = tableFor(mode.dice, mode.faces)
        let tot = g.totals(g.current).columns
        var stops: [[Double]] = []
        var E: [[Double]?] = [nil]
        let sameEachRoll = !mode.rollDependent && mode.bank == nil && mode.call == nil
        for r in 0...avail {
            if sameEachRoll && r > 0 { stops.append(stops[0]); continue }
            let turn = turnAt(g, r, called)
            stops.append(t.hands.map { h in
                var m = -Double.infinity
                for b in cellValues(g, h, turn, tot) where b.value > m { m = b.value }
                return m
            })
        }
        var V = stops[0]
        if avail >= 1 {
            for r in 1...avail {
                let e = keepAverages(t, V)
                E.append(e)
                V = t.hands.indices.map { h in var m = stops[r][h]; for k in t.subKeeps[h] where e[k] > m { m = e[k] }; return m }
            }
        }
        let p = Plan(t: t, stops: stops, E: E)
        remember(id, p)
        return p
    }

    /// Value of the current dice with every roll still available, under a plan.
    static func handValue(_ g: Game, _ pl: Plan) -> Double {
        let avail = g.rollsAvailable
        let h = pl.t.handIndex[key(g.s.dice.sorted())]!
        var v = pl.stops[avail][h]
        if avail > 0, let e = pl.E[avail] { for k in pl.t.subKeeps[h] where e[k] > v { v = e[k] } }
        return v
    }

    /// Each-die plan (Rainbow): stop[s] and V[r][s].
    static func orderedPlan(_ g: Game) -> OrderedPlan {
        let id = "o|" + planId(g, g.s.called)
        if let p = remembered(id) as? OrderedPlan { return p }
        let avail = g.rollsAvailable
        let t = orderedTableFor(g.mode.dice)
        let turn = turnAt(g, 0, g.s.called)
        let tot = g.totals(g.current).columns
        let stop = t.dice.map { d in
            var m = -Double.infinity
            for b in cellValues(g, d, turn, tot) where b.value > m { m = b.value }
            return m
        }
        let p = OrderedPlan(t: t, stop: stop, V: orderedLevels(t, stop, max(0, avail - 1)))
        remember(id, p)
        return p
    }

    // MARK: The bot's next step

    /// The bot's next step for the current player. skill: "easy", "normal" or "hard".
    public static func step(_ g: Game, skill: String = "hard", rand: RandomSource = .fair()) -> BotStep {
        let mode = g.mode
        let noise = skill == "normal" ? 4.0 : 0
        if g.s.secondFill { let c = chooseBox(g, rand: rand, noise: noise); return .fill(c.box, gap: c.gap) }
        if g.s.rollsUsed == 0 { return .roll(keep: withPower(g, [Bool](repeating: false, count: mode.dice))) }
        let calls = g.callable
        if !calls.isEmpty {
            let c = skill == "easy" ? easyCall(g, calls) : bestCall(g, calls, rand, noise)
            if let c { return .call(c) }
        }
        let avail = g.rollsAvailable
        // Hooligan, called number: the set-aside dice stay; roll the rest while you can.
        if mode.call == .any, let called = g.s.called, g.cell(called)?.box.face != nil {
            return avail > 0 ? .roll(keep: g.s.held) : .fill(called, gap: 99)
        }
        if skill == "easy" { return easyStep(g, rand) }
        if avail > 0 {
            let keep = mode.ordered ? orderedKeep(g, rand, noise) : sortedKeep(g, rand, noise)
            if let keep { return .roll(keep: withPower(g, keep)) }
        }
        let c = chooseBox(g, rand: rand, noise: noise)
        return .fill(c.box, gap: c.gap)
    }

    /// Which dice to keep (sorted hands), or nil to stop and score.
    static func sortedKeep(_ g: Game, _ rand: RandomSource, _ noise: Double) -> [Bool]? {
        let avail = g.rollsAvailable
        let pl = plan(g, g.s.called)
        let t = pl.t
        let h = t.handIndex[key(g.s.dice.sorted())]!
        let e = pl.E[avail]!
        var bestV = pl.stops[avail][h] + (noise != 0 ? gauss(rand) * noise : 0)
        var bestKeep: [Int]? = nil
        for k in t.subKeeps[h] {
            let v = e[k] + (noise != 0 ? gauss(rand) * noise : 0)
            if v > bestV { bestV = v; bestKeep = t.keeps[k] }
        }
        // Keeping every die means rolling nothing, which is the same as stopping.
        guard let keep = bestKeep, keep.count < g.mode.dice else { return nil }
        return keepMask(g.s.dice, keep, g.s.held, g.mode.faces)
    }

    /// Which dice to keep when each die counts on its own (Rainbow), or nil.
    static func orderedKeep(_ g: Game, _ rand: RandomSource, _ noise: Double) -> [Bool]? {
        let avail = g.rollsAvailable
        let pl = orderedPlan(g)
        let t = pl.t
        let prev = pl.V[avail - 1]
        let s0 = t.index(g.s.dice)
        var bestV = pl.stop[s0] + (noise != 0 ? gauss(rand) * noise : 0)
        var bestMask = 0
        for m in 1..<(1 << t.n) {
            let free = (0..<t.n).filter { m & (1 << $0) != 0 }
            var base = s0
            for d in free { base -= (g.s.dice[d] - 1) * t.pow6[d] }
            var combos = 1
            for _ in free { combos *= 6 }
            var a = 0.0
            for c in 0..<combos {
                var s = base, x = c
                for d in free { s += (x % 6) * t.pow6[d]; x /= 6 }
                a += prev[s]
            }
            let v = a / Double(combos) + (noise != 0 ? gauss(rand) * noise : 0)
            if v > bestV { bestV = v; bestMask = m }
        }
        if bestMask == 0 { return nil }
        return (0..<g.s.dice.count).map { bestMask & (1 << $0) == 0 }
    }

    /// Add the power die's keep: hold the good faces (×3, Double, Power), reroll the rest.
    static func withPower(_ g: Game, _ keep: [Bool]) -> [Bool] {
        guard let p = g.s.power else { return keep }
        return keep + [p.locked || p.face == 3 || p.face == 4 || p.face == 6]
    }

    /// Hard and Normal: call the box worth the most from these dice.
    static func bestCall(_ g: Game, _ calls: [String], _ rand: RandomSource, _ noise: Double) -> String? {
        let mode = g.mode
        let avail = g.rollsAvailable
        let jitter = { noise != 0 ? gauss(rand) * noise : 0 }
        func value(_ id: String) -> Double {
            let cell = g.cell(id)!
            if mode.call == .any, let face = cell.box.face {
                let k = g.s.dice.filter { $0 == face }.count
                return hooliganValue(face, k, avail, mode.dice) - expectOf(mode, g.s.settings, cell.box)
            }
            return handValue(g, plan(g, id))
        }
        // Yamb: weigh in full only the four calls these dice look best for.
        var shortlist = calls
        if mode.call != .any && calls.count > 4 {
            var t = g.turnInfo
            t.called = nil
            let now = Game.options(cells: g.cells, card: g.current.card, dice: g.s.dice, mode: mode, settings: g.s.settings, turn: t)
            func quick(_ id: String) -> Double {
                let o = now.first { $0.id == id }!
                return Double(o.score) - expectOf(mode, g.s.settings, o.cell.box)
            }
            shortlist = Array(stableSorted(calls) { quick($0) > quick($1) }.prefix(4))
        }
        var bestV = -Double.infinity
        var bestId: String? = nil
        for id in shortlist {
            let v = value(id) + jitter()
            if v > bestV { bestV = v; bestId = id }
        }
        if mode.call == .any || g.mustCall { return bestId }
        // Yamb: call only when it beats playing on in the other columns.
        let free = handValue(g, plan(g, nil)) + jitter()
        return bestV > free ? bestId : nil
    }

    /// Easy: Hooligan calls its most common number; Yamb calls only when it must.
    static func easyCall(_ g: Game, _ calls: [String]) -> String? {
        let mode = g.mode
        if mode.call != .any && !g.mustCall { return nil }
        var t = g.turnInfo
        t.called = nil
        var opts = Game.options(cells: g.cells, card: g.current.card, dice: g.s.dice, mode: mode, settings: g.s.settings, turn: t)
            .filter { calls.contains($0.id) }
        if mode.call == .any {
            let c = counts(g.s.dice, faces: mode.faces)
            let numbers = stableSorted(opts.filter { $0.cell.box.face != nil }) { a, b in
                let fa = a.cell.box.face!, fb = b.cell.box.face!
                return c[fa] != c[fb] ? c[fa] > c[fb] : fa > fb
            }
            if let n = numbers.first { return n.id }
        }
        opts = stableSorted(opts) { $0.score > $1.score }
        return opts.first?.id ?? calls[0]
    }

    static func easyStep(_ g: Game, _ rand: RandomSource) -> BotStep {
        let mode = g.mode
        let c = counts(g.s.dice, faces: mode.faces)
        var face = 1
        for v in 1...mode.faces where c[v] >= c[face] { face = v }
        if g.rollsAvailable > 0 && c[face] < mode.dice {
            return .roll(keep: withPower(g, g.s.dice.indices.map { g.s.dice[$0] == face || g.s.locked[$0] }))
        }
        // Highest raw score; if everything scores zero, give up the box worth least.
        let opts = g.options.filter(\.allowed).map { ($0, expectOf(mode, g.s.settings, $0.cell.box), rand()) }
        let sorted = opts.sorted { a, b in
            if a.0.score != b.0.score { return a.0.score > b.0.score }
            if a.1 != b.1 { return a.1 < b.1 }
            return a.2 < b.2
        }
        return .fill(sorted[0].0.id, gap: 99)
    }

    /// Which dice to keep so their values match `keep` (a multiset), preferring
    /// dice already held so the bot taps as few dice as it can.
    static func keepMask(_ dice: [Int], _ keep: [Int], _ held: [Bool], _ faces: Int) -> [Bool] {
        var want = counts(keep, faces: faces)
        var mask = [Bool](repeating: false, count: dice.count)
        let order = stableSorted(Array(dice.indices)) { held[$0] && !held[$1] }
        for i in order where want[dice[i]] > 0 { want[dice[i]] -= 1; mask[i] = true }
        return mask
    }
}
