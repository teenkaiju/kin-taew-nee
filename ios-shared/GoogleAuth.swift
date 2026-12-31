import AuthenticationServices
import CryptoKit
import Foundation
import UIKit

/// ล็อกอิน Google แบบแอปมือถือ (OAuth + PKCE ผ่าน ASWebAuthenticationSession ไม่ต้องใช้ SDK)
/// ได้ ID token แล้วส่งให้ POST /auth/app/google (docs/APP-API.md)
@MainActor
enum GoogleAuth {
    enum Failure: LocalizedError {
        case notConfigured, cancelled, noCode, noToken(String)
        var errorDescription: String? {
            switch self {
            case .notConfigured: return "ยังไม่ได้ตั้ง Google สำหรับแอป iOS (ใส่ Client ID ใน Config.swift)"
            case .cancelled: return "ยกเลิกแล้ว"
            case .noCode: return "Google ไม่ส่งรหัสกลับมา ลองใหม่"
            case .noToken(let m): return "แลก token กับ Google ไม่สำเร็จ: \(m)"
            }
        }
    }

    struct Result { let idToken: String; let nonce: String }

    static var isConfigured: Bool { !Config.googleIOSClientID.isEmpty }

    /// "1234-abc.apps.googleusercontent.com" → "com.googleusercontent.apps.1234-abc"
    private static var redirectScheme: String {
        Config.googleIOSClientID.split(separator: ".").reversed().joined(separator: ".")
    }

    private static let presenter = Presenter()
    /// ต้องถือไว้ระหว่างเปิดหน้า Google ไม่งั้นหน้าต่างปิดเอง
    private static var current: ASWebAuthenticationSession?

    static func signIn() async throws -> Result {
        guard isConfigured else { throw Failure.notConfigured }
        let verifier = randomString(64)
        let challenge = Data(SHA256.hash(data: Data(verifier.utf8))).base64URL
        let state = randomString(24)
        let nonce = randomString(24)
        let redirect = "\(redirectScheme):/oauth2redirect"

        var auth = URLComponents(string: "https://accounts.google.com/o/oauth2/v2/auth")!
        auth.queryItems = [
            .init(name: "client_id", value: Config.googleIOSClientID),
            .init(name: "redirect_uri", value: redirect),
            .init(name: "response_type", value: "code"),
            .init(name: "scope", value: "openid email profile"),
            .init(name: "code_challenge", value: challenge),
            .init(name: "code_challenge_method", value: "S256"),
            .init(name: "state", value: state),
            .init(name: "nonce", value: nonce),
            .init(name: "prompt", value: "select_account"),
        ]

        let callback: URL = try await withCheckedThrowingContinuation { cont in
            let session = ASWebAuthenticationSession(url: auth.url!, callbackURLScheme: redirectScheme) { url, error in
                if let url { cont.resume(returning: url) } else {
                    let cancelled = (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin
                    cont.resume(throwing: cancelled ? Failure.cancelled : (error ?? Failure.noCode))
                }
            }
            session.presentationContextProvider = presenter
            session.prefersEphemeralWebBrowserSession = false
            current = session
            session.start()
        }

        let items = URLComponents(url: callback, resolvingAgainstBaseURL: false)?.queryItems ?? []
        guard items.first(where: { $0.name == "state" })?.value == state,
              let code = items.first(where: { $0.name == "code" })?.value else { throw Failure.noCode }

        // แลก code เป็น ID token (client แบบ iOS ไม่มี secret ใช้ PKCE แทน)
        var req = URLRequest(url: URL(string: "https://oauth2.googleapis.com/token")!)
        req.httpMethod = "POST"
        req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        var form = URLComponents()
        form.queryItems = [
            .init(name: "code", value: code),
            .init(name: "client_id", value: Config.googleIOSClientID),
            .init(name: "redirect_uri", value: redirect),
            .init(name: "grant_type", value: "authorization_code"),
            .init(name: "code_verifier", value: verifier),
        ]
        req.httpBody = form.percentEncodedQuery?.data(using: .utf8)
        let (data, _) = try await URLSession.shared.data(for: req)
        let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
        guard let idToken = json?["id_token"] as? String else {
            throw Failure.noToken(json?["error_description"] as? String ?? json?["error"] as? String ?? "ไม่ทราบสาเหตุ")
        }
        return Result(idToken: idToken, nonce: nonce)
    }

    private static func randomString(_ n: Int) -> String {
        let chars = Array("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")
        return String((0..<n).map { _ in chars[Int.random(in: 0..<chars.count)] })
    }

    private final class Presenter: NSObject, ASWebAuthenticationPresentationContextProviding {
        func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
            let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
            return scenes.flatMap(\.windows).first(where: \.isKeyWindow) ?? ASPresentationAnchor()
        }
    }
}

private extension Data {
    var base64URL: String {
        base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
}
