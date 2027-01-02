import SwiftUI

/// หน้าร้าน: รูป ชื่อ คะแนน คิว วิธีรับ โปร · หมวดเมนู · เมนู (+ ตัวเลือก) · แถบตะกร้าด้านล่าง
struct ShopView: View {
    let shopId: String
    @EnvironmentObject var cart: CartStore
    @EnvironmentObject var favorites: FavoritesStore
    @EnvironmentObject var session: Session
    @State var data: ShopDetail?
    @State var error: String?
    @State var category = "all"
    @State var picking: MenuItem?
    /// เมนูที่แตะมาจากการ์ดร้าน: เปิดให้เลือกครั้งเดียวเมื่อเมนูมาแล้ว
    @State private var opens: String?
    @State var showLogin = false
    @State var confirmBlock = false
    @Environment(\.dismiss) var dismiss
    @Environment(\.screen) var screen
    @Environment(\.inPane) private var inPane
    /// จอกว้าง: ค้นหาในร้าน และแผ่นข้อมูลร้าน
    @State private var find = ""
    @State private var finding = false
    @FocusState private var findFocus: Bool
    @State private var info = false
    private var wide: Bool { screen.wide && !inPane }

    /// อยู่ในกองหน้าตราบที่หน้านี้ยังไม่ถูกปิด (ตะกร้าใช้รู้ว่ากดกลับแล้วเจอเมนู)
    @State private var token: OpenShop

    /// เคยเปิดร้านนี้แล้ว = เห็นเมนูทันที แล้ว load() โหลดของใหม่มาแทน
    init(shopId: String, open item: String? = nil) {
        self.shopId = shopId
        _opens = State(initialValue: item)
        _token = State(initialValue: OpenShop(shopId))
        _data = State(initialValue: APIClient.shared.last("/shops/\(shopId)"))
    }

    // แบ่งเป็นสามช่วง: ต่อกันยาวเกินแล้ว Xcode ตรวจชนิดไม่ทัน
    private var page: some View {
        Group {
            if let data {
                if !screen.wide { phone(data) } else if wide { wideBody(data) } else { content(data) }
            } else if let error {
                ScrollView {
                    if !screen.wide {
                        HStack { Button { dismiss() } label: { RoundIcon(name: "chevron.left", glyph: 20) }.accessibilityLabel("กลับ"); Spacer() }.padding(.horizontal, 16)
                    }
                    LoadError(message: error) {
                        self.error = nil
                        await load()
                    }
                }
            } else {
                opening
            }
        }
        .background(Theme.bgSoft)
    }

    private var barHidden: Bool { !screen.wide || (wide && data != nil) }

