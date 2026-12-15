import BoneSpinKit
import SwiftUI

/// The scorecard, laid out like the website's: one-column modes show every
/// player side by side; many-column modes (Triple Play, Balut, Yamb) show one
/// player's card with tabs to switch. Rows grow to fill the height above the
/// tray, and scroll when there isn't room.
struct ScorecardView: View {
    let table: TableView
    @ObservedObject var controller: GameController
    @Binding var viewing: Int?

    private var view: Int { viewing ?? table.defaultView }

    var body: some View {
        let cols = table.dataColumns(view: view)
        let rows = table.rows
        let picking = table.picking
        let best = table.bestScore(picking)
        let calls = table.calls
        VStack(spacing: 8) {
            if table.multiColumn && table.game.s.players.count > 1 { tabs }
            GeometryReader { geo in
                let header: CGFloat = 36
                let footer: CGFloat = table.multiColumn ? 34 : 0
                let fit = (geo.size.height - header - footer - 2) / CGFloat(max(1, rows.count))
                let rowH = min(max(fit, 30), 56)
                let nameW = geo.size.width * 0.38
                let colW = (geo.size.width - nameW) / CGFloat(max(1, cols.count))
                VStack(spacing: 0) {
                    headerRow(cols, nameW: nameW, colW: colW).frame(height: header)
                    ScrollView(.vertical, showsIndicators: false) {
                        VStack(spacing: 0) {
                            ForEach(rows) { r in
                                row(r, cols, picking: picking, best: best, calls: calls, nameW: nameW, colW: colW)
                                    .frame(height: rowH)
                                Divider().overlay(Theme.line)
                            }
                            if table.multiColumn { footerRow.frame(height: footer) }
                        }
                    }
                    .scrollDisabled(fit >= 30)
                }
                .background(Theme.bg2)
                .clipShape(RoundedRectangle(cornerRadius: 14))
                .overlay(RoundedRectangle(cornerRadius: 14).stroke(Theme.line))
                .font(.system(size: rowH > 40 ? 17 : 14).monospacedDigit())
            }
        }
    }

