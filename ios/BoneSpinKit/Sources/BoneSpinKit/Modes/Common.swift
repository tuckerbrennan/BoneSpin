import Foundation

// Building blocks shared by the modes (public/modes/common.js).

let numberNames = ["", "Ones", "Twos", "Threes", "Fours", "Fives", "Sixes"]

/// A number box: adds up the dice showing `face`.
func numberBox(_ face: Int, help: String? = nil, expect: Double? = nil,
               score: (([Int], ScoreContext) -> Int)? = nil) -> Box {
    Box(id: numberNames[face].lowercased(), name: numberNames[face], section: .upper, face: face,
        help: help ?? "Add up the \(numberNames[face].lowercased()).", expect: expect,
        score: score ?? { d, _ in counts(d)[face] * face })
}

func numberBoxes() -> [Box] { (1...6).map { numberBox($0) } }

/// Two different pairs: those four dice.
func twoPairsScore(_ d: [Int], plus: Int = 0) -> Int {
    let k = kinds(d, 2)
    return k.count >= 2 ? (k[0] + k[1]) * 2 + plus : 0
}

func option(_ id: String, _ label: String, _ def: String, _ options: [(String, String)], help: String? = nil) -> SettingOption {
    SettingOption(id: id, label: label, defaultValue: def, options: options.map { SettingOption.Choice(value: $0.0, label: $0.1) }, help: help)
}

/// Every BoneSpin mode, in menu order (docs/design.md). Modes without rules yet
/// show as "coming soon".
public struct ModeEntry: Sendable {
    public var id: String
    public var name: String
    public var playable: Bool
}

public enum Modes {
    public static let menu: [ModeEntry] = [
        ("classic", "Classic"), ("triple", "Triple Play"), ("yacht", "Yacht"), ("nordic", "Nordic"),
        ("nordic-order", "Nordic in Order"), ("big-six", "Big Six"), ("generala", "Generala"),
        ("golden-fifty", "Golden Fifty"), ("colors", "Colors"), ("rainbow", "Rainbow"), ("balut", "Balut"),
        ("yamb", "Yamb"), ("cheerio", "Cheerio"), ("hooligan", "Hooligan"), ("crag", "Crag"),
        ("power-up", "Power Up"), ("grab-steal", "Grab and Steal"), ("little-spin", "Little Spin (kids)"),
        ("word-spin", "Word Spin"), ("shared-roll", "Shared Roll"),
    ].map { ModeEntry(id: $0.0, name: $0.1, playable: make($0.0) != nil) }

    public static var playable: [Mode] { menu.compactMap { make($0.id) } }

    /// The mode with this id, or Classic.
    public static func byId(_ id: String) -> Mode { make(id) ?? classic() }

    /// The mode with this id, or nil when it isn't playable.
    public static func make(_ id: String) -> Mode? {
        switch id {
        case "classic": return classic()
        case "triple": return triple()
        case "yacht": return yacht()
        case "nordic": return nordic()
        case "nordic-order": return nordicOrder()
        case "big-six": return bigSix()
        case "generala": return generala()
        case "golden-fifty": return goldenFifty()
        case "colors": return colors()
        case "rainbow": return rainbow()
        case "balut": return balut()
        case "yamb": return yamb()
        case "cheerio": return cheerio()
        case "hooligan": return hooligan()
        case "crag": return crag()
        case "power-up": return powerUp()
        default: return nil
        }
    }
}