    private var framed: some View {
        page
        .notePage("ร้าน")
        .navigationTitle(data?.shop.name ?? "ร้าน")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(.hidden, for: .tabBar)
        .toolbar(barHidden ? .hidden : .automatic, for: .navigationBar)
        .toolbar {
            if data != nil {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        if session.isLoggedIn { favorites.toggle(shopId) } else { showLogin = true }
                    } label: {
                        HeartIcon(on: favorites.ids.contains(shopId), off: Theme.brand)
                    }
                    .accessibilityLabel(favorites.ids.contains(shopId) ? "เอาออกจากร้านโปรด" : "เก็บเป็นร้านโปรด")
                }
                if session.isLoggedIn {
                    ToolbarItem(placement: .topBarTrailing) {
                        Menu {
                            Button("บล็อกร้านนี้", systemImage: "hand.raised", role: .destructive) { confirmBlock = true }
                        } label: {
                            Image(systemName: "ellipsis.circle").foregroundStyle(Theme.ink)
                        }
                        .accessibilityLabel("ตัวเลือกร้าน")
                    }
                }
            }
        }
        .confirmationDialog("บล็อกร้านนี้?", isPresented: $confirmBlock, titleVisibility: .visible) {
            Button("บล็อกร้านนี้", role: .destructive) {
                Task {
                    do {
                        try await Safety.block(shopId: shopId)
                        dismiss()
                    } catch {
                        self.error = error.localizedDescription
                    }
                }
            }
        } message: {
            Text("ร้านจะไม่แสดงในหน้าแรกกับการสุ่ม ส่งข้อความหาคุณไม่ได้ และข้อความเดิมจากร้านจะถูกซ่อน เลิกบล็อกได้ที่ บัญชี")
        }
    }

    private func picks(wide on: Bool) -> Binding<MenuItem?> {
        Binding(get: { screen.wide == on ? picking : nil }, set: { picking = $0 })
    }

    var body: some View {
        framed
        .task { Funnel.track("view_shop"); await load() }
        .sensoryFeedback(.success, trigger: cart.count(shopId)) { old, new in new > old }
        .sensoryFeedback(.impact(weight: .light), trigger: cart.count(shopId)) { old, new in new < old }
        .sensoryFeedback(.impact(weight: .light), trigger: favorites.ids.contains(shopId))
        .sensoryFeedback(.selection, trigger: category)
        .sheet(item: picks(wide: true)) { item in
            ItemSheet(item: item, deal: data?.deals?[item.id], favorite: wide && favorites.menusAvailable ? favorites.menuIds.contains(item.id) : nil,
                      onFavorite: { if session.isLoggedIn { favorites.toggleMenu(item.id) } }) { choices, note, qty in
                cart.add(shopId: shopId, item: item, choices: choices, note: note, qty: qty)
            }
            .presentationDetents(wide ? [.large] : [.medium, .large])
            .solidSheet()
        }
        // มือถือ: เลื่อนขึ้นเต็มจอ
        .fullScreenCover(item: picks(wide: false)) { item in
            PhoneItemSheet(item: item, deal: data?.deals?[item.id], cuisine: data?.shop.cuisine, open: data?.shop.isOpen == true) { choices, note, qty in
                cart.add(shopId: shopId, item: item, choices: choices, note: note, qty: qty)
            }
        }
        .sheet(isPresented: $showLogin) { LoginView() }
    }

    /// ระหว่างรอเมนู: รูปและชื่อร้านที่รู้แล้วจากหน้าแรก (ไม่ต้องเห็นหน้าว่าง)
    private var opening: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                if let s = APIClient.shared.last("/shops", as: ShopsResponse.self)?.shops.first(where: { $0.id == shopId }) {
                    RemoteImage(path: s.imageUrl, size: .full)
                        .frame(height: 210)
                        .frame(maxWidth: .infinity)
                        .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
                    VStack(alignment: .leading, spacing: 10) {
                        Text(s.name).font(.kTitle2).foregroundStyle(Theme.ink)
                        if !s.description.isEmpty { Text(s.description).font(.kSubheadline).foregroundStyle(Theme.muted) }
                    }
                } else {
                    Bone(height: 210, radius: 24)
                }
                MenuBones()
            }
            .padding()
        }
    }

    private func content(_ d: ShopDetail) -> some View {
        let shop = d.shop
        let items = d.items.filter { category == "all" || $0.categoryId == category }
        return ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                RemoteImage(path: shop.imageUrl, size: .full)
                    .frame(height: 210)
                    .frame(maxWidth: .infinity)
                    .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))

                VStack(alignment: .leading, spacing: 10) {
                    Text(shop.name).font(.kTitle2).foregroundStyle(Theme.ink)
                    if !shop.description.isEmpty { Text(shop.description).font(.kSubheadline).foregroundStyle(Theme.muted) }
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            if let r = shop.rating {
                                InfoChip(icon: "star.fill", text: String(format: "%.1f", r) + ((shop.ratingCount ?? 0) > 0 ? " (\(shop.ratingCount ?? 0))" : ""), tone: .warn)
                            }
                            InfoChip(icon: "clock", text: shop.isOpen ? shop.queueText : "ปิดอยู่",
                                     tone: shop.isOpen ? .ok : .neutral)
                            if shop.methods.pickup { InfoChip(icon: "bag", text: "รับที่ร้าน") }
                            if shop.methods.delivery { InfoChip(icon: "bicycle", text: "ร้านส่ง", tone: .brand) }
                            if shop.methods.dinein { InfoChip(icon: "fork.knife", text: "กินที่ร้าน") }
                        }
                    }
                    ShopStatusExtras(shop: shop)
                    if shop.methods.delivery, let t = shop.delivery?.text, !t.isEmpty {
                        Label(t, systemImage: "shippingbox").font(.kFootnote).foregroundStyle(Theme.muted)
                    }
                }

                if let promos = d.promos, !promos.isEmpty {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 10) {
                            ForEach(promos) { p in
                                VStack(alignment: .leading, spacing: 4) {
                                    Label(p.name, systemImage: "tag.fill").font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.ink)
                                    if let t = p.text { Text(t).font(.kFootnote).foregroundStyle(Theme.ink).lineLimit(2) }
                                }
                                .padding(12)
                                .frame(width: 230, alignment: .leading)
                                .background(Theme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                                .opacity(p.available == false ? 0.5 : 1)
                            }
                        }
                    }
                }

                if !shop.isOpen && shop.closure?.now != true {
                    NoteBox(text: "ร้านปิดอยู่ ดูเมนูได้ แต่ยังสั่งไม่ได้", tone: .warn)
                }

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        Chip(title: "ทั้งหมด", on: category == "all") { category = "all" }
                        ForEach(d.categories) { c in Chip(title: c.name, on: category == c.id) { category = c.id } }
                    }
                }

                LazyVStack(spacing: 12) {
                    ForEach(items) { item in
                        MenuRow(
                            item: item,
                            deal: d.deals?[item.id],
                            qty: cart.qty(of: item.id, in: shopId),
                            enabled: shop.isOpen && item.isAvailable,
                            onAdd: {
                                if item.hasOptions { picking = item } else { cart.add(shopId: shopId, item: item) }
                            },
                            onRemove: { cart.removeOne(shopId: shopId, itemId: item.id) },
                            favorite: favorites.menusAvailable ? favorites.menuIds.contains(item.id) : nil,
                            onFavorite: {
                                if session.isLoggedIn { favorites.toggleMenu(item.id) } else { showLogin = true }
                            }
                        )
                    }
                }
                if let h = shop.hours, h.auto { HoursTable(hours: h) }
                if let lat = shop.lat, let lng = shop.lng {
                    // เปิดแผนที่เมื่อเลื่อนมาถึงเท่านั้น
                    LazyVStack(alignment: .leading, spacing: 8) {
                        Text("ที่ตั้งร้าน").font(.kHeadline).foregroundStyle(Theme.ink)
                        PlaceMap(point: MapPoint(lat: lat, lng: lng))
                    }
                }
                if (shop.ratingCount ?? 0) > 0 { ReviewsSection(shopId: shop.id, count: shop.ratingCount ?? 0) }
            }
            .padding()
            .padding(.bottom, 24)
        }
        .safeAreaInset(edge: .bottom) {
            if cart.count(shopId) > 0 {
                NavigationLink(value: Route.checkout(shopId)) {
                    HStack {
                        Text("\(cart.count(shopId))")
                            .font(.kSubheadline.bold())
                            .frame(minWidth: 30, minHeight: 30)
                            .background(.white.opacity(0.25), in: Circle())
                        Text("ดูตะกร้า").font(.kHeadline)
                        Spacer()
                        SoftPrice(value: cart.total(shopId)).font(.kHeadline)
                    }
                    .padding(.horizontal, 18)
                    .frame(height: 58)
                    .foregroundStyle(.white)
                    .background(Theme.brand, in: Capsule())
                    .shadow(color: Theme.brand.opacity(0.3), radius: 12, y: 6)
                    .padding(.horizontal)
                    .padding(.bottom, 6)
                }
                .buttonStyle(.plain)
                .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .animation(.snappy, value: cart.count(shopId) > 0)
    }

    private func load() async {
        do {
            let next: ShopDetail = try await APIClient.shared.fetch("/shops/\(shopId)")
            if data != next { data = next }
            if let id = opens {
                opens = nil
                if next.shop.isOpen, let item = next.items.first(where: { $0.id == id }), item.isAvailable { picking = item }
            }
        } catch {
            self.error = error.localizedDescription
        }
    }
}

