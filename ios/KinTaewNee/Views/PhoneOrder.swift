import PhotosUI
import SwiftUI

// หน้าออเดอร์บนมือถือ: จ่ายเงิน (M-Pay) · ติดตาม (M-Track) · พร้อมรับ (M-Ready) · ให้คะแนน (M-Review)
// การโหลดและการอัปเดตทุก 6 วินาทีอยู่ใน OrderView

extension OrderView {
    var phone: some View {
        Group {
            if let d = data {
                if d.order.unpaid && d.order.payMethod == "payshop" {
                    PhonePayShop(detail: d, onCancel: { showCancel = true }) { Task { await load() } }
                        .phoneBar("จ่ายในเป๋าตัง", sub: d.shop.name)
                } else if d.order.unpaid {
                    let left = max(0, (d.order.qrExpiresAt ?? 0) - now)
                    let live = d.order.status == "pending_payment" && left > 0
                    PhonePay(detail: d, live: live, onCancel: { showCancel = true }) { Task { await load() } }
                        .phoneBar("จ่ายเงิน", sub: live ? String(format: "QR ใช้ได้อีก %02d:%02d", left / 60, left % 60) : "QR หมดอายุแล้ว")
                } else {
                    track(d).phoneBar(d.shop.name, sub: "#\(d.order.code) \(Labels.method(d.order.method))")
                }
            } else {
                ScrollView {
                    if let error { ErrorBanner(message: error).padding(16) } else { ProgressView().frame(maxWidth: .infinity).padding(.top, 120) }
                }
                .refreshable { await load() }
                .phoneBar("ออเดอร์")
            }
        }
        .background(Theme.bgSoft)
        .toolbar {
            if let d = data, !d.isTerminal {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { showChat = true } label: {
                        Image(systemName: "bubble.left").font(.system(size: 17, weight: .medium)).foregroundStyle(Theme.ink)
                            .overlay(alignment: .topTrailing) {
                                if (d.chatUnread ?? 0) > 0 { Circle().fill(Theme.brand).frame(width: 9, height: 9).offset(x: 4, y: -3) }
                            }
                    }
                    .accessibilityLabel((d.chatUnread ?? 0) > 0 ? "แชทกับร้าน มีข้อความใหม่ \(d.chatUnread ?? 0)" : "แชทกับร้าน")
                }
            }
        }
        .navigationDestination(isPresented: $showChat) {
            if let d = data { ChatView(orderId: orderId, shopId: d.shop.id, shopName: d.shop.name, fromOrder: true, pushed: true) }
        }
        .sheet(isPresented: $reviewing) {
            ReviewSheet(orderId: orderId, shopName: data?.shop.name ?? "")
        }
    }

    // MARK: - ติดตาม

    private func track(_ d: OrderDetail) -> some View {
        let o = d.order
        let here = ["ready", "delivered", "served"].contains(o.status)
        let refunding = d.refund != nil
        return ScrollView {
            VStack(spacing: 14) {
                if refunding { RefundBlock(detail: d) { Task { await load() } } } else { hero(d) }
                SlipNotices(detail: d) { showCancel = true }
                if let id = o.deliveredPhoto { DeliveredPhoto(orderId: orderId, photoId: id) }
                if !refunding, !["cancelled", "rejected"].contains(o.status) { OrderSteps(order: o) }
                if o.status == "completed", let review { ReviewRow(orderId: orderId, shopName: d.shop.name, state: review) { await loadReview() } }
                if !d.isTerminal { PushPromptCard(text: "เปิดแจ้งเตือนเพื่อรู้ทันทีเมื่ออาหารพร้อม หรือร้านตอบแชท") }
                items(d)
                TableRoundsCard(detail: d)
                if let dispute { DisputeCard(orderId: orderId, dispute: dispute) { await loadDispute() } }
                if d.isTerminal {
                    NavigationLink("สั่งอีกครั้ง", value: Route.checkout(d.shop.id))
                        .buttonStyle(PillButton(kind: .line, height: 50, size: 16))
                        .simultaneousGesture(TapGesture().onEnded { ReorderBlock.fill(cart, d) })
                }
                more(d, showWay: o.status != "ready")
                if o.status == "slip_review" && o.payMethod != "payshop" && !refunding {
                    Button(o.free ? "ยกเลิกออเดอร์" : "ยกเลิกและขอเงินคืน") { showCancel = true }
                        .font(.noto(15, .callout, .semibold)).foregroundStyle(Theme.bad).frame(minHeight: 44)
                }
                ErrorBanner(message: error)
            }
            .overlay(alignment: .top) { PintoPull() }
            .padding(.horizontal, 16).padding(.top, 4).padding(.bottom, 24)
        }
        .refreshable { await PintoPull.hold { await load() } }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if here && !refunding {
                Footer {
                    HStack(spacing: 8) {
                        if o.status == "ready", o.method == "pickup", let url = way(d) {
                            Link(destination: url) { Label("นำทางไปร้าน", systemImage: "location") }.buttonStyle(PillButton(kind: .line, height: 52, size: 16))
                        }
                        Button(busy ? "กำลังบันทึก…" : "ได้รับแล้ว") { received() }
                            .buttonStyle(PillButton(height: 52, size: 16))
                            .disabled(busy)
                    }
                }
            }
        }
    }

    private func received() {
        Task {
            busy = true
            defer { busy = false }
            do {
                let _: EmptyResponse = try await APIClient.shared.post("/orders/\(orderId)/received")
                await load()
                reviewing = true
            } catch { self.error = error.localizedDescription }
        }
    }

    private func way(_ d: OrderDetail) -> URL? {
        guard let lat = d.shop.lat, let lng = d.shop.lng else { return nil }
        return URL(string: "http://maps.apple.com/?daddr=\(lat),\(lng)")
    }

    /// แผ่นใหญ่บนสุด: ปิ่นโตเติมตามขั้น · พร้อมแล้ว = แผ่นส้มกับรหัสรับ
    @ViewBuilder private func hero(_ d: OrderDetail) -> some View {
        let o = d.order
        let ready = ["ready", "delivered", "served"].contains(o.status)
        if ready {
            VStack(spacing: 4) {
                Pinto(ink: .white, fill: .white, height: 128).padding(.bottom, 12)
                Text(o.status == "ready" ? "อาหารพร้อมแล้ว" : OrderWords.title(o.status, method: o.method)).font(.noto(24, .title2, .bold))
                if o.method == "pickup", let code = o.pickupCode {
                    Text("บอกรหัสนี้ที่หน้าร้าน").font(.kCallout)
                    Text(code).font(.system(size: 72, weight: .heavy)).monospacedDigit().kerning(3)
                        .minimumScaleFactor(0.5).lineLimit(1)
                        .accessibilityLabel("รหัสรับอาหาร \(code)")
                } else {
                    Text(o.status == "served" ? "ทานให้อร่อยนะ" : "ได้รับครบแล้วกดปุ่มด้านล่าง").font(.kCallout)
                }
                if let c = OrderWords.queue(d.queue?.no) { Text(c).font(.kFootnote).opacity(0.9) }
            }
            .foregroundStyle(.white)
            .padding(24)
            .frame(maxWidth: .infinity)
            .background(Color(hex: 0xC2410C), in: RoundedRectangle(cornerRadius: 24, style: .continuous))
        } else {
            let bad = ["cancelled", "rejected"].contains(o.status)
            VStack(spacing: 6) {
                Pinto(tiers: Pinto.tiers(o.status), ink: bad ? Theme.muted : Theme.ink, height: bad ? 120 : 210).padding(.bottom, 12)
                Text(o.status == "delivering" && o.arrivedAt != nil ? "คนส่งมาถึงแล้ว" : OrderWords.title(o.status, method: o.method)).font(.noto(26, .title, .bold)).foregroundStyle(bad ? Theme.bad : Theme.ink)
                ForEach(lines(d), id: \.self) { Text($0).font(.kBody).foregroundStyle(Theme.muted) }
                if let code = o.pickupCode, ["preparing", "slip_review"].contains(o.status) {
                    Text("รหัสรับ \(code)").font(.noto(16, .headline, .semibold)).foregroundStyle(Theme.ink).padding(.top, 2)
                }
                if let r = o.rejectReason { NoteBox(text: "เหตุผลจากร้าน: \(r)", tone: .warn).padding(.top, 8) }
                if let r = o.cancelReason { NoteBox(text: "เหตุผลที่ยกเลิก: \(r)", tone: .warn).padding(.top, 8) }
            }
            .multilineTextAlignment(.center)
            .padding(.horizontal, 20).padding(.top, 26).padding(.bottom, 22)
            .frame(maxWidth: .infinity)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
        }
    }

    /// เวลาและคิวใต้ชื่อสถานะ
    private func lines(_ d: OrderDetail) -> [String] {
        let o = d.order
        var out: [String] = []
        let q = d.queue
        switch o.status {
        case "slip_review":
            let m = q?.slipWaitMin ?? 0
            if o.free { out.append("ออเดอร์ฟรี ไม่ต้องจ่าย"); break }
            if o.payMethod == "payshop" { break }
            out.append((o.slipCheck?.autoPassed == true ? "สลิปผ่านแล้ว" : "ส่งสลิปแล้ว") + (m > 0 ? " \(m) นาทีก่อน" : ""))
        case "preparing", "delivering":
            if let at = o.pickupAt {
                out.append("นัดรับ \(timeText(at)) น.")
            } else if o.status == "delivering" {
                if o.arrivedAt != nil { out.append("ออกมารับได้เลย") } else if let left = o.readyAt { out.append("ออกจากร้าน \(timeText(left)) น.") }
            } else if let q { out.append(q.aheadText) }
        case "completed":
            out.append("ขอบคุณที่สั่งกับเรา")
        default: break
        }
        if !d.isTerminal, let no = OrderWords.queue(q?.no) {
            var s = no
            if o.status != "preparing", let a = q?.ahead, a > 0 { s += " ก่อนหน้าคุณอีก \(a) คิว" }
            if let c = q?.calling { s += " ร้านเรียกถึง \(c)" }
            out.append(s)
        }
        return out
    }

    private func items(_ d: OrderDetail) -> some View {
        let o = d.order
        return VStack(spacing: 10) {
            ForEach(d.items) { it in
                HStack(alignment: .top, spacing: 0) {
                    Text("\(it.qty)×").font(.kHeadline).monospacedDigit().foregroundStyle(Theme.brandDark).frame(width: 34, alignment: .leading)
                    VStack(alignment: .leading, spacing: 0) {
                        Text(it.name).font(.noto(16, .body, .medium)).foregroundStyle(Theme.ink)
                        if let t = it.optionsText, !t.isEmpty { Text(t).font(.kFootnote).foregroundStyle(Theme.muted) }
                        if let n = it.noted { Text(n).font(.noto(13, .footnote, .semibold)).foregroundStyle(Theme.brandDark) }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    Text(baht(it.price * it.qty)).font(.kBody).foregroundStyle(Theme.ink)
                }
                .accessibilityElement(children: .combine)
            }
            if let n = d.shopNotes.line { Text(n).font(.noto(13, .footnote, .semibold)).foregroundStyle(Theme.brandDark).frame(maxWidth: .infinity, alignment: .leading) }
            RowLine()
            if let extra = d.extrasTotal, extra > 0 {
                HStack { Text("ขอเพิ่มเมนูในแชท"); Spacer(); Text("+\(baht(extra))") }.font(.kCallout).foregroundStyle(Theme.muted)
            }
            HStack(alignment: .firstTextBaseline) {
                Text(sumWords(o)).font(.kCallout).foregroundStyle(Theme.muted)
                Spacer()
                Text(baht(o.total + (d.extrasTotal ?? 0))).font(.noto(18, .headline, .bold)).foregroundStyle(Theme.ink)
            }
            if let note = o.deliveryNote, !note.isEmpty { small("ที่ส่ง \(note)") }
            if let t = o.tableLabel { small("โต๊ะ \(t)") }
            small(Calendar.current.isDateInToday(Date(timeIntervalSince1970: TimeInterval(o.createdAt))) ? "สั่งเมื่อ \(timeText(o.createdAt)) น." : "สั่ง \(dayText(o.createdAt)) \(timeText(o.createdAt)) น.")
        }
        .padding(16)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
    }

    private func small(_ s: String) -> some View {
        Text(s).font(.kFootnote).foregroundStyle(Theme.muted).frame(maxWidth: .infinity, alignment: .leading)
    }

    private func sumWords(_ o: OrderDetail.Order) -> String {
        var s = "รวม"
        if let f = o.deliveryFee, f > 0 { s += " ค่าส่ง \(baht(f))" }
        let off = (o.promoDiscount ?? 0) + (o.discount ?? 0)
        if off > 0 { s += " ลดแล้ว \(baht(off))" }
        return s
    }

    /// แถวอื่น ๆ ของออเดอร์: ใบเสร็จ โทร นำทาง แจ้งปัญหา
    private func more(_ d: OrderDetail, showWay: Bool) -> some View {
        RowGroup {
            if d.isTerminal {
                Button { showChat = true } label: { InfoRow(icon: "bubble.left", title: "แชทกับร้าน") { RowNext() } }.buttonStyle(RowPress())
                RowLine()
            }
            if d.receipt != nil {
                NavigationLink(value: Route.receipt(orderId)) { InfoRow(icon: "doc.text", title: "ดูใบเสร็จ") { RowNext() } }.buttonStyle(RowPress())
                RowLine()
            }
            if let p = d.shop.phone, !p.isEmpty, let url = URL(string: "tel:\(p.filter { $0.isNumber || $0 == "+" })") {
                Link(destination: url) { InfoRow(icon: "phone", title: "โทรหาร้าน") { RowNext(value: p) } }.buttonStyle(RowPress())
                RowLine()
            }
            if showWay, d.order.method != "delivery", let url = way(d) {
                Link(destination: url) { InfoRow(icon: "location", title: "นำทางไปร้าน") { RowNext() } }.buttonStyle(RowPress())
                RowLine()
            }
            NavigationLink { AcctProblemView(orderId: orderId) } label: { InfoRow(icon: "exclamationmark.bubble", title: "แจ้งปัญหาออเดอร์นี้", tint: Theme.bad) { RowNext() } }
                .buttonStyle(RowPress())
        }
    }
}

