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
    var front: String?
    var back: String?
    static let empty = WidgetSnapshot(schema: 1, enabled: false)
    var date: Date? { updated.map { Date(timeIntervalSince1970: $0 / 1000) } }
}
struct WidgetCamera {
    var back = false
    var zoom = 1
    var x = 0
    var y = 0
    mutating func apply(_ operation: String) {
        switch operation {
        case "side": back.toggle()
        case "in": zoom = min(3, zoom + 1)
        case "out": zoom = max(1, zoom - 1)
        case "left": x -= 1
        case "right": x += 1
        case "up": y -= 1
        case "down": y += 1
        case "reset": zoom = 1; x = 0; y = 0
        default: return
        }
        let limit = (zoom - 1) * 2
        x = min(limit, max(-limit, x))
        y = min(limit, max(-limit, y))
    }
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
    static func camera() -> WidgetCamera {
        guard let d = UserDefaults(suiteName: group) else { return WidgetCamera() }
        let z = max(1, min(3, d.integer(forKey: "widget.zoom")))
        let limit = (z - 1) * 2
        return WidgetCamera(back: d.bool(forKey: "widget.back"), zoom: z,
                            x: min(limit, max(-limit, d.integer(forKey: "widget.x"))),
                            y: min(limit, max(-limit, d.integer(forKey: "widget.y"))))
    }
    static func save(_ camera: WidgetCamera) {
        guard let d = UserDefaults(suiteName: group) else { return }
        d.set(camera.back, forKey: "widget.back")
        d.set(camera.zoom, forKey: "widget.zoom")
        d.set(camera.x, forKey: "widget.x")
        d.set(camera.y, forKey: "widget.y")
    }
    static func url(_ route: String) -> URL {
        var components = URLComponents()
        components.scheme = "jabbity-widget"
        components.host = "open"
        components.queryItems = [URLQueryItem(name: "route", value: route)]
        return components.url ?? URL(string: "jabbity-widget://open")!
    }
}