// MARK: - จอกว้าง (แบบ C2-Shop / C2-ShopP): หมวด | เมนู | ตะกร้าและการสั่ง

extension ShopView {
    private func wideBody(_ d: ShopDetail) -> some View {
        let shop = d.shop
        return VStack(spacing: 0) {
            PageHeader(title: shop.name) {
                if let r = shop.rating {
                    Button { info = true } label: { Badge(String(format: "%.1f", r) + ((shop.ratingCount ?? 0) > 0 ? " จาก \(shop.ratingCount ?? 0) รีวิว" : ""), .warn, size: 14) }
                }
                Badge(shop.isOpen ? shop.queueText : "ปิดอยู่", shop.isOpen ? .ok : .bad, size: 14, icon: "clock")
                if screen.roomy, shop.isOpen, let t = closesAt(shop) { Badge("เปิดถึง \(t)", size: 14) }
            } actions: {
                if finding {
                    HStack(spacing: 8) {
                        Image(systemName: "magnifyingglass").foregroundStyle(Theme.muted)
                        TextField("", text: $find, prompt: Text("ค้นหาในร้าน").foregroundStyle(Theme.muted)).focused($findFocus).submitLabel(.search)
                        Button { find = ""; finding = false } label: { Image(systemName: "xmark").foregroundStyle(Theme.muted).frame(width: 32, height: 44).contentShape(Rectangle()) }
                            .accessibilityLabel("ปิดการค้นหา")
                    }
                    .font(.b(16)).padding(.leading, 16).padding(.trailing, 6)
                    .frame(width: 230, height: 48)
                    .background(Theme.surface, in: Capsule()).overlay(Capsule().stroke(Theme.hair))
                } else {
                    Button { finding = true; findFocus = true } label: { Image(systemName: "magnifyingglass").round() }.accessibilityLabel("ค้นหาในร้าน")
                }
                NavigationLink(value: Route.ask(shop: shopId, name: d.shop.name)) { Image(systemName: "bubble.left").round() }.accessibilityLabel("ถามร้าน")
                ShareLink(item: Config.siteOrigin.appendingPathComponent("s/\(shopId)")) { Image(systemName: "square.and.arrow.up").round() }.accessibilityLabel("แชร์ร้าน")
                Button {
                    if session.isLoggedIn { favorites.toggle(shopId) } else { showLogin = true }
                } label: { HeartIcon(on: favorites.ids.contains(shopId), off: Theme.ink).round() }
                    .accessibilityLabel(favorites.ids.contains(shopId) ? "เอาออกจากร้านโปรด" : "เก็บเป็นร้านโปรด")
            }
            HStack(alignment: .top, spacing: Screen.gap) {
                if screen.roomy { wideSide(d).frame(width: 168) }
                wideMenu(d)
                CheckoutView(shopId: shopId, panel: true)
                    .panel()
                    .frame(width: cartWidth)
            }
            .padding(.horizontal, Screen.edge)
        }
        .background(Theme.bgSoft.ignoresSafeArea())
        .sheet(isPresented: $info) { ShopInfoSheet(detail: d, onBlock: session.isLoggedIn ? { info = false; confirmBlock = true } : nil) }
    }

