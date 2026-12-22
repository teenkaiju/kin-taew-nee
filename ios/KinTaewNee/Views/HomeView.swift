import SwiftUI

/// หน้าแรก: หัวสีเข้ม + ค้นหา · ตัวกรอง · หมวด · แบนเนอร์ · วงล้อ · ร้านใกล้คุณ
struct HomeView: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var favorites: FavoritesStore
    @StateObject private var loc = LocationProvider()
    @Environment(\.screen) private var screen
    @EnvironmentObject private var chrome: TabChrome
    /// แผงกรองใต้ชิปวิธีรับ (มือถือ)
    @State private var filtering = false

    // เริ่มจากของที่เห็นล่าสุด (เปิดแอป/กลับมาหน้านี้ไม่ต้องรอหมุน) แล้วโหลดของใหม่มาแทนใน load()
    @State private var shops: [ShopSummary]? = APIClient.shared.last("/shops", as: ShopsResponse.self)?.shops
    @State private var banners: [Banner] = APIClient.shared.last("/banners", as: BannersResponse.self)?.banners ?? []
    @State private var hits: [MenuHit] = []
    @State private var error: String?
    @State private var q = ""
    @State private var method = "all"
    @State private var cuisine: String?
    @State private var openOnly = false
    @State private var favOnly = false
    @State private var sortBy = "auto"
    @State private var showLogin = false
    /// ผลสุ่มต่อแบนเนอร์ คงที่ตลอดการเปิดหน้า (ลำดับไม่กระโดดตอนหน้าวาดใหม่)
    @State private var dice: [String: Double] = Self.roll(APIClient.shared.last("/banners", as: BannersResponse.self)?.banners ?? [])
    @State private var seen: [String: [Double]] = Ads.firstSeen()

    private static let methods = [("all", "ทั้งหมด"), ("pickup", "รับที่ร้าน"), ("delivery", "ร้านส่ง"), ("dinein", "กินที่ร้าน")]
    private static let cuisines: [(String, String)] = [
        ("ข้าวมันไก่", "fork.knife"), ("ก๋วยเตี๋ยว", "takeoutbag.and.cup.and.straw"), ("ตามสั่ง", "frying.pan"),
        ("ชานม กาแฟ", "cup.and.saucer"), ("ของหวาน", "birthday.cake"), ("ของทานเล่น", "carrot"),
    ]

    var body: some View {
        // คิดรายการครั้งเดียวต่อการวาด 1 รอบ (เดิมกรอง+เรียง+คิดระยะซ้ำหลายรอบ)
        let list = shown
        ScrollView {
            if !screen.wide { PintoPull() }
            VStack(alignment: .leading, spacing: 22) {
                header
                if session.user?.isDemo == true {
                    NoteBox(text: "คุณใช้บัญชีทดลอง สั่งได้เฉพาะร้านทดลอง ออเดอร์ไม่ใช่ของจริง", tone: .warn).padding(.horizontal)
                }
                if !q.trimmingCharacters(in: .whitespaces).isEmpty {
                    if !hits.isEmpty { menuResults }
                } else {
                    if screen.wide {
                        // จอกว้าง: แบนเนอร์คู่กับทางเข้าจับฉลาก
                        HStack(spacing: 0) {
                            PromoCarousel(banners: openBanners).frame(maxWidth: .infinity)
                            NavigationLink(destination: SpinView()) { SpinEntry(tall: true) }.buttonStyle(.plain)
                                .frame(width: screen.pane < 900 ? 220 : 300)
                                .padding(.trailing)
                        }
                    } else {
                        // มือถือ: หมวดหมู่มาก่อนแบนเนอร์
                        cuisineRow
                        PromoCarousel(banners: openBanners)
                    }
                    if let uid = session.user?.id { OrderAgainRow(userId: uid).padding(.horizontal) }
                    if screen.wide { cuisineRow } else {
                        Button { chrome.select?(1) } label: { SpinEntry() }.buttonStyle(.plain).padding(.horizontal)
                    }
                    if cuisine == nil && !popular.isEmpty { popularRow }
                }
                shopList(list)
            }
            .padding(.top, 8)
            .padding(.bottom, screen.wide ? 32 : 90)
            .frame(maxWidth: 1240)
            // เนื้อหากว้างเท่าจอเสมอ (จอกว้างใช้ความกว้างช่องจริง เพราะค่าจากกรอบเลื่อนค้างเป็นของเดิมหลังหมุน iPad)
            .containerRelativeFrame(.horizontal) { width, _ in screen.wide ? screen.pane : width }
        }
        .scrollDismissesKeyboard(.immediately)
        .background(Theme.bgSoft)
        .toolbar(.hidden, for: .navigationBar)
        // ไม่มีแถบนำทาง: ใส่พื้นทึบใต้แถบสถานะ ไม่ให้เนื้อหาเลื่อนไปซ้อนเวลา/Dynamic Island
        .safeAreaInset(edge: .top, spacing: 0) {
            Color.clear.frame(height: 0).background(Theme.bgSoft)
        }
        .refreshable { if screen.wide { await load() } else { await PintoPull.hold { await load() } } }
        .overlay(alignment: .bottom) { if !screen.wide { OrderStatusBar() } }
        // เทียบเป็น true/false: ตอนข้อมูลผู้ใช้เพิ่งมา (nil → false) ไม่ต้องโหลดซ้ำ
        .task(id: session.user?.isDemo == true) { await load() }
        .onAppear { loc.requestIfAllowed() }
        .onReceive(NotificationCenter.default.publisher(for: Safety.blocksChanged)) { _ in Task { await load() } }
        .task(id: q) { await search() }
        .sheet(isPresented: $showLogin) { LoginView() }
        .sensoryFeedback(.selection, trigger: cuisine)
        .sensoryFeedback(.impact(weight: .light), trigger: favorites.ids) { old, new in abs(old.count - new.count) == 1 }
    }

    /// แบนเนอร์: เฉพาะร้านที่เปิดและสั่งได้จากตำแหน่งนี้ แล้วสุ่มลำดับถ่วงน้ำหนัก (กติกาเดียวกับเว็บ)
    private var openBanners: [Banner] {
        guard let shops else { return [] }
        let list: [(Banner, Double?)] = banners.compactMap { b in
            guard let s = shops.first(where: { $0.id == b.shopId }), s.isOpen else { return nil }
            let km = loc.distance(lat: s.lat, lng: s.lng).map { $0 / 1000 }
            let maxKm = s.delivery?.feeTiers?.map(\.upToKm).max()
            return Ads.canServe(s.methods, maxDeliveryKm: maxKm, km: km) ? (b, km) : nil
        }
        return Ads.order(list, seen: seen) { dice[$0] ?? 0.5 }
    }

    /// การ์ดโฆษณาด้านบนรายการ (ร้านที่เปิดอยู่และตรงตัวกรอง ไม่เกิน 2 ร้าน) · ร้านเดียวกันยังอยู่ตำแหน่งจริงด้านล่างแบบไม่มีป้าย
    private func adShops(_ shown: [ShopSummary]) -> [ShopSummary] {
        Array(shown.filter { $0.sponsored == true && $0.isOpen }.prefix(Ads.adCards))
    }

    /// ร้านเปิดอยู่ คะแนนดี/คิวน้อย ไว้แถวเลื่อนข้าง
    private var popular: [ShopSummary] {
        Array((shops ?? []).filter(\.isOpen).sorted { ($0.rating ?? 0, -$0.waitMinutes) > ($1.rating ?? 0, -$1.waitMinutes) }.prefix(8))
    }

    // MARK: - ส่วนหัว

    private var header: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 10) {
                Button { loc.request() } label: {
                    VStack(alignment: .leading, spacing: 0) {
                        Text("สั่งจาก").font(.kCaption).foregroundStyle(Theme.muted)
                        HStack(spacing: 4) {
                            Image(systemName: loc.location == nil ? "location.circle" : "location.circle.fill")
                                .foregroundStyle(Theme.brand)
                            Text(placeText).font(.kHeadline).foregroundStyle(Theme.ink).lineLimit(1)
                            if !screen.wide { Image(systemName: "chevron.down").font(.system(size: 11, weight: .bold)).foregroundStyle(Theme.ink) }
                        }
                    }
                }
                .buttonStyle(.plain)
                .accessibilityLabel("สั่งจาก \(placeText)")
                .accessibilityHint(loc.location == nil ? "แตะเพื่อใช้ตำแหน่งปัจจุบัน" : "แตะเพื่อหาตำแหน่งใหม่")
                Spacer(minLength: 8)
                if session.isLoggedIn {
                    NavigationLink(value: Route.notifications) {
                        ZStack(alignment: .topTrailing) {
                            Image(systemName: "bell")
                                .font(.title3)
                                .foregroundStyle(Theme.ink)
                                .frame(width: 44, height: 44)
                                .background(Theme.surface, in: Circle())
                            if session.unread > 0 {
                                Circle().fill(Theme.brand).frame(width: 10, height: 10).offset(x: -8, y: 8)
                            }
                        }
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(session.unread > 0 ? "การแจ้งเตือน ยังไม่อ่าน \(session.unread)" : "การแจ้งเตือน")
                } else {
                    Button("เข้าสู่ระบบ") { showLogin = true }
                        .font(.kSubheadline.weight(.semibold))
                        .padding(.horizontal, 16).frame(height: 40)
                        .background(Theme.ink, in: Capsule())
                        .foregroundStyle(Theme.onInk)
                }
            }
            Text(greeting).font(.kTitle2).foregroundStyle(Theme.ink)
            // จอกว้าง: ตัวกรองวิธีรับอยู่แถวเดียวกับช่องค้นหา
            let row = screen.pane >= 640 ? AnyLayout(HStackLayout(spacing: 16)) : AnyLayout(VStackLayout(alignment: .leading, spacing: 14))
            row {
                if screen.wide { HStack(spacing: 10) {
                    HStack {
                        Image(systemName: "magnifyingglass").foregroundStyle(Theme.muted)
                        TextField("", text: $q, prompt: Text("ค้นหาร้านหรือเมนู").foregroundStyle(Theme.muted))
                            .font(.kBody)
                            .foregroundStyle(Theme.ink)
                            .submitLabel(.search)
                        if !q.isEmpty {
                            Button { q = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Theme.muted) }
                                .accessibilityLabel("ล้างคำค้นหา")
                        }
                    }
                    .padding(.horizontal, 14).frame(height: 50)
                    .background(Theme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                    filterMenu
                } } else { phoneSearch }
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(Self.methods, id: \.0) { m in Chip(title: m.1, on: method == m.0) { method = m.0 } }
                    }
                }
                .frame(maxWidth: screen.pane >= 640 ? 340 : .infinity)
            }
            if !screen.wide { filterPanel }
        }
        .padding(.horizontal)
    }

    /// ข้อความ "สั่งจาก": ชื่อย่านของตำแหน่งปัจจุบัน
    private var placeText: String {
        if let name = loc.placeName { return name }
        if loc.location != nil { return "ตำแหน่งปัจจุบัน" }
        // ยังไม่อนุญาตตำแหน่ง: ใช้ย่านร้านหลัง มจพ. (แตะเพื่อเปลี่ยนเป็นตำแหน่งปัจจุบัน)
        return "ร้านหลัง มจพ."
    }

    private var greeting: String {
        let open = shops?.filter(\.isOpen).count ?? 0
        return shops == nil ? "วันนี้กินอะไรดี?" : open > 0 ? "วันนี้กินอะไรดี? เปิดอยู่ \(open) ร้าน" : "ตอนนี้ร้านปิดหมด ดูเมนูไว้ก่อนได้"
    }

    private var filtered: Bool { openOnly || favOnly || sortBy != "auto" }

    /// มือถือ: แตะแล้วเปิดหน้าค้นหา · ปุ่มขวากางแผงกรอง
    private var phoneSearch: some View {
        HStack(spacing: 10) {
            NavigationLink { SearchPage(distance: loc.distanceText) } label: {
                HStack(spacing: 8) {
                    Image(systemName: "magnifyingglass")
                    Text("ค้นหาร้านหรือเมนู").font(.kBody)
                    Spacer(minLength: 0)
                }
                .foregroundStyle(Theme.muted)
                .padding(.horizontal, 14).frame(height: 50)
                .background(Theme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            }
            .buttonStyle(PressDown())
            Button { withAnimation(Motion.slide) { filtering.toggle() } } label: {
                Image(systemName: "slider.horizontal.3")
                    .font(.title3)
                    .foregroundStyle(Theme.ink)
                    .frame(width: 50, height: 50)
                    .background(Theme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                    .overlay(alignment: .topTrailing) {
                        if filtered { Circle().fill(Theme.brand).frame(width: 10, height: 10).offset(x: -6, y: 6) }
                    }
            }
            .buttonStyle(PressDown())
            .accessibilityLabel("ตัวกรองและการเรียง")
            .accessibilityValue(filtering ? "กางอยู่" : "พับอยู่")
        }
    }

    /// แผงกรอง: กางความสูงจากแถวค้นหา 240ms
    private var filterPanel: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                Chip(title: "เปิดอยู่ตอนนี้", on: openOnly) { openOnly.toggle() }
                Chip(title: "รอน้อยสุด", on: sortBy == "wait") { sortBy = sortBy == "wait" ? "auto" : "wait" }
                Chip(title: "ใกล้สุด", on: sortBy == "near") {
                    sortBy = sortBy == "near" ? "auto" : "near"
                    if sortBy == "near" && loc.location == nil { loc.request() }
                }
                Chip(title: "ร้านโปรด", on: favOnly) { if session.isLoggedIn { favOnly.toggle() } else { showLogin = true } }
            }
            .padding(.vertical, 1)
        }
        .frame(height: filtering ? 38 : 0, alignment: .top)
        .opacity(filtering ? 1 : 0)
        .clipped()
        .padding(.top, filtering ? 0 : -14)
        .allowsHitTesting(filtering)
        .accessibilityHidden(!filtering)
    }

    /// ปุ่มตัวกรองสีส้ม (เปิดอยู่ · เรียง · ร้านโปรด)
    private var filterMenu: some View {
        Menu {
            Toggle("เปิดอยู่ตอนนี้", isOn: $openOnly)
            Picker("เรียงตาม", selection: $sortBy) {
                Text("แนะนำ").tag("auto")
                Text("รอน้อยสุด").tag("wait")
                Text("ใกล้สุด").tag("near")
            }
            Toggle("เฉพาะร้านโปรด", isOn: Binding(get: { favOnly }, set: { v in
                if session.isLoggedIn { favOnly = v } else { showLogin = true }
            }))
        } label: {
            Image(systemName: "slider.horizontal.3")
                .font(.title3)
                .foregroundStyle(Theme.ink)
                .frame(width: 50, height: 50)
                .background(Theme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                .overlay(alignment: .topTrailing) {
                    if openOnly || favOnly || sortBy != "auto" {
                        Circle().fill(Theme.brand).frame(width: 10, height: 10).offset(x: -6, y: 6)
                    }
                }
        }
        .accessibilityLabel("ตัวกรองและการเรียง")
        .onChange(of: sortBy) { _, v in if v == "near" && loc.location == nil { loc.request() } }
    }

    private func sectionTitle(_ title: String, trailing: String? = nil, action: (() -> Void)? = nil) -> some View {
        HStack {
            Text(title).font(.kTitle3).foregroundStyle(Theme.ink)
            Spacer()
            if let trailing, let action {
                Button(trailing, action: action).font(.kSubheadline.weight(.medium)).foregroundStyle(Theme.brand)
            }
        }
        .padding(.horizontal)
    }

    private var cuisineRow: some View {
        VStack(alignment: .leading, spacing: 12) {
            sectionTitle("หมวดหมู่", trailing: cuisine == nil ? nil : "ดูทั้งหมด") { cuisine = nil }
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 16) {
                    ForEach(Self.cuisines, id: \.0) { c in
                        let name = c.0, icon = c.1, on = cuisine == name
                        Button {
                            withAnimation(.snappy) { cuisine = on ? nil : name }
                        } label: {
                            VStack(spacing: 8) {
                                Image(systemName: icon)
                                    .font(.title3)
                                    .frame(width: 62, height: 62)
                                    .foregroundStyle(on ? Theme.onInk : Theme.ink)
                                    .background { Circle().fill(on ? Theme.ink : Theme.surface).shadow(color: .black.opacity(0.05), radius: 6, y: 3) }
                                Text(name).font(.kCaption.weight(on ? .semibold : .regular)).foregroundStyle(Theme.ink).lineLimit(1)
                            }
                            .frame(width: 72)
                        }
                        .buttonStyle(.plain)
                        .accessibilityAddTraits(on ? .isSelected : [])
                    }
                }
                .padding(.horizontal)
                .padding(.vertical, 2)
            }
        }
    }

    private var popularRow: some View {
        VStack(alignment: .leading, spacing: 12) {
            sectionTitle("ยอดนิยมใกล้คุณ")
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 14) {
                    ForEach(popular) { s in
                        NavigationLink(value: Route.shop(s.id)) { PopularCard(shop: s) }
                            .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal)
                .padding(.vertical, 6)
            }
        }
    }

    private var menuResults: some View {
        VStack(alignment: .leading, spacing: 10) {
            sectionTitle("เมนูที่ตรงกับ \"\(q)\"")
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 12) {
                    ForEach(hits.sorted { ($0.shopOpen && $0.available ? 1 : 0) > ($1.shopOpen && $1.available ? 1 : 0) }.prefix(20)) { h in
                        NavigationLink(value: Route.shop(h.shopId)) {
                            VStack(alignment: .leading, spacing: 4) {
                                RemoteImage(path: h.imageUrl)
                                    .frame(width: 140, height: 96)
                                    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                                Text(h.name).font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.ink).lineLimit(1)
                                Text(h.shopName).font(.kCaption).foregroundStyle(Theme.muted).lineLimit(1)
                                Text(!h.available ? "หมดแล้ว" : !h.shopOpen ? "ร้านปิดอยู่" : baht(h.price))
                                    .font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.ink)
                            }
                            .frame(width: 140)
                            .padding(10)
                            .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.radius, style: .continuous))
                            .opacity(h.shopOpen && h.available ? 1 : 0.55)
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal)
            }
        }
    }

    private func shopList(_ shown: [ShopSummary]) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text(cuisine ?? "ร้านทั้งหมด").font(.kTitle3).foregroundStyle(Theme.ink)
                Spacer()
                if loc.location == nil {
                    Button { loc.request() } label: { Label("แสดงระยะทาง", systemImage: "location") }
                        .font(.kSubheadline.weight(.medium)).foregroundStyle(Theme.brand)
                }
            }
            if let e = loc.error {
                Text(e).font(.kFootnote).foregroundStyle(Theme.muted)
                if loc.isDenied { SettingsLinkButton() }
            }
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
            // สร้างการ์ดครบตั้งแต่เปิดหน้า: วัดแล้ว LazyVStack สร้างการ์ดระหว่างเลื่อน ทำให้ main thread งานเพิ่ม ~1.5 เท่าและเฟรมหลุดมากกว่า
            // (รูปบนการ์ดย่อแล้วจึงไม่กินหน่วยความจำ · ถ้าร้านเกินหลักร้อยค่อยแบ่งหน้า)
            let layout = screen.wide ? AnyLayout(CardColumns(minWidth: 320, spacing: 12)) : AnyLayout(VStackLayout(spacing: 12))
            layout {
                ForEach(adShops(shown).map { s in AdSlot(shop: s) }) { slot in
                    NavigationLink(value: Route.shop(slot.shop.id)) {
                        ShopCard(shop: slot.shop, distance: loc.distanceText(lat: slot.shop.lat, lng: slot.shop.lng), fav: favorites.ids.contains(slot.shop.id), ad: true) {
                            if session.isLoggedIn { favorites.toggle(slot.shop.id) } else { showLogin = true }
                        }
                    }
                    .buttonStyle(.plain)
                    .simultaneousGesture(TapGesture().onEnded { Ads.tapAdCard(slot.shop.id) })
                    .columnItem()
                }
                ForEach(shown) { s in
                    NavigationLink(value: Route.shop(s.id)) {
                        ShopCard(shop: s, distance: loc.distanceText(lat: s.lat, lng: s.lng), fav: favorites.ids.contains(s.id)) {
                            if session.isLoggedIn { favorites.toggle(s.id) } else { showLogin = true }
                        }
                    }
                    .buttonStyle(.plain)
                    .columnItem()
                }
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
        // ร้านเปิดก่อนเสมอ → (เลือกเรียง) รอน้อยสุด / ใกล้สุด → ระยะใกล้ (โฆษณาไม่ดันลำดับ ขึ้นเป็นการ์ดแยกด้านบนแทน)
        // (คิดระยะครั้งเดียวต่อร้าน ไม่คิดใหม่ทุกคู่ที่เทียบ)
        return list.map { ($0, loc.distance(lat: $0.lat, lng: $0.lng) ?? 1e9) }.sorted { x, y in
            let a = x.0, b = y.0
            if a.isOpen != b.isOpen { return a.isOpen }
            if sortBy == "wait", a.waitMinutes != b.waitMinutes { return a.waitMinutes < b.waitMinutes }
            return x.1 < y.1
        }.map(\.0)
    }

    private func load() async {
        error = nil
        async let b: BannersResponse? = try? APIClient.shared.fetch("/banners", keep: true)
        do {
            var list: [ShopSummary] = try await APIClient.shared.fetch("/shops", as: ShopsResponse.self, keep: true).shops
            if session.user?.isDemo == true, let demo: ShopsResponse = try? await APIClient.shared.get("/demo/shops") {
                list = demo.shops + list
            }
            // ข้อมูลเหมือนเดิม = ไม่ต้องวาดใหม่ (กลับมาหน้านี้แล้วเลื่อนได้เลยไม่สะดุด)
            if shops != list { shops = list }
        } catch {
            self.error = error.localizedDescription
        }
        let next = await b?.banners ?? banners
        let first = Ads.firstSeen()
        if seen != first { seen = first }
        if next.contains(where: { dice[$0.id] == nil }) { dice.merge(Self.roll(next)) { old, _ in old } }
        if banners != next { banners = next }
    }

    private static func roll(_ list: [Banner]) -> [String: Double] {
        Dictionary(list.map { ($0.id, Double.random(in: 0..<1)) }) { a, _ in a }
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

}

