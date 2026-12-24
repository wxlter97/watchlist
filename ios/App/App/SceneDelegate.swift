import Capacitor
import UIKit

// SwiftUI es dueño de la ventana y entrega las URLs en App.swift (.onOpenURL): aquí no va
// scene(_:openURLContexts:), que se las quitaría. Solo los accesos rápidos del ícono, que SwiftUI no cubre.
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        if let item = connectionOptions.shortcutItem { open(item) }
    }

    func windowScene(_ windowScene: UIWindowScene, performActionFor shortcutItem: UIApplicationShortcutItem, completionHandler: @escaping (Bool) -> Void) {
        open(shortcutItem)
        completionHandler(true)
    }

    /// El tipo de cada acceso (Info.plist) es la pantalla que abre.
    private func open(_ item: UIApplicationShortcutItem) {
        guard let url = URL(string: "watchorder://open\(item.type)") else { return }
        SceneDelegateProxy.shared.handle(openURL: url)
    }
}
