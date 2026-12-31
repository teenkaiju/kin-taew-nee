import SwiftUI

// ชิ้นส่วนแชทที่ใช้ร่วมกันทุกห้อง: ส่งแล้ว/อ่านแล้ว ใครพิมพ์ล่าสุด และการจัดกลุ่มข้อความ · กติกาอยู่ใน docs/CHAT-UI.md (คู่กับ ChatBits.tsx)

/// ✓ ส่งแล้ว · ✓✓ อ่านแล้ว
private struct Ticks: Shape {
    let read: Bool
    func path(in r: CGRect) -> Path {
        let k = r.width / 16
        func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: x * k, y: y * k) }
        var path = Path()
        if read {
            path.addLines([p(1, 6), p(4, 9), p(10.5, 2)])
            path.move(to: p(7.5, 8.6)); path.addLine(to: p(8.1, 9.2)); path.addLine(to: p(15, 2))
        } else {
            path.addLines([p(3.5, 6), p(6.5, 9), p(13, 2)])
        }
        return path
    }
}

/// สถานะข้อความของเรา · มีคำกำกับเสมอ (ในรายการแชทเหลือเครื่องหมาย แต่ VoiceOver อ่านคำ)
struct Receipt: View {
    let read: Bool
    var word = true
    var tint: Color?
    static let blue = Color(light: 0x0369A1, dark: 0x7DD3FC)

    var body: some View {
        HStack(spacing: 3) {
            Ticks(read: read).stroke(style: StrokeStyle(lineWidth: 1.7, lineCap: .round, lineJoin: .round)).frame(width: 16, height: 11)
            if word { Text(read ? "อ่านแล้ว" : "ส่งแล้ว").fontWeight(read ? .semibold : .regular) }
        }
        .foregroundStyle(tint ?? (read ? Self.blue : Theme.muted))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(read ? "อ่านแล้ว" : "ส่งแล้ว")
    }
}

/// ข้อความล่าสุดในรายการแชท บอกเสมอว่าใครพิมพ์: "✓✓ คุณ: โอเค" หรือ "ร้าน: มีครับ"
struct LastLine: View {
    let text: String
    let mine: Bool
    var read: Bool?
    let peer: String
    /// ให้ VoiceOver อ่านทั้งแถวเป็นประโยคเดียว
    var spoken: String { (mine ? "คุณ" : peer) + ": " + text + (mine ? read.map { $0 ? " อ่านแล้ว" : " ส่งแล้ว" } ?? "" : "") }
    var body: some View {
        HStack(spacing: 4) {
            if mine, let read { Receipt(read: read, word: false) }
            (Text((mine ? "คุณ" : peer) + ": ").fontWeight(.semibold) + Text(text)).lineLimit(1)
        }
    }
}

/// ตำแหน่งที่ต้องขึ้นคำว่า ส่งแล้ว/อ่านแล้ว: ข้อความล่าสุดของเรา และตัวล่าสุดที่อ่านแล้ว (ไม่ขึ้นทุกบรรทัด)
func receiptMarks<M: Identifiable>(_ list: [M], mine: (M) -> Bool, read: (M) -> Bool) -> [M.ID: Bool] {
    guard let last = list.last(where: mine) else { return [:] }
    if read(last) { return [last.id: true] }
    var marks = [last.id: false]
    if let seen = list.last(where: { mine($0) && read($0) }) { marks[seen.id] = true }
    return marks
}

/// ข้อความติดกันของคนเดียวกันในนาทีเดียวกัน = กลุ่มเดียว โชว์เวลาแค่ตัวท้าย
func sameGroup(_ aMine: Bool, _ aAt: Int, _ bMine: Bool, _ bAt: Int) -> Bool { aMine == bMine && aAt / 60 == bAt / 60 }