extension OrderDetail.Order {
    var unpaid: Bool { OrdersStore.unpaid.contains(status) }
}

/// ขั้นของออเดอร์พร้อมเวลาเท่าที่ระบบเก็บไว้
struct OrderSteps: View {
    let order: OrderDetail.Order

    private var steps: [(title: String, at: Int?)] {
        let paid = (order.free ? "สั่งแล้ว" : order.payMethod == "payshop" ? "แจ้งจ่ายแล้ว" : "จ่ายแล้ว", order.slipUploadedAt ?? order.paidClaimedAt)
        let took = ("ร้านรับออเดอร์", order.paidAt)
        switch order.method {
        case "delivery": return [paid, took, ("กำลังทำ", nil), ("กำลังไปส่ง", order.readyAt), ("ส่งถึงแล้ว", nil)]
        case "dinein": return [paid, took, ("กำลังทำ", nil), ("เสิร์ฟแล้ว", order.readyAt)]
        default: return [paid, took, ("กำลังทำ", nil), ("พร้อมรับ", order.readyAt)]
        }
    }

    private var current: Int {
        switch order.status {
        case "slip_review": 0
        case "preparing": 2
        case "ready", "delivering", "served": 3
        case "delivered": 4
        default: steps.count
        }
    }

    var body: some View {
        VStack(spacing: 0) {
            ForEach(Array(steps.enumerated()), id: \.offset) { i, s in
                HStack(spacing: 12) {
                    Image(systemName: "checkmark").font(.system(size: 11, weight: .bold)).foregroundStyle(i <= current && i != current ? Theme.onInk : .white)
                        .frame(width: 24, height: 24)
                        .background(i == current ? Theme.brand : i < current ? Theme.ink : Color(light: 0xD4D4D8, dark: 0x48484A), in: Circle())
                    Text(s.title).font(.noto(16, .body, .semibold)).foregroundStyle(i <= current ? Theme.ink : Theme.muted)
                    Spacer()
                    if i <= current, let at = s.at { Text(timeText(at)).font(.kCallout).monospacedDigit().foregroundStyle(Theme.muted) }
                }
                .frame(minHeight: 40)
                .accessibilityElement(children: .combine)
                .accessibilityValue(i < current ? "ผ่านแล้ว" : i == current ? "ตอนนี้" : "ยังไม่ถึง")
            }
        }
        .padding(.horizontal, 16).padding(.vertical, 8)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
    }
}

