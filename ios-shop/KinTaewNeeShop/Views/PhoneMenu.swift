import SwiftUI

// เมนูบนมือถือ · เจ้าของ: MS-Menu กับ MS-Edit · หน้าร้าน/ครัว: ของหมดอย่างเดียว (SR-FrontSold)

struct PhoneMenu: View {
    /// เจ้าของแก้เมนูได้ · หน้าร้านเปิดปิดขายอย่างเดียว
    let edit: Bool
    @StateObject private var menu = Loader<MenuResponse>("/shop/menu")
    @StateObject private var desk = MenuDesk()
    @State private var view = MenuView()
    @State private var allStock = false
    @State private var askCategory = false
    @State private var askReopen = false
    @State private var askIngredient = false
    @State private var removing: Ingredient?

    var body: some View {
        VStack(spacing: 0) {
            PhoneTitle(text: edit ? "เมนู" : "ของหมด") {
                if edit {
                    Menu {
                        Button("เพิ่มวัตถุดิบ", systemImage: "plus") { askIngredient = true }
                        Button("จัดหมวด", systemImage: "folder") { askCategory = true }
                        Button("แก้หลายเมนู", systemImage: "checklist") { withAnimation(Motion.move) { view.picks = [] } }.disabled(menu.data?.items.isEmpty != false)
                        if let ings = menu.data?.ingredients, !ings.isEmpty {
                            Menu("ลบวัตถุดิบ", systemImage: "trash") { ForEach(ings) { x in Button(x.name, role: .destructive) { removing = x } } }
                        }
                    } label: { RoundIcon(icon: "ellipsis") }
                        .accessibilityLabel("จัดการวัตถุดิบและหมวด")
                    NavigationLink(value: Route.phone(.item(nil))) {
                        Label("เพิ่มเมนู", systemImage: "plus").font(.b(15, .semibold)).foregroundStyle(.white).padding(.horizontal, 18).frame(height: 42).background(Theme.ink, in: Capsule()).fixedSize()
                    }
                    .buttonStyle(RowButtonStyle())
                }
            }
            if let d = menu.data, tabs(d).count > 1 { chips(tabs(d)) }
            PhoneScroll(refresh: { await menu.load() }) {
                if let d = menu.data {
                    if view.picks == nil { stock(d.ingredients ?? []) }
                    if d.items.count > MenuLimits.search { MenuSearch(text: $view.query) }
                    if view.category == "out", view.picks == nil, edit {
                        Button("เปิดขายทุกอย่างที่หมด") { askReopen = true }.buttonStyle(PhoneButtonStyle(look: .line, height: 48))
                    }
                    let list = groups(d)
                    ForEach(list, id: \.id) { g in
                        if !g.name.isEmpty { head(g) }
                        PhoneRows(data: g.items) { i in row(i, d.ingredients ?? []) }
                    }
                    if list.isEmpty, !d.items.isEmpty { PintoEmpty(title: view.searching ? "ไม่พบเมนูนี้" : "ไม่มีเมนูในหมวดนี้") }
                    if d.items.isEmpty { PintoEmpty(title: "ยังไม่มีเมนู", sub: edit ? "แตะเพิ่มเมนูเพื่อเริ่มขาย" : "เจ้าของร้านเป็นคนเพิ่มเมนู") }
                } else {
                    LoadingOrError(error: menu.error) { await menu.load() }
                }
            }
            if view.picks != nil { BulkBar(menu: menu, desk: desk, view: $view).transition(.move(edge: .bottom).combined(with: .opacity)) }
        }
        .phoneRoot()
        .task { await menu.load() }
        .sheet(isPresented: $askCategory) { CategorySheet(menu: menu) }
        .confirm("เปิดขายทุกอย่างที่หมด?", isPresented: $askReopen) {
            Button("เปิดทั้งหมด") {
                desk.reopen(menu)
                view.category = "all"
            }
            Button("ยกเลิก", role: .cancel) {}
        }
        .sheet(isPresented: $askIngredient) { IngredientSheet(menu: menu) }
        .confirm("ลบวัตถุดิบ \(removing?.name ?? "")?", isPresented: .init(get: { removing != nil }, set: { if !$0 { removing = nil } }), presenting: removing) { i in
            Button("ลบวัตถุดิบ", role: .destructive) { desk.patch(menu, "/shop/ingredients/\(i.id)", i.id, ["deleted": true]) }
            Button("ยกเลิก", role: .cancel) {}
        }
    }

