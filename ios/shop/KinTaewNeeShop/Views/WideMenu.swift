import SwiftUI

// เมนูบนจอกว้าง · เจ้าของ: หมวด | รายการ | ฟอร์มแก้ (S2-Menu) · หน้าร้าน/ครัว: วัตถุดิบ | รายการ เปิดปิดขายอย่างเดียว (S2-FrontSold)

extension MenuItem {
    /// ทำไมขายไม่ได้: ไก่ทอดหมด · ปิดขายไว้
    func why(_ ingredients: [Ingredient]) -> String? {
        if !available { return "ปิดขายไว้" }
        guard !sellable else { return nil }
        let out = (stockOut ?? []).compactMap { id in ingredients.first { $0.id == id }?.name }
        return out.isEmpty ? "ตัวเลือกบังคับหมด" : out.joined(separator: " ") + "หมด"
    }
}

/// ช่องเมนูหนึ่งช่อง: รูป ชื่อ ราคา สวิตช์เปิดขาย
struct MenuCell: View {
    let item: MenuItem
    let ingredients: [Ingredient]
    var selected = false
    var big = false
    var working = false
    var open: (() -> Void)?
    let flip: (Bool) -> Void

    var body: some View {
        let why = item.why(ingredients)
        HStack(spacing: 10) {
            if let open { Button(action: open) { info(why) }.buttonStyle(RowButtonStyle()).accessibilityHint("แตะเพื่อแก้เมนู") } else { info(why) }
            Toggle("ขาย \(item.name)", isOn: Binding(get: { item.sellable }, set: { on in
                if on, item.available, let why { Toast.show("\(why) เปิดวัตถุดิบก่อนถึงจะขายได้") } else { flip(on) }
            }))
            .labelsHidden()
            .tint(Theme.brand)
            .disabled(working)
        }
        .padding(.horizontal, 10).padding(.vertical, 6)
        .frame(maxWidth: .infinity, minHeight: big ? 102 : 80)
        .background(selected ? Theme.brandTint : Theme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(selected ? Theme.brand : Theme.hair, lineWidth: selected ? 2 : 1))
        .opacity(working ? 0.6 : 1)
    }

    private func info(_ why: String?) -> some View {
        HStack(spacing: 10) {
            if item.imageUrl == nil {
                Image(systemName: "camera").font(.system(size: 15)).foregroundStyle(Theme.muted).frame(width: 50, height: 50)
                    .overlay(RoundedRectangle(cornerRadius: 11, style: .continuous).strokeBorder(Color(hex: 0xC9C9CE), style: StrokeStyle(lineWidth: 1.5, dash: [4, 3])))
            } else {
                RemoteImage(path: thumb(item.imageUrl)).frame(width: 50, height: 50).clipShape(RoundedRectangle(cornerRadius: 11, style: .continuous))
            }
            VStack(alignment: .leading, spacing: 0) {
                Text(item.name).font(.b(big ? 17 : 15, .semibold)).foregroundStyle(Theme.ink).lineLimit(3).multilineTextAlignment(.leading)
                Text(baht(item.price) + (why.map { " \($0)" } ?? "")).font(.b(13, why == nil ? .regular : .semibold)).foregroundStyle(why == nil ? Theme.muted : Theme.bad).lineLimit(2).multilineTextAlignment(.leading)
            }
            Spacer(minLength: 0)
        }
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}

/// คำสั่งที่ใช้ร่วมกันของสองหน้า
@MainActor
final class MenuDesk: ObservableObject {
    @Published var working: Set<String> = []
    func patch(_ menu: Loader<MenuResponse>, _ path: String, _ id: String, _ json: [String: Any?]) {
        working.insert(id)
        Task {
            if await menu.run({ try await APIClient.shared.run("PATCH", path, json) }) { Haptic.success() } else { Toast.show(menu.error ?? "บันทึกไม่สำเร็จ") }
            working.remove(id)
        }
    }
}

struct WideMenu: View {
    @StateObject private var menu = Loader<MenuResponse>("/shop/menu")
    @StateObject private var desk = MenuDesk()
    @Environment(\.screen) private var screen
    @State private var category = "all"
    /// เมนูที่กำลังแก้ · "" = เพิ่มเมนูใหม่
    @State private var editing: String?
    @State private var dirty = false
    @State private var wants: String?
    @State private var newName = ""
    @State private var askCategory = false
    @State private var askIngredient = false
    @State private var removing: Ingredient?

