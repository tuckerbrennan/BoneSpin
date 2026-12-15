import Foundation

// A BoneSpin game on this device: you plus 0 to 5 bots, like public/local.js.
// The app saves it after every move (SavedLocalGame), so it survives the app
// being closed, an app switch or a reboot.

/// The choices a game on this device was started with.
public struct LocalOptions: Codable, Equatable, Sendable {
    public var modeId: String
    public var name: String
    public var opponents: Int
    /// easy | normal | hard
    public var skill: String
    /// Bots move quickly instead of at a person's pace.
    public var fast: Bool
    public var settings: Settings

    public init(modeId: String = "classic", name: String = "You", opponents: Int = 1, skill: String = "normal",
                fast: Bool = false, settings: Settings = [:]) {
        self.modeId = modeId; self.name = name; self.opponents = opponents; self.skill = skill
        self.fast = fast; self.settings = settings
    }
}

/// A local game as saved: { opts, game, at } like the website's bs.localGame.
public struct SavedLocalGame: Codable, Equatable, Sendable {
    public var opts: LocalOptions
    public var game: GameState
    public var at: Int
    public init(opts: LocalOptions, game: GameState, at: Int = nowMs()) { self.opts = opts; self.game = game; self.at = at }
}

/// Lets a game cross to a background task for the bot's thinking.
private struct Unchecked<T>: @unchecked Sendable { var value: T }

@MainActor
public final class LocalGame {
    public static let botNames = ["Ada", "Bix", "Cleo", "Dot", "Ezra", "Fig", "Gus", "Hana", "Ivo", "Juno"]

    public private(set) var game: Game
    public let opts: LocalOptions
    /// Your seat.
    public let me = 0
    /// Called after every change: the game and what happened.
    public var onChange: ((Game, GameEvent) -> Void)?
    /// Called after every change with what to save (nil once the game is over).
    public var onSave: ((SavedLocalGame?) -> Void)?
    private var botTask: Task<Void, Never>?
    private var alive = true
    /// Milliseconds a bot waits; tests make it instant.
    public var pace: (Int, Int) -> Int

    /// A new game.
    public init(opts: LocalOptions) {
        self.opts = opts
        let names = Self.botNames.shuffled()
        let players = [Game.PlayerSeed(id: "you", name: opts.name)]
            + (0..<max(0, min(5, opts.opponents))).map { Game.PlayerSeed(id: "bot\($0)", name: names[$0], bot: BotInfo(skill: opts.skill)) }
        game = Game(mode: Modes.byId(opts.modeId), players: players, settings: opts.settings)
        pace = Self.humanPace(fast: opts.fast)
    }

    /// Carry on with a saved game. Throws if it no longer fits its mode.
    public init(saved: SavedLocalGame) throws {
        opts = saved.opts
        game = try Game(state: saved.game)
        pace = Self.humanPace(fast: saved.opts.fast)
    }

    static func humanPace(fast: Bool) -> (Int, Int) -> Int {
        { lo, hi in fast ? 120 : Int.random(in: lo...max(lo, hi)) }
    }

    /// Call once the screen is listening: reports the game and lets the bots play.
    public func begin(resumed: Bool = false) {
        changed(GameEvent(type: resumed ? "sync" : "start"))
    }

    public var isMyTurn: Bool { !game.isOver && game.s.players[game.s.turn].bot == nil }

    // MARK: Your moves

    @discardableResult public func roll() -> MoveResult {
        guard isMyTurn else { return .fail("It's not your turn.") }
        let r = game.roll()
        if r.ok { changed(GameEvent(type: "roll", player: game.s.turn, rolled: r.rolled)) }
        return r
    }

    @discardableResult public func toggle(_ i: Int) -> MoveResult {
        guard isMyTurn else { return .fail("It's not your turn.") }
        let r = game.setHeld(i)
        if r.ok { changed(GameEvent(type: "hold", player: game.s.turn)) }
        return r
    }

    @discardableResult public func call(_ cell: String) -> MoveResult {
        guard isMyTurn else { return .fail("It's not your turn.") }
        let p = game.s.turn
        let r = game.call(cell)
        if r.ok { changed(GameEvent(type: "call", player: p, cell: cell)) }
        return r
    }

