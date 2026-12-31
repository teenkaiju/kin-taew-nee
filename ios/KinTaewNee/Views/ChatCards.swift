import SwiftUI

// การ์ดในแชท: ชื่อกับสถานะบรรทัดบน · เนื้อหา · ปุ่ม · จบเรื่องแล้วย่อเหลือ DoneCard (คู่กับ ChatCards.tsx และ OrderRoomCards.tsx)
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
        .frame(width: 280, alignment: .leading)
        .modifier(ChatCardBack())
    }
    private var heading: some View { Text(title).font(.kCallout.weight(.semibold)).fixedSize(horizontal: false, vertical: true) }
    @ViewBuilder private var state: some View {
        if let status { Text(status.0).font(.kFootnote.weight(.semibold)).foregroundStyle(status.1) }
    }
}

private struct ChatCardBack: ViewModifier {
    @Environment(\.horizontalSizeClass) private var size
    func body(content: Content) -> some View {
        let shape = RoundedRectangle(cornerRadius: 18, style: .continuous)
        // มือถือพื้นห้องเทาอยู่แล้ว การ์ดไม่ต้องมีเส้น
        content.background(Theme.surface, in: shape).overlay(shape.stroke(size == .compact ? .clear : Theme.line))
    }
}

/// จบเรื่องแล้ว: แถบเดียว · link = ลิงก์ท้ายแถบ (เช่น ดูใบเสร็จ) ไม่พอบรรทัดก็ลงบรรทัดใหม่
struct DoneCard: View {
    let title: String
    var ok = true
    var time: String? = nil
    /// แตะที่ชื่อแล้วเปิดหน้าอื่น (ใช้คู่กับ link เพราะปุ่มซ้อนปุ่มไม่ได้)
    var open: ((AnyView) -> AnyView)? = nil
    var link: AnyView? = nil
    var body: some View {
        if let link {
            let head = open.map { $0(AnyView(self.head)) } ?? AnyView(self.head)
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 10) { head; link }
                VStack(alignment: .leading, spacing: 0) { head; link.padding(.leading, 21) }
            }
            .padding(.leading, 14).padding(.trailing, 16)
            .modifier(ChatCardBack())
        } else {
            head
                .padding(.leading, 14).padding(.trailing, 16).padding(.vertical, 10)
                .modifier(ChatCardBack())
        }
    }

    private var head: some View {
        HStack(spacing: 8) {
            Image(systemName: ok ? "checkmark" : "xmark").font(.system(size: 13, weight: .semibold)).foregroundStyle(ok ? Theme.ok : Theme.muted).accessibilityHidden(true)
            Text(title).font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.ink).fixedSize(horizontal: false, vertical: true)
            if let time { Text(time).font(.kFootnote).foregroundStyle(Theme.muted) }
        }
        .frame(minHeight: link == nil ? nil : 44)
        .contentShape(Rectangle())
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
            Text(baht(value)).font(.kTitle3)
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
            Text(code).font(.kTitle3.monospacedDigit()).kerning(2)
        }
        .accessibilityElement(children: .combine)
    }
}

private func statusColor(_ s: String) -> Color {
    switch s {
    case "ready", "delivered", "served", "completed": Theme.ok
    case "cancelled", "rejected": Theme.bad
    default: Theme.warn
    }
}

/// ออเดอร์ขึ้นเองเมื่อจ่ายแล้ว และเปลี่ยนตามสถานะ · แตะแล้วเปิดหน้าออเดอร์
struct PlacedCard: View {
    let o: ChatResponse.OrderInfo
    /// ออเดอร์จบแล้วและมีใบเสร็จ: ลิงก์ "ดูใบเสร็จ" · แตะชื่อยังเปิดออเดอร์ได้
    var open: ((AnyView) -> AnyView)? = nil
    var link: AnyView? = nil
    private var steps: [String] {
        switch o.method {
        case "delivery": ["slip_review", "preparing", "delivering", "delivered"]
        case "dinein": ["slip_review", "preparing", "served"]
        default: ["slip_review", "preparing", "ready", "completed"]
        }
    }