    var body: some View {
        HStack(alignment: .top, spacing: Screen.gap) {
            if let d = menu.data {
                side(d).frame(width: screen.roomy ? 168 : 148)
                grid(d)
                if let editing {
                    ItemEditor(item: d.items.first { $0.id == editing }, category: category == "all" ? nil : category, menu: menu, dirty: $dirty) { id in
                        dirty = false
                        self.editing = id
                    }
                    .id(editing)
                    .panel()
                    .frame(width: screen.roomy ? 372 : 330)
                    .transition(.opacity)
                }
            } else {
                LoadingOrError(error: menu.error) { await menu.load() }
            }
        }
        .padding(.horizontal, Screen.edge)
        .background(Theme.bgSoft)
        .toolbar(.hidden, for: .navigationBar)
        .task {
            await menu.load()
            if editing == nil { editing = menu.data?.items.first?.id ?? "" }
        }
        .confirm("ทิ้งที่แก้ไว้?", isPresented: .init(get: { wants != nil }, set: { if !$0 { wants = nil } }), presenting: wants) { id in
            Button("ทิ้ง ไม่บันทึก", role: .destructive) {
                dirty = false
                editing = id
            }
            Button("แก้ต่อ", role: .cancel) {}
        }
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

    private func edit(_ id: String) {
        guard id != editing else { return }
        if dirty { wants = id } else { editing = id }
    }

    // MARK: หมวดและวัตถุดิบ

    private func side(_ d: MenuResponse) -> some View {
        let ings = (d.ingredients ?? []).sorted { !$0.available && $1.available }
        return GeometryReader { g in
            ScrollView(showsIndicators: false) {
                VStack(alignment: .leading, spacing: 4) {
                    row("ทั้งหมด", d.items.count, "all")
                    ForEach(d.categories ?? []) { c in row(c.name, d.items.filter { $0.categoryId == c.id }.count, c.id) }
                    Button {
                        newName = ""
                        askCategory = true
                    } label: { Label("เพิ่มหมวด", systemImage: "plus").font(.b(14, .semibold)).foregroundStyle(Theme.muted).padding(.horizontal, 14).frame(minHeight: 44) }
                    Button { edit("") } label: { Label("เพิ่มเมนู", systemImage: "plus") }.buttonStyle(OutlineButtonStyle())
                    Spacer(minLength: 24)
                    HStack(spacing: 0) {
                        Text("วัตถุดิบ แตะเมื่อหมด").font(.b(14, .bold)).lineLimit(1).minimumScaleFactor(0.8)
                        Spacer(minLength: 0)
                        Menu {
                            Button("เพิ่มวัตถุดิบ", systemImage: "plus") {
                                newName = ""
                                askIngredient = true
                            }
                            if !ings.isEmpty { Menu("ลบวัตถุดิบ") { ForEach(ings) { x in Button(x.name, role: .destructive) { removing = x } } } }
                        } label: { Image(systemName: "ellipsis").font(.system(size: 15, weight: .semibold)).foregroundStyle(Theme.ink).frame(width: 36, height: 36) }
                            .accessibilityLabel("จัดการวัตถุดิบ")
                    }
                    .padding(.leading, 2)
                    if ings.isEmpty { Text("เพิ่มวัตถุดิบแล้วผูกกับเมนู กดหมดครั้งเดียวปิดทุกเมนูที่ใช้").font(.b(13)).foregroundStyle(Theme.muted) }
                    ForEach(ings) { x in
                        StockChip(name: x.name, on: x.available, full: true) { desk.patch(menu, "/shop/ingredients/\(x.id)", x.id, ["available": !x.available]) }.disabled(desk.working.contains(x.id))
                    }
                }
                .buttonStyle(RowButtonStyle())
                .padding(.bottom, 16)
                .frame(minHeight: g.size.height, alignment: .top)
            }
        }
    }

    private func row(_ name: String, _ count: Int, _ id: String) -> some View {
        let on = category == id
        return Button { category = id } label: {
            HStack {
                Text(name).font(.b(15, .semibold)).lineLimit(2).multilineTextAlignment(.leading)
                Spacer(minLength: 4)
                Text("\(count)").font(.b(14, .medium))
            }
            .foregroundStyle(on ? .white : Theme.ink)
            .padding(.horizontal, 14)
            .frame(maxWidth: .infinity, minHeight: 52)
            .background(on ? Theme.ink : .clear, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .contentShape(Rectangle())
        }
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    private func grid(_ d: MenuResponse) -> some View {
        ScrollView(showsIndicators: false) {
            if d.items.isEmpty { EmptyNote(text: "ยังไม่มีเมนู ใส่ชื่อกับราคาทางขวาเพื่อเริ่ม") }
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 260), spacing: 8)], spacing: 8) {
                ForEach(d.items.filter { category == "all" || $0.categoryId == category }) { i in
                    MenuCell(item: i, ingredients: d.ingredients ?? [], selected: editing == i.id, working: desk.working.contains(i.id), open: { edit(i.id) }) { on in
                        desk.patch(menu, "/shop/menu/items/\(i.id)", i.id, ["available": on])
                    }
                }
            }
            .padding(.bottom, 16)
        }
        .refreshable { await menu.load() }
        .frame(maxWidth: .infinity)
    }