    private var cartWidth: CGFloat { screen.roomy ? 370 : min(364, screen.pane * 0.46) }
    /// จำนวนคอลัมน์เมนูคิดจากความกว้างที่เหลือจริง การ์ดกว้างอย่างน้อย 250
    private var menuColumns: Int {
        let left = screen.pane - cartWidth - Screen.gap - (screen.roomy ? 168 + Screen.gap : 0)
        return max(1, Int((left + 8) / 258))
    }

    private func closesAt(_ shop: ShopDetail.Shop) -> String? {
        guard let h = shop.hours, h.auto, let slot = ShopTime.currentSlot(h, Int(Date().timeIntervalSince1970)) else { return nil }
        return ShopTime.fmt(slot[1] % 1440)
    }

    /// ซ้าย: รูปร้าน หมวด ข้อมูลร้าน
    private func wideSide(_ d: ShopDetail) -> some View {
        VStack(spacing: 10) {
            RemoteImage(path: d.shop.imageUrl, size: .full).frame(height: 126)
                .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
            ScrollView(showsIndicators: false) {
                VStack(spacing: 4) {
                    categoryRow("all", "ทั้งหมด", d.items.count)
                    ForEach(d.categories) { c in categoryRow(c.id, c.name, d.items.filter { $0.categoryId == c.id }.count) }
                }
            }
            .scrollBounceBehavior(.basedOnSize)
            Button { info = true } label: {
                VStack(alignment: .leading, spacing: 4) {
                    if d.shop.methods.delivery, let t = d.shop.delivery?.text, !t.isEmpty { Text(t).font(.b(14, .semibold)).foregroundStyle(Theme.ink) }
                    Text([d.shop.methods.pickup ? "รับที่ร้าน" : nil, d.shop.methods.dinein ? "กินที่ร้าน" : nil].compactMap { $0 }.joined(separator: " และ") + "ได้")
                        .font(.b(13)).foregroundStyle(Theme.muted)
                        .opacity(d.shop.methods.pickup || d.shop.methods.dinein ? 1 : 0)
                    Text("ดูข้อมูลร้านและรีวิว").font(.b(13, .semibold)).foregroundStyle(Theme.brandDark)
                }
                .multilineTextAlignment(.leading)
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Theme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Theme.hair))
            }
            .buttonStyle(.plain)
        }
        .padding(.bottom, 12)
    }

    private func categoryRow(_ id: String, _ name: String, _ count: Int) -> some View {
        let on = category == id
        return Button { category = id } label: {
            HStack {
                Text(name).font(.b(15, .semibold)).lineLimit(2).multilineTextAlignment(.leading)
                Spacer(minLength: 4)
                Text("\(count)").font(.b(14, .medium))
            }
            .foregroundStyle(on ? Theme.onInk : Theme.ink)
            .padding(.horizontal, 14)
            .frame(maxWidth: .infinity, minHeight: 52)
            .background(on ? Theme.ink : .clear, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(name) \(count) เมนู")
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    /// กลาง: เมนู · แตะ + ใส่ตะกร้า แตะชื่อเลือกตัวเลือกและหมายเหตุ
    private func wideMenu(_ d: ShopDetail) -> some View {
        let word = find.trimmingCharacters(in: .whitespaces).lowercased()
        let items = d.items.filter { (category == "all" || !word.isEmpty || $0.categoryId == category) && (word.isEmpty || $0.name.lowercased().contains(word) || ($0.description ?? "").lowercased().contains(word)) }
        return ScrollView(showsIndicators: false) {
            VStack(alignment: .leading, spacing: 8) {
                if !screen.roomy {
                    Button { info = true } label: {
                        RemoteImage(path: d.shop.imageUrl, size: .full).frame(height: 150)
                            .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("ข้อมูลร้านและรีวิว")
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 6) {
                            Chip(title: "ทั้งหมด", on: category == "all") { category = "all" }
                            ForEach(d.categories) { c in Chip(title: c.name, on: category == c.id) { category = c.id } }
                        }
                    }
                }
                ShopClosures(shop: d.shop)
                if !d.shop.isOpen && d.shop.closure?.now != true { NoteBox(text: ShopTime.openLine(d.shop) + " ดูเมนูได้ แต่ยังสั่งไม่ได้", tone: .warn) }
                if let error { ErrorBanner(message: error) }
                if let promos = d.promos, !promos.isEmpty {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 6) {
                            ForEach(promos) { p in Badge([p.name, p.text].compactMap { $0 }.joined(separator: " "), .brand, size: 13, icon: "tag.fill").opacity(p.available == false ? 0.5 : 1) }
                        }
                    }
                }
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8, alignment: .top), count: menuColumns), spacing: 8) {
                    ForEach(items) { item in
                        MenuCell(item: item, deal: d.deals?[item.id], qty: cart.qty(of: item.id, in: shopId), open: d.shop.isOpen,
                                 favorite: favorites.menuIds.contains(item.id)) {
                            if item.hasOptions { picking = item } else { cart.add(shopId: shopId, item: item) }
                        } onOpen: { picking = item }
                    }
                }
                if items.isEmpty { Text("ไม่เจอเมนูนี้ในร้าน").font(.kSubheadline).foregroundStyle(Theme.muted).frame(maxWidth: .infinity).padding(.vertical, 40) }
            }
            .frame(maxWidth: .infinity)
            .padding(.bottom, 32)
        }
        .frame(maxWidth: .infinity)
        .scrollDismissesKeyboard(.immediately)
    }
}

