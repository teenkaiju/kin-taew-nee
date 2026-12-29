import SwiftUI
import UIKit

/// สถานะผู้ใช้ทั้งแอป (เหมือน src/app/session.tsx) · อ่านจาก GET /me
@MainActor
final class Session: ObservableObject {
    @Published private(set) var me: Me? {
        didSet { Outbox.shared.bind(me?.user?.id) }
    }
    @Published private(set) var loaded = false
    @Published private(set) var config: AuthConfig?
    @Published var loginError: String?
    /// ตัวเลือกที่กดไว้ในหน้าเข้าสู่ระบบ ("register" เปิดร้าน / "join" ใส่รหัสเชิญ) · เข้าแล้ว ChooseView เปิดหน้านั้นให้เลย
    @Published var intent: String?
    @Published var busy = false
    /// เปิดแอปแล้วติดต่อเซิร์ฟเวอร์ไม่ได้ (ไม่ถือว่าออกจากระบบ)
    @Published private(set) var offline = false

    var user: Me.User? { me?.user }
    var isLoggedIn: Bool { me?.user != nil }
    var unread: Int { me?.unread ?? 0 }

    private let api = APIClient.shared

    func start() async {
        #if DEBUG
        await debugLogin()
        #endif
        async let cfg: AuthConfig? = try? api.get("/auth/config")
        await reload()
        config = await cfg
    }

    /// เน็ตสะดุดไม่ถือว่าออกจากระบบ: ลองใหม่ก่อน
    func reload() async {
        for attempt in 0..<3 {
            if let m: Me = try? await api.get("/me") {
                me = m
                offline = false
                loaded = true
                return
            }
            try? await Task.sleep(nanoseconds: UInt64(800_000_000 * (attempt + 1)))
        }
        offline = me == nil
        loaded = true
    }

    /// อัปเดตแค่ตัวเลขแจ้งเตือน (เรียกหลังเปิดดูแจ้งเตือน)
    func refreshUnread() async {
        if let m: Me = try? await api.get("/me") { me = m }
    }

    // MARK: - ล็อกอิน

    func signInWithGoogle() async {
        loginError = nil
        busy = true
        defer { busy = false }
        do {
            let google = try await GoogleAuth.signIn()
            let pair: TokenPair = try await api.post("/auth/app/google", json: [
                "id_token": google.idToken,
                "nonce": google.nonce,
                "device_name": UIDevice.current.deviceLabel,
                "platform": Config.platform,
            ])
            await api.tokens.store(pair)
            await reload()
        } catch GoogleAuth.Failure.cancelled {
            // ผู้ใช้กดยกเลิกเอง ไม่ต้องแจ้ง
        } catch {
            loginError = userMessage(error)
        }
    }

    /// Sign in with Apple: ส่ง identity token + nonce ดิบให้เซิร์ฟเวอร์ (POST /auth/app/apple)
    func signInWithApple(_ c: AppleSignIn.Credential) async {
        loginError = nil
        busy = true
        defer { busy = false }
        do {
            let pair: TokenPair = try await api.post("/auth/app/apple", json: [
                "identity_token": c.token,
                "nonce": c.nonce,
                "name": c.name,
                "authorization_code": c.code,
                "device_name": UIDevice.current.deviceLabel,
                "platform": Config.platform,
            ])
            await api.tokens.store(pair)
            await reload()
        } catch {
            loginError = userMessage(error)
        }
    }

    /// บัญชีทดลอง (เมื่อเซิร์ฟเวอร์เปิด DEMO_LOGIN เท่านั้น) · ส่ง X-Client: app ให้ได้ token แทนคุกกี้
    func signInDemo(email: String, password: String) async {
        loginError = nil
        busy = true
        defer { busy = false }
        do {
            var req = URLRequest(url: URL(string: Config.apiBase.absoluteString + "/auth/demo")!)
            req.httpMethod = "POST"
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.setValue("app", forHTTPHeaderField: "X-Client")
            req.httpBody = try JSONSerialization.data(withJSONObject: ["as": "shop", "email": email, "password": password])
            let (data, res) = try await URLSession.shared.data(for: req)
            let status = (res as? HTTPURLResponse)?.statusCode ?? 0
            guard status == 200 else { throw APIClient.error(status, data) }
            let pair = try APIClient.decoder.decode(TokenPair.self, from: data)
            await api.tokens.store(pair)
            await reload()
        } catch {
            loginError = userMessage(error)
        }
    }

