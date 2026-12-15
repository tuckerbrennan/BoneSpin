import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// Sign-in with BapStack Games accounts (shared with TileDrop): Cognito's hosted
/// pages with the authorization code flow and PKCE, the same as public/auth.js on
/// the website. The game server checks the ID token, so the app uses the
/// website's app client (tiledrop-web).
public struct CognitoConfig: Equatable, Sendable {
    public var domain: String
    public var clientId: String
    /// Must be registered as a callback URL on the app client.
    public var redirectURI: String
    public var scopes = "openid email profile"

    public init(domain: String, clientId: String, redirectURI: String) {
        self.domain = domain; self.clientId = clientId; self.redirectURI = redirectURI
    }

    /// The shared BapStack Games user pool (tiledrop-players, us-east-2). Not secret.
    /// `bonespin://auth` must be one of the app client's callback and sign-out URLs
    /// (deploy/cognito-urls.sh adds it).
    public static let bonespin = CognitoConfig(
        domain: "tiledrop-bapstack.auth.us-east-2.amazoncognito.com",
        clientId: "323b0msbllsogg9o3h0717nvvl",
        redirectURI: "bonespin://auth")
}

/// What the app keeps after signing in.
public struct AuthTokens: Codable, Equatable, Sendable {
    public var idToken: String
    public var refreshToken: String
    /// When the ID token expires, in ms since 1970.
    public var expiresAt: Int
    public var email: String
}

public enum AuthError: Error, Equatable, LocalizedError {
    case cancelled
    case stateMismatch
    case server(String)
    case badResponse

    public var errorDescription: String? {
        switch self {
        case .cancelled: return "Sign-in was cancelled."
        case .stateMismatch, .badResponse: return "Sign-in didn't finish. Please try again."
        case .server(let s): return s
        }
    }
}

/// One sign-in attempt's secrets: the PKCE verifier and the state value.
public struct PKCE: Equatable, Sendable {
    public var verifier: String
    public var state: String
    public var challenge: String { CognitoAuth.base64URL(SHA256.hash(Data(verifier.utf8))) }

    public init(verifier: String, state: String) { self.verifier = verifier; self.state = state }

    public static func make() -> PKCE {
        PKCE(verifier: CognitoAuth.randomString(), state: CognitoAuth.randomString())
    }
}

public enum CognitoAuth {
    /// The hosted sign-in (or sign-up) page to open in a browser sheet.
    public static func authorizeURL(_ config: CognitoConfig, pkce: PKCE, signUp: Bool = false) -> URL {
        var c = URLComponents()
        c.scheme = "https"
        c.host = config.domain
        c.path = signUp ? "/signup" : "/oauth2/authorize"
        c.queryItems = [
            URLQueryItem(name: "response_type", value: "code"),
            URLQueryItem(name: "client_id", value: config.clientId),
            URLQueryItem(name: "redirect_uri", value: config.redirectURI),
            URLQueryItem(name: "scope", value: config.scopes),
            URLQueryItem(name: "state", value: pkce.state),
            URLQueryItem(name: "code_challenge", value: pkce.challenge),
            URLQueryItem(name: "code_challenge_method", value: "S256"),
        ]
        return c.url!
    }

    /// Read the code from the callback URL the browser sheet returned.
    public static func code(fromCallback url: URL, pkce: PKCE) throws -> String {
        let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
        func value(_ k: String) -> String? { items.first { $0.name == k }?.value }
        if value("error") != nil { throw AuthError.cancelled }
        guard value("state") == pkce.state else { throw AuthError.stateMismatch }
        guard let code = value("code"), !code.isEmpty else { throw AuthError.badResponse }
        return code
    }

    public static func exchange(code: String, pkce: PKCE, config: CognitoConfig,
                                session: URLSession = .shared) async throws -> AuthTokens {
        let j = try await tokenCall(config, session: session, [
            "grant_type": "authorization_code", "code": code,
            "redirect_uri": config.redirectURI, "code_verifier": pkce.verifier,
        ])
        return try tokens(from: j, refresh: nil)
    }

    public static func refresh(_ t: AuthTokens, config: CognitoConfig,
                               session: URLSession = .shared) async throws -> AuthTokens {
        let j = try await tokenCall(config, session: session, ["grant_type": "refresh_token", "refresh_token": t.refreshToken])
        return try tokens(from: j, refresh: t.refreshToken)
    }

    /// Ask Cognito to forget a refresh token. Errors are ignored: the token expires anyway.
    public static func revoke(_ t: AuthTokens, config: CognitoConfig, session: URLSession = .shared) async {
        var req = URLRequest(url: URL(string: "https://\(config.domain)/oauth2/revoke")!)
        req.httpMethod = "POST"
        req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        req.httpBody = form(["token": t.refreshToken, "client_id": config.clientId])
        _ = try? await session.data(for: req)
    }

    /// True when the ID token has at least two minutes left (the website uses the same margin).
    public static func isFresh(_ t: AuthTokens, now: Int = nowMs()) -> Bool { t.expiresAt - now > 120_000 }

    /// The claims in a JWT's payload. Not verified: the server does that.
    public static func claims(_ jwt: String) -> [String: Any]? {
        let parts = jwt.split(separator: ".")
        guard parts.count >= 2 else { return nil }
        var s = parts[1].replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        while s.count % 4 != 0 { s += "=" }
        guard let d = Data(base64Encoded: s) else { return nil }
        return (try? JSONSerialization.jsonObject(with: d)) as? [String: Any]
    }

    public static func tokens(from j: [String: Any], refresh: String?) throws -> AuthTokens {
        guard let id = j["id_token"] as? String, let r = (j["refresh_token"] as? String) ?? refresh else {
            throw AuthError.badResponse
        }
        let c = claims(id) ?? [:]
        let exp = (c["exp"] as? NSNumber)?.intValue ?? 0
        return AuthTokens(idToken: id, refreshToken: r, expiresAt: exp * 1000, email: c["email"] as? String ?? "")
    }

    // MARK: Helpers

    static func base64URL(_ d: Data) -> String {
        d.base64EncodedString().replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }

    static func randomString() -> String {
        var g = SystemRandomNumberGenerator()
        return base64URL(Data((0..<32).map { _ in UInt8.random(in: 0...255, using: &g) }))
    }

    private static func form(_ params: [String: String]) -> Data {
        var allowed = CharacterSet.alphanumerics
        allowed.insert(charactersIn: "-._~")
        let body = params.sorted { $0.key < $1.key }.map { k, v in
            "\(k)=\(v.addingPercentEncoding(withAllowedCharacters: allowed) ?? v)"
        }.joined(separator: "&")
        return Data(body.utf8)
    }

    private static func tokenCall(_ config: CognitoConfig, session: URLSession, _ params: [String: String]) async throws -> [String: Any] {
        var req = URLRequest(url: URL(string: "https://\(config.domain)/oauth2/token")!)
        req.httpMethod = "POST"
        req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        var p = params
        p["client_id"] = config.clientId
        req.httpBody = form(p)
        let (data, response) = try await session.data(for: req)
        guard (response as? HTTPURLResponse)?.statusCode == 200,
              let j = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else {
            throw AuthError.server("Sign-in didn't finish. Please try again.")
        }
        return j
    }
}
