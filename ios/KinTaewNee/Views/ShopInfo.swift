import SwiftUI

// รีวิวและรายละเอียดร้านบนมือถือ (เหมือนเว็บ phone/ShopReviews.tsx และ pages/ShopInfoPage.tsx)

/// รีวิวของร้าน 1 ร้าน: แผ่นรีวิวกับหน้ารายละเอียดใช้ตัวเดียวกัน ป้ายที่เลือกและรีวิวที่โหลดแล้วจึงไม่หายตอนลากแผ่นขึ้นเป็นหน้า
@MainActor
final class ShopReviews: ObservableObject {
    private static var open: [String: ShopReviews] = [:]
    static func of(_ shopId: String) -> ShopReviews {
        if let r = open[shopId] { return r }
        let r = ShopReviews(shopId)
        open[shopId] = r
        return r
    }

    let shopId: String
    @Published private(set) var data: ReviewsResponse?
    @Published private(set) var error: String?
    @Published var tag: String? { didSet { if tag != oldValue { data = APIClient.shared.last(path) ?? data } } }

    private init(_ shopId: String) { self.shopId = shopId }

    private var path: String { "/shops/\(shopId)/reviews" + (tag.map { "?tag=\($0)" } ?? "") }

    func load() async {
        let asked = tag
        do {
            let next: ReviewsResponse = try await APIClient.shared.fetch(path)
            guard asked == tag else { return }
            data = next
            error = nil
        } catch {
            if asked == tag, !Task.isCancelled { self.error = error.localizedDescription }
        }
    }
}

/// วันที่ของรีวิว: เดือนนี้บอกวันที่ นอกนั้นบอกว่ากี่วัน กี่เดือน กี่ปีที่แล้ว (คู่กับ shared/ago.ts)
enum ReviewDate {
    private static var calendar: Calendar = {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = TimeZone(identifier: "Asia/Bangkok") ?? .current
        return c
    }()

    static func text(_ sec: Int, now: Date = Date()) -> String {
        let date = Date(timeIntervalSince1970: TimeInterval(sec))
        let a = calendar.startOfDay(for: date), b = calendar.startOfDay(for: now)
        if calendar.isDate(a, equalTo: b, toGranularity: .month) {
            let f = DateFormatter()
            f.locale = ShopTime.th
            f.timeZone = calendar.timeZone
            f.dateFormat = "d MMM"
            return f.string(from: date)
        }
        let months = calendar.dateComponents([.month], from: a, to: b).month ?? 0
        if months >= 12 { return "\(months / 12) ปีที่แล้ว" }
        if months >= 1 { return "\(months) เดือนที่แล้ว" }
        return "\(max(1, calendar.dateComponents([.day], from: a, to: b).day ?? 1)) วันที่แล้ว"
    }
}

