import AppIntents

/// "¿Qué sigue en Marvel?": responde sin abrir la app.
struct NextUpIntent: AppIntent {
    static let title: LocalizedStringResource = "Qué sigue"
    static let description = IntentDescription("Dice qué toca ver en una franquicia, según el orden que elegiste.")

    @Parameter(title: "Franquicia") var franchise: FranchiseEntity?

    static var parameterSummary: some ParameterSummary { Summary("Qué sigue en \(\.$franchise)") }

    func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        let snapshot = SnapshotStore.load()
        let texts = Texts(snapshot?.lang)
        let franchises = snapshot?.franchises ?? []
        // Sin elegir ninguna: la última en la que marcaste algo que todavía tenga pendientes.
        let chosen = franchise.map { wanted in franchises.first { $0.id == wanted.id } } ?? franchises.first { !$0.queue.isEmpty }
        guard let chosen else { return .result(value: "", dialog: "\(franchises.isEmpty ? texts.empty : texts.caughtUp)") }
        guard let item = chosen.queue.first else { return .result(value: "", dialog: "\(texts.done(chosen))") }
        return .result(value: item.title, dialog: "\(texts.next(item, in: chosen))")
    }
}

struct WatchOrderShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: NextUpIntent(),
            phrases: [
                "Qué sigue en \(.applicationName)",
                "Qué veo ahora en \(.applicationName)",
                "Qué sigue en \(\.$franchise) con \(.applicationName)",
            ],
            shortTitle: "Qué sigue",
            systemImageName: "play.rectangle"
        )
    }
}
