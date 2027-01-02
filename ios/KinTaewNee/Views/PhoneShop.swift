import SwiftUI

// หน้าร้านบนมือถือ (M-Shop) และแผ่นเลือกเมนู (M-Item)

extension ShopView {
    func phone(_ d: ShopDetail) -> some View {
        PhoneShop(
            data: d, shopId: shopId, category: $category,
            onPick: { picking = $0 },
            onLogin: { showLogin = true },
            onBack: { dismiss() }
        )
        .swipeBack()
    }
}

private struct PhoneShop: View {
    let data: ShopDetail
    let shopId: String
    @Binding var category: String
    let onPick: (MenuItem) -> Void
    let onLogin: () -> Void
    let onBack: () -> Void
    @EnvironmentObject private var cart: CartStore
    @EnvironmentObject private var favorites: FavoritesStore
    @EnvironmentObject private var session: Session
    @State private var codes: [PublicCode] = []
    /// เมนูที่มีในตะกร้าแล้วและถูกแตะซ้ำ
    @State private var again: MenuItem?
    /// เลื่อนพ้นรูปร้านแล้ว: ขึ้นแถบชื่อร้านใต้ปุ่มกลับ
    @State private var scrolled = false
    @State private var reviewing = false
    @State private var info = false
    @State private var infoAtReviews = false
    @EnvironmentObject private var loc: LocationProvider

    private var shop: ShopDetail.Shop { data.shop }
    private static let hero: CGFloat = 232

    var body: some View {
        ScrollView {
            VStack(spacing: 0) {
                RemoteImage(path: shop.imageUrl, size: .full)
                    .overlay(alignment: .top) { LinearGradient(colors: [.black.opacity(0.28), .clear], startPoint: .top, endPoint: .bottom).frame(height: 90) }
                    .frame(height: Self.hero)
                    .onGeometryChange(for: Bool.self) { $0.frame(in: .global).maxY < 130 } action: { scrolled = $0 }
                sheet
            }
            .padding(.bottom, cart.count(shopId) > 0 ? 80 : 24)
        }
        .ignoresSafeArea(edges: .top)
        .background(Theme.surface)
        .overlay(alignment: .top) { bar }
        .overlay(alignment: .bottom) { cartBar }
        .animation(.snappy, value: cart.count(shopId) > 0)
        .animation(Motion.swap, value: scrolled)
        .sheet(isPresented: $reviewing) {
            ShopReviewsSheet(shopId: shopId, rating: shop.rating, count: shop.ratingCount ?? 0) { infoAtReviews = true; info = true }
        }
        .sheet(item: $again) { item in
            InCartSheet(shopId: shopId, item: item) {
                // รอกล่องนี้ปิดก่อน แผ่นเลือกเมนูถึงจะขึ้นได้
                Task { try? await Task.sleep(nanoseconds: 450_000_000); onPick(item) }
            }
        }
        .navigationDestination(isPresented: $info) {
            ShopInfoView(shopId: shopId, atReviews: infoAtReviews) { item in
                // รอหน้ารายละเอียดเลื่อนออกก่อน แผ่นเมนูถึงจะขึ้นได้
                Task { try? await Task.sleep(nanoseconds: 450_000_000); onPick(item) }
            }
        }
        .task(id: shopId) { codes = (try? await APIClient.shared.get("/shops/\(shopId)/codes", as: CodesResponse.self))?.codes ?? [] }
    }

    // MARK: - แถบบน

    private var bar: some View {
        HStack(spacing: 8) {
            Button(action: onBack) { RoundIcon(name: "chevron.left", glyph: 20) }.accessibilityLabel("กลับ")
            Text(shop.name).font(.noto(17, .headline, .semibold)).foregroundStyle(Theme.ink).lineLimit(1)
                .frame(maxWidth: .infinity)
                .opacity(scrolled ? 1 : 0)
                .accessibilityHidden(true)
            NavigationLink(value: Route.ask(shop: shopId, name: shop.name)) { RoundIcon(name: "bubble.left", glyph: 18) }
                .accessibilityLabel("ถามร้าน")
            Button {
                if session.isLoggedIn { favorites.toggle(shopId) } else { onLogin() }
            } label: {
                HeartIcon(on: favorites.ids.contains(shopId), off: Theme.ink)
                    .font(.system(size: 20, weight: .medium))
                    .frame(width: 44, height: 44)
                    .background(Theme.surface, in: Circle())
            }
            .accessibilityLabel(favorites.ids.contains(shopId) ? "เอาออกจากร้านโปรด" : "เก็บเป็นร้านโปรด")
            ShareLink(item: Config.siteOrigin.appendingPathComponent("s/\(shopId)")) { RoundIcon(name: "square.and.arrow.up", glyph: 18) }
                .accessibilityLabel("แชร์ร้าน")
        }
        .buttonStyle(PressDown())
        .shadow(color: .black.opacity(scrolled ? 0 : 0.12), radius: 4, y: 1)
        .padding(.horizontal, 12).padding(.vertical, 4)
        .background { if scrolled { Theme.surface.ignoresSafeArea(edges: .top).overlay(alignment: .bottom) { RowLine() } } }
    }

