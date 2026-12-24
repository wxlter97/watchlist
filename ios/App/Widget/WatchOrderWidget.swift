import AppIntents
import SwiftUI
import WidgetKit

struct NextUpConfiguration: WidgetConfigurationIntent {
    static let title: LocalizedStringResource = "Qué sigue"
    static let description = IntentDescription("Lo siguiente por ver en una franquicia.")

    /// Sin elegir: la última en la que marcaste algo.
    @Parameter(title: "Franquicia") var franchise: FranchiseEntity?
}

struct NextUpEntry: TimelineEntry {
    let date: Date
    let franchise: WatchFranchise?
    let texts: Texts
    var posters: [String: UIImage] = [:]
}

struct NextUpProvider: AppIntentTimelineProvider {
    private static let sample = WatchFranchise(id: "marvel", name: "Marvel", color: "#E23636", watched: 12, total: 40, queue: [
        WatchItem(key: "a", title: "The Avengers", detail: "2012", poster: nil, path: "/"),
        WatchItem(key: "b", title: "Iron Man 3", detail: "2013", poster: nil, path: "/"),
        WatchItem(key: "c", title: "Thor: The Dark World", detail: "2013", poster: nil, path: "/"),
        WatchItem(key: "d", title: "Captain America: The Winter Soldier", detail: "2014", poster: nil, path: "/"),
    ])

    func placeholder(in context: Context) -> NextUpEntry { NextUpEntry(date: .now, franchise: Self.sample, texts: Texts(nil)) }

    func snapshot(for configuration: NextUpConfiguration, in context: Context) async -> NextUpEntry {
        let entry = await entry(for: configuration, family: context.family)
        return context.isPreview && entry.franchise == nil ? placeholder(in: context) : entry
    }

    func timeline(for configuration: NextUpConfiguration, in context: Context) async -> Timeline<NextUpEntry> {
        // La app lo refresca al cambiar algo; esto solo reintenta un póster que no cargó.
        Timeline(entries: [await entry(for: configuration, family: context.family)], policy: .after(.now + 6 * 3600))
    }

    private func entry(for configuration: NextUpConfiguration, family: WidgetFamily) async -> NextUpEntry {
        let snapshot = SnapshotStore.load()
        let franchises = snapshot?.franchises ?? []
        let franchise = configuration.franchise.flatMap { wanted in franchises.first { $0.id == wanted.id } }
            ?? franchises.first { !$0.queue.isEmpty } ?? franchises.first
        var entry = NextUpEntry(date: .now, franchise: franchise, texts: Texts(snapshot?.lang))
        let count = switch family {
        case .systemSmall, .systemMedium: 1
        case .systemLarge: 4
        default: 0
        }
        for item in franchise?.queue.prefix(count) ?? [] {
            if let image = await Posters.image(for: item) { entry.posters[item.key] = image }
        }
        return entry
    }
}

/// Pósters de TMDB guardados en el App Group: el widget los tiene también sin conexión.
enum Posters {
    static func image(for item: WatchItem) async -> UIImage? {
        guard let url = item.posterURL else { return nil }
        let folder = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup)?.appending(path: "Library/Caches/posters")
        let file = folder?.appending(path: url.lastPathComponent)
        if let file, let data = try? Data(contentsOf: file), let image = UIImage(data: data) { return image }
        guard let (data, response) = try? await URLSession.shared.data(from: url),
              (response as? HTTPURLResponse)?.statusCode == 200, let image = UIImage(data: data)
        else { return nil }
        if let folder, let file {
            try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            try? data.write(to: file)
        }
        return image
    }
}

// MARK: - Vistas (marca: esquinas rectas, bordes de 2 pt, amarillo Faro)

extension Color {
    static let faro = Color(red: 1, green: 219 / 255, blue: 0)
    static let tinta = Color(red: 17 / 255, green: 17 / 255, blue: 17 / 255)

    init(hex: String) {
        let value = UInt32(hex.trimmingCharacters(in: ["#"]), radix: 16) ?? 0xFFDB00
        self.init(red: Double(value >> 16 & 0xFF) / 255, green: Double(value >> 8 & 0xFF) / 255, blue: Double(value & 0xFF) / 255)
    }
}

struct PosterView: View {
    let image: UIImage?
    var body: some View {
        Group {
            if let image {
                Image(uiImage: image).resizable().widgetAccentedRenderingMode(.fullColor)
            } else {
                Rectangle().fill(.quaternary).overlay { Image(systemName: "film").foregroundStyle(.secondary) }
            }
        }
        .aspectRatio(2 / 3, contentMode: .fit)
        .overlay { Rectangle().strokeBorder(.primary, lineWidth: 2) }
        .accessibilityHidden(true)
    }
}

struct ProgressBar: View {
    let franchise: WatchFranchise
    var body: some View {
        GeometryReader { geo in
            Rectangle().fill(Color(hex: franchise.color)).frame(width: geo.size.width * franchise.progress)
        }
        .frame(height: 8)
        .background(.quaternary)
        .overlay { Rectangle().strokeBorder(.primary, lineWidth: 1.5) }
        .accessibilityHidden(true)
    }
}

