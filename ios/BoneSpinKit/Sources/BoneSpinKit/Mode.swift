import Foundation

// What a mode is made of, like the data objects in public/modes/. A mode is
// data plus small scoring functions; Engine.swift plays any of them.

/// A mode's settings: setting id -> chosen value (always a string, as on the website).
public typealias Settings = [String: String]

/// What a box's scoring function can see besides the dice.
public struct ScoreContext {
    /// A wild five-alike (Classic, Triple Play): Pair + trio and the ladders count as made.
    public var wild = false
    /// The dice came from the turn's first roll.
    public var served = false
    /// Which roll of the turn made these dice (1, 2, 3...), 0 when unknown.
    public var rollNumber = 0
    public var settings: Settings = [:]
    /// Each die's color, for modes with colored dice.
    public var colors: [String]? = nil
    /// Hooligan: points already made on this called box this turn.
    public var tally = 0
    /// Hooligan: the dice showing were already added to the tally.
    public var tallied = false
    /// What this card holds in another box of the same column.
    public var filled: (String) -> Int? = { _ in nil }

    public init() {}
}

public enum Section: String, Sendable {
    case upper, lower, color, middle
}

public struct Box {
    public var id: String
    public var name: String
    public var section: Section
    /// Number boxes: the number they add up.
    public var face: Int? = nil
    public var help: String
    public var score: ([Int], ScoreContext) -> Int
    /// What the box earns on average in good play; bots measure a score against this.
    /// When nil, the bot works it out (Bot.expectOf).
    public var expect: Double? = nil
    /// "low" for a box where the lowest five of six dice is best (Yamb's Min).
    public var bestLow = false
    /// This box opens only once that box (same column) is filled.
    public var after: String? = nil
    /// Golden Fifty: scoring this box saves the turn's unused rolls.
    public var banks = false
    /// Generala: a served five-alike here wins the game.
    public var instantWin = false
    /// Only on the card with these settings.
    public var enabled: ((Settings) -> Bool)? = nil
    /// Bots: extra value for a score here, given the rest of the column.
    public var botExtra: ((Int, (String) -> Int?) -> Double)? = nil

    public init(id: String, name: String, section: Section, face: Int? = nil, help: String,
                expect: Double? = nil, bestLow: Bool = false, after: String? = nil, banks: Bool = false,
                instantWin: Bool = false, enabled: ((Settings) -> Bool)? = nil,
                botExtra: ((Int, (String) -> Int?) -> Double)? = nil,
                score: @escaping ([Int], ScoreContext) -> Int) {
        self.id = id; self.name = name; self.section = section; self.face = face; self.help = help
        self.expect = expect; self.bestLow = bestLow; self.after = after; self.banks = banks
        self.instantWin = instantWin; self.enabled = enabled; self.botExtra = botExtra; self.score = score
    }

    /// A box whose score only depends on the dice.
    public init(id: String, name: String, section: Section = .lower, help: String, expect: Double? = nil,
                banks: Bool = false, _ score: @escaping ([Int]) -> Int) {
        self.init(id: id, name: name, section: section, help: help, expect: expect, banks: banks) { d, _ in score(d) }
    }
}

public enum ColumnOrder: String, Sendable {
    /// Top to bottom only.
    case down
    /// Bottom to top only.
    case up
    /// Only after calling the box right after the first roll (Yamb).
    case called
    /// Only with the dice of the first roll (Yamb's Hand column).
    case hand
}

public struct Column: Sendable {
    public var mult = 1
    public var order: ColumnOrder? = nil
    public var label: String? = nil
    public var name: String? = nil
    public init(mult: Int = 1, order: ColumnOrder? = nil, label: String? = nil, name: String? = nil) {
        self.mult = mult; self.order = order; self.label = label; self.name = name
    }
}

/// A bonus for a section's total: one threshold, or steps (the highest step reached counts).
public enum BonusRule: Sendable {
    case threshold(Int, bonus: Int)
    case steps([(at: Int, bonus: Int)])

    public func bonus(for value: Int) -> Int {
        switch self {
        case let .threshold(t, b): return value >= t ? b : 0
        case let .steps(steps):
            var b = 0
            for s in steps where value >= s.at { b = s.bonus }
            return b
        }
    }

    /// The first bonus step: the target shown on the card.
    public var target: Int {
        switch self {
        case let .threshold(t, _): return t
        case let .steps(s): return s.first?.at ?? 0
        }
    }

    /// The first step's bonus.
    public var firstBonus: Int {
        switch self {
        case let .threshold(_, b): return b
        case let .steps(s): return s.first?.bonus ?? 0
        }
    }
}

