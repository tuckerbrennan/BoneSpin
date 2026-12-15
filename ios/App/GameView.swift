import BoneSpinKit
import SwiftUI

/// The table: top bar, status, the scorecard (filling all the height above the
/// tray, as on the website), and the dice tray with the Roll button by your thumb.
struct GameView: View {
    @ObservedObject var controller: GameController
    /// Leave the screen (the local game stays saved; online, you leave the room).
    var onClose: () -> Void
    /// Local games: start another with the same choices.
    var onPlayAgain: (() -> Void)?

    @State private var showMenu = false
    @State private var showRules = false
    /// Whose card a many-column mode shows; nil follows the turn.
    @State private var viewing: Int?
    @Environment(\.horizontalSizeClass) private var hSize

    var body: some View {
        Group {
            if let t = controller.table {
                VStack(spacing: 8) {
                    topBar(t)
                    StatusBar(table: t, turnEndsAt: controller.turnEndsAt)
                        .padding(.horizontal, 14)
                    ScorecardView(table: t, controller: controller, viewing: $viewing)
                        .padding(.horizontal, 10)
                    tray(t)
                }
            } else {
                ProgressView().tint(Theme.yellow).frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .background(background.ignoresSafeArea())
        .foregroundStyle(Theme.text)
        .overlay(alignment: .top) { toast }
        .overlay(alignment: .bottom) { connectionNote }
        .sheet(isPresented: $controller.showGameOver) {
            GameOverView(controller: controller, onClose: onClose, onPlayAgain: onPlayAgain)
                .presentationDetents([.medium, .large])
        }
        .sheet(isPresented: $showRules) {
            if let m = controller.game?.mode { RulesView(mode: m) }
        }
        .confirmationDialog("Menu", isPresented: $showMenu, titleVisibility: .hidden) {
            Button("How to play") { showRules = true }
            if controller.game?.isOver == true { Button("Final scores") { controller.showGameOver = true } }
            if let o = controller.online, let code = o.state.room?.code {
                ShareLink(item: o.inviteLink(code), message: Text("Watch my BoneSpin game. Room \(code)")) {
                    Text("Invite someone to watch")
                }
                Button("Leave the game", role: .destructive) { controller.leave(); onClose() }
            } else {
                Button(controller.game?.isOver == true ? "New game" : "Back to the menu") { controller.leave(); onClose() }
            }
            Button("Back to the game", role: .cancel) {}
        } message: {
            if controller.isOnline { Text("If you leave, your turns are played for you.") }
        }
        .onChange(of: controller.game?.s.turn) { _, _ in viewing = nil }
    }

    private var background: some View {
        ZStack {
            Theme.bg
            RadialGradient(colors: [Theme.purple.opacity(0.16), .clear], center: UnitPoint(x: 0.85, y: -0.1), startRadius: 0, endRadius: 500)
            RadialGradient(colors: [Theme.cyan.opacity(0.10), .clear], center: UnitPoint(x: -0.1, y: 0.1), startRadius: 0, endRadius: 400)
        }
    }

    private func topBar(_ t: TableView) -> some View {
        HStack(spacing: 8) {
            HStack(spacing: 6) {
                Text("BoneSpin").font(.headline.weight(.heavy))
                MoonFace().frame(width: 22, height: 22)
            }
            Spacer(minLength: 4)
            Chip(text: t.game.mode.name)
            Chip(text: t.roundLabel)
            Button { showRules = true } label: {
                Text("?").font(.subheadline.weight(.heavy)).frame(width: 30, height: 30)
                    .overlay(Circle().stroke(Theme.line))
            }
            .foregroundStyle(Theme.muted)
            .accessibilityLabel("How to play")
            Button { showMenu = true } label: {
                Image(systemName: "line.3.horizontal").font(.title3).frame(width: 36, height: 36)
            }
            .foregroundStyle(Theme.muted)
            .accessibilityLabel("Menu")
        }
        .padding(.horizontal, 14)
        .padding(.top, 6)
    }

    private func tray(_ t: TableView) -> some View {
        let dice = t.dice
        let big = hSize == .regular
        let size: CGFloat = big ? 72 : (dice.count >= 6 ? 46 : 54)
        return VStack(spacing: 12) {
            HStack(spacing: big ? 16 : 8) {
                ForEach(dice) { f in
                    Button { controller.toggle(f.id) } label: {
                        DieView(face: f, size: size, colorFace: t.game.mode.colorStyleFace,
                                shake: controller.rolled.indices.contains(f.id) && controller.rolled[f.id] ? controller.rollSeq : 0)
                    }
                    .buttonStyle(.plain)
                    .disabled(!f.enabled)
                }
            }
            .padding(.top, 12)
            .padding(.bottom, 14)
            let rb = t.rollButton
            Button {
                Haptics.roll()
                controller.roll()
            } label: {
                HStack(spacing: 6) {
                    Text(rb.label)
                    if let left = rb.left { Text("(\(left))").opacity(0.75).fontWeight(.semibold) }
                }
                .frame(minWidth: 180, minHeight: 22)
            }
            .buttonStyle(PrimaryButtonStyle())
            .disabled(!rb.enabled)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 12)
        .padding(.horizontal, 10)
        .background(
            RadialGradient(colors: [Theme.trayTop, Theme.trayBottom], center: .top, startRadius: 0, endRadius: 500),
            in: RoundedRectangle(cornerRadius: 16)
        )
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(Theme.line))
        .padding(.horizontal, 10)
        .padding(.bottom, 6)
    }

    @ViewBuilder private var toast: some View {
        if let text = controller.toast {
            Text(text)
                .font(.subheadline.weight(.bold))
                .lineLimit(2)
                .multilineTextAlignment(.center)
                .padding(.vertical, 8).padding(.horizontal, 14)
                .background(Theme.card, in: Capsule())
                .overlay(Capsule().stroke(Theme.yellow))
                .shadow(color: .black.opacity(0.4), radius: 12, y: 6)
                .padding(.top, 8).padding(.horizontal, 10)
                .transition(.move(edge: .top).combined(with: .opacity))
                .animation(.easeOut(duration: 0.2), value: controller.toast)
                .allowsHitTesting(false)
        }
    }

    @ViewBuilder private var connectionNote: some View {
        if let o = controller.online, !o.state.connected {
            Text("Reconnecting…")
                .font(.footnote.weight(.bold))
                .padding(.vertical, 6).padding(.horizontal, 12)
                .background(Theme.pink.opacity(0.9), in: Capsule())
                .foregroundStyle(Theme.onYellow)
                .padding(.bottom, 4)
        }
    }
}

struct Chip: View {
    let text: String
    var body: some View {
        Text(text)
            .font(.caption)
            .foregroundStyle(Theme.muted)
            .lineLimit(1)
            .padding(.vertical, 4).padding(.horizontal, 10)
            .background(Theme.card, in: Capsule())
            .overlay(Capsule().stroke(Theme.line))
    }
}

/// The status line, with the online turn clock ticking down.
struct StatusBar: View {
    let table: TableView
    let turnEndsAt: Int

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { _ in
            let s = table.status
            let left = turnEndsAt > 0 && !table.game.isOver ? max(0, Int((Double(turnEndsAt - nowMs()) / 1000).rounded(.up))) : nil
            (Text(s.strong).bold().foregroundColor(Theme.text)
                + Text(s.rest).foregroundColor(s.mine ? Theme.text : Theme.muted)
                + Text(left.map { "  \($0)s" } ?? "").bold().foregroundColor((left ?? 99) <= 10 ? Theme.pink : Theme.yellow))
                .font(.subheadline)
                .frame(maxWidth: .infinity, minHeight: 22, alignment: .leading)
                .padding(.vertical, 8).padding(.horizontal, 12)
                .background(Theme.bg2, in: RoundedRectangle(cornerRadius: 10))
                .overlay(RoundedRectangle(cornerRadius: 10).stroke(s.mine ? Theme.yellow : Theme.line))
                .accessibilityAddTraits(.updatesFrequently)
        }
    }
}