// MARK: - จ่ายพร้อมเพย์

struct PhonePay: View {
    let detail: OrderDetail
    let live: Bool
    let onCancel: () -> Void
    let onDone: () -> Void
    @State private var svg: String?
    @State private var holder = WebHolder()
    @State private var pick: PhotosPickerItem?
    @State private var step = "กำลังส่งสลิป…"
    @StateObject private var press = Press()
    @State private var error: String?
    @State private var toast: String?

    private var name: String? { detail.shop.promptpayName.flatMap { $0.isEmpty ? nil : $0 } }

    var body: some View {
        ScrollView {
            if checking { SlipWait(total: detail.order.total, shop: detail.shop.name) } else { paying }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) { if !checking { attach } }
        .slipAsk(detail.order.id, $pick)
        .toast($toast)
        .task(id: live) {
            guard live else { svg = nil; return }
            guard svg == nil else { return }
            if let (data, _) = try? await APIClient.shared.raw("/orders/\(detail.order.id)/qr.svg") { svg = String(data: data, encoding: .utf8) }
        }
        .onChange(of: pick) { _, item in
            guard let item else { return }
            Task { await upload(item) }
        }
    }

    /// ส่งและตรวจสลิปนานกว่า 0.3 วินาที = หน้ารอ · พลาด = กลับมาหน้า QR พร้อมเหตุผล
    private var checking: Bool { press.phase == .loading || press.phase == .done }

