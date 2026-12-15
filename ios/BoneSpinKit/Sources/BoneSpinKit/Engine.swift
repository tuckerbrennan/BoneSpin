import Foundation

// The BoneSpin rules engine, ported from public/engine.js. It knows how to
// roll, keep, call, score and end a game for any mode. The state (GameState)
// is the same JSON as exportGame() on the website and the server's "game"
// messages, so a game can be saved, sent and checked with either engine.
//
// When engine.js changes, change this file too: the server checks every
// online move with the JavaScript version.

public struct BotInfo: Codable, Equatable, Sendable {
    public var skill: String
    public init(skill: String) { self.skill = skill }
}

public struct PlayerState: Codable, Equatable, Sendable {
    public var id: String
    public var name: String
    public var bot: BotInfo?
    /// Cell id -> score, nil while open.
    public var card: [String: Int?]
    /// Extra five-alike bonuses, per column.
    public var extra: [Int]
    /// Saved rolls (Big Six, Golden Fifty).
    public var banked: Int
    /// Online: the player left; their turns are played for them.
    public var left: Bool?

    public func value(_ cell: String) -> Int? { card[cell] ?? nil }

    enum CodingKeys: String, CodingKey { case id, name, bot, card, extra, banked, left }

    public init(id: String, name: String, bot: BotInfo?, card: [String: Int?], extra: [Int], banked: Int) {
        self.id = id; self.name = name; self.bot = bot; self.card = card; self.extra = extra; self.banked = banked
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        name = try c.decode(String.self, forKey: .name)
        bot = try c.decodeIfPresent(BotInfo.self, forKey: .bot)
        card = try c.decode([String: Int?].self, forKey: .card)
        extra = try c.decode([Int].self, forKey: .extra)
        banked = try c.decodeIfPresent(Int.self, forKey: .banked) ?? 0
        left = try c.decodeIfPresent(Bool.self, forKey: .left)
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(id, forKey: .id)
        try c.encode(name, forKey: .name)
        try c.encode(bot, forKey: .bot)   // null, as on the website
        // Open cells are written as null, as on the website.
        var cardC = c.nestedContainer(keyedBy: AnyKey.self, forKey: .card)
        for (k, v) in card {
            if let v { try cardC.encode(v, forKey: AnyKey(k)) } else { try cardC.encodeNil(forKey: AnyKey(k)) }
        }
        try c.encode(extra, forKey: .extra)
        try c.encode(banked, forKey: .banked)
        try c.encodeIfPresent(left, forKey: .left)
    }
}

struct AnyKey: CodingKey {
    var stringValue: String
    var intValue: Int? { nil }
    init(_ s: String) { stringValue = s }
    init?(stringValue: String) { self.stringValue = stringValue }
    init?(intValue: Int) { nil }
}

public struct PowerState: Codable, Equatable, Sendable {
    public var face: Int
    public var held: Bool
    public var locked: Bool
    public var granted: Bool
    public static let fresh = PowerState(face: 0, held: false, locked: false, granted: false)
}

/// A game as plain data: exportGame() on the website.
public struct GameState: Codable, Equatable, Sendable {
    public var modeId: String
    public var settings: Settings
    public var players: [PlayerState]
    /// Index of the player whose turn it is.
    public var turn: Int
    public var round: Int
    /// 0 = not rolled yet this turn.
    public var dice: [Int]
    public var held: [Bool]
    /// Set aside for a call (Hooligan).
    public var locked: [Bool]
    /// This turn's own rolls; saved rolls are on the player.
    public var rollsLeft: Int
    public var rollsUsed: Int
    /// The cell called this turn (Yamb's Called column, Hooligan).
    public var called: String?
    /// Points already made on a Hooligan call (five matches, then roll again).
    public var tally: Int
    /// The dice showing were already added to the tally.
    public var tallied: Bool
    public var power: PowerState?
    /// Power Up's Double: a second box for the same dice.
    public var secondFill: Bool
    /// "playing" or "over".
    public var status: String
    /// Index of an instant winner (served Generala).
    public var winner: Int?
    /// Bumps on every change.
    public var seq: Int