    // MARK: - อีเมล + รหัสผ่าน (POST /auth/email/* พร้อม X-Client: app → ได้ token · docs/APP-API.md)

    /// ส่งคำขอแบบแอป (ได้ token ไม่ใช่คุกกี้) · ผิด = throw ข้อความจากเซิร์ฟเวอร์
    private func appPost(_ path: String, _ body: [String: Any]) async throws -> Data {
        var req = URLRequest(url: URL(string: Config.apiBase.absoluteString + path)!)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("app", forHTTPHeaderField: "X-Client")
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, res) = try await URLSession.shared.data(for: req)
        let status = (res as? HTTPURLResponse)?.statusCode ?? 0
        guard status == 200 else { throw APIClient.error(status, data) }
        return data
    }

    private func storeTokens(_ data: Data) async throws {
        let pair = try APIClient.decoder.decode(TokenPair.self, from: data)
        await api.tokens.store(pair)
        await reload()
    }

    private var device: [String: Any] { ["device_name": UIDevice.current.deviceLabel, "platform": Config.platform] }

    func emailLogin(email: String, password: String) async throws {
        try await storeTokens(try await appPost("/auth/email/login", device.merging(["email": email, "password": password]) { a, _ in a }))
    }

    /// ขั้นแรกของการสมัคร: ส่งรหัส 6 หลักไปที่อีเมล
    func emailSignup(email: String, password: String, name: String) async throws {
        _ = try await appPost("/auth/email/signup", ["email": email, "password": password, "name": name])
    }

    func emailVerify(email: String, code: String) async throws {
        try await storeTokens(try await appPost("/auth/email/verify", device.merging(["email": email, "code": code]) { a, _ in a }))
    }

    func emailForgot(email: String) async throws {
        _ = try await appPost("/auth/email/reset", ["email": email])
    }

    func emailReset(email: String, code: String, password: String) async throws {
        try await storeTokens(try await appPost("/auth/email/reset/confirm", device.merging(["email": email, "code": code, "password": password]) { a, _ in a }))
    }

    /// ลบบัญชีถาวร (ร้านปิด / ออกจากร้านพร้อมกัน) · เซิร์ฟเวอร์ตัดทุกเครื่องแล้ว จึงล้างแค่กุญแจในเครื่อง
    func deleteAccount() async throws {
        try await api.run("DELETE", "/account?with_shop=1")
        WidgetSync.shared.forget()
        await api.tokens.clear()
        intent = nil
        me = .signedOut
    }

    func logout() async {
        await JobsLive.shared.forget()
        WidgetSync.shared.forget()
        try? await api.run("POST", "/auth/app/logout")
        await api.tokens.clear()
        intent = nil
        me = .signedOut
    }

    // MARK: - ข้อกำหนด / โปรไฟล์

    func acceptTerms(promo: Bool?) async throws {
        try await api.run("POST", "/account/terms", ["accept": true, "privacy": true, "promo": promo])
        await reload()
    }

    func acceptShopTerms() async throws {
        try await api.run("POST", "/account/terms", ["kind": "shop", "accept": true, "customer_data": true])
        await reload()
    }

    func saveProfile(name: String, nickname: String) async throws {
        try await api.run("POST", "/account/profile", ["name": name, "nickname": nickname])
        await reload()
    }

    #if DEBUG
    /// ใช้ในการทดสอบอัตโนมัติเท่านั้น: -ktn.demoEmail / -ktn.demoPassword กับเซิร์ฟเวอร์ในเครื่องที่เปิด DEMO_LOGIN
    private func debugLogin() async {
        let d = UserDefaults.standard
        guard let email = d.string(forKey: "ktn.demoEmail"), let pass = d.string(forKey: "ktn.demoPassword") else { return }
        await api.tokens.clear()
        await signInDemo(email: email, password: pass)
        if let loginError { NSLog("KTN-LOGIN %@", loginError) }
    }
    #endif
}
