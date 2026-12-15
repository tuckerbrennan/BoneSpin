import BoneSpinKit
import SwiftUI

/// One die: ivory with pips (colored pips in Colors, a colored die in Rainbow),
/// or the purple power die. Kept dice lift up with a cyan ring.
struct DieView: View {
    let face: DieFace
    var size: CGFloat
    var colorFace = false
    var shake = 0

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var angle = 0.0

    private static let pips: [Int: [Int]] = [1: [5], 2: [3, 7], 3: [3, 5, 7], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9]]

    var body: some View {
        ZStack {
            background
            if let p = face.power {
                Text(p).font(.system(size: size * 0.24, weight: .heavy)).foregroundStyle(.white)
                    .minimumScaleFactor(0.5).lineLimit(1).padding(4)
            } else if face.value > 0 {
                pipGrid
            }
        }
        .frame(width: size, height: size)
        .overlay(
            RoundedRectangle(cornerRadius: size * 0.22)
                .stroke(Theme.cyan, lineWidth: face.held ? 3 : 0)
        )
        .shadow(color: face.held ? Theme.cyan.opacity(0.55) : .black.opacity(0.4), radius: face.held ? 9 : 5, y: face.held ? 0 : 3)
        .offset(y: face.held ? -9 : 0)
        .rotationEffect(.degrees(angle))
        .overlay(alignment: .bottom) {
            if face.held || face.locked {
                Text(face.locked ? "set aside" : "kept")
                    .font(.system(size: 11, weight: .bold)).foregroundStyle(Theme.cyan)
                    .fixedSize()
                    .offset(y: 20)
            }
        }
        .animation(.easeOut(duration: 0.15), value: face.held)
        .onChange(of: shake) { _, _ in
            guard !reduceMotion else { return }
            withAnimation(.easeInOut(duration: 0.1)) { angle = -14 }
            withAnimation(.easeInOut(duration: 0.1).delay(0.1)) { angle = 10 }
            withAnimation(.easeInOut(duration: 0.1).delay(0.2)) { angle = -5 }
            withAnimation(.easeInOut(duration: 0.12).delay(0.3)) { angle = 0 }
        }
        .accessibilityElement()
        .accessibilityLabel(label)
        .accessibilityAddTraits(face.held ? [.isButton, .isSelected] : .isButton)
    }

    @ViewBuilder private var background: some View {
        let r = RoundedRectangle(cornerRadius: size * 0.22)
        if face.power != nil {
            if face.value == 0 { r.fill(Theme.powerTop.opacity(0.18)) }
            else { r.fill(LinearGradient(colors: [Theme.powerTop, Theme.powerBottom], startPoint: .topLeading, endPoint: .bottomTrailing)) }
        } else if face.value == 0 {
            r.fill(Color.white.opacity(0.08)).overlay(r.stroke(Color.white.opacity(0.14), lineWidth: 2))
        } else if colorFace, let c = face.color {
            r.fill(Theme.faceColors(c).0)
        } else {
            r.fill(LinearGradient(colors: [Theme.ivoryTop, Theme.ivory], startPoint: .topLeading, endPoint: .bottomTrailing))
                .shadow(color: Theme.ivoryEdge, radius: 0, y: 3)
        }
    }

    private var pipColor: Color {
        if colorFace, let c = face.color { return Theme.faceColors(c).1 }
        return Theme.pipColor(face.color)
    }

    private var pipGrid: some View {
        let on = Set(Self.pips[face.value] ?? [])
        let pad = size * 0.13
        let cell = (size - 2 * pad) / 3
        return VStack(spacing: 0) {
            ForEach(0..<3, id: \.self) { row in
                HStack(spacing: 0) {
                    ForEach(0..<3, id: \.self) { col in
                        Circle().fill(on.contains(row * 3 + col + 1) ? pipColor : .clear)
                            .frame(width: cell * 0.72, height: cell * 0.72)
                            .frame(width: cell, height: cell)
                    }
                }
            }
        }
        .padding(pad)
    }

    private var label: String {
        if let p = face.power { return p.isEmpty ? "Power die: not rolled" : "Power die: \(p)\(face.held ? ", kept" : "")" }
        if face.value == 0 { return "Die \(face.id + 1): not rolled" }
        return "Die \(face.id + 1): \(face.value)\(face.color.map { " " + $0 } ?? "")\(face.locked ? ", set aside" : face.held ? ", kept" : "")"
    }
}
