import SwiftUI

// เมนูบนมือถือ · เจ้าของ: MS-Menu กับ MS-Edit · หน้าร้าน/ครัว: ของหมดอย่างเดียว (SR-FrontSold)

struct PhoneMenu: View {
    /// เจ้าของแก้เมนูได้ · หน้าร้านเปิดปิดขายอย่างเดียว
    let edit: Bool
    @StateObject private var menu = Loader<MenuResponse>("/shop/menu")
    @StateObject private var desk = MenuDesk()
    @State private var newName = ""
    @State private var askCategory = false
    @State private var askIngredient = false
    @State private var removing: Ingredient?

    var body: some View {
        VStack(spacing: 0) {
            PhoneTitle(text: edit ? "เมนู" : "ของหมด") {
                if edit {
                    Menu {
                        Button("เพิ่มวัตถุดิบ", systemImage: "plus") {
                            newName = ""
                            askIngredient = true
                        }
                        Button("เพิ่มหมวด", systemImage: "folder.badge.plus") {
                            newName = ""
                            askCategory = true
                        }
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
            PhoneScroll(refresh: { await menu.load() }) {
                if let d = menu.data {
                    stock(d.ingredients ?? [])
                    ForEach(groups(d), id: \.id) { g in
                        if !g.name.isEmpty { PhoneHead(g.name) }
                        PhoneRows(data: g.items) { i in row(i, d.ingredients ?? []) }
                    }
                    if d.items.isEmpty { PintoEmpty(title: "ยังไม่มีเมนู", sub: edit ? "แตะเพิ่มเมนูเพื่อเริ่มขาย" : "เจ้าของร้านเป็นคนเพิ่มเมนู") }
                } else {
                    LoadingOrError(error: menu.error) { await menu.load() }
                }
            }
        }
        .phoneRoot()
        .task { await menu.load() }
        .alert("เพิ่มหมวด", isPresented: $askCategory) {
            TextField("เช่น เครื่องดื่ม", text: $newName)
            Button("เพิ่ม") { create("/shop/menu/categories") }
            Button("ยกเลิก", role: .cancel) {}
        }
        .alert("เพิ่มวัตถุดิบ", isPresented: $askIngredient) {
            TextField("เช่น หมูแดง ไข่ต้ม", text: $newName)
            Button("เพิ่ม") { create("/shop/ingredients") }
            Button("ยกเลิก", role: .cancel) {}
        }
        .confirm("ลบวัตถุดิบ \(removing?.name ?? "")?", isPresented: .init(get: { removing != nil }, set: { if !$0 { removing = nil } }), presenting: removing) { i in
            Button("ลบวัตถุดิบ", role: .destructive) { desk.patch(menu, "/shop/ingredients/\(i.id)", i.id, ["deleted": true]) }
            Button("ยกเลิก", role: .cancel) {}
        }
    }

    private struct Group { let id: String; let name: String; let items: [MenuItem] }

    /// มีหมวด = แยกกล่องตามหมวด · ไม่มี = กล่องเดียว
    private func groups(_ d: MenuResponse) -> [Group] {
        let cats = d.categories ?? []
        let known = Set(cats.map(\.id))
        let rest = d.items.filter { !($0.categoryId.map(known.contains) ?? false) }
        let out = cats.map { c in Group(id: c.id, name: c.name, items: d.items.filter { $0.categoryId == c.id }) } + [Group(id: "", name: cats.isEmpty || rest.count == d.items.count ? "" : "ไม่มีหมวด", items: rest)]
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
                    ForEach(ings) { x in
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
            }
        }
    }

    private func row(_ i: MenuItem, _ ings: [Ingredient]) -> some View {
        let why = i.why(ings)
        return HStack(spacing: 12) {
            if edit { NavigationLink(value: Route.phone(.item(i.id))) { info(i, why) }.buttonStyle(RowButtonStyle()).accessibilityHint("แตะเพื่อแก้เมนู") } else { info(i, why) }
            Toggle("ขาย \(i.name)", isOn: Binding(get: { i.sellable }, set: { on in
                if on, i.available, let why { Toast.show("\(why) เปิดวัตถุดิบก่อนถึงจะขายได้") } else { desk.patch(menu, "/shop/menu/items/\(i.id)", i.id, ["available": on]) }
            }))
            .labelsHidden().tint(Theme.brand)
            .disabled(desk.working.contains(i.id))
        }
        .frame(minHeight: 73)
        .opacity(desk.working.contains(i.id) ? 0.6 : 1)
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

    private func create(_ path: String) {
        let name = String(newName.trimmingCharacters(in: .whitespaces).prefix(40))
        guard !name.isEmpty else { return }
        Task { if !(await menu.run { try await APIClient.shared.run("POST", path, ["name": name]) }) { Toast.show(menu.error ?? "บันทึกไม่สำเร็จ") } }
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

    var body: some View {
        Group {
            if let d = menu.data {
                if let id {
                    if let i = d.items.first(where: { $0.id == id }) { PhoneItemForm(item: i, menu: menu) } else { PintoEmpty(title: "เมนูนี้ถูกลบแล้ว") }
                } else { PhoneItemForm(item: nil, menu: menu) }
            } else { LoadingOrError(error: menu.error) { await menu.load() } }
        }
        .phonePage(id == nil ? "เพิ่มเมนู" : "แก้เมนู")
        .task { await menu.load() }
    }
}

private struct PhoneItemForm: View {
    let item: MenuItem?
    @ObservedObject var menu: Loader<MenuResponse>
    @EnvironmentObject private var router: Router
    @Environment(\.dismiss) private var dismiss
    @State private var name: String
    @State private var price: String
    @State private var category: String
    @State private var about: String
    @State private var sheet: MenuView.Sheet?
    @State private var crop: CropJob?
    @State private var deleting = false
    @State private var flipping = false

    init(item: MenuItem?, menu: Loader<MenuResponse>) {
        self.item = item
        self.menu = menu
        _name = State(initialValue: item?.name ?? "")
        _price = State(initialValue: item.map { bahtInput($0.price) } ?? "")
        _category = State(initialValue: item?.categoryId ?? "")
        _about = State(initialValue: item?.description ?? "")
    }

    private var ingredients: [Ingredient] { menu.data?.ingredients ?? [] }
    private var changed: Bool {
        item == nil || name != item?.name || satang(price) != item?.price || about != (item?.description ?? "") || category != (item?.categoryId ?? "")
    }
    private var valid: Bool { !name.trimmingCharacters(in: .whitespaces).isEmpty && (satang(price) ?? 0) > 0 }

    var body: some View {
        PhoneScroll(refresh: { await menu.load() }) {
            if let item { photo(item) }
            PhoneCard {
                PhoneField(label: "ชื่อเมนู") { TextField("เช่น ข้าวมันไก่ต้ม", text: $name) }
                HStack(spacing: 10) {
                    PhoneField(label: "ราคา") {
                        HStack {
                            TextField("45", text: $price).keyboardType(.decimalPad)
                            Text("บาท").font(.b(15)).foregroundStyle(Theme.muted)
                        }
                    }
                    .frame(maxWidth: 150)
                    PhoneField(label: "หมวด") {
                        Menu {
                            Picker("หมวด", selection: $category) {
                                Text("ไม่ระบุ").tag("")
                                ForEach(menu.data?.categories ?? []) { Text($0.name).tag($0.id) }
                            }
                        } label: {
                            HStack {
                                Text(menu.data?.categories?.first { $0.id == category }?.name ?? "ไม่ระบุ").lineLimit(1)
                                Spacer(minLength: 0)
                                Image(systemName: "chevron.up.chevron.down").font(.system(size: 12)).foregroundStyle(Theme.muted)
                            }
                            .contentShape(Rectangle())
                        }
                    }
                }
                PhoneField(label: "คำอธิบาย ไม่บังคับ") {
                    TextField("เช่น ไก่บ้านต้ม น้ำจิ้มเต้าเจี้ยว", text: $about, axis: .vertical).lineLimit(1...4)
                        .onChange(of: about) { _, v in if v.count > 200 { about = String(v.prefix(200)) } }
                }
            }
            if let item {
                PhoneGroup {
                    PhoneSwitch(title: "เปิดขาย", sub: item.available && !item.sellable ? item.why(ingredients) : "ปิดแล้วลูกค้าเห็นทันที", on: Binding(get: { item.available }, set: { flip(item, $0) }), busy: flipping)
                    PhoneLine()
                    Button { sheet = .options(item) } label: { PhoneRow(title: "ตัวเลือก", sub: item.optionGroups.isEmpty ? "ยังไม่มี" : item.optionGroups.map { "\($0.name) \($0.choices.count) แบบ" }.joined(separator: ", ")) }
                    PhoneLine()
                    let ids = item.ingredients ?? []
                    Button { sheet = .link(item) } label: { PhoneRow(title: "วัตถุดิบที่ใช้", sub: ids.isEmpty ? "ยังไม่ผูก" : ids.compactMap { id in ingredients.first { $0.id == id }?.name }.joined(separator: ", ")) }
                }
            } else {
                Text("เพิ่มแล้วใส่รูป ตัวเลือก และวัตถุดิบต่อได้").font(.b(14)).foregroundStyle(Theme.muted).padding(.horizontal, 4)
            }
            ErrorBanner(message: menu.error)
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            PhoneFoot {
                ActButton(title: item == nil ? "เพิ่มเมนู" : "บันทึก", height: 54, size: 17, radius: 27) { await save() } then: { after() }.disabled(!valid || !changed)
            }
        }
        .toolbar {
            if item != nil { ToolbarItem(placement: .topBarTrailing) { Button("ลบ") { deleting = true }.font(.b(16, .semibold)).foregroundStyle(Theme.bad).accessibilityLabel("ลบเมนูนี้") } }
        }
        .sheet(item: $sheet) { s in
            switch s {
            case .options(let i): OptionsSheet(item: i, ingredients: ingredients, menu: menu).solidSheet()
            case .link(let i): LinkSheet(item: i, ingredients: ingredients, menu: menu).presentationDetents([.medium, .large]).solidSheet()
            case .add: EmptyView()
            }
        }
        .sheet(item: $crop) { job in
            CropView(image: job.image, ratio: 1, title: "รูปเมนู") { img in
                let (full, small) = await Task.detached(priority: .userInitiated) { ImageEncoder.menuPhoto(img) }.value
                if await menu.run({ try await APIClient.shared.upload("/shop/menu/items/\(job.target)/image", file: full, thumb: small, as: ImageSaved.self) }) { Toast.show("เปลี่ยนรูปแล้ว", good: true) }
            }
        }
        .confirm("ลบ \(item?.name ?? "")?", isPresented: $deleting) {
            Button("ลบเมนู", role: .destructive) {
                guard let item else { return }
                Task { if await menu.run({ try await APIClient.shared.run("PATCH", "/shop/menu/items/\(item.id)", ["deleted": true]) }) { dismiss() } }
            }
            Button("ยกเลิก", role: .cancel) {}
        } message: { Text("ลูกค้าจะไม่เห็นเมนูนี้อีก") }
    }

    private func photo(_ i: MenuItem) -> some View {
        RemoteImage(path: i.imageUrl, icon: "camera")
            .frame(maxWidth: .infinity).frame(height: 196)
            .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
            .overlay(alignment: .bottomTrailing) {
                PickImageButton { img in crop = CropJob(image: img, target: i.id) } label: {
                    Label(i.imageUrl == nil ? "ใส่รูป" : "เปลี่ยนรูป", systemImage: "camera").font(.b(15, .semibold)).foregroundStyle(Theme.ink)
                        .padding(.horizontal, 16).frame(height: 42).background(.white, in: Capsule())
                }
                .padding(10)
            }
    }

    private func flip(_ i: MenuItem, _ on: Bool) {
        flipping = true
        Task {
            if await menu.run({ try await APIClient.shared.run("PATCH", "/shop/menu/items/\(i.id)", ["available": on]) }) { Haptic.success() }
            flipping = false
        }
    }

    @State private var created: String?

    private func save() async -> Bool {
        let clean = name.trimmingCharacters(in: .whitespaces), text = about.trimmingCharacters(in: .whitespacesAndNewlines)
        let json: [String: Any?] = ["name": clean, "price": satang(price) ?? 0, "category_id": orNull(category.isEmpty ? nil : category), "description": text]
        let ok: Bool
        if let item {
            ok = await menu.run { try await APIClient.shared.run("PATCH", "/shop/menu/items/\(item.id)", json) }
        } else {
            ok = await menu.run { created = try await APIClient.shared.post("/shop/menu/items", json: json, as: ItemCreated.self).id }
        }
        if ok {
            Haptic.success()
            name = clean
            about = text
        }
        return ok
    }

    /// เพิ่มใหม่แล้วเปิดหน้าแก้ต่อ (ใส่รูป ตัวเลือก) · แก้แล้วกลับรายการ
    private func after() {
        if let created { router.menu = [.phone(.item(created))] } else { dismiss() }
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
