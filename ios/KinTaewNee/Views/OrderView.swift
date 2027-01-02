import PhotosUI
import SwiftUI
import Vision
import WebKit

/// หน้าออเดอร์: สถานะ (อัปเดตทุก 6 วินาที) · จ่ายเงิน (QR พร้อมเพย์ + แนบสลิป / เป๋าตัง) · คิว · แชท · รีวิว
struct OrderView: View {
    let orderId: String
    /// หน้าแบบการ์ดเรียงลงมาแม้จอกว้าง (อยู่ในช่องของหน้าอื่น)
    var plain: Bool
    @Environment(\.screen) private var screen
    @Environment(\.inPane) private var inPane
    @State var data: OrderDetail?
    @State var error: String?
    @State var now = Int(Date().timeIntervalSince1970)
    @State var showChat = false
    @State var showCancel = false
    @State var busy = false
    /// แผ่นให้คะแนนหลังกด "ได้รับแล้ว" (มือถือ)
    @State var reviewing = false
    /// โหลดที่หน้านี้: SwiftUI ไม่เรียก .task ของการ์ดที่ยังไม่มีอะไรให้วาด
    @State var dispute: DisputeResponse.Dispute?
    @State var review: ReviewState?
    @EnvironmentObject var orders: OrdersStore
    @EnvironmentObject var cart: CartStore

    init(orderId: String, plain: Bool = false) { self.orderId = orderId; self.plain = plain }
    private let tick = Timer.publish(every: 1, on: .main, in: .common).autoconnect()

    static let flow: [String: [String]] = [
        "pickup": ["slip_review", "preparing", "ready", "completed"],
        "delivery": ["slip_review", "preparing", "delivering", "delivered", "completed"],
        "dinein": ["slip_review", "preparing", "served", "completed"],
    ]
    static let stepLabel: [String: String] = [
        "slip_review": "จ่ายเงิน · ร้านตรวจสลิป",
        "preparing": "ร้านกำลังทำ",
        "ready": "อาหารพร้อม มารับได้เลย",
        "delivering": "ร้านกำลังไปส่ง",
        "delivered": "ส่งถึงแล้ว",
        "served": "เสิร์ฟแล้ว",
        "completed": "ได้รับอาหารแล้ว",
    ]

    var body: some View {
        if screen.wide && !inPane && !plain { WideOrderPage(orderId: orderId) } else { page }
    }

    private var page: some View {
        Group { if screen.wide { cards } else { phone } }
        .onAppear { SlipAsk.shared.visible.append(orderId) }
        .onDisappear { if let i = SlipAsk.shared.visible.firstIndex(of: orderId) { SlipAsk.shared.visible.remove(at: i) } }
        // สายสดของออเดอร์: ร้านรับ ทำเสร็จ หรือออกไปส่ง = หน้านี้เปลี่ยนทันที · ไม่มีสาย = ดึงเองจนออเดอร์จบ
        .liveRoom("/orders/\(orderId)/ws", enabled: data?.isSettled != true) { await load() }
        .task(id: "\(data?.order.status ?? "")-\(data?.refund?.status ?? "")") { if data != nil { await loadDispute() } }
        .task(id: "\(data?.order.status ?? "")-\(reviewing)") { if data?.order.status == "completed" { await loadReview() } }
        .onReceive(tick) { _ in now = Int(Date().timeIntervalSince1970) }
        .sheet(isPresented: $showCancel) {
            CancelOrderView(orderId: orderId) { Task { await load() } }
        }
    }

    func loadDispute() async {
        if let r = try? await APIClient.shared.get("/orders/\(orderId)/dispute", as: DisputeResponse.self) { dispute = r.dispute }
    }

    func loadReview() async {
        if let r = try? await APIClient.shared.get("/orders/\(orderId)/review", as: ReviewState.self) { review = r }
    }

