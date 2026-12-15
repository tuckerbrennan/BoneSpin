import Foundation

// What the game screen says and shows, ported from public/main.js so the app
// reads like the website. No UI here: the SwiftUI views only lay it out.

/// A short status message: a bold part, then the rest.
public struct StatusLine: Equatable, Sendable {
    public var strong: String
    public var rest: String
    public var mine: Bool
}

public struct RollButton: Equatable, Sendable {
    public var label: String
    /// Rolls left, shown after the label.
    public var left: Int?
    public var enabled: Bool
}

/// One die as the tray shows it.
public struct DieFace: Equatable, Sendable, Identifiable {
    public var id: Int
    /// 0 = not rolled yet.
    public var value: Int
    public var held: Bool
    public var locked: Bool
    public var enabled: Bool
    /// Colored dice: the color name ("red", "black"...).
    public var color: String?
    /// The power die (Power Up): its face label.
    public var power: String?

    public init(id: Int, value: Int, held: Bool, locked: Bool, enabled: Bool, color: String? = nil, power: String? = nil) {
        self.id = id; self.value = value; self.held = held; self.locked = locked; self.enabled = enabled
        self.color = color; self.power = power
    }
}

/// What a scorecard cell shows.
public enum CellShow: Equatable, Sendable {
    case empty
    case filled(Int)
    /// Tap to score this.
    case pick(score: Int, allowed: Bool, best: Bool)
    /// Tap to call this (Yamb's Called column, Hooligan).
    case call
}

/// The game as one player sees it: everything main.js works out for the page.
public struct TableView {
    public let game: Game
    /// Your seat; -1 while watching.
    public let me: Int

    public init(game: Game, me: Int) { self.game = game; self.me = me }

    var s: GameState { game.s }
    var mode: Mode { game.mode }

    public var isMyTurn: Bool { !game.isOver && s.turn == me }
    public var ncols: Int { mode.columns.count }

    public func nameOf(_ i: Int) -> String { i == me ? "You" : s.players[i].name }

    public func cellName(_ id: String) -> String {
        guard let c = game.cell(id) else { return id }
        let col = mode.columns[c.col]
        return c.box.name + (ncols > 1 ? " (\(col.name ?? "column \(col.label ?? String(c.col + 1))"))" : "")
    }

    /// "Turn 3 of 13", or "Game over".
    public var roundLabel: String {
        if game.isOver { return "Game over" }
        return mode.powerDie ? "Turn \(s.round)" : "Turn \(s.round) of \(game.cells.count)"
    }

    // MARK: Status

    public var status: StatusLine {
        let p = s.players[s.turn]
        if game.isOver {
            let top = game.standings[0]
            let how = top.instant ? " with a served five-alike" : top.points.map { " with \($0) points" } ?? " with \(top.totals.total)"
            let text = s.players.count == 1
                ? (top.points.map { "You scored \(top.totals.total) (\($0) points)." } ?? "You scored \(top.totals.total).")
                : "\(top.index == me ? "You win" : top.name + " wins")\(how)."
            return StatusLine(strong: text, rest: "", mine: false)
        }
        let avail = game.rollsAvailable
        if !isMyTurn {
            let rest = s.secondFill ? " is picking a second box…" : game.hasRolled ? " is rolling (\(avail) left)…" : " is up next…"
            return StatusLine(strong: p.name, rest: rest, mine: false)
        }
        func line(_ a: String, _ b: String) -> StatusLine { StatusLine(strong: a, rest: b, mine: true) }
        if !game.hasRolled { return line("Your turn.", " Roll the dice." + savedNote(p) + orderNote) }
        if s.secondFill { return line("Double!", " Pick a second box for the same dice (×2).") }
        if game.mustCall {
            return mode.call == .any
                ? line("Call a box", " (tap Call), or roll all five again.")
                : line("Call a row", ": every turn is called now. Tap Call on a row.")
        }
        let calledNote = s.called.map { " Called: \(cellName($0))." } ?? (game.callable.isEmpty ? "" : " You can call a row in the Call column now.")
        let wild = wildMessage
        let locked = s.locked.contains(true)
        if avail > 0 {
            return line(wild ?? (locked ? "Matches are set aside." : "Tap dice to keep them,"),
                        (wild != nil ? " Or roll again." : locked ? " Roll again, or score now." : " roll again, or pick a box.")
                            + calledNote + orderNote + powerNote)
        }
        return line(wild ?? "Pick a box to score.", calledNote + orderNote + powerNote)
    }

    func savedNote(_ p: PlayerState) -> String {
        mode.bank != nil && p.banked > 0 ? " \(p.banked) saved roll\(p.banked == 1 ? "" : "s")." : ""
    }

    var powerNote: String {
        guard let p = s.power, p.face > 0 else { return "" }
        return " Power die: \(PowerDie.faces[p.face]!). \(PowerDie.help[p.face]!)"
    }

    var orderNote: String {
        guard ncols == 1, mode.columns[0].order != nil else { return "" }
        let p = s.players[s.turn]
        guard let next = game.cells.first(where: { p.value($0.id) == nil }) else { return "" }
        return " This turn goes in \(next.box.name)."
    }