    private func create(_ path: String) {
        let name = String(newName.trimmingCharacters(in: .whitespaces).prefix(40))
        guard !name.isEmpty else { return }
        Task { if !(await menu.run { try await APIClient.shared.run("POST", path, ["name": name]) }) { Toast.show(menu.error ?? "บันทึกไม่สำเร็จ") } }
    }
}

/// ฟอร์มแก้เมนู (item = nil คือเพิ่มใหม่)
private struct ItemEditor: View {
    let item: MenuItem?
    @ObservedObject var menu: Loader<MenuResponse>
    @Binding var dirty: Bool
    /// เปลี่ยนไปแก้เมนูไหน (หลังเพิ่มหรือลบ)
    let go: (String?) -> Void
    @State private var name: String
    @State private var price: String
    @State private var category: String
    @State private var about: String
    @State private var sheet: MenuView.Sheet?
    @State private var crop: CropJob?
    @State private var deleting = false

    init(item: MenuItem?, category: String?, menu: Loader<MenuResponse>, dirty: Binding<Bool>, go: @escaping (String?) -> Void) {
        self.item = item
        self.menu = menu
        self.go = go
        _dirty = dirty
        _name = State(initialValue: item?.name ?? "")
        _price = State(initialValue: item.map { bahtInput($0.price) } ?? "")
        _category = State(initialValue: item?.categoryId ?? category ?? "")
        _about = State(initialValue: item?.description ?? "")
    }

