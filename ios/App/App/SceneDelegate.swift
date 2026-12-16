import UIKit
import Capacitor
import WebKit

// Give the bundled page the OS preference at document start even when the
// WebView reports only its own default. Only a supported code is exposed.
final class FrameCameraController: CAPBridgeViewController {
    private var localeScript: String {
        let code = Locale.preferredLanguages.lazy
            .map { String($0.prefix { $0 != "-" && $0 != "_" }).lowercased() }
            .first { ["ko", "de", "en"].contains($0) } ?? "en"
        return "if(location.protocol==='capacitor:'&&location.hostname==='localhost'){window.frameDeviceLanguages=['\(code)'];window.dispatchEvent(new Event('languagechange'));}"
    }

    override func webView(with frame: CGRect, configuration: WKWebViewConfiguration) -> WKWebView {
        let script = WKUserScript(source: localeScript, injectionTime: .atDocumentStart, forMainFrameOnly: true)
        configuration.userContentController.addUserScript(script)
        return super.webView(with: frame, configuration: configuration)
    }

    func syncLanguage() {
        webView?.evaluateJavaScript(localeScript, completionHandler: nil)
    }
}

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = FrameCameraController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        (window?.rootViewController as? FrameCameraController)?.syncLanguage()
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