/// ช่องการ์ดโฆษณา (id แยกจากการ์ดปกติของร้านเดียวกัน)
private struct AdSlot: Identifiable {
    let shop: ShopSummary
    var id: String { "ad-" + shop.id }
}

/// การ์ดร้านในรายการ: แถวเล็ก รูปซ้าย ข้อมูลขวา หัวใจมุมขวา
struct ShopCard: View {
    let shop: ShopSummary
    let distance: String?
    let fav: Bool
    var ad = false
    let onFav: () -> Void

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            RemoteImage(path: shop.imageUrl, placeholder: shop.name)
                .frame(width: 84, height: 84)
                .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                .overlay(alignment: .bottomLeading) {
                    if !shop.isOpen { Pill(text: "ปิดอยู่", tone: .dark).padding(5) }
                }
            VStack(alignment: .leading, spacing: 5) {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text(shop.name).font(.kHeadline).foregroundStyle(Theme.ink).lineLimit(1)
                    if ad { Tag(text: "โฆษณา") }
                    Spacer(minLength: 0)
                    RatingLabel(rating: shop.rating, count: shop.ratingCount)
                }
                Text([shop.cuisine ?? shop.description, distance].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · "))
                    .font(.kFootnote).foregroundStyle(Theme.muted).lineLimit(1)
                HStack(spacing: 6) {
                    InfoChip(icon: "clock", text: shop.isOpen ? (shop.queueCount > 0 ? "\(shop.queueCount) คิว · ~\(shop.waitMinutes) นาที" : "\(shop.prepMinutes) นาที") : "ปิดอยู่",
                             tone: shop.queueCount > 0 ? .warn : .ok)
                    if shop.methods.delivery { InfoChip(icon: "bicycle", text: "ร้านส่ง", tone: .brand) }
                    else if shop.methods.pickup { InfoChip(icon: "bag", text: "รับที่ร้าน", tone: .neutral) }
                }
                if shop.methods.delivery, let d = shop.delivery?.text, !d.isEmpty {
                    Text(d).font(.kCaption).foregroundStyle(Theme.muted).lineLimit(1)
                }
            }
            Button(action: onFav) {
                HeartIcon(on: fav)
                    .font(.body.weight(.semibold))
                    .frame(width: 36, height: 36)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(fav ? "เอา \(shop.name) ออกจากร้านโปรด" : "เก็บ \(shop.name) เป็นร้านโปรด")
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cardSurface(radius: Theme.radius, shadow: 0.05, blur: 8, y: 3)
        .opacity(shop.isOpen ? 1 : 0.7)
    }
}