    enum CodingKeys: String, CodingKey {
        case modeId, settings, players, turn, round, dice, held, locked, rollsLeft, rollsUsed, called, tally, tallied,
             power, secondFill, status, winner, seq
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        modeId = try c.decode(String.self, forKey: .modeId)
        // Setting values are strings; be forgiving if a number slips in.
        if let s = try? c.decode([String: String].self, forKey: .settings) { settings = s }
        else {
            let raw = try c.decode([String: Double].self, forKey: .settings)
            settings = raw.mapValues { $0 == $0.rounded() ? String(Int($0)) : String($0) }
        }
        players = try c.decode([PlayerState].self, forKey: .players)
        turn = try c.decode(Int.self, forKey: .turn)
        round = try c.decode(Int.self, forKey: .round)
        dice = try c.decode([Int].self, forKey: .dice)
        held = try c.decode([Bool].self, forKey: .held)
        locked = try c.decodeIfPresent([Bool].self, forKey: .locked) ?? [Bool](repeating: false, count: dice.count)
        rollsLeft = try c.decode(Int.self, forKey: .rollsLeft)
        rollsUsed = try c.decode(Int.self, forKey: .rollsUsed)
        called = try c.decodeIfPresent(String.self, forKey: .called)
        tally = try c.decodeIfPresent(Int.self, forKey: .tally) ?? 0
        tallied = try c.decodeIfPresent(Bool.self, forKey: .tallied) ?? false
        power = try c.decodeIfPresent(PowerState.self, forKey: .power)
        secondFill = try c.decodeIfPresent(Bool.self, forKey: .secondFill) ?? false
        status = try c.decode(String.self, forKey: .status)
        winner = try c.decodeIfPresent(Int.self, forKey: .winner)
        seq = try c.decodeIfPresent(Int.self, forKey: .seq) ?? 0
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(modeId, forKey: .modeId)
        try c.encode(settings, forKey: .settings)
        try c.encode(players, forKey: .players)
        try c.encode(turn, forKey: .turn)
        try c.encode(round, forKey: .round)
        try c.encode(dice, forKey: .dice)
        try c.encode(held, forKey: .held)
        try c.encode(locked, forKey: .locked)
        try c.encode(rollsLeft, forKey: .rollsLeft)
        try c.encode(rollsUsed, forKey: .rollsUsed)
        try c.encode(called, forKey: .called)
        try c.encode(tally, forKey: .tally)
        try c.encode(tallied, forKey: .tallied)
        try c.encode(power, forKey: .power)
        try c.encode(secondFill, forKey: .secondFill)
        try c.encode(status, forKey: .status)
        try c.encode(winner, forKey: .winner)
        try c.encode(seq, forKey: .seq)
    }

    init(modeId: String, settings: Settings, players: [PlayerState], dice: Int, rolls: Int, power: Bool) {
        self.modeId = modeId; self.settings = settings; self.players = players
        turn = 0; round = 1
        self.dice = [Int](repeating: 0, count: dice)
        held = [Bool](repeating: false, count: dice)
        locked = held
        rollsLeft = rolls; rollsUsed = 0
        called = nil; tally = 0; tallied = false
        self.power = power ? .fresh : nil
        secondFill = false; status = "playing"; winner = nil; seq = 0
    }
}

/// What a move did, or why it couldn't be made.
public struct MoveResult: Equatable, Sendable {
    public var ok: Bool
    public var error: String?
    /// roll: which dice rolled (then the power die, if any).
    public var rolled: [Bool]? = nil
    /// fill: what it scored.
    public var score: Int? = nil
    public var extra: Int? = nil
    public var instantWin = false
    /// Power Up's Double: pick a second box.
    public var second = false

    public static let done = MoveResult(ok: true, error: nil)
    public static func fail(_ e: String) -> MoveResult { MoveResult(ok: false, error: e) }
}

