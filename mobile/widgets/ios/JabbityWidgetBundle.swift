import SwiftUI
import WidgetKit
import UIKit

struct JabbityWidgetEntry: TimelineEntry {
    let date: Date
    let snapshot: WidgetSnapshot
}
struct JabbityWidgetProvider: TimelineProvider {
    func placeholder(in context: Context) -> JabbityWidgetEntry { JabbityWidgetEntry(date: Date(), snapshot: .empty) }
    func getSnapshot(in context: Context, completion: @escaping (JabbityWidgetEntry) -> Void) { completion(entry()) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<JabbityWidgetEntry>) -> Void) {
        let current = entry()
        let refresh = current.date.addingTimeInterval(30 * 60)
        var times = (current.snapshot.agenda ?? []).prefix(6).map { $0.date }
        if let updated = current.snapshot.date { times.append(updated.addingTimeInterval(30 * 60)) }
        let changes = Set(times.filter { $0 > current.date && $0 <= refresh }).sorted()
        let entries = [current] + changes.map { JabbityWidgetEntry(date: $0, snapshot: current.snapshot) }
        completion(Timeline(entries: entries, policy: .after(refresh)))
    }
    private func entry() -> JabbityWidgetEntry {
        JabbityWidgetEntry(date: Date(), snapshot: WidgetStorage.snapshot())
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
                Text((entry.date.timeIntervalSince(date) >= 1800 ? "Refresh in app · " : "Updated ") + date.formatted(date: .abbreviated, time: .shortened))
                    .font(.caption2).foregroundStyle(.secondary).lineLimit(1)
            } else { Text("Open Jabbity").font(.caption2).foregroundStyle(.secondary) }
        }.containerBackground(.fill.tertiary, for: .widget)
            .widgetURL(WidgetStorage.url(family == .systemSmall ? entry.snapshot.agenda?.first?.route ?? "agenda" : "agenda"))
            .privacySensitive()
    }
}
struct JabbityBodyView: View {
    let entry: JabbityWidgetEntry
    var body: some View {
        VStack(spacing: 4) {
            if entry.snapshot.enabled, let capture = entry.snapshot.capture,
               let bytes = Data(base64Encoded: capture), let image = UIImage(data: bytes) {
                Image(uiImage: image).resizable().scaledToFit()
                    .accessibilityLabel("Last body view. Open Jabbity.")
                if let date = entry.snapshot.date {
                    Text((entry.date.timeIntervalSince(date) >= 1800 ? "Refresh in app · " : "Updated ") + date.formatted(date: .abbreviated, time: .shortened))
                        .font(.caption2).foregroundStyle(.secondary).lineLimit(1)
                }
            } else {
                Text("Open Body in Jabbity with widgets enabled.").font(.caption)
            }
        }.containerBackground(.fill.tertiary, for: .widget)
            .widgetURL(WidgetStorage.url(entry.snapshot.viewSide == "back" ? "body:back" : "body"))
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
            .description("Last body view. Tap to open the map in Jabbity.")
            .supportedFamilies([.systemMedium, .systemLarge])
    }
}
@main struct JabbityWidgetBundle: WidgetBundle {
    var body: some Widget { JabbityAgendaWidget(); JabbityBodyWidget() }
}
