import AuthenticationServices
import Foundation
import Security
import SwiftUI
import BoneSpinKit
import UIKit

/// BapStack Games account sign-in (the same accounts as TileDrop): Cognito's
/// hosted pages in a browser sheet, tokens in the Keychain. The game server checks
/// the ID token. The email is only shown on this device, never sent to a room.
@MainActor
final class AuthManager: NSObject, ObservableObject {
    @Published private(set) var tokens: AuthTokens?
    @Published private(set) var busy = false

    private let config: CognitoConfig
    private var webSession: ASWebAuthenticationSession?
    private var refreshing: Task<AuthTokens?, Never>?

    init(config: CognitoConfig = .bonespin) {
        self.config = config
        tokens = TokenKeychain.load()
    }

    var isSignedIn: Bool { tokens != nil }
    var email: String? { tokens?.email }

    /// Opens the sign-in (or sign-up) page. Throws AuthError.cancelled if the player closes it.
    func signIn(signUp: Bool = false) async throws {
        busy = true
        defer { busy = false }
        let pkce = PKCE.make()
        let url = CognitoAuth.authorizeURL(config, pkce: pkce, signUp: signUp)
        let scheme = URL(string: config.redirectURI)?.scheme ?? "bonespin"
        let callback: URL = try await withCheckedThrowingContinuation { c in
            let s = ASWebAuthenticationSession(url: url, callbackURLScheme: scheme) { url, error in
                if let url { c.resume(returning: url); return }
                let cancelled = (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin
                c.resume(throwing: cancelled ? AuthError.cancelled : AuthError.badResponse)
            }
            s.presentationContextProvider = self
            // No shared browser cookie: signing out of the app really signs out,
            // and the next sign-in can use a different account.
            s.prefersEphemeralWebBrowserSession = true
            webSession = s
            if !s.start() { c.resume(throwing: AuthError.badResponse) }
        }
        webSession = nil
        let code = try CognitoAuth.code(fromCallback: callback, pkce: pkce)
        let t = try await CognitoAuth.exchange(code: code, pkce: pkce, config: config)
        store(t)
    }

    /// A fresh ID token for the game server (refreshed if it's about to expire), or nil if signed out.
    func idToken() async -> String? {
        guard let t = tokens else { return nil }
        if CognitoAuth.isFresh(t) { return t.idToken }
        if refreshing == nil {
            let config = config
            refreshing = Task { try? await CognitoAuth.refresh(t, config: config) }
        }
        let fresh = await refreshing?.value
        refreshing = nil
        if let fresh {
            store(fresh)
            return fresh.idToken
        }
        // The refresh token was revoked or expired: the player has to sign in again.
        store(nil)
        return nil
    }

    func signOut() async {
        let t = tokens
        store(nil)
        if let t { await CognitoAuth.revoke(t, config: config) }
    }

    private func store(_ t: AuthTokens?) {
        tokens = t
        TokenKeychain.save(t)
    }
}

extension AuthManager: ASWebAuthenticationPresentationContextProviding {
    nonisolated func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        MainActor.assumeIsolated {
            let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
            return scenes.flatMap(\.windows).first(where: \.isKeyWindow) ?? ASPresentationAnchor()
        }
    }
}

/// The signed-in player's tokens, kept in the Keychain (this device only).
enum TokenKeychain {
    private static let query: [String: Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: "com.bapstack.bonespin.auth",
        kSecAttrAccount as String: "tokens",
    ]

    static func load() -> AuthTokens? {
        var q = query
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let data = out as? Data else { return nil }
        return try? JSONDecoder().decode(AuthTokens.self, from: data)
    }

    static func save(_ t: AuthTokens?) {
        SecItemDelete(query as CFDictionary)
        guard let t, let data = try? JSONEncoder().encode(t) else { return }
        var q = query
        q[kSecValueData as String] = data
        q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemAdd(q as CFDictionary, nil)
    }
}
