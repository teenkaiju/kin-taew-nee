import SwiftUI

/// ตรวจสลิปเต็มจอ (จอกว้าง): ออเดอร์ | สลิป | ผลตรวจและปุ่ม · แบบ: S2-Slip
struct SlipScreen: View {
    let id: String
    @EnvironmentObject private var store: ShopStore
    @EnvironmentObject private var router: Router
    @Environment(\.screen) private var screen
    @Environment(\.openURL) private var openURL
    @State private var sheet: OrderSheet?
    @State private var zoom = false
    @State private var busy = false
    @State private var sent: Set<String> = []

    private var order: ShopOrder? { store.orders?.first { $0.id == id } }
    private var next: ShopOrder? {
        let list = (store.orders ?? []).filter { $0.status == "slip_review" && !$0.payshop && !$0.slipOK }.sorted { $0.clockStart < $1.clockStart }
        guard let i = list.firstIndex(where: { $0.id == id }) else { return list.first }
        return list.count > 1 ? list[(i + 1) % list.count] : nil
    }

    var body: some View {
        TimelineView(.periodic(from: .now, by: 30)) { ctx in
            VStack(spacing: 10) {
                bar(Int(ctx.date.timeIntervalSince1970))
                if let o = order {
                    HStack(spacing: Screen.gap) {
                        if screen.roomy {
                            orderZone(o).frame(width: min(362, screen.window * 0.303))
                            slipZone(o).frame(maxWidth: .infinity)
                            resultZone(o).frame(width: 384)
                        } else {
                            VStack(spacing: Screen.gap) {
                                orderZone(o).frame(maxHeight: 300)
                                slipZone(o)
                            }
                            .frame(maxWidth: .infinity)
                            resultZone(o).frame(width: 350)
                        }
                    }
                } else if store.orders == nil {
                    LoadingOrError(error: store.error) { await store.loadOrders() }
                    Spacer()
                } else {
                    EmptyNote(text: "ออเดอร์นี้จบแล้ว")
                    Spacer()
                }
            }
            .padding(.horizontal, Screen.edge)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .foregroundStyle(Theme.ink)
        .background(Theme.bgSoft.ignoresSafeArea())
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
        .orderSheets($sheet)
        .fullScreenCover(isPresented: $zoom) { SlipZoom(path: "/orders/\(id)/slip", title: "สลิป #\(order?.code ?? "")") }
        .task { if store.orders == nil { await store.loadOrders() } }
        .accessibilityAddTraits(.isModal)
    }

    private func close() { withAnimation(Motion.move) { router.slip = nil } }

    private func bar(_ now: Int) -> some View {
        HStack(spacing: 8) {
            Button(action: close) {
                Image(systemName: "chevron.left").font(.system(size: 17, weight: .bold)).frame(width: 48, height: 48).background(.white, in: Circle()).overlay(Circle().stroke(Theme.hair))
            }
            .accessibilityLabel("กลับ")
            if let o = order {
                Text("ตรวจสลิป #\(o.code)").font(.b(22, .bold)).lineLimit(1).minimumScaleFactor(0.8).padding(.leading, 4).accessibilityAddTraits(.isHeader)
                if let q = o.queueNo { Pill(text: "คิว \(queueLabel(q))", tone: .dark) }
                Text("รอ \(o.minutes(now)) นาที").font(.kCaption.weight(.semibold)).foregroundStyle(.white).padding(.horizontal, 9).padding(.vertical, 4).background(o.isLate(now, prep: 0) ? Theme.brand : Theme.muted, in: Capsule()).lineLimit(1).fixedSize()
                Spacer(minLength: 0)
                Button { router.openChat(o.id) } label: { Label("แชทกับลูกค้า", systemImage: "bubble.left").capsule() }
                if screen.roomy, let p = o.phone, !p.isEmpty, let url = URL(string: "tel:" + p.filter { $0.isNumber || $0 == "+" }) {
                    Button { openURL(url) } label: { Label("โทร", systemImage: "phone").capsule() }
                }
                if let n = next, n.id != id { Button { router.slip = n.id } label: { Text("ใบถัดไป").capsule() } }
            } else { Spacer() }
        }
        .buttonStyle(RowButtonStyle())
        .frame(height: 52)
    }

    // MARK: - สามช่อง

    private func zone<C: View>(_ title: String, _ value: String, fill: Color = Theme.zoneHead, ink: Color = Theme.ink, @ViewBuilder _ content: () -> C) -> some View {
        VStack(spacing: 0) {
            HStack {
                Text(title).font(.b(16, .bold))
                Spacer()
                Text(value).font(.b(20, .bold))
            }
            .foregroundStyle(ink)
            .padding(.horizontal, 18)
            .frame(height: 54)
            .background(fill)
            .accessibilityElement(children: .combine)
            content().frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        }
        .panel()
    }

    private func orderZone(_ o: ShopOrder) -> some View {
        zone("ออเดอร์", baht(o.total)) {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    HStack(spacing: 10) {
                        Image(systemName: o.methodIcon).font(.system(size: 17, weight: .semibold)).foregroundStyle(Theme.muted)
                        Text(o.method == "dinein" ? o.placeText : "\(o.customer) \(o.placeText)").font(.b(17, .bold))
                    }
                    ForEach(Array(o.items.enumerated()), id: \.offset) { _, i in
                        Divider()
                        HStack(alignment: .top, spacing: 12) {
                            Text("\(i.qty)").font(.b(18, .bold)).frame(minWidth: 36, minHeight: 36).background(Theme.fill, in: RoundedRectangle(cornerRadius: 11, style: .continuous))
                            VStack(alignment: .leading, spacing: 2) {
                                Text(i.name).font(.b(17, .semibold))
                                if let t = i.optionsText, !t.isEmpty { Text(t).font(.b(14)).foregroundStyle(Theme.muted) }
                                if let n = i.note, !n.isEmpty { NoteTag(text: n) }
                            }
                            .padding(.top, 5)
                            if let p = i.price {
                                Spacer(minLength: 0)
                                Text(baht(p * i.qty)).font(.b(17, .semibold)).fixedSize().padding(.top, 5)
                            }
                        }
                    }
                    if let f = o.deliveryFee, f > 0 {
                        Divider()
                        line("ค่าส่ง", baht(f))
                    }
                    let off = (o.discount ?? 0) + (o.promoDiscount ?? 0)
                    if off > 0 { line("ส่วนลด", "−" + baht(off)) }
                    if o.customerFlagged { NoteBox(text: "ลูกค้าเคยมีปัญหาเรื่องเงิน ตรวจในแอปธนาคารให้แน่ใจ", tone: .bad) }
                    if let c = o.chatLast, !c.mine {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("\(o.customer) \(BKK.time(c.at))").font(.b(13)).foregroundStyle(Theme.muted)
                            Text(c.body).font(.b(15, .medium)).lineLimit(4)
                        }
                        .padding(.horizontal, 14).padding(.vertical, 12)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Theme.cardHead, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                    }
                }
                .padding(18)
            }
        }
    }

    private func line(_ k: String, _ v: String) -> some View {
        HStack {
            Text(k).font(.b(15)).foregroundStyle(Theme.muted)
            Spacer()
            Text(v).font(.b(15, .semibold))
        }
    }

    private func slipZone(_ o: ShopOrder) -> some View {
        zone("สลิปที่ส่งมา", o.slipCheck?.amountRead.map(baht) ?? "") {
            VStack(spacing: 14) {
                AuthImage(path: "/orders/\(o.id)/slip", fit: true)
                    .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                    .padding(18)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .background(Color(hex: 0xE4E4E8), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                    .contentShape(Rectangle())
                    .onTapGesture { zoom = true }
                    .accessibilityLabel("รูปสลิป แตะเพื่อดูเต็มจอ")
                Button { zoom = true } label: { Label("ดูรูปเต็มจอ", systemImage: "arrow.up.left.and.arrow.down.right").frame(maxWidth: .infinity).capsuleFull() }.buttonStyle(RowButtonStyle())
            }
            .padding(18)
        }
    }

    private enum Mark { case ok, warn, bad }

    private func checks(_ o: ShopOrder) -> [(Mark, String)] {
        let c = o.slipCheck
        var out: [(Mark, String)] = []
        if let b = c?.bankLine { out.append((b.1 == .ok ? .ok : b.1 == .bad ? .bad : .warn, b.0)) }
        if let gap = o.slipGap { out.append((.bad, gap > 0 ? "ยอดไม่ครบ" : "ยอดเกิน \(baht(-gap))")) } else { out.append(c?.amountMatch == true ? (.ok, "ยอดครบ") : (.warn, "อ่านยอดในสลิปไม่ได้")) }
        out.append(c?.qrRead == true ? (.ok, "QR ถูกต้อง") : (.warn, "อ่าน QR บนสลิปไม่ได้"))
        out.append(c?.duplicate == true ? (.bad, "สลิปซ้ำ") : (.ok, "ไม่ใช่สลิปซ้ำ"))
        if let d = c?.slipDate, let date = BKK.date(d) {
            let s = Int(date.timeIntervalSince1970)
            out.append(BKK.isToday(s) ? (.ok, "โอนวันนี้") : (.warn, "โอนวันที่ \(BKK.day(s))"))
        } else { out.append((.warn, "สลิปไม่บอกวันที่โอน")) }
        // เวลาที่ห่างเกินไปอยู่ใน crossLines แล้ว
        if let line = c?.timeLine, line.1 != .bad { out.append((line.1 == .ok ? .ok : .warn, line.0)) }
        for t in c?.crossLines ?? [] { out.append((.bad, t)) }
        if c?.transfer?.state != "ok", c?.uploadedAfterQrExpiry == true || c?.withinQrTime == false { out.append((.warn, "แนบหลัง QR หมดอายุ")) }
        return out.filter { $0.0 == .bad } + out.filter { $0.0 != .bad }
    }

    private func resultZone(_ o: ShopOrder) -> some View {
        let gap = o.slipGap
        let missing = o.slipCheck?.bank?.state == "not_found"
        let bad = gap != nil || missing || o.slipCheck?.duplicate == true
        let title = gap.map { ($0 > 0 ? "ขาด " : "เกิน ") + baht(abs($0)) } ?? (missing ? "ธนาคารไม่พบ" : bad ? "สลิปซ้ำ" : o.slipOK ? "ผ่าน" : "เช็กเพิ่ม")
        return zone("ผลตรวจ", title, fill: bad ? Theme.bad : o.slipOK ? Theme.ok : Theme.warn, ink: .white) {
            VStack(alignment: .leading, spacing: 14) {
                ScrollView {
                    VStack(alignment: .leading, spacing: 14) {
                        VStack(alignment: .leading, spacing: 6) {
                            ForEach(checks(o), id: \.1) { m, text in
                                HStack(spacing: 11) {
                                    Image(systemName: m == .ok ? "checkmark" : m == .bad ? "xmark" : "exclamationmark").font(.system(size: 13, weight: .bold))
                                        .foregroundStyle(m == .ok ? Theme.ok : m == .bad ? Theme.bad : Theme.warn)
                                        .frame(width: 28, height: 28).background(m == .ok ? Theme.okBg : m == .bad ? Theme.badBg : Theme.warnBg, in: Circle())
                                    Text(text).font(.b(16, m == .bad ? .bold : .semibold)).foregroundStyle(m == .bad ? Theme.bad : Theme.ink)
                                }
                                .frame(minHeight: 36)
                                .accessibilityElement(children: .combine)
                            }
                            if let at = o.slipUploadedAt { Text("แนบสลิปเมื่อ \(BKK.time(at)) น.").font(.b(14)).foregroundStyle(Theme.muted).padding(.leading, 39) }
                        }
                        SlipRecheck(order: o, showRest: true)
                        if let gap, gap > 0 {
                            Divider()
                            Text("เงินยังไม่ครบ").font(.b(14, .semibold)).foregroundStyle(Theme.muted)
                            message(o, "more", "ขอให้โอนเพิ่ม \(baht(gap))", "สลิปของออเดอร์ #\(o.code) โอนมา \(baht(o.total - gap)) แต่ยอดคือ \(baht(o.total)) ขาด \(baht(gap)) ช่วยโอนเพิ่มแล้วส่งสลิปในแชทนี้ได้เลย", main: true)
                            if o.method != "delivery" {
                                message(o, "cash", "บอกว่าจ่ายเงินสดที่ร้านได้", "ออเดอร์ #\(o.code) ยังขาด \(baht(gap)) จ่ายเป็นเงินสดที่ร้านตอนรับอาหารได้เลย", main: false)
                            }
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                .scrollBounceBehavior(.basedOnSize)
                if o.status == "slip_review" {
                    if let ask = o.moneyAsk { MoneyAsk(text: ask, ok: o.bankOK) }
                    Button(busy ? "กำลังรับ…" : "เงินเข้าครบแล้ว เริ่มทำ") { confirm(o) }.buttonStyle(BoardButtonStyle(dark: true, height: 56)).disabled(busy || store.offlineSince != nil)
                    Menu {
                        Button("เงินไม่เข้า ยกเลิกออเดอร์") { sheet = .notPaid(o) }
                        Button("เงินเข้าแล้วแต่ทำให้ไม่ได้ คืนเงิน") { sheet = .refund(o) }
                    } label: {
                        Text("มีปัญหา ยกเลิกออเดอร์").font(.b(15, .semibold)).foregroundStyle(Theme.bad).frame(maxWidth: .infinity, minHeight: 48)
                            .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Theme.line)).contentShape(Rectangle())
                    }
                    .disabled(busy || store.offlineSince != nil)
                } else {
                    Text("ออเดอร์นี้ผ่านขั้นตรวจสลิปแล้ว").font(.b(15)).foregroundStyle(Theme.muted).frame(maxWidth: .infinity)
                    Button("กลับหน้าออเดอร์", action: close).buttonStyle(OutlineButtonStyle())
                }
            }
            .padding(18)
        }
    }

    /// ส่งข้อความสำเร็จรูปเข้าแชทลูกค้า (กดแล้วไม่ส่งซ้ำ)
    @ViewBuilder
    private func message(_ o: ShopOrder, _ key: String, _ title: String, _ text: String, main: Bool) -> some View {
        let done = sent.contains(o.id + key)
        let button = Button { send(o, key, text) } label: { Label(done ? "ส่งในแชทแล้ว" : title, systemImage: done ? "checkmark" : "bubble.left") }
            .disabled(done || store.offlineSince != nil)
        if main { button.buttonStyle(BoardButtonStyle(height: 58)) } else { button.buttonStyle(OutlineButtonStyle(height: 50)) }
    }

    private func send(_ o: ShopOrder, _ key: String, _ text: String) {
        sent.insert(o.id + key)
        Task {
            do {
                try await APIClient.shared.run("POST", "/orders/\(o.id)/messages", ["body": text])
                Haptic.success()
                Toast.show("ส่งข้อความถึง\(o.customer)แล้ว")
            } catch {
                sent.remove(o.id + key)
                Toast.show(error)
            }
        }
    }

    private func confirm(_ o: ShopOrder) {
        busy = true
        Task {
            // กลับบอร์ดเสมอ ไม่เด้งไปใบถัดไป กันกดซ้ำแล้วรับใบที่ยังไม่ได้ดู
            if await store.act(o, "confirm-payment") { close() }
            busy = false
        }
    }
}

private extension View {
    func capsuleFull() -> some View {
        font(.b(15, .semibold)).foregroundStyle(Theme.ink).frame(minHeight: 48).background(.white, in: Capsule()).overlay(Capsule().stroke(Theme.line)).contentShape(Capsule())
    }
}

struct SlipZoom: View {
    let path: String
    let title: String
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        NavigationStack {
            ZoomImage(path: path).padding(16)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(.black)
                .navigationTitle(title)
                .navigationBarTitleDisplayMode(.inline)
                .toolbarColorScheme(.dark, for: .navigationBar)
                .toolbar { ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } } }
        }
    }
}