/// การ์ดเล็กในแถวยอดนิยม
struct PopularCard: View {
    let shop: ShopSummary
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            RemoteImage(path: shop.imageUrl)
                .frame(width: 170, height: 110)
                .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            Text(shop.name).font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.ink).lineLimit(1)
            HStack(spacing: 6) {
                if let r = shop.rating {
                    Label(String(format: "%.1f", r), systemImage: "star.fill").labelStyle(.titleAndIcon)
                        .font(.kCaption.weight(.semibold)).foregroundStyle(Theme.ink)
                }
                Text("· \(shop.waitMinutes) นาที").font(.kCaption).foregroundStyle(Theme.muted)
            }
            if shop.methods.delivery {
                Text("มีส่ง").font(.kCaption.weight(.semibold)).foregroundStyle(Theme.ok)
            } else {
                Text(shop.methods.dinein ? "กินที่ร้านได้" : "รับที่ร้าน").font(.kCaption).foregroundStyle(Theme.muted)
            }
        }
        .frame(width: 170)
        .padding(10)
        .cardSurface(radius: Theme.radius, shadow: 0.06, blur: 10, y: 4)
    }
}

/// ป้ายเล็กบนรูป
struct Pill: View {
    enum Tone { case dark, light }
    let text: String
    let tone: Tone
    var body: some View {
        Text(text)
            .font(.kCaption2.weight(.semibold))
            .padding(.horizontal, 8).padding(.vertical, 4)
            .foregroundStyle(tone == .dark ? .white : Theme.ink)
            .background(tone == .dark ? AnyShapeStyle(Color.black.opacity(0.65)) : AnyShapeStyle(.regularMaterial), in: Capsule())
    }
}

