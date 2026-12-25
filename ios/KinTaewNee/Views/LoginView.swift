import SwiftUI

/// เข้าสู่ระบบ (แบบ docs/design/login): Google · Apple (AppleAuth.swift · เมื่อเซิร์ฟเวอร์เปิดและแอปมีสิทธิ์) · อีเมล + รหัสผ่าน (EmailAuthView) · บัญชีทดลอง
/// โชว์เฉพาะวิธีที่เปิดใช้จริง · หน้าเดียวใช้ทั้ง iPhone และ iPad
struct LoginView: View {
    @EnvironmentObject private var session: Session
    @Environment(\.dismiss) private var dismiss
    @State private var demoEmail = ""
    @State private var demoPassword = ""
    @State private var email = false
    /// แอนิเมชันเปิดแอปเล่นครั้งเดียว ไม่เล่นซ้ำตอนถอยจากหน้าอีเมล
    @State private var intro = true

    /// หน้าต้อนรับครั้งแรก: เล่นแอนิเมชันเปิดแอป และกด "ดูร้านก่อน" แล้วเข้าแอปเลย · nil = เปิดเป็นแผ่น ปิดแผ่นนี้
    var onBrowse: (() -> Void)?
    init(onBrowse: (() -> Void)? = nil) { self.onBrowse = onBrowse }

    private var appleOn: Bool { session.config?.app?.apple == true && AppleSignIn.available }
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
                    if appleOn { AppleButton { c in Task { await session.signInWithApple(c) } } onError: { session.loginError = $0 } }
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
}