/// What scoring needs to know about this turn (turnOf in engine.js).
public struct TurnInfo {
    public var served = false
    public var rollNumber = 0
    public var called: String? = nil
    public var tally = 0
    public var tallied = false
    public var mult = 1
    /// Bots: rolls saved if the turn ends now with this score in this box.
    public var saved: ((Int, Box) -> Int)? = nil
    public init() {}
}

/// An open cell and what the dice would score there.
public struct Option {
    public var id: String
    public var cell: Cell
    public var score: Int
    public var extra: Int
    /// False when a rule forbids the cell this turn; `why` says which.
    public var allowed: Bool
    public var why: String
}

/// One finished fill.
public struct LogEntry: Equatable, Sendable {
    public var player: Int
    public var dice: [Int]
    public var cell: String
    public var score: Int
    public var extra: Int
    public var served: Bool
}

/// A game in progress: the state, its mode (resolved for its settings) and the dice.
public struct Game {
    public let mode: Mode
    public let cells: [Cell]
    public var s: GameState
    public var log: [LogEntry] = []
    public var rand: RandomSource

    public struct PlayerSeed: Sendable {
        public var id: String
        public var name: String
        public var bot: BotInfo?
        public init(id: String, name: String, bot: BotInfo? = nil) { self.id = id; self.name = name; self.bot = bot }
    }

    /// A new game. `mode` is the base mode; it's resolved for the settings here.
    public init(mode base: Mode, players: [PlayerSeed], settings: Settings = [:], rand: RandomSource = .fair()) {
        precondition(!players.isEmpty, "A game needs at least one player")
        let s = base.resolveSettings(settings)
        let mode = base.resolved(s)
        self.mode = mode
        cells = mode.cellsOf(s)
        let ncols = mode.columns.count
        let card = Dictionary(uniqueKeysWithValues: cells.map { ($0.id, Int?.none) })
        let ps = players.map { PlayerState(id: $0.id, name: $0.name, bot: $0.bot, card: card,
                                           extra: [Int](repeating: 0, count: ncols), banked: 0) }
        self.s = GameState(modeId: mode.id, settings: s, players: ps, dice: mode.dice, rolls: mode.rolls, power: mode.powerDie)
        self.rand = rand
    }

    public enum ImportError: Error { case unknownMode, mismatch }

    /// The game back from its state (importGame). Throws if it doesn't fit its mode.
    public init(state: GameState, rand: RandomSource = .fair()) throws {
        guard let base = Modes.make(state.modeId) else { throw ImportError.unknownMode }
        let mode = base.resolved(state.settings)
        let cells = mode.cellsOf(state.settings)
        guard state.dice.count == mode.dice, !state.players.isEmpty else { throw ImportError.mismatch }
        for p in state.players {
            guard p.card.count == cells.count, cells.allSatisfy({ p.card.keys.contains($0.id) }) else { throw ImportError.mismatch }
        }
        self.mode = mode
        self.cells = cells
        s = state
        self.rand = rand
    }

    // MARK: - Basics

    public var current: PlayerState { s.players[s.turn] }
    public var hasRolled: Bool { s.rollsUsed > 0 }
    public var isOver: Bool { s.status != "playing" }

    /// Rolls the current player can still make this turn, saved ones included.
    public var rollsAvailable: Int {
        if s.secondFill { return 0 }
        return s.rollsLeft + (mode.bank != nil ? current.banked : 0)
    }

    public var turnInfo: TurnInfo {
        var t = TurnInfo()
        t.served = s.rollsUsed == 1
        t.rollNumber = s.rollsUsed
        t.called = s.called
        t.tally = s.tally
        t.tallied = s.tallied
        t.mult = s.power.map { PowerDie.mult($0.face) } ?? 1
        return t
    }

    public func cell(_ id: String) -> Cell? { cells.first { $0.id == id } }

    // MARK: - Calls

    private var callColumns: [Int] { mode.columns.indices.filter { mode.columns[$0].order == .called } }

