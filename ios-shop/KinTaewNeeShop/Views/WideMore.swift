import SwiftUI
import UniformTypeIdentifiers

// เพิ่มเติมบนจอกว้าง: รายการซ้ายบอกตัวเลขของแต่ละเรื่อง งานที่ต้องทำขึ้นก่อน · คืนเงินทีละใบ · บัญชี
// แบบ: S2-More

/// ตัวเลขข้างชื่อในรายการ · เรื่องที่ต้องทำโหลดทุกครั้งที่เปิด ที่เหลือไม่เกินทุก 5 นาที
@MainActor
final class MoreDesk: ObservableObject {
    @Published private(set) var refunds: [ShopRefund] = []
    @Published private(set) var problems: [ProblemsResponse.Problem] = []
    @Published private(set) var promos: Int?
    @Published private(set) var codes: Int?
    @Published private(set) var tokens: Int?
    @Published private(set) var rating: Double?
    @Published private(set) var staff: Int?
    /// หน้าที่เปิดไว้ให้ตอนยังไม่ได้เลือก: เรื่องคืนเงินที่ค้างใบแรก (เลือกครั้งเดียวต่อการเปิดแท็บ หน้าจะได้ไม่เปลี่ยนเอง)
    @Published private(set) var first: Route?
    private var slowAt = Date.distantPast

    private func get<T: Decodable>(_ path: String, _: T.Type) async -> T? { try? await APIClient.shared.get(path) }

    func load(pick: Bool = false) async {
        async let r = get("/shop/refunds", RefundsResponse.self)
        async let p = get("/shop/problems", ProblemsResponse.self)
        if let r = await r { refunds = r.refunds.filter { $0.status == "awaiting_transfer" }.sorted { ($0.deadlineAt ?? .max) < ($1.deadlineAt ?? .max) } }
        if let p = await p { problems = p.problems.filter { $0.status == "open" && $0.shopRepliedAt == nil }.sorted { $0.createdAt < $1.createdAt } }
        if pick { first = refunds.first.map { .refund($0.id) } }
        guard Date().timeIntervalSince(slowAt) > 300 else { return }
        slowAt = Date()
        async let a = get("/shop/promotions", PromosResponse.self)
        async let b = get("/shop/discount-codes", CodesResponse.self)
        async let c = get("/shop/tokens", TokensResponse.self)
        async let d = get("/shop/reviews", ReviewsResponse.self)
        async let e = get("/shop/staff", StaffResponse.self)
        if let a = await a { promos = a.promotions.filter { $0.active && ($0.endsAt ?? .max) > nowSec }.count }
        if let b = await b { codes = b.codes.filter { $0.active && !$0.expired && $0.adminSuspendedAt == nil }.count }
        if let c = await c { tokens = c.balance }
        if let d = await d { rating = d.rating }
        if let e = await e { staff = e.staff.count + 1 }
    }
}

/// เหลือ 5 ชม. 20 นาที · เลยกำหนด
func timeLeft(_ until: Int?, _ now: Int) -> String {
    guard let until else { return "" }
    let s = until - now
    if s <= 0 { return "เลยกำหนด" }
    let m = (s + 59) / 60
    return m >= 60 ? "\(m / 60) ชม." + (m % 60 > 0 ? " \(m % 60) นาที" : "") : "\(m) นาที"
}

struct WideMore: View {
    @ObservedObject var desk: MoreDesk
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var store: ShopStore
    @Environment(\.paneList) private var pane

    var body: some View {
        TimelineView(.periodic(from: .now, by: 30)) { ctx in
            let now = Int(ctx.date.timeIntervalSince1970)
            ScrollView(showsIndicators: false) {
                VStack(alignment: .leading, spacing: 0) {
                    if store.isOwner { owner(now) } else { staff }
                }
                .padding(.horizontal, 10).padding(.top, 10).padding(.bottom, 32)
            }
        }
        .background(Theme.surface)
        .navigationTitle("เพิ่มเติม")
        .refreshable { await load() }
        .task { await load(pick: true) }
        .onChange(of: store.refundsPending) { _, _ in if store.isOwner { Task { await desk.load() } } }
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
    }