    private var cards: some View {
        ScrollView {
            // จอกว้าง: การ์ดเรียงสองคอลัมน์
            let layout = screen.wide ? AnyLayout(CardColumns(minWidth: 330, most: 2)) : AnyLayout(VStackLayout(alignment: .leading, spacing: 14))
            layout {
                ErrorBanner(message: error)
                if let d = data { content(d) } else if error == nil { ProgressView().frame(maxWidth: .infinity).padding(.top, 60) }
            }
            .padding()
            .frame(maxWidth: screen.wide ? 1040 : .infinity)
            .frame(maxWidth: .infinity)
        }
        .background(Theme.bgSoft)
        .notePage("ออเดอร์")
        .navigationTitle(data.map { "ออเดอร์ #\($0.order.code)" } ?? "ออเดอร์")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if let d = data, !d.isTerminal {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { showChat = true } label: {
                        Image(systemName: (d.chatUnread ?? 0) > 0 ? "bubble.left.and.exclamationmark.bubble.right.fill" : "bubble.left.and.bubble.right")
                    }
                    .accessibilityLabel("แชทกับร้าน")
                }
            }
        }
        .sheet(isPresented: $showChat) {
            if let d = data { ChatView(orderId: orderId, shopId: d.shop.id, shopName: d.shop.name, fromOrder: true) }
        }
        .refreshable { await load() }
    }

    @ViewBuilder
    private func content(_ d: OrderDetail) -> some View {
        let o = d.order
        let paying = ["pending_payment", "awaiting_slip"].contains(o.status)
        let refunding = d.refund != nil && !paying
        if refunding {
            RefundBlock(detail: d) { Task { await load() } }
        } else {
            header(d)
        }

        if !paying && !refunding && !d.isTerminal { QueueHero(detail: d) }
        SlipNotices(detail: d) { showCancel = true }
        body2(d, paying: paying, refunding: refunding)
    }

    @ViewBuilder
    private func header(_ d: OrderDetail) -> some View {
        let o = d.order
        VStack(alignment: .leading, spacing: 6) {
            Text(d.shop.name).font(.kHeadline)
            Text(Labels.status(o.status)).font(.kTitle2.bold()).foregroundStyle(statusColor(o.status))
            Text("\(Labels.method(o.method)) · สั่งเมื่อ \(timeText(o.createdAt))").font(.kSubheadline).foregroundStyle(Theme.muted)
            if let code = o.pickupCode, ["preparing", "ready", "slip_review"].contains(o.status) {
                Text("รหัสรับอาหาร \(code)").font(.kTitle3.bold()).padding(.top, 4)
            }
            if let r = o.rejectReason { NoteBox(text: "เหตุผลจากร้าน: \(r)", tone: .warn) }
            if let r = o.cancelReason { NoteBox(text: "เหตุผลที่ยกเลิก: \(r)", tone: .warn) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .card()
    }

    @ViewBuilder
    private func body2(_ d: OrderDetail, paying: Bool, refunding: Bool) -> some View {
        let o = d.order
        if paying {
            if o.payMethod == "payshop" {
                PayShopBlock(orderId: orderId, total: o.total, claimed: o.paidClaimedAt != nil) { Task { await load() } }
            } else {
                PromptPayBlock(detail: d, left: max(0, (o.qrExpiresAt ?? 0) - now)) { Task { await load() } }
            }
            Button("ยกเลิกออเดอร์") { showCancel = true }
                .frame(maxWidth: .infinity)
                .foregroundStyle(Theme.bad)
        }

        if !d.isTerminal && !["pending_payment", "awaiting_slip"].contains(o.status) {
            PushPromptCard(text: "เปิดแจ้งเตือนเพื่อรู้ทันทีเมื่ออาหารพร้อม หรือร้านตอบแชท")
        }

        if !refunding, let steps = Self.flow[o.method], !["pending_payment", "awaiting_slip", "cancelled", "rejected"].contains(o.status) {
            let current = steps.firstIndex(of: o.status) ?? -1
            VStack(alignment: .leading, spacing: 10) {
                ForEach(Array(steps.enumerated()), id: \.offset) { i, s in
                    HStack(spacing: 10) {
                        Image(systemName: i < current || o.status == "completed" ? "checkmark.circle.fill" : i == current ? "circle.inset.filled" : "circle")
                            .foregroundStyle(i <= current ? Theme.brand : Theme.line)
                        Text(Self.stepLabel[s] ?? s)
                            .fontWeight(i == current ? .semibold : .regular)
                            .foregroundStyle(i <= current ? Theme.ink : Theme.muted)
                    }
                }
                if o.status == "preparing" {
                    Text("ร้านรับออเดอร์แล้ว ถ้าอยากเปลี่ยนหรือยกเลิกให้คุยกับร้านในแชท").font(.kFootnote).foregroundStyle(Theme.muted)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .card()
        }

        if o.status == "slip_review" && o.payMethod != "payshop" && !refunding {
            Button(o.free ? "ยกเลิกออเดอร์" : "ยกเลิกและขอเงินคืน") { showCancel = true }
                .frame(maxWidth: .infinity)
                .foregroundStyle(Theme.bad)
        }

        if ["ready", "delivered", "served"].contains(o.status) {
            Button(busy ? "กำลังบันทึก…" : "ได้รับอาหารแล้ว") {
                Task {
                    busy = true
                    defer { busy = false }
                    do {
                        let _: EmptyResponse = try await APIClient.shared.post("/orders/\(orderId)/received")
                        await load()
                    } catch { self.error = error.localizedDescription }
                }
            }
            .buttonStyle(PrimaryButtonStyle())
            .disabled(busy)
        }

        if o.status == "completed" { ReviewBlock(orderId: orderId) }

        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text("รายการ").font(.kHeadline)
                Spacer()
                if d.receipt != nil {
                    NavigationLink(value: Route.receipt(orderId)) { Label("ดูใบเสร็จ", systemImage: "doc.text") }
                        .font(.kSubheadline)
                }
            }
            ForEach(d.items) { it in
                HStack(alignment: .top) {
                    Text("\(it.qty)×").foregroundStyle(Theme.muted)
                    VStack(alignment: .leading) {
                        Text(it.name)
                        if let t = it.optionsText, !t.isEmpty { Text(t).font(.kFootnote).foregroundStyle(Theme.muted) }
                        if let n = it.noted { Text("หมายเหตุ: \(n)").font(.kFootnote).foregroundStyle(Theme.muted) }
                    }
                    Spacer()
                    Text(baht(it.price * it.qty))
                }
            }
            if let n = d.shopNotes.line { Text("หมายเหตุ: \(n)").font(.kFootnote).foregroundStyle(Theme.muted) }
            Divider()
            if (o.deliveryFee ?? 0) > 0 { line("ค่าส่ง", baht(o.deliveryFee ?? 0)) }
            if let p = o.promoDiscount, p > 0 { line(o.promoText ?? "โปรร้าน", "-\(baht(p))") }
            if let disc = o.discount, disc > 0 { line("ส่วนลด \(o.discountCode ?? "")", "-\(baht(disc))") }
            HStack {
                Text("รวม").font(.kHeadline)
                Spacer()
                Text(baht(o.total)).font(.kHeadline).foregroundStyle(Theme.ink)
            }
            if let extra = d.extrasTotal, extra > 0 {
                line("ขอเพิ่มเมนูในแชท", "+\(baht(extra))")
                HStack {
                    Text("ยอดใหม่ของออเดอร์").font(.kHeadline)
                    Spacer()
                    Text(baht(o.total + extra)).font(.kHeadline).foregroundStyle(Theme.ink)
                }
            }
            if let note = o.deliveryNote, !note.isEmpty { Text("ที่ส่ง: \(note)").font(.kFootnote).foregroundStyle(Theme.muted) }
            if let t = o.tableLabel { Text("โต๊ะ \(t)").font(.kFootnote).foregroundStyle(Theme.muted) }
        }
        .card()

        TableRoundsCard(detail: d)
        if let dispute { DisputeCard(orderId: orderId, dispute: dispute) { await loadDispute() } }
        if d.isTerminal { ReorderBlock(detail: d) }
        ContactRow(detail: d) { showChat = true }
        if o.status != "pending_payment" {
            NavigationLink { AcctProblemView(orderId: orderId) } label: {
                Label("แจ้งปัญหาออเดอร์นี้", systemImage: "exclamationmark.bubble")
                    .font(.kSubheadline.weight(.semibold))
                    .frame(maxWidth: .infinity)
            }
            .foregroundStyle(Theme.bad)
        }

        if let lat = d.shop.lat, let lng = d.shop.lng, o.method != "delivery",
           let url = URL(string: "http://maps.apple.com/?daddr=\(lat),\(lng)") {
            Link(destination: url) { Label("นำทางไปร้าน", systemImage: "map") }
                .frame(maxWidth: .infinity)
        }
    }

    private func line(_ a: String, _ b: String) -> some View {
        HStack { Text(a); Spacer(); Text(b) }.font(.kSubheadline)
    }

    private func statusColor(_ s: String) -> Color {
        switch s {
        case "cancelled", "rejected": return Theme.bad
        case "completed", "ready", "delivered", "served": return Theme.ok
        default: return Theme.brandDark
        }
    }

    func load() async {
        do {
            let next: OrderDetail = try await APIClient.shared.get("/orders/\(orderId)")
            Sounds.shared.status(from: data?.order.status, to: next.order.status)
            if let before = data?.order.status, before != next.order.status { orders.poke() }
            data = next
            await LiveOrders.shared.apply(next)
            error = nil
        } catch {
            if data == nil { self.error = error.localizedDescription }
        }
    }
}

// MARK: - จ่ายพร้อมเพย์

/// QR หมดอายุและยังไม่ได้โอน: ขอใหม่ในออเดอร์เดิม ราคาเดิม (POST /orders/:id/new-qr) · โอนไปแล้วให้แนบสลิป ไม่ต้องขอใหม่
struct NewQRButton: View {
    let detail: OrderDetail
    let onDone: () -> Void
    @ObservedObject private var ask = SlipAsk.shared
    @State private var busy = false
    @State private var error: String?

    private struct Reply: Decodable { let ok: Bool? }

    var body: some View {
        if detail.live?.renew == true {
            VStack(spacing: 8) {
                Button { Task { await run() } } label: {
                    Text(busy ? "กำลังขอ QR…" : "ยังไม่ได้โอน ขอ QR ใหม่")
                }
                .buttonStyle(PillButton(kind: .soft, height: 44, size: 15, full: false))
                .disabled(busy)
                ErrorBanner(message: error)
            }
            .onChange(of: ask.renew, initial: true) { _, id in
                guard id == detail.order.id else { return }
                ask.renew = nil
                Task { await run() }
            }
        }
    }

    private func run() async {
        guard !busy else { return }
        busy = true
        error = nil
        do {
            let _: Reply = try await APIClient.shared.post("/orders/\(detail.order.id)/new-qr", json: [:])
            onDone()
        } catch { self.error = error.localizedDescription }
        busy = false
    }
}

/// QR พร้อมเพย์ของออเดอร์ (SVG จาก /orders/:id/qr.svg ต้องแนบ token) + นับถอยหลัง + แนบสลิป
struct PromptPayBlock: View {
    let detail: OrderDetail
    let left: Int
    let onDone: () -> Void
    @State private var svg: String?
    @State private var qrView = WebHolder()
    @State private var pick: PhotosPickerItem?
    @State private var busy: String?
    @StateObject private var press = Press()
    @State private var error: String?

    private var qrLive: Bool { detail.order.status == "pending_payment" && left > 0 }

    var body: some View {
        VStack(spacing: 12) {
            if qrLive {
                HStack {
                    Text("QR หมดอายุใน").font(.kSubheadline).foregroundStyle(Theme.warn)
                    Spacer()
                    Text(String(format: "%02d:%02d", left / 60, left % 60)).font(.kTitle2.monospacedDigit().bold()).foregroundStyle(Theme.warn)
                }
                .padding(12)
                .background(Theme.warnBg, in: RoundedRectangle(cornerRadius: Theme.radius))
                Text("ยอดชำระ \(baht(detail.order.total))").font(.kTitle3.bold())
                ZStack {
                    if let svg { SVGView(svg: svg, holder: qrView) } else { ProgressView() }
                }
                .frame(width: 240, height: 240)
                .accessibilityLabel("QR พร้อมเพย์ ยอด \(baht(detail.order.total))")
                if svg != nil { SaveImageButton(title: "บันทึก QR") { await qrView.snapshot() } }
                if let name = detail.shop.promptpayName { Text("ชื่อบัญชี: \(name)").font(.kSubheadline) }
                if let hint = detail.promptpayHint { Text("พร้อมเพย์ \(hint)").font(.kFootnote).foregroundStyle(Theme.muted) }
                Text("แคปหน้าจอ QR แล้วสแกนจ่ายในแอปธนาคาร จากนั้นแนบสลิปที่นี่").font(.kFootnote).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
            } else {
                NoteBox(text: "QR หมดอายุแล้ว ถ้าโอนไปแล้วแนบสลิปได้เลย ระบบดูจากเวลาโอนบนสลิป", tone: .warn)
                NewQRButton(detail: detail, onDone: onDone)
            }
            PhotosPicker(selection: $pick, matching: .images) {
                PressLabel(title: "แนบสลิป", busyText: busy ?? "กำลังส่งสลิป…", phase: press.phase, icon: "paperclip")
                    .frame(maxWidth: .infinity, minHeight: 52)
            }
            .buttonStyle(.borderedProminent)
            .allowsHitTesting(busy == nil)
            if let busy { Text(busy).font(.kFootnote).foregroundStyle(Theme.muted) }
            ErrorBanner(message: error)
        }
        .frame(maxWidth: .infinity)
        .card()
        .task(id: qrLive) {
            // หมดอายุแล้วทิ้งรูปเดิม ขอ QR ใหม่จะได้โหลดรูปใหม่
            guard qrLive else { svg = nil; return }
            guard svg == nil else { return }
            if let (data, _) = try? await APIClient.shared.raw("/orders/\(detail.order.id)/qr.svg") { svg = String(data: data, encoding: .utf8) }
        }
        .slipAsk(detail.order.id, $pick)
        .onChange(of: pick) { _, item in
            guard let item else { return }
            Task { await upload(item) }
        }
    }

    private func upload(_ item: PhotosPickerItem) async {
        error = nil
        busy = "กำลังอ่านสลิป…"
        defer { busy = nil; pick = nil }
        do {
            _ = try await press.run { try await send(item) }
            onDone()
        } catch {
            self.error = error.localizedDescription
            Sounds.shared.play(.error)
        }
    }

    private func send(_ item: PhotosPickerItem) async throws {
        guard let raw = try await item.loadTransferable(type: Data.self) else { throw SlipReader.unreadable }
        try await SlipReader.send(raw, orderId: detail.order.id) { busy = "กำลังส่งสลิป…" }
    }
}

/// อ่าน QR บนสลิปด้วย Vision แล้วส่งให้ร้าน (ย่อรูปก่อนส่ง: ImageEncoder.slip)
enum SlipReader {
    static var unreadable: APIError { APIError(status: 0, message: "เปิดรูปไม่ได้", code: nil, needs: false) }

    @MainActor
    static func send(_ raw: Data, orderId: String, path: String? = nil, sending: () -> Void = {}) async throws {
        guard let image = UIImage(data: raw) else { throw unreadable }
        // ต้องอ่าน QR บนสลิปได้ (เซิร์ฟเวอร์ใช้ข้อมูล QR อ้างอิง)
        guard let qr = readQR(image) else {
            throw APIError(status: 0, message: "อ่าน QR บนสลิปไม่ได้ ใช้รูปสลิปเต็มที่บันทึกจากแอปธนาคาร (ไม่ครอป ไม่ถ่ายจากจอ)", code: nil, needs: false)
        }
        // อ่านตัวหนังสือบนสลิปในเครื่อง ให้เซิร์ฟเวอร์เทียบยอด ชื่อผู้รับ และเวลา (อ่านไม่ได้ = ส่งแค่รูป)
        let text = await readText(image)
        sending()
        try await APIClient.shared.uploadSlip(path: path ?? "/orders/\(orderId)/slip", image: ImageEncoder.slip(image), qr: qr, text: text)
    }

    /// ตัวหนังสือบนสลิปทีละบรรทัดจากบนลงล่าง · ข้อความแถวเดียวกัน (ป้ายซ้าย ค่าขวา) รวมเป็นบรรทัดเดียว
    static func readText(_ image: UIImage) async -> String? {
        guard let cg = image.cgImage else { return nil }
        return await Task.detached(priority: .userInitiated) {
            let request = VNRecognizeTextRequest()
            request.recognitionLevel = .accurate
            request.usesLanguageCorrection = false
            let known = (try? request.supportedRecognitionLanguages()) ?? []
            request.recognitionLanguages = ["th-TH", "en-US"].filter(known.contains)
            try? VNImageRequestHandler(cgImage: cg, options: [:]).perform([request])
            let words = (request.results ?? []).compactMap { r in r.topCandidates(1).first.map { (r.boundingBox, $0.string) } }.sorted { $0.0.midY > $1.0.midY }
            var rows: [[(CGRect, String)]] = []
            for w in words {
                if let first = rows.last?.first, abs(first.0.midY - w.0.midY) < min(first.0.height, w.0.height) / 2 { rows[rows.count - 1].append(w) } else { rows.append([w]) }
            }
            let text = rows.map { $0.sorted { $0.0.minX < $1.0.minX }.map(\.1).joined(separator: " ") }.joined(separator: "\n")
            return text.isEmpty ? nil : String(text.prefix(4000))
        }.value
    }

    static func readQR(_ image: UIImage) -> String? {
        guard let cg = image.cgImage else { return nil }
        let request = VNDetectBarcodesRequest()
        request.symbologies = [.qr]
        try? VNImageRequestHandler(cgImage: cg, options: [:]).perform([request])
        return request.results?.compactMap(\.payloadStringValue).first
    }
}

#if DEBUG
/// วาดสลิปตัวอย่างแล้วอ่านด้วย SlipReader.readText ไว้ตรวจว่าอ่านไทยได้จริงบนเครื่อง: -ktn.slipRead YES
struct SlipReadCheck: View {
    static let on = UserDefaults.standard.string(forKey: "ktn.slipRead") != nil
    @State private var text = "กำลังอ่าน"

    private static let sample: UIImage = {
        let rows: [(String, String, CGFloat)] = [
            ("ตัวอย่าง (ไม่ใช่สลิปจริง)", "", 34), ("โอนเงินสำเร็จ", "", 60), ("26 ธ.ค. 69  12:03 น.", "", 42), ("น.ส. มะลิ ท", "", 46), ("xxx-x-x4821-x", "", 38),
            ("นาย สมชาย ใ***", "", 46), ("เลขที่รายการ:", "016360120355APP08417", 38), ("จำนวน:", "179.00 บาท", 46), ("ค่าธรรมเนียม:", "0.00 บาท", 38),
        ]
        let size = CGSize(width: 1080, height: 1000)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        return UIGraphicsImageRenderer(size: size, format: format).image { c in
            UIColor(red: 0.89, green: 0.94, blue: 0.9, alpha: 1).setFill()
            c.fill(CGRect(origin: .zero, size: size))
            var y: CGFloat = 40
            for (l, r, n) in rows {
                let a: [NSAttributedString.Key: Any] = [.font: UIFont.systemFont(ofSize: n), .foregroundColor: UIColor(white: 0.2, alpha: 1)]
                (l as NSString).draw(at: CGPoint(x: 60, y: y), withAttributes: a)
                (r as NSString).draw(at: CGPoint(x: 1020 - (r as NSString).size(withAttributes: a).width, y: y), withAttributes: a)
                y += n * 2
            }
        }
    }()

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Image(uiImage: Self.sample).resizable().scaledToFit()
            Text(text).font(.system(size: 15, design: .monospaced))
        }
        .padding()
        .task { text = await SlipReader.readText(Self.sample) ?? "อ่านไม่ได้" }
    }
}
#endif