/// การ์ดเมนูบนจอกว้าง: + ใส่ตะกร้า · อยู่ในตะกร้าแล้วขึ้นกรอบส้มและจำนวน
private struct MenuCell: View {
    let item: MenuItem
    let deal: Deal?
    let qty: Int
    let open: Bool
    let favorite: Bool
    let onAdd: () -> Void
    let onOpen: () -> Void

    var body: some View {
        let ok = item.isAvailable
        HStack(spacing: 10) {
            Button(action: onOpen) {
                HStack(spacing: 10) {
                    if item.imageUrl != nil {
                        RemoteImage(path: item.imageUrl).frame(width: 64, height: 64).clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                    }
                    VStack(alignment: .leading, spacing: 0) {
                        HStack(spacing: 5) {
                            Text(item.name).font(.b(16, .semibold)).lineLimit(2).multilineTextAlignment(.leading)
                            if favorite { Image(systemName: "heart.fill").font(.system(size: 12)).foregroundStyle(Theme.brand).accessibilityLabel("เมนูโปรด") }
                        }
                        HStack(spacing: 6) {
                            if let deal, deal.kind == "item", deal.saving > 0 {
                                Text(baht(item.price - deal.saving)).font(.b(15, .bold))
                                Text(baht(item.price)).font(.b(13)).strikethrough().foregroundStyle(Theme.muted)
                            } else { Text(baht(item.price)).font(.b(15, .bold)) }
                            if let deal, deal.kind == "bogo" { Tag(text: "ซื้อ 1 แถม 1") }
                        }
                    }
                    .foregroundStyle(ok ? Theme.ink : Theme.muted)
                    Spacer(minLength: 0)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(Rectangle())
            }
            .disabled(!ok || !open)
            .accessibilityHint("เลือกตัวเลือก หมายเหตุ และจำนวน")
            if !ok { Badge("หมด", .bad) } else {
                Button(action: onAdd) {
                    Group {
                        if qty > 0 { Text("\(qty)").font(.b(16, .bold)).contentTransition(.numericText()) } else { Image(systemName: "plus").font(.system(size: 18, weight: .semibold)) }
                    }
                    .foregroundStyle(qty > 0 ? .white : Theme.onInk)
                    .frame(width: 44, height: 44)
                    .background(qty > 0 ? Theme.brand : open ? Theme.ink : Theme.muted.opacity(0.5), in: Circle())
                    .contentShape(Circle())
                }
                .disabled(!open)
                .accessibilityLabel("เพิ่ม \(item.name)")
                .accessibilityValue(qty > 0 ? "\(qty) ในตะกร้า" : "")
            }
        }
        .buttonStyle(.plain)
        .animation(Motion.swap, value: qty)
        .padding(.leading, item.imageUrl == nil ? 14 : 8).padding(.trailing, 10).padding(.vertical, 6)
        .frame(maxWidth: .infinity, minHeight: 80)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(qty > 0 ? Theme.brand : Theme.hair, lineWidth: qty > 0 ? 2 : 1))
    }
}