    private func load(pick: Bool = false) async {
        async let a: () = session.refreshUnread()
        if store.isOwner {
            async let b: () = store.loadBadges()
            await desk.load(pick: pick)
            await b
        }
        await a
    }

    @ViewBuilder
    private func owner(_ now: Int) -> some View {
        if !desk.refunds.isEmpty || !desk.problems.isEmpty {
            head("ต้องทำ")
            ForEach(desk.refunds) { r in row(.refund(r.id), "คืนเงิน #\(r.code)", timeLeft(r.deadlineAt, now), hot: true) }
            if let p = desk.problems.first {
                row(.problems, desk.problems.count == 1 ? "ปัญหา #\(p.code)" : "ลูกค้าแจ้งปัญหา \(desk.problems.count)", timeLeft(p.createdAt + 86400, now), hot: p.createdAt + 86400 - now < 3 * 3600)
            }
        }
        head("การขาย")
        row(.report, "รายงานยอดขาย", store.stats.map { baht($0.salesToday ?? 0) })
        row(.promos, "ส่งเสริมการขาย", desk.promos.map(num))
        row(.codes, "โค้ดส่วนลด", desk.codes.map(num))
        row(.tokens, "Token และโฆษณา", desk.tokens.map(num))
        row(.payback, "ยอดโอนคืนจากแอป", "11:00")
        row(.refunds, "คืนเงินลูกค้าทั้งหมด")
        head("ร้าน")
        row(.reviews, "รีวิว", desk.rating.map { String(format: "%.1f", $0) })
        if desk.problems.isEmpty { row(.problems, "ลูกค้าแจ้งปัญหา") }
        row(.settings, "ตั้งค่าร้าน")
        row(.holidays, "วันหยุดร้าน")
        row(.staff, "พนักงาน", desk.staff.map { "\($0) คน" })
        row(.tables, "พิมพ์ QR โต๊ะ")
        row(.poster, "โปสเตอร์และ QR ร้าน")
        row(.ready, "เช็กก่อนเปิดร้าน")
        row(.practice, "ซ้อมรับออเดอร์")
        row(.blocked, "ลูกค้าที่บล็อก")
        row(.support, "แชทกับแอดมิน", store.supportUnread > 0 ? "\(store.supportUnread) ใหม่" : nil, hot: store.supportUnread > 0)
        row(.account, "บัญชี เสียง และหน้าจอ")
    }

    @ViewBuilder
    private var staff: some View {
        head(store.shop?.name ?? "ร้าน")
        row(.account, "บัญชี เสียง และหน้าจอ")
    }

    private func head(_ s: String) -> some View {
        Text(s).font(.b(13, .bold)).foregroundStyle(Theme.muted).padding(.horizontal, 12).padding(.top, 6).accessibilityAddTraits(.isHeader)
    }

