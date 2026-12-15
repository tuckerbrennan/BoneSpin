import BoneSpinKit
import Foundation

/// What the app remembers on this device (UserDefaults), like the website's
/// localStorage: your choices, and the game in progress.
enum Keys {
    static let name = "bonespin.name"
    static let mode = "bonespin.mode"
    static let opponents = "bonespin.opponents"
    static let skill = "bonespin.skill"
    static let speed = "bonespin.speed"          // human | fast
    static let turnSeconds = "bonespin.turnSeconds"
    static let botSkill = "bonespin.botSkill"    // the lobby's Add bot choice
    static let session = "bonespin.session"      // the server's session token
    static let localGame = "bonespin.localGame"
    static func setting(_ mode: String, _ id: String) -> String { "bonespin.set.\(mode).\(id)" }
    static func best(_ mode: String) -> String { "bonespin.best.\(mode)" }
}

enum Store {
    static var d: UserDefaults { .standard }

    static var name: String {
        let n = (d.string(forKey: Keys.name) ?? "").trimmingCharacters(in: .whitespaces)
        return n.isEmpty ? "You" : String(n.prefix(16))
    }

    /// A mode's settings as last chosen (defaults for the rest).
    static func settings(for mode: Mode) -> Settings {
        var s: Settings = [:]
        for o in mode.settings { s[o.id] = d.string(forKey: Keys.setting(mode.id, o.id)) ?? o.defaultValue }
        return s
    }

    static func save(settings: Settings, for mode: String) {
        for (k, v) in settings { d.set(v, forKey: Keys.setting(mode, k)) }
    }

    // MARK: The game on this device, saved after every move

    static var savedGame: SavedLocalGame? {
        guard let data = d.data(forKey: Keys.localGame),
              let s = try? JSONDecoder().decode(SavedLocalGame.self, from: data),
              s.game.status == "playing" else { return nil }
        return s
    }

    static func saveGame(_ s: SavedLocalGame?) {
        if let s, let data = try? JSONEncoder().encode(s) { d.set(data, forKey: Keys.localGame) }
        else { d.removeObject(forKey: Keys.localGame) }
    }
}
