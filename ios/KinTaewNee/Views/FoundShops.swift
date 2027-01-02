import SwiftUI

/// ผลค้นหา: ร้านที่ตรงคำค้นเรียงแล้ว พร้อมเมนูที่ตรงในแต่ละร้าน (เหมือนเว็บ lib/food-search.ts)
struct FoodFound {
    let term: String
    let fixed: String?
    private let rank: [String: Int]
    private let hits: [String: FoundShop]
    private let similar: [String]
    private let ads: [String]
    /// ร้านโฆษณาที่ไม่เกี่ยวกับคำค้น ไม่ขึ้นร้านเดิมติดกัน
    @MainActor private static var lastOdd = ""

    var isEmpty: Bool { rank.isEmpty }

    static func reply(_ term: String) async throws -> SearchResponse {
        let q = term.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? term
        return try await APIClient.shared.get("/search?q=\(q)", as: SearchResponse.self)
    }

    /// shops = รายการร้านบนจอ · ร้านทดลองไม่อยู่ในคำตอบของเซิร์ฟเวอร์ จึงเทียบชื่อเอง (เห็นเฉพาะบัญชีทดลอง)
    @MainActor init(term: String, reply r: SearchResponse, shops: [ShopSummary], demo: Bool) {
        self.term = term
        fixed = r.query.fixed ? r.query.text : nil
        similar = r.similar.map(\.shopId)
        let all = r.ads ?? []
        let keep = all.filter { $0.related || $0.shopId != Self.lastOdd }
        if let odd = keep.first(where: { !$0.related }) { Self.lastOdd = odd.shopId } else if keep.count < all.count { Self.lastOdd = "" }
        ads = keep.map(\.shopId)
        var rank = Dictionary(r.results.enumerated().map { ($1.shopId, $0) }) { a, _ in a }
        if demo {
            for s in shops where rank[s.id] == nil && s.name.localizedCaseInsensitiveContains(term) { rank[s.id] = rank.count }
        }
        self.rank = rank
        hits = Dictionary(r.results.map { ($0.shopId, $0) }) { a, _ in a }
    }

    /// ร้านโฆษณาที่ขึ้นได้ตอนนี้: เปิดอยู่ และสั่งได้จากตรงที่ลูกค้าอยู่
    @MainActor func adShops(_ shops: [ShopSummary], loc: LocationProvider) -> [ShopSummary] {
        ads.compactMap { id in
            shops.first { s in
                s.id == id && s.isOpen && Ads.canServe(s.methods, maxDeliveryKm: s.delivery?.feeTiers?.map(\.upToKm).max(), km: loc.distance(lat: s.lat, lng: s.lng).map { $0 / 1000 })
            }
        }
    }

    /// ไม่เจอเลย = ร้านที่สั่งได้ตอนนี้แทน
    func has(_ id: String) -> Bool { isEmpty ? similar.contains(id) : rank[id] != nil }
    func order(_ id: String) -> Int { rank[id] ?? similar.firstIndex(of: id) ?? 999 }
    func hit(_ id: String) -> FoundShop? { hits[id].flatMap { $0.items.isEmpty ? nil : $0 } }
}

/// บรรทัดบนผลค้นหา: เจอกี่ร้าน แก้คำให้หรือไม่ · ไม่เจอ = บอกตรง ๆ แล้วเสนอร้านที่สั่งได้
struct SearchNote: View {
    let found: FoodFound
    let count: Int
    var body: some View {
        if found.isEmpty {
            VStack(spacing: 4) {
                Text("ยังไม่มีร้านขาย “\(found.term)”").font(.kTitle3).foregroundStyle(Theme.ink).multilineTextAlignment(.center)
                Text(count > 0 ? "ร้านที่สั่งได้ตอนนี้" : "ลองคำสั้นลง หรือค้นชื่ออื่น").font(.kCallout).foregroundStyle(Theme.muted)
            }
            .frame(maxWidth: .infinity)
            .padding(.top, 20).padding(.bottom, 6)
        } else {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text("เจอ \(count) ร้าน").font(.kHeadline).foregroundStyle(Theme.ink)
                if let w = found.fixed { Text("แสดงผลของ “\(w)”").font(.kSubheadline).foregroundStyle(Theme.muted).lineLimit(1) }
                Spacer(minLength: 0)
            }
        }
    }
}