    /// แถบหมวดใต้หัว อยู่กับที่ตอนเลื่อน
    private func tabs(_ d: MenuResponse) -> [(id: String, title: String)] {
        let out = d.items.filter { !$0.sellable }.count
        return [("all", "ทั้งหมด \(d.items.count)")] + (out > 0 ? [("out", "หมดอยู่ \(out)")] : [])
            + (d.categories ?? []).map { c in (c.id, "\(c.name) \(d.items.filter { $0.categoryId == c.id }.count)") }
    }

    private func chips(_ list: [(id: String, title: String)]) -> some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) { ForEach(list, id: \.id) { c in Chip(title: c.title, on: view.category == c.id) { view.category = c.id } } }.padding(.horizontal, 16)
        }
        .padding(.top, 4).padding(.bottom, 10)
    }

    /// ชื่อหมวด กับปุ่มปิดเปิดทั้งหมวด
    private func head(_ g: Group) -> some View {
        let open = g.items.contains(where: \.available)
        return HStack {
            PhoneHead(g.name)
            Spacer(minLength: 0)
            if edit, view.picks == nil, !view.searching, view.category != "out", !g.id.isEmpty {
                Button(open ? "ปิดทั้งหมวด" : "เปิดทั้งหมวด") { Task { _ = await desk.apply(menu, g.items, ["available": !open]) } }
                    .font(.b(14, .semibold)).foregroundStyle(Theme.brandDark).frame(minHeight: 44).padding(.bottom, -10)
                    .accessibilityLabel("\(open ? "ปิด" : "เปิด")ทั้งหมวด \(g.name)")
            }
        }
    }

    private struct Group { let id: String; let name: String; let items: [MenuItem] }

    /// มีหมวด = แยกกล่องตามหมวด · ไม่มี = กล่องเดียว
    private func groups(_ d: MenuResponse) -> [Group] {
        let cats = d.categories ?? []
        let known = Set(cats.map(\.id))
        let items = d.items.filter(view.shows)
        let rest = items.filter { !($0.categoryId.map(known.contains) ?? false) }
        let out = cats.map { c in Group(id: c.id, name: c.name, items: items.filter { $0.categoryId == c.id }) } + [Group(id: "", name: cats.isEmpty || rest.count == items.count ? "" : "ไม่มีหมวด", items: rest)]
        return out.filter { !$0.items.isEmpty }
    }

    @ViewBuilder
    private func stock(_ all: [Ingredient]) -> some View {
        let ings = all.sorted { !$0.available && $1.available }
        if ings.isEmpty {
            Text(edit ? "เพิ่มวัตถุดิบแล้วผูกกับเมนู กดหมดครั้งเดียวปิดทุกเมนูที่ใช้" : "ปิดเมนูที่หมด ลูกค้าจะสั่งไม่ได้ทันที").font(.b(14)).foregroundStyle(Theme.muted)
        } else {
            VStack(alignment: .leading, spacing: 8) {
                Text("แตะวัตถุดิบที่หมด เมนูที่ใช้จะปิดให้เอง").font(.b(14)).foregroundStyle(Theme.muted)
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible())], spacing: 8) {
                    ForEach(allStock ? ings : ings.enumerated().filter { $0.offset < MenuLimits.stock || !$0.element.available }.map(\.element)) { x in
                        Button { desk.patch(menu, "/shop/ingredients/\(x.id)", x.id, ["available": !x.available]) } label: {
                            HStack(spacing: 6) {
                                Text(x.name).font(.b(16, .bold)).lineLimit(1).minimumScaleFactor(0.75)
                                Spacer(minLength: 0)
                                Text(x.available ? "มีของ" : "หมด").font(.b(13, .semibold)).fixedSize()
                            }
                            .foregroundStyle(x.available ? Theme.ink : Theme.bad)
                            .padding(.horizontal, 14)
                            .frame(maxWidth: .infinity, minHeight: 52)
                            .background(x.available ? Theme.surface : Theme.badBg, in: RoundedRectangle(cornerRadius: 15, style: .continuous))
                            .overlay(RoundedRectangle(cornerRadius: 15, style: .continuous).strokeBorder(x.available ? Theme.line : Theme.bad, lineWidth: x.available ? 1 : 1.5))
                        }
                        .buttonStyle(RowButtonStyle())
                        .opacity(desk.working.contains(x.id) ? 0.5 : 1)
                        .disabled(desk.working.contains(x.id))
                        .contextMenu { if edit { Button("ลบวัตถุดิบ", systemImage: "trash", role: .destructive) { removing = x } } }
                        .accessibilityLabel(x.available ? "\(x.name) มีของ แตะเมื่อหมด" : "\(x.name) หมด แตะเมื่อมีของ")
                    }
                }
                if ings.count > MenuLimits.stock {
                    Button(allStock ? "ย่อวัตถุดิบ" : "ดูวัตถุดิบทั้งหมด \(ings.count)") { withAnimation(Motion.move) { allStock.toggle() } }
                        .font(.b(15, .semibold)).foregroundStyle(Theme.brandDark).frame(minHeight: 44)
                }
            }
        }
    }

    private func row(_ i: MenuItem, _ ings: [Ingredient]) -> some View {
        let why = i.why(ings)
        return HStack(spacing: 12) {
            if let picks = view.picks {
                Button {
                    Haptic.tap()
                    view.tap(i.id)
                } label: { HStack(spacing: 12) { PickBox(on: picks.contains(i.id)); info(i, why) } }
                    .buttonStyle(RowButtonStyle())
                    .accessibilityAddTraits(picks.contains(i.id) ? .isSelected : [])
            } else {
                if edit { NavigationLink(value: Route.phone(.item(i.id))) { info(i, why) }.buttonStyle(RowButtonStyle()).accessibilityHint("แตะเพื่อแก้เมนู") } else { info(i, why) }
                Toggle("ขาย \(i.name)", isOn: Binding(get: { i.sellable }, set: { on in
                    if on, i.available, let why { Toast.show("\(why) เปิดวัตถุดิบก่อนถึงจะขายได้") } else if edit { desk.flip(menu, i, on) } else { desk.patch(menu, "/shop/menu/items/\(i.id)", i.id, ["available": on]) }
                }))
                .labelsHidden().tint(Theme.brand)
                .disabled(desk.working.contains(i.id))
            }
        }
        .frame(minHeight: 73)
        .opacity(desk.working.contains(i.id) ? 0.6 : 1)
        .contextMenu {
            if edit, view.picks == nil {
                Button(i.available ? "ปิดขาย" : "เปิดขาย", systemImage: i.available ? "eye.slash" : "eye") { desk.flip(menu, i, !i.available) }
                Button("เลือกหลายเมนู", systemImage: "checklist") { withAnimation(Motion.move) { view.picks = [i.id] } }
                Button("ลบ", systemImage: "trash", role: .destructive) { Task { _ = await desk.apply(menu, [i], ["deleted": true]) } }
            }
        }
    }

    private func info(_ i: MenuItem, _ why: String?) -> some View {
        HStack(spacing: 12) {
            if edit {
                if i.imageUrl == nil {
                    Image(systemName: "camera").font(.system(size: 15)).foregroundStyle(Theme.muted).frame(width: 50, height: 50)
                        .overlay(RoundedRectangle(cornerRadius: 13, style: .continuous).strokeBorder(Theme.dim, style: StrokeStyle(lineWidth: 1.5, dash: [4, 3])))
                } else {
                    RemoteImage(path: thumb(i.imageUrl)).frame(width: 50, height: 50).clipShape(RoundedRectangle(cornerRadius: 13, style: .continuous))
                }
            }
            VStack(alignment: .leading, spacing: 0) {
                Text(i.name).font(.b(16, .semibold)).foregroundStyle(why == nil ? Theme.ink : Theme.muted).multilineTextAlignment(.leading)
                if let why { Text(edit ? "\(baht(i.price)) \(why)" : why).font(.b(14, .semibold)).foregroundStyle(Theme.bad) } else if edit { Text(baht(i.price)).font(.b(14)).foregroundStyle(Theme.muted) }
            }
            Spacer(minLength: 0)
        }
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}

