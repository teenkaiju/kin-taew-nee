import SwiftUI

/// ข้อความด่วน (สูงสุด 8) + ตอบอัตโนมัติเมื่อร้านปิด — เจ้าของร้านเท่านั้น
struct ChatSettingsPage: View {
    @StateObject private var settings = Loader<ChatSettings>("/shop/chat-settings")
    @Environment(\.dismiss) private var dismiss
    @State private var quick: [String] = []
    @State private var draft = ""
    @State private var auto = false
    @State private var reply = "ร้านปิดแล้ว จะตอบพรุ่งนี้ 10:00 นะคะ"
    @State private var ready = false
    @State private var busy = false
    @State private var error: String?

    private var max: Int { settings.data?.max ?? 8 }

    var body: some View {
        Page(title: "ข้อความด่วน", form: true) {
            if !ready {
                LoadingOrError(error: settings.error) { await load() }
            } else {
                Text("ข้อความที่กดส่งได้ทันทีในห้องแชท เรียงตามที่จัดไว้ สูงสุด \(max) ข้อความ").hint()
                VStack(spacing: 0) {
                    ForEach(Array(quick.enumerated()), id: \.element) { i, q in
                        HStack(spacing: 4) {
                            Text(q).font(.kBody).frame(maxWidth: .infinity, alignment: .leading)
                            iconButton("arrow.up", "เลื่อนขึ้น: \(q)", i == 0) { quick.swapAt(i, i - 1) }
                            iconButton("arrow.down", "เลื่อนลง: \(q)", i == quick.count - 1) { quick.swapAt(i, i + 1) }
                            iconButton("xmark", "ลบ: \(q)", quick.count <= 1) { quick.remove(at: i) }
                        }
                        if i < quick.count - 1 { Divider() }
                    }
                }
                .card()
                HStack(alignment: .bottom, spacing: 8) {
                    Field(label: "เพิ่มข้อความใหม่", text: $draft, placeholder: quick.count >= max ? "ครบ \(max) ข้อความแล้ว" : "")
                    Button("เพิ่ม") {
                        let v = String(draft.trimmingCharacters(in: .whitespaces).prefix(60))
                        if !v.isEmpty, !quick.contains(v) { quick.append(v) }
                        draft = ""
                    }
                    .buttonStyle(SecondaryButtonStyle(full: false))
                    .disabled(quick.count >= max || draft.trimmingCharacters(in: .whitespaces).isEmpty)
                }
                if let d = settings.data?.defaults { Button("ใช้ชุดเริ่มต้น") { quick = d }.font(.kSubheadline) }
                VStack(alignment: .leading, spacing: 12) {
                    SwitchRow(title: "ตอบอัตโนมัติเมื่อร้านปิด", sub: "ลูกค้าทักตอนร้านปิด ระบบตอบให้ ชั่วโมงละครั้งต่อออเดอร์", on: $auto)
                    if auto { Field(label: "ข้อความตอบอัตโนมัติ", text: $reply, multiline: true) }
                }
                .card()
                ErrorBanner(message: error)
                Button(busy ? "กำลังบันทึก…" : "บันทึก") { save() }
                    .buttonStyle(PrimaryButtonStyle())
                    .disabled(busy || quick.isEmpty || (auto && reply.trimmingCharacters(in: .whitespaces).isEmpty))
            }
        }
        .task { await load() }
    }

    private func iconButton(_ icon: String, _ label: String, _ disabled: Bool, _ action: @escaping () -> Void) -> some View {
        Button { withAnimation(Motion.move, action) } label: { Image(systemName: icon).frame(width: 38, height: 44) }
            .disabled(disabled).foregroundStyle(disabled ? Theme.line : Theme.muted).accessibilityLabel(label)
    }

    private func load() async {
        guard !ready else { return }
        await settings.load()
        guard let d = settings.data else { return }
        quick = d.quick
        auto = d.autoReply != nil
        if let r = d.autoReply { reply = r }
        ready = true
    }

    private func save() {
        busy = true
        Task {
            do {
                try await APIClient.shared.run("PUT", "/shop/chat-settings", ["quick": quick, "auto_reply": orNull(auto ? String(reply.prefix(200)) : nil)])
                Toast.show("บันทึกการตั้งค่าแชทแล้ว")
                dismiss()
            } catch { self.error = userMessage(error) }
            busy = false
        }
    }
}
