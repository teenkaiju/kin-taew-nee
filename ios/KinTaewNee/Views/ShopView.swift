import SwiftUI

/// หน้าร้าน: รูป ชื่อ คะแนน คิว วิธีรับ โปร · หมวดเมนู · เมนู (+ ตัวเลือก) · แถบตะกร้าด้านล่าง
struct ShopView: View {
    let shopId: String
    @EnvironmentObject private var cart: CartStore
    @EnvironmentObject private var favorites: FavoritesStore
    @EnvironmentObject private var session: Session
    @State private var data: ShopDetail?
    @State private var error: String?
    @State private var category = "all"
    @State private var picking: MenuItem?
    @State private var showLogin = false

    var body: some View {
        Group {
            if let data {
                content(data)
            } else if let error {
                ScrollView { ErrorBanner(message: error).padding() }
            } else {
                ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .background(Theme.bgSoft)
        .navigationTitle(data?.shop.name ?? "ร้าน")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if data != nil {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        if session.isLoggedIn { favorites.toggle(shopId) } else { showLogin = true }
                    } label: {
                        Image(systemName: favorites.ids.contains(shopId) ? "heart.fill" : "heart")
                    }
                    .accessibilityLabel("ร้านโปรด")
                }
            }
        }
        .task { await load() }
        .sheet(item: $picking) { item in
            ItemSheet(item: item, deal: data?.deals?[item.id]) { choices, note, qty in
                cart.add(shopId: shopId, item: item, choices: choices, note: note, qty: qty)
            }
            .presentationDetents([.medium, .large])
        }
        .sheet(isPresented: $showLogin) { LoginView() }
    }

    private func content(_ d: ShopDetail) -> some View {
        let shop = d.shop
        let items = d.items.filter { category == "all" || $0.categoryId == category }
        return ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                RemoteImage(path: shop.imageUrl, placeholder: shop.name)
                    .frame(height: 170)
                    .clipShape(RoundedRectangle(cornerRadius: Theme.radius))

                VStack(alignment: .leading, spacing: 6) {
                    HStack {
                        Text(shop.name).font(.title2.bold())
                        Spacer()
                        RatingLabel(rating: shop.rating, count: shop.ratingCount)
                    }
                    if !shop.description.isEmpty { Text(shop.description).foregroundStyle(Theme.muted) }
                    HStack(spacing: 8) {
                        Tag(text: shop.isOpen ? "เปิดอยู่" : "ปิดอยู่")
                        Text(shop.isOpen ? (shop.queueCount > 0 ? "\(shop.queueCount) คิว · รอ ~\(shop.waitMinutes) นาที" : "ไม่มีคิว · ทำ \(shop.prepMinutes) นาที") : "ตอนนี้ยังสั่งไม่ได้")
                            .font(.subheadline).foregroundStyle(Theme.muted)
                    }
                    Text([shop.methods.pickup ? "รับที่ร้าน" : nil, shop.methods.delivery ? "ร้านส่ง" : nil, shop.methods.dinein ? "กินที่ร้าน" : nil].compactMap { $0 }.joined(separator: " · "))
                        .font(.subheadline)
                    if shop.methods.delivery, let t = shop.delivery?.text, !t.isEmpty {
                        Text(t).font(.footnote).foregroundStyle(Theme.brand)
                    }
                }

                if let promos = d.promos, !promos.isEmpty {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 10) {
                            ForEach(promos) { p in
                                VStack(alignment: .leading, spacing: 4) {
                                    Label(p.name, systemImage: "tag.fill").font(.subheadline.weight(.semibold)).foregroundStyle(Theme.brandDark)
                                    if let t = p.text { Text(t).font(.footnote).foregroundStyle(Theme.ink).lineLimit(2) }
                                }
                                .padding(12)
                                .frame(width: 220, alignment: .leading)
                                .background(Theme.brandTint, in: RoundedRectangle(cornerRadius: Theme.radius))
                                .opacity(p.available == false ? 0.5 : 1)
                            }
                        }
                    }
                }

                if !shop.isOpen {
                    NoteBox(text: "ร้านปิดอยู่ ดูเมนูได้ แต่ยังสั่งไม่ได้", tone: .warn)
                }

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        Chip(title: "ทั้งหมด", on: category == "all") { category = "all" }
                        ForEach(d.categories) { c in Chip(title: c.name, on: category == c.id) { category = c.id } }
                    }
                }

                LazyVStack(spacing: 10) {
                    ForEach(items) { item in
                        MenuRow(
                            item: item,
                            deal: d.deals?[item.id],
                            qty: cart.qty(of: item.id, in: shopId),
                            enabled: shop.isOpen && item.isAvailable,
                            onAdd: {
                                if item.hasOptions { picking = item } else { cart.add(shopId: shopId, item: item) }
                            },
                            onRemove: { cart.removeOne(shopId: shopId, itemId: item.id) }
                        )
                    }
                }
            }
            .padding()
            .padding(.bottom, 80)
        }
        .safeAreaInset(edge: .bottom) {
            if cart.count(shopId) > 0 {
                NavigationLink(value: Route.checkout(shopId)) {
                    HStack {
                        Text("\(cart.count(shopId))")
                            .font(.subheadline.bold())
                            .frame(minWidth: 28, minHeight: 28)
                            .background(.white.opacity(0.25), in: Circle())
                        Text("ดูตะกร้า").font(.headline)
                        Spacer()
                        Text(baht(cart.total(shopId))).font(.headline)
                    }
                    .padding(.horizontal, 16)
                    .frame(height: 56)
                    .foregroundStyle(.white)
                    .background(Theme.brand, in: RoundedRectangle(cornerRadius: Theme.radius))
                    .padding(.horizontal)
                    .padding(.bottom, 8)
                }
                .buttonStyle(.plain)
            }
        }
    }

    private func load() async {
        do {
            data = try await APIClient.shared.get("/shops/\(shopId)")
        } catch {
            self.error = error.localizedDescription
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

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                Text(item.name).font(.body.weight(.semibold))
                if let desc = item.description, !desc.isEmpty {
                    Text(desc).font(.footnote).foregroundStyle(Theme.muted).lineLimit(2)
                }
                HStack(spacing: 6) {
                    if let deal, deal.kind == "item", deal.saving > 0 {
                        Text(baht(item.price - deal.saving)).foregroundStyle(Theme.brand).font(.subheadline.weight(.semibold))
                        Text(baht(item.price)).strikethrough().foregroundStyle(Theme.muted).font(.footnote)
                    } else {
                        Text(baht(item.price) + (item.hasOptions ? " ขึ้นไป" : "")).foregroundStyle(Theme.brand).font(.subheadline.weight(.semibold))
                    }
                    if let deal, deal.kind == "bogo" { Tag(text: "ซื้อ 1 แถม 1") }
                }
                if !item.isAvailable { Text("หมดแล้ว").font(.footnote).foregroundStyle(Theme.bad) }
            }
            Spacer(minLength: 0)
            ZStack(alignment: .bottomTrailing) {
                RemoteImage(path: item.imageUrl, placeholder: item.name)
                    .frame(width: 92, height: 92)
                    .clipShape(RoundedRectangle(cornerRadius: 10))
                HStack(spacing: 0) {
                    if qty > 0 && !item.hasOptions {
                        Button(action: onRemove) { Image(systemName: "minus").frame(width: 32, height: 32) }
                            .accessibilityLabel("ลด \(item.name)")
                        Text("\(qty)").font(.subheadline.bold()).frame(minWidth: 18)
                    } else if qty > 0 {
                        Text("\(qty)").font(.subheadline.bold()).frame(minWidth: 24)
                    }
                    Button(action: onAdd) { Image(systemName: "plus").frame(width: 32, height: 32) }
                        .accessibilityLabel("เพิ่ม \(item.name)")
                }
                .foregroundStyle(Theme.brand)
                .background(Color.white, in: Capsule())
                .overlay(Capsule().stroke(Theme.line))
                .padding(4)
                .disabled(!enabled)
            }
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
                            Text(item.name).font(.headline)
                            Text(baht(item.price)).foregroundStyle(Theme.brand)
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
            .navigationTitle("เลือกตัวเลือก")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } }
            }
            .safeAreaInset(edge: .bottom) {
                Button(missing.map { "เลือก\($0.name)ก่อน" } ?? "ใส่ตะกร้า · \(baht((item.price + extra) * qty))") {
                    onAdd(Array(picked), note, qty)
                    dismiss()
                }
                .buttonStyle(PrimaryButtonStyle())
                .disabled(missing != nil || !item.isAvailable)
                .padding()
                .background(.bar)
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
