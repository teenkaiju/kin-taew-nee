import AuthenticationServices
import CryptoKit
import Security
import SwiftUI

/// เข้าสู่ระบบ: Google (ต้องตั้ง Client ID ของ iOS ก่อน) · อีเมล + รหัสผ่าน (EmailAuthView) · Apple (เมื่อเซิร์ฟเวอร์เปิด + มีความสามารถ Sign in with Apple ในโปรเจกต์) · LINE ยังไม่เปิด · บัญชีทดลอง
struct LoginView: View {
    @EnvironmentObject var session: Session
    @Environment(\.dismiss) var dismiss
    @State var demoEmail = ""
    @State var demoPassword = ""
    @State var appleNonce = ""
    @Environment(\.colorScheme) var scheme

    /// หน้าต้อนรับครั้งแรก: กด "ดูร้านก่อน" แล้วเข้าแอปเลย · nil = ปิดหน้านี้
    var onBrowse: (() -> Void)?
    init(onBrowse: (() -> Void)? = nil) { self.onBrowse = onBrowse }

    var appleOn: Bool { session.config?.app?.apple == true }

    var body: some View {
        Group { if UIDevice.current.userInterfaceIdiom == .pad { tablet } else { phone } }
        .onChange(of: session.isLoggedIn) { _, loggedIn in
            if loggedIn { dismiss() }
        }
        .onAppear { session.loginError = nil }
    }

    private var tablet: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    Image("Logo").resizable().scaledToFit().frame(width: 88)
                        .padding(.top, 24)
                    Text("เข้าสู่ระบบกินแถวนี้").font(.kTitle2.bold())
                    Text("ใช้บัญชีเดียวกับบนเว็บ ออเดอร์และร้านโปรดจะตามมาด้วย")
                        .font(.kSubheadline).foregroundStyle(Theme.muted).multilineTextAlignment(.center)

                    Button {
                        Task { await session.signInWithGoogle() }
                    } label: {
                        HStack {
                            Image(systemName: "g.circle.fill")
                            Text(session.busy ? "กำลังเข้าสู่ระบบ…" : "ดำเนินการต่อด้วย Google")
                        }
                    }
                    .buttonStyle(PrimaryButtonStyle())
                    .disabled(session.busy)

                    if appleOn {
                        SignInWithAppleButton(.continue) { req in
                            appleNonce = AppleNonce.random()
                            req.requestedScopes = [.fullName, .email]
                            req.nonce = AppleNonce.sha256(appleNonce)
                        } onCompletion: { result in
                            handleApple(result)
                        }
                        .signInWithAppleButtonStyle(scheme == .dark ? .white : .black)
                        .frame(height: 52)
                        .clipShape(Capsule())
                        .disabled(session.busy)
                    } else {
                        Button {} label: {
                            HStack { Image(systemName: "apple.logo"); Text("ดำเนินการต่อด้วย Apple") }
                                .frame(maxWidth: .infinity, minHeight: 52)
                        }
                        .buttonStyle(.bordered)
                        .disabled(true)
                    }

                    Button {} label: {
                        HStack { Image(systemName: "message.fill"); Text("ดำเนินการต่อด้วย LINE") }
                            .frame(maxWidth: .infinity, minHeight: 52)
                    }
                    .buttonStyle(.bordered)
                    .disabled(true)

                    Text(appleOn ? "LINE ยังไม่เปิดใช้" : "Apple และ LINE ยังไม่เปิดใช้").font(.kFootnote).foregroundStyle(Theme.muted)

                    if session.config?.app?.email == true {
                        NavigationLink {
                            EmailAuthView()
                        } label: {
                            HStack { Image(systemName: "envelope.fill"); Text("ใช้อีเมลและรหัสผ่าน") }
                                .frame(maxWidth: .infinity, minHeight: 52)
                        }
                        .buttonStyle(.bordered)
                        .tint(Theme.brand)
                        .disabled(session.busy)
                    }

                    ErrorBanner(message: session.loginError)

                    if session.config?.demo == true {
                        VStack(alignment: .leading, spacing: 8) {
                            Text("บัญชีทดลอง").font(.kHeadline)
                            TextField("อีเมล", text: $demoEmail)
                                .textInputAutocapitalization(.never)
                                .autocorrectionDisabled()
                                .textFieldStyle(.roundedBorder)
                            SecureField("รหัสผ่าน", text: $demoPassword)
                                .textFieldStyle(.roundedBorder)
                            Button("เข้าสู่ระบบแบบทดลอง") {
                                Task { await session.signInDemo(email: demoEmail, password: demoPassword) }
                            }
                            .disabled(session.busy || demoEmail.isEmpty || demoPassword.isEmpty)
                        }
                        .card()
                    }

                    Text(termsText)
                        .font(.kCaption).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
                        .tint(Theme.brand)
                }
                .padding(24)
            }
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } } }
        }
    }

    private var termsText: AttributedString {
        let terms = Config.siteOrigin.appendingPathComponent("terms").absoluteString
        let privacy = Config.siteOrigin.appendingPathComponent("privacy").absoluteString
        let md = "การเข้าสู่ระบบถือว่ายอมรับ[ข้อกำหนดการใช้งาน](\(terms))และ[นโยบายความเป็นส่วนตัว](\(privacy)) ซึ่งจะให้กดยืนยันอีกครั้งก่อนสั่งครั้งแรก"
        return (try? AttributedString(markdown: md)) ?? AttributedString(md)
    }

    func handleApple(_ result: Result<ASAuthorization, Error>) {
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
