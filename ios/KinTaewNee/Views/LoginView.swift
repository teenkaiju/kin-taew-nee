import AuthenticationServices
import CryptoKit
import Security
import SwiftUI

/// เข้าสู่ระบบ (แบบ docs/design/login): Google · Apple (เมื่อเซิร์ฟเวอร์เปิด + มีความสามารถ Sign in with Apple ในโปรเจกต์) · อีเมล + รหัสผ่าน (EmailAuthView) · บัญชีทดลอง
/// โชว์เฉพาะวิธีที่เปิดใช้จริง · หน้าเดียวใช้ทั้ง iPhone และ iPad
struct LoginView: View {
    @EnvironmentObject private var session: Session
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var scheme
    @State private var demoEmail = ""
    @State private var demoPassword = ""
    @State private var appleNonce = ""
    @State private var email = false
    /// แอนิเมชันเปิดแอปเล่นครั้งเดียว ไม่เล่นซ้ำตอนถอยจากหน้าอีเมล
    @State private var intro = true

    /// หน้าต้อนรับครั้งแรก: เล่นแอนิเมชันเปิดแอป และกด "ดูร้านก่อน" แล้วเข้าแอปเลย · nil = เปิดเป็นแผ่น ปิดแผ่นนี้
    var onBrowse: (() -> Void)?
    init(onBrowse: (() -> Void)? = nil) { self.onBrowse = onBrowse }

    private var appleOn: Bool { session.config?.app?.apple == true }
    private var emailOn: Bool { session.config?.app?.email == true }
    private var mood: PintoMood { session.busy ? .busy : session.loginError != nil ? .error : onBrowse != nil && intro ? .open : .idle }

    var body: some View {
        Group {
            if email { EmailAuthView { email = false } } else { login }
        }
        .tint(Theme.brandText)
        .interactiveDismissDisabled(session.busy)
        .onChange(of: session.isLoggedIn) { _, loggedIn in
            // หน้าต้อนรับปิดเองจาก RootView
            if loggedIn && onBrowse == nil { dismiss() }
        }
        .onAppear { session.loginError = nil }
    }

    private var login: some View {
        AuthStage(hero: true, mood: mood, title: "กินแถวนี้", sub: "ข้าวหลังมอ สั่งก่อน ไปถึงได้เลย") {
            AuthWide { wide in
                if wide { Text("เข้าสู่ระบบ").font(.noto(34, .title, .bold)).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader) }
                if let e = session.loginError { AuthAlert(text: e) }
                Button { Task { await session.signInWithGoogle() } } label: {
                    HStack(spacing: 10) {
                        if !session.busy { GoogleMark() }
                        Text(session.busy ? "กำลังเข้าสู่ระบบ" : session.loginError != nil ? "ลองเข้าด้วย Google อีกครั้ง" : "เข้าด้วย Google")
                    }
                }
                .buttonStyle(AuthButton(busy: session.busy)).disabled(session.busy)
                Group {
                    if appleOn { apple }
                    if wide {
                        if emailOn { Button(action: openEmail) { Label("ใช้อีเมล", systemImage: "envelope") }.buttonStyle(AuthButton(kind: .line)) }
                        Button("ดูร้านก่อน", action: browse).buttonStyle(AuthButton(kind: .text))
                    } else {
                        HStack(spacing: 14) {
                            if emailOn {
                                small("ใช้อีเมล", openEmail)
                                Circle().fill(Theme.line).frame(width: 4, height: 4)
                            }
                            small("ดูร้านก่อน", browse)
                        }
                        .frame(maxWidth: .infinity)
                    }
                }
                .disabled(session.busy).opacity(session.busy ? 0.4 : 1)
                AuthFine(site: Config.siteOrigin)
                if session.config?.demo == true { demo }
            }
        }
    }

    private func openEmail() {
        intro = false
        email = true
    }

    private func browse() { if let onBrowse { onBrowse() } else { dismiss() } }

    private func small(_ t: String, _ go: @escaping () -> Void) -> some View {
        Button(t, action: go).font(.noto(15, .callout, .semibold)).foregroundStyle(Theme.ink).frame(minHeight: 44).contentShape(Rectangle())
    }

    private var apple: some View {
        SignInWithAppleButton(.continue) { req in
            appleNonce = AppleNonce.random()
            req.requestedScopes = [.fullName, .email]
            req.nonce = AppleNonce.sha256(appleNonce)
        } onCompletion: { handleApple($0) }
            .signInWithAppleButtonStyle(scheme == .dark ? .black : .white)
            .frame(height: 54)
            .clipShape(Capsule())
            .overlay { Capsule().strokeBorder(Theme.line).allowsHitTesting(false) }
    }

    /// บัญชีทดลอง (เฉพาะเซิร์ฟเวอร์ที่เปิดไว้)
    private var demo: some View {
        DisclosureGroup("บัญชีทดลอง") {
            VStack(spacing: 10) {
                AuthField(label: "อีเมล", text: $demoEmail).textInputAutocapitalization(.never).autocorrectionDisabled()
                AuthField(label: "รหัสผ่าน", text: $demoPassword, secret: true)
                Button("เข้าสู่ระบบแบบทดลอง") { Task { await session.signInDemo(email: demoEmail, password: demoPassword) } }
                    .buttonStyle(AuthButton(kind: .line))
                    .disabled(session.busy || demoEmail.isEmpty || demoPassword.isEmpty)
            }
            .padding(.top, 6)
        }
        .font(.kCallout).foregroundStyle(Theme.muted)
    }

    private func handleApple(_ result: Result<ASAuthorization, Error>) {
        switch result {
        case .success(let auth):
            guard let cred = auth.credential as? ASAuthorizationAppleIDCredential,
                  let data = cred.identityToken, let token = String(data: data, encoding: .utf8) else {
                session.loginError = "Apple ไม่ส่งข้อมูลเข้าสู่ระบบกลับมา ลองใหม่"
                return
            }
            let name = cred.fullName.map { PersonNameComponentsFormatter().string(from: $0) }?.trimmingCharacters(in: .whitespaces)
            Task { await session.signInWithApple(identityToken: token, nonce: appleNonce, name: (name?.isEmpty ?? true) ? nil : name) }
        case .failure(let error):
            let code = (error as? ASAuthorizationError)?.code
            if code == .canceled { return }
            session.loginError = code == .unknown
                ? "แอปนี้ยังเปิด Sign in with Apple ไม่ได้ (ต้องเพิ่มความสามารถนี้ใน Xcode ด้วยบัญชีนักพัฒนา Apple แบบเสียเงิน)"
                : error.localizedDescription
        }
    }
}

/// nonce สำหรับ Sign in with Apple: ส่งค่า sha256 (hex ตัวเล็ก) ให้ Apple และค่าดิบให้เซิร์ฟเวอร์
enum AppleNonce {
    static func random(_ length: Int = 32) -> String {
        let chars = Array("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-._")
        var bytes = [UInt8](repeating: 0, count: length)
        if SecRandomCopyBytes(kSecRandomDefault, length, &bytes) != errSecSuccess {
            bytes = (0..<length).map { _ in UInt8.random(in: 0...255) }
        }
        return String(bytes.map { chars[Int($0) % chars.count] })
    }

    static func sha256(_ s: String) -> String {
        SHA256.hash(data: Data(s.utf8)).map { String(format: "%02x", $0) }.joined()
    }
}