    var body: some View {
        if o.status == "completed" {
            DoneCard(title: "ออเดอร์ #\(o.code) \(Labels.status(o.status))", open: open, link: link)
        } else if ["cancelled", "rejected"].contains(o.status) {
            VStack(alignment: .leading, spacing: 4) {
                DoneCard(title: "ออเดอร์ #\(o.code) \(Labels.status(o.status))", ok: false, open: open, link: link)
                if let r = o.reason, !r.isEmpty { Text(r).font(.kCaption).foregroundStyle(Theme.muted) }
            }
        } else {
            let at = steps.firstIndex(of: o.status) ?? 0
            let queue = o.status == "preparing" ? o.ahead.flatMap { $0 > 0 ? " · อีก \($0) คิว" : nil } ?? "" : ""
            ChatCard(title: "ออเดอร์ #\(o.code)", status: (Labels.status(o.status) + queue, statusColor(o.status))) {
                HStack(spacing: 4) {
                    ForEach(steps.indices, id: \.self) { i in Capsule().fill(i <= at ? Theme.brand : Theme.line).frame(height: 4) }
                }
                .accessibilityHidden(true)
                CardLines(items: (o.items ?? []).map { .init(name: $0.name, qty: $0.qty, note: $0.noted) }, whole: o.shopNotes.line)
                CardAmount(label: "รวม", value: o.newTotal)
                if o.status == "ready", let c = o.pickupCode { CardCode(code: c) }
            }
        }
    }
}

/// เรื่องล่าสุดที่ต้องเห็นท้ายแชท · เรื่องก่อนหน้าเป็นบรรทัดบาง ๆ
enum ChatNews {
    static func title(_ key: String?) -> String? {
        switch key {
        case "ready": "อาหารพร้อมรับแล้ว"
        case "out": "คนส่งออกจากร้านแล้ว"
        case "arrived": "คนส่งมาถึงแล้ว"
        case "served": "เสิร์ฟอาหารแล้ว"
        default: nil
        }
    }
}

/// เรื่องคืนเงิน: บอกสถานะ แล้วพาไปหน้าออเดอร์ที่ทำต่อได้
struct RefundCard<Go: View>: View {
    let refund: ChatResponse.Refund
    /// ปุ่มไปหน้าออเดอร์ (ห้องรู้ว่าต้องย้อนกลับหรือเปิดหน้าใหม่)
    @ViewBuilder let go: (String) -> Go
    var body: some View {
        let money = baht(refund.amount)
        switch refund.status {
        case "done": DoneCard(title: "ได้รับเงินคืนแล้ว \(money)")
        case "sent": ChatCard(title: "ร้านโอนคืนแล้ว \(money)") { go("เช็กเงินแล้วยืนยัน") }
        case "awaiting_transfer": ChatCard(title: "รอรับเงินคืน \(money)", status: ("รอร้านโอน", Theme.warn)) {}
        case "disputed": ChatCard(title: "รอรับเงินคืน \(money)", status: ("แอดมินช่วยดูอยู่", Theme.warn)) {}
        default: ChatCard(title: "รอรับเงินคืน \(money)") { go("ใส่บัญชีรับเงินคืน") }
        }
    }
}

struct OrderCardBubble: View {
    let meta: ChatMessage.Meta?
    var body: some View {
        let s = meta?.status ?? ""
        ChatCard(title: "ออเดอร์ #\(meta?.code ?? "")", status: (Labels.status(s), statusColor(s))) {
            CardLines(items: (meta?.items ?? []).map { .init(name: $0.name, qty: $0.qty) })
            CardAmount(label: "รวม", value: meta?.total ?? 0)
            if let c = meta?.pickupCode { CardCode(code: c) }
        }
    }
}

struct PickupCardBubble: View {
    let meta: ChatMessage.Meta?
    @Environment(\.openURL) private var openURL
    var body: some View {
        ChatCard(title: "จุดรับของ") {
            if let n = meta?.note, !n.isEmpty { Text(n).fixedSize(horizontal: false, vertical: true) }
            if let lat = meta?.lat, let lng = meta?.lng, let url = URL(string: "https://maps.apple.com/?ll=\(lat),\(lng)&q=%E0%B8%88%E0%B8%B8%E0%B8%94%E0%B8%A3%E0%B8%B1%E0%B8%9A%E0%B8%82%E0%B8%AD%E0%B8%87") {
                Button("เปิดแผนที่") { openURL(url) }.buttonStyle(CardButtonStyle())
            }
        }
    }
}