    /// True when this turn has to be called before the player can keep dice, roll again or score.
    public var mustCall: Bool {
        if s.called != nil || !hasRolled || isOver { return false }
        if mode.call == .any { return rollsAvailable > 0 }
        let cc = callColumns
        if cc.isEmpty { return false }
        let p = current
        return cells.allSatisfy { cc.contains($0.col) || p.value($0.id) != nil }
    }

    /// Cells the current player may call right now.
    public var callable: [String] {
        if s.called != nil || !hasRolled || s.secondFill || isOver { return [] }
        let p = current
        if mode.call == .any {
            if rollsAvailable <= 0 { return [] }
            return cells.filter { p.value($0.id) == nil }.map(\.id)
        }
        let cc = callColumns
        if cc.isEmpty || s.rollsUsed != 1 { return [] }
        return cells.filter { cc.contains($0.col) && p.value($0.id) == nil }.map(\.id)
    }

    @discardableResult
    public mutating func call(_ id: String) -> MoveResult {
        guard callable.contains(id) else { return .fail("You can't call that box now.") }
        s.called = id
        if mode.call == .any { lockMatches() }
        s.seq += 1
        return .done
    }

    /// Hooligan: dice matching the called number are set aside. Five matches with
    /// rolls to spare score at once, and all five are rolled again.
    private mutating func lockMatches() {
        guard let id = s.called, let face = cell(id)?.box.face, !s.tallied else { return }
        for i in s.dice.indices where s.dice[i] == face { s.locked[i] = true; s.held[i] = true }
        if s.locked.allSatisfy({ $0 }) && rollsAvailable > 0 {
            s.tally += face * mode.dice
            s.tallied = true
            s.locked = s.locked.map { _ in false }
            s.held = s.held.map { _ in false }
        }
    }

    // MARK: - Rolling and keeping

    @discardableResult
    public mutating func roll() -> MoveResult {
        if isOver { return .fail("The game is over.") }
        if s.secondFill { return .fail("Pick your second box.") }
        if rollsAvailable <= 0 { return .fail("No rolls left. Choose a box.") }
        let hooliganOpen = mode.call == .any && s.called == nil && hasRolled
        if mustCall && !hooliganOpen { return .fail("Call a row first.") }
        let first = !hasRolled
        let all = first || hooliganOpen || s.tallied
        let rolled = s.dice.indices.map { all || !s.held[$0] }
        for i in rolled.indices where rolled[i] { s.dice[i] = rollDie(rand, faces: mode.faces) }
        if all { s.held = s.held.map { _ in false }; s.locked = s.locked.map { _ in false } }
        s.tallied = false
        var powerRolled = false
        if var p = s.power {
            powerRolled = first || !p.held
            if powerRolled { p.face = rollDie(rand, faces: 6) }
            s.power = p
        }
        if s.rollsLeft > 0 { s.rollsLeft -= 1 } else { s.players[s.turn].banked -= 1 }
        s.rollsUsed += 1
        if var p = s.power {
            if p.face == 5 { s.rollsLeft = 0; p.held = true; p.locked = true }                         // Freeze
            if p.face == 6 && !p.granted { p.granted = true; s.rollsLeft += 1; p.held = true; p.locked = true } // Power
            s.power = p
        }
        if s.called != nil && mode.call == .any { lockMatches() }
        s.seq += 1
        var r = MoveResult.done
        r.rolled = s.power != nil ? rolled + [powerRolled] : rolled
        return r
    }