/// ชิปข้อมูล (ไอคอน + ข้อความ)
struct InfoChip: View {
    enum Tone { case ok, warn, brand, neutral }
    let icon: String
    let text: String
    var tone: Tone = .neutral
    var body: some View {
        Label(text, systemImage: icon)
            .labelStyle(.titleAndIcon)
            .font(.kCaption.weight(.medium))
            .padding(.horizontal, 8).padding(.vertical, 4)
            .foregroundStyle(fg)
            .background(bg, in: Capsule())
            .lineLimit(1)
    }
    private var fg: Color { tone == .ok ? Theme.ok : tone == .warn ? Theme.warn : tone == .brand ? Theme.ink : Theme.muted }
    private var bg: Color { tone == .ok ? Theme.okBg : tone == .warn ? Theme.warnBg : tone == .brand ? Theme.fill : Theme.fill }
}

struct Tag: View {
    let text: String
    var body: some View {
        Text(text)
            .font(.kCaption2.weight(.semibold))
            .padding(.horizontal, 6).padding(.vertical, 2)
            .foregroundStyle(Theme.muted)
            .background(Theme.fill, in: RoundedRectangle(cornerRadius: 6))
    }
}

/// ทางเข้าจับฉลาก (เขย่าปิ่นโต ได้ร้านเดียว)
struct SpinEntry: View {
    /// จอกว้าง: การ์ดสูงเท่าแบนเนอร์ ปิ่นโตอยู่บน
    var tall = false
    var body: some View {
        if tall { column } else { row }
    }

