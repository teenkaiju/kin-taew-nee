import SwiftUI

/// หน้าออเดอร์ (แท็บแรก) · มือถือ: สี่ช่องใน PhoneOrders.swift · จอกว้าง (iPad): บอร์ดสามช่องใน WideBoard.swift
struct OrdersView: View {
    @EnvironmentObject private var store: ShopStore
    @Environment(\.screen) private var screen
    @AppStorage("ktn.shop.awake") private var awake = true
    @State private var sheet: OrderSheet?
    @State private var visible = false

    var body: some View {
        TimelineView(.periodic(from: .now, by: 30)) { ctx in
            let now = Int(ctx.date.timeIntervalSince1970)
            if screen.wide { WideOrders(sheet: $sheet, now: now) } else { PhoneOrders(now: now) }
        }
        .background(Theme.bgSoft)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(.hidden, for: .navigationBar)
        .orderSheets($sheet)
        .onAppear {
            visible = true
            store.opened(.orders)
            keepAwake()
        }
        .onDisappear {
            visible = false
            store.closed(.orders)
            keepAwake()
        }
        .onChange(of: awake) { _, _ in keepAwake() }
        .task { await store.loadCouriers() }
    }

    private func keepAwake() { UIApplication.shared.isIdleTimerDisabled = visible && awake }
}

/// ออเดอร์ที่ปิดแล้วทั้งวัน
struct DoneList: View {
    let orders: [ShopOrder]
    let onSheet: (OrderSheet) -> Void
    @EnvironmentObject private var store: ShopStore

    var body: some View {
        if orders.isEmpty {
            EmptyNote(text: "วันนี้ยังไม่มีออเดอร์ที่ปิด")
        } else {
            VStack(spacing: 0) {
                ForEach(orders) { o in
                    HStack(alignment: .top) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("#\(o.code) · \(o.customer)").font(.kSubheadline.weight(.semibold))
                            Text("\(Labels.method(o.method)) · \(Labels.status(o.status)) \(closedTime(o))").hint()
                            if store.isOwner, let note = o.unpaidNote {
                                Text(note).hint()
                            } else if store.isOwner, o.canReportUnpaid {
                                Button("แจ้งว่าไม่ได้รับเงิน") { onSheet(.reportUnpaid(o)) }.font(.kFootnote.weight(.semibold)).foregroundStyle(Theme.bad).frame(minHeight: 32)
                            }
                        }
                        Spacer()
                        Text(baht(o.total)).font(.kSubheadline.weight(.semibold))
                    }
                    .padding(.vertical, 10)
                    if o.id != orders.last?.id { Divider() }
                }
            }
            .card()
        }
    }
}

enum OrderSheet: Identifiable {
    case slip(ShopOrder), notPaid(ShopOrder), refund(ShopOrder), reportUnpaid(ShopOrder), walkin
    /// เปิดจากบอร์ดบนจอกว้าง
    case detail(String), done
    var id: String {
        switch self {
        case .slip(let o): return "s" + o.id
        case .notPaid(let o): return "n" + o.id
        case .refund(let o): return "r" + o.id
        case .reportUnpaid(let o): return "u" + o.id
        case .walkin: return "walkin"
        case .detail(let id): return "d" + id
        case .done: return "done"
        }
    }
}

extension View {
    /// แผ่นของการ์ดออเดอร์ (หน้าออเดอร์และข้างห้องแชท)
    func orderSheets(_ sheet: Binding<OrderSheet?>) -> some View {
        self.sheet(item: sheet) { s in
            switch s {
            case .slip(let o): SlipSheet(order: o)
            case .notPaid(let o): NotPaidSheet(order: o)
            case .refund(let o): RefundSheet(order: o)
            case .reportUnpaid(let o): ReportUnpaidSheet(order: o)
            case .walkin: WalkinSheet()
            case .detail(let id): OrderDetailSheet(id: id)
            case .done: DoneSheet()
            }
        }
    }
}

// MARK: - การ์ดออเดอร์

struct OrderCard: View {
    let order: ShopOrder
    let now: Int
    let prep: Int
    let couriers: [Courier]
    var fresh = false
    /// อยู่ข้างห้องแชทของออเดอร์นี้แล้ว: ไม่ต้องมีปุ่มแชท
    var inChat = false
    let onSheet: (OrderSheet) -> Void

    @EnvironmentObject private var store: ShopStore
    @State private var busy = false

    private var late: Bool { order.isLate(now, prep: prep) }

