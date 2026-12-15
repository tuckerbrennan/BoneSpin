import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// A WebSocket connection to the BoneSpin game server, like NetClient in
/// public/net.js: reconnects with backoff, sends the greeting (hello) before
/// anything queued while offline, matches each move with the server's answer,
/// and checks the line when the app comes back to the foreground (nudge).
public actor OnlineConnection {
    public enum Event: Equatable, Sendable {
        case connected
        case disconnected
        case message(ServerMessage)
    }

    /// Everything that happens on the connection, in order.
    public nonisolated let events: AsyncStream<Event>
    private let continuation: AsyncStream<Event>.Continuation

    private let url: URL
    private let origin: String?
    private let greet: @Sendable () async -> ClientMessage
    private let requestTimeout: TimeInterval
    private let delegate = SocketDelegate()
    private var session: URLSession?
    private var task: URLSessionWebSocketTask?
    private var ready = false
    private var queue: [Data] = []
    private var closed = false
    private var started = false
    private var retry = 0
    private var nextReq = 0
    private var pending: [Int: CheckedContinuation<ActResult, Never>] = [:]
    private var lastSend: Task<Void, Never>?

    /// - Parameters:
    ///   - origin: sent as the Origin header. The live server only accepts its own
    ///     web address (ALLOWED_ORIGINS in server.js), so the app sends that.
    ///   - greet: builds the hello message; called on every (re)connect so it can
    ///     fetch a fresh sign-in token.
    public init(url: URL, origin: String? = nil, requestTimeout: TimeInterval = 8,
                greet: @escaping @Sendable () async -> ClientMessage) {
        self.url = url
        self.origin = origin
        self.requestTimeout = requestTimeout
        self.greet = greet
        (events, continuation) = AsyncStream.makeStream(of: Event.self, bufferingPolicy: .unbounded)
    }

    public func start() {
        guard !started, !closed else { return }
        started = true
        delegate.owner = self
        session = URLSession(configuration: .default, delegate: delegate, delegateQueue: nil)
        open()
    }

    /// Send a message now, or as soon as the connection is back.
    public func send(_ message: ClientMessage) {
        let data = message.encoded()
        if ready, let task { transmit(data, on: task) } else { queue.append(data) }
    }

    /// Send a move and wait for the server's answer (at most `requestTimeout`).
    public func request(_ action: Action) async -> ActResult {
        await request(timeout: requestTimeout) { .act(action, req: $0) }
    }

    private func request(timeout: TimeInterval, _ make: (Int) -> ClientMessage) async -> ActResult {
        if closed { return .failure("Not connected") }
        nextReq += 1
        let req = nextReq
        let message = make(req)
        return await withCheckedContinuation { (c: CheckedContinuation<ActResult, Never>) in
            pending[req] = c
            send(message)
            Task { [weak self] in
                try? await Task.sleep(nanoseconds: UInt64(timeout * 1_000_000_000))
                await self?.expire(req)
            }
        }
    }

    /// Coming back to the app (app switch, phone unlocked): reconnect right away if
    /// the line is down. A socket that slept through a phone lock can look open but
    /// be dead, so ask the server, and reconnect if nothing comes back.
    public func nudge() async {
        guard started, !closed else { return }
        guard let t = task, ready else {
            retry = 0
            if task == nil { open() }
            return
        }
        let answer = await request(timeout: 4) { .ping(req: $0) }
        if answer == .failure("No answer from the server"), t === task {
            didClose(t)
        }
    }

    /// Hang up for good.
    public func close() {
        guard !closed else { return }
        closed = true
        ready = false
        task?.cancel(with: .goingAway, reason: nil)
        task = nil
        session?.invalidateAndCancel()
        session = nil
        for (_, c) in pending { c.resume(returning: .failure("Not connected")) }
        pending = [:]
        continuation.finish()
    }

    public var isConnected: Bool { ready }

    // MARK: - Internals

    private func open() {
        guard !closed, let session else { return }
        var request = URLRequest(url: url)
        if let origin { request.setValue(origin, forHTTPHeaderField: "Origin") }
        let t = session.webSocketTask(with: request)
        t.maximumMessageSize = 1 << 20
        task = t
        t.resume()
    }

    fileprivate func didOpen(_ t: URLSessionWebSocketTask) async {
        guard t === task, !closed else { return }
        let hello = await greet()
        // The greeting may have taken a moment (refreshing a sign-in): check again.
        guard t === task, !closed else { return }
        transmit(hello.encoded(), on: t)
        ready = true
        retry = 0
        continuation.yield(.connected)
        let q = queue
        queue = []
        q.forEach { transmit($0, on: t) }
        Task { await self.receive(on: t) }
    }

    private func receive(on t: URLSessionWebSocketTask) async {
        while t === task {
            do {
                let msg = try await t.receive()
                let data: Data
                switch msg {
                case .string(let s): data = Data(s.utf8)
                case .data(let d): data = d
                @unknown default: continue
                }
                handle(data)
            } catch {
                didClose(t)
                return
            }
        }
    }

    private func handle(_ data: Data) {
        guard let msg = try? ServerMessage.decode(data) else { return }
        if case let .result(req?, ok, error) = msg, let c = pending.removeValue(forKey: req) {
            c.resume(returning: ok ? .success : .failure(error ?? "That move isn't allowed"))
            return
        }
        continuation.yield(.message(msg))
    }

    fileprivate func didClose(_ t: URLSessionWebSocketTask) {
        guard t === task else { return }
        task = nil
        let wasReady = ready
        ready = false
        t.cancel()
        if wasReady { continuation.yield(.disconnected) }
        guard !closed else { return }
        let wait = min(8.0, 0.5 * pow(2.0, Double(retry)))
        retry += 1
        Task { [weak self] in
            try? await Task.sleep(nanoseconds: UInt64(wait * 1_000_000_000))
            await self?.reopen()
        }
    }

    private func reopen() {
        if task == nil { open() }
    }

    private func expire(_ req: Int) {
        pending.removeValue(forKey: req)?.resume(returning: .failure("No answer from the server"))
    }

    private func transmit(_ data: Data, on t: URLSessionWebSocketTask) {
        let text = String(decoding: data, as: UTF8.self)
        // One send at a time, in order: hello has to reach the server before anything queued.
        // A failed send shows up as a closed connection; the receive loop handles it.
        let previous = lastSend
        lastSend = Task {
            await previous?.value
            try? await t.send(.string(text))
        }
    }
}

/// URLSession's delegate, passing open and close back to the connection.
private final class SocketDelegate: NSObject, URLSessionWebSocketDelegate, @unchecked Sendable {
    weak var owner: OnlineConnection?

    func urlSession(_ session: URLSession, webSocketTask: URLSessionWebSocketTask, didOpenWithProtocol protocol: String?) {
        let owner = owner
        Task { await owner?.didOpen(webSocketTask) }
    }

    func urlSession(_ session: URLSession, webSocketTask: URLSessionWebSocketTask,
                    didCloseWith closeCode: URLSessionWebSocketTask.CloseCode, reason: Data?) {
        let owner = owner
        Task { await owner?.didClose(webSocketTask) }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        guard let ws = task as? URLSessionWebSocketTask else { return }
        let owner = owner
        Task { await owner?.didClose(ws) }
    }
}
