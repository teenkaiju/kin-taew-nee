import SwiftUI

/// ตรวจสลิปบนมือถือ: รูปคู่กับตัวเลข รายการ ผลตรวจ ปุ่มติดล่าง · แบบ: MS-Slip
struct PhoneSlip: View {
    let id: String
    @EnvironmentObject private var store: ShopStore
    @EnvironmentObject private var router: Router
    @EnvironmentObject private var desk: PhoneDesk
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    @State private var ask: PhoneAsk?
    @State private var zoom = false
    @State private var asked = false

    private var order: ShopOrder? { store.orders?.first { $0.id == id } }

    var body: some View {
        let o = order
        Group {
            if let o {
                PhoneScroll(refresh: { await store.loadOrders() }) {
                    top(o)
                    PhoneCard {
                        Text("รายการที่สั่ง").font(.b(14, .semibold)).foregroundStyle(Theme.muted)
                        ForEach(Array(o.items.enumerated()), id: \.offset) { _, i in
                            HStack(alignment: .top, spacing: 8) {
                                Text("\(i.qty)×").font(.b(16, .bold)).foregroundStyle(Theme.brandDark).frame(minWidth: 26, alignment: .leading)
                                VStack(alignment: .leading, spacing: 0) {
                                    Text(i.name).font(.b(16, .medium))
                                    if let t = i.optionsText, !t.isEmpty { Text(t).font(.b(13)).foregroundStyle(Theme.muted) }
                                    if let n = i.note, !n.isEmpty { NoteTag(text: n) }
                                }
                                if let p = i.price {
                                    Spacer(minLength: 8)
                                    Text(baht(p * i.qty)).font(.b(16, .medium)).fixedSize()
                                }
                            }
                            .accessibilityElement(children: .combine)
                        }
                        PhoneLine()
                        if let f = o.deliveryFee, f > 0 { line("ค่าส่ง", baht(f)) }
                        let off = (o.discount ?? 0) + (o.promoDiscount ?? 0)
                        if off > 0 { line("ส่วนลด", "−" + baht(off)) }
                        HStack {
                            Text("รวม").font(.b(16, .bold))
                            Spacer()
                            Text(baht(o.total)).font(.b(20, .bold))
                        }
                    }
                    PhoneCard(spacing: 14) {
                        ForEach(o.slipChecks, id: \.text) { c in check(c) }
                        SlipRecheck(order: o, showRest: true)
                        if let at = o.slipUploadedAt { Text("แนบสลิปเมื่อ \(BKK.time(at)) น.").font(.b(14)).foregroundStyle(Theme.muted) }
                    }
                    if o.customerFlagged { NoteBox(text: "ลูกค้าเคยมีปัญหาเรื่องเงิน ตรวจในแอปธนาคารให้แน่ใจ", tone: .bad) }
                }
                .safeAreaInset(edge: .bottom, spacing: 0) { foot(o) }
            } else if store.orders == nil {
                LoadingOrError(error: store.error) { await store.loadOrders() }
            } else {
                PintoEmpty(title: "ออเดอร์นี้จบแล้ว")
            }
        }
        .phonePage("ตรวจสลิป", sub: o.map { ["#\($0.code)", $0.boardSub, $0.queueNo.map { "คิว \($0)" }].compactMap { $0 }.joined(separator: " ") })
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                if let p = o?.phone, let url = telURL(p) {
                    Button { openURL(url) } label: { Image(systemName: "phone").font(.system(size: 16, weight: .semibold)).foregroundStyle(Theme.ink) }.accessibilityLabel("โทรหาลูกค้า")
                } else if let o {
                    Button { router.openChat(o.id) } label: { Image(systemName: "bubble.left").font(.system(size: 16, weight: .semibold)).foregroundStyle(Theme.ink) }.accessibilityLabel("แชทกับลูกค้า")
                }
            }
        }
        .phoneAsks($ask)
        .fullScreenCover(isPresented: $zoom) { SlipZoom(path: "/orders/\(id)/slip", title: "สลิป #\(o?.code ?? "")") }
        .task { if store.orders == nil { await store.loadOrders() } }
        .onAppear { store.opened(.orders) }
        .onDisappear { store.closed(.orders) }
    }

    private func line(_ k: String, _ v: String) -> some View {
        HStack {
            Text(k).font(.b(15)).foregroundStyle(Theme.muted)
            Spacer()
            Text(v).font(.b(15, .medium))
        }
    }

    // MARK: รูปกับตัวเลข

    private func top(_ o: ShopOrder) -> some View {
        HStack(alignment: .top, spacing: 10) {
            Button { zoom = true } label: {
                AuthImage(path: "/orders/\(o.id)/slip", fit: true)
                    .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                    .padding(12)
                    .frame(maxWidth: .infinity).frame(height: 228)
                    .background(Color(hex: 0xE4E4E8), in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            }
            .buttonStyle(RowButtonStyle())
            .accessibilityLabel("รูปสลิป แตะเพื่อดูเต็มจอ")
            VStack(spacing: 8) {
                tile("ในสลิป", o.slipCheck?.amountRead.map(baht) ?? "อ่านไม่ได้")
                tile("ต้องได้", baht(o.slipCheck?.amountExpected ?? o.total))
                if let gap = o.slipGap { tile(gap > 0 ? "ขาด" : "เกิน", baht(abs(gap)), bad: true) } else if o.slipCheck?.duplicate == true { tile("ผลตรวจ", "สลิปซ้ำ", bad: true) } else { tile("ผลตรวจ", o.slipOK ? "ผ่าน" : "เช็กเพิ่ม", ok: o.slipOK) }
            }
            .frame(maxWidth: .infinity)
        }
    }

    private func tile(_ k: String, _ v: String, bad: Bool = false, ok: Bool = false) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(k).font(.b(14, .medium)).foregroundStyle(bad ? Theme.bad : Theme.muted)
            Text(v).font(.b(26, .bold)).foregroundStyle(bad ? Theme.bad : ok ? Theme.ok : Theme.ink).lineLimit(1).minimumScaleFactor(0.5)
        }
        .padding(.horizontal, 14)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .frame(height: 70.6)
        .background(bad ? Color(hex: 0xFDECEC) : Theme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    private func check(_ c: ShopOrder.SlipMark) -> some View {
        HStack(spacing: 11) {
            Image(systemName: c.tone == .ok ? "checkmark" : c.tone == .bad ? "xmark" : "exclamationmark").font(.system(size: 13, weight: .bold))
                .foregroundStyle(c.tone == .ok ? Theme.ok : c.tone == .bad ? Theme.bad : Theme.warn)
                .frame(width: 30, height: 30).background(c.tone == .ok ? Theme.okBg : c.tone == .bad ? Theme.badBg : Theme.warnBg, in: Circle())
            Text(c.text).font(.b(16, c.tone == .bad ? .bold : .semibold)).foregroundStyle(c.tone == .bad ? Theme.bad : Theme.ink)
        }
        .accessibilityElement(children: .combine)
    }

    // MARK: ปุ่ม

    private func foot(_ o: ShopOrder) -> some View {
        PhoneFoot {
            if o.status == "slip_review" {
                HStack(spacing: 8) {
                    if let gap = o.slipGap, gap > 0 {
                        if asked {
                            Label("ส่งในแชทแล้ว", systemImage: "checkmark").font(.b(15, .semibold)).foregroundStyle(Theme.ok).frame(maxWidth: .infinity, minHeight: 50)
                        } else {
                            ActButton(title: "ขอให้โอนเพิ่ม \(baht(gap))", icon: "bubble.left", look: .line, height: 50, size: 15, radius: 25) { await askMore(o, gap) } then: { asked = true }
                        }
                    } else {
                        Button { router.openChat(o.id) } label: { Label("แชท", systemImage: "bubble.left") }.buttonStyle(PhoneButtonStyle(look: .line, height: 50, size: 15, radius: 25))
                    }
                    Button { ask = .problem(o) } label: { Text("ยกเลิก").foregroundStyle(Theme.bad) }
                        .buttonStyle(PhoneButtonStyle(look: .line, height: 50, size: 15, radius: 25)).frame(width: 130)
                }
                if let ask = o.moneyAsk { MoneyAsk(text: ask, ok: o.bankOK) }
                ActButton(title: "เงินเข้าครบแล้ว เริ่มทำ", look: .dark, height: 54, size: 17, radius: 27) { await store.post(o, "confirm-payment") } then: {
                    desk.lane = .cooking
                    dismiss()
                    Toast.show("รับ #\(o.code) แล้ว", good: true)
                    await store.resync()
                }
            } else {
                Text("ออเดอร์นี้ผ่านขั้นตรวจสลิปแล้ว").font(.b(15)).foregroundStyle(Theme.muted)
                Button("กลับหน้าออเดอร์") { dismiss() }.buttonStyle(PhoneButtonStyle(look: .line, height: 50, radius: 25))
            }
        }
        .disabled(store.offlineSince != nil)
    }

    private func askMore(_ o: ShopOrder, _ gap: Int) async -> Bool {
        do {
            try await APIClient.shared.run("POST", "/orders/\(o.id)/messages", ["body": "สลิปของออเดอร์ #\(o.code) โอนมา \(baht(o.total - gap)) แต่ยอดคือ \(baht(o.total)) ขาด \(baht(gap)) ช่วยโอนเพิ่มแล้วส่งสลิปในแชทนี้ได้เลย"])
            Haptic.success()
            return true
        } catch {
            Chime.shared.play(.error)
            Toast.show(error)
            return false
        }
    }
}