/// ข้อมูลร้านบนจอกว้าง: คำแนะนำร้าน เวลาเปิด ที่ตั้ง รีวิว
private struct ShopInfoSheet: View {
    let detail: ShopDetail
    let onBlock: (() -> Void)?
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        let shop = detail.shop
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    if !shop.description.isEmpty { Text(shop.description).font(.kSubheadline).foregroundStyle(Theme.muted) }
                    ShopStatusExtras(shop: shop)
                    if shop.methods.delivery, let t = shop.delivery?.text, !t.isEmpty { Label(t, systemImage: "bicycle").font(.kSubheadline) }
                    if let lat = shop.lat, let lng = shop.lng { PlaceMap(point: MapPoint(lat: lat, lng: lng)) }
                    if let h = shop.hours, h.auto { HoursTable(hours: h) }
                    if (shop.ratingCount ?? 0) > 0 { ReviewsSection(shopId: shop.id, count: shop.ratingCount ?? 0) }
                    if let onBlock { Button("บล็อกร้านนี้", role: .destructive, action: onBlock).frame(maxWidth: .infinity, minHeight: 44) }
                }
                .padding()
            }
            .background(Theme.bgSoft)
            .navigationTitle(shop.name)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } } }
        }
    }
}

/// แถวเมนู: รูป ชื่อ ราคา ปุ่ม - จำนวน +
struct MenuRow: View {
    let item: MenuItem
    let deal: Deal?
    let qty: Int
    let enabled: Bool
    let onAdd: () -> Void
    let onRemove: () -> Void
    /// nil = ไม่แสดงปุ่มหัวใจ (ยังไม่ล็อกอินหรือเซิร์ฟเวอร์ยังไม่มีเมนูโปรด)
    var favorite: Bool? = nil
    var onFavorite: () -> Void = {}