/// สรุปดาว ป้ายกรอง และรายการรีวิว
struct ReviewBoard: View {
    @ObservedObject var reviews: ShopReviews
    let rating: Double?
    let count: Int

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            if count == 0 {
                Text("ร้านนี้ยังไม่มีรีวิว").font(.kSubheadline).foregroundStyle(Theme.muted)
            } else if let d = reviews.data {
                if let s = d.summary { totals(s); chips(s) }
                VStack(spacing: 0) {
                    ForEach(Array(d.reviews.enumerated()), id: \.offset) { _, r in
                        RowLine()
                        row(r).padding(.vertical, 14)
                    }
                }
            } else if let e = reviews.error {
                LoadError(message: e) { await reviews.load() }
            } else {
                ProgressView().frame(maxWidth: .infinity).padding(.vertical, 40)
            }
        }
        .task(id: reviews.tag) { if count > 0 { await reviews.load() } }
    }

    private func totals(_ s: ReviewsResponse.Summary) -> some View {
        let all = max(1, s.stars.reduce(0, +))
        return HStack(spacing: 18) {
            VStack(spacing: 0) {
                Text(rating.map { String(format: "%.1f", $0) } ?? "–").font(.noto(36, .largeTitle, .bold)).foregroundStyle(Theme.ink)
                Text("\(count) รีวิว").font(.kFootnote).foregroundStyle(Theme.muted)
            }
            .fixedSize()
            VStack(spacing: 5) {
                ForEach([5, 4, 3, 2, 1], id: \.self) { n in
                    let k = s.stars.indices.contains(n - 1) ? s.stars[n - 1] : 0
                    HStack(spacing: 8) {
                        Text("\(n)").frame(minWidth: 10)
                        GeometryReader { g in
                            Capsule().fill(Theme.fill)
                                .overlay(alignment: .leading) { Capsule().fill(Color(hex: 0xF59E0B)).frame(width: g.size.width * CGFloat(k) / CGFloat(all)) }
                        }
                        .frame(height: 6)
                        Text("\(k)").frame(minWidth: 14, alignment: .trailing)
                    }
                    .font(.kCaption).monospacedDigit().foregroundStyle(Theme.muted)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel("\(n) ดาว \(k) รีวิว")
                }
            }
        }
    }

    @ViewBuilder private func chips(_ s: ReviewsResponse.Summary) -> some View {
        let tags = ReviewTag.allCases.filter { (s.tags[$0.rawValue] ?? 0) > 0 }
        if !tags.isEmpty {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    NoteChip(title: "ทั้งหมด", on: reviews.tag == nil) { reviews.tag = nil }
                    ForEach(tags, id: \.self) { t in
                        NoteChip(title: "\(t.title) \(s.tags[t.rawValue] ?? 0)", on: reviews.tag == t.rawValue) { reviews.tag = reviews.tag == t.rawValue ? nil : t.rawValue }
                    }
                }
                .padding(.vertical, 1)
            }
        }
    }

    private func row(_ r: Review) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                StarsView(value: Double(r.rating))
                Spacer()
                Text("\(r.name) · \(ReviewDate.text(r.createdAt))").font(.kFootnote).foregroundStyle(Theme.muted)
            }
            ReviewTagLine(tags: r.tags)
            if let m = r.menu {
                Text((r.menuMore ?? 0) > 0 ? "\(m) และอีก \(r.menuMore ?? 0) เมนู" : m).font(.kFootnote).foregroundStyle(Theme.muted)
            }
            if let b = r.body, !b.isEmpty { Text(b).font(.kCallout).foregroundStyle(Theme.ink) }
            if let t = r.reply, !t.isEmpty { answer("ร้านตอบ: \(t)") }
            if let t = r.teamReply, !t.isEmpty { answer("ทีมงานกินแถวนี้ตอบ: \(t)") }
            if let id = r.id { ReviewReport(id: id, hasReply: !(r.reply ?? "").isEmpty) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func answer(_ text: String) -> some View {
        Text(text).font(.kSubheadline).foregroundStyle(Theme.ink)
            .padding(.horizontal, 12).padding(.vertical, 8)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
    }
}