/// tel: จากเบอร์ที่ลูกค้าพิมพ์ (มีขีดหรือเว้นวรรคได้)
func telURL(_ phone: String?) -> URL? {
    guard let phone else { return nil }
    let digits = phone.filter { $0.isNumber || $0 == "+" }
    return digits.isEmpty ? nil : URL(string: "tel:" + digits)
}

extension ShopOrder {
    struct SlipMark: Hashable {
        enum Tone { case ok, warn, bad }
        let tone: Tone
        let text: String
    }

    /// ผลตรวจสลิปทีละข้อ
    var slipChecks: [SlipMark] {
        let c = slipCheck
        var out: [SlipMark] = []
        if let b = c?.bankLine { out.append(.init(tone: b.1 == .ok ? .ok : b.1 == .bad ? .bad : .warn, text: b.0)) }
        if let gap = slipGap { out.append(.init(tone: .bad, text: gap > 0 ? "ยอดไม่ครบ" : "ยอดเกิน \(baht(-gap))")) } else { out.append(c?.amountMatch == true ? .init(tone: .ok, text: "ยอดครบ") : .init(tone: .warn, text: "อ่านยอดในสลิปไม่ได้")) }
        out.append(c?.qrRead == true ? .init(tone: .ok, text: "QR ถูกต้อง") : .init(tone: .warn, text: "อ่าน QR บนสลิปไม่ได้"))
        if c != nil { out.append(c?.duplicate == true ? .init(tone: .bad, text: "สลิปซ้ำ") : .init(tone: .ok, text: "ไม่ใช่สลิปซ้ำ")) }
        if let d = c?.slipDate, let date = BKK.date(d) {
            let s = Int(date.timeIntervalSince1970)
            out.append(BKK.isToday(s) ? .init(tone: .ok, text: "โอนวันนี้") : .init(tone: .warn, text: "โอนวันที่ \(BKK.day(s))"))
        } else { out.append(.init(tone: .warn, text: "สลิปไม่บอกวันที่โอน")) }
        // เวลาที่ห่างเกินไปอยู่ใน crossLines แล้ว
        if let line = c?.timeLine, line.1 != .bad { out.append(.init(tone: line.1 == .ok ? .ok : .warn, text: line.0)) }
        for t in c?.crossLines ?? [] { out.append(.init(tone: .bad, text: t)) }
        if c?.transfer?.state != "ok", c?.uploadedAfterQrExpiry == true || c?.withinQrTime == false { out.append(.init(tone: .warn, text: "แนบหลัง QR หมดอายุ")) }
        // ข้อที่ผิดขึ้นก่อน จะได้ไม่ตกไปอยู่ใต้จอ
        return out.filter { $0.tone == .bad } + out.filter { $0.tone != .bad }
    }
}