    /// Keep or release die i (the power die is index mode.dice). nil toggles.
    @discardableResult
    public mutating func setHeld(_ i: Int, _ value: Bool? = nil) -> MoveResult {
        if isOver { return .fail("The game is over.") }
        if !hasRolled { return .fail("Roll first.") }
        let isPower = s.power != nil && i == mode.dice
        if !isPower && (i < 0 || i >= mode.dice) { return .fail("No such die.") }
        let now = isPower ? s.power!.held : s.held[i]
        let want = value ?? !now
        if want == now { return .done }
        if rollsAvailable <= 0 { return .fail("No rolls left. Choose a box.") }
        if mustCall { return .fail(mode.call == .any ? "Call a box first, or roll all five again." : "Call a row first.") }
        if isPower {
            if s.power!.locked { return .fail("The power die stays put this turn.") }
            s.power!.held = want
        } else {
            if s.locked[i] { return .fail("Dice matching your call stay set aside.") }
            s.held[i] = want
        }
        s.seq += 1
        return .done
    }

    // MARK: - Scoring

    public var options: [Option] {
        Game.options(cells: cells, card: current.card, dice: s.dice, mode: mode, settings: s.settings, turn: turnInfo)
    }

    static func boxScore(_ b: Box, _ dice: [Int], _ ctx: ScoreContext, _ mode: Mode) -> Int {
        if mode.bestFive && dice.count > 5 {
            // "Best" is the highest score, or the lowest for a box like Yamb's Min.
            var best = b.bestLow ? Int.max : Int.min
            for skip in dice.indices {
                var five = dice
                five.remove(at: skip)
                let v = b.score(five, ctx)
                best = b.bestLow ? min(best, v) : max(best, v)
            }
            return best
        }
        return b.score(dice, ctx)
    }

    /// Every open cell for this card and these dice (options() in engine.js).
    public static func options(cells: [Cell], card: [String: Int?], dice: [Int], mode: Mode,
                               settings: Settings, turn: TurnInfo = TurnInfo()) -> [Option] {
        let cols = mode.columns
        let ncols = cols.count
        let filled: (String) -> Int? = { card[$0] ?? nil }
        let fa = mode.fiveAlike
        let fiveAlike = isFiveAlike(dice)
        // Wild five-alike: once every five-alike box on the card is filled.
        let wild = fa != nil && fa!.wild && fiveAlike && cells.allSatisfy { $0.box.id != fa!.box || filled($0.id) != nil }
        let forced = wild && settings["wildRule"] != "free"
        var wildIds: Set<String>? = nil
        if forced {
            let face = dice[0]
            let open = cells.filter { filled($0.id) == nil }
            let numberCells = open.filter { $0.box.face == face && $0.box.section == .upper }
            let lowerCells = open.filter { $0.box.section == .lower }
            wildIds = Set((!numberCells.isEmpty ? numberCells : !lowerCells.isEmpty ? lowerCells : open).map(\.id))
        }
        // Columns filled in a fixed order: only the next open cell may be used.
        var nextInOrder: [Int: String] = [:]
        for (ci, col) in cols.enumerated() where col.order == .down || col.order == .up {
            let inCol = cells.filter { $0.col == ci && filled($0.id) == nil }
            if let next = col.order == .down ? inCol.first : inCol.last { nextInOrder[ci] = next.id }
        }
        let colors = mode.faceColor.map { fc in dice.enumerated().map { fc($0.element, $0.offset) } }
        let mult = turn.mult

        var out: [Option] = []
        for c in cells where filled(c.id) == nil {
            let b = c.box
            let order = cols[c.col].order
            let mine = turn.called == c.id
            var ctx = ScoreContext()
            ctx.wild = wild && b.section == .lower
            ctx.served = turn.served
            ctx.rollNumber = turn.rollNumber
            ctx.settings = settings
            ctx.colors = colors
            ctx.tally = mine ? turn.tally : 0
            ctx.tallied = mine && turn.tallied
            let col = c.col
            ctx.filled = { id in card[cellId(id, col: col, ncols: ncols)] ?? nil }
            var score = boxScore(b, dice, ctx, mode)
            if forced && b.section == .upper && b.face != dice[0] { score = 0 }
            score *= mult
            var allowed = true, why = ""
            if let ids = wildIds, !ids.contains(c.id) { allowed = false; why = "wild" }
            if let next = nextInOrder[c.col], next != c.id { allowed = false; why = "order" }
            if order == .hand && turn.rollNumber != 1 { allowed = false; why = "hand" }
            if order == .called && !mine { allowed = false; why = "call" }
            if turn.called != nil && !mine { allowed = false; why = "called" }
            if let after = b.after, filled(cellId(after, col: c.col, ncols: ncols)) == nil { allowed = false; why = "after" }
            var extra = 0
            if let fa, fa.extra > 0, fiveAlike, settings["extraBonus"] != "off",
               filled(cellId(fa.box, col: c.col, ncols: ncols)) == fa.score { extra = fa.extra }
            out.append(Option(id: c.id, cell: c, score: score, extra: extra, allowed: allowed, why: why))
        }
        // No legal box (Yamb: only Hand and Called boxes left, past the first roll
        // and not called): write zero in an open Hand box, or else in any open box.
        if !out.isEmpty && !out.contains(where: \.allowed) {
            let hand = out.indices.filter { cols[out[$0].cell.col].order == .hand }
            for i in hand.isEmpty ? Array(out.indices) : hand {
                out[i].allowed = true; out[i].why = "late"; out[i].score = 0; out[i].extra = 0
            }
        }
        return out
    }