    private var tabs: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 6) {
                ForEach(table.game.s.players.indices, id: \.self) { i in
                    let on = i == view
                    let turn = !table.game.isOver && i == table.game.s.turn
                    Button {
                        viewing = turn ? nil : i
                    } label: {
                        HStack(spacing: 4) {
                            if turn { Text("●").foregroundStyle(Theme.yellow) }
                            Text(table.nameOf(i))
                            Text(String(table.score(i))).foregroundStyle(Theme.yellow).monospacedDigit()
                        }
                        .font(.subheadline)
                        .foregroundStyle(on ? Theme.text : Theme.muted)
                        .padding(.vertical, 4).padding(.horizontal, 10)
                        .background(Theme.bg2, in: Capsule())
                        .overlay(Capsule().stroke(on ? Theme.yellow : Theme.line))
                    }
                    .buttonStyle(.plain)
                }
            }
        }
    }

    private func headerRow(_ cols: [TableView.DataColumn], nameW: CGFloat, colW: CGFloat) -> some View {
        HStack(spacing: 0) {
            Color.clear.frame(width: nameW)
            ForEach(cols) { d in
                Text(d.label)
                    .font(.caption.weight(.bold))
                    .foregroundStyle(d.active ? Theme.yellow : Theme.muted)
                    .lineLimit(1).truncationMode(.tail)
                    .frame(width: colW, height: 36)
                    .overlay(alignment: .bottom) { if d.active { Theme.yellow.frame(height: 3) } }
            }
        }
        .background(Theme.card)
    }

    @ViewBuilder
    private func row(_ r: TableView.Row, _ cols: [TableView.DataColumn], picking: [String: Option], best: Int,
                     calls: Set<String>, nameW: CGFloat, colW: CGFloat) -> some View {
        switch r {
        case let .box(id, name, help):
            HStack(spacing: 0) {
                Text(name).fontWeight(.semibold).lineLimit(1).minimumScaleFactor(0.75)
                    .padding(.leading, 8)
                    .frame(width: nameW, alignment: .leading)
                    .accessibilityHint(help)
                ForEach(cols) { d in
                    cell(box: id, d, picking: picking, best: best, calls: calls)
                        .frame(width: colW)
                        .frame(maxHeight: .infinity)
                        .background(d.active ? Theme.yellow.opacity(0.06) : .clear)
                }
            }
        case let .sum(id, label, total):
            HStack(spacing: 0) {
                Text(label).lineLimit(1).minimumScaleFactor(0.75)
                    .padding(.leading, 8)
                    .frame(width: nameW, alignment: .leading)
                ForEach(cols) { d in
                    Text(table.sumText(id, in: d)).lineLimit(1).minimumScaleFactor(0.6)
                        .frame(width: colW)
                }
            }
            .font(total ? .body.weight(.heavy).monospacedDigit() : .caption.monospacedDigit())
            .foregroundStyle(total ? Theme.text : Theme.muted)
            .frame(maxHeight: .infinity)
            .background(total ? Theme.card : Color.white.opacity(0.02))
        }
    }

    @ViewBuilder
    private func cell(box: String, _ d: TableView.DataColumn, picking: [String: Option], best: Int, calls: Set<String>) -> some View {
        let id = cellId(box, col: d.col, ncols: table.ncols)
        let fresh = controller.fresh == GameController.Fresh(player: d.player, cell: id)
        let called = d.active && table.game.s.called == id
        Group {
            switch table.show(box: box, in: d, picking: picking, best: best, calls: calls) {
            case .empty:
                Color.clear
            case .filled(let v):
                Text(String(v))
                    .fontWeight(fresh ? .heavy : .regular)
                    .foregroundStyle(fresh ? Theme.yellow : Theme.text)
            case let .pick(score, allowed, isBest):
                Button { controller.fill(id) } label: {
                    Text(String(score))
                        .fontWeight(.bold)
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .foregroundStyle(score == 0 ? Theme.muted : Theme.yellow)
                        .background(score == 0 ? Color.clear : Theme.yellow.opacity(isBest ? 0.24 : 0.1),
                                    in: RoundedRectangle(cornerRadius: 7))
                        .overlay(RoundedRectangle(cornerRadius: 7)
                            .strokeBorder(score == 0 ? Theme.line : Theme.yellow.opacity(0.6),
                                          style: StrokeStyle(lineWidth: 1, dash: isBest ? [] : [3, 2])))
                }
                .buttonStyle(.plain)
                .disabled(!allowed)
                .opacity(allowed ? 1 : 0.25)
                .padding(.vertical, 3).padding(.horizontal, 4)
                .accessibilityLabel("Score \(score) in \(table.cellName(id))")
            case .call:
                Button { controller.call(id) } label: {
                    Text("Call")
                        .font(.caption.weight(.bold))
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .foregroundStyle(Theme.cyan)
                        .background(Theme.cyan.opacity(0.08), in: RoundedRectangle(cornerRadius: 7))
                        .overlay(RoundedRectangle(cornerRadius: 7).stroke(Theme.cyan))
                }
                .buttonStyle(.plain)
                .padding(.vertical, 3).padding(.horizontal, 4)
                .accessibilityLabel("Call \(table.cellName(id))")
            }
        }
        .overlay { if called { RoundedRectangle(cornerRadius: 4).stroke(Theme.cyan, lineWidth: 2) } }
    }

    private var footerRow: some View {
        HStack {
            Text("Score").fontWeight(.heavy)
            Spacer()
            Text(String(table.score(view))).fontWeight(.heavy)
            if let pts = table.points(view) {
                Text("· \(pts) points").foregroundStyle(Theme.muted)
            }
        }
        .padding(.horizontal, 8)
        .frame(maxHeight: .infinity)
        .background(Theme.card)
    }
}
