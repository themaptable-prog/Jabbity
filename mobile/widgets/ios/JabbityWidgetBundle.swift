import SwiftUI
import WidgetKit
import AppIntents
import UIKit

struct JabbityWidgetEntry: TimelineEntry {
    let date: Date
    let snapshot: WidgetSnapshot
    let camera: WidgetCamera
}
struct JabbityWidgetProvider: TimelineProvider {
    func placeholder(in context: Context) -> JabbityWidgetEntry { JabbityWidgetEntry(date: Date(), snapshot: .empty, camera: WidgetCamera()) }
    func getSnapshot(in context: Context, completion: @escaping (JabbityWidgetEntry) -> Void) { completion(entry()) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<JabbityWidgetEntry>) -> Void) {
        let current = entry()
        completion(Timeline(entries: [current], policy: .after(current.date.addingTimeInterval(30 * 60))))
    }
    private func entry() -> JabbityWidgetEntry {
        JabbityWidgetEntry(date: Date(), snapshot: WidgetStorage.snapshot(), camera: WidgetStorage.camera())
    }
}
struct WidgetCameraIntent: AppIntent {
    static var title: LocalizedStringResource = "Adjust body widget view"
    static var openAppWhenRun: Bool = false
    @Parameter(title: "Camera adjustment") var operation: String
    init() {}
    init(_ operation: String) { self.operation = operation }
    func perform() async throws -> some IntentResult {
        var camera = WidgetStorage.camera()
        camera.apply(operation)
        WidgetStorage.save(camera)
        WidgetCenter.shared.reloadTimelines(ofKind: "JabbityBody")
        return .result()
    }
}

struct JabbityAgendaView: View {
    let entry: JabbityWidgetEntry
    @Environment(\.widgetFamily) private var family
    private var count: Int { family == .systemLarge ? 6 : family == .systemMedium ? 3 : 1 }
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Jabbity · Reminders").font(.headline).lineLimit(1)
            if !entry.snapshot.enabled {
                Text("Enable widgets in Jabbity settings.").font(.caption).foregroundStyle(.secondary)
            } else if let rows = entry.snapshot.agenda, !rows.isEmpty {
                ForEach(Array(rows.prefix(count))) { row in
                    Link(destination: WidgetStorage.url(row.route)) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text((row.date <= entry.date ? "Due · " : "") + row.date.formatted(date: .abbreviated, time: .shortened))
                                .font(.caption2).foregroundStyle(Color.blue).lineLimit(1)
                            Text(row.title + (row.label.isEmpty ? "" : " · " + row.label))
                                .font(.subheadline.weight(.semibold)).lineLimit(1)
                        }.frame(maxWidth: .infinity, alignment: .leading)
                    }
                }
            } else {
                Text("No upcoming reminders").font(.caption).foregroundStyle(.secondary)
            }
            Spacer(minLength: 0)
            if let date = entry.snapshot.date {
                Text("Updated " + date.formatted(date: .abbreviated, time: .shortened))
                    .font(.caption2).foregroundStyle(.secondary).lineLimit(1)
            } else { Text("Open Jabbity").font(.caption2).foregroundStyle(.secondary) }
        }.containerBackground(.fill.tertiary, for: .widget)
            .widgetURL(WidgetStorage.url(family == .systemSmall ? entry.snapshot.agenda?.first?.route ?? "agenda" : "agenda"))
            .privacySensitive()
    }
}
struct JabbityBodyView: View {
    let entry: JabbityWidgetEntry
    @Environment(\.widgetFamily) private var family
    var image: UIImage? {
        guard entry.snapshot.enabled,
              let str = entry.camera.back ? entry.snapshot.back : entry.snapshot.front,
              let bytes = Data(base64Encoded: str), let src = UIImage(data: bytes),
              let cg = src.cgImage else { return nil }
        let z = CGFloat(entry.camera.zoom)
        let w = CGFloat(cg.width), h = CGFloat(cg.height), cw = w / z, ch = h / z
        let left = min(w - cw, max(0, (w-cw)/2 + CGFloat(entry.camera.x)*w/8))
        let top = min(h - ch, max(0, (h-ch)/2 + CGFloat(entry.camera.y)*h/8))
        guard let cropped = cg.cropping(to: CGRect(x: left, y: top, width: cw, height: ch).integral) else { return nil }
        return UIImage(cgImage: cropped)
    }
    func control(_ symbol: String, _ operation: String, _ label: String) -> some View {
        Button(intent: WidgetCameraIntent(operation)) {
            Image(systemName: symbol).font(.system(size: 15, weight: .medium))
                .frame(maxWidth: .infinity, minHeight: 30)
        }.buttonStyle(.borderless).accessibilityLabel(label)
    }
    @ViewBuilder var map: some View {
        if let image {
            Link(destination: WidgetStorage.url(entry.camera.back ? "body:back" : "body")) {
                Image(uiImage: image).resizable().scaledToFit()
                    .frame(maxWidth: .infinity,maxHeight: .infinity)
                    .accessibilityLabel("Body marker map. Open Jabbity.")
            }
        } else {
            Text("Enable widgets in Jabbity settings.").font(.caption).foregroundStyle(.secondary)
                .frame(maxWidth: .infinity,maxHeight: .infinity)
        }
    }
    var controls: some View {
        VStack(spacing: 4) {
            Text((entry.camera.back ? "Back" : "Front") + " · \(entry.camera.zoom)×").font(.caption2)
            HStack(spacing: 4) {
                control("arrow.left.arrow.right","side","Switch front or back")
                control("minus.magnifyingglass","out","Zoom out")
                control("plus.magnifyingglass","in","Zoom in")
            }
            HStack(spacing: 4) {
                control("arrow.left","left","Pan left")
                control("arrow.up","up","Pan up")
                control("house","reset","Reset camera")
                control("arrow.down","down","Pan down")
                control("arrow.right","right","Pan right")
            }
        }
    }
    var body: some View {
        VStack(spacing: 4) {
            Text("Jabbity · Body").font(.headline).lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
            if family == .systemMedium {
                HStack(spacing: 6) { map.frame(maxWidth: 90); controls }
            } else {
                map
                controls
            }
            if let date = entry.snapshot.date {
                Text("Updated " + date.formatted(date: .abbreviated, time: .shortened))
                    .font(.caption2).foregroundStyle(.secondary).lineLimit(1)
            }
        }.containerBackground(.fill.tertiary, for: .widget)
            .widgetURL(WidgetStorage.url(entry.camera.back ? "body:back" : "body"))
            .privacySensitive()
    }
}
struct JabbityAgendaWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "JabbityAgenda", provider: JabbityWidgetProvider()) { JabbityAgendaView(entry: $0) }
            .configurationDisplayName("Jabbity reminders")
            .description("Upcoming actionable reminder times. Tap to review in Jabbity.")
            .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}
struct JabbityBodyWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "JabbityBody", provider: JabbityWidgetProvider()) { JabbityBodyView(entry: $0) }
            .configurationDisplayName("Jabbity body")
            .description("Read-only body map. Change side, zoom and pan without recording.")
            .supportedFamilies([.systemMedium, .systemLarge])
    }
}
@main struct JabbityWidgetBundle: WidgetBundle {
    var body: some Widget { JabbityAgendaWidget(); JabbityBodyWidget() }
}
