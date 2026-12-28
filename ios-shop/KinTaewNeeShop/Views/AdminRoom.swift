import SwiftUI

// ห้องแชทแอดมินของร้าน: เมนูช่วยเหลือก่อนคุย · ให้ดาวหลังปิดเคส · การ์ดและแผงเมนู ＋ (คู่กับ CaseHelp.tsx, AdminPanel.tsx และ AdminRoom.kt)

/// เลือกเรื่อง → วิธีแก้ → แก้ได้แล้ว หรือคุยกับแอดมิน · "เรื่องอื่น" ไปหาแอดมินเลย
struct HelpMenuView: View {
    let topics: [HelpTopic]
    let onAdmin: (String) -> Void
    @EnvironmentObject private var router: Router
    @State private var topic: HelpTopic?
    @State private var open: String?
    @State private var solved = false

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let t = topic { answers(t) } else { menu }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    @ViewBuilder
    private var menu: some View {
        Text(solved ? "ดีเลย มีเรื่องอื่นอีกไหม" : "อยากให้ช่วยเรื่องอะไร").font(.kHeadline).accessibilityAddTraits(.isHeader)
        VStack(spacing: 0) {
            ForEach(topics) { t in
                if t.id != topics.first?.id { Divider() }
                Button {
                    solved = false
                    if t.answers.isEmpty { onAdmin(t.id) } else {
                        open = t.answers.count == 1 ? t.answers[0].q : nil
                        topic = t
                    }
                } label: {
                    HStack(spacing: 12) {
                        Image(systemName: Self.icon(t.icon)).foregroundStyle(Theme.muted).frame(width: 26)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(t.title).font(.kBody)
                            if t.answers.isEmpty { Text("คุยกับแอดมินเลย").hint() }
                        }
                        Spacer(minLength: 8)
                        Image(systemName: "chevron.right").font(.kCaption).foregroundStyle(Theme.muted)
                    }
                    .foregroundStyle(Theme.ink)
                    .padding(.horizontal, 14).padding(.vertical, 8)
                    .frame(minHeight: 52)
                    .contentShape(Rectangle())
                }
                .buttonStyle(RowButtonStyle())
            }
        }
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 16))
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(Theme.line))
    }

    @ViewBuilder
    private func answers(_ t: HelpTopic) -> some View {
        Button { topic = nil } label: { Label("เรื่องทั้งหมด", systemImage: "chevron.left").font(.kSubheadline).foregroundStyle(Theme.muted).frame(minHeight: 44) }
            .buttonStyle(RowButtonStyle())
        Text(t.title).font(.kHeadline).accessibilityAddTraits(.isHeader)
        VStack(spacing: 0) {
            ForEach(t.answers) { a in
                if a.id != t.answers.first?.id { Divider() }
                Button { open = open == a.id ? nil : a.id } label: {
                    HStack {
                        Text(a.q).font(.kBody.weight(.semibold)).multilineTextAlignment(.leading)
                        Spacer(minLength: 8)
                        Image(systemName: open == a.id ? "chevron.down" : "chevron.right").font(.kCaption).foregroundStyle(Theme.muted)
                    }
                    .foregroundStyle(Theme.ink)
                    .padding(.horizontal, 14).padding(.vertical, 8)
                    .frame(minHeight: 52)
                    .contentShape(Rectangle())
                }
                .buttonStyle(RowButtonStyle())
                if open == a.id {
                    VStack(alignment: .leading, spacing: 8) {
                        ForEach(Array(a.steps.enumerated()), id: \.offset) { i, s in
                            HStack(alignment: .firstTextBaseline, spacing: 8) {
                                Text("\(i + 1).").foregroundStyle(Theme.muted)
                                Text(s).fixedSize(horizontal: false, vertical: true)
                            }
                            .font(.kBody)
                        }
                        if let url = a.url {
                            Button(a.go ?? "เปิดหน้านี้") { router.open(url: url) }
                                .font(.kBody.weight(.semibold)).foregroundStyle(Theme.brandDark).frame(minHeight: 44)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 14).padding(.bottom, 8)
                }
            }
        }
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 16))
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(Theme.line))
        HStack(spacing: 8) {
            Button("แก้ได้แล้ว") {
                topic = nil
                solved = true
            }
            .buttonStyle(SecondaryButtonStyle(height: 48))
            Button("คุยกับแอดมิน") { onAdmin(t.id) }.buttonStyle(PrimaryButtonStyle(height: 48))
        }
    }

    private static func icon(_ s: String) -> String {
        switch s {
        case "money": "banknote"
        case "orders": "list.bullet.rectangle"
        case "menu": "fork.knife"
        case "clock": "clock"
        case "bell": "bell"
        case "account": "person"
        default: "bubble.left"
        }
    }
}

