import Foundation

// Lo que la app deja para el widget y Siri (src/lib/native/snapshot.ts genera el JSON). Ambos lo leen
// del App Group: no tienen el catálogo ni la sesión.

let appGroup = "group.dev.wxlter.watchorder"

struct WatchItem: Codable, Hashable, Sendable {
    let key: String
    let title: String
    let detail: String
    let poster: String?
    let path: String

    var url: URL { URL(string: "watchorder://open\(path)") ?? URL(string: "watchorder://open/")! }
    var posterURL: URL? { poster.flatMap { URL(string: "https://image.tmdb.org/t/p/w342\($0)") } }
}

struct WatchFranchise: Codable, Hashable, Sendable {
    let id: String
    let name: String
    let color: String
    let watched: Int
    let total: Int
    let queue: [WatchItem]

    var url: URL { URL(string: "watchorder://open/f/\(id)") ?? URL(string: "watchorder://open/")! }
    var progress: Double { total > 0 ? min(1, Double(watched) / Double(total)) : 0 }
}

struct WatchSnapshot: Codable, Sendable {
    let version: Int
    let lang: String
    let franchises: [WatchFranchise]
}

enum SnapshotStore {
    private static let snapshotKey = "snapshot"
    private static let pendingKey = "pendingMarks"
    private static var defaults: UserDefaults? { UserDefaults(suiteName: appGroup) }

    static func save(json: String) throws {
        let data = Data(json.utf8)
        // Un JSON con otra forma dejaría el widget vacío: mejor fallar aquí.
        _ = try JSONDecoder().decode(WatchSnapshot.self, from: data)
        defaults?.set(data, forKey: snapshotKey)
    }

    /// Lo último que guardó la app, con lo marcado desde el widget ya descontado.
    static func load() -> WatchSnapshot? {
        guard let data = defaults?.data(forKey: snapshotKey),
              let snapshot = try? JSONDecoder().decode(WatchSnapshot.self, from: data)
        else { return nil }
        let pending = Set(pendingMarks)
        guard !pending.isEmpty else { return snapshot }
        return WatchSnapshot(version: snapshot.version, lang: snapshot.lang, franchises: snapshot.franchises.map { f in
            let queue = f.queue.filter { !pending.contains($0.key) }
            return WatchFranchise(id: f.id, name: f.name, color: f.color,
                                  watched: min(f.total, f.watched + f.queue.count - queue.count), total: f.total, queue: queue)
        })
    }

    static var pendingMarks: [String] { defaults?.stringArray(forKey: pendingKey) ?? [] }

    static func addPending(_ key: String) {
        let current = pendingMarks
        if !current.contains(key) { defaults?.set(current + [key], forKey: pendingKey) }
    }

    static func clearPending(_ keys: [String]) {
        defaults?.set(pendingMarks.filter { !keys.contains($0) }, forKey: pendingKey)
    }
}

/// Textos del widget y de Siri en el idioma elegido en la app.
struct Texts {
    let english: Bool
    init(_ lang: String?) { english = lang == "en" }

    var upNext: String { english ? "Up next" : "Sigue" }
    var caughtUp: String { english ? "You're all caught up" : "Estás al día" }
    var empty: String { english ? "Follow a franchise in the app" : "Sigue una franquicia en la app" }
    func mark(_ title: String) -> String { english ? "Mark \(title) as watched" : "Marcar \(title) como visto" }
    func count(_ f: WatchFranchise) -> String { "\(f.watched)/\(f.total)" }
    func next(_ item: WatchItem, in f: WatchFranchise) -> String {
        english ? "Up next in \(f.name): \(item.title), \(item.detail)." : "En \(f.name) sigue \(item.title), \(item.detail)."
    }
    func done(_ f: WatchFranchise) -> String {
        english ? "You're all caught up with \(f.name)." : "Estás al día con \(f.name)."
    }
}