    /// Classic and Triple Play: where a wild five-alike may go.
    public var wildMessage: String? {
        guard let fa = mode.fiveAlike, fa.wild, isFiveAlike(s.dice) else { return nil }
        let p = s.players[s.turn]
        if game.cells.contains(where: { $0.box.id == fa.box && p.value($0.id) == nil }) { return nil }
        let opts = game.options
        let allowed = opts.filter(\.allowed)
        let extra = opts.map(\.extra).max() ?? 0
        let where_ = s.settings["wildRule"] == "free" ? "It can go in any box"
            : allowed.count == 1 ? "It goes in \(cellName(allowed[0].id))"
            : allowed.allSatisfy({ $0.cell.box.section == .upper }) ? "It goes in a number box"
            : "It's wild in the boxes from Trio down"
        return "Five alike\(extra > 0 ? ": +\(extra) extra BoneSpin!" : "!") \(where_)."
    }

    // MARK: Dice and the roll button

    public var dice: [DieFace] {
        let mine = isMyTurn
        let rolled = game.hasRolled
        let avail = game.rollsAvailable
        let blocked = game.mustCall
        var out = s.dice.indices.map { i -> DieFace in
            let v = s.dice[i]
            return DieFace(id: i, value: v, held: s.held[i] && v > 0, locked: s.locked[i],
                           enabled: mine && rolled && avail > 0 && !blocked && !s.locked[i],
                           color: v > 0 ? mode.faceColor?(v, i) : nil, power: nil)
        }
        if let p = s.power {
            out.append(DieFace(id: mode.dice, value: p.face, held: p.held && p.face > 0, locked: p.locked,
                               enabled: mine && rolled && avail > 0 && !blocked && !p.locked,
                               color: nil, power: p.face > 0 ? PowerDie.faces[p.face] : ""))
        }
        return out
    }

    public var rollButton: RollButton {
        let mine = isMyTurn
        let rolled = game.hasRolled
        let avail = game.rollsAvailable
        let blocked = game.mustCall
        let yambBlocked = blocked && mode.call != .any
        let usingSaved = mode.bank != nil && s.rollsLeft == 0 && avail > 0
        let label = game.isOver ? "Game over" : !rolled ? "Roll" : s.secondFill ? "Pick a box" : yambBlocked ? "Call a row first"
            : avail == 0 ? "No rolls left" : blocked ? "Roll all again" : s.tallied ? "Roll all five" : usingSaved ? "Use a saved roll" : "Roll again"
        let left = !game.isOver && rolled && avail > 0 && !yambBlocked ? avail : nil
        return RollButton(label: label, left: left, enabled: mine && avail > 0 && !yambBlocked)
    }

    // MARK: The scorecard

    /// Many-column modes (Triple Play, Balut, Yamb) show one player's card with
    /// tabs; one-column modes show every player side by side.
    public var multiColumn: Bool { ncols > 1 }

    /// Whose card a many-column mode shows by default: the player whose turn it is.
    public var defaultView: Int { !game.isOver ? s.turn : max(0, me) }

    public struct DataColumn: Equatable, Sendable, Identifiable {
        public var id: String { "\(player):\(col)" }
        public var player: Int
        public var col: Int
        public var label: String
        public var active: Bool
    }

    /// The card's data columns. `view`: whose card a many-column mode shows.
    public func dataColumns(view: Int) -> [DataColumn] {
        let cur = game.isOver ? -1 : s.turn
        if multiColumn {
            return mode.columns.enumerated().map { ci, c in
                DataColumn(player: view, col: ci, label: c.label ?? String(ci + 1), active: view == cur)
            }
        }
        let n = s.players.count
        return s.players.enumerated().map { i, p in
            DataColumn(player: i, col: 0, label: i == me ? (n > 1 ? "You" : p.name) : p.name, active: i == cur)
        }
    }

    public enum Row: Equatable, Sendable, Identifiable {
        case box(id: String, name: String, help: String)
        case sum(id: String, label: String, total: Bool)
        public var id: String {
            switch self {
            case .box(let id, _, _): return "box:" + id
            case .sum(let id, _, _): return "sum:" + id
            }
        }
    }

    /// The card's rows, top to bottom: number boxes, color boxes, middle boxes, the rest, then totals.
    public var rows: [Row] {
        let boxes = mode.boxesOf(s.settings)
        let upper = boxes.filter { $0.section == .upper }, color = boxes.filter { $0.section == .color }
        let middle = boxes.filter { $0.section == .middle }, lower = boxes.filter { $0.section == .lower }
        func row(_ b: Box) -> Row { .box(id: b.id, name: b.name, help: b.help) }
        var out = upper.map(row)
        if mode.upperBonus != nil || !lower.isEmpty { out.append(.sum(id: "numbers", label: "Numbers", total: false)) }
        if mode.upperBonus != nil { out.append(.sum(id: "bonus", label: "Bonus", total: false)) }
        out += color.map(row)
        if !color.isEmpty { out.append(.sum(id: "colors", label: "Colors", total: false)) }
        if mode.colorBonus != nil { out.append(.sum(id: "colorBonus", label: "Color bonus", total: false)) }
        out += middle.map(row)
        if !middle.isEmpty { out.append(.sum(id: "middle", label: "Middle", total: false)) }
        out += lower.map(row)
        if let fa = mode.fiveAlike, fa.extra > 0, s.settings["extraBonus"] != "off" {
            out.append(.sum(id: "extra", label: "Extra BoneSpin", total: false))
        }
        out.append(.sum(id: "total", label: multiColumn ? "Column total" : "Total", total: true))
        if multiColumn && mode.columns.contains(where: { $0.mult != 1 }) { out.append(.sum(id: "counts", label: "Counts", total: false)) }
        return out
    }

