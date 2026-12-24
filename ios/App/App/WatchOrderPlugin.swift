import AuthenticationServices
import Capacitor
import CryptoKit
import WidgetKit

/// Puente con src/lib/native/bridge.ts: datos del widget y de Siri, e inicio de sesión de Google.
@objc(WatchOrderPlugin)
final class WatchOrderPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "WatchOrderPlugin"
    let jsName = "WatchOrder"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "saveSnapshot", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pendingMarks", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearPendingMarks", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "googleSignIn", returnType: CAPPluginReturnPromise),
    ]

    private var authSession: ASWebAuthenticationSession?

    @objc func saveSnapshot(_ call: CAPPluginCall) {
        guard let json = call.getString("json") else { return call.reject("Falta json") }
        do {
            try SnapshotStore.save(json: json)
        } catch {
            return call.reject("Snapshot inválido", nil, error)
        }
        WidgetCenter.shared.reloadAllTimelines()
        // Siri reconoce los nombres de las franquicias que ahora hay en la lista.
        WatchOrderShortcuts.updateAppShortcutParameters()
        call.resolve()
    }

    @objc func pendingMarks(_ call: CAPPluginCall) {
        call.resolve(["keys": SnapshotStore.pendingMarks])
    }

    @objc func clearPendingMarks(_ call: CAPPluginCall) {
        SnapshotStore.clearPending((call.getArray("keys") ?? []).compactMap { $0 as? String })
        call.resolve()
    }

    // MARK: - Google (OAuth para apps instaladas: código de autorización con PKCE, sin secreto)

    @objc func googleSignIn(_ call: CAPPluginCall) {
        let suffix = ".apps.googleusercontent.com"
        guard let clientId = call.getString("clientId"), clientId.hasSuffix(suffix) else {
            return call.reject("ID de cliente inválido", "native/not-configured")
        }
        let scheme = "com.googleusercontent.apps." + clientId.dropLast(suffix.count)
        let redirect = scheme + ":/oauthredirect"
        let verifier = Self.randomToken()
        let state = Self.randomToken()
        let challenge = Self.base64url(Data(SHA256.hash(data: Data(verifier.utf8))))

        var url = URLComponents(string: "https://accounts.google.com/o/oauth2/v2/auth")!
        url.queryItems = [
            .init(name: "client_id", value: clientId),
            .init(name: "redirect_uri", value: redirect),
            .init(name: "response_type", value: "code"),
            .init(name: "scope", value: "openid email profile"),
            .init(name: "code_challenge", value: challenge),
            .init(name: "code_challenge_method", value: "S256"),
            .init(name: "state", value: state),
        ]

        DispatchQueue.main.async {
            let session = ASWebAuthenticationSession(url: url.url!, callbackURLScheme: scheme) { callback, error in
                self.authSession = nil
                if (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin { return call.reject("Cancelado", "cancelled") }
                let items = callback.flatMap { URLComponents(url: $0, resolvingAgainstBaseURL: false)?.queryItems } ?? []
                let value = { (name: String) in items.first { $0.name == name }?.value }
                if value("error") == "access_denied" { return call.reject("Cancelado", "cancelled") }
                guard let code = value("code"), value("state") == state else {
                    return call.reject("Google no devolvió la sesión", "native/google", error)
                }
                Task { await Self.exchange(code: code, verifier: verifier, clientId: clientId, redirect: redirect, call: call) }
            }
            session.presentationContextProvider = self
            self.authSession = session
            if !session.start() { call.reject("No se pudo abrir Google", "native/google") }
        }
    }

    private static func exchange(code: String, verifier: String, clientId: String, redirect: String, call: CAPPluginCall) async {
        struct Tokens: Decodable { let id_token: String; let access_token: String }
        var form = URLComponents()
        form.queryItems = [
            .init(name: "client_id", value: clientId),
            .init(name: "code", value: code),
            .init(name: "code_verifier", value: verifier),
            .init(name: "grant_type", value: "authorization_code"),
            .init(name: "redirect_uri", value: redirect),
        ]
        var request = URLRequest(url: URL(string: "https://oauth2.googleapis.com/token")!)
        request.httpMethod = "POST"
        request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        // URLComponents no codifica "+", que en un formulario significa espacio.
        request.httpBody = form.percentEncodedQuery.map { Data($0.replacingOccurrences(of: "+", with: "%2B").utf8) }
        do {
            let (data, _) = try await URLSession.shared.data(for: request)
            let tokens = try JSONDecoder().decode(Tokens.self, from: data)
            call.resolve(["idToken": tokens.id_token, "accessToken": tokens.access_token])
        } catch is URLError {
            call.reject("Sin conexión con Google", "auth/network-request-failed")
        } catch {
            call.reject("Google rechazó el inicio de sesión", "native/google", error)
        }
    }

    private static func randomToken() -> String {
        base64url(SymmetricKey(size: .bits256).withUnsafeBytes { Data($0) })
    }

    private static func base64url(_ data: Data) -> String {
        data.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
}

extension WatchOrderPlugin: ASWebAuthenticationPresentationContextProviding {
    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        bridge?.viewController?.view.window ?? ASPresentationAnchor()
    }
}
