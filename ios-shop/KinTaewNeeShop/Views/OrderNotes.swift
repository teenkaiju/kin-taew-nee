import SwiftUI

/// ใส่ข้อความของลูกค้าเป็นหมายเหตุในออเดอร์ (#213) · คู่กับ src/components/chat/OrderNoteSheet.tsx · คนส่งใส่ไม่ได้

/// GET /orders/:id/notes
struct OrderNotes: Decodable {
    struct Item: Decodable, Identifiable, Hashable { let id: String; let name: String; let qty: Int; let optionsText: String?
        var line: String { [name, optionsText ?? ""].filter { !$0.isEmpty }.joined(separator: " ") }
    }
    struct Note: Decodable, Identifiable, Hashable { let id: String; let itemId: String?; let body: String }
    let code: String
    @Flag var open: Bool
    let items: [Item]
    let notes: [Note]
    func name(_ id: String?) -> String { items.first { $0.id == id }?.line ?? "ทั้งออเดอร์" }
}

/// เปิดหน้าใส่หมายเหตุจากข้อความ หรือเปิดหมายเหตุที่ใส่ไว้แล้ว
enum NoteStart: Identifiable {
    case message(ChatQuote)
    case note(String)
    var id: String {
        switch self {
        case .message(let q): return "m\(q.id)"
        case .note(let id): return "n\(id)"
        }
    }
}

/// บรรทัดในแชท: ใส่อะไรไว้ในออเดอร์แล้ว · แตะเพื่อแก้หรือลบ
struct NoteEventRow: View {
    let event: ChatEvent
    var edit: ((String) -> Void)?
    var body: some View {
        let label = HStack(spacing: 6) {
            Image(systemName: "note.text").accessibilityHidden(true)
            Text("ใส่ในออเดอร์แล้ว: \(event.note ?? "") · \(BKK.time(event.at))").multilineTextAlignment(.center)
        }
        .font(.kCaption).foregroundStyle(Theme.muted)
        if let edit, let id = event.noteId {
            Button { edit(id) } label: { label.frame(minHeight: 44).contentShape(Rectangle()) }
                .buttonStyle(.plain).padding(.vertical, -10).accessibilityHint("แก้หรือลบหมายเหตุ")
        } else { label }
    }
}

struct OrderNoteSheet: View {
    let orderId: String
    let start: NoteStart
    /// อาหารเสร็จแล้ว: ตอบกลับข้อความนั้นแทน
    let onReply: (ChatQuote) -> Void
    let onSaved: @MainActor () async -> Void
    /// ลูกค้าขอของเพิ่ม: ไปหน้าส่ง QR พร้อมข้อความนี้ · nil = ออเดอร์นี้เก็บเงินเพิ่มไม่ได้
    var onCharge: ((String) -> Void)?

    @Environment(\.dismiss) private var dismiss
    @State private var data: OrderNotes?
    @State private var item: String?
    @State private var text = ""
    @State private var editing = false
    @State private var busy = false
    @State private var error: String?
    @State private var done = 0

    /// ตรงกับเซิร์ฟเวอร์ (NOTE_MAX)
    private static let max = 140
    private var path: String { "/orders/\(orderId)/notes" }
    private var said: String { text.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var noteId: String? { if case .note(let id) = start { return id } else { return nil } }
    /// ข้อความขอเพิ่มของ: ให้เลือกว่าใส่ฟรีหรือเก็บเงินเพิ่ม
    private var asksMore: Bool { if case .message(let q) = start { return onCharge != nil && q.body.contains("เพิ่ม") } else { return false } }
    private var note: OrderNotes.Note? { data?.notes.first { $0.id == noteId } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if let data { content(data) } else if error == nil { ProgressView().frame(maxWidth: .infinity, minHeight: 120) }
                if let error { Text(error).font(.kSubheadline).foregroundStyle(Theme.bad).fixedSize(horizontal: false, vertical: true) }
            }
            .padding(.horizontal, 20).padding(.top, 28).padding(.bottom, 20)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .scrollBounceBehavior(.basedOnSize)
        .background(Theme.surface)
        .presentationDetents(noteId == nil || editing ? [.medium, .large] : [.height(230)])
        .presentationDragIndicator(.visible)
        .sensoryFeedback(.success, trigger: done)
        .task { await load(first: true) }
    }

    @ViewBuilder
    private func content(_ d: OrderNotes) -> some View {
        if noteId != nil, note == nil {
            title("หมายเหตุนี้ถูกลบไปแล้ว")
            soft("ปิด") { dismiss() }
        } else if !d.open {
            title("ใส่ในออเดอร์ไม่ได้แล้ว")
            Text("ตอบลูกค้าในแชทแทน").font(.kBody).foregroundStyle(Theme.muted)
            if case .message(let q) = start {
                soft("ตอบกลับ") {
                    dismiss()
                    onReply(q)
                }
            } else { soft("ปิด") { dismiss() } }
        } else if let note, !editing {
            title(note.body)
            Text(d.name(note.itemId)).font(.kBody).foregroundStyle(Theme.muted)
            HStack(spacing: 8) {
                soft("แก้") {
                    text = note.body
                    editing = true
                }
                soft("ลบออก", Theme.bad) { save("DELETE", "\(path)/\(note.id)", [:], "ลบหมายเหตุแล้ว") }
            }
        } else { form(d) }
    }