/// ช่องกรอกที่มีป้ายเล็กอยู่ในกรอบ
struct PhoneField<Content: View>: View {
    let label: String
    @ViewBuilder let content: () -> Content
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(label).font(.b(12, .medium)).foregroundStyle(Theme.muted).accessibilityHidden(true)
            content().font(.b(16, .semibold)).foregroundStyle(Theme.ink).accessibilityLabel(label)
        }
        .padding(.horizontal, 14).padding(.vertical, 8)
        .frame(maxWidth: .infinity, minHeight: 58, alignment: .leading)
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Theme.dim))
    }
}

/// แก้เมนู หรือเพิ่มเมนูใหม่ (id = nil) · แบบ: MS-Edit
struct PhoneItem: View {
    let id: String?
    @StateObject private var menu = Loader<MenuResponse>("/shop/menu")
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        Group {
            if let d = menu.data {
                if let id {
                    if let i = d.items.first(where: { $0.id == id }) { form(i) } else { PintoEmpty(title: "เมนูนี้ถูกลบแล้ว") }
                } else { form(nil) }
            } else { LoadingOrError(error: menu.error) { await menu.load() } }
        }
        .phonePage(id == nil ? "เพิ่มเมนู" : "แก้เมนู")
        .task { await menu.load() }
    }

    private func form(_ i: MenuItem?) -> some View {
        ItemForm(item: i, menu: menu) { r in
            if case .more = r { return }
            dismiss()
        }
    }
}

