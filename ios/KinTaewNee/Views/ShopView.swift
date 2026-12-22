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
    @State var showLogin = false
    @State var confirmBlock = false
    @Environment(\.dismiss) var dismiss
    @Environment(\.screen) var screen
    /// กว้างพอให้ตะกร้าค้างอยู่ข้างเมนู
    private var cartBeside: Bool { screen.pane >= 700 }

    /// อยู่ในกองหน้าตราบที่หน้านี้ยังไม่ถูกปิด (ตะกร้าใช้รู้ว่ากดกลับแล้วเจอเมนู)
    @State private var token: OpenShop

    /// เคยเปิดร้านนี้แล้ว = เห็นเมนูทันที แล้ว load() โหลดของใหม่มาแทน
    init(shopId: String) {
        self.shopId = shopId
        _token = State(initialValue: OpenShop(shopId))
        _data = State(initialValue: APIClient.shared.last("/shops/\(shopId)"))
    }

    var body: some View {
        Group {
            if let data, !screen.wide {
                phone(data)
            } else if let data {
                HStack(spacing: 0) {
                    content(data)
                    if cartBeside {
                        Rectangle().fill(Theme.line).frame(width: 1).ignoresSafeArea()
                        CartPanel(shopId: shopId, open: data.shop.isOpen).frame(width: screen.pane < 900 ? 280 : 340)
                    }
                }
            } else if let error {
                ScrollView { ErrorBanner(message: error).padding() }
            } else {
                opening
            }
        }
        .background(Theme.bgSoft)
        .navigationTitle(data?.shop.name ?? "ร้าน")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(.hidden, for: .tabBar)
        .toolbar(screen.wide ? .automatic : .hidden, for: .navigationBar)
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
        .confirm("บล็อกร้านนี้?", isPresented: $confirmBlock) {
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
        .task { Funnel.track("view_shop"); await load() }
        .sensoryFeedback(.success, trigger: cart.count(shopId)) { old, new in new > old }
        .sensoryFeedback(.impact(weight: .light), trigger: cart.count(shopId)) { old, new in new < old }
        .sensoryFeedback(.impact(weight: .light), trigger: favorites.ids.contains(shopId))
        .sensoryFeedback(.selection, trigger: category)
        .sheet(item: $picking) { item in
            if screen.wide {
                ItemSheet(item: item, deal: data?.deals?[item.id]) { choices, note, qty in
                    cart.add(shopId: shopId, item: item, choices: choices, note: note, qty: qty)
                }
                .presentationDetents([.medium, .large])
                .solidSheet()
            } else {
                PhoneItemSheet(item: item, deal: data?.deals?[item.id], cuisine: data?.shop.cuisine, open: data?.shop.isOpen == true) { choices, note, qty in
                    cart.add(shopId: shopId, item: item, choices: choices, note: note, qty: qty)
                }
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
                }
                ProgressView().frame(maxWidth: .infinity).padding(.vertical, 40)
            }
            .padding()
        }
    }

    private func content(_ d: ShopDetail) -> some View {
        let shop = d.shop
        let items = d.items.filter { category == "all" || $0.categoryId == category }
        return ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                // จอกว้างมาก: รูปร้านอยู่ข้างข้อมูลร้าน เมนูจะได้ขึ้นมาอยู่ในจอแรก
                let hero = screen.pane >= 900 ? AnyLayout(HStackLayout(alignment: .top, spacing: 20)) : AnyLayout(VStackLayout(alignment: .leading, spacing: 18))
                hero {
                    RemoteImage(path: shop.imageUrl, size: .full)
                        .frame(height: 210)
                        .frame(maxWidth: screen.pane >= 900 ? 380 : .infinity)
                        .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))

                    VStack(alignment: .leading, spacing: 10) {
                        Text(shop.name).font(.kTitle2).foregroundStyle(Theme.ink)
                        if !shop.description.isEmpty { Text(shop.description).font(.kSubheadline).foregroundStyle(Theme.muted) }
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                if let r = shop.rating {
                                    InfoChip(icon: "star.fill", text: String(format: "%.1f", r) + ((shop.ratingCount ?? 0) > 0 ? " (\(shop.ratingCount ?? 0))" : ""), tone: .warn)
                                }
                                InfoChip(icon: "clock", text: shop.isOpen ? (shop.queueCount > 0 ? "\(shop.queueCount) คิว · ~\(shop.waitMinutes) นาที" : "\(shop.prepMinutes) นาที") : "ปิดอยู่",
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
                    .frame(maxWidth: .infinity, alignment: .leading)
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

                CardGrid {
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
            .frame(maxWidth: 1100)
            .frame(maxWidth: .infinity)
        }
        .safeAreaInset(edge: .bottom) {
            if cart.count(shopId) > 0 && !cartBeside {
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
        } catch {
            self.error = error.localizedDescription
        }
    }
}

/// ตะกร้าที่ค้างอยู่ข้างเมนูบนจอกว้าง (แทนแถบตะกร้าด้านล่าง)
struct CartPanel: View {
    let shopId: String
    let open: Bool
    @EnvironmentObject private var cart: CartStore

    var body: some View {
        let lines = cart.lines(shopId)
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text("ตะกร้า").font(.kTitle3).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
                if lines.isEmpty {
                    VStack(spacing: 10) {
                        Image(systemName: "bag").font(.system(size: 30)).foregroundStyle(Theme.muted)
                        Text(open ? "แตะ + ที่เมนูเพื่อใส่ตะกร้า" : "ร้านปิดอยู่ ยังสั่งไม่ได้").font(.kSubheadline).foregroundStyle(Theme.muted)
                    }
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 40)
                }
                ForEach(lines) { l in
                    VStack(alignment: .leading, spacing: 6) {
                        Text(l.name).font(.kHeadline).foregroundStyle(Theme.ink)
                        if !l.choiceText.isEmpty { Text(l.choiceText).font(.kFootnote).foregroundStyle(Theme.muted) }
                        if !l.note.isEmpty { Text("หมายเหตุ: \(l.note)").font(.kFootnote).foregroundStyle(Theme.muted) }
                        HStack(spacing: 10) {
                            SoftPrice(value: l.unitPrice * l.qty).font(.kHeadline).foregroundStyle(Theme.ink)
                            Spacer(minLength: 0)
                            step("minus", "ลด \(l.name)") { cart.setQty(shopId: shopId, key: l.key, qty: l.qty - 1) }
                            Text("\(l.qty)").font(.kHeadline).frame(minWidth: 18)
                            step("plus", "เพิ่ม \(l.name)") { cart.setQty(shopId: shopId, key: l.key, qty: l.qty + 1) }
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    Divider()
                }
            }
            .padding()
        }
        .background(Theme.surface.ignoresSafeArea())
        .safeAreaInset(edge: .bottom) {
            if !lines.isEmpty {
                NavigationLink(value: Route.checkout(shopId)) {
                    HStack(spacing: 0) { SoftPrice(value: cart.total(shopId), prefix: "ไปจ่ายเงิน · ") }
                }
                .buttonStyle(PrimaryButtonStyle(orange: true))
                .padding()
                .background(Theme.surface)
            }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel("ตะกร้า")
    }

    private func step(_ icon: String, _ label: String, _ action: @escaping () -> Void) -> some View {
        Button { withAnimation(Motion.out(0.3)) { action() } } label: {
            Image(systemName: icon).font(.subheadline.weight(.bold))
                .frame(width: 34, height: 34)
                .foregroundStyle(Theme.ink)
                .background(Theme.fill, in: Circle())
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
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
