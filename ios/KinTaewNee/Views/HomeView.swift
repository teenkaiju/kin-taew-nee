import SwiftUI

/// หน้าแรก: หัวสีเข้ม + ค้นหา · ตัวกรอง · หมวด · แบนเนอร์ · วงล้อ · ร้านใกล้คุณ
struct HomeView: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var favorites: FavoritesStore
    @StateObject private var loc = LocationProvider()

    @State private var shops: [ShopSummary]?
    @State private var banners: [Banner] = []
    @State private var hits: [MenuHit] = []
    @State private var error: String?
    @State private var q = ""
    @State private var method = "all"
    @State private var cuisine: String?
    @State private var openOnly = false
    @State private var favOnly = false
    @State private var sortBy = "auto"
    @State private var showLogin = false

    private static let methods = [("all", "ทั้งหมด"), ("pickup", "รับที่ร้าน"), ("delivery", "ร้านส่ง"), ("dinein", "กินที่ร้าน")]
    private static let cuisines: [(String, String)] = [
        ("ข้าวมันไก่", "fork.knife"), ("ก๋วยเตี๋ยว", "takeoutbag.and.cup.and.straw"), ("ตามสั่ง", "frying.pan"),
        ("ชานม กาแฟ", "cup.and.saucer"), ("ของหวาน", "birthday.cake"), ("ของทานเล่น", "carrot"),
    ]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                hero
                if session.user?.isDemo == true {
                    NoteBox(text: "คุณใช้บัญชีทดลอง สั่งได้เฉพาะร้านทดลอง ออเดอร์ไม่ใช่ของจริง", tone: .warn).padding(.horizontal)
                }
                filters
                cuisineRow
                if q.isEmpty && cuisine == nil {
                    let open = banners.filter { b in shops?.contains { $0.id == b.shopId && $0.isOpen } ?? true }
                    if !open.isEmpty { BannerCarousel(banners: open).padding(.horizontal) }
                    NavigationLink(destination: SpinView()) { SpinEntry() }.buttonStyle(.plain).padding(.horizontal)
                }
                if !q.trimmingCharacters(in: .whitespaces).isEmpty && !hits.isEmpty { menuResults }
                shopList
            }
            .padding(.bottom, 24)
        }
        .background(Theme.bgSoft)
        .toolbar(.hidden, for: .navigationBar)
        .refreshable { await load() }
        .task(id: session.user?.isDemo) { await load() }
        .task(id: q) { await search() }
        .sheet(isPresented: $showLogin) { LoginView() }
    }

    // MARK: - ส่วนหัว

    private var hero: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 10) {
                Image("Logo").resizable().frame(width: 40, height: 40).clipShape(RoundedRectangle(cornerRadius: 10))
                VStack(alignment: .leading, spacing: 0) {
                    Text("กินแถวนี้").font(.title3.bold())
                    Text(shops.map { s in "ร้านหลัง มจพ · เปิดอยู่ \(s.filter(\.isOpen).count) ร้าน" } ?? "ร้านหลัง มจพ")
                        .font(.footnote).opacity(0.75)
                }
                Spacer()
                if session.isLoggedIn {
                    ZStack(alignment: .topTrailing) {
                        Image(systemName: "bell").font(.title3).frame(width: 44, height: 44)
                        if session.unread > 0 {
                            Text(session.unread > 9 ? "9+" : "\(session.unread)")
                                .font(.caption2.bold()).foregroundStyle(Theme.ink)
                                .padding(4).background(Theme.amber, in: Circle())
                        }
                    }
                    .accessibilityLabel(session.unread > 0 ? "การแจ้งเตือน ยังไม่อ่าน \(session.unread)" : "การแจ้งเตือน")
                } else {
                    Button("เข้าสู่ระบบ") { showLogin = true }
                        .font(.subheadline.weight(.semibold))
                        .padding(.horizontal, 14).frame(height: 36)
                        .background(Theme.brand, in: Capsule())
                        .foregroundStyle(.white)
                }
            }
            HStack {
                Image(systemName: "magnifyingglass").foregroundStyle(Theme.muted)
                TextField("ค้นหาร้านหรือเมนู เช่น ข้าวมันไก่", text: $q)
                    .foregroundStyle(Theme.ink)
                    .submitLabel(.search)
                if !q.isEmpty {
                    Button { q = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Theme.muted) }
                        .accessibilityLabel("ล้างคำค้นหา")
                }
            }
            .padding(.horizontal, 12).frame(height: 46)
            .background(Color.white, in: RoundedRectangle(cornerRadius: Theme.radius))
        }
        .foregroundStyle(Theme.heroText)
        .padding(16)
        .padding(.top, 4)
        .background(Theme.heroBg)
    }

    private var filters: some View {
        VStack(alignment: .leading, spacing: 8) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(Self.methods, id: \.0) { m in Chip(title: m.1, on: method == m.0) { method = m.0 } }
                }.padding(.horizontal)
            }
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    Chip(title: "เปิดอยู่ตอนนี้", on: openOnly) { openOnly.toggle() }
                    Chip(title: "รอน้อยสุด", on: sortBy == "wait") { sortBy = sortBy == "wait" ? "auto" : "wait" }
                    Chip(title: "ใกล้สุด", on: sortBy == "near") {
                        sortBy = sortBy == "near" ? "auto" : "near"
                        if sortBy == "near" && loc.location == nil { loc.request() }
                    }
                    Chip(title: "ร้านโปรด", on: favOnly) {
                        if session.isLoggedIn { favOnly.toggle() } else { showLogin = true }
                    }
                }.padding(.horizontal)
            }
        }
    }

    private var cuisineRow: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 14) {
                ForEach(Self.cuisines, id: \.0) { c in
                    let name = c.0, icon = c.1
                    Button { cuisine = cuisine == name ? nil : name } label: {
                        VStack(spacing: 6) {
                            Image(systemName: icon)
                                .font(.title3)
                                .frame(width: 56, height: 56)
                                .foregroundStyle(cuisine == name ? .white : Theme.brandDark)
                                .background(cuisine == name ? Theme.brand : Theme.brandTint, in: RoundedRectangle(cornerRadius: 16))
                            Text(name).font(.caption).foregroundStyle(Theme.ink).lineLimit(1)
                        }
                        .frame(width: 70)
                    }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(cuisine == name ? .isSelected : [])
                }
            }.padding(.horizontal)
        }
    }

    private var menuResults: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text("เมนูที่ตรงกับ \"\(q)\"").font(.headline)
                Spacer()
                Text("\(hits.count) รายการ · ทุกร้าน").font(.footnote).foregroundStyle(Theme.muted)
            }.padding(.horizontal)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 10) {
                    ForEach(hits.sorted { ($0.shopOpen && $0.available ? 1 : 0) > ($1.shopOpen && $1.available ? 1 : 0) }.prefix(20)) { h in
                        NavigationLink(value: Route.shop(h.shopId)) {
                            VStack(alignment: .leading, spacing: 4) {
                                RemoteImage(path: h.imageUrl, placeholder: h.name)
                                    .frame(width: 128, height: 90)
                                    .clipShape(RoundedRectangle(cornerRadius: 10))
                                Text(h.name).font(.subheadline.weight(.semibold)).lineLimit(1)
                                Text(h.shopName).font(.caption).foregroundStyle(Theme.muted).lineLimit(1)
                                Text(!h.available ? "หมดแล้ว" : !h.shopOpen ? "ร้านปิดอยู่" : baht(h.price))
                                    .font(.subheadline).foregroundStyle(Theme.brand)
                            }
                            .frame(width: 128)
                            .opacity(h.shopOpen && h.available ? 1 : 0.55)
                        }
                        .buttonStyle(.plain)
                    }
                }.padding(.horizontal)
            }
        }
    }

    private var shopList: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("ร้านใกล้คุณ").font(.title3.bold())
                Spacer()
                if loc.location != nil {
                    Text("เรียงตามระยะ").font(.footnote).foregroundStyle(Theme.muted)
                } else {
                    Button("แสดงระยะทาง") { loc.request() }.font(.subheadline)
                }
            }
            if let e = loc.error { Text(e).font(.footnote).foregroundStyle(Theme.muted) }
            ErrorBanner(message: error)
            if shops == nil && error == nil {
                ProgressView("กำลังโหลดร้าน").frame(maxWidth: .infinity).padding(.vertical, 40)
            } else if shown.isEmpty {
                ContentUnavailableView(
                    favOnly && favorites.ids.isEmpty ? "ยังไม่มีร้านโปรด" : "ยังไม่มีร้านที่ตรงกับที่ค้นหา",
                    systemImage: "storefront",
                    description: Text(favOnly && favorites.ids.isEmpty ? "กดรูปหัวใจที่ร้านเพื่อเก็บไว้" : "")
                )
            }
            ForEach(shown) { s in
                NavigationLink(value: Route.shop(s.id)) {
                    ShopCard(shop: s, distance: loc.distanceText(lat: s.lat, lng: s.lng), fav: favorites.ids.contains(s.id)) {
                        if session.isLoggedIn { favorites.toggle(s.id) } else { showLogin = true }
                    }
                }
                .buttonStyle(.plain)
                .simultaneousGesture(TapGesture().onEnded { if s.sponsored == true { trackAdClick(s.id) } })
            }
        }
        .padding(.horizontal)
    }

    // MARK: - ข้อมูล

    private var shown: [ShopSummary] {
        let needle = q.lowercased()
        let list = (shops ?? []).filter { s in
            (method == "all" || s.methods.has(method)) &&
                (!openOnly || s.isOpen) &&
                (!favOnly || favorites.ids.contains(s.id)) &&
                (cuisine == nil || s.cuisine == cuisine) &&
                (needle.isEmpty || s.name.lowercased().contains(needle) || s.description.lowercased().contains(needle))
        }
        // ร้านเปิดก่อนเสมอ → (เลือกเรียง) รอน้อยสุด / ใกล้สุด → ร้านที่ลงโฆษณา → ระยะใกล้
        return list.sorted { a, b in
            if a.isOpen != b.isOpen { return a.isOpen }
            if sortBy == "wait", a.waitMinutes != b.waitMinutes { return a.waitMinutes < b.waitMinutes }
            let da = loc.distance(lat: a.lat, lng: a.lng) ?? 1e9
            let db = loc.distance(lat: b.lat, lng: b.lng) ?? 1e9
            if sortBy == "near", da != db { return da < db }
            let sa = a.sponsored == true && a.isOpen, sb = b.sponsored == true && b.isOpen
            if sa != sb { return sa }
            return da < db
        }
    }

    private func load() async {
        error = nil
        async let b: BannersResponse? = try? APIClient.shared.get("/banners")
        do {
            var list: [ShopSummary] = try await APIClient.shared.get("/shops", as: ShopsResponse.self).shops
            if session.user?.isDemo == true, let demo: ShopsResponse = try? await APIClient.shared.get("/demo/shops") {
                list = demo.shops + list
            }
            shops = list
        } catch {
            self.error = error.localizedDescription
        }
        banners = await b?.banners ?? []
    }

    /// ค้นหาเมนูทุกร้าน (หน่วง 300ms ระหว่างพิมพ์)
    private func search() async {
        let term = q.trimmingCharacters(in: .whitespaces)
        guard !term.isEmpty else { hits = []; return }
        try? await Task.sleep(nanoseconds: 300_000_000)
        if Task.isCancelled { return }
        let encoded = term.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? term
        hits = (try? await APIClient.shared.get("/search?q=\(encoded)", as: SearchResponse.self).items) ?? []
    }

    /// คลิกการ์ดร้านที่ลงโฆษณา: บันทึกให้เซิร์ฟเวอร์คิดเงิน (ไม่รอผล)
    private func trackAdClick(_ shopId: String) {
        Task { let _: EmptyResponse? = try? await APIClient.shared.post("/ads/click", json: ["shopId": shopId]) }
    }
}