    private static let whyText = [
        "wild": "A wild five-alike has to go in its number box first.", "order": "That column is filled in order.",
        "hand": "That column only takes dice from your first roll.", "call": "Call that box after your first roll to use it.",
        "called": "This turn goes in the box you called.", "after": "Fill the boxes above it first.",
    ]

    /// Score the current dice in cell `id`; pass the turn unless a Double needs a second box.
    @discardableResult
    public mutating func fill(_ id: String) -> MoveResult {
        if isOver { return .fail("The game is over.") }
        if !hasRolled { return .fail("Roll first.") }
        if mustCall { return .fail(mode.call == .any ? "Call a box first, or roll all five again." : "Call a row first.") }
        guard let opt = options.first(where: { $0.id == id }) else { return .fail("That box is already filled.") }
        if !opt.allowed { return .fail(Game.whyText[opt.why] ?? "You can't use that box now.") }
        let served = s.rollsUsed == 1
        let t = s.turn
        s.players[t].card[id] = .some(opt.score)
        s.players[t].extra[opt.cell.col] += opt.extra
        // Saved rolls: unused rolls carry over (always, or only after a big combo).
        if mode.bank == .always || (mode.bank == .combo && opt.cell.box.banks && opt.score > 0) {
            s.players[t].banked += s.rollsLeft
        }
        log.append(LogEntry(player: t, dice: s.dice, cell: id, score: opt.score, extra: opt.extra, served: served))
        var res = MoveResult.done
        res.score = opt.score
        res.extra = opt.extra
        // Served five-alike in an instant-win box (Generala) ends the game.
        if opt.cell.box.instantWin && served && isFiveAlike(s.dice) && opt.score > 0 {
            s.winner = t
            s.status = "over"
            s.seq += 1
            res.instantWin = true
            return res
        }
        // Power Up's Double: the same dice go in a second box, if one is open.
        if let p = s.power, p.face == 4, !s.secondFill {
            s.secondFill = true
            if options.contains(where: \.allowed) {
                s.rollsLeft = 0
                s.seq += 1
                res.second = true
                return res
            }
        }
        nextTurn()
        return res
    }

    private mutating func nextTurn() {
        s.dice = s.dice.map { _ in 0 }
        s.held = s.held.map { _ in false }
        s.locked = s.locked.map { _ in false }
        s.rollsLeft = mode.rolls
        s.rollsUsed = 0
        s.called = nil
        s.tally = 0
        s.tallied = false
        s.secondFill = false
        if s.power != nil { s.power = .fresh }
        s.seq += 1
        let done = s.players.allSatisfy { p in cells.allSatisfy { p.value($0.id) != nil } }
        if done { s.status = "over"; return }
        // Skip anyone whose card is already full (a Double can finish a card early).
        for _ in s.players.indices {
            s.turn = (s.turn + 1) % s.players.count
            if s.turn == 0 { s.round += 1 }
            let p = current
            if cells.contains(where: { p.value($0.id) == nil }) { return }
        }
    }

