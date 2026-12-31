import SwiftUI

// การ์ดในแชท: ชื่อกับสถานะบรรทัดบน · เนื้อหา · ปุ่ม · จบเรื่องแล้วย่อเหลือ DoneCard (คู่กับ ChatCards.tsx)
// กติกา: ไม่พูดซ้ำสิ่งที่หัวห้องหรือปุ่มบอกแล้ว · มีปุ่มให้กดอยู่แล้วไม่ต้องมีสถานะ

struct ChatCard<Content: View>: View {
    let title: String
    var status: (String, Color)? = nil
    @ViewBuilder let content: Content
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .firstTextBaseline) { heading; Spacer(minLength: 12); state }
                VStack(alignment: .leading, spacing: 0) { heading; state }
            }
            content
        }
        .font(.kSubheadline).foregroundStyle(Theme.ink)
        .padding(.horizontal, 16).padding(.vertical, 14)
        .frame(width: 290, alignment: .leading)
        .modifier(ChatCardBack())
    }
    private var heading: some View { Text(title).font(.b(15, .semibold)).fixedSize(horizontal: false, vertical: true) }
    @ViewBuilder private var state: some View {
        if let status { Text(status.0).font(.kFootnote.weight(.semibold)).foregroundStyle(status.1) }
    }
}

private struct ChatCardBack: ViewModifier {
    @Environment(\.screen) private var screen
    func body(content: Content) -> some View {
        let shape = RoundedRectangle(cornerRadius: 18, style: .continuous)
        content.background(Theme.surface, in: shape).overlay(shape.stroke(screen.wide ? Theme.line : .clear))
    }
}

/// จบเรื่องแล้ว: แถบเดียว
struct DoneCard: View {
    let title: String
    var ok = true
    var time: String? = nil
    var body: some View {
        HStack(spacing: 8) {
            Image(systemName: ok ? "checkmark" : "xmark").font(.system(size: 13, weight: .semibold)).foregroundStyle(ok ? Theme.ok : Theme.muted).accessibilityHidden(true)
            Text(title).font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.ink).fixedSize(horizontal: false, vertical: true)
            if let time { Text(time).font(.kFootnote).foregroundStyle(Theme.muted) }
        }
        .padding(.leading, 14).padding(.trailing, 16).padding(.vertical, 10)
        .modifier(ChatCardBack())
        .accessibilityElement(children: .combine)
    }
}

/// ปุ่มในการ์ด: ปุ่มหลักสีส้ม ปุ่มรองพื้นเทา
struct CardButtonStyle: ButtonStyle {
    var main = false
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.kSubheadline.weight(.semibold)).multilineTextAlignment(.center)
            .padding(.horizontal, 8)
            .frame(maxWidth: .infinity, minHeight: 44)
            .foregroundStyle(main ? .white : Theme.ink)
            .background(main ? Theme.brand : Theme.fill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            .opacity(!enabled ? 0.5 : configuration.isPressed ? 0.8 : 1)
            .contentShape(Rectangle())
    }
}

/// หมายเหตุใต้เมนูในการ์ด: แถบเหลืองอ่อน (แคนวาส "ใส่ในออเดอร์")
struct NoteStrip: View {
    let text: String
    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            Image(systemName: "note.text").font(.system(size: 13, weight: .semibold)).accessibilityHidden(true)
            Text(text).fontWeight(.semibold).fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
        }
        .foregroundStyle(Theme.warn)
        .padding(.horizontal, 12).padding(.vertical, 6)
        .background(Theme.warnBg, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
    }
}

struct CardLines: View {
    struct Line { let name: String; let qty: Int; var note: String? = nil }
    let items: [Line]
    /// หมายเหตุทั้งออเดอร์
    var whole: String?
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            ForEach(Array(items.enumerated()), id: \.offset) { _, i in
                VStack(alignment: .leading, spacing: 4) {
                    HStack(alignment: .firstTextBaseline) {
                        Text(i.name).fixedSize(horizontal: false, vertical: true)
                        Spacer(minLength: 12)
                        Text("×\(i.qty)").foregroundStyle(Theme.muted)
                    }
                    if let n = i.note, !n.isEmpty { NoteStrip(text: n) }
                }
            }
            if let whole { NoteStrip(text: whole) }
        }
    }
}

struct CardAmount: View {
    let label: String
    let value: Int
    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(label).foregroundStyle(Theme.muted)
            Spacer(minLength: 12)
            Text(baht(value)).font(.b(18, .bold))
        }
        .accessibilityElement(children: .combine)
    }
}

struct CardCode: View {
    let code: String
    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text("รหัสรับ").foregroundStyle(Theme.muted)
            Spacer(minLength: 12)
            Text(code).font(.b(20, .bold)).monospacedDigit().kerning(2)
        }
        .accessibilityElement(children: .combine)
    }
}

enum CardTone {
    static func status(_ s: String) -> Color {
        switch s {
        case "ready", "delivered", "served", "completed": return Theme.ok
        case "cancelled", "rejected": return Theme.bad
        default: return Theme.warn
        }
    }
}

