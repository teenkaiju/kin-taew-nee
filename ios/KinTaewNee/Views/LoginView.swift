import SwiftUI

/// เข้าสู่ระบบ: Google (ต้องตั้ง Client ID ของ iOS ก่อน) · Apple/LINE ยังไม่เปิด · บัญชีทดลองเมื่อเซิร์ฟเวอร์เปิดไว้
struct LoginView: View {
    @EnvironmentObject private var session: Session
    @Environment(\.dismiss) private var dismiss
    @State private var demoEmail = ""
    @State private var demoPassword = ""

    var body: some View {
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

                    Button {} label: {
                        HStack { Image(systemName: "apple.logo"); Text("ดำเนินการต่อด้วย Apple") }
                            .frame(maxWidth: .infinity, minHeight: 52)
                    }
                    .buttonStyle(.bordered)
                    .disabled(true)

                    Button {} label: {
                        HStack { Image(systemName: "message.fill"); Text("ดำเนินการต่อด้วย LINE") }
                            .frame(maxWidth: .infinity, minHeight: 52)
                    }
                    .buttonStyle(.bordered)
                    .disabled(true)

                    Text("Apple และ LINE ยังไม่เปิดใช้").font(.kFootnote).foregroundStyle(Theme.muted)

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

                    Text("การเข้าสู่ระบบถือว่ายอมรับข้อกำหนดการใช้งานและนโยบายความเป็นส่วนตัว ซึ่งจะให้กดยืนยันอีกครั้งก่อนสั่งครั้งแรก")
                        .font(.kCaption).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
                }
                .padding(24)
            }
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } } }
        }
        .onChange(of: session.isLoggedIn) { _, loggedIn in
            if loggedIn { dismiss() }
        }
        .onAppear { session.loginError = nil }
    }
}