    private var paying: some View {
        VStack(spacing: 14) {
            card
            RowGroup {
                PayStep(no: 1, text: live ? "บันทึก QR แล้วเปิดแอปธนาคาร" : "โอนไปแล้ว ไม่ต้องโอนซ้ำ")
                RowLine()
                PayStep(no: 2, text: live ? (name.map { "ชื่อในแอปธนาคารต้องเป็น \($0) ไม่ตรงอย่าโอน" } ?? "เช็กชื่อร้านแล้วโอน") : "เปิดสลิปเต็มจากแอปธนาคาร")
                RowLine()
                PayStep(no: 3, text: "กลับมาแนบสลิปตรงนี้")
            }
            Button("ยกเลิกออเดอร์", action: onCancel)
                .font(.noto(15, .callout, .semibold)).foregroundStyle(Theme.bad).frame(minHeight: 44)
        }
        .padding(.horizontal, 16).padding(.top, 4).padding(.bottom, 16)
    }

    private var attach: some View {
        Footer {
            ErrorBanner(message: error)
            let (words, phase) = (step, press.phase)
            PhotosPicker(selection: $pick, matching: .images) {
                PressLabel(title: "แนบสลิป", busyText: words, phase: phase, icon: "paperclip")
            }
            .buttonStyle(PillButton())
            .allowsHitTesting(!press.busy)
        }
    }