/// แจ้งปัญหา: เรื่องอะไร และตอนนี้ถึงขั้นไหน
struct ProblemCardBubble: View {
    let message: ChatMessage
    var body: some View {
        let lines = message.body.split(separator: "\n", maxSplits: 1).map(String.init)
        let state = message.meta?.status ?? "open"
        if state == "closed" {
            DoneCard(title: "จบเรื่องที่แจ้งแล้ว")
        } else {
            let label = ["escalated", "following"].contains(state) ? "แอดมินช่วยดูอยู่" : message.meta?.replied == true ? "ร้านตอบแล้ว" : "รอร้านตอบ"
            ChatCard(title: message.meta?.title ?? (lines.first ?? "").replacingOccurrences(of: "แจ้งปัญหา: ", with: ""), status: (label, Theme.warn)) {
                let note = message.meta?.note ?? (lines.count > 1 ? lines[1] : "")
                if !note.isEmpty { Text(note).fixedSize(horizontal: false, vertical: true) }
            }
        }
    }
}

/// ร้านเสนอเมนูราคาเท่ากันแทนของที่หมด ลูกค้าตอบเอง
struct SwapCardBubble: View {
    let meta: ChatMessage.Meta?
    let orderStatus: String
    let busy: Bool
    let answer: (Bool) -> Void

    var body: some View {
        let state = meta?.status ?? ""
        if state == "accepted" {
            DoneCard(title: "เปลี่ยนเป็น\(meta?.to ?? "")แล้ว")
        } else if state == "rejected" {
            DoneCard(title: "ไม่เปลี่ยนเมนู", ok: false)
        } else if !["slip_review", "preparing"].contains(orderStatus) {
            DoneCard(title: "หมดเวลาตอบเมนูแทน", ok: false)
        } else {
            ChatCard(title: "เสนอเมนูแทน") {
                VStack(alignment: .leading, spacing: 2) {
                    Text(meta?.from ?? "").strikethrough().foregroundStyle(Theme.muted).accessibilityLabel("เดิม \(meta?.from ?? "")")
                    Text("\(meta?.to ?? "") ×\(meta?.qty ?? 1)").fixedSize(horizontal: false, vertical: true)
                    Text("ราคาเท่าเดิม").foregroundStyle(Theme.muted)
                }
                HStack(spacing: 8) {
                    Button("ไม่เปลี่ยน") { answer(false) }.buttonStyle(CardButtonStyle())
                    Button("ตกลงเปลี่ยน") { answer(true) }.buttonStyle(CardButtonStyle(main: true))
                }
                .disabled(busy)
            }
        }
    }
}

struct ExtraCardBubble: View {
    enum Action { case pay, cancel }
    let extra: OrderExtra
    let mine: Bool
    let act: (Action) -> Void

    private var late: Bool { mine && extra.canSlip == true }
    private var status: (String, Color)? {
        if late { return ("ปิดแล้ว", Theme.muted) }
        switch extra.status {
        case "pending": return ("รอร้านตอบ", Theme.warn)
        case "paid_review": return ("ร้านกำลังเช็กเงิน", Theme.warn)
        default: return nil
        }
    }

    var body: some View {
        if extra.status == "paid" {
            DoneCard(title: "เพิ่มเมนูแล้ว \(baht(extra.amount))")
        } else if extra.status == "rejected" {
            DoneCard(title: "ร้านรับเพิ่มไม่ได้", ok: false)
        } else if extra.status == "cancelled" || extra.ended == true, !late {
            DoneCard(title: "ยกเลิกคำขอเพิ่มเมนูแล้ว", ok: false)
        } else {
            ChatCard(title: "ขอเพิ่มเมนู", status: status) {
                CardLines(items: extra.items.enumerated().map { i, l in
                    .init(name: l.name, qty: l.qty, note: i == extra.items.count - 1 ? extra.note : nil)
                })
                CardAmount(label: "ส่วนเพิ่ม", value: extra.amount)
                if late {
                    Text("ถ้ายังไม่ได้โอน ไม่ต้องจ่าย").foregroundStyle(Theme.muted)
                    Button("โอนไปแล้ว แนบสลิป") { act(.pay) }.buttonStyle(CardButtonStyle())
                } else if mine, extra.status == "accepted" {
                    Button("สแกนจ่าย \(baht(extra.amount))") { act(.pay) }.buttonStyle(CardButtonStyle(main: true))
                }
                if mine, !late, ["pending", "accepted"].contains(extra.status) {
                    Button("ยกเลิกคำขอ") { act(.cancel) }
                        .fontWeight(.semibold).foregroundStyle(Theme.muted)
                        .frame(maxWidth: .infinity, minHeight: 44).padding(.vertical, -6)
                }
            }
        }
    }
}
