import Combine
import SwiftUI

// ชิ้นส่วนของห้องแชททุกห้อง: ข้อความรอส่ง ลิงก์ในข้อความ และการตามข้อความใหม่ · คู่กับ ChatRoomParts.tsx บนเว็บ (ไฟล์นี้เหมือนกันทั้งแอปลูกค้าและแอปร้าน)

extension View {
    /// ช่องพิมพ์ของห้องนี้: จำร่างไว้ให้ และโหลดห้องใหม่ทันทีที่ข้อความของเราส่งถึง
    func outbox(_ path: String, text: Binding<String>, onSent: @escaping @MainActor () async -> Void) -> some View {
        modifier(OutboxRoom(path: path, text: text, onSent: onSent))
    }
}

private struct OutboxRoom: ViewModifier {
    let path: String
    @Binding var text: String
    let onSent: @MainActor () async -> Void
    func body(content: Content) -> some View {
        content
            .onAppear { if text.isEmpty { text = Outbox.shared.draft(path) } }
            .onChange(of: text) { _, v in Outbox.shared.keepDraft(path, v) }
            .onReceive(Outbox.shared.sent.filter { $0 == path }) { _ in Task { await onSent() } }
    }
}

/// ใต้ข้อความที่ยังไม่อยู่ในห้อง: กำลังส่ง · รอเน็ต · ส่งไม่สำเร็จ (ส่งใหม่/แก้ และลบ)
struct PendingNote: View {
    let item: Outbox.Item
    /// ข้อความรอส่งถัดไป: สถานะเดียวกัน = บอกครั้งเดียวที่ตัวท้าย
    var next: Outbox.Item?
    let onEdit: (String) -> Void
    @ObservedObject private var box = Outbox.shared

    var body: some View {
        if item.state == .failed {
            HStack(spacing: 4) {
                Text(item.error ?? (box.image(item.id) == nil ? "ส่งไม่สำเร็จ" : "ส่งรูปไม่สำเร็จ")).multilineTextAlignment(.trailing)
                if item.error != nil, box.image(item.id) == nil, item.sticker == nil {
                    // เซิร์ฟเวอร์ไม่รับข้อความนี้: ให้แก้ก่อน
                    link("แก้ข้อความ") { box.drop(item.id); onEdit(item.body) }
                } else {
                    link("ส่งใหม่") { box.retry(item.id) }
                }
                link("ลบ") { box.drop(item.id) }
            }
            .font(.kCaption).foregroundStyle(Theme.bad)
        } else if next == nil || next?.state == .failed {
            Text(item.state == .sent ? "ส่งแล้ว" : item.state == .sending ? "กำลังส่ง" : box.online ? "กำลังลองส่งใหม่" : "รอเน็ต จะส่งให้เอง")
                .font(.kCaption).foregroundStyle(Theme.muted)
        }
    }

    private func link(_ title: String, _ action: @escaping () -> Void) -> some View {
        Button(title, action: action).fontWeight(.semibold).underline().padding(.horizontal, 6).frame(minHeight: 44)
    }
}

/// ข้อความที่กดลิงก์และเบอร์โทรได้ (กติกาเดียวกับ Rich ใน ChatRoomParts.tsx)
func richText(_ text: String) -> AttributedString {
    var out = AttributedString(text)
    let all = NSRange(text.startIndex..., in: text)
    for m in chatLink.matches(in: text, range: all) {
        guard var range = Range(m.range, in: text) else { continue }
        let web = m.range(at: 1).location != NSNotFound
        // จุดหรือวงเล็บปิดท้ายประโยคไม่ใช่ส่วนของที่อยู่
        while web, let last = text[range].last, ".,;:!?)]}ๆฯ".contains(last) { range = range.lowerBound..<text.index(before: range.upperBound) }
        let hit = String(text[range])
        guard let url = URL(string: web ? hit : "tel:" + hit.filter(\.isNumber)),
              let from = AttributedString.Index(range.lowerBound, within: out), let to = AttributedString.Index(range.upperBound, within: out) else { continue }
        out[from..<to].link = url
        out[from..<to].underlineStyle = .single
    }
    return out
}