/// การ์ดร้านในรายการ
struct ShopCard: View {
    let shop: ShopSummary
    let distance: String?
    let fav: Bool
    let onFav: () -> Void

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            RemoteImage(path: shop.imageUrl, placeholder: shop.name)
                .frame(width: 76, height: 76)
                .clipShape(RoundedRectangle(cornerRadius: 10))
            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 6) {
                    Text(shop.name).font(.body.weight(.semibold)).lineLimit(1)
                    if shop.sponsored == true && shop.isOpen { Tag(text: "โฆษณา") }
                    if !shop.isOpen { Tag(text: "ปิดอยู่") }
                    Spacer(minLength: 0)
                    RatingLabel(rating: shop.rating)
                }
                Text([shop.cuisine ?? shop.description, distance, "ทำ \(shop.prepMinutes) นาที"].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · "))
                    .font(.footnote).foregroundStyle(Theme.muted).lineLimit(1)
                if shop.methods.delivery, let d = shop.delivery?.text, !d.isEmpty {
                    Text(d).font(.footnote).foregroundStyle(Theme.brand).lineLimit(1)
                } else {
                    Text([shop.methods.pickup ? "รับที่ร้าน" : nil, shop.methods.delivery ? "ร้านส่ง" : nil, shop.methods.dinein ? "กินที่ร้าน" : nil].compactMap { $0 }.joined(separator: " · "))
                        .font(.footnote).foregroundStyle(Theme.muted)
                }
                if shop.isOpen {
                    Text(shop.queueText)
                        .font(.caption.weight(.semibold))
                        .padding(.horizontal, 8).padding(.vertical, 3)
                        .foregroundStyle(shop.queueCount > 0 ? Theme.warn : Theme.ok)
                        .background(shop.queueCount > 0 ? Theme.warnBg : Theme.okBg, in: Capsule())
                }
            }
            Button(action: onFav) {
                Image(systemName: fav ? "heart.fill" : "heart")
                    .foregroundStyle(fav ? Theme.brand : Theme.muted)
                    .frame(width: 36, height: 36)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(fav ? "เอา \(shop.name) ออกจากร้านโปรด" : "เก็บ \(shop.name) เป็นร้านโปรด")
        }
        .card()
        .opacity(shop.isOpen ? 1 : 0.6)
    }
}

