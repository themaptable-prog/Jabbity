import Foundation
import WidgetKit

struct WidgetReminder: Codable, Identifiable {
    var when: Double
    var title: String
    var label: String
    var route: String
    var id: String { route }
    var date: Date { Date(timeIntervalSince1970: when / 1000) }
}
struct WidgetSnapshot: Codable {
    var schema: Int
    var enabled: Bool
    var updated: Double?
    var agenda: [WidgetReminder]?
    var capture: String?
    var viewSide: String?
    static let empty = WidgetSnapshot(schema: 1, enabled: false)
    var date: Date? { updated.map { Date(timeIntervalSince1970: $0 / 1000) } }
}
enum WidgetStorage {
    static let group = "group.com.themaptable.jabbity"
    static var file: URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)?.appendingPathComponent("widget-snapshot.json")
    }
    static func snapshot() -> WidgetSnapshot {
        guard let file, let bytes = try? Data(contentsOf: file),
              let data = try? JSONDecoder().decode(WidgetSnapshot.self, from: bytes),
              data.schema == 1, data.enabled else { return .empty }
        return data
    }
    static func write(_ text: String) throws {
        guard let file, let bytes = text.data(using: .utf8), bytes.count <= 3_000_000,
              let data = try? JSONDecoder().decode(WidgetSnapshot.self, from: bytes),
              data.schema == 1 else { throw CocoaError(.fileWriteUnknown) }
        if data.enabled { try bytes.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication]) }
        else if FileManager.default.fileExists(atPath: file.path) { try FileManager.default.removeItem(at: file) }
        WidgetCenter.shared.reloadAllTimelines()
    }
    static func url(_ route: String) -> URL {
        var components = URLComponents()
        components.scheme = "jabbity-widget"
        components.host = "open"
        components.queryItems = [URLQueryItem(name: "route", value: route)]
        return components.url ?? URL(string: "jabbity-widget://open")!
    }
}