private let chatLink = try! NSRegularExpression(pattern: #"(https?://[^\s<>"'“”]+)|((?<!\d)0\d{1,2}[- ]?\d{3}[- ]?\d{3,4}(?!\d))"#)

/// ท้ายแชท · บอกว่ากำลังดูข้อความล่าสุดอยู่ไหม (ห่างไม่เกิน 120 จุด)
struct ChatEnd: View {
    @Binding var atEnd: Bool
    var body: some View {
        Color.clear.frame(height: 1).id("end")
            .background {
                GeometryReader { g in
                    let near = (g.bounds(of: .scrollView)?.maxY ?? 0) > -120
                    Color.clear.onChange(of: near, initial: true) { _, v in atEnd = v }
                }
            }
            .onDisappear { atEnd = false }
    }
}

/// ตามข้อความใหม่เหมือนแชททั่วไป
/// - อยู่ท้ายแชท: ข้อความใหม่เข้ามาหรือแป้นพิมพ์เปิด = เลื่อนตาม
/// - กำลังอ่านข้อความเก่า: จอไม่ขยับ ขึ้นปุ่มบอกจำนวนข้อความใหม่ · เรากดส่งเอง = ไปท้ายแชทเสมอ
struct FollowChat: ViewModifier {
    let proxy: ScrollViewProxy
    /// จำนวนแถวในห้อง (ข้อความ + รอส่ง + กำลังพิมพ์)
    let count: Int
    /// รหัสข้อความล่าสุดของอีกฝั่ง
    let newest: String?
    /// จำนวนข้อความรอส่ง
    let pending: Int
    var focused = false
    @Binding var atEnd: Bool
    @State private var fresh = 0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        content
            .onChange(of: count) { old, _ in
                // เปิดห้องครั้งแรก: ไปท้ายห้องทันที
                if old == 0 { DispatchQueue.main.async { proxy.scrollTo("end", anchor: .bottom) } } else if atEnd { go() }
            }
            .onChange(of: pending) { old, now in if now > old { go() } }
            .onChange(of: newest) { old, _ in if old != nil, !atEnd { fresh += 1 } }
            .onChange(of: atEnd) { _, v in if v { fresh = 0 } }
            .onChange(of: focused) { _, on in
                guard on, atEnd else { return }
                Task { @MainActor in
                    // รอแป้นพิมพ์ขึ้นจนสุด
                    try? await Task.sleep(nanoseconds: 350_000_000)
                    go()
                }
            }
            .overlay(alignment: .bottomTrailing) { if !atEnd, count > 0 { JumpButton(fresh: fresh) { go() } } }
    }

    private func go() {
        withAnimation(reduceMotion ? nil : .easeOut(duration: 0.25)) { proxy.scrollTo("end", anchor: .bottom) }
    }
}

/// ปุ่มลอย: ไปข้อความล่าสุด · มีข้อความใหม่ระหว่างอ่านของเก่า = บอกจำนวน
struct JumpButton: View {
    let fresh: Int
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            HStack(spacing: 6) {
                if fresh > 0 { Text("ข้อความใหม่ \(fresh)").font(.kSubheadline.weight(.semibold)) }
                Image(systemName: "arrow.down").font(.system(size: 16, weight: .semibold))
            }
            .foregroundStyle(fresh > 0 ? Theme.onInk : Theme.ink)
            .padding(.horizontal, fresh > 0 ? 16 : 0).frame(minWidth: 44, minHeight: 44)
            .background(fresh > 0 ? Theme.ink : Theme.surface, in: Capsule())
            .shadow(color: .black.opacity(0.16), radius: 5, y: 2)
        }
        .buttonStyle(.plain)
        .padding(12)
        .accessibilityLabel(fresh > 0 ? "ข้อความใหม่ \(fresh) ข้อความ ไปข้อความล่าสุด" : "ไปข้อความล่าสุด")
        .transition(.opacity)
    }
}
