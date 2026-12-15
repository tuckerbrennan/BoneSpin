import BoneSpinKit
import SwiftUI

/// The final scores, like the website's game-over panel.
struct GameOverView: View {
    @ObservedObject var controller: GameController
    var onClose: () -> Void
    var onPlayAgain: (() -> Void)?
    @Environment(\.dismiss) private var dismiss
    @State private var best = 0

    var body: some View {
        if let t = controller.table {
            let rows = t.game.standings
            let me = rows.first { $0.index == t.me }
            let hasPoints = rows.first?.points != nil
            let solo = t.game.s.players.count == 1
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    Text(t.gameOverTitle).font(.title.weight(.heavy))
                    Text(subtitle(t, me: me, solo: solo)).foregroundStyle(Theme.muted)
                    Grid(alignment: .leading, horizontalSpacing: 10, verticalSpacing: 8) {
                        GridRow {
                            Text("#"); Text("Player")
                            Text("Bonus").gridColumnAlignment(.trailing)
                            Text("Total").gridColumnAlignment(.trailing)
                            if hasPoints { Text("Points").gridColumnAlignment(.trailing) }
                        }
                        .font(.caption.weight(.bold)).foregroundStyle(Theme.muted)
                        Divider().overlay(Theme.line)
                        ForEach(rows, id: \.index) { r in
                            GridRow {
                                Text(String(r.place))
                                Text(r.name + (r.index == t.me && !solo ? " (you)" : "") + (r.instant ? " (served five-alike)" : ""))
                                Text(String(r.totals.bonus + r.totals.extra))
                                Text(String(r.totals.total))
                                if hasPoints { Text(r.points.map(String.init) ?? "") }
                            }
                            .foregroundStyle(r.place == 1 ? Theme.yellow : Theme.text)
                            .fontWeight(r.place == 1 ? .heavy : .regular)
                        }
                    }
                    .monospacedDigit()
                    buttons
                }
                .padding(20)
            }
            .background(Theme.bg2.ignoresSafeArea())
            .foregroundStyle(Theme.text)
            .onAppear {
                // Personal best on this device, per mode (as on the website).
                let key = Keys.best(t.game.mode.id)
                best = UserDefaults.standard.integer(forKey: key)
                if let me, me.totals.total > best { UserDefaults.standard.set(me.totals.total, forKey: key) }
            }
        }
    }

    private func subtitle(_ t: TableView, me: Game.Standing?, solo: Bool) -> String {
        let m = t.game.mode.name
        guard let me else { return "\(m), \(t.game.s.players.count) players." }
        if me.totals.total > best && best > 0 { return "A new personal best in \(m) (was \(best))." }
        if best > 0 { return "Your best in \(m): \(max(best, me.totals.total))." }
        return "\(m), \(t.game.s.players.count) player\(solo ? "" : "s")."
    }

    @ViewBuilder private var buttons: some View {
        VStack(spacing: 8) {
            if let o = controller.online {
                if o.state.isHost {
                    Button { dismiss(); o.again() } label: { Text("Play again (same room)").frame(maxWidth: .infinity) }
                        .buttonStyle(PrimaryButtonStyle())
                } else {
                    Text("The host can start another game in this room.").font(.footnote).foregroundStyle(Theme.muted)
                }
                Button { dismiss(); controller.leave(); onClose() } label: { Text("Leave room").frame(maxWidth: .infinity) }
                    .buttonStyle(SecondaryButtonStyle())
            } else {
                if let onPlayAgain {
                    Button { dismiss(); onPlayAgain() } label: { Text("Play again").frame(maxWidth: .infinity) }
                        .buttonStyle(PrimaryButtonStyle())
                }
                Button { dismiss(); onClose() } label: { Text("Change settings").frame(maxWidth: .infinity) }
                    .buttonStyle(SecondaryButtonStyle())
            }
            Button("Look at the card") { dismiss() }
                .foregroundStyle(Theme.cyan)
                .padding(.top, 4)
        }
        .padding(.top, 8)
    }
}

/// A mode's rules, in BoneSpin's own words (the same as the website's How to play).
struct RulesView: View {
    let mode: Mode
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    ForEach(Array(mode.rules.enumerated()), id: \.offset) { i, r in
                        HStack(alignment: .firstTextBaseline, spacing: 10) {
                            Text("\(i + 1).").foregroundStyle(Theme.muted).monospacedDigit()
                            Text(r)
                        }
                    }
                    Text("On the phone: tap dice to keep them (they lift up), tap Roll again, then tap a score on your card to fill that box.")
                        .font(.footnote).foregroundStyle(Theme.muted).padding(.top, 6)
                }
                .padding(20)
            }
            .background(Theme.bg.ignoresSafeArea())
            .foregroundStyle(Theme.text)
            .navigationTitle("How to play: \(mode.name)")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { Button("Done") { dismiss() } }
        }
    }
}