    var body: some View {
        let o = order
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 8) {
                        Text("#\(o.code)").font(.kTitle3)
                        if let q = o.queueNo { Pill(text: "คิว \(queueLabel(q))", tone: .dark) }
                    }
                    Text("\(o.customer) · \(BKK.time(o.createdAt))").hint()
                }
                Spacer()
                Text(o.clockText(now))
                    .font(.kSubheadline.weight(.bold))
                    .foregroundStyle(late ? .white : Theme.ink)
                    .padding(.horizontal, 10).padding(.vertical, 5)
                    .background(late ? Theme.brand : Theme.fill, in: Capsule())
                    .accessibilityHint(late ? "เกินเวลาที่ตั้งไว้" : "")
            }
            FlowLayout(spacing: 6) {
                Pill(text: o.whereText, tone: o.method == "delivery" ? .brand : .gray)
                if let at = o.pickupAt { Pill(text: "นัด \(slotText(at))", tone: .warn) }
                if let p = pay { Pill(text: p.0, tone: p.1) }
            }
            if o.customerFlagged, o.status == "slip_review" {
                NoteBox(text: "ลูกค้าเคยมีปัญหาเรื่องเงิน ตรวจในแอปธนาคารให้แน่ใจ", tone: .bad)
            }
            VStack(alignment: .leading, spacing: 8) {
                ForEach(Array(o.items.enumerated()), id: \.offset) { _, i in
                    HStack(alignment: .top, spacing: 8) {
                        Text("\(i.qty)×").font(.kHeadline).foregroundStyle(Theme.brandDark).frame(minWidth: 28, alignment: .leading)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(i.name).font(.kHeadline)
                            if let t = i.optionsText, !t.isEmpty { Text(t).font(.kSubheadline).foregroundStyle(Theme.muted) }
                            if let n = i.noted { Text("↳ \(n)").font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.brandDark) }
                        }
                    }
                    .accessibilityElement(children: .combine)
                }
            }
            if let d = o.shopNotes.line { note("จากแชท", d) }
            if let d = o.dietNote, !d.isEmpty { note("ข้อมูลการกิน", d) }
            if let d = o.deliveryNote, !d.isEmpty { note("โน้ตจากลูกค้า", d) }
            if o.method == "delivery" { deliveryRow }
            Divider()
            HStack(alignment: .firstTextBaseline) {
                Text("ยอดรวม").hint()
                Spacer()
                Text(baht(o.total)).font(.kTitle3)
            }
            if let d = discounts { Text(d).hint() }
            actions
        }
        .card()
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(late || fresh ? Theme.brand : .clear, lineWidth: 2))
        .opacity(busy ? 0.6 : 1)
        .disabled(busy)
    }

    private func note(_ title: String, _ text: String) -> some View {
        Text("\(title): \(text)")
            .font(.kSubheadline)
            .padding(10)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.fill, in: RoundedRectangle(cornerRadius: 10))
    }

    private var pay: (String, Pill.Tone)? {
        if order.free { return ("ฟรี ไม่ต้องเก็บเงิน", .ok) }
        if order.payshop { return ("จ่ายที่ร้าน · เป๋าตัง", .gray) }
        if order.autoPassed { return ("สลิปผ่านอัตโนมัติ", .ok) }
        if order.status == "slip_review" {
            if order.slipCheck?.bank?.state == "not_found" { return ("ธนาคารไม่พบ", .bad) }
            return order.slipCheck?.amountMatch == false ? ("ยอดไม่ตรง", .bad) : ("รอเช็กยอด", .warn)
        }
        return order.paidAt != nil ? ("ร้านยืนยันเงินเข้าแล้ว", .gray) : nil
    }

    private var discounts: String? {
        var parts: [String] = []
        if let p = order.promoDiscount, p > 0 { parts.append("โปร \(order.promoText ?? "") −\(baht(p))") }
        if let d = order.discount, d > 0 { parts.append("โค้ด \(order.discountCode ?? "") −\(baht(d))") }
        if let p = order.platformDiscount, p > 0 { parts.append("แอปออกส่วนลด โอนคืนร้านรอบ 11:00") }
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }

    @ViewBuilder
    private var deliveryRow: some View {
        if ["preparing", "delivering"].contains(order.status), !couriers.isEmpty || order.courierId != nil {
            HStack {
                Label("คนส่ง", systemImage: "bicycle").font(.kSubheadline).foregroundStyle(Theme.muted)
                Spacer()
                Menu {
                    Button("ร้านส่งเอง") { assign(nil) }
                    ForEach(couriers) { c in
                        Button(c.name + (c.off ? " ปิดรับงาน" : (c.activeJobs ?? 0) > 0 ? " · งานค้าง \(c.activeJobs ?? 0)" : "")) { assign(c.id) }.disabled(c.off && c.id != order.courierId)
                    }
                } label: {
                    HStack(spacing: 6) {
                        Text(courierName).font(.kSubheadline.weight(.semibold))
                        Image(systemName: "chevron.up.chevron.down").font(.caption)
                    }
                    .foregroundStyle(Theme.ink)
                    .padding(.horizontal, 12).frame(minHeight: 40)
                    .background(Theme.fill, in: RoundedRectangle(cornerRadius: 10))
                }
            }
        }
        if let phone = order.phone, !phone.isEmpty, let url = URL(string: "tel:" + phone.filter { $0.isNumber || $0 == "+" }) {
            Link(destination: url) { Label("โทร \(phone)", systemImage: "phone").font(.kSubheadline.weight(.semibold)).frame(minHeight: 36) }
        }
    }

    private var courierName: String {
        guard let id = order.courierId else { return "ร้านส่งเอง" }
        return couriers.first { $0.id == id }?.name ?? order.courierName ?? "พนักงานส่ง"
    }

    private func assign(_ id: String?) {
        guard id != order.courierId else { return }
        go("assign", ["courier_id": orNull(id)])
    }

    private func go(_ action: String, _ json: [String: Any?] = [:]) {
        busy = true
        Task {
            await store.act(order, action, json)
            busy = false
        }
    }

    // MARK: ปุ่ม

    @ViewBuilder
    private var actions: some View {
        let o = order
        if o.status == "slip_review" {
            if o.payshop {
                Text("ลูกค้าแจ้งว่าจ่ายผ่านเป๋าตัง \(baht(o.total)) แล้ว เช็กยอดในแอปถุงเงินก่อนกดยืนยัน").hint()
            } else if !o.free {
                slip
                if !o.autoPassed { Text("เช็กในแอปธนาคารว่าเงิน \(baht(o.total)) เข้าจริงก่อนกดยืนยัน").hint() }
            }
            Button(o.autoPassed ? "รับออเดอร์ · เริ่มทำ" : "เงินเข้าแล้ว · เริ่มทำ") { go("confirm-payment") }.buttonStyle(PrimaryButtonStyle())
            HStack(spacing: 8) {
                if !o.free { Button(o.payshop ? "ไม่พบเงินเข้า · ยกเลิก" : "เงินไม่เข้า · ยกเลิก") { onSheet(.notPaid(o)) }.buttonStyle(SecondaryButtonStyle(danger: true)) }
                chat
            }
            if !o.payshop {
                Button(o.free ? "ยกเลิกออเดอร์" : "ทำให้ไม่ได้ · คืนเงิน") { onSheet(.refund(o)) }
                    .font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.muted).frame(maxWidth: .infinity, minHeight: 40)
            }
        } else {
            if o.status == "preparing", o.autoPassed, !o.free { slip }
            if let next = o.next { Button(next) { go("advance") }.buttonStyle(PrimaryButtonStyle()) }
            HStack(spacing: 8) {
                if o.status == "preparing", o.autoPassed, !o.free {
                    Button("เงินไม่เข้า") { onSheet(.notPaid(o)) }.buttonStyle(SecondaryButtonStyle(danger: true))
                }
                if o.status == "preparing" || o.status == "ready" {
                    Button(o.free ? "ยกเลิกออเดอร์" : "ทำให้ไม่ได้ · คืนเงิน") { onSheet(.refund(o)) }.buttonStyle(SecondaryButtonStyle(danger: true))
                } else {
                    Spacer()
                }
                chat
            }
        }
    }

    @ViewBuilder
    private var chat: some View {
        if !inChat { chatLink }
    }

    private var chatLink: some View {
        NavigationLink(value: Route.chat(order.id)) {
            Image(systemName: "bubble.left.and.bubble.right")
                .font(.body.weight(.semibold))
                .foregroundStyle(Theme.ink)
                .frame(width: 52, height: 44)
                .background(Theme.surface, in: RoundedRectangle(cornerRadius: 12))
                .overlay(RoundedRectangle(cornerRadius: 12).stroke(Theme.line))
                .overlay(alignment: .topTrailing) {
                    if order.unread > 0 {
                        Text("\(order.unread)").font(.caption2.bold()).foregroundStyle(.white)
                            .padding(.horizontal, 6).frame(minWidth: 20, minHeight: 20).background(Theme.brand, in: Capsule()).offset(x: 6, y: -6)
                    }
                }
        }
        .buttonStyle(.plain)
        .accessibilityLabel("แชทกับลูกค้า" + (order.unread > 0 ? " ยังไม่อ่าน \(order.unread)" : ""))
    }

    private var slip: some View {
        Button { onSheet(.slip(order)) } label: {
            HStack(alignment: .top, spacing: 12) {
                AuthImage(path: "/orders/\(order.id)/slip").frame(width: 56, height: 76).clipShape(RoundedRectangle(cornerRadius: 8))
                SlipText(check: order.slipCheck)
                Spacer(minLength: 0)
                Image(systemName: "arrow.up.left.and.arrow.down.right").font(.footnote).foregroundStyle(Theme.muted)
            }
            .padding(10)
            .background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 12))
        }
        .buttonStyle(.plain)
        .accessibilityHint("แตะเพื่อดูสลิปเต็ม")
    }
}

struct SlipText: View {
    let check: SlipCheck?
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            if let a = check?.bankLine ?? check?.amountLine { Text(a.0).font(.kFootnote.weight(a.1 == .bad ? .bold : .medium)).foregroundStyle(color(a.1)) }
            let line = check?.checkLine ?? ("ยังไม่ได้ตรวจ", .plain)
            Text(line.0).font(.kFootnote).foregroundStyle(color(line.1))
            if check?.autoPassed == true { Text("เช็กยอดในแอปธนาคารได้ภายหลัง ถ้าไม่เข้ากดยกเลิกได้").hint() }
        }
        .multilineTextAlignment(.leading)
    }

    private func color(_ t: SlipCheck.Tone) -> Color {
        switch t {
        case .ok: return Theme.ok
        case .warn: return Theme.warn
        case .bad: return Theme.bad
        case .plain: return Theme.muted
        }
    }
}