    @ViewBuilder
    private func form(_ d: OrderNotes) -> some View {
        title(note == nil ? "ใส่ในออเดอร์ #\(d.code)" : "แก้หมายเหตุ")
        if let note {
            Text(d.name(note.itemId)).font(.kBody).foregroundStyle(Theme.muted)
        } else {
            VStack(spacing: 8) {
                ForEach(d.items) { i in choice(i.id, i.line, "×\(i.qty)") }
                choice(nil, "ทั้งออเดอร์", nil)
            }
        }
        VStack(alignment: .leading, spacing: 6) {
            Text("หมายเหตุถึงครัว").font(.kFootnote.weight(.semibold)).foregroundStyle(Theme.ink)
            TextField("เช่น ไม่ใส่ผักชี", text: $text).font(.kBody)
                .padding(.horizontal, 14).frame(minHeight: 48).background(Theme.fill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                .accessibilityLabel("หมายเหตุถึงครัว")
                .onChange(of: text) { _, v in if v.count > Self.max { text = String(v.prefix(Self.max)) } }
            Text(asksMore ? "หมายเหตุไม่เปลี่ยนราคา ของที่คิดเงินเพิ่ม ให้ส่ง QR เก็บเงินเพิ่มแทน" : "หมายเหตุไม่เปลี่ยนราคา").hint()
        }
        if asksMore { freeOrCharge } else { saveButton }
    }

    private var freeOrCharge: some View {
        HStack(spacing: 8) {
            soft("ใส่ฟรี") { save("POST", path, ["item_id": item, "body": said], "ใส่ในออเดอร์แล้ว") }.disabled(said.isEmpty)
            Button("เก็บเงินเพิ่ม") {
                dismiss()
                onCharge?(said)
            }
            .buttonStyle(PrimaryButtonStyle(height: 50))
            .disabled(busy)
        }
    }

    private var saveButton: some View {
        Button(note == nil ? "ใส่ในออเดอร์" : "บันทึก") {
            if let note { save("PATCH", "\(path)/\(note.id)", ["body": said], "ใส่ในออเดอร์แล้ว") } else { save("POST", path, ["item_id": item, "body": said], "ใส่ในออเดอร์แล้ว") }
        }
        .buttonStyle(PrimaryButtonStyle(height: 50))
        .disabled(busy || said.isEmpty)
    }

    private func title(_ t: String) -> some View {
        Text(t).font(.kTitle2).foregroundStyle(Theme.ink).fixedSize(horizontal: false, vertical: true).accessibilityAddTraits(.isHeader)
    }

    private func choice(_ id: String?, _ name: String, _ qty: String?) -> some View {
        let on = item == id
        return Button { item = id } label: {
            HStack(spacing: 12) {
                Image(systemName: on ? "largecircle.fill.circle" : "circle").font(.system(size: 20)).foregroundStyle(on ? Theme.brand : Theme.muted)
                Text(name).font(.kBody.weight(on ? .semibold : .regular)).foregroundStyle(Theme.ink).multilineTextAlignment(.leading)
                Spacer(minLength: 0)
                if let qty { Text(qty).font(.kFootnote).foregroundStyle(Theme.muted) }
            }
            .padding(.horizontal, 14).padding(.vertical, 8).frame(minHeight: 52)
            .background(on ? Theme.brandTint : Theme.surface, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(on ? Theme.brand : Theme.line))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    private func soft(_ t: String, _ color: Color = Theme.ink, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(t).font(.kBody.weight(.semibold)).foregroundStyle(color)
                .frame(maxWidth: .infinity, minHeight: 50)
                .background(Theme.fill, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        }
        .buttonStyle(.plain)
        .disabled(busy)
    }

    private func load(first: Bool = false) async {
        do {
            let d: OrderNotes = try await APIClient.shared.get(path)
            if first, case .message(let q) = start {
                text = String(q.body.split(whereSeparator: \.isWhitespace).joined(separator: " ").prefix(Self.max))
                // ลูกค้าพิมพ์ชื่อเมนูมาด้วย: เลือกให้เลย · ไม่มี = รายการแรก
                item = (d.items.first { text.contains($0.name) } ?? d.items.first)?.id
            }
            data = d
        } catch { self.error = error.localizedDescription }
    }

    private func save(_ method: String, _ to: String, _ json: [String: Any?], _ told: String) {
        busy = true
        error = nil
        Task { @MainActor in
            defer { busy = false }
            do {
                try await APIClient.shared.run(method, to, json)
                done += 1
                Toast.show(told)
                await onSaved()
                dismiss()
            } catch {
                self.error = error.localizedDescription
                // ครัวทำเสร็จไปแล้ว หรือมีคนในร้านลบไปก่อน: ให้เห็นของล่าสุด
                await load()
            }
        }
    }
}
