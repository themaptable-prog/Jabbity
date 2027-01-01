import Foundation
import UIKit
import Capacitor

@objc(JabbityWidgetsPlugin)
public class JabbityWidgetsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "JabbityWidgetsPlugin"
    public let jsName = "JabbityWidgets"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "openNotificationSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "publish", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "consumeRoute", returnType: CAPPluginReturnPromise)
    ]
    @objc func openNotificationSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let target: String
            if #available(iOS 16.0, *) { target = UIApplication.openNotificationSettingsURLString }
            else { target = UIApplication.openSettingsURLString }
            guard let url = URL(string: target) else { call.reject("Settings unavailable"); return }
            UIApplication.shared.open(url, options: [:]) { opened in
                if opened { call.resolve() } else { call.reject("Settings unavailable") }
            }
        }
    }
    @objc func publish(_ call: CAPPluginCall) {
        guard let text = call.getString("snapshot") else { call.reject("Invalid widget snapshot"); return }
        do { try WidgetStorage.write(text); call.resolve() }
        catch { call.reject("Widget storage unavailable. Check the App Group signing configuration.") }
    }
    @objc func consumeRoute(_ call: CAPPluginCall) { call.resolve() }
}
class JabbityBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(JabbityWidgetsPlugin())
    }
}