    // MARK: - Totals and standings

    public func totals(_ player: PlayerState) -> Totals { Game.totals(player, mode: mode, cells: cells) }

    public static func totals(_ player: PlayerState, mode: Mode, cells: [Cell]) -> Totals {
        let cols = mode.columns
        let ncols = cols.count
        let per: [Totals.ColumnTotal] = cols.enumerated().map { ci, col in
            var upper = 0, color = 0, lower = 0
            for c in cells where c.col == ci {
                let v = player.value(c.id) ?? 0
                switch c.box.section {
                case .upper: upper += v
                case .color: color += v
                case .middle: break
                case .lower: lower += v
                }
            }
            let bonus = mode.upperBonus?.bonus(for: upper) ?? 0
            let colorBonus = mode.colorBonus?.bonus(for: color) ?? 0
            let middle = mode.middle?({ player.value(cellId($0, col: ci, ncols: ncols)) }) ?? 0
            let extra = ci < player.extra.count ? player.extra[ci] : 0
            return Totals.ColumnTotal(upper: upper, bonus: bonus, color: color, colorBonus: colorBonus, middle: middle,
                                      lower: lower, extra: extra,
                                      total: upper + bonus + color + colorBonus + middle + lower + extra, mult: col.mult)
        }
        func add(_ k: KeyPath<Totals.ColumnTotal, Int>) -> Int { per.reduce(0) { $0 + $1[keyPath: k] } }
        return Totals(columns: per, upper: add(\.upper), bonus: add(\.bonus), color: add(\.color),
                      colorBonus: add(\.colorBonus), middle: add(\.middle), lower: add(\.lower), extra: add(\.extra),
                      total: per.reduce(0) { $0 + $1.total * $1.mult })
    }

    /// Match points (Balut), or nil when the mode is won on score.
    public func points(_ player: PlayerState) -> Int? {
        mode.points?(player, cells, s.settings, totals(player).total)
    }

    public struct Standing: Equatable, Sendable {
        public var index: Int
        public var name: String
        public var totals: Totals
        public var points: Int?
        public var instant: Bool
        public var place: Int
    }

    /// Final standings, best first. Ties share a place. An instant winner comes
    /// first; modes with match points rank by points, then score.
    public var standings: [Standing] {
        var rows = s.players.enumerated().map { i, p in
            Standing(index: i, name: p.name, totals: totals(p), points: points(p), instant: s.winner == i, place: 0)
        }
        func key(_ r: Standing) -> [Int] { [r.instant ? 1 : 0, r.points ?? 0, r.totals.total] }
        func cmp(_ a: Standing, _ b: Standing) -> Int {
            let ka = key(a), kb = key(b)
            for i in 0..<3 where ka[i] != kb[i] { return kb[i] - ka[i] }
            return 0
        }
        rows = stableSorted(rows) { cmp($0, $1) < 0 }
        for i in rows.indices { rows[i].place = i > 0 && cmp(rows[i], rows[i - 1]) == 0 ? rows[i - 1].place : i + 1 }
        return rows
    }
}

public struct Totals: Equatable, Sendable {
    public struct ColumnTotal: Equatable, Sendable {
        public var upper, bonus, color, colorBonus, middle, lower, extra, total, mult: Int
    }
    public var columns: [ColumnTotal]
    public var upper, bonus, color, colorBonus, middle, lower, extra, total: Int
}

/// A stable sort (JavaScript's Array.sort is stable; Swift's sort isn't guaranteed to be).
func stableSorted<T>(_ a: [T], by less: (T, T) -> Bool) -> [T] {
    a.enumerated().sorted { x, y in
        if less(x.element, y.element) { return true }
        if less(y.element, x.element) { return false }
        return x.offset < y.offset
    }.map(\.element)
}