/// แสดง SVG (QR) ด้วย WKWebView
/// เก็บ WKWebView ที่แสดง QR อยู่ ไว้ถ่ายเป็นรูปตอนกดบันทึก
final class WebHolder {
    weak var view: WKWebView?
    @MainActor func snapshot() async -> UIImage? {
        guard let v = view else { return nil }
        return try? await v.takeSnapshot(configuration: nil)
    }
}

struct SVGView: UIViewRepresentable {
    let svg: String
    var holder: WebHolder? = nil
    func makeUIView(context: Context) -> WKWebView {
        let v = WKWebView()
        holder?.view = v
        v.isOpaque = false
        v.backgroundColor = .clear
        v.scrollView.isScrollEnabled = false
        return v
    }
    /// โหลดเฉพาะตอน QR เปลี่ยน: หน้านี้วาดใหม่ทุกวินาทีตามเวลานับถอยหลัง ถ้าโหลดซ้ำทุกครั้ง QR จะหายวูบหรือไม่ขึ้นเลย
    final class Loaded { var svg: String? }
    func makeCoordinator() -> Loaded { Loaded() }
    func updateUIView(_ view: WKWebView, context: Context) {
        guard context.coordinator.svg != svg else { return }
        context.coordinator.svg = svg
        let html = "<html><head><meta name='viewport' content='width=device-width,initial-scale=1'><style>html,body{margin:0;background:#fff}svg{width:100%;height:100%}</style></head><body>\(svg)</body></html>"
        view.loadHTMLString(html, baseURL: nil)
    }
}