    private var column: some View {
        VStack(spacing: 10) {
            PintoDrawing().frame(width: 66, height: 80)
            Text("คิดไม่ออก? เขย่าปิ่นโตเลย").font(.kHeadline).foregroundStyle(Theme.ink)
            Text("ได้ร้านเดียวไปเลย").font(.kFootnote).foregroundStyle(Theme.muted)
        }
        .multilineTextAlignment(.center)
        .padding(14)
        .frame(maxWidth: .infinity, minHeight: 220)
        .cardSurface(radius: 22, shadow: 0.05, blur: 10, y: 4)
    }

    private var row: some View {
        HStack(spacing: 14) {
            PintoDrawing()
                .frame(width: 44, height: 52)
                .frame(width: 56, height: 52)
            VStack(alignment: .leading, spacing: 2) {
                Text("คิดไม่ออก? เขย่าปิ่นโตเลย").font(.kHeadline).foregroundStyle(Theme.ink)
                Text("เขย่าเครื่องหรือแตะปิ่นโต ได้ร้านเดียวไปเลย").font(.kFootnote).foregroundStyle(Theme.muted)
            }
            Spacer()
            Image(systemName: "chevron.right").foregroundStyle(Theme.muted)
        }
        .card()
    }
}

/// แบนเนอร์ใหญ่ด้านบน: โฆษณาร้าน (เลื่อนเองทุก 6 วินาที) · ไม่มีโฆษณา = การ์ดแนะนำของแอป
struct PromoCarousel: View {
    let banners: [Banner]
    @State private var index = 0
    /// แบนเนอร์ที่ขึ้นในกรอบแล้วแต่ยังไม่ได้ส่งยอดแสดง
    @State private var pending: Set<String> = []
    @Environment(\.screen) private var screen
    private var height: CGFloat { screen.wide ? 220 : 170 }
    private let timer = Timer.publish(every: 6, on: .main, in: .common).autoconnect()