    // MARK: - เนื้อหา

    private var sheet: some View {
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                HStack(alignment: .firstTextBaseline, spacing: 12) {
                    Text(shop.name).font(.noto(24, .title2, .bold)).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
                    Spacer(minLength: 0)
                    Button { infoAtReviews = false; info = true } label: {
                        HStack(spacing: 4) { Text("รายละเอียด"); Image(systemName: "chevron.right").font(.system(size: 12, weight: .bold)) }
                            .font(.noto(15, .callout, .semibold)).foregroundStyle(Theme.brandDark)
                            .frame(minHeight: 44).contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .padding(.vertical, -8)
                    .fixedSize()
                }
                facts
                if !shop.description.isEmpty { Text(shop.description).font(.kSubheadline).foregroundStyle(Theme.muted) }
            }
            ways
            if shop.methods.delivery, let d = shop.delivery?.short {
                (Text(d.fee).foregroundStyle(Theme.muted) + Text(d.deal.isEmpty ? "" : " · ").foregroundStyle(Theme.muted) + Text(d.deal).fontWeight(.semibold).foregroundStyle(Theme.ink))
                    .font(.kSubheadline).padding(.top, -4)
            }
            notices
            deals
            CategoryTabs(items: [("all", "ทั้งหมด")] + data.categories.map { ($0.id, $0.name) }, selection: $category)
            menu
        }
        .padding(.horizontal, 16).padding(.top, 18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.surface, in: UnevenRoundedRectangle(topLeadingRadius: 26, topTrailingRadius: 26, style: .continuous))
        .padding(.top, -26)
    }

    private var facts: some View {
        WrapLayout(spacing: 8) {
            if let r = shop.rating {
                Button { reviewing = true } label: {
                    HStack(spacing: 4) {
                        Text("★").foregroundStyle(Color(hex: 0xF59E0B))
                        Text(String(format: "%.1f", r)).fontWeight(.bold).foregroundStyle(Theme.ink)
                        Text("\(shop.ratingCount ?? 0) รีวิว").underline().foregroundStyle(Theme.ink)
                        Image(systemName: "chevron.right").font(.system(size: 10, weight: .bold)).foregroundStyle(Theme.ink)
                    }
                    .frame(minHeight: 28).contentShape(Rectangle().inset(by: -8))
                }
                .buttonStyle(.plain)
                .accessibilityLabel("คะแนน \(String(format: "%.1f", r)) จาก \(shop.ratingCount ?? 0) รีวิว")
                .accessibilityHint("ดูรีวิว")
            }
            if let far = loc.distanceText(lat: shop.lat, lng: shop.lng) { Text(far).frame(minHeight: 28) }
            Text(openText).foregroundStyle(shop.isOpen ? Theme.muted : Theme.bad).frame(minHeight: 28)
            if shop.isOpen { Text(shop.queueText).fontWeight(.semibold).foregroundStyle(shop.queueCount > 0 ? Theme.brandDark : Theme.ok).frame(minHeight: 28) }
        }
        .font(.kSubheadline).foregroundStyle(Theme.muted)
    }

    /// วิธีรับครบ 3 แบบเสมอ · ร้านไม่มี = เทาขีดฆ่า
    private var ways: some View {
        WrapLayout(spacing: 18) {
            way("bag", "รับที่ร้าน", shop.methods.pickup)
            way("bicycle", "ร้านส่ง", shop.methods.delivery)
            way("fork.knife", "กินที่ร้าน", shop.methods.dinein)
        }
    }

    private func way(_ icon: String, _ name: String, _ on: Bool) -> some View {
        HStack(spacing: 6) {
            Image(systemName: icon).font(.system(size: 14))
            Text(name).strikethrough(!on)
        }
        .font(.kSubheadline).foregroundStyle(on ? Theme.ink : Color(hex: 0x8E8E93))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(on ? name : "\(name) ร้านนี้ไม่มี")
    }

    private var openText: String {
        if shop.isOpen, let h = shop.hours, h.auto, let slot = ShopTime.currentSlot(h, Int(Date().timeIntervalSince1970)) {
            return "เปิดถึง \(ShopTime.fmt(slot[1] % 1440))"
        }
        return shop.isOpen ? "เปิดอยู่" : ShopTime.openLine(shop)
    }

    @ViewBuilder private var notices: some View {
        ShopClosures(shop: shop)
        if !shop.isOpen && shop.closure?.now != true { NoteBox(text: "ร้านปิดอยู่ ดูเมนูได้ แต่ยังสั่งไม่ได้", tone: .warn) }
        if shop.isOpen, shop.busy?.deliveryOffered == true, let until = shop.busy?.deliveryPausedUntil {
            NoteBox(text: "ร้านพักการส่งชั่วคราวถึง \(ShopTime.fmt(ShopTime.clock(until).minute)) รับที่ร้านหรือกินที่ร้านได้ตามปกติ", tone: .warn)
        }
    }

    /// โปรและโค้ดแถวเดียวเลื่อนข้าง ให้เห็นเมนูตั้งแต่จอแรก · กด "ใช้" ที่โค้ด = ใส่ให้ในตะกร้า ไม่ต้องพิมพ์
    @ViewBuilder private var deals: some View {
        let live = (data.promos ?? []).filter { $0.available != false }
        if !live.isEmpty || !codes.isEmpty {
            let using = cart.code(shopId)
            VStack(alignment: .leading, spacing: 8) {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(codes, id: \.code) { c in codeChip(c, on: using == c.code) }
                        ForEach(live) { p in dealChip(p.name, p.text ?? "") }
                    }
                    .padding(.horizontal, 16)
                }
                .padding(.horizontal, -16)
                if using != nil, codes.contains(where: { $0.code == using }) {
                    Text("ใส่โค้ดให้ในตะกร้าแล้ว ใช้ได้ 1 โค้ดต่อออเดอร์").font(.kFootnote).foregroundStyle(Theme.muted)
                }
            }
            .sensoryFeedback(.selection, trigger: using)
        }
    }

    private func codeChip(_ c: PublicCode, on: Bool) -> some View {
        HStack(spacing: 10) {
            VStack(alignment: .leading, spacing: 0) {
                Text(c.code).font(.noto(14, .subheadline, .semibold)).foregroundStyle(Theme.brandDark)
                if !c.description.isEmpty { Text(c.description).font(.kCaption).foregroundStyle(Theme.ink) }
            }
            .lineLimit(1)
            Button { cart.useCode(shopId, on ? nil : c.code) } label: {
                Text(on ? "ใช้อยู่" : "ใช้").font(.noto(14, .subheadline, .bold)).foregroundStyle(on ? .white : Theme.onInk)
                    .padding(.horizontal, 14).frame(minWidth: 58, minHeight: 44)
                    .background(on ? Color(hex: 0x15803D) : Theme.ink, in: Capsule())
            }
            .buttonStyle(PressDown())
            .accessibilityLabel(on ? "เลิกใช้โค้ด \(c.code)" : "ใช้โค้ด \(c.code)")
            .accessibilityAddTraits(on ? .isSelected : [])
        }
        .padding(.leading, 12).padding(.trailing, 6).padding(.vertical, 6)
        .frame(maxWidth: 280)
        .fixedSize(horizontal: true, vertical: true)
        .background(Theme.brandTint, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    private func dealChip(_ title: String, _ sub: String) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(title).font(.noto(14, .subheadline, .semibold)).foregroundStyle(Theme.brandDark)
            if !sub.isEmpty { Text(sub).font(.kCaption).foregroundStyle(Theme.ink) }
        }
        .lineLimit(1)
        .padding(.horizontal, 12).padding(.vertical, 7)
        .frame(maxWidth: 210, minHeight: 50, alignment: .leading)
        .fixedSize(horizontal: false, vertical: true)
        .background(Theme.brandTint, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    private var menu: some View {
        LazyVStack(spacing: 0) {
            ForEach(data.items.filter { category == "all" || $0.categoryId == category }) { item in
                PhoneMenuRow(item: item, deal: data.deals?[item.id], qty: cart.qty(of: item.id, in: shopId), open: shop.isOpen,
                             onOpen: { onPick(item) },
                             onAdd: {
                                 if cart.qty(of: item.id, in: shopId) > 0 { again = item } else if item.hasOptions { onPick(item) } else { cart.add(shopId: shopId, item: item) }
                             })
                RowLine()
            }
        }
    }

    @ViewBuilder private var cartBar: some View {
        if cart.count(shopId) > 0 {
            NavigationLink(value: Route.checkout(shopId)) {
                HStack(spacing: 12) {
                    Text("\(cart.count(shopId))").font(.noto(16, .headline, .bold)).monospacedDigit()
                        .foregroundStyle(Theme.brand)
                        .padding(.horizontal, 6).frame(minWidth: 32, minHeight: 32)
                        .background(.white, in: Capsule())
                    Text("ดูตะกร้า").font(.noto(17, .headline, .bold))
                    Spacer()
                    SoftPrice(value: cart.total(shopId)).font(.noto(18, .headline, .bold))
                }
                .padding(.leading, 14).padding(.trailing, 20)
                .frame(height: 58)
                .foregroundStyle(.white)
                .background(Theme.brand, in: Capsule())
                .shadow(color: Theme.brandDeep.opacity(0.3), radius: 11, y: 8)
            }
            .buttonStyle(PressDown())
            .accessibilityLabel("ดูตะกร้า \(cart.count(shopId)) รายการ \(baht(cart.total(shopId)))")
            .padding(.horizontal, 14).padding(.bottom, 6)
            .transition(.move(edge: .bottom).combined(with: .opacity))
        }
    }
}

/// แท็บหมวดเมนู: เส้นส้มเลื่อนไปหาหมวดที่แตะ · หมวดเยอะเลื่อนข้างได้
struct CategoryTabs: View {
    let items: [(String, String)]
    @Binding var selection: String
    @Namespace private var space
    @Environment(\.accessibilityReduceMotion) private var still
    var body: some View {
        ScrollViewReader { proxy in
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 4) {
                    ForEach(items, id: \.0) { id, name in
                        let on = id == selection
                        Button {
                            withAnimation(still ? nil : Motion.slide) { selection = id; proxy.scrollTo(id, anchor: .center) }
                        } label: {
                            Text(name).font(.noto(15, .callout, .semibold)).foregroundStyle(on ? Theme.ink : Theme.muted)
                                .padding(.horizontal, 14).frame(height: 44)
                                .overlay(alignment: .bottom) {
                                    if on { Capsule().fill(Theme.brand).frame(height: 3).matchedGeometryEffect(id: "line", in: space) }
                                }
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .id(id)
                        .accessibilityAddTraits(on ? .isSelected : [])
                    }
                }
            }
        }
        .overlay(alignment: .bottom) { RowLine().allowsHitTesting(false).zIndex(-1) }
        .padding(.horizontal, -8)
    }
}