    var body: some View {
        HStack(alignment: .center, spacing: 12) {
            if item.imageUrl != nil {
                RemoteImage(path: item.imageUrl)
                    .frame(width: 84, height: 84)
                    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
            VStack(alignment: .leading, spacing: 4) {
                Text(item.name).font(.kHeadline).foregroundStyle(Theme.ink).lineLimit(2)
                if let desc = item.description, !desc.isEmpty {
                    Text(desc).font(.kFootnote).foregroundStyle(Theme.muted).lineLimit(2)
                }
                HStack(spacing: 6) {
                    if let deal, deal.kind == "item", deal.saving > 0 {
                        Text(baht(item.price - deal.saving)).foregroundStyle(Theme.ink).font(.kHeadline)
                        Text(baht(item.price)).strikethrough().foregroundStyle(Theme.muted).font(.kFootnote)
                    } else {
                        Text(baht(item.price)).foregroundStyle(Theme.ink).font(.kHeadline)
                    }
                    if let deal, deal.kind == "bogo" { Tag(text: "ซื้อ 1 แถม 1") }
                    if item.hasOptions { Text("มีตัวเลือก").font(.kCaption).foregroundStyle(Theme.muted) }
                }
                if !item.isAvailable { Text("หมดแล้ว").font(.kFootnote.weight(.semibold)).foregroundStyle(Theme.bad) }
            }
            Spacer(minLength: 0)
            HStack(spacing: 8) {
                if let favorite {
                    Button(action: onFavorite) {
                        HeartIcon(on: favorite)
                            .font(.body)
                            .frame(width: 30, height: 34)
                    }
                    .accessibilityLabel(favorite ? "เอา \(item.name) ออกจากเมนูโปรด" : "เก็บ \(item.name) เป็นเมนูโปรด")
                    .sensoryFeedback(.impact(weight: .light), trigger: favorite)
                }
                if qty > 0 && !item.hasOptions {
                    Button(action: onRemove) {
                        Image(systemName: "minus").font(.body.weight(.bold))
                            .frame(width: 34, height: 34)
                            .foregroundStyle(Theme.ink)
                            .background(Theme.fill, in: Circle())
                    }
                    .accessibilityLabel("ลด \(item.name)")
                    Text("\(qty)").font(.kHeadline).foregroundStyle(Theme.ink).frame(minWidth: 16)
                } else if qty > 0 {
                    Text("\(qty)").font(.kHeadline).foregroundStyle(Theme.ink)
                }
                Button(action: onAdd) {
                    Image(systemName: "plus").font(.body.weight(.bold))
                        .frame(width: 34, height: 34)
                        .foregroundStyle(enabled ? Theme.onInk : .white)
                        .background(enabled ? Theme.ink : Theme.muted.opacity(0.5), in: Circle())
                }
                .accessibilityLabel("เพิ่ม \(item.name)")
            }
            .buttonStyle(.plain)
            .disabled(!enabled)
        }
        .card()
        .opacity(item.isAvailable ? 1 : 0.55)
    }
}

/// เลือกตัวเลือกเมนู (บังคับ/สูงสุด) + หมายเหตุ + จำนวน
struct ItemSheet: View {
    let item: MenuItem
    let deal: Deal?
    /// จอกว้าง: เก็บเมนูโปรดจากแผ่นนี้ (มือถือมีหัวใจที่แถวเมนู)
    var favorite: Bool? = nil
    var onFavorite: () -> Void = {}
    let onAdd: ([String], String, Int) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var picked: Set<String> = []
    @State private var note = ""
    @State private var qty = 1