    private func row(_ route: Route, _ title: String, _ value: String? = nil, hot: Bool = false) -> some View {
        let on = pane?.selected == route
        return RouteLink(route: route, ring: false) {
            HStack(spacing: 10) {
                Text(title).font(.b(15, on ? .bold : .medium)).foregroundStyle(Theme.ink).multilineTextAlignment(.leading)
                Spacer(minLength: 4)
                if let value { Text(value).font(.b(13, hot ? .bold : .regular)).foregroundStyle(hot ? Theme.brandDark : Theme.muted).lineLimit(1).fixedSize() }
            }
            .padding(.horizontal, 12).padding(.vertical, 4)
            .frame(maxWidth: .infinity, minHeight: 48)
            .background(on ? Theme.brandTint : .clear, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(RowButtonStyle())
    }
}

/// บัญชี เสียง และหน้าจอ
struct AccountPage: View {
    @EnvironmentObject private var store: ShopStore
    var body: some View {
        Page(title: "บัญชีและเสียง") {
            if store.role == .front || store.role == .delivery { DutyCard() }
            if !store.isOwner { LeaveCard() }
            SoundCard()
            AccountCard()
        }
    }
}

// MARK: - คืนเงินทีละใบ

struct RefundRoute: View {
    let id: String
    @StateObject private var refunds = Loader<RefundsResponse>("/shop/refunds")
    @EnvironmentObject private var store: ShopStore
    @EnvironmentObject private var router: Router
    @Environment(\.screen) private var screen
    @State private var slip: UIImage?
    @State private var sending = false
    @State private var showNumber = false
    @State private var dropping = false

    private var refund: ShopRefund? { refunds.data?.refunds.first { $0.id == id } }

    var body: some View {
        Group {
            if let r = refund {
                let order = store.orders?.first { $0.id == r.orderId }
                if screen.pane >= 700 {
                    HStack(spacing: Screen.gap) {
                        pay(r, order).panel()
                        ScrollView { summary(r, order).padding(.horizontal, 16).padding(.top, 16).padding(.bottom, 32) }.panel().frame(width: 340)
                    }
                } else {
                    // ช่องเดียว: โอนก่อน แล้วค่อยเป็นรายละเอียดออเดอร์
                    ScrollView {
                        VStack(spacing: 0) {
                            pay(r, order).frame(minHeight: 620)
                            Rectangle().fill(Theme.line).frame(height: 1).padding(.horizontal, 22)
                            summary(r, order).padding(22)
                        }
                    }
                    .panel()
                }
            } else if refunds.data != nil {
                EmptyNote(text: "รายการนี้จบแล้ว").frame(maxHeight: .infinity).panel()
            } else {
                LoadingOrError(error: refunds.error) { await refunds.load() }.frame(maxHeight: .infinity).panel()
            }
        }
        .foregroundStyle(Theme.ink)
        .background(Theme.bgSoft)
        .toolbar(screen.wide ? .hidden : .automatic, for: .navigationBar)
        .navigationTitle("คืนเงินลูกค้า")
        .navigationBarTitleDisplayMode(.inline)
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        .task {
            if store.orders == nil { await store.loadOrders() }
            await refunds.load()
        }
    }

    private func name(_ o: ShopOrder?) -> String { o?.customer ?? "ลูกค้า" }

    private func pay(_ r: ShopRefund, _ o: ShopOrder?) -> some View {
        let due = r.status == "awaiting_transfer"
        return VStack(alignment: .leading, spacing: 16) {
            HStack(alignment: .top, spacing: 8) {
                VStack(alignment: .leading, spacing: 0) {
                    Text(due ? "โอนคืนให้\(name(o))" : "คืนเงินให้\(name(o))").font(.b(15)).foregroundStyle(Theme.muted)
                    Text(baht(r.amount)).font(.b(64, .bold)).lineLimit(1).minimumScaleFactor(0.5)
                }
                Spacer(minLength: 0)
                if due, r.deadlineAt != nil {
                    VStack(alignment: .trailing, spacing: 0) {
                        Text("เหลือเวลา").font(.b(15)).foregroundStyle(Theme.muted)
                        TimelineView(.periodic(from: .now, by: 30)) { ctx in Text(timeLeft(r.deadlineAt, Int(ctx.date.timeIntervalSince1970))).font(.b(24, .bold)).foregroundStyle(Theme.brandDark) }
                    }
                }
            }
            if due { transfer(r) } else { state(r) }
        }
        .padding(.horizontal, 22).padding(.top, 22).padding(.bottom, 32)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    @ViewBuilder
    private func transfer(_ r: ShopRefund) -> some View {
        let no = r.accountNo ?? "-"
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 0) {
                Button { showNumber.toggle() } label: {
                    HStack(spacing: 8) {
                        Text((r.channel == "bank" ? "บัญชี \(r.bank ?? "")" : "พร้อมเพย์") + (showNumber ? " \(no)" : "ลงท้าย \(no.suffix(4))")).font(.b(18, .bold)).multilineTextAlignment(.leading)
                        Image(systemName: showNumber ? "eye.slash" : "eye").font(.system(size: 14, weight: .semibold)).foregroundStyle(Theme.muted)
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(RowButtonStyle())
                .accessibilityHint(showNumber ? "แตะเพื่อซ่อนเลข" : "แตะเพื่อดูเลขเต็ม")
                Text(r.accountName ?? "").font(.b(14)).foregroundStyle(Theme.muted)
            }
            .privacySensitive()
            Spacer(minLength: 0)
            Button {
                UIPasteboard.general.string = r.accountNo ?? ""
                Toast.show("คัดลอกแล้ว")
            } label: { Text("คัดลอกเลข").font(.b(15, .semibold)).foregroundStyle(.white).padding(.horizontal, 16).frame(height: 46).background(Theme.ink, in: Capsule()).fixedSize() }
                .buttonStyle(RowButtonStyle())
        }
        .padding(.horizontal, 16).padding(.vertical, 14)
        .background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        step(1, "โอนคืนในแอปธนาคาร \(baht(r.amount))")
        step(2, "แนบสลิปที่ช่องนี้")
        PickImageButton { slip = $0 } label: {
            ZStack {
                if let slip {
                    Image(uiImage: slip).resizable().scaledToFit().padding(12)
                        .overlay(alignment: .bottom) { Text("เปลี่ยนรูป").font(.b(14, .semibold)).padding(.horizontal, 16).frame(height: 40).background(.white, in: Capsule()).overlay(Capsule().stroke(Theme.line)).padding(16) }
                } else {
                    VStack(spacing: 6) {
                        Text("แตะเพื่อเลือกสลิปโอนคืน").font(.b(20, .bold))
                        Text("ลากรูปมาวางก็ได้").font(.b(14)).foregroundStyle(Theme.muted)
                    }
                }
            }
            .foregroundStyle(Theme.ink)
            .frame(maxWidth: .infinity, minHeight: 180, maxHeight: .infinity)
            .background(dropping ? Theme.brandTint : Theme.bgSoft, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).strokeBorder(dropping ? Theme.brand : Color(hex: 0xC9C9CE), style: StrokeStyle(lineWidth: 2, dash: [8, 6])))
            .contentShape(Rectangle())
        }
        .onDrop(of: [.image], isTargeted: $dropping, perform: drop)
        ErrorBanner(message: refunds.error)
        Button(sending ? "กำลังส่ง…" : "ส่งให้ลูกค้ายืนยัน") { send(r) }
            .buttonStyle(BoardButtonStyle(height: 52, size: 16))
            .disabled(slip == nil || sending)
    }

    private func step(_ n: Int, _ s: String) -> some View {
        HStack(spacing: 10) {
            Text("\(n)").font(.b(13, .bold)).frame(width: 24, height: 24).background(Theme.fill, in: Circle())
            Text(s).font(.b(14, .semibold))
        }
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder
    private func state(_ r: ShopRefund) -> some View {
        switch r.status {
        case "awaiting_info": NoteBox(text: "รอลูกค้าส่งบัญชีรับเงินคืน ได้แล้วจะขึ้นให้โอนที่นี่", tone: .warn)
        case "sent": NoteBox(text: "ส่งสลิปแล้ว รอลูกค้ายืนยันว่าได้รับเงิน" + r.bankNote, tone: .warn)
        case "done": NoteBox(text: "คืนเงินแล้ว ลูกค้ายืนยันแล้ว", tone: .ok)
        default:
            NoteBox(text: "ลูกค้าแจ้งว่ายังไม่ได้รับเงิน แอดมินกำลังตรวจ", tone: .bad)
            DisputeCard(refund: r)
        }
    }

    // MARK: ออเดอร์และสิ่งที่เกิดขึ้น

    private func summary(_ r: ShopRefund, _ o: ShopOrder?) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text("ออเดอร์ #\(r.code)").font(.b(18, .bold))
                Spacer()
                Button { router.openChat(r.orderId) } label: {
                    Label("แชท", systemImage: "bubble.left").font(.b(14, .semibold)).padding(.horizontal, 14).frame(height: 44).overlay(Capsule().stroke(Theme.line)).contentShape(Capsule())
                }
                .buttonStyle(RowButtonStyle())
            }
            if let o {
                ForEach(Array(o.items.enumerated()), id: \.offset) { _, i in
                    HStack(alignment: .top, spacing: 8) {
                        Text("\(i.qty)×").font(.b(16, .bold)).foregroundStyle(Theme.brandDark).frame(minWidth: 26, alignment: .leading)
                        VStack(alignment: .leading, spacing: 0) {
                            Text(i.name).font(.b(16, .semibold))
                            if let x = i.optionsText, !x.isEmpty { Text(x).font(.b(13)).foregroundStyle(Theme.muted) }
                        }
                        Spacer(minLength: 0)
                    }
                }
                rule
                let off = (o.discount ?? 0) + (o.promoDiscount ?? 0)
                if let f = o.deliveryFee, f > 0 { line("ค่าส่ง", baht(f)) }
                if off > 0 { line("ส่วนลด", "−" + baht(off)) }
                HStack {
                    Text("ลูกค้าจ่ายมา").font(.b(16, .bold))
                    Spacer()
                    Text(baht(o.total)).font(.b(20, .bold))
                }
            }
            rule
            Text("ที่เกิดขึ้น").font(.b(14, .bold)).foregroundStyle(Theme.muted)
            if let o { event(BKK.time(o.paidAt ?? o.slipUploadedAt ?? o.createdAt), "\(o.customer)สั่งและจ่ายแล้ว") }
            event("", o?.status == "rejected" ? "ร้านยกเลิก" : "ต้องคืนเงิน", r.reason)
            switch r.status {
            case "awaiting_info": event("ตอนนี้", "รอ\(name(o))ส่งบัญชีรับเงินคืน", now: true)
            case "awaiting_transfer":
                event("", "\(name(o))ส่งบัญชีรับเงินคืนแล้ว")
                event("ตอนนี้", "รอร้านโอนคืน", "ลูกค้าเห็นเวลานับถอยหลังเหมือนกัน", now: true)
                event("ถัดไป", "\(name(o))ยืนยัน", "ระบบลบเลขบัญชีให้")
            case "sent":
                event("", "ร้านโอนคืนและส่งสลิปแล้ว")
                event("ตอนนี้", "รอ\(name(o))ยืนยัน", "ยืนยันแล้วระบบลบเลขบัญชีให้", now: true)
            case "done": event("", "\(name(o))ได้รับเงินคืนแล้ว")
            default: event("ตอนนี้", "แอดมินกำลังตรวจ", now: true)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var rule: some View { Rectangle().fill(Theme.line).frame(height: 1) }

    private func line(_ k: String, _ v: String) -> some View {
        HStack {
            Text(k).font(.b(14)).foregroundStyle(Theme.muted)
            Spacer()
            Text(v).font(.b(14, .medium))
        }
    }

    private func event(_ at: String, _ title: String, _ sub: String? = nil, now: Bool = false) -> some View {
        HStack(alignment: .top, spacing: 10) {
            Text(at).font(.b(14, .semibold)).foregroundStyle(Theme.muted).frame(width: 46, alignment: .leading)
            Circle().fill(now ? Theme.brand : Color(hex: 0xC9C9CE)).frame(width: 12, height: 12).padding(.top, 6)
            VStack(alignment: .leading, spacing: 0) {
                Text(title).font(.b(15, .semibold))
                if let sub, !sub.isEmpty { Text(sub).font(.b(13)).foregroundStyle(Theme.muted) }
            }
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .combine)
    }

    // MARK: ส่งสลิป

    private func drop(_ items: [NSItemProvider]) -> Bool {
        guard let p = items.first(where: { $0.hasItemConformingToTypeIdentifier(UTType.image.identifier) }) else { return false }
        p.loadDataRepresentation(forTypeIdentifier: UTType.image.identifier) { data, _ in
            let image = data.flatMap(UIImage.init(data:))
            Task { @MainActor in if let image { slip = image } else { Toast.show("เปิดรูปนี้ไม่ได้ ลองรูปอื่น") } }
        }
        return true
    }

    private func send(_ r: ShopRefund) {
        guard let img = slip else { return }
        sending = true
        Task {
            let file = await Task.detached(priority: .userInitiated) { ImageEncoder.slip(img) }.value
            if await refunds.run({ try await APIClient.shared.upload("/shop/refunds/\(r.id)/slip", file: file, as: EmptyResponse.self) }) {
                Haptic.success()
                Toast.show("ส่งสลิปแล้ว รอลูกค้ายืนยัน")
                slip = nil
                await store.loadBadges()
            }
            sending = false
        }
    }
}