/// ออเดอร์ขึ้นเองเมื่อลูกค้าจ่าย และเปลี่ยนตามสถานะ
/// รับออเดอร์ต้องผ่านหน้าตรวจสลิปเสมอ (มีคำเตือนเรื่องสลิป) การ์ดจึงมีแต่ปุ่มพาไปตรวจ
struct PlacedCard: View {
    let o: ChatResponse.OrderInfo
    var review: (() -> Void)? = nil
    private var steps: [String] {
        switch o.method {
        case "delivery": return ["slip_review", "preparing", "delivering", "delivered"]
        case "dinein": return ["slip_review", "preparing", "served"]
        default: return ["slip_review", "preparing", "ready", "completed"]
        }
    }

    var body: some View {
        if ["completed", "cancelled", "rejected"].contains(o.status) {
            VStack(alignment: .leading, spacing: 4) {
                DoneCard(title: "ออเดอร์ #\(o.code) \(Labels.status(o.status))", ok: o.status == "completed")
                if o.status != "completed", let r = o.reason, !r.isEmpty { Text(r).font(.kCaption).foregroundStyle(Theme.muted) }
            }
        } else {
            let at = steps.firstIndex(of: o.status) ?? 0
            let ask = o.status == "slip_review" && review != nil
            ChatCard(title: "ออเดอร์ #\(o.code)", status: ask ? nil : (Labels.status(o.status), CardTone.status(o.status))) {
                HStack(spacing: 4) {
                    ForEach(steps.indices, id: \.self) { i in Capsule().fill(i <= at ? Theme.brand : Theme.line).frame(height: 4) }
                }
                .accessibilityHidden(true)
                CardLines(items: (o.items ?? []).map { .init(name: $0.name, qty: $0.qty, note: $0.noted) }, whole: o.shopNotes.line)
                CardAmount(label: "รวม", value: o.newTotal ?? o.total)
                if ask, let review { Button("ตรวจสลิป", action: review).buttonStyle(CardButtonStyle(main: true)) }
            }
        }
    }
}

/// เรื่องคืนเงินของออเดอร์นี้
struct RefundCard: View {
    let refund: ChatResponse.Refund
    var body: some View {
        let title = "คืนเงินลูกค้า \(baht(refund.amount))"
        switch refund.status {
        case "done": DoneCard(title: "คืนเงินลูกค้าแล้ว \(baht(refund.amount))")
        case "awaiting_transfer": ChatCard(title: title) { go("โอนคืนและแนบสลิป") }
        case "sent": ChatCard(title: title, status: ("รอลูกค้ายืนยัน", Theme.warn)) {}
        case "disputed": ChatCard(title: title, status: ("ลูกค้ายังไม่ได้เงิน", Theme.bad)) { go("ดูเรื่องคืนเงิน") }
        default: ChatCard(title: title, status: ("รอบัญชีลูกค้า", Theme.warn)) {}
        }
    }
    private func go(_ t: String) -> some View {
        NavigationLink { RefundsPage() } label: { Text(t) }.buttonStyle(CardButtonStyle(main: true))
    }
}

/// การ์ดที่ร้านส่งจากแผงเมนูห้องแอดมิน
struct SupportCard: View {
    let kind: String
    let meta: SupportMessage.Meta
    var body: some View {
        switch kind {
        case "order":
            let s = meta.status ?? ""
            ChatCard(title: "ออเดอร์ #\(meta.code ?? "")", status: (Labels.status(s), CardTone.status(s))) {
                CardLines(items: (meta.items ?? []).map { .init(name: $0.name, qty: $0.qty) })
            }
        case "callback":
            if let t = meta.calledAt {
                DoneCard(title: "แอดมินโทรกลับแล้ว \(BKK.time(t))")
            } else {
                ChatCard(title: "ขอให้โทรกลับ", status: ("รอโทร", Theme.warn)) {
                    Text([meta.phone, meta.when].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · "))
                    if let n = meta.note, !n.isEmpty { Text(n) }
                }
            }
        case "setup":
            ChatCard(title: "ขอให้ทีมช่วยตั้งค่า", status: Self.steps[meta.state ?? ""]) { Text(meta.note ?? "") }
        default:
            ChatCard(title: meta.title ?? "แจ้งปัญหา") { Text(meta.note ?? "") }
        }
    }

    /// คำขอช่วยตั้งค่าถึงขั้นไหน (คู่กับ SETUP_STATE ใน CaseHelp.tsx)
    private static let steps: [String: (String, Color)] = [
        "waiting": ("รอแอดมิน", Theme.warn), "asked": ("รอร้านกดอนุญาต", Theme.warn), "allowed": ("แอดมินกำลังช่วยอยู่", Theme.muted),
        "done": ("ช่วยเสร็จแล้ว", Theme.ok), "declined": ("ร้านไม่อนุญาต", Theme.muted), "closed": ("ปิดเคสแล้ว", Theme.muted),
    ]
}
