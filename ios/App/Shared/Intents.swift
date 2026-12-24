import AppIntents

/// Una franquicia de "Continuar viendo", para elegirla en el widget o nombrarla en Siri.
struct FranchiseEntity: AppEntity {
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Franquicia"
    static let defaultQuery = FranchiseQuery()

    let id: String
    let name: String
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }

    init(_ franchise: WatchFranchise) {
        id = franchise.id
        name = franchise.name
    }
}

struct FranchiseQuery: EntityStringQuery {
    private var all: [FranchiseEntity] { (SnapshotStore.load()?.franchises ?? []).map(FranchiseEntity.init) }

    func entities(for identifiers: [String]) async throws -> [FranchiseEntity] { all.filter { identifiers.contains($0.id) } }
    func suggestedEntities() async throws -> [FranchiseEntity] { all }
    func entities(matching string: String) async throws -> [FranchiseEntity] {
        all.filter { $0.name.localizedStandardContains(string) }
    }
}

/// Botón del widget. La app guarda el cambio en la cuenta la próxima vez que se abre (NativeSync.tsx).
struct MarkWatchedIntent: AppIntent {
    static let title: LocalizedStringResource = "Marcar como visto"
    static let isDiscoverable = false

    @Parameter(title: "Título") var key: String

    init() {}
    init(key: String) { self.key = key }

    func perform() async throws -> some IntentResult {
        SnapshotStore.addPending(key)
        return .result()
    }
}