    private var card: some View {
        VStack(spacing: 6) {
            Text("ยอดที่ต้องโอน").font(.kSubheadline).foregroundStyle(Theme.muted).padding(.bottom, -12).accessibilityHidden(true)
            Text(baht(detail.order.total)).font(.noto(40, .largeTitle, .bold)).foregroundStyle(Theme.ink)
                .accessibilityLabel("ยอดชำระ \(baht(detail.order.total))")
            if live {
                ZStack {
                    RoundedRectangle(cornerRadius: 12).fill(.white)
                    if let svg { SVGView(svg: svg, holder: holder).padding(4) } else { ProgressView().tint(.black) }
                }
                .frame(width: 260, height: 260)
                .accessibilityElement()
                .accessibilityLabel("QR พร้อมเพย์ ยอด \(baht(detail.order.total))")
                if let name { Text(name).font(.noto(18, .headline, .semibold)).foregroundStyle(Theme.ink).padding(.top, 4) }
                if let hint = detail.promptpayHint { Text("พร้อมเพย์ลงท้าย \(hint.suffix(4))").font(.kCallout).foregroundStyle(Theme.muted) }
                HStack(spacing: 8) {
                    Button { saveQR() } label: { Label("บันทึก QR", systemImage: "arrow.down.to.line") }.disabled(svg == nil)
                    CopyButton(text: baht(detail.order.total).filter { $0.isNumber || $0 == "." }, title: "คัดลอกยอด")
                }
                .buttonStyle(PillButton(kind: .soft, height: 42, size: 15, full: false))
                .padding(.top, 8)
            } else {
                Pinto(tiers: [.empty, .empty, .empty], ink: Theme.muted, height: 120).padding(.vertical, 8)
                Text("QR หมดอายุแล้ว").font(.noto(18, .headline, .semibold)).foregroundStyle(Theme.ink)
                Text("ถ้าโอนไปแล้วแนบสลิปได้เลย\nระบบดูจากเวลาโอนบนสลิป").font(.kCallout).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
                NewQRButton(detail: detail, onDone: onDone).padding(.top, 8)
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
    }

    private func saveQR() {
        Task {
            guard let img = await holder.snapshot() else { error = "สร้างรูปไม่สำเร็จ แคปหน้าจอแทนได้"; return }
            if await PhotoSaver.save(img) { error = nil; toast = "บันทึก QR แล้ว" } else { error = "บันทึกไม่สำเร็จ เปิดสิทธิ์ได้ที่ การตั้งค่า > กินแถวนี้ > รูปภาพ หรือแคปหน้าจอแทน" }
        }
    }

    private func upload(_ item: PhotosPickerItem) async {
        error = nil
        defer { pick = nil }
        do {
            _ = try await press.run {
                step = "กำลังอ่านสลิป…"
                guard let raw = try await item.loadTransferable(type: Data.self) else { throw SlipReader.unreadable }
                try await SlipReader.send(raw, orderId: detail.order.id) { step = "กำลังส่งสลิป…" }
            }
            onDone()
        } catch {
            self.error = error.localizedDescription
            Sounds.shared.play(.error)
        }
    }
}

/// ระหว่างส่งและตรวจสลิป (ไม่เกิน 30 วินาที): บอกว่าไม่ต้องโอนซ้ำ · เหมือนเว็บ SlipWait
private struct SlipWait: View {
    let total: Int
    let shop: String
    private let steps = ["แนบสลิปแล้ว", "กำลังตรวจสลิป", "ส่งออเดอร์ให้ร้าน"]

    var body: some View {
        VStack(spacing: 14) {
            VStack(spacing: 4) {
                StackingPinto(height: 150).padding(.bottom, 20)
                Text("กำลังตรวจสลิป").font(.noto(24, .title, .bold)).foregroundStyle(Theme.ink)
                Text("ปกติไม่เกิน 30 วินาที").font(.kCallout).foregroundStyle(Theme.muted)
                Text(baht(total)).font(.noto(34, .largeTitle, .bold)).foregroundStyle(Theme.ink).padding(.top, 14)
                Text(shop).font(.kCallout).foregroundStyle(Theme.muted)
            }
            .padding(.vertical, 32).frame(maxWidth: .infinity)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
            .accessibilityElement(children: .combine)
            VStack(spacing: 0) {
                ForEach(Array(steps.enumerated()), id: \.offset) { i, s in
                    HStack(spacing: 12) {
                        Image(systemName: "checkmark").font(.system(size: 11, weight: .bold)).foregroundStyle(i == 0 ? Theme.onInk : .white)
                            .frame(width: 24, height: 24)
                            .background(i == 1 ? Theme.brand : i == 0 ? Theme.ink : Color(light: 0xD4D4D8, dark: 0x48484A), in: Circle())
                        Text(s).font(.noto(16, .body, .semibold)).foregroundStyle(i < 2 ? Theme.ink : Theme.muted)
                        Spacer()
                    }
                    .frame(minHeight: 40)
                    .accessibilityElement(children: .combine)
                    .accessibilityValue(i == 0 ? "ผ่านแล้ว" : i == 1 ? "ตอนนี้" : "ยังไม่ถึง")
                }
            }
            .padding(.horizontal, 16).padding(.vertical, 8)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            Text("ไม่ต้องโอนซ้ำ ผลจะขึ้นเองที่หน้านี้").font(.kFootnote).foregroundStyle(Theme.muted)
        }
        .padding(.horizontal, 16).padding(.top, 4).padding(.bottom, 16)
    }
}

private struct PayStep: View {
    let no: Int
    let text: String
    var body: some View {
        HStack(spacing: 12) {
            Text("\(no)").font(.noto(15, .callout, .bold)).foregroundStyle(Theme.onInk).frame(width: 28, height: 28).background(Theme.ink, in: Circle())
            Text(text).font(.kCallout).foregroundStyle(Theme.ink).frame(maxWidth: .infinity, alignment: .leading)
        }
        .frame(minHeight: 48)
        .accessibilityElement(children: .combine)
    }
}

// MARK: - จ่ายในเป๋าตัง

struct PhonePayShop: View {
    let detail: OrderDetail
    let onCancel: () -> Void
    let onDone: () -> Void
    @State private var image: UIImage?
    @StateObject private var press = Press()
    @State private var error: String?
    @State private var toast: String?

    var body: some View {
        let o = detail.order
        ScrollView {
            VStack(spacing: 14) {
                VStack(spacing: 6) {
                    Text(baht(o.total)).font(.noto(40, .largeTitle, .bold)).foregroundStyle(Theme.ink)
                    if let image {
                        Image(uiImage: image).resizable().scaledToFit().frame(maxWidth: 260, maxHeight: 300).clipShape(RoundedRectangle(cornerRadius: 12))
                            .accessibilityLabel("QR ถุงเงินของร้าน")
                    } else {
                        ProgressView().frame(height: 200)
                    }
                    HStack(spacing: 8) {
                        Button {
                            Task {
                                guard let image else { return }
                                if await PhotoSaver.save(image) { toast = "บันทึก QR แล้ว" } else { error = "บันทึกไม่สำเร็จ แคปหน้าจอแทนได้" }
                            }
                        } label: { Label("บันทึก QR", systemImage: "arrow.down.to.line") }
                            .disabled(image == nil)
                        CopyButton(text: baht(o.total).filter { $0.isNumber || $0 == "." }, title: "คัดลอกยอด")
                    }
                    .buttonStyle(PillButton(kind: .soft, height: 42, size: 15, full: false))
                    .padding(.top, 8)
                }
                .padding(16)
                .frame(maxWidth: .infinity)
                .background(Theme.surface, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
                RowGroup {
                    PayStep(no: 1, text: "บันทึก QR แล้วเปิดแอปเป๋าตัง")
                    RowLine()
                    PayStep(no: 2, text: "สแกนจากรูปแล้วจ่าย ใช้สิทธิรัฐได้")
                    RowLine()
                    PayStep(no: 3, text: "กลับมากดปุ่มด้านล่าง ร้านจะเช็กยอดก่อนทำ")
                }
                Button("ยกเลิกออเดอร์", action: onCancel)
                    .font(.noto(15, .callout, .semibold)).foregroundStyle(Theme.bad).frame(minHeight: 44)
            }
            .padding(.horizontal, 16).padding(.top, 4).padding(.bottom, 16)
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            Footer {
                ErrorBanner(message: error)
                Button { claim() } label: { PressLabel(title: "จ่ายในเป๋าตังแล้ว", busyText: "กำลังแจ้งร้าน…", phase: press.phase) }
                    .buttonStyle(PillButton())
                    .disabled(o.paidClaimedAt != nil)
            }
        }
        .toast($toast)
        .task {
            if let (data, _) = try? await APIClient.shared.raw("/orders/\(o.id)/payshop-qr") { image = UIImage(data: data) }
        }
    }

    private func claim() {
        Task {
            do {
                guard try await press.run({ try await APIClient.shared.post("/orders/\(detail.order.id)/paid-at-shop", as: EmptyResponse.self) }) != nil else { return }
                onDone()
            } catch {
                self.error = error.localizedDescription
                Sounds.shared.play(.error)
            }
        }
    }
}

// MARK: - ให้คะแนน

struct ReviewState: Decodable {
    struct R: Decodable { let rating: Int; let body: String?; let tags: [String]? }
    let review: R?
}

/// แถวให้คะแนนในออเดอร์ที่จบแล้ว: ยังไม่ให้ = ปุ่ม · ให้แล้ว = ดาวกับข้อความ
struct ReviewRow: View {
    let orderId: String
    let shopName: String
    let state: ReviewState
    let reload: () async -> Void
    @State private var open = false

    var body: some View {
        Group {
            if let r = state.review {
                VStack(alignment: .leading, spacing: 6) {
                    HStack(spacing: 4) {
                        Text("คะแนนที่คุณให้").font(.noto(16, .body, .medium)).foregroundStyle(Theme.ink)
                        Spacer()
                        ForEach(1...5, id: \.self) { i in
                            Image(systemName: i <= r.rating ? "star.fill" : "star").font(.system(size: 14)).foregroundStyle(Color(hex: 0xF59E0B))
                        }
                    }
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel("คุณให้ \(r.rating) ดาว")
                    ReviewTagLine(tags: r.tags)
                    if let b = r.body, !b.isEmpty { Text(b).font(.kCallout).foregroundStyle(Theme.muted) }
                }
                .padding(16)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Theme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            } else {
                Button { open = true } label: { Label("ให้คะแนนร้านนี้", systemImage: "star") }
                    .buttonStyle(PillButton(kind: .ink, height: 50, size: 16))
            }
        }
        .sheet(isPresented: $open, onDismiss: { Task { await reload() } }) { ReviewSheet(orderId: orderId, shopName: shopName) }
    }
}

/// แผ่นให้คะแนน: ดาว ป้าย (ไม่บังคับ) และข้อความ
struct ReviewSheet: View {
    let orderId: String
    let shopName: String
    var onDone: () -> Void = {}
    @Environment(\.dismiss) private var dismiss
    @State private var rating = 0
    @State private var tags: Set<ReviewTag> = []
    @State private var text = ""
    @StateObject private var press = Press()
    @State private var error: String?

    var body: some View {
        VStack(spacing: 16) {
            VStack(spacing: 2) {
                Text("อร่อยไหม").font(.kTitle2).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
                Text(shopName).font(.kCallout).foregroundStyle(Theme.muted)
            }
            StarPicker(rating: $rating, enabled: !press.busy, font: .system(size: 32), spacing: 6)
            ReviewTagPicker(tags: $tags)
            TextField("", text: $text, prompt: Text("เล่าเพิ่มได้ ไม่บังคับ").foregroundStyle(Theme.muted), axis: .vertical)
                .lineLimit(3...5)
                .font(.kCallout)
                .padding(14)
                .background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            ErrorBanner(message: error)
            VStack(spacing: 2) {
                Button { send() } label: { PressLabel(title: "ส่งรีวิว", busyText: "กำลังส่งรีวิว…", phase: press.phase) }
                    .buttonStyle(PillButton())
                    .disabled(rating == 0)
                Button("ไว้ทีหลัง") { dismiss() }
                    .font(.noto(15, .callout, .semibold)).foregroundStyle(Theme.muted).frame(minHeight: 48)
            }
        }
        .padding(.horizontal, 16).padding(.top, 26).padding(.bottom, 4)
        .fitSheet()
    }

    private func send() {
        let body = text.trimmingCharacters(in: .whitespacesAndNewlines)
        Task {
            do {
                guard try await press.run({ try await APIClient.shared.post("/orders/\(orderId)/review", json: ["rating": rating, "body": body, "tags": tags.codes], as: EmptyResponse.self) }) != nil else { return }
                onDone()
                dismiss()
            } catch { self.error = error.localizedDescription }
        }
    }
}