/// การ์ดร้านพร้อมเมนูในการ์ดเดียวกัน: ผลค้นหา = เมนูที่ตรงคำค้นไม่เกิน 3 อย่าง · หน้าแรกบนมือถือ = เมนูขายดี ปัดดูได้
struct FoundShopCard: View {
    let shop: ShopSummary
    let distance: String?
    let hit: FoundShop?
    let fav: Bool
    var ad = false
    let onFav: () -> Void
    @Environment(\.screen) private var screen

    private static let most = 3
    private var menus: ArraySlice<FoundMenu> { (hit?.items ?? []).prefix(Self.most) }
    private var top: [ShopSummary.TopItem] { screen.wide || hit != nil ? [] : shop.topItems ?? [] }
    private var more: Int { (hit?.count ?? 0) - menus.count }

    var body: some View {
        VStack(spacing: 0) {
            NavigationLink(value: Route.shop(shop.id)) {
                ShopCard(shop: shop, distance: distance, fav: fav, ad: ad, onFav: onFav)
            }
            .buttonStyle(.plain)
            if !top.isEmpty { topRow }
            if !menus.isEmpty {
                VStack(spacing: 0) {
                    ForEach(menus) { m in
                        RowLine()
                        menuRow(m)
                    }
                    if more > 0 {
                        RowLine()
                        link { Text("ดูอีก \(more) เมนูในร้านนี้").font(.kSubheadline).foregroundStyle(Theme.muted) }
                    }
                }
                .padding(.horizontal, 12).padding(.bottom, 4)
            }
        }
        .cardSurface(radius: Theme.radius, shadow: 0.05, blur: 8, y: 3)
    }

    private var topRow: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(top) { m in
                    NavigationLink(value: Route.menu(shop: shop.id, item: m.id)) {
                        HStack(spacing: 8) {
                            Group {
                                if let path = m.imageUrl { RemoteImage(path: path) } else {
                                    Theme.fill.overlay { Image(systemName: "fork.knife").font(.footnote).foregroundStyle(Theme.muted) }
                                }
                            }
                            .frame(width: 44, height: 44)
                            .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                            VStack(alignment: .leading, spacing: 0) {
                                Text(m.name).font(.kFootnote)
                                Text(baht(m.price)).font(.kFootnote.weight(.semibold))
                            }
                            .foregroundStyle(Theme.ink).lineLimit(1)
                            Spacer(minLength: 0)
                        }
                        .padding(6)
                        .frame(width: 148)
                        .background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityElement(children: .combine)
                    .accessibilityHint("ดูเมนูนี้")
                }
            }
            .padding(.horizontal, 12)
        }
        .padding(.bottom, 12)
        .opacity(shop.isOpen ? 1 : 0.7)
        .clipShape(UnevenRoundedRectangle(bottomLeadingRadius: Theme.radius, bottomTrailingRadius: Theme.radius, style: .continuous))
        .accessibilityLabel("เมนูขายดีของ \(shop.name)")
    }

    private func menuRow(_ m: FoundMenu) -> some View {
        let off = !m.available || !shop.isOpen
        return link {
            HStack(spacing: 10) {
                if let path = m.imageUrl { Thumb(path: path, size: 40, radius: 10) }
                Text(m.name).font(.kCallout).lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
                Text(m.available ? baht(m.price) : "หมด").font(.kCallout.weight(.semibold))
            }
            .foregroundStyle(off ? Theme.muted : Theme.ink)
        }
    }

    private func link<L: View>(@ViewBuilder _ label: () -> L) -> some View {
        NavigationLink(value: Route.shop(shop.id)) {
            label().frame(maxWidth: .infinity, minHeight: 48, alignment: .leading).contentShape(Rectangle())
        }
        .buttonStyle(RowPress())
        .accessibilityElement(children: .combine)
    }
}