/// แถวเมนู: รูปซ้าย ชื่อ คำอธิบาย ราคา ปุ่ม + (ใส่แล้ว = วงส้มบอกจำนวน) · แตะแถว = ดูรายละเอียดและตัวเลือก
struct PhoneMenuRow: View {
    let item: MenuItem
    let deal: Deal?
    let qty: Int
    let open: Bool
    /// บรรทัดเขียวใต้ชื่อ เช่น "คนรีวิวสั่ง 2 ครั้ง" (แทนคำอธิบาย)
    var line: String? = nil
    let onOpen: () -> Void
    let onAdd: () -> Void

    private var enabled: Bool { open && item.isAvailable }

    var body: some View {
        HStack(spacing: 12) {
            Button(action: onOpen) {
                HStack(spacing: 12) {
                    picture.opacity(item.isAvailable ? 1 : 0.5)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(item.name).font(.kHeadline).foregroundStyle(item.isAvailable ? Theme.ink : Theme.muted).lineLimit(2)
                            .multilineTextAlignment(.leading)
                        if let line {
                            Text(line).font(.kFootnote).foregroundStyle(Theme.ok)
                        } else if let d = item.about {
                            ShortAbout(text: d)
                        }
                        price
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityHint("ดูรายละเอียดและตัวเลือก")
            if item.isAvailable {
                Button(action: onAdd) {
                    Group {
                        if qty > 0 {
                            Text("\(qty)").font(.noto(16, .headline, .bold)).monospacedDigit().foregroundStyle(.white)
                        } else {
                            Image(systemName: "plus").font(.system(size: 17, weight: .semibold)).foregroundStyle(enabled ? Theme.ink : Theme.muted)
                        }
                    }
                    .frame(width: 44, height: 44)
                    .background(qty > 0 ? Theme.brand : Theme.fill, in: Circle())
                    .contentShape(Circle())
                }
                .buttonStyle(PressDown())
                .disabled(!enabled)
                .accessibilityLabel(qty > 0 ? "ปรับจำนวน \(item.name)" : "เพิ่ม \(item.name)")
                .accessibilityValue(qty > 0 ? "ในตะกร้า \(qty)" : "")
            } else {
                Text("หมด").font(.noto(14, .subheadline, .semibold)).foregroundStyle(Theme.muted)
            }
        }
        .padding(.vertical, 6)
        .frame(minHeight: 84)
    }

    @ViewBuilder private var picture: some View {
        if item.imageUrl != nil {
            Thumb(path: item.imageUrl, size: 72, radius: 14)
        } else {
            RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Theme.bgSoft)
                .overlay { Image(systemName: "fork.knife").font(.system(size: 20)).foregroundStyle(Color(light: 0xB0B0B5, dark: 0x6E6E73)) }
                .frame(width: 72, height: 72)
                .accessibilityHidden(true)
        }
    }

    private var price: some View {
        HStack(spacing: 6) {
            if let deal, deal.kind == "item", deal.saving > 0 {
                Text(baht(item.price - deal.saving)).font(.noto(15, .callout, .semibold)).foregroundStyle(item.isAvailable ? Theme.ink : Theme.muted)
                Text(baht(item.price)).strikethrough().font(.kFootnote).foregroundStyle(Theme.muted)
            } else {
                Text(baht(item.price)).font(.noto(15, .callout, .semibold)).foregroundStyle(item.isAvailable ? Theme.ink : Theme.muted)
            }
            if let deal, deal.kind == "bogo" { StatePill(text: "ซื้อ 1 แถม 1", tone: .brand) }
        }
    }
}

// MARK: - แผ่นเลือกเมนู

/// เต็มจอ: รูปเต็มความกว้าง ชื่อ ตัวเลือกการ์ดละหัวข้อ ข้อความถึงร้าน จำนวน และปุ่มใส่ตะกร้าที่บอกราคารวม
struct PhoneItemSheet: View {
    let item: MenuItem
    let deal: Deal?
    let cuisine: String?
    let open: Bool
    let onAdd: ([String], String, Int) -> Void
    @EnvironmentObject private var favorites: FavoritesStore
    @Environment(\.dismiss) private var dismiss
    @State private var picked: Set<String> = []
    @State private var quick: [String] = []
    @State private var note = ""
    @State private var qty = 1

