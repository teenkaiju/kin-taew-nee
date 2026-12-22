import SwiftUI

/// สมัคร / เข้าสู่ระบบ / ลืมรหัสผ่าน ด้วยอีเมล + รหัสผ่าน (เหมือน EmailAuth ในเว็บ src/features/auth/LoginOptions.tsx)
/// สมัคร: อีเมล รหัสผ่าน ชื่อ → รหัส 6 หลักทางอีเมล → เข้าสู่ระบบ · ลืมรหัสผ่าน: รหัสทางอีเมล → ตั้งรหัสใหม่
struct EmailAuthView: View {
    enum Step { case login, signup, verify, forgot, reset }

    @EnvironmentObject private var session: Session
    @State private var step: Step = .login
    @State private var email = ""
    @State private var password = ""
    @State private var name = ""
    @State private var code = ""
    @State private var busy = false
    @State private var error: String?
    @State private var notice: String?
    @State private var wait = 0

    /// กติกาเดียวกับ shared/email-auth.ts
    static let passwordMin = 8
    static func weak(_ p: String) -> Bool {
        p.count < passwordMin || p.count > 72 || p.rangeOfCharacter(from: .letters) == nil || p.rangeOfCharacter(from: .decimalDigits) == nil
    }

    private var title: String {
        switch step {
        case .login: "เข้าสู่ระบบด้วยอีเมล"
        case .signup: "สมัครสมาชิกด้วยอีเมล"
        case .verify: "ยืนยันอีเมล"
        case .forgot: "ลืมรหัสผ่าน"
        case .reset: "ตั้งรหัสผ่านใหม่"
        }
    }

    private var buttonTitle: String {
        if busy { return "กำลังดำเนินการ…" }
        switch step {
        case .login: return "เข้าสู่ระบบ"
        case .signup: return "สมัครและรับรหัสทางอีเมล"
        case .verify: return "ยืนยันและเข้าสู่ระบบ"
        case .forgot: return "ส่งรหัสไปที่อีเมล"
        case .reset: return "ตั้งรหัสผ่านใหม่และเข้าสู่ระบบ"
        }
    }

    private var codeStep: Bool { step == .verify || step == .reset }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text(title).font(.kTitle2.bold())
                if let notice { Text(notice).font(.kSubheadline).foregroundStyle(Theme.muted) }
                ErrorBanner(message: error)

                if !codeStep {
                    TextField("อีเมล", text: $email)
                        .keyboardType(.emailAddress)
                        .textContentType(.username)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .textFieldStyle(.roundedBorder)
                }
                if step == .signup {
                    TextField("ชื่อที่แสดง (ไม่บังคับ)", text: $name)
                        .textContentType(.name)
                        .textFieldStyle(.roundedBorder)
                }
                if codeStep {
                    TextField("รหัส 6 หลักจากอีเมล", text: $code)
                        .keyboardType(.numberPad)
                        .textContentType(.oneTimeCode)
                        .textFieldStyle(.roundedBorder)
                        .onChange(of: code) { _, v in code = String(v.filter(\.isNumber).prefix(6)) }
                }
                if step == .login || step == .signup || step == .reset {
                    SecureField(step == .reset ? "รหัสผ่านใหม่" : "รหัสผ่าน", text: $password)
                        .textContentType(step == .login ? .password : .newPassword)
                        .textFieldStyle(.roundedBorder)
                    if step != .login {
                        Text("อย่างน้อย \(Self.passwordMin) ตัว มีทั้งตัวอักษรและตัวเลข").font(.kFootnote).foregroundStyle(Theme.muted)
                    }
                }

                Button(buttonTitle) { Task { await submit() } }
                    .buttonStyle(PrimaryButtonStyle())
                    .disabled(busy)

                if codeStep {
                    Button(wait > 0 ? "ขอรหัสใหม่ได้ใน \(wait) วินาที" : "ขอรหัสใหม่") { Task { await resend() } }
                        .frame(maxWidth: .infinity)
                        .disabled(busy || wait > 0)
                }

                HStack {
                    if step == .login {
                        Button("ยังไม่มีบัญชี? สมัครสมาชิก") { go(.signup) }
                        Spacer()
                        Button("ลืมรหัสผ่าน") { go(.forgot) }
                    } else {
                        Button("มีบัญชีแล้ว? เข้าสู่ระบบ") { go(.login) }
                    }
                }
                .font(.kSubheadline)
                .tint(Theme.brand)

                if step == .login {
                    Text("เคยเข้าด้วย Google? ใช้ปุ่ม Google ได้เลย หรือกดลืมรหัสผ่านเพื่อตั้งรหัสผ่านให้บัญชีเดิม")
                        .font(.kFootnote).foregroundStyle(Theme.muted)
                }
            }
            .padding(24)
        }
        .navigationTitle("อีเมล")
        .navigationBarTitleDisplayMode(.inline)
        .task(id: wait) {
            guard wait > 0 else { return }
            try? await Task.sleep(nanoseconds: 1_000_000_000)
            wait -= 1
        }
    }

    private func go(_ s: Step) {
        step = s
        error = nil
        notice = nil
        code = ""
    }

    private func run(_ work: () async throws -> Void) async {
        busy = true
        error = nil
        defer { busy = false }
        do { try await work() } catch { self.error = error.localizedDescription }
    }

    private func submit() async {
        let mail = email.trimmingCharacters(in: .whitespaces)
        switch step {
        case .login:
            await run { try await session.emailLogin(email: mail, password: password) }
        case .signup:
            if Self.weak(password) { error = "รหัสผ่านต้องยาว \(Self.passwordMin) ตัวขึ้นไป และมีทั้งตัวอักษรและตัวเลข"; return }
            await run {
                try await session.emailSignup(email: mail, password: password, name: name)
                go(.verify)
                wait = 60
                notice = "ส่งรหัส 6 หลักไปที่ \(mail) แล้ว (ดูในกล่องจดหมายขยะด้วย)"
            }
        case .verify:
            await run { try await session.emailVerify(email: mail, code: code) }
        case .forgot:
            await run {
                try await session.emailForgot(email: mail)
                go(.reset)
                password = ""
                wait = 60
                notice = "ถ้า \(mail) มีบัญชีอยู่ เราส่งรหัส 6 หลักไปให้แล้ว"
            }
        case .reset:
            if Self.weak(password) { error = "รหัสผ่านต้องยาว \(Self.passwordMin) ตัวขึ้นไป และมีทั้งตัวอักษรและตัวเลข"; return }
            await run { try await session.emailReset(email: mail, code: code, password: password) }
        }
    }

    private func resend() async {
        let mail = email.trimmingCharacters(in: .whitespaces)
        await run {
            if step == .verify { try await session.emailSignup(email: mail, password: password, name: name) }
            else { try await session.emailForgot(email: mail) }
            wait = 60
            notice = "ส่งรหัสใหม่แล้ว"
        }
    }
}