struct Tag: View {
    let text: String
    var body: some View {
        Text(text)
            .font(.caption2.weight(.semibold))
            .padding(.horizontal, 6).padding(.vertical, 2)
            .foregroundStyle(Theme.muted)
            .background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 6))
            .overlay(RoundedRectangle(cornerRadius: 6).stroke(Theme.line))
    }
}

/// ทางเข้าวงล้อสุ่ม
struct SpinEntry: View {
    var body: some View {
        HStack(spacing: 12) {
            ZStack {
                Circle().fill(Theme.brand)
                Image(systemName: "dial.medium.fill").font(.title2).foregroundStyle(Theme.amber)
            }
            .frame(width: 48, height: 48)
            VStack(alignment: .leading, spacing: 2) {
                Text("คิดไม่ออก? หมุนวงล้อเลย").font(.headline)
                Text("สุ่มร้านหรือสุ่มเมนู จากร้านที่เปิดอยู่").font(.footnote).foregroundStyle(Theme.muted)
            }
            Spacer()
            Image(systemName: "chevron.right").foregroundStyle(Theme.muted)
        }
        .card()
    }
}

/// แบนเนอร์โฆษณา เลื่อนเองทุก 6 วินาที ปัดได้
struct BannerCarousel: View {
    let banners: [Banner]
    @State private var index = 0
    private let timer = Timer.publish(every: 6, on: .main, in: .common).autoconnect()