    /// The options to show this turn (empty when it isn't your turn to pick).
    public var picking: [String: Option] {
        guard isMyTurn, game.hasRolled, !game.mustCall else { return [:] }
        return Dictionary(uniqueKeysWithValues: game.options.map { ($0.id, $0) })
    }

    /// What one box shows in one data column. Pass `picking` once per render.
    public func show(box: String, in d: DataColumn, picking: [String: Option], best: Int, calls: Set<String>) -> CellShow {
        let id = cellId(box, col: d.col, ncols: ncols)
        if let v = s.players[d.player].value(id) { return .filled(v) }
        guard d.player == me, isMyTurn else { return .empty }
        if calls.contains(id) && (game.mustCall || mode.columns[d.col].order == .called) { return .call }
        if let o = picking[id] { return .pick(score: o.score, allowed: o.allowed, best: o.allowed && o.score == best && o.score > 0) }
        return .empty
    }

    /// The highest allowed score this turn (the card highlights it).
    public func bestScore(_ picking: [String: Option]) -> Int {
        picking.values.filter(\.allowed).map(\.score).max() ?? -1
    }

    /// Cells you can call now.
    public var calls: Set<String> { isMyTurn ? Set(game.callable) : [] }

    /// A totals row's text for one data column.
    public func sumText(_ row: String, in d: DataColumn) -> String {
        let p = s.players[d.player]
        let t = game.totals(p).columns[d.col]
        let boxes = mode.boxesOf(s.settings)
        func done(_ sec: Section) -> Bool {
            boxes.filter { $0.section == sec }.allSatisfy { p.value(cellId($0.id, col: d.col, ncols: ncols)) != nil }
        }
        switch row {
        case "numbers": return mode.upperBonus.map { "\(t.upper)/\($0.target)" } ?? String(t.upper)
        case "bonus": return t.bonus > 0 ? "+\(t.bonus)" : done(.upper) ? "0" : ""
        case "colors": return mode.colorBonus.map { "\(t.color)/\($0.target)" } ?? String(t.color)
        case "colorBonus": return t.colorBonus > 0 ? "+\(t.colorBonus)" : done(.color) ? "0" : ""
        case "middle":
            return done(.middle) && p.value(cellId("ones", col: d.col, ncols: ncols)) != nil ? String(t.middle) : ""
        case "extra": return t.extra > 0 ? "+\(t.extra)" : ""
        case "counts": return "×\(t.mult) = \(t.total * t.mult)"
        default: return String(t.total)
        }
    }

    /// A player's whole score (all columns, weighted).
    public func score(_ player: Int) -> Int { game.totals(s.players[player]).total }

    /// Match points so far (Balut), or nil.
    public func points(_ player: Int) -> Int? { game.points(s.players[player]) }

    // MARK: Messages

    /// A short message after something happens, like main.js's toasts.
    public func toast(for ev: GameEvent) -> String? {
        switch ev.type {
        case "fill":
            guard let pl = ev.player, let box = ev.box else { return nil }
            let mineNow = pl == me
            let tail = ev.second == true ? (mineNow ? " Double! Pick a second box." : " Double: one more box.") : ""
            let extra = (ev.extra ?? 0) > 0 ? " +\(ev.extra!) extra BoneSpin!" : ""
            let win = ev.instantWin == true ? " Served on the first roll: instant win!" : ""
            return "\(nameOf(pl)): \(ev.score ?? 0) in \(cellName(box))\(extra)\(win)\(tail)"
        case "call":
            guard let pl = ev.player, let cell = ev.cell else { return nil }
            return "\(pl == me ? "You call" : s.players[pl].name + " calls") \(cellName(cell))."
        case "timeout":
            guard let pl = ev.player else { return nil }
            return pl == me ? "Time ran out: your dice were scored for you." : "\(s.players[pl].name) ran out of time."
        case "left":
            guard let pl = ev.player, pl >= 0, pl < s.players.count else { return nil }
            return "\(s.players[pl].name) left. Their turns are played for them."
        default: return nil
        }
    }

    /// The game-over headline.
    public var gameOverTitle: String {
        let rows = game.standings
        guard let mine = rows.first(where: { $0.index == me }) else { return "\(rows[0].name) wins" }
        if s.players.count == 1 { return "You scored \(mine.totals.total)" }
        if mine.place == 1 { return rows.filter { $0.place == 1 }.count > 1 ? "A tie for first!" : "You win!" }
        return "\(rows[0].name) wins"
    }
}