/// เคสปิดแล้ว: บอกว่าแชทลบเองเมื่อไร และลบฝั่งตัวเองได้เลย
struct ClosedChatRow: View {
    let deletesAt: Int?
    var busy = false
    let clear: () -> Void
    @State private var asking = false

    var body: some View {
        if let deletesAt {
            HStack(spacing: 12) {
                Text("เคสนี้ปิดแล้ว · แชทลบเองใน \(max(1, Int(ceil((Double(deletesAt) - Date().timeIntervalSince1970) / 3600)))) ชม.").hint()
                Spacer(minLength: 0)
                Button("ลบแชท", role: .destructive) { asking = true }.font(.kSubheadline).frame(minHeight: 44).disabled(busy)
            }
            .confirmationDialog("ลบแชทนี้?", isPresented: $asking, titleVisibility: .visible) {
                Button("ลบแชท", role: .destructive, action: clear)
                Button("ยกเลิก", role: .cancel) {}
            } message: { Text("ข้อความหายจากเครื่องของคุณทันที") }
        }
    }
}

/// ให้ดาว 1–5 หลังปิดเคส (ภายใน 7 วัน ครั้งเดียวต่อเคส)
struct RateCaseCard: View {
    let info: SupportCase
    let send: (Int, String) -> Void
    var busy = false
    @State private var stars = 0
    @State private var note = ""

    var body: some View {
        if let done = info.stars {
            VStack(spacing: 4) {
                Stars(value: Double(done), size: 20)
                Text("ให้ \(done) ดาวแล้ว ขอบคุณนะ").hint()
            }
            .frame(maxWidth: .infinity).card()
        } else if info.canRate {
            VStack(spacing: 10) {
                Text("เคส #\(info.no) ปิดแล้ว").hint()
                Text("แอดมินช่วยได้ดีแค่ไหน").font(.kHeadline)
                HStack(spacing: 4) {
                    ForEach(1...5, id: \.self) { i in
                        Button { stars = i } label: {
                            Image(systemName: "star.fill").font(.system(size: 28)).frame(width: 48, height: 48)
                                .foregroundStyle(i <= stars ? Color(hex: 0xF59E0B) : Theme.muted.opacity(0.5))
                        }
                        .buttonStyle(RowButtonStyle())
                        .accessibilityLabel("\(i) ดาว")
                        .accessibilityAddTraits(i == stars ? .isSelected : [])
                    }
                }
                if stars > 0 {
                    Field(label: "ความเห็นถึงทีมงาน", text: $note, placeholder: "บอกเพิ่มได้ ไม่บังคับ", multiline: true)
                    Button("ส่งคะแนน") { send(stars, String(note.prefix(300))) }.buttonStyle(PrimaryButtonStyle(height: 48)).disabled(busy)
                }
            }
            .frame(maxWidth: .infinity).card()
        }
    }
}

extension SupportMessage.Meta {
    /// ผลของคำขอสิทธิ์ · nil = ยังรอร้านตอบ (คู่กับ grantResult ใน SupportThread.tsx)
    var grantResult: String? {
        let when = at.map { " · \(BKK.time($0))" } ?? ""
        switch status {
        case "requested": return nil
        case "granted": return (expiresAt ?? 0) > nowSec ? "อนุญาตแล้ว ใช้ได้ถึง \(BKK.time(expiresAt ?? 0))" : "หมดเวลาแล้ว"
        case "declined": return "ร้านไม่อนุญาต" + when
        case "cancelled": return "ทีมงานยกเลิกคำขอแล้ว" + when
        case "revoked": return "ร้านยกเลิกสิทธิ์แล้ว" + when
        default: return "ปิดสิทธิ์แล้ว" + when
        }
    }
}

