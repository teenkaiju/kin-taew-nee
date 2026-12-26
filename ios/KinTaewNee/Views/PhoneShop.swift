import SwiftUI

// หน้าร้านบนมือถือ (M-Shop) และแผ่นเลือกเมนู (M-Item)

extension ShopView {
    func phone(_ d: ShopDetail) -> some View {
        PhoneShop(
            data: d, shopId: shopId, category: $category,
            onPick: { picking = $0 },
            onLogin: { showLogin = true },
            onBlock: { confirmBlock = true },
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
    let onBlock: () -> Void
    let onBack: () -> Void
    @EnvironmentObject private var cart: CartStore
    @EnvironmentObject private var favorites: FavoritesStore
    @EnvironmentObject private var session: Session
    @State private var codes: [PublicCode] = []
    @State private var copied: String?
    /// เลื่อนพ้นรูปร้านแล้ว: ขึ้นแถบชื่อร้านใต้ปุ่มกลับ
    @State private var scrolled = false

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
                Text(shop.name).font(.noto(24, .title2, .bold)).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
                facts
                if !shop.description.isEmpty { Text(shop.description).font(.kSubheadline).foregroundStyle(Theme.muted) }
            }
            notices
            deals
            tiles
            if let t = shop.methods.delivery ? shop.delivery?.text : nil, !t.isEmpty {
                Text(t).font(.kFootnote).foregroundStyle(Theme.muted)
            }
            CategoryTabs(items: [("all", "ทั้งหมด")] + data.categories.map { ($0.id, $0.name) }, selection: $category)
            menu
            more
        }
        .padding(.horizontal, 16).padding(.top, 18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.surface, in: UnevenRoundedRectangle(topLeadingRadius: 26, topTrailingRadius: 26, style: .continuous))
        .padding(.top, -26)
    }

    private var facts: some View {
        HStack(spacing: 8) {
            if let r = shop.rating {
                HStack(spacing: 4) {
                    Image(systemName: "star.fill").font(.system(size: 13)).foregroundStyle(Color(hex: 0xF59E0B))
                    Text(String(format: "%.1f", r)).font(.noto(15, .callout, .bold)).foregroundStyle(Theme.ink)
                }
                if let n = shop.ratingCount, n > 0 { Text("\(n) รีวิว") }
            }
            Text(openText).foregroundStyle(shop.isOpen ? Theme.muted : Theme.bad)
        }
        .font(.kSubheadline).foregroundStyle(Theme.muted).lineLimit(1).minimumScaleFactor(0.85)
        .accessibilityElement(children: .combine)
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

    private var tiles: some View {
        HStack(spacing: 8) {
            tile("คิวตอนนี้", !shop.isOpen ? "ปิดอยู่" : shop.queueCount > 0 ? "\(shop.queueCount) คิว" : "ไม่มีคิว", shop.isOpen ? (shop.queueCount > 0 ? Theme.warn : Theme.ok) : Theme.muted)
            if shop.methods.delivery, let fee = shop.delivery?.feeTiers?.min(by: { $0.upToKm < $1.upToKm })?.fee {
                tile("ค่าส่ง", fee == 0 ? "ส่งฟรี" : (shop.delivery?.feeTiers?.count ?? 0) > 1 ? "เริ่ม \(baht(fee))" : baht(fee), Theme.ink)
            } else {
                tile("กินที่ร้าน", shop.methods.dinein ? "ได้" : "ไม่มีที่นั่ง", shop.methods.dinein ? Theme.ink : Theme.muted)
            }
            tile("รับที่ร้าน", shop.methods.pickup ? "ได้" : "ไม่ได้", shop.methods.pickup ? Theme.ink : Theme.muted)
        }
    }

    private func tile(_ a: String, _ b: String, _ tint: Color) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(a).font(.kFootnote).foregroundStyle(Theme.muted)
            Text(b).font(.noto(15, .callout, .bold)).foregroundStyle(tint).minimumScaleFactor(0.8)
        }
        .lineLimit(1)
        .padding(.horizontal, 12).padding(.vertical, 9)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color(light: 0xF6F6F6, dark: 0x2C2C2E), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    /// โปรและโค้ดแถวเดียวเลื่อนข้าง ให้เห็นเมนูตั้งแต่จอแรก · แตะโค้ด = คัดลอก
    @ViewBuilder private var deals: some View {
        let live = (data.promos ?? []).filter { $0.available != false }
        if !live.isEmpty || !codes.isEmpty {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(live) { p in dealChip(p.name, p.text ?? "") }
                    ForEach(codes, id: \.code) { c in
                        Button {
                            UIPasteboard.general.string = c.code
                            withAnimation(.snappy) { copied = c.code }
                        } label: { dealChip(c.code, copied == c.code ? "คัดลอกแล้ว" : c.description) }
                            .buttonStyle(.plain)
                            .accessibilityHint("คัดลอกโค้ด")
                    }
                }
                .padding(.horizontal, 16)
            }
            .padding(.horizontal, -16)
            .sensoryFeedback(.success, trigger: copied)
        }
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
                             onAdd: { if item.hasOptions { onPick(item) } else { cart.add(shopId: shopId, item: item) } })
                RowLine()
            }
        }
    }

    @ViewBuilder private var more: some View {
        VStack(alignment: .leading, spacing: 14) {
            if let h = shop.hours, h.auto { HoursTable(hours: h) }
            if let lat = shop.lat, let lng = shop.lng {
                LazyVStack(alignment: .leading, spacing: 8) {
                    Text("ที่ตั้งร้าน").font(.kHeadline).foregroundStyle(Theme.ink)
                    PlaceMap(point: MapPoint(lat: lat, lng: lng))
                }
            }
            if (shop.ratingCount ?? 0) > 0 { ReviewsSection(shopId: shop.id, count: shop.ratingCount ?? 0) }
            if session.isLoggedIn {
                Button("บล็อกร้านนี้", action: onBlock)
                    .font(.kSubheadline).foregroundStyle(Theme.muted)
                    .frame(maxWidth: .infinity, minHeight: 44)
            }
        }
        .padding(.top, 8)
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

/// แถวเมนู: ชื่อ ราคา รูปขวา ปุ่ม + (ใส่แล้ว = วงส้มบอกจำนวน) · แตะแถว = ดูรายละเอียดและตัวเลือก
struct PhoneMenuRow: View {
    let item: MenuItem
    let deal: Deal?
    let qty: Int
    let open: Bool
    let onOpen: () -> Void
    let onAdd: () -> Void

    private var enabled: Bool { open && item.isAvailable }

    var body: some View {
        HStack(spacing: 12) {
            Button(action: onOpen) {
                HStack(spacing: 12) {
                    VStack(alignment: .leading, spacing: 1) {
                        Text(item.name).font(.kHeadline).foregroundStyle(item.isAvailable ? Theme.ink : Theme.muted).lineLimit(2)
                            .multilineTextAlignment(.leading)
                        price
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    if item.imageUrl != nil { Thumb(path: item.imageUrl, size: 72, radius: 14).opacity(item.isAvailable ? 1 : 0.5) }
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
                    .frame(width: 42, height: 42)
                    .background(qty > 0 ? Theme.brand : Theme.fill, in: Circle())
                    .contentShape(Circle())
                }
                .buttonStyle(PressDown())
                .disabled(!enabled)
                .accessibilityLabel("เพิ่ม \(item.name)")
                .accessibilityValue(qty > 0 ? "ในตะกร้า \(qty)" : "")
            } else {
                StatePill(text: "หมด", tone: .bad)
            }
        }
        .padding(.vertical, 6)
        .frame(minHeight: 84)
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

/// รูป ชื่อ ตัวเลือก ข้อความด่วนถึงร้าน จำนวน และปุ่มใส่ตะกร้าที่บอกราคารวม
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
    @State private var height: CGFloat = 480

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

    var body: some View {
        VStack(spacing: 0) {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    picture
                    HStack(alignment: .top) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(item.name).font(.kTitle2).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
                            if let d = item.description, !d.isEmpty { Text(d).font(.kSubheadline).foregroundStyle(Theme.muted) }
                            Text(baht(item.price)).font(.noto(16, .headline, .semibold)).foregroundStyle(Theme.ink)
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
                    WrapLayout(spacing: 8) {
                        ForEach(Self.quickNotes(cuisine), id: \.self) { w in
                            NoteChip(title: w, on: quick.contains(w)) { if let i = quick.firstIndex(of: w) { quick.remove(at: i) } else { quick.append(w) } }
                        }
                    }
                    TextField("", text: $note, prompt: Text("บอกร้านเพิ่ม ไม่บังคับ").foregroundStyle(Theme.muted), axis: .vertical)
                        .font(.kCallout).lineLimit(1...3)
                        .padding(.horizontal, 14).padding(.vertical, 12)
                        .background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                }
                .padding(.horizontal, 16).padding(.top, 22).padding(.bottom, 14)
                .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height = $0 }
            }
            .scrollBounceBehavior(.basedOnSize)
            .scrollDismissesKeyboard(.interactively)
            actions
        }
        .background(Theme.surface)
        .presentationDetents([.height(height + 82), .large])
        .presentationDragIndicator(.visible)
        .presentationCornerRadius(26)
        .presentationBackground(Theme.surface)
        .sensoryFeedback(.selection, trigger: picked)
    }

    @ViewBuilder private var picture: some View {
        ZStack(alignment: .topTrailing) {
            if item.imageUrl != nil {
                RemoteImage(path: item.imageUrl, size: .full)
                    .frame(height: 176)
                    .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
            } else {
                Color.clear.frame(height: 24)
            }
            Button { dismiss() } label: { RoundIcon(name: "xmark", size: 40, glyph: 15, fill: item.imageUrl == nil ? Theme.fill : Theme.surface) }
                .buttonStyle(PressDown())
                .padding(item.imageUrl == nil ? 0 : 8)
                .accessibilityLabel("ปิด")
        }
    }

    private func options(_ g: OptGroup) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text(g.name).font(.noto(14, .subheadline, .semibold)).foregroundStyle(Theme.muted)
                Spacer()
                Text(g.min > 0 ? (g.max > 1 ? "เลือก \(g.min) ถึง \(g.max)" : "เลือก 1") : g.max > 1 ? "ไม่บังคับ ไม่เกิน \(g.max)" : "ไม่บังคับ")
                    .font(.kCaption).foregroundStyle(missing?.id == g.id ? Theme.brandDark : Theme.muted)
            }
            ForEach(g.choices) { c in
                let key = "\(g.id):\(c.id)"
                let on = picked.contains(key)
                Button { toggle(g, key) } label: {
                    HStack(spacing: 12) {
                        mark(on, round: g.max == 1)
                        Text(c.name).font(.noto(16, .body, .medium)).foregroundStyle(c.soldOut == true ? Theme.muted : Theme.ink)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        if c.soldOut == true { StatePill(text: "หมด", tone: .bad) } else if c.price > 0 { Text("+\(baht(c.price))").font(.kCallout).foregroundStyle(Theme.muted) }
                    }
                    .frame(minHeight: 48)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .disabled(c.soldOut == true)
                .accessibilityAddTraits(on ? .isSelected : [])
                RowLine()
            }
        }
    }

    /// วงกลม = เลือกอย่างเดียว · สี่เหลี่ยมมุมมน = เลือกหลายอย่าง · เลือกแล้วขอบส้มหนา 7
    private func mark(_ on: Bool, round: Bool) -> some View {
        RoundedRectangle(cornerRadius: round ? 12 : 7, style: round ? .circular : .continuous)
            .strokeBorder(on ? Theme.brand : Color(hex: 0x8E8E93), lineWidth: on ? 7 : 1.5)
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
            picked.remove(key)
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