    private var ingredients: [Ingredient] { menu.data?.ingredients ?? [] }
    private var changed: Bool {
        name != (item?.name ?? "") || price != (item.map { bahtInput($0.price) } ?? "") || about != (item?.description ?? "") || (item != nil && category != (item?.categoryId ?? ""))
    }
    private var valid: Bool { !name.trimmingCharacters(in: .whitespaces).isEmpty && (satang(price) ?? 0) > 0 }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    Text(item == nil ? "เพิ่มเมนู" : "แก้เมนู").font(.b(18, .bold)).accessibilityAddTraits(.isHeader)
                    Spacer()
                    if item != nil { Button("ลบ") { deleting = true }.font(.b(15, .semibold)).foregroundStyle(Theme.bad).frame(minWidth: 44, minHeight: 36).accessibilityLabel("ลบ \(name)") }
                }
                if let item { photo(item) }
                field("ชื่อเมนู") { TextField("เช่น ข้าวมันไก่ต้ม", text: $name) }
                HStack(alignment: .top, spacing: 10) {
                    field("ราคา") {
                        HStack {
                            TextField("45", text: $price).keyboardType(.decimalPad)
                            Text("บาท").font(.b(15)).foregroundStyle(Theme.muted)
                        }
                    }
                    field("หมวด") {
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
                field("คำอธิบาย ไม่บังคับ") { TextField("เช่น ไก่บ้านต้ม", text: $about, axis: .vertical).lineLimit(1...4).onChange(of: about) { _, v in if v.count > 200 { about = String(v.prefix(200)) } } }
                if let item {
                    VStack(spacing: 0) {
                        link("ตัวเลือกให้ลูกค้าเลือก", item.optionGroups.isEmpty ? "ยังไม่มี" : item.optionGroups.map { "\($0.name) \($0.choices.count) แบบ" }.joined(separator: ", ")) { sheet = .options(item) }
                        Divider()
                        let ids = item.ingredients ?? []
                        link("วัตถุดิบที่ใช้", ids.isEmpty ? "ยังไม่ผูก" : ids.compactMap { id in ingredients.first { $0.id == id }?.name }.joined(separator: ", ")) { sheet = .link(item) }
                    }
                } else {
                    Text("เพิ่มแล้วใส่รูป ตัวเลือก และวัตถุดิบต่อได้").font(.b(14)).foregroundStyle(Theme.muted)
                }
                ErrorBanner(message: menu.error)
            }
            .padding(16)
        }
        .scrollDismissesKeyboard(.interactively)
        .safeAreaInset(edge: .bottom) {
            Button(menu.busy ? "กำลังบันทึก…" : item == nil ? "เพิ่มเมนู" : "บันทึก", action: save)
                .buttonStyle(BoardButtonStyle(height: 52, size: 16))
                .disabled(menu.busy || !valid || !changed)
                .padding(16)
                .background(Theme.surface)
        }
        .onChange(of: changed) { _, v in dirty = v }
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
                if await menu.run({ try await APIClient.shared.upload("/shop/menu/items/\(job.target)/image", file: full, thumb: small, as: ImageSaved.self) }) { Toast.show("เปลี่ยนรูปแล้ว") }
            }
        }
        .confirm("ลบ \(item?.name ?? "")?", isPresented: $deleting) {
            Button("ลบเมนู", role: .destructive) {
                guard let item else { return }
                Task {
                    if await menu.run({ try await APIClient.shared.run("PATCH", "/shop/menu/items/\(item.id)", ["deleted": true]) }) { go(menu.data?.items.first?.id ?? "") }
                }
            }
            Button("ยกเลิก", role: .cancel) {}
        } message: { Text("ลูกค้าจะไม่เห็นเมนูนี้อีก") }
    }

    private func photo(_ i: MenuItem) -> some View {
        RemoteImage(path: i.imageUrl, icon: "camera")
            .frame(maxWidth: .infinity).frame(height: 170)
            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
            .overlay(alignment: .bottomTrailing) {
                PickImageButton { img in crop = CropJob(image: img, target: i.id) } label: {
                    Label(i.imageUrl == nil ? "ใส่รูป" : "เปลี่ยนรูป", systemImage: "camera").font(.b(14, .semibold)).foregroundStyle(Theme.ink)
                        .padding(.horizontal, 14).frame(height: 44).background(.white, in: Capsule())
                }
                .padding(8)
            }
    }

    private func field<C: View>(_ label: String, @ViewBuilder _ content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(label).font(.b(14, .medium)).accessibilityHidden(true)
            content().font(.b(16)).foregroundStyle(Theme.ink)
                .padding(.horizontal, 14).padding(.vertical, 10)
                .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
                .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Color(hex: 0xC9C9CE)))
                .accessibilityLabel(label)
        }
    }

    private func link(_ title: String, _ sub: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 10) {
                VStack(alignment: .leading, spacing: 0) {
                    Text(title).font(.b(15, .semibold))
                    Text(sub).font(.b(13)).foregroundStyle(Theme.muted).lineLimit(2).multilineTextAlignment(.leading)
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(.system(size: 13, weight: .semibold)).foregroundStyle(Theme.muted)
            }
            .foregroundStyle(Theme.ink).padding(.vertical, 8).frame(minHeight: 56).contentShape(Rectangle())
        }
        .buttonStyle(RowButtonStyle())
    }

    private func save() {
        let json: [String: Any?] = ["name": name.trimmingCharacters(in: .whitespaces), "price": satang(price) ?? 0, "category_id": orNull(category.isEmpty ? nil : category), "description": about.trimmingCharacters(in: .whitespacesAndNewlines)]
        Task {
            if let item {
                if await menu.run({ try await APIClient.shared.run("PATCH", "/shop/menu/items/\(item.id)", json) }) {
                    name = name.trimmingCharacters(in: .whitespaces)
                    about = about.trimmingCharacters(in: .whitespacesAndNewlines)
                    dirty = false
                    Haptic.success()
                    Toast.show("บันทึกแล้ว")
                }
            } else {
                var id: String?
                if await menu.run({ id = try await APIClient.shared.post("/shop/menu/items", json: json, as: ItemCreated.self).id }) {
                    Haptic.success()
                    Toast.show("เพิ่ม \(name) แล้ว")
                    go(id)
                }
            }
        }
    }
}