/// การ์ดที่ร้านส่งจากแผงเมนู
struct SupportCard: View {
    let kind: String
    let meta: SupportMessage.Meta
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            switch kind {
            case "order":
                Text("ออเดอร์ #\(meta.code ?? "")").font(.kHeadline)
                Text((meta.items ?? []).map { "\($0.name) ×\($0.qty)" }.joined(separator: " · ")).font(.kSubheadline)
                Text("\(Labels.method(meta.method ?? "")) · \(Labels.status(meta.status ?? ""))").font(.kFootnote)
            case "callback":
                Text("ขอให้โทรกลับ").font(.kHeadline)
                Text(meta.phone ?? "").font(.kBody.weight(.bold))
                Text(meta.when ?? "").font(.kFootnote)
                if let n = meta.note, !n.isEmpty { Text(n).font(.kSubheadline) }
                if let t = meta.calledAt { Text("โทรแล้ว \(BKK.time(t))").font(.kFootnote.weight(.bold)) }
            default:
                Text(kind == "setup" ? "ขอให้ทีมช่วยตั้งค่า" : "แจ้งปัญหา: \(meta.title ?? "")").font(.kHeadline)
                Text(meta.note ?? "").font(.kSubheadline)
                if kind == "setup", let step = Self.steps[meta.state ?? ""] { Text(step).font(.kFootnote.weight(.bold)) }
            }
        }
    }

    /// คำขอช่วยตั้งค่าถึงขั้นไหน (คู่กับ SETUP_STATE ใน CaseHelp.tsx)
    private static let steps = [
        "waiting": "ส่งแล้ว รอแอดมิน", "asked": "แอดมินขอสิทธิ์แล้ว รอร้านกดอนุญาต", "allowed": "แอดมินกำลังช่วยอยู่",
        "done": "ช่วยเสร็จแล้ว", "declined": "ร้านไม่อนุญาต", "closed": "ปิดเคสแล้ว",
    ]
}

enum AdminForm: String, Identifiable {
    case order, problem, setup, callback
    var id: String { rawValue }
    var title: String {
        switch self {
        case .order: "ส่งออเดอร์ให้แอดมินดู"
        case .problem: "แจ้งปัญหา"
        case .setup: "ให้ทีมช่วยตั้งค่า"
        case .callback: "ขอให้โทรกลับ"
        }
    }
}

/// แผงเมนู ＋: 6 ปุ่ม 3×2
struct AdminPanel: View {
    let busy: Bool
    let onPhoto: (UIImage) async -> Void
    let onCamera: () -> Void
    let onForm: (AdminForm) -> Void

    var body: some View {
        VStack(spacing: 10) {
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 3), spacing: 12) {
                PickImageButton(onPick: onPhoto) { PanelTile(icon: "photo", title: "รูปภาพ") }
                Button(action: onCamera) { PanelTile(icon: "camera", title: "ถ่ายรูป") }
                    .disabled(!UIImagePickerController.isSourceTypeAvailable(.camera))
                Button { onForm(.order) } label: { PanelTile(icon: "receipt", title: "ส่งออเดอร์") }
                Button { onForm(.problem) } label: { PanelTile(icon: "exclamationmark.triangle", title: "แจ้งปัญหา") }
                Button { onForm(.setup) } label: { PanelTile(icon: "slider.horizontal.3", title: "ให้ทีมช่วยตั้งค่า") }
                Button { onForm(.callback) } label: { PanelTile(icon: "phone", title: "ขอให้โทรกลับ") }
            }
            .buttonStyle(RowButtonStyle())
            .disabled(busy)
            Text(busy ? "กำลังส่ง…" : "รูปในห้องนี้ลบเอง 48 ชม. หลังปิดเคส").hint()
        }
        .padding(.horizontal, 12).padding(.top, 4)
        .frame(maxWidth: 520)
        .frame(maxWidth: .infinity)
    }
}

/// แผ่นของแต่ละปุ่ม: เลือกออเดอร์ · แจ้งปัญหา · ขอช่วยตั้งค่า · ขอให้โทรกลับ
struct AdminFormSheet: View {
    let form: AdminForm
    let send: ([String: Any?]) -> Void
    @EnvironmentObject private var store: ShopStore
    @Environment(\.dismiss) private var dismiss
    @State private var note = ""
    @State private var phone = ""
    @State private var when = Self.times[0]
    @State private var topic = "other"