public struct FiveAlikeRule: Sendable {
    /// The box that holds five-alikes ("bonespin").
    public var box: String
    /// What that box scores (an extra bonus needs it to hold exactly this).
    public var score: Int
    /// The extra bonus for later five-alikes.
    public var extra: Int
    /// The wild rule: once the box is filled, five-alikes are wild.
    public var wild: Bool
}

public struct SettingOption: Sendable {
    public var id: String
    public var label: String
    public var defaultValue: String
    public struct Choice: Hashable, Sendable {
        public var value: String
        public var label: String
    }
    public var options: [Choice]
    public var help: String? = nil
}

public enum BankRule: String, Sendable {
    /// Unused rolls are always saved (Big Six).
    case always
    /// Only after a combo box scores (Golden Fifty).
    case combo
}

public enum CallRule: String, Sendable {
    /// Hooligan: every turn is called after the first roll.
    case any
}

public struct Mode {
    public var id: String
    public var name: String
    public var blurb: String
    public var dice: Int
    public var faces = 6
    public var rolls: Int
    public var boxes: [Box]
    public var columns: [Column] = [Column()]
    public var upperBonus: BonusRule? = nil
    public var colorBonus: BonusRule? = nil
    public var fiveAlike: FiveAlikeRule? = nil
    public var settings: [SettingOption] = []
    public var rules: [String]
    public var call: CallRule? = nil
    public var powerDie = false
    public var bank: BankRule? = nil
    public var bankValue: Double = 3
    /// With six dice, the best five count (Yamb).
    public var bestFive = false
    /// Which die shows a number matters (Rainbow's colors): bots track each die.
    public var ordered = false
    /// A box's score depends on which roll made it (Yamb's straight).
    public var rollDependent = false
    /// Bots: boxes are usually scored at about this multiple (Power Up).
    public var expectScale: Double = 1
    /// Colors of die i showing v.
    public var faceColor: ((Int, Int) -> String)? = nil
    /// "face": the whole die is colored (Rainbow); otherwise only the pips.
    public var colorStyleFace = false
    /// Yamb: the middle score from a column's Max, Min and Ones.
    public var middle: (((String) -> Int?) -> Int)? = nil
    /// Balut: match points at the end, or nil when the mode is won on score.
    public var points: ((PlayerState, [Cell], Settings, Int) -> Int?)? = nil
    /// Settings that change the card or the dice give a new shape of the mode.
    public var variant: ((Mode, Settings) -> Mode)? = nil

    public init(id: String, name: String, blurb: String, dice: Int = 5, rolls: Int = 3, boxes: [Box], rules: [String]) {
        self.id = id; self.name = name; self.blurb = blurb; self.dice = dice; self.rolls = rolls
        self.boxes = boxes; self.rules = rules
    }

    /// Every setting at its chosen value, or its default.
    public func resolveSettings(_ s: Settings) -> Settings {
        var out: Settings = [:]
        for opt in settings { out[opt.id] = s[opt.id] ?? opt.defaultValue }
        return out
    }

    /// The mode as it plays with these settings (Yamb's dice and columns).
    public func resolved(_ s: Settings) -> Mode {
        guard let variant else { return self }
        var m = variant(self, resolveSettings(s))
        m.variant = nil
        return m
    }

    /// Only values the mode offers; anything else takes the default (like cleanSettings on the server).
    public func cleanSettings(_ s: Settings) -> Settings {
        var out: Settings = [:]
        for opt in settings {
            out[opt.id] = opt.options.first { $0.value == s[opt.id] }?.value ?? opt.defaultValue
        }
        return out
    }

    /// Boxes in play with these settings.
    public func boxesOf(_ s: Settings) -> [Box] { boxes.filter { $0.enabled?(s) ?? true } }

    /// Every cell of a card, column by column.
    public func cellsOf(_ s: Settings) -> [Cell] {
        let bs = boxesOf(s)
        var out: [Cell] = []
        for c in columns.indices {
            for (bi, b) in bs.enumerated() {
                out.append(Cell(id: cellId(b.id, col: c, ncols: columns.count), boxIndex: bi, box: b, col: c))
            }
        }
        return out
    }
}

public func cellId(_ boxId: String, col: Int, ncols: Int) -> String {
    ncols > 1 ? "\(boxId)@\(col)" : boxId
}

/// One box in one column of a card.
public struct Cell {
    public var id: String
    public var boxIndex: Int
    public var box: Box
    public var col: Int
}
