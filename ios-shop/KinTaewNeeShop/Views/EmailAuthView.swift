import SwiftUI

/// สมัคร / เข้าสู่ระบบ / ลืมรหัสผ่าน ด้วยอีเมล + รหัสผ่าน 5 หน้า (เหมือนเว็บ src/features/auth/EmailFlow.tsx) · ไฟล์นี้เหมือนกันทั้งแอปลูกค้าและร้านค้า
/// สมัคร: อีเมล ชื่อ รหัสผ่าน → รหัส 6 หลักทางอีเมล → เข้าสู่ระบบ · ลืมรหัสผ่าน: รหัสทางอีเมล → ตั้งรหัสใหม่
struct EmailAuthView: View {
    enum Step { case login, signup, verify, forgot, reset }

    /// กลับหน้าเข้าสู่ระบบ
    let onBack: () -> Void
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

    private var mail: String { email.trimmingCharacters(in: .whitespaces) }
    /// กติกาเดียวกับ shared/email-auth.ts
    private var weak: Bool { !PasswordRules.long(password) || password.count > 72 || !PasswordRules.mixed(password) }
    private var codeStep: Bool { step == .verify || step == .reset }

    private var steps: AuthSteps? {
        let up = ["กรอกอีเมล", "ใส่รหัส", "ตกลงกัน"], lost = ["กรอกอีเมล", "ตั้งรหัสใหม่", "เข้าสู่ระบบ"]
        switch step {
        case .login: return nil
        case .signup: return AuthSteps(names: up, now: 1)
        case .verify: return AuthSteps(names: up, now: 2)
        case .forgot: return AuthSteps(names: lost, now: 1)
        case .reset: return AuthSteps(names: lost, now: 2)
        }
    }

    private var words: (title: String, sub: String, button: String) {
        switch step {
        case .login: return ("เข้าด้วยอีเมล", "ใช้บัญชีเดียวกันได้ทั้งแอปลูกค้าและร้านค้า", "เข้าสู่ระบบ")
        case .signup: return ("สมัครสมาชิก", "กรอกอีเมล แล้วเราส่งรหัส 6 หลักไปให้", "รับรหัสทางอีเมล")
        case .verify: return ("ใส่รหัส 6 หลัก", "ส่งไปที่ \(mail) แล้ว ดูในกล่องจดหมายขยะด้วย", "ยืนยันและเข้าสู่ระบบ")
        case .forgot: return ("ลืมรหัสผ่าน", "ใส่อีเมลที่ใช้สมัคร เราส่งรหัส 6 หลักไปให้", "ส่งรหัสไปที่อีเมล")
        case .reset: return ("ตั้งรหัสผ่านใหม่", "ถ้า \(mail) มีบัญชีอยู่ เราส่งรหัสไปให้แล้ว", "ตั้งรหัสและเข้าสู่ระบบ")
        }
    }

    private var ready: Bool {
        switch step {
        case .login, .signup: return !mail.isEmpty && !password.isEmpty
        case .verify: return code.count == 6
        case .forgot: return !mail.isEmpty
        case .reset: return code.count == 6 && !password.isEmpty
        }
    }

    var body: some View {
        AuthStage(mood: error == nil ? .idle : .error, steps: steps) {
            AuthHead(title: words.title, sub: words.sub, step: steps?.now, onBack: back)
            if codeStep {
                CodeBoxes(label: "รหัส 6 หลักจากอีเมล", code: $code)
            } else {
                AuthField(label: "อีเมล", text: $email)
                    .keyboardType(.emailAddress).textContentType(.username).textInputAutocapitalization(.never).autocorrectionDisabled()
            }
            if step == .signup { AuthField(label: "ชื่อที่แสดง", text: $name, optional: true).textContentType(.name) }
            if step == .login || step == .signup || step == .reset {
                AuthField(label: step == .login ? "รหัสผ่าน" : step == .reset ? "รหัสผ่านใหม่" : "ตั้งรหัสผ่าน", text: $password, secret: true)
                    .textContentType(step == .login ? .password : .newPassword).textInputAutocapitalization(.never).autocorrectionDisabled()
            }
            if step == .signup || step == .reset { PasswordRules(text: password) }
            if step == .login {
                Button("ลืมรหัสผ่าน") { go(.forgot) }
                    .font(.kCallout.weight(.semibold)).foregroundStyle(Theme.brandDark)
                    .frame(minHeight: 44).contentShape(Rectangle())
                    .frame(maxWidth: .infinity, alignment: .trailing).padding(.vertical, -10)
            }
            if let error { AuthAlert(text: error) }
            if codeStep {
                Button(wait > 0 ? "ขอรหัสใหม่ได้ใน \(wait) วินาที" : "ขอรหัสใหม่") { Task { await resend() } }
                    .font(.kCallout.weight(wait > 0 ? .regular : .semibold)).foregroundStyle(wait > 0 ? Theme.muted : Theme.brandDark)
                    .frame(maxWidth: .infinity, minHeight: 44).disabled(busy || wait > 0)
            }
            if let notice, error == nil { Text(notice).font(.kSubheadline).foregroundStyle(Theme.muted).frame(maxWidth: .infinity) }
            if step == .login, error == nil {
                AuthNote(icon: "envelope", text: "เคยเข้าด้วย Google กดกลับไปใช้ปุ่ม Google ได้เลย หรือกดลืมรหัสผ่านเพื่อตั้งรหัสให้บัญชีเดิม")
            }
            AuthFoot {
                Button(words.button) { Task { await submit() } }.buttonStyle(AuthButton(busy: busy)).disabled(!ready || busy)
                switch step {
                case .login: Button("ยังไม่มีบัญชี? สมัครสมาชิก") { go(.signup) }.buttonStyle(AuthButton(kind: .text))
                case .signup: Button("มีบัญชีแล้ว? เข้าสู่ระบบ") { go(.login) }.buttonStyle(AuthButton(kind: .text))
                case .forgot: Button("นึกออกแล้ว กลับไปเข้าสู่ระบบ") { go(.login) }.buttonStyle(AuthButton(kind: .text))
                default: EmptyView()
                }
            }
        }
        .id(step)
        .task(id: wait) {
            guard wait > 0 else { return }
            try? await Task.sleep(nanoseconds: 1_000_000_000)
            if !Task.isCancelled { wait -= 1 }
        }
    }

    /// ถอยทีละขั้น ค่าที่กรอกไว้ยังอยู่
    private func back() {
        switch step {
        case .login: onBack()
        case .signup, .forgot: go(.login)
        case .verify: go(.signup)
        case .reset: go(.forgot)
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
        if (step == .signup || step == .reset) && weak { error = "รหัสผ่านต้องยาว 8 ตัวขึ้นไป และมีทั้งตัวอักษรและตัวเลข"; return }
        await run {
            switch step {
            case .login: try await session.emailLogin(email: mail, password: password)
            case .signup:
                try await session.emailSignup(email: mail, password: password, name: name)
                go(.verify)
                wait = 60
            case .verify: try await session.emailVerify(email: mail, code: code)
            case .forgot:
                try await session.emailForgot(email: mail)
                password = ""
                go(.reset)
                wait = 60
            case .reset: try await session.emailReset(email: mail, code: code, password: password)
            }
        }
    }

    private func resend() async {
        await run {
            if step == .verify { try await session.emailSignup(email: mail, password: password, name: name) } else { try await session.emailForgot(email: mail) }
            wait = 60
            notice = "ส่งรหัสใหม่แล้ว"
        }
    }
}