// MARK: - จ่ายตรงกับร้าน (เป๋าตัง)

struct PayShopBlock: View {
    let orderId: String
    let total: Int
    let claimed: Bool
    let onDone: () -> Void
    @State private var image: UIImage?
    @StateObject private var press = Press()
    @State private var error: String?

    var body: some View {
        VStack(spacing: 12) {
            Text("จ่ายในแอปเป๋าตัง \(baht(total))").font(.kTitle3.bold())
            if let image {
                Image(uiImage: image).resizable().scaledToFit().frame(maxHeight: 260)
                SaveImageButton(title: "บันทึก QR") { image }
            } else {
                ProgressView().frame(height: 120)
            }
            Text("สแกน QR ถุงเงินของร้านในแอปเป๋าตัง (ใช้สิทธิรัฐได้) แล้วกดปุ่มด้านล่าง ร้านจะเช็กยอดก่อนเริ่มทำ")
                .font(.kFootnote).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
            Button {
                Task {
                    do {
                        guard try await press.run({ try await APIClient.shared.post("/orders/\(orderId)/paid-at-shop", as: EmptyResponse.self) }) != nil else { return }
                        onDone()
                    } catch { self.error = error.localizedDescription }
                }
            } label: {
                PressLabel(title: "จ่ายในเป๋าตังแล้ว", busyText: "กำลังแจ้งร้าน…", phase: press.phase)
            }
            .buttonStyle(PrimaryButtonStyle())
            .disabled(claimed)
            ErrorBanner(message: error)
        }
        .card()
        .task {
            if let (data, _) = try? await APIClient.shared.raw("/orders/\(orderId)/payshop-qr") { image = UIImage(data: data) }
        }
    }
}

