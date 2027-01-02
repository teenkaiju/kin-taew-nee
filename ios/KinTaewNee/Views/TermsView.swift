import SwiftUI

/// ยอมรับข้อกำหนด + นโยบายความเป็นส่วนตัว (ต้องทำก่อนสั่งครั้งแรก) · รับข่าวโปรไม่บังคับ
/// ข้อความ 5 ข้อเหมือนเว็บ (src/features/auth/TermsPage.tsx) · ฉบับใหม่ใน docs/design/login ยังเป็นร่าง ห้ามใส่
struct TermsView: View {
    @EnvironmentObject private var session: Session
    @State private var terms = false
    @State private var privacy = false
    @State private var promo = false
    @State private var busy = false
    @State private var error: String?

    private var ready: Bool { terms && privacy }

    var body: some View {
        AuthTerms {
            AuthHead(title: "ตกลงกันก่อนสั่ง", sub: "สรุป 5 ข้อที่ควรรู้")
            AuthPoint(icon: "storefront", title: "กินแถวนี้คืออะไร", text: "ที่สั่งอาหารจากร้านหลัง มจพ ร้านเป็นคนทำอาหาร รับเงิน และส่งอาหารเอง")
            AuthPoint(icon: "banknote", title: "การจ่ายเงิน", text: "จ่ายตรงกับร้าน เงินไม่ผ่านแอป เรื่องเงินคืนคุยกับร้าน ทีมงานช่วยประสานได้")
            AuthPoint(icon: "arrow.uturn.backward", title: "การยกเลิก", text: "ยกเลิกเองได้ก่อนร้านรับออเดอร์ หลังจากนั้นติดต่อร้านในแชตออเดอร์")
            AuthPoint(icon: "nosign", title: "สิ่งที่ห้ามทำ", text: "สั่งปลอม รีวิวปลอม หรือใช้บัญชีคนอื่น ทีมงานระงับบัญชีได้")
            AuthPoint(icon: "lock", title: "ข้อมูลของคุณ", text: "เก็บชื่อ อีเมล รูปจาก Google หรือ LINE ที่ส่งประจำ และประวัติออเดอร์ ส่งให้เฉพาะร้านที่คุณสั่ง ขอลบบัญชีได้ที่หน้าบัญชี")
            VStack(alignment: .leading, spacing: 0) {
                link("อ่านข้อกำหนดการใช้งาน", "terms")
                link("อ่านนโยบายความเป็นส่วนตัว", "privacy")
            }
        } ticks: {
            AuthTick(text: "ฉันอ่านและยอมรับข้อกำหนดการใช้งาน", on: $terms)
            AuthTick(text: "ฉันรับทราบนโยบายความเป็นส่วนตัว", on: $privacy)
            AuthTick(text: "รับข่าวโปรโมชันของร้านแถวนี้", on: $promo, note: "ไม่บังคับ ปิดได้ทุกเมื่อในตั้งค่า")
            if let error { AuthAlert(text: error) }
            Button(ready ? "ยอมรับและไปต่อ" : "ติ๊ก 2 ข้อแรกก่อนไปต่อ") { submit() }
                .buttonStyle(AuthButton(busy: busy)).disabled(!ready || busy).padding(.top, 8)
            Button("ไม่ยอมรับ ออกจากระบบ") { Task { await session.logout() } }
                .buttonStyle(AuthButton(kind: .text)).disabled(busy)
        }
        .tint(Theme.brandText)
    }

    private func link(_ t: String, _ path: String) -> some View {
        Link(destination: Config.siteOrigin.appendingPathComponent(path)) {
            HStack(spacing: 4) { Text(t); Image(systemName: "chevron.right").font(.system(size: 12, weight: .semibold)) }
                .font(.noto(15, .callout, .semibold)).foregroundStyle(Theme.brandDark).frame(minHeight: 44)
        }
    }

    private func submit() {
        busy = true
        error = nil
        Task {
            do { try await session.acceptTerms(promo: promo) } catch { self.error = error.localizedDescription }
            busy = false
        }
    }
}