    private var groups: [OptGroup] { item.options ?? [] }
    private var extra: Int { groups.flatMap { g in g.choices.filter { picked.contains("\(g.id):\($0.id)") } }.reduce(0) { $0 + $1.price } }
    private var missing: OptGroup? { groups.first { g in g.choices.filter { picked.contains("\(g.id):\($0.id)") }.count < g.min } }
    private var enabled: Bool { open && item.isAvailable }

    /// คำที่สั่งร้านบ่อย ตามประเภทร้าน · แตะแล้วไปอยู่ในหมายเหตุถึงร้าน
    static func quickNotes(_ cuisine: String?) -> [String] {
        switch cuisine {
        case "ชานม กาแฟ": ["หวานน้อย", "ไม่ใส่น้ำแข็ง", "แยกน้ำแข็ง"]
        case "ของหวาน": ["หวานน้อย", "แยกน้ำ"]
        case "ก๋วยเตี๋ยว": ["ไม่ใส่ผัก", "ไม่ใส่ถั่วงอก", "แยกน้ำ"]
        default: ["ไม่ใส่ผัก", "เผ็ดน้อย", "แยกน้ำจิ้ม"]
        }
    }

    private var fullNote: String {
        (quick + [note.trimmingCharacters(in: .whitespacesAndNewlines)]).filter { !$0.isEmpty }.joined(separator: " ")
    }