// MARK: - ยกเลิก

struct CancelOrderView: View {
    let orderId: String
    let onDone: () -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var reason = ""
    @State private var busy = false
    @State private var error: String?
    private let reasons = ["สั่งผิด", "เปลี่ยนใจ", "รอนานเกินไป", "จ่ายเงินไม่ได้"]

    var body: some View {
        NavigationStack {
            Form {
                Section("เหตุผล (ไม่บังคับ)") {
                    ForEach(reasons, id: \.self) { r in
                        Button { reason = r } label: {
                            HStack { Text(r).foregroundStyle(Theme.ink); Spacer(); if reason == r { Image(systemName: "checkmark") } }
                        }
                    }
                    TextField("อื่น ๆ", text: $reason)
                }
                if let error { Section { ErrorBanner(message: error) } }
            }
            .navigationTitle("ยกเลิกออเดอร์")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("ยกเลิกออเดอร์", role: .destructive) {
                        Task {
                            busy = true
                            defer { busy = false }
                            do {
                                let _: EmptyResponse = try await APIClient.shared.post("/orders/\(orderId)/cancel", json: ["reason": reason.isEmpty ? nil : reason])
                                onDone()
                                dismiss()
                            } catch { self.error = error.localizedDescription }
                        }
                    }
                    .disabled(busy)
                }
            }
        }
        .presentationDetents([.medium])
        .solidSheet()
    }
}