/// กรอกชื่อครั้งแรก: ชื่อเล่นขึ้นในฟองคำของปิ่นโตทันทีที่พิมพ์ · onSave บอกชื่อเล่นก่อนส่ง เพื่อขึ้นหน้า "พร้อมแล้ว"
struct HelloView: View {
    let onSave: (String) -> Void
    @EnvironmentObject private var session: Session
    @State private var name = ""
    @State private var nickname = ""
    @State private var homeNote = ""
    @State private var busy = false
    @State private var error: String?

    private func trim(_ s: String) -> String { s.trimmingCharacters(in: .whitespaces) }

    var body: some View {
        AuthStage(mood: error == nil ? .idle : .error, speech: trim(nickname)) {
            AuthHead(title: "ให้ร้านเรียกว่าอะไรดี", sub: "ร้านใช้ชื่อเล่นเรียกตอนรับอาหาร")
            AuthHello(name: trim(nickname))
            AuthField(label: "ชื่อเล่น", text: $nickname).textContentType(.nickname)
            AuthField(label: "ชื่อ-นามสกุล", text: $name).textContentType(.name)
            AuthField(label: "ที่ส่งประจำ", text: $homeNote, hint: "เช่น หอพัก ห้อง 305", optional: true)
            if let error { AuthAlert(text: error) }
            AuthFoot {
                Button("เริ่มสั่งอาหาร") { submit() }
                    .buttonStyle(AuthButton(busy: busy)).disabled(busy || trim(name).isEmpty || trim(nickname).isEmpty)
            }
        }
        .tint(Theme.brandText)
        .onAppear {
            guard let u = session.user else { return }
            name = u.name
            nickname = u.nickname ?? ""
            homeNote = u.homeNote ?? ""
        }
    }

    private func submit() {
        busy = true
        error = nil
        onSave(trim(nickname))
        Task {
            do { try await session.saveProfile(name: name, nickname: nickname, homeNote: homeNote) } catch { self.error = error.localizedDescription }
            busy = false
        }
    }
}

/// แก้ชื่อ-นามสกุล ชื่อเล่น และที่ส่งประจำ จากหน้าบัญชี (ครั้งแรกใช้ HelloView)
struct ProfileEditView: View {
    @EnvironmentObject private var session: Session
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var nickname = ""
    @State private var homeNote = ""
    /// เบอร์ที่จำไว้ใช้ตอนสั่ง (nil = ยังโหลดไม่เสร็จ ไม่ส่งไปทับ)
    @State private var phone: String?
    @State private var oldPhone = ""
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        NavigationStack {
            Form {
                Section("ชื่อ-นามสกุล") { TextField("ชื่อ-นามสกุล", text: $name).textContentType(.name) }
                Section("ชื่อเล่น") { TextField("ชื่อเล่น", text: $nickname).textContentType(.nickname) }
                Section("ที่ส่งประจำ (ไม่บังคับ)") { TextField("เช่น หอพัก ห้อง 305", text: $homeNote) }
                if phone != nil {
                    Section {
                        TextField("เบอร์มือถือ", text: Binding(get: { phone ?? "" }, set: { phone = $0 })).keyboardType(.phonePad).textContentType(.telephoneNumber)
                        if phone?.isEmpty == false { Button("ลบเบอร์", role: .destructive) { phone = "" } }
                    } header: { Text("เบอร์มือถือ (ไม่บังคับ)") } footer: { Text("ใส่ให้เองตอนสั่งแบบร้านส่ง · เข้ารหัสก่อนจัดเก็บ") }
                }
                if let error { Section { ErrorBanner(message: error) } }
            }
            .task {
                let p = await SavedPhone.load() ?? ""
                phone = p
                oldPhone = p
            }
            .navigationTitle("โปรไฟล์")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(busy ? "กำลังบันทึก…" : "บันทึก") {
                        Task {
                            busy = true
                            defer { busy = false }
                            do {
                                if let phone, phone != oldPhone { try await SavedPhone.save(phone.trimmingCharacters(in: .whitespaces)) }
                                try await session.saveProfile(name: name, nickname: nickname, homeNote: homeNote)
                                dismiss()
                            } catch { self.error = error.localizedDescription }
                        }
                    }
                    .disabled(busy || name.trimmingCharacters(in: .whitespaces).isEmpty || nickname.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
            .onAppear {
                if let u = session.user {
                    name = u.name
                    nickname = u.nickname ?? ""
                    homeNote = u.homeNote ?? ""
                }
            }
        }
    }
}