    private static let hero: CGFloat = 290

    var body: some View {
        VStack(spacing: 0) {
            ScrollView {
                VStack(spacing: 0) {
                    if item.imageUrl != nil {
                        // ดึงลงแล้วรูปยืดตาม ไม่เห็นพื้นเทาเหนือรูป
                        GeometryReader { g in
                            let pull = max(0, g.frame(in: .scrollView).minY)
                            RemoteImage(path: item.imageUrl, size: .full)
                                .frame(width: g.size.width, height: Self.hero + pull)
                                .clipped()
                                .offset(y: -pull)
                        }
                        .frame(height: Self.hero)
                    } else {
                        Color.clear.frame(height: 124)
                    }
                    cards
                }
            }
            .ignoresSafeArea(edges: .top)
            .scrollDismissesKeyboard(.interactively)
            actions
        }
        .background(Theme.bgSoft.ignoresSafeArea())
        .overlay(alignment: .topLeading) {
            Button { dismiss() } label: { RoundIcon(name: "xmark", glyph: 16) }
                .buttonStyle(PressDown())
                .shadow(color: .black.opacity(0.14), radius: 4, y: 1)
                .padding(.leading, 12).padding(.top, 4)
                .accessibilityLabel("ปิด")
        }
        .sensoryFeedback(.selection, trigger: picked)
    }