    private var groups: [OptGroup] { item.options ?? [] }
    private var extra: Int {
        groups.flatMap { g in g.choices.filter { picked.contains("\(g.id):\($0.id)") } }.reduce(0) { $0 + $1.price }
    }
    private var missing: OptGroup? {
        groups.first { g in g.choices.filter { picked.contains("\(g.id):\($0.id)") }.count < g.min }
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    HStack(spacing: 12) {
                        RemoteImage(path: item.imageUrl, placeholder: item.name)
                            .frame(width: 72, height: 72)
                            .clipShape(RoundedRectangle(cornerRadius: 10))
                        VStack(alignment: .leading) {
                            Text(item.name).font(.kHeadline)
                            Text(baht(item.price)).foregroundStyle(Theme.ink)
                        }
                    }
                }
                ForEach(groups) { g in
                    Section {
                        ForEach(g.choices) { c in
                            let key = "\(g.id):\(c.id)"
                            Button { toggle(g, key) } label: {
                                HStack {
                                    Image(systemName: picked.contains(key) ? (g.max == 1 ? "largecircle.fill.circle" : "checkmark.square.fill") : (g.max == 1 ? "circle" : "square"))
                                        .foregroundStyle(Theme.brand)
                                    Text(c.name).foregroundStyle(Theme.ink)
                                    Spacer()
                                    if c.soldOut == true { Text("หมด").foregroundStyle(Theme.bad) } else if c.price > 0 { Text("+\(baht(c.price))").foregroundStyle(Theme.muted) }
                                }
                            }
                            .disabled(c.soldOut == true)
                        }
                    } header: {
                        Text(g.name)
                    } footer: {
                        Text(g.min > 0 ? (g.max > 1 ? "เลือก \(g.min)–\(g.max) อย่าง" : "บังคับเลือก 1 อย่าง") : "ไม่บังคับ · เลือกได้ถึง \(g.max) อย่าง")
                    }
                }
                Section("หมายเหตุถึงร้าน") {
                    TextField("เช่น ไม่ใส่ผัก", text: $note)
                }
                Section {
                    Stepper("จำนวน \(qty)", value: $qty, in: 1...50)
                }
            }
            .scrollContentBackground(.hidden)
            .background(Theme.bgSoft)
            .sensoryFeedback(.selection, trigger: picked)
            .sensoryFeedback(.selection, trigger: qty)
            .navigationTitle("เลือกตัวเลือก")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } }
                if let favorite {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button(action: onFavorite) { HeartIcon(on: favorite) }.accessibilityLabel(favorite ? "เอา \(item.name) ออกจากเมนูโปรด" : "เก็บ \(item.name) เป็นเมนูโปรด")
                    }
                }
            }
            .safeAreaInset(edge: .bottom) {
                Button {
                    onAdd(Array(picked), note, qty)
                    dismiss()
                } label: {
                    if let missing { Text("เลือก\(missing.name)ก่อน") } else { SoftPrice(value: (item.price + extra) * qty, prefix: "ใส่ตะกร้า · ") }
                }
                .buttonStyle(PrimaryButtonStyle(orange: true))
                .disabled(missing != nil || !item.isAvailable)
                .padding()
                .background(Theme.bgSoft)
            }
        }
    }

    private func toggle(_ g: OptGroup, _ key: String) {
        if picked.contains(key) {
            picked.remove(key)
            return
        }
        let inGroup = picked.filter { $0.hasPrefix("\(g.id):") }
        if g.max == 1 {
            inGroup.forEach { picked.remove($0) }
        } else if inGroup.count >= g.max {
            return
        }
        picked.insert(key)
    }
}

/// ร้านที่เปิดค้างอยู่ใต้หน้าปัจจุบัน
final class OpenShop {
    let id: String
    private static let open = NSHashTable<OpenShop>.weakObjects()
    init(_ id: String) {
        self.id = id
        Self.open.add(self)
    }
    static func has(_ id: String) -> Bool { open.allObjects.contains { $0.id == id } }
}