struct MarkButton: View {
    let item: WatchItem
    let texts: Texts
    var size: CGFloat = 36
    var body: some View {
        Button(intent: MarkWatchedIntent(key: item.key)) {
            Image(systemName: "checkmark")
                .font(.system(size: size * 0.42, weight: .black))
                .foregroundStyle(Color.tinta)
                .frame(width: size, height: size)
                .background(Color.faro)
                .overlay { Rectangle().strokeBorder(Color.tinta, lineWidth: 2) }
        }
        .buttonStyle(.plain)
        .accessibilityLabel(texts.mark(item.title))
    }
}

struct Header: View {
    let franchise: WatchFranchise
    let texts: Texts
    var body: some View {
        HStack(spacing: 4) {
            Text(franchise.name).fontWeight(.black).lineLimit(1)
            Spacer(minLength: 4)
            Text(texts.count(franchise)).fontDesign(.monospaced).fontWeight(.bold).foregroundStyle(.secondary)
        }
        .font(.caption)
        .textCase(.uppercase)
    }
}

struct NextUpView: View {
    @Environment(\.widgetFamily) private var family
    let entry: NextUpEntry
    private var texts: Texts { entry.texts }

    var body: some View {
        if let franchise = entry.franchise {
            content(franchise).widgetURL((franchise.queue.first?.url).flatMap { family == .systemLarge ? nil : $0 } ?? franchise.url)
        } else {
            Text(texts.empty).font(.callout.weight(.semibold)).multilineTextAlignment(.center)
        }
    }

    @ViewBuilder private func content(_ f: WatchFranchise) -> some View {
        switch family {
        case .accessoryInline:
            Text("\(texts.upNext): \(f.queue.first?.title ?? texts.caughtUp)")
        case .accessoryCircular:
            Gauge(value: f.progress) { Text(f.name) } currentValueLabel: { Text(f.progress, format: .percent.precision(.fractionLength(0))) }
                .gaugeStyle(.accessoryCircularCapacity)
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 1) {
                Text(f.name).font(.caption2.weight(.bold)).textCase(.uppercase).widgetAccentable().lineLimit(1)
                Text(f.queue.first?.title ?? texts.caughtUp).font(.headline).lineLimit(1)
                Text(f.queue.first?.detail ?? texts.count(f)).font(.caption).foregroundStyle(.secondary).lineLimit(1)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        case .systemSmall: small(f)
        case .systemLarge: large(f)
        default: medium(f)
        }
    }

    private func small(_ f: WatchFranchise) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Header(franchise: f, texts: texts)
            if let item = f.queue.first {
                HStack(alignment: .bottom) {
                    PosterView(image: entry.posters[item.key])
                    Spacer()
                    MarkButton(item: item, texts: texts)
                }
                Text(item.title).font(.footnote.weight(.bold)).lineLimit(2).minimumScaleFactor(0.85)
            } else {
                Spacer()
                Text(texts.caughtUp).font(.headline)
                Spacer()
            }
            ProgressBar(franchise: f)
        }
    }

    private func medium(_ f: WatchFranchise) -> some View {
        HStack(spacing: 14) {
            if let item = f.queue.first { PosterView(image: entry.posters[item.key]) }
            VStack(alignment: .leading, spacing: 4) {
                Header(franchise: f, texts: texts)
                Spacer(minLength: 0)
                if let item = f.queue.first {
                    HStack(alignment: .center, spacing: 8) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(texts.upNext).font(.caption2).textCase(.uppercase).fontDesign(.monospaced).foregroundStyle(.secondary)
                            Text(item.title).font(.headline).fontWeight(.heavy).lineLimit(2).minimumScaleFactor(0.85)
                            Text(item.detail).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                        }
                        Spacer(minLength: 0)
                        MarkButton(item: item, texts: texts, size: 44)
                    }
                } else {
                    Text(texts.caughtUp).font(.title3.weight(.heavy))
                }
                Spacer(minLength: 0)
                ProgressBar(franchise: f)
            }
        }
    }

    private func large(_ f: WatchFranchise) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Header(franchise: f, texts: texts)
            ProgressBar(franchise: f)
            if f.queue.isEmpty {
                Spacer()
                Text(texts.caughtUp).font(.title2.weight(.heavy)).frame(maxWidth: .infinity)
            }
            ForEach(f.queue.prefix(4), id: \.key) { item in
                HStack(spacing: 10) {
                    Link(destination: item.url) {
                        HStack(spacing: 10) {
                            PosterView(image: entry.posters[item.key])
                            VStack(alignment: .leading, spacing: 2) {
                                Text(item.title).font(.subheadline.weight(.bold)).lineLimit(2)
                                Text(item.detail).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                            }
                            Spacer(minLength: 0)
                        }
                    }
                    MarkButton(item: item, texts: texts)
                }
                .frame(maxHeight: 64)
            }
            Spacer(minLength: 0)
        }
    }
}

struct NextUpWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "NextUp", intent: NextUpConfiguration.self, provider: NextUpProvider()) { entry in
            NextUpView(entry: entry).containerBackground(for: .widget) { Color("WidgetBackground") }
        }
        .configurationDisplayName("Qué sigue")
        .description("Lo siguiente por ver y tu progreso. Márcalo como visto sin abrir la app.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryInline, .accessoryCircular, .accessoryRectangular])
    }
}

@main
struct WatchOrderWidgets: WidgetBundle {
    var body: some Widget { NextUpWidget() }
}