    private var cards: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(item.name).font(.noto(23, .title2, .bold)).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
                    if let d = item.about { Text(d).font(.kSubheadline).foregroundStyle(Theme.muted).fixedSize(horizontal: false, vertical: true) }
                    Text(baht(item.price)).font(.noto(17, .headline, .semibold)).foregroundStyle(Theme.ink)
                }
                Spacer(minLength: 8)
                if favorites.menusAvailable {
                    Button { favorites.toggleMenu(item.id) } label: {
                        HeartIcon(on: favorites.menuIds.contains(item.id), off: Theme.ink).font(.system(size: 21)).frame(width: 44, height: 44)
                    }
                    .buttonStyle(PressDown())
                    .accessibilityLabel(favorites.menuIds.contains(item.id) ? "เอาออกจากเมนูโปรด" : "เก็บเป็นเมนูโปรด")
                }
            }
            ForEach(groups) { g in options(g) }
            noteCard
        }
        .padding(.horizontal, 16).padding(.top, 18).padding(.bottom, 20)
        .background(Theme.bgSoft, in: UnevenRoundedRectangle(topLeadingRadius: 26, topTrailingRadius: 26, style: .continuous))
        .padding(.top, item.imageUrl == nil ? 0 : -26)
    }

    private func card<C: View>(@ViewBuilder _ content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 0) { content() }
            .padding(.horizontal, 16).padding(.top, 14).padding(.bottom, 4)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
    }

    private var noteCard: some View {
        card {
            Text("บอกร้านเพิ่ม").font(.noto(17, .headline, .semibold)).foregroundStyle(Theme.ink)
            Text("ไม่บังคับ").font(.kFootnote).foregroundStyle(Theme.muted)
            WrapLayout(spacing: 8) {
                ForEach(Self.quickNotes(cuisine), id: \.self) { w in
                    NoteChip(title: w, on: quick.contains(w)) { if let i = quick.firstIndex(of: w) { quick.remove(at: i) } else { quick.append(w) } }
                }
            }
            .padding(.vertical, 12)
            TextField("", text: $note, prompt: Text("พิมพ์ถึงร้าน").foregroundStyle(Theme.muted), axis: .vertical)
                .font(.kCallout).lineLimit(1...3)
                .padding(.horizontal, 14).padding(.vertical, 12)
                .background(Theme.fill, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .padding(.bottom, 12)
                .accessibilityLabel("บอกร้านเพิ่ม")
        }
    }

    private func hint(_ g: OptGroup) -> String {
        if g.min > 0 { return g.max == 1 ? "เลือก 1 อย่าง" : g.min == g.max ? "เลือก \(g.min) อย่าง" : "เลือก \(g.min) ถึง \(g.max) อย่าง" }
        return g.max > 1 ? "ไม่บังคับ เลือกได้ถึง \(g.max) อย่าง" : "ไม่บังคับ"
    }

    /// หัวข้อ ตัวเลือก ราคา และจำนวนที่เลือกได้มาจากที่ร้านตั้งทั้งหมด
    private func options(_ g: OptGroup) -> some View {
        let done = picked.filter { $0.hasPrefix("\(g.id):") }.count >= g.min
        return card {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 0) {
                    Text(g.name).font(.noto(17, .headline, .semibold)).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
                    Text(hint(g)).font(.kFootnote).foregroundStyle(Theme.muted)
                }
                Spacer()
                if g.min > 0 {
                    if done {
                        Image(systemName: "checkmark").font(.system(size: 12, weight: .bold)).foregroundStyle(Theme.ok)
                            .frame(width: 24, height: 24).background(Theme.okBg, in: Circle())
                            .accessibilityLabel("เลือกแล้ว")
                    } else {
                        StatePill(text: "ต้องเลือก", tone: .brand)
                    }
                }
            }
            .padding(.bottom, 4)
            ForEach(g.choices) { c in
                let key = "\(g.id):\(c.id)"
                let on = picked.contains(key)
                Button { toggle(g, key) } label: {
                    HStack(spacing: 12) {
                        mark(on, round: g.min > 0 && g.max == 1)
                        Text(c.name).font(.noto(16, .body)).foregroundStyle(c.soldOut == true ? Theme.muted : Theme.ink)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        if c.soldOut == true { StatePill(text: "หมด", tone: .bad) } else if c.price > 0 { Text("+\(baht(c.price))").font(.kCallout).foregroundStyle(Theme.muted) }
                    }
                    .frame(minHeight: 50)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .disabled(c.soldOut == true)
                .accessibilityAddTraits(on ? .isSelected : [])
                if c.id != g.choices.last?.id { RowLine().padding(.leading, 36) }
            }
        }
    }

    /// วงกลม = ต้องเลือก เลือกได้อย่างเดียว · สี่เหลี่ยม = ติ๊กได้ตามที่ร้านตั้ง (เจ้าของสั่ง 1 ม.ค. 2570)
    private func mark(_ on: Bool, round: Bool) -> some View {
        RoundedRectangle(cornerRadius: round ? 12 : 7, style: round ? .circular : .continuous)
            .strokeBorder(on ? Theme.brand : Color(hex: 0x8E8E93), lineWidth: on ? (round ? 7 : 12) : 1.5)
            .overlay { if on && !round { Image(systemName: "checkmark").font(.system(size: 12, weight: .heavy)).foregroundStyle(.white) } }
            .frame(width: 24, height: 24)
            .animation(Motion.exit, value: on)
    }

    private var actions: some View {
        HStack(spacing: 10) {
            QtyPill(qty: qty, name: item.name, width: 46, height: 50, onMinus: { qty = max(1, qty - 1) }, onPlus: { qty = min(50, qty + 1) })
            Button {
                onAdd(Array(picked), fullNote, qty)
                dismiss()
            } label: {
                HStack {
                    Text(!enabled ? (open ? "วันนี้หมดแล้ว" : "ร้านปิดอยู่") : missing.map { "เลือก\($0.name)ก่อน" } ?? "ใส่ตะกร้า")
                    if enabled && missing == nil {
                        Spacer(minLength: 8)
                        SoftPrice(value: (item.price + extra) * qty).font(.noto(18, .headline, .bold))
                    }
                }
                .padding(.horizontal, 4)
            }
            .buttonStyle(PillButton())
            .disabled(!enabled || missing != nil)
        }
        .padding(.horizontal, 16).padding(.vertical, 12)
        .background(Theme.surface)
    }

    private func toggle(_ g: OptGroup, _ key: String) {
        if picked.contains(key) {
            // กลุ่มที่ต้องเลือก 1 อย่าง: แตะซ้ำไม่เอาออก ให้แตะตัวอื่นแทน
            if !(g.min > 0 && g.max == 1) { picked.remove(key) }
            return
        }
        let inGroup = picked.filter { $0.hasPrefix("\(g.id):") }
        if g.max == 1 { inGroup.forEach { picked.remove($0) } } else if inGroup.count >= g.max { return }
        picked.insert(key)
    }
}

/// ชิปข้อความด่วน สูง 40
struct NoteChip: View {
    let title: String
    let on: Bool
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Text(title).font(.noto(14, .subheadline, .semibold))
                .padding(.horizontal, 15).frame(minHeight: 40)
                .foregroundStyle(on ? Theme.onInk : Theme.ink)
                .background(on ? Theme.ink : Theme.surface, in: Capsule())
                .overlay(Capsule().strokeBorder(on ? .clear : Theme.line))
        }
        .buttonStyle(PressDown())
        .sensoryFeedback(.selection, trigger: on)
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}