// MARK: - ของหมด (หน้าร้าน/ครัว)

struct WideSoldOut: View {
    @StateObject private var menu = Loader<MenuResponse>("/shop/menu")
    @StateObject private var desk = MenuDesk()
    @Environment(\.screen) private var screen
    @State private var category = "all"

    var body: some View {
        HStack(alignment: .top, spacing: Screen.gap) {
            if let d = menu.data {
                if let ings = d.ingredients, !ings.isEmpty { stock(ings.sorted { !$0.available && $1.available }).frame(width: screen.roomy ? 262 : 220) }
                items(d)
            } else {
                LoadingOrError(error: menu.error) { await menu.load() }
            }
        }
        .padding(.horizontal, Screen.edge)
        .background(Theme.bgSoft)
        .toolbar(.hidden, for: .navigationBar)
        .task { await menu.load() }
    }

    private func stock(_ ings: [Ingredient]) -> some View {
        ScrollView(showsIndicators: false) {
            VStack(alignment: .leading, spacing: 8) {
                VStack(alignment: .leading, spacing: 0) {
                    Text("วัตถุดิบ").font(.b(18, .bold)).accessibilityAddTraits(.isHeader)
                    Text("แตะเมื่อหมด เมนูที่ใช้จะปิดให้เอง").font(.b(13)).foregroundStyle(Theme.muted)
                }
                .padding(.horizontal, 4)
                ForEach(ings) { x in
                    Button { desk.patch(menu, "/shop/ingredients/\(x.id)", x.id, ["available": !x.available]) } label: {
                        HStack {
                            Text(x.name).font(.b(18, .bold)).lineLimit(2).multilineTextAlignment(.leading)
                            Spacer(minLength: 8)
                            Text(x.available ? "มีของ" : "หมด").font(.b(14, .semibold))
                        }
                        .foregroundStyle(x.available ? Theme.ink : Theme.bad)
                        .padding(.horizontal, 16)
                        .frame(maxWidth: .infinity, minHeight: 86)
                        .background(x.available ? Theme.surface : Theme.badBg, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(x.available ? Theme.line : Theme.bad, lineWidth: x.available ? 1 : 2))
                    }
                    .buttonStyle(RowButtonStyle())
                    .opacity(desk.working.contains(x.id) ? 0.5 : 1)
                    .disabled(desk.working.contains(x.id))
                }
            }
            .padding(.bottom, 16)
        }
        .refreshable { await menu.load() }
    }

    private func items(_ d: MenuResponse) -> some View {
        let off = d.items.filter { !$0.sellable }.count
        return VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                Text("เมนู").font(.b(18, .bold)).accessibilityAddTraits(.isHeader)
                Pill(text: "ขายอยู่ \(d.items.count - off)", tone: .ok).fixedSize()
                if off > 0 { Pill(text: "ปิดอยู่ \(off)", tone: .bad).fixedSize() }
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        Chip(title: "ทั้งหมด", on: category == "all") { category = "all" }
                        ForEach(d.categories ?? []) { c in Chip(title: c.name, on: category == c.id) { category = c.id } }
                    }
                }
                .defaultScrollAnchor(.trailing)
            }
            .frame(minHeight: 46)
            ScrollView(showsIndicators: false) {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 260), spacing: 8)], spacing: 8) {
                    ForEach(d.items.filter { category == "all" || $0.categoryId == category }) { i in
                        MenuCell(item: i, ingredients: d.ingredients ?? [], big: true, working: desk.working.contains(i.id)) { on in desk.patch(menu, "/shop/menu/items/\(i.id)", i.id, ["available": on]) }
                    }
                }
                .padding(.bottom, 16)
            }
            .refreshable { await menu.load() }
        }
        .frame(maxWidth: .infinity)
    }
}
