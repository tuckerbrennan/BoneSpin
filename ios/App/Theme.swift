import SwiftUI

extension Color {
    init(hex: UInt32, opacity: Double = 1) {
        self.init(.sRGB,
                  red: Double((hex >> 16) & 0xFF) / 255,
                  green: Double((hex >> 8) & 0xFF) / 255,
                  blue: Double(hex & 0xFF) / 255,
                  opacity: opacity)
    }
}

/// BoneSpin's colors, taken from public/style.css so the app and the website
/// look like the same game (and like TileDrop: dark purple, purple moon).
enum Theme {
    static let bg = Color(hex: 0x14121F)
    static let bg2 = Color(hex: 0x1D1A2E)
    static let card = Color(hex: 0x241F3A)
    static let line = Color(hex: 0x3A3358)
    static let text = Color(hex: 0xF4F1FF)
    static let muted = Color(hex: 0xB3ABD1)
    static let yellow = Color(hex: 0xFFCC4D)
    static let pink = Color(hex: 0xFF5D8F)
    static let cyan = Color(hex: 0x4DD6FF)
    static let purple = Color(hex: 0x8B5CF6)
    static let ivory = Color(hex: 0xFBF6EA)
    static let ivoryTop = Color(hex: 0xFFFDF6)
    static let ivoryEdge = Color(hex: 0xD9CFB6)
    static let pip = Color(hex: 0x231D33)
    static let onYellow = Color(hex: 0x1A1426)
    static let trayTop = Color(hex: 0x2C2450)
    static let trayBottom = Color(hex: 0x1B1730)
    static let powerTop = Color(hex: 0x7B5CFF)
    static let powerBottom = Color(hex: 0x4A2FB8)
    static let moonFill = Color(hex: 0x8B5CF6)
    static let moonEdge = Color(hex: 0xC4B5FD)
    static let blush = Color(hex: 0xF9A8D4)

    /// Colors mode: the pips take the face's color.
    static func pipColor(_ name: String?) -> Color {
        switch name {
        case "red": return Color(hex: 0xD6304F)
        case "green": return Color(hex: 0x1F9A5A)
        default: return pip
        }
    }

    /// Rainbow: the whole die takes its color (face, pips).
    static func faceColors(_ name: String) -> (Color, Color) {
        switch name {
        case "red": return (Color(hex: 0xE0475B), .white)
        case "blue": return (Color(hex: 0x3B7BE0), .white)
        case "green": return (Color(hex: 0x2FA36B), .white)
        case "yellow": return (Color(hex: 0xF2C230), Color(hex: 0x2A2140))
        case "purple": return (Color(hex: 0x8F5BD6), .white)
        default: return (ivory, pip)
        }
    }
}

struct PrimaryButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.headline)
            .padding(.vertical, 12).padding(.horizontal, 16)
            .foregroundStyle(Theme.onYellow)
            .background(Theme.yellow.opacity(isEnabled ? 1 : 0.4), in: RoundedRectangle(cornerRadius: 12))
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
    }
}

struct SecondaryButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.subheadline.weight(.bold))
            .padding(.vertical, 10).padding(.horizontal, 14)
            .background(Theme.card, in: RoundedRectangle(cornerRadius: 10))
            .overlay(RoundedRectangle(cornerRadius: 10).stroke(Theme.line))
            .opacity(configuration.isPressed ? 0.7 : isEnabled ? 1 : 0.4)
    }
}

/// A rounded panel like the website's start menu and lobby.
struct CardBox<Content: View>: View {
    @ViewBuilder var content: Content
    var body: some View {
        VStack(alignment: .leading, spacing: 14) { content }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(16)
            .background(Theme.card, in: RoundedRectangle(cornerRadius: 16))
            .overlay(RoundedRectangle(cornerRadius: 16).stroke(Theme.line))
    }
}

/// The purple moon (public/assets/moon.svg), drawn so it stays crisp at any size.
struct MoonFace: View {
    var body: some View {
        Canvas { ctx, size in
            let s = min(size.width, size.height) / 32
            func p(_ x: Double, _ y: Double) -> CGPoint { CGPoint(x: x * s, y: y * s) }
            // The crescent: a disc with a smaller disc taken out of its upper right.
            var crescent = Path()
            crescent.addEllipse(in: CGRect(x: 4 * s, y: 4 * s, width: 24 * s, height: 24 * s))
            let bite = Path(ellipseIn: CGRect(x: 14 * s, y: 1 * s, width: 20 * s, height: 20 * s))
            let shape = crescent.subtracting(bite)
            ctx.fill(shape, with: .color(Theme.moonFill))
            ctx.stroke(shape, with: .color(Theme.moonEdge), lineWidth: 0.9 * s)
            // Eye, winking eye, smile, cheek, and a sparkle.
            ctx.fill(Path(ellipseIn: CGRect(x: 6.35 * s, y: 11.05 * s, width: 2.5 * s, height: 2.5 * s)), with: .color(.white))
            var wink = Path()
            wink.move(to: p(10.3, 12.9)); wink.addQuadCurve(to: p(13.3, 12.9), control: p(11.8, 11.2))
            ctx.stroke(wink, with: .color(.white), style: StrokeStyle(lineWidth: 1.4 * s, lineCap: .round))
            var smile = Path()
            smile.move(to: p(7.8, 17.6)); smile.addQuadCurve(to: p(14.4, 17.8), control: p(11, 21))
            ctx.stroke(smile, with: .color(.white), style: StrokeStyle(lineWidth: 1.5 * s, lineCap: .round))
            ctx.fill(Path(ellipseIn: CGRect(x: 5.6 * s, y: 14.2 * s, width: 2.4 * s, height: 2.4 * s)), with: .color(Theme.blush.opacity(0.85)))
            var star = Path()
            star.move(to: p(26, 6.5))
            for (x, y) in [(26.7, 8.1), (28.3, 8.8), (26.7, 9.5), (26, 11.1), (25.3, 9.5), (23.7, 8.8), (25.3, 8.1)] { star.addLine(to: p(x, y)) }
            star.closeSubpath()
            ctx.fill(star, with: .color(Theme.moonEdge))
        }
        .accessibilityHidden(true)
    }
}