// MARK: - รีวิว

struct ReviewBlock: View {
    let orderId: String
    @State private var rating = 0
    @State private var tags: Set<ReviewTag> = []
    @State private var text = ""
    @State private var sent = false
    @State private var error: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(sent ? "ขอบคุณสำหรับรีวิว" : "ให้คะแนนร้านนี้").font(.kHeadline)
            StarPicker(rating: $rating, enabled: !sent)
            if sent { ReviewTagLine(tags: tags.codes) }
            if !sent {
                ReviewTagPicker(tags: $tags)
                TextField("เล่าให้ร้านฟังหน่อย (ไม่บังคับ)", text: $text, axis: .vertical).lineLimit(2...4)
                Button("ส่งรีวิว") {
                    Task {
                        do {
                            let _: EmptyResponse = try await APIClient.shared.post("/orders/\(orderId)/review", json: ["rating": rating, "body": text, "tags": tags.codes])
                            sent = true
                        } catch { self.error = error.localizedDescription }
                    }
                }
                .disabled(rating == 0)
            }
            ErrorBanner(message: error)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .card()
        .task {
            struct Existing: Decodable { struct R: Decodable { let rating: Int; let body: String?; let tags: [String]? }; let review: R? }
            if let r = try? await APIClient.shared.get("/orders/\(orderId)/review", as: Existing.self).review {
                rating = r.rating
                text = r.body ?? ""
                tags = Set((r.tags ?? []).compactMap(ReviewTag.init))
                sent = true
            }
        }
    }
}