/// แผ่นรีวิว: ลากขึ้นสุด = กลายเป็นหน้ารายละเอียดร้าน · ปล่อยก่อนถึง = เด้งกลับ · ลากลงหรือกด X = ปิด
/// ขยายตามนิ้วจนเต็มจอ (ระบบทำให้) → หัวข้อค่อย ๆ เปลี่ยน → หน้ารายละเอียดเปิดรออยู่ข้างหลังตรงช่วงรีวิวเดียวกัน → แผ่นจางออก
/// เดิมแผ่นเลื่อนลงพร้อมกับหน้าใหม่เลื่อนเข้าจากข้าง แล้วกระโดดไปช่วงรีวิว เป็นสามการเคลื่อนไหวคนละทิศ
struct ShopReviewsSheet: View {
    let shopId: String
    let rating: Double?
    let count: Int
    let onFull: () -> Void
    @Environment(\.dismiss) private var dismiss
    private static let half = PresentationDetent.fraction(0.86)
    @State private var size = ShopReviewsSheet.half
    @Environment(\.accessibilityReduceMotion) private var reduce
    /// กำลังกลายเป็นหน้ารายละเอียด
    @State private var turning = false
    @State private var faded = false

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Text("รีวิว").font(.noto(22, .title2, .bold)).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader).opacity(turning ? 0 : 1)
                Spacer()
                Button { dismiss() } label: { RoundIcon(name: "xmark", glyph: 15, fill: Theme.fill) }
                    .buttonStyle(PressDown())
                    .accessibilityLabel("ปิด")
                    .opacity(turning ? 0 : 1)
            }
            .overlay { Text("รายละเอียดร้าน").font(.noto(17, .headline, .semibold)).foregroundStyle(Theme.ink).opacity(turning ? 1 : 0).accessibilityHidden(true) }
            .padding(.horizontal, 16).padding(.top, 20).padding(.bottom, 8)
            ScrollView {
                ReviewBoard(reviews: .of(shopId), rating: rating, count: count).padding(.horizontal, 16).padding(.bottom, 24)
            }
        }
        .background(Theme.surface.ignoresSafeArea())
        .opacity(faded ? 0 : 1)
        .allowsHitTesting(!turning)
        .presentationDetents([Self.half, .large], selection: $size)
        // ไม่มีเงาทับหน้าที่รออยู่ข้างหลังตอนแผ่นจางออก
        .presentationBackgroundInteraction(turning ? .enabled(upThrough: .large) : .automatic)
        .presentationDragIndicator(.visible)
        .presentationCornerRadius(26)
        .presentationBackground(.clear)
        .accessibilityAction(named: "เปิดหน้ารายละเอียดร้าน") { full() }
        .onChange(of: size) { _, now in if now == .large { full() } }
    }

    private func full() {
        guard !turning else { return }
        var still = Transaction()
        still.disablesAnimations = true
        if reduce {
            withTransaction(still) { onFull(); dismiss() }
            return
        }
        withAnimation(.easeInOut(duration: 0.25)) { turning = true }
        withTransaction(still) { onFull() }
        Task {
            // รอแผ่นเข้าที่ และหน้าข้างหลังเลื่อนไปช่วงรีวิวแล้ว
            try? await Task.sleep(nanoseconds: 380_000_000)
            withAnimation(.easeInOut(duration: 0.22)) { faded = true }
            try? await Task.sleep(nanoseconds: 240_000_000)
            withTransaction(still) { dismiss() }
        }
    }
}

/// รายละเอียดร้าน: เวลาเปิด วิธีรับ ค่าส่ง ที่ตั้ง เมนูแนะนำ รีวิว
struct ShopInfoView: View {
    let shopId: String
    /// เปิดตรงช่วงรีวิว (มาจากการลากแผ่นรีวิวขึ้นสุด)
    var atReviews = false
    /// แตะเมนูที่มีตัวเลือก: กลับไปหน้าร้านแล้วเปิดเมนูนั้น
    let onPick: (MenuItem) -> Void
    @EnvironmentObject private var cart: CartStore
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var loc: LocationProvider
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    @ObservedObject private var reviews: ShopReviews
    @State private var data: ShopDetail?
    @State private var error: String?
    @State private var note: String?
    @State private var confirmBlock = false
    @State private var tall: CGFloat = 0