/// ห้องถามก่อนสั่ง (GET /shops/:id/ask และ /shop/asks/:id)
struct AskMessage: Decodable, Identifiable, Hashable {
    let id: String
    let body: String
    let mine: Bool
    var auto: Bool? = nil
    let createdAt: Int
    /// unsent = ยกเลิกแล้ว
    var kind: String? = nil
    var reply: ChatQuote? = nil
    var sticker: String? = nil
    /// คนที่เปิดอยู่ยกเลิกข้อความนี้ได้ถึงเวลานี้
    var unsendUntil: Int? = nil

    var unsent: Bool { kind == "unsent" }
    var quote: ChatQuote { ChatQuote(id: id, body: body, kind: kind, mine: mine, sticker: sticker) }
}

// MARK: - ลบแชทฝั่งตัวเอง

extension ChatEntry {
    /// ที่อยู่ API สำหรับลบ (DELETE) · แชททีมงานลบไม่ได้
    var deletePath: String? {
        switch self {
        case .order(let c): "/orders/\(c.orderId)/chat"
        case .ask(let a): "/shops/\(a.shopId)/ask"
        case .team: nil
        }
    }

    var shopName: String {
        switch self {
        case .order(let c): c.shopName
        case .ask(let a): a.shopName
        case .team: ""
        }
    }
}

/// ถามก่อนลบ แล้วลบ · หายจากฝั่งเราเท่านั้น ร้านยังเห็น · ร้านทักใหม่ = แชทกลับมา
struct DeleteChat: ViewModifier {
    @Binding var asking: Bool
    let path: String
    let name: String
    let done: () -> Void
    @State private var failed: String?

    func body(content: Content) -> some View {
        content
            .confirm("ลบแชทกับ\(name)?", isPresented: $asking) {
                Button("ลบแชท", role: .destructive) {
                    Task {
                        do {
                            try await APIClient.shared.delete(path)
                            APIClient.shared.forgetRecent()
                            done()
                        } catch { failed = error.localizedDescription }
                    }
                }
            } message: { Text("ข้อความจะหายจากฝั่งคุณและเอากลับมาไม่ได้ ร้านยังเห็นข้อความเดิม ถ้าร้านทักมาใหม่ แชทจะกลับมา") }
            .alert("ลบแชทไม่ได้", isPresented: Binding(get: { failed != nil }, set: { if !$0 { failed = nil } })) { Button("ตกลง") {} } message: { Text(failed ?? "") }
    }
}

/// แตะค้างที่แถวในหน้ารวมแชทแล้วลบได้
struct DeletableChat: ViewModifier {
    let entry: ChatEntry
    let done: () -> Void
    @State private var asking = false

    func body(content: Content) -> some View {
        if let path = entry.deletePath {
            content
                .contextMenu { Button("ลบแชท", systemImage: "trash", role: .destructive) { asking = true } }
                .accessibilityAction(named: "ลบแชท") { asking = true }
                .modifier(DeleteChat(asking: $asking, path: path, name: entry.shopName, done: done))
        } else {
            content
        }
    }
}

/// ข้อความด่วนตามสถานะออเดอร์ (เซิร์ฟเวอร์เลือกให้ shared/chat-quick.ts) · แตะแล้วส่งทันที · จอแคบขึ้นแถวใหม่
struct QuickChips: View {
    let list: [String]
    let onPick: (String) -> Void
    var body: some View {
        ScrollView {
            WrapLayout(spacing: 8) {
                ForEach(list, id: \.self) { q in
                    Button { onPick(q) } label: {
                        Text(q).font(.kSubheadline).lineLimit(1).foregroundStyle(Theme.ink)
                            .padding(.horizontal, 16).frame(height: 40)
                            .background(Theme.surface, in: Capsule())
                            .overlay(Capsule().stroke(Theme.line))
                            .frame(minHeight: 44).contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.vertical, 1)
        }
        .scrollBounceBehavior(.basedOnSize)
        .frame(maxHeight: 148)
        .fixedSize(horizontal: false, vertical: true)
        .padding(.horizontal, 16)
        .frame(maxWidth: 820)
        .accessibilityElement(children: .contain)
        .accessibilityLabel("ข้อความด่วน")
    }
}