    var body: some View {
        TabView(selection: $index) {
            ForEach(Array(banners.enumerated()), id: \.element.id) { i, b in
                NavigationLink(value: Route.shop(b.shopId)) {
                    ZStack(alignment: .bottomLeading) {
                        RemoteImage(path: b.imageUrl, placeholder: b.shopName)
                        LinearGradient(colors: [.clear, .black.opacity(0.55)], startPoint: .center, endPoint: .bottom)
                        Text(b.shopName.replacingOccurrences(of: " [ตัวอย่าง]", with: ""))
                            .font(.headline).foregroundStyle(.white).padding(12)
                    }
                    .clipShape(RoundedRectangle(cornerRadius: Theme.radius))
                    .overlay(alignment: .topTrailing) { Tag(text: "โฆษณา").padding(8) }
                }
                .buttonStyle(.plain)
                .tag(i)
                .accessibilityLabel("โฆษณา \(b.shopName) (\(i + 1) จาก \(banners.count))")
            }
        }
        .tabViewStyle(.page(indexDisplayMode: banners.count > 1 ? .automatic : .never))
        .frame(height: 150)
        .onReceive(timer) { _ in
            guard banners.count > 1 else { return }
            withAnimation(.easeInOut(duration: 0.45)) { index = (index + 1) % banners.count }
        }
    }
}