// MARK: - ขายหน้าร้าน

/// ออกคิวให้ลูกค้าหน้าร้าน · แบบ: MS-Walkin
struct PhoneWalkin: View {
    @EnvironmentObject private var store: ShopStore
    @EnvironmentObject private var desk: PhoneDesk
    @Environment(\.dismiss) private var dismiss
    @StateObject private var menu = Loader<MenuResponse>("/shop/menu")
    @State private var picked: [String: Int] = [:]
    @State private var dineIn = false
    @State private var note = ""
    @State private var issued: Int?

    private var total: Int { (menu.data?.items ?? []).reduce(0) { $0 + $1.price * (picked[$1.id] ?? 0) } }

    var body: some View {
        PhoneScroll(refresh: { await menu.load() }) {
            PhoneSegs(options: [(false, "กลับบ้าน"), (true, "กินที่ร้าน")], value: $dineIn)
            if let d = menu.data {
                PhoneRows(data: d.items) { row($0) }
                PhoneCard {
                    TextField("หมายเหตุ เช่น ไม่เอาหนัง", text: $note, axis: .vertical).font(.b(16)).lineLimit(1...3)
                }
                Text("ลูกค้าจ่ายที่ร้านตามปกติ คิวนี้ต่อจากออเดอร์ออนไลน์").font(.b(13)).foregroundStyle(Theme.muted).padding(.horizontal, 4)
            } else { LoadingOrError(error: menu.error) { await menu.load() } }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            PhoneFoot {
                HStack(spacing: 16) {
                    VStack(alignment: .leading, spacing: 0) {
                        Text("รับเงินที่ร้าน").font(.b(13)).foregroundStyle(Theme.muted)
                        Text(baht(total)).font(.b(26, .bold)).lineLimit(1).minimumScaleFactor(0.6).contentTransition(.numericText(value: Double(total))).animation(Motion.number, value: total)
                    }
                    .accessibilityElement(children: .combine)
                    .frame(width: 120, alignment: .leading)
                    ActButton(title: "ออกคิว", height: 54, size: 17, radius: 27) { await issue() } then: {
                        desk.lane = .cooking
                        dismiss()
                        Toast.show(issued.map { "ออกคิว \($0) แล้ว" } ?? "ออกคิวแล้ว", good: true)
                        await store.resync()
                    }
                    .disabled(total == 0)
                }
            }
        }
        .phonePage("ขายหน้าร้าน")
        .task { await menu.load() }
    }

    private func row(_ m: MenuItem) -> some View {
        let q = picked[m.id] ?? 0
        return HStack(spacing: 6) {
            VStack(alignment: .leading, spacing: 0) {
                Text(m.name).font(.b(16, .semibold)).foregroundStyle(m.sellable ? Theme.ink : Theme.muted)
                Text(m.sellable ? baht(m.price) : "หมด").font(.b(14)).foregroundStyle(m.sellable ? Theme.muted : Theme.bad)
            }
            .accessibilityElement(children: .combine)
            Spacer(minLength: 4)
            step("minus", "ลด \(m.name)", q > 0) { picked[m.id] = q - 1 }
            Text("\(q)").font(.b(18, .bold)).foregroundStyle(q > 0 ? Theme.brand : Theme.dim).frame(minWidth: 30)
                .contentTransition(.numericText(value: Double(q))).animation(Motion.number, value: q).accessibilityLabel("จำนวน \(q)")
            step("plus", "เพิ่ม \(m.name)", m.sellable && q < 50) { picked[m.id] = q + 1 }
        }
        .frame(minHeight: 66)
    }

    private func step(_ icon: String, _ label: String, _ on: Bool, _ action: @escaping () -> Void) -> some View {
        Button {
            Haptic.tap()
            action()
        } label: { Image(systemName: icon).font(.system(size: 15, weight: .semibold)).foregroundStyle(on ? Theme.ink : Theme.dim).frame(width: 44, height: 44).background(Theme.fill, in: Circle()) }
            .buttonStyle(RowButtonStyle())
            .disabled(!on)
            .accessibilityLabel(label)
    }

    private func issue() async -> Bool {
        do {
            let items = picked.filter { $0.value > 0 }.map { ["id": $0.key, "qty": $0.value] as [String: Any] }
            let r: WalkinCreated = try await APIClient.shared.post("/shop/walkins", json: ["items": items, "dine_in": dineIn, "note": note])
            issued = r.walkin?.queueNo
            Haptic.success()
            Chime.shared.play(.done)
            return true
        } catch {
            Haptic.error()
            Chime.shared.play(.error)
            Toast.show(error)
            return false
        }
    }
}