    init(shopId: String, atReviews: Bool = false, onPick: @escaping (MenuItem) -> Void) {
        self.shopId = shopId
        self.atReviews = atReviews
        self.onPick = onPick
        _reviews = ObservedObject(wrappedValue: ShopReviews.of(shopId))
        _data = State(initialValue: APIClient.shared.last("/shops/\(shopId)"))
    }

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                if let data { cards(data) } else if let error { LoadError(message: error) { await load() } } else { ProgressView().padding(.vertical, 80).frame(maxWidth: .infinity) }
            }
            .task(id: reviews.data != nil) {
                guard atReviews else { return }
                // เมนูแนะนำมาทีหลังแล้วดันช่วงรีวิวลง จึงเลื่อนซ้ำเมื่อข้อมูลมา
                try? await Task.sleep(nanoseconds: 60_000_000)
                proxy.scrollTo("reviews", anchor: .top)
            }
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { tall = $0 }
        }
        .background(Theme.bgSoft)
        .phoneBar("รายละเอียดร้าน")
        .toolbar(.visible, for: .navigationBar)
        .toolbar(.hidden, for: .tabBar)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                ShareLink(item: Config.siteOrigin.appendingPathComponent("s/\(shopId)")) { Image(systemName: "square.and.arrow.up").foregroundStyle(Theme.ink) }
                    .accessibilityLabel("แชร์ร้าน")
            }
        }
        .toast($note)
        .task { await load() }
        .confirmationDialog("บล็อกร้านนี้?", isPresented: $confirmBlock, titleVisibility: .visible) {
            Button("บล็อกร้านนี้", role: .destructive) {
                Task {
                    do { try await Safety.block(shopId: shopId); dismiss() } catch { note = error.localizedDescription }
                }
            }
        } message: {
            Text("ร้านจะไม่แสดงในหน้าแรกกับการสุ่ม ส่งข้อความหาคุณไม่ได้ และข้อความเดิมจากร้านจะถูกซ่อน เลิกบล็อกได้ที่ บัญชี")
        }
    }

    private func load() async {
        do {
            let next: ShopDetail = try await APIClient.shared.fetch("/shops/\(shopId)")
            if data != next { data = next }
            error = nil
        } catch { self.error = error.localizedDescription }
    }

    private func cards(_ d: ShopDetail) -> some View {
        let shop = d.shop
        return VStack(spacing: 12) {
            about(shop)
            if let lat = shop.lat, let lng = shop.lng { place(lat, lng) }
            best(d)
            card {
                title("รีวิว")
                ReviewBoard(reviews: reviews, rating: shop.rating, count: shop.ratingCount ?? 0)
            }
            .id("reviews")
            // รีวิวน้อย หน้าสั้น: เผื่อที่ให้เลื่อนช่วงรีวิวขึ้นถึงขอบบน ตรงกับแผ่นที่กำลังจางออก
            .frame(minHeight: atReviews ? tall : nil, alignment: .top)
            if session.isLoggedIn {
                Button("บล็อกร้านนี้") { confirmBlock = true }
                    .font(.kSubheadline).foregroundStyle(Theme.muted)
                    .frame(maxWidth: .infinity, minHeight: 44)
            }
        }
        .padding(.horizontal, 16).padding(.top, 8).padding(.bottom, 28)
    }

    private func card<C: View>(@ViewBuilder _ content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 10) { content() }
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
    }

    private func title(_ t: String) -> some View {
        Text(t).font(.noto(18, .headline, .semibold)).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
    }

    private func pair(_ a: String, _ b: String, strong: Bool = false) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 16) {
            Text(a).foregroundStyle(strong ? Theme.ink : Theme.muted).fixedSize()
            Spacer(minLength: 0)
            Text(b).foregroundStyle(Theme.ink).multilineTextAlignment(.trailing)
        }
        .font(.noto(15, .callout, strong ? .semibold : .regular))
        .accessibilityElement(children: .combine)
    }

    private func about(_ shop: ShopDetail.Shop) -> some View {
        let now = Int(Date().timeIntervalSince1970)
        let until = shop.isOpen ? shop.hours.flatMap { $0.auto ? ShopTime.currentSlot($0, now) : nil } : nil
        return card {
            HStack(spacing: 12) {
                Thumb(path: shop.imageUrl, size: 72, radius: 14)
                VStack(alignment: .leading, spacing: 1) {
                    Text(shop.name).font(.noto(21, .title3, .bold)).foregroundStyle(Theme.ink)
                    if !shop.description.isEmpty { Text(shop.description).font(.kSubheadline).foregroundStyle(Theme.muted) }
                    if let r = shop.rating {
                        HStack(spacing: 4) {
                            Text("★").foregroundStyle(Color(hex: 0xF59E0B))
                            Text(String(format: "%.1f", r)).fontWeight(.semibold).foregroundStyle(Theme.ink)
                            Text("\(shop.ratingCount ?? 0) รีวิว").foregroundStyle(Theme.muted)
                        }
                        .font(.kSubheadline)
                        .accessibilityElement(children: .combine)
                    }
                }
            }
            HStack {
                Label("เวลาเปิดร้าน", systemImage: "clock").font(.kHeadline).foregroundStyle(Theme.ink)
                Spacer()
                Text(!shop.isOpen ? "ปิดอยู่" : until.map { "เปิดอยู่ ถึง \(ShopTime.fmt($0[1] % 1440))" } ?? "เปิดอยู่")
                    .font(.kSubheadline.weight(.semibold)).foregroundStyle(shop.isOpen ? Theme.ok : Theme.bad)
            }
            .padding(.top, 4)
            if let h = shop.hours, h.auto {
                ForEach(ShopTime.rows(h, today: ShopTime.clock(now).day)) { r in pair(r.days, r.text.isEmpty ? "หยุด" : r.text, strong: r.now) }
            }
            RowLine()
            pair("รับอาหาร", [shop.methods.pickup ? "รับที่ร้าน" : nil, shop.methods.delivery ? "ร้านส่ง" : nil, shop.methods.dinein ? "กินที่ร้าน" : nil].compactMap { $0 }.joined(separator: " · "))
            if shop.methods.delivery, let d = shop.delivery {
                if !d.tierText.isEmpty { pair("ค่าส่ง", d.tierText) }
                if let m = d.freeOver { pair("ส่งฟรี", "เมื่อซื้อครบ \(baht(m))") }
                if let m = d.minOrder, m > 0 { pair("ส่งขั้นต่ำ", baht(m)) }
            }
        }
    }

    private func place(_ lat: Double, _ lng: Double) -> some View {
        card {
            title("ที่ตั้งร้าน")
            if let far = loc.distanceText(lat: lat, lng: lng) { Text("ห่างจากคุณ \(far)").font(.kSubheadline).foregroundStyle(Theme.muted).padding(.top, -8) }
            PlaceMap(point: MapPoint(lat: lat, lng: lng), height: 200)
            Button {
                if let url = URL(string: "https://www.google.com/maps/dir/?api=1&destination=\(lat),\(lng)") { openURL(url) }
            } label: { Label("นำทางไปร้าน", systemImage: "location.circle") }
                .buttonStyle(PillButton(kind: .line, height: 50, size: 16))
        }
    }

    @ViewBuilder private func best(_ d: ShopDetail) -> some View {
        let items = Dictionary(d.items.map { ($0.id, $0) }) { a, _ in a }
        let list = (reviews.data?.recommended ?? []).filter { items[$0.id]?.isAvailable == true }.prefix(3)
        if let first = list.first {
            card {
                title("เมนูแนะนำ")
                Text(first.reviews > 0 ? "นับจากออเดอร์ที่ได้ 4 ถึง 5 ดาว" : "เมนูที่ขายดีของร้าน").font(.kSubheadline).foregroundStyle(Theme.muted).padding(.top, -8)
                VStack(spacing: 0) {
                    ForEach(list, id: \.id) { r in
                        if let item = items[r.id] {
                            PhoneMenuRow(item: item, deal: d.deals?[item.id], qty: cart.qty(of: item.id, in: shopId), open: d.shop.isOpen,
                                         line: r.reviews > 0 ? "คนรีวิวสั่ง \(r.reviews) ครั้ง" : nil,
                                         onOpen: { pick(item) },
                                         onAdd: {
                                             if item.hasOptions { return pick(item) }
                                             cart.add(shopId: shopId, item: item)
                                             note = "ใส่ตะกร้าแล้ว"
                                         })
                        }
                    }
                }
            }
        }
    }

    private func pick(_ item: MenuItem) {
        dismiss()
        onPick(item)
    }
}
