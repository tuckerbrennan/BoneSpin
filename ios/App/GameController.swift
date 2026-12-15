import BoneSpinKit
import Combine
import Foundation
import SwiftUI

/// What the game screen talks to: a game on this device (LocalGame) or an online
/// room's game (OnlineSession), like LocalGame and OnlineGame on the website.
@MainActor
final class GameController: ObservableObject, Identifiable {
    enum Source {
        case local(LocalGame)
        case online(OnlineSession)
    }

    struct Fresh: Equatable { var player: Int; var cell: String }

    let id = UUID()
    let source: Source
    @Published private(set) var game: Game?
    /// Your seat; -1 while watching an online game.
    @Published private(set) var me = 0
    @Published var toast: String?
    /// The box just filled, highlighted on the card.
    @Published private(set) var fresh: Fresh?
    /// Bumps on every roll; `rolled` says which dice to shake.
    @Published private(set) var rollSeq = 0
    private(set) var rolled: [Bool] = []
    @Published var showGameOver = false
    /// When the online turn clock runs out (ms in this device's clock), or 0.
    @Published private(set) var turnEndsAt = 0
    private var cancellable: AnyCancellable?
    private var lastSeq = -1
    private var toastTask: Task<Void, Never>?

    init(local: LocalGame, resumed: Bool = false) {
        source = .local(local)
        local.onSave = { Store.saveGame($0) }
        local.onChange = { [weak self] g, ev in self?.update(g, ev, me: 0) }
        game = local.game
        local.begin(resumed: resumed)
    }

    init(online: OnlineSession) {
        source = .online(online)
        me = -1
        onlineState(online.state)
        cancellable = online.$state.sink { [weak self] st in self?.onlineState(st) }
    }

    var isOnline: Bool { if case .online = source { return true } else { return false } }
    var online: OnlineSession? { if case .online(let o) = source { return o } else { return nil } }
    var local: LocalGame? { if case .local(let l) = source { return l } else { return nil } }
    var isHost: Bool { online?.state.isHost ?? true }
    var table: TableView? { game.map { TableView(game: $0, me: me) } }

    private func onlineState(_ st: OnlineState) {
        turnEndsAt = st.turnEndsAt
        guard st.gameSeq != lastSeq, let gs = st.game else { return }
        lastSeq = st.gameSeq
        guard let g = try? Game(state: gs) else { return }
        update(g, st.lastEvent ?? .sync, me: st.mySeat ?? -1)
    }

    private func update(_ g: Game, _ ev: GameEvent, me: Int) {
        let wasOver = game?.isOver ?? false
        self.me = me
        game = g
        let t = TableView(game: g, me: me)
        if ev.type == "fill", let p = ev.player, let box = ev.box {
            fresh = Fresh(player: p, cell: box)
            if p == me { Haptics.success() }
        }
        if ev.type == "roll" {
            rolled = ev.rolled ?? []
            rollSeq += 1
        }
        if let text = t.toast(for: ev) { show(text) }
        // The final scores a moment after the last box, so you can see it go in.
        if g.isOver && !wasOver && ["fill", "timeout", "left"].contains(ev.type) {
            Task { [weak self] in
                try? await Task.sleep(nanoseconds: ev.instantWin == true ? 1_600_000_000 : 900_000_000)
                self?.showGameOver = true
            }
        } else if g.isOver && ev.type == "sync" && !wasOver && game != nil {
            showGameOver = true
        }
    }

    func show(_ text: String) {
        toast = text
        toastTask?.cancel()
        toastTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 2_200_000_000)
            if !Task.isCancelled { self?.toast = nil }
        }
    }

    // MARK: Your moves

    func roll() { perform(.roll) }
    func toggle(_ i: Int) { Haptics.tap(); perform(.hold(i, nil)) }
    func call(_ cell: String) { perform(.call(cell)) }
    func fill(_ cell: String) { perform(.fill(cell)) }

    private func perform(_ a: Action) {
        switch source {
        case .local(let lg):
            let r: MoveResult
            switch a {
            case .roll: r = lg.roll()
            case .hold(let i, _): r = lg.toggle(i)
            case .call(let c): r = lg.call(c)
            case .fill(let b): r = lg.fill(b)
            }
            if !r.ok, let e = r.error, lg.isMyTurn { show(e) }
        case .online(let o):
            Task { [weak self] in
                if case .failure(let e) = await o.act(a) { self?.show(e); Haptics.error() }
            }
        }
    }

    /// Leave the screen: a local game stays saved; online, you leave the room.
    func leave() {
        switch source {
        case .local(let lg): lg.stop()
        case .online(let o): o.leave()
        }
    }
}
