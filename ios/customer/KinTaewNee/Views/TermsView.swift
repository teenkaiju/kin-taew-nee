import SwiftUI

/// ยอมรับข้อกำหนด + นโยบายความเป็นส่วนตัว (ต้องทำก่อนสั่งครั้งแรก) · รับข่าวโปรไม่บังคับ
struct TermsView: View {
    @EnvironmentObject private var session: Session
    @State private var terms = false
    @State private var privacy = false
    @State private var promo = false
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Text("ก่อนเริ่มสั่งอาหาร อ่านและกดยอมรับข้อกำหนดของกินแถวนี้")
                    Link("อ่านข้อกำหนดการใช้งาน", destination: Config.siteOrigin.appendingPathComponent("terms"))
                    Link("อ่านนโยบายความเป็นส่วนตัว", destination: Config.siteOrigin.appendingPathComponent("privacy"))
                }
                Section {
                    Toggle("ยอมรับข้อกำหนดการใช้งาน", isOn: $terms)
                    Toggle("ยอมรับนโยบายความเป็นส่วนตัว", isOn: $privacy)
                    Toggle("รับข่าวโปรโมชันจากร้าน (ไม่บังคับ)", isOn: $promo)
                }
                if let error { Section { ErrorBanner(message: error) } }
                Section {
                    Button(busy ? "กำลังบันทึก…" : "ยืนยัน") {
                        Task {
                            busy = true
                            defer { busy = false }
                            do { try await session.acceptTerms(promo: promo) } catch { self.error = error.localizedDescription }
                        }
                    }
                    .disabled(!terms || !privacy || busy)
                }
            }
            .navigationTitle("ข้อกำหนดการใช้งาน")
            .navigationBarTitleDisplayMode(.inline)
        }
        .interactiveDismissDisabled()
    }
}

/// ชื่อ-นามสกุล + ชื่อเล่น (ร้านใช้เรียกรับอาหาร) + ที่ส่งประจำ
struct ProfileEditView: View {
    let required: Bool
    @EnvironmentObject private var session: Session
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var nickname = ""
    @State private var homeNote = ""
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        NavigationStack {
            Form {
                if required {
                    Section { Text("กรอกชื่อก่อนเริ่มสั่ง ร้านจะใช้ชื่อเล่นเรียกตอนรับอาหาร") }
                }
                Section("ชื่อ-นามสกุล") { TextField("ชื่อ-นามสกุล", text: $name).textContentType(.name) }
                Section("ชื่อเล่น") { TextField("ชื่อเล่น", text: $nickname).textContentType(.nickname) }
                Section("ที่ส่งประจำ (ไม่บังคับ)") { TextField("เช่น หอพัก ห้อง 305", text: $homeNote) }
                if let error { Section { ErrorBanner(message: error) } }
            }
            .navigationTitle("โปรไฟล์")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if !required {
                    ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(busy ? "กำลังบันทึก…" : "บันทึก") {
                        Task {
                            busy = true
                            defer { busy = false }
                            do {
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
        .interactiveDismissDisabled(required)
    }
}
