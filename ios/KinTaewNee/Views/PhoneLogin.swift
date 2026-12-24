import AuthenticationServices
import SwiftUI

// หน้าเข้าระบบบนมือถือ (M-Login): พื้นส้ม ปิ่นโตใหญ่ แผ่นขาวกับปุ่มเข้าระบบ · โชว์เฉพาะวิธีที่เปิดใช้จริง

extension LoginView {
    var phone: some View {
        NavigationStack {
            VStack(spacing: 0) {
                VStack(spacing: 0) {
                    Spacer(minLength: 16)
                    // จอเตี้ยหรือตัวหนังสือใหญ่: ปิ่นโตเล็กลงก่อน
                    ViewThatFits(in: .vertical) {
                        mark(276)
                        mark(200)
                        mark(130)
                        mark(72)
                    }
                    Text("กินแถวนี้").font(.noto(34, .largeTitle, .bold)).padding(.top, 28)
                    Text("ข้าวหลังมอ สั่งก่อน ไปถึงได้เลย").font(.noto(16, .body)).padding(.top, 6)
                    Spacer(minLength: 20)
                }
                .foregroundStyle(.white)
                .multilineTextAlignment(.center)
                .frame(maxWidth: .infinity)
                sheet
            }
            .background(Color(hex: 0xC2410C).ignoresSafeArea())
            .toolbar(.hidden, for: .navigationBar)
        }
        .tint(Theme.brandText)
        .interactiveDismissDisabled(session.busy)
    }

    private func mark(_ h: CGFloat) -> some View { Pinto(ink: .white, fill: .white, height: h) }

    private var sheet: some View {
        VStack(spacing: 10) {
            ErrorBanner(message: session.loginError)
            Button { Task { await session.signInWithGoogle() } } label: { Text(session.busy ? "กำลังเข้าสู่ระบบ…" : "เข้าด้วย Google") }
                .buttonStyle(PillButton(kind: .ink))
                .disabled(session.busy)
            if appleOn {
                SignInWithAppleButton(.continue) { req in
                    appleNonce = AppleNonce.random()
                    req.requestedScopes = [.fullName, .email]
                    req.nonce = AppleNonce.sha256(appleNonce)
                } onCompletion: { handleApple($0) }
                    .signInWithAppleButtonStyle(scheme == .dark ? .black : .white)
                    .frame(height: 54)
                    .clipShape(Capsule())
                    .overlay { Capsule().strokeBorder(Theme.line).allowsHitTesting(false) }
                    .disabled(session.busy)
            }
            if session.config?.app?.email == true {
                NavigationLink { EmailAuthView().toolbar(.visible, for: .navigationBar) } label: { Text("ใช้อีเมลและรหัสผ่าน") }
                    .buttonStyle(PillButton(kind: .line))
                    .disabled(session.busy)
            }
            if session.config?.demo == true { demo }
            Button("ดูร้านก่อน ยังไม่เข้าระบบ") { if let onBrowse { onBrowse() } else { dismiss() } }
                .font(.noto(15, .callout, .semibold)).foregroundStyle(Theme.brandDark).frame(minHeight: 44)
            Text(shortTerms).font(.kCaption).foregroundStyle(Theme.muted).tint(Theme.muted).multilineTextAlignment(.center)
        }
        .padding(.horizontal, 16).padding(.top, 24).padding(.bottom, 8)
        .frame(maxWidth: .infinity)
        .background {
            UnevenRoundedRectangle(topLeadingRadius: 28, topTrailingRadius: 28, style: .continuous).fill(Theme.surface).ignoresSafeArea(edges: .bottom)
        }
    }

    private var shortTerms: AttributedString {
        let terms = Config.siteOrigin.appendingPathComponent("terms").absoluteString
        let privacy = Config.siteOrigin.appendingPathComponent("privacy").absoluteString
        let md = "เข้าใช้งานถือว่ายอมรับ[ข้อกำหนด](\(terms))และ[ความเป็นส่วนตัว](\(privacy))"
        var s = (try? AttributedString(markdown: md)) ?? AttributedString(md)
        for r in s.runs where r.link != nil { s[r.range].underlineStyle = .single }
        return s
    }

    /// บัญชีทดลอง (เฉพาะเซิร์ฟเวอร์ที่เปิดไว้)
    private var demo: some View {
        DisclosureGroup("บัญชีทดลอง") {
            VStack(spacing: 8) {
                TextField("อีเมล", text: $demoEmail).textInputAutocapitalization(.never).autocorrectionDisabled().textFieldStyle(.roundedBorder)
                SecureField("รหัสผ่าน", text: $demoPassword).textFieldStyle(.roundedBorder)
                Button("เข้าสู่ระบบแบบทดลอง") { Task { await session.signInDemo(email: demoEmail, password: demoPassword) } }
                    .buttonStyle(PillButton(kind: .soft, height: 44, size: 15))
                    .disabled(session.busy || demoEmail.isEmpty || demoPassword.isEmpty)
            }
            .padding(.top, 6)
        }
        .font(.kCallout).foregroundStyle(Theme.ink)
    }
}