    @discardableResult public func fill(_ box: String) -> MoveResult {
        guard isMyTurn else { return .fail("It's not your turn.") }
        let p = game.s.turn
        let r = game.fill(box)
        if r.ok { changed(fillEvent(p, box, r)) }
        return r
    }

    /// Stop the bots (leaving the game). The saved game stays.
    public func stop() {
        alive = false
        botTask?.cancel()
        botTask = nil
    }

    // MARK: Internals

    private func fillEvent(_ p: Int, _ box: String, _ r: MoveResult) -> GameEvent {
        GameEvent(type: "fill", player: p, box: box, score: r.score, extra: r.extra,
                  instantWin: r.instantWin ? true : nil, second: r.second ? true : nil)
    }

    private func changed(_ ev: GameEvent) {
        guard alive else { return }
        onSave?(game.isOver ? nil : SavedLocalGame(opts: opts, game: game.s))
        onChange?(game, ev)
        if !game.isOver, game.s.players[game.s.turn].bot != nil, botTask == nil { runBots() }
    }

    private func wait(_ lo: Int, _ hi: Int) async {
        let ms = pace(lo, hi)
        if ms > 0 { try? await Task.sleep(nanoseconds: UInt64(ms) * 1_000_000) }
    }

    /// The bots play at a person's pace: look at the dice, tap the dice to keep one by one, roll.
    private func runBots() {
        botTask = Task { [weak self] in
            defer { self?.botTask = nil }
            while let self, self.alive, !Task.isCancelled, !self.game.isOver,
                  let skill = self.game.s.players[self.game.s.turn].bot?.skill {
                let snapshot = Unchecked(value: self.game)
                let step = await Task.detached(priority: .userInitiated) {
                    Bot.step(snapshot.value, skill: skill)
                }.value
                guard self.alive, !Task.isCancelled else { return }
                switch step {
                case .roll(let keep):
                    let first = self.game.s.rollsUsed == 0
                    await self.wait(first ? 600 : 1000, first ? 1200 : 3000)    // looking at the dice
                    if !first {
                        for i in keep.indices {
                            guard self.alive else { return }
                            let now = i < self.game.mode.dice ? self.game.s.held[i] : (self.game.s.power?.held ?? false)
                            if now == keep[i] { continue }
                            if self.game.setHeld(i, keep[i]).ok { self.emit(GameEvent(type: "hold", player: self.game.s.turn)) }
                            await self.wait(280, 650)                         // one tap at a time
                        }
                        await self.wait(200, 450)
                    }
                    guard self.alive else { return }
                    let r = self.game.roll()
                    self.emit(GameEvent(type: "roll", player: self.game.s.turn, rolled: r.rolled ?? []))
                case .call(let cell):
                    await self.wait(800, 1800)
                    guard self.alive else { return }
                    let p = self.game.s.turn
                    if self.game.call(cell).ok { self.emit(GameEvent(type: "call", player: p, cell: cell)) }
                    await self.wait(400, 800)
                case let .fill(box, gap):
                    // Longer when the choice is close.
                    await self.wait(700, 1500)
                    if gap < 4 { await self.wait(800, 2000) }
                    guard self.alive else { return }
                    let p = self.game.s.turn
                    let r = self.game.fill(box)
                    if r.ok { self.emit(self.fillEvent(p, box, r)) }
                    else {
                        // Shouldn't happen; score whatever is allowed so the game can't stall.
                        let o = self.game.options.first(where: \.allowed)?.id ?? box
                        let r2 = self.game.fill(o)
                        self.emit(self.fillEvent(p, o, r2))
                    }
                    await self.wait(500, 900)                                // let you see what they scored
                }
            }
        }
    }

    /// Report a bot's move (without starting another bot loop).
    private func emit(_ ev: GameEvent) {
        guard alive else { return }
        onSave?(game.isOver ? nil : SavedLocalGame(opts: opts, game: game.s))
        onChange?(game, ev)
    }
}