    var body: some View {
        Group {
            if banners.isEmpty {
                houseCard
            } else {
                TabView(selection: $index) {
                    ForEach(Array(banners.enumerated()), id: \.element.id) { i, b in
                        NavigationLink(value: Route.shop(b.shopId)) {
                            ZStack(alignment: .bottomLeading) {
                                RemoteImage(path: b.imageUrl, size: .full)
                                LinearGradient(colors: [.clear, .black.opacity(0.6)], startPoint: .center, endPoint: .bottom)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(b.shopName.replacingOccurrences(of: " [ตัวอย่าง]", with: ""))
                                        .font(.kTitle3).foregroundStyle(.white)
                                    Text("แตะเพื่อดูร้าน").font(.kCaption).foregroundStyle(.white.opacity(0.85))
                                }
                                .padding(16)
                            }
                            .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                            .overlay(alignment: .topTrailing) { Pill(text: "โฆษณา", tone: .light).padding(10) }
                            .padding(.horizontal)
                        }
                        .buttonStyle(.plain)
                        .simultaneousGesture(TapGesture().onEnded { Ads.tapBanner(b.id) })
                        .tag(i)
                        .accessibilityLabel("โฆษณา \(b.shopName) (\(i + 1) จาก \(banners.count))")
                    }
                }
                .tabViewStyle(.page(indexDisplayMode: banners.count > 1 ? .automatic : .never))
                .onReceive(timer) { _ in
                    guard banners.count > 1 else { return }
                    withAnimation(.easeInOut(duration: 0.45)) { index = (index + 1) % banners.count }
                }
                // ยอดแสดง: นับรูปที่ขึ้นในกรอบ · ส่งรวมหลังนิ่ง 8 วิ หรือตอนออกจากหน้า (คิดเงินแบนเนอร์แบบต่อครั้งที่แสดง)
                .task(id: "\(index)|\(banners.map(\.id).joined(separator: ","))") {
                    if banners.indices.contains(index) { pending.insert(banners[index].id) }
                    try? await Task.sleep(nanoseconds: 8_000_000_000)
                    if Task.isCancelled { return }
                    Ads.flushViews(pending); pending = []
                }
                .onAppear { if let first = banners.first { Ads.noteFirstSeen(first.id) } }
                .onDisappear { Ads.flushViews(pending); pending = [] }
                .onChange(of: banners.map(\.id)) { _, ids in
                    if index >= ids.count { index = 0 }
                    if let first = ids.first { Ads.noteFirstSeen(first) }
                }
            }
        }
        // แบนเนอร์สูงคงที่ ส่วนการ์ดของแอปสูงตามข้อความ (ตัวอักษรใหญ่ก็ไม่ถูกตัด)
        .frame(height: banners.isEmpty ? nil : height)
    }

    private var houseCard: some View {
        NavigationLink(destination: SpinView()) {
            HStack(alignment: .center) {
                VStack(alignment: .leading, spacing: 8) {
                    Text("สั่งล่วงหน้า\nไม่ต้องยืนรอคิว").font(.kTitle2).foregroundStyle(Theme.ink)
                        .fixedSize(horizontal: false, vertical: true)
                    Text("ไม่รู้จะกินอะไร ลองเขย่าสุ่ม").font(.kFootnote).foregroundStyle(Theme.muted)
                    Text("ลองเลย")
                        .font(.kSubheadline.weight(.semibold))
                        .padding(.horizontal, 14).padding(.vertical, 6)
                        .background(Theme.brand, in: Capsule())
                        .foregroundStyle(.white)
                }
                Spacer(minLength: 8)
                Image("Logo").resizable().scaledToFit().frame(width: 84)
                    .rotationEffect(.degrees(-8))
                    .shadow(color: .black.opacity(0.12), radius: 8, y: 4)
            }
            .padding(20)
            .frame(maxWidth: .infinity, minHeight: height)
            .cardSurface(radius: 22, shadow: 0.05, blur: 10, y: 4)
            .padding(.horizontal)
        }
        .buttonStyle(.plain)
    }
}