    private static let times = ["โทรได้เลย", "ช่วงเช้า 9:00–12:00", "ช่วงบ่าย 13:00–17:00", "ช่วงเย็น 17:00–21:00"]
    private static let topics: [(id: String, title: String)] = [
        ("money", "เงินและสลิป"), ("orders", "ออเดอร์"), ("menu", "เมนูและราคา"), ("hours", "เวลาเปิดปิดร้าน"), ("alerts", "แจ้งเตือนไม่ดัง"), ("other", "เรื่องอื่น"),
    ]
    private var digits: String { phone.filter(\.isNumber) }
    private var words: String { note.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var ready: Bool { form == .callback ? digits.hasPrefix("0") && (9...10).contains(digits.count) : !words.isEmpty }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    if form == .order { orders } else { fields }
                }
                .padding(16)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .background(Theme.bgSoft)
            .scrollDismissesKeyboard(.interactively)
            .navigationTitle(form.title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } } }
        }
        .presentationDetents(form == .order ? [.large] : [.medium, .large])
        .solidSheet()
    }

    @ViewBuilder
    private var orders: some View {
        Text("แอดมินเห็นเลขออเดอร์ รายการ และสถานะ ไม่เห็นยอดเงินหรือข้อมูลลูกค้า").hint()
        let list = (store.chatOrders ?? []).sorted { $0.createdAt > $1.createdAt }.prefix(40)
        if list.isEmpty { Text("ยังไม่มีออเดอร์วันนี้").hint().frame(maxWidth: .infinity).padding(.top, 40) }
        LazyVStack(spacing: 8) {
            ForEach(Array(list)) { o in
                Button { finish(["kind": "order", "order_id": o.id]) } label: {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("#\(o.code) · \(o.customer)").font(.kBody.weight(.semibold))
                        Text("\(Labels.status(o.status)) · \(BKK.time(o.createdAt))").hint()
                    }
                    .foregroundStyle(Theme.ink)
                    .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                    .card()
                }
                .buttonStyle(RowButtonStyle())
            }
        }
    }

    @ViewBuilder
    private var fields: some View {
        if form == .setup { Text("แอดมินจะส่งคำขอสิทธิ์ 1 ชั่วโมงมาในแชท คุณกดอนุญาตเอง แอดมินไม่เห็นพร้อมเพย์ สลิป และยอดเงิน").hint() }
        if form == .problem {
            FlowLayout(spacing: 8) { ForEach(Self.topics, id: \.id) { x in Chip(title: x.title, on: topic == x.id) { topic = x.id } } }
        }
        if form == .callback {
            Field(label: "เบอร์โทร", text: $phone, keyboard: .phonePad)
            FlowLayout(spacing: 8) { ForEach(Self.times, id: \.self) { x in Chip(title: x, on: when == x) { when = x } } }
        }
        Field(
            label: form == .problem ? "เกิดอะไรขึ้น" : form == .setup ? "อยากให้ช่วยตั้งอะไร" : "เรื่องที่อยากคุย (ไม่บังคับ)", text: $note,
            placeholder: form == .problem ? "เช่น ออเดอร์เข้าแล้วไม่มีเสียงตั้งแต่เมื่อเช้า" : form == .setup ? "เช่น ตั้งค่าส่งตามระยะ หรือใส่เมนูให้" : "", multiline: true
        )
        Button(form == .problem ? "ส่งให้แอดมิน" : form == .setup ? "ส่งคำขอ" : "ขอให้โทรกลับ") {
            let text = String(words.prefix(500))
            switch form {
            case .callback: finish(["kind": "callback", "phone": digits, "when": when, "note": text])
            case .problem: finish(["kind": "problem", "topic": topic, "note": text])
            default: finish(["kind": form.rawValue, "note": text])
            }
        }
        .buttonStyle(PrimaryButtonStyle())
        .disabled(!ready)
    }

    private func finish(_ json: [String: Any?]) {
        dismiss()
        send(json)
    }
}
