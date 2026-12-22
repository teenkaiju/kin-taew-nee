import SwiftUI

/// เมนูและวัตถุดิบ (เจ้าของร้าน): เพิ่ม/แก้ราคา/รูป/ตัวเลือก/หมวด · ของหมดกดครั้งเดียว
struct MenuView: View {
    @StateObject private var menu = Loader<MenuResponse>("/shop/menu")
    @State private var tab = "menu"
    @State private var category = "all"
    @State private var sheet: Sheet?
    @State private var priceFor: MenuItem?
    @State private var price = ""
    @State private var deleting: MenuItem?
    @State private var removing: Ingredient?
    @State private var newName = ""
    @State private var askCategory = false
    @State private var askIngredient = false
    @State private var working: Set<String> = []
    @State private var crop: CropJob?
    @Environment(\.screen) private var screen

    enum Sheet: Identifiable {
        case add, options(MenuItem), link(MenuItem)
        var id: String {
            switch self {
            case .add: return "add"
            case .options(let i): return "o" + i.id
            case .link(let i): return "l" + i.id
            }
        }
    }

    private var ingredients: [Ingredient] { menu.data?.ingredients ?? [] }
    private var categories: [MenuCategory] { menu.data?.categories ?? [] }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 12) {
                let out = ingredients.filter { !$0.available }
                Segments(options: [("menu", "เมนู"), ("ing", out.isEmpty ? "วัตถุดิบ" : "วัตถุดิบ · หมด \(out.count)")], value: $tab)
                if !out.isEmpty { NoteBox(text: "วัตถุดิบหมด: \(out.map(\.name).joined(separator: ", ")) · เมนูและตัวเลือกที่ผูกไว้ปิดอยู่", tone: .warn) }
                if let d = menu.data {
                    ErrorBanner(message: menu.error)
                    if tab == "menu" { items(d) } else { ingredientList(d) }
                } else {
                    LoadingOrError(error: menu.error) { await menu.load() }
                }
            }
            .padding(16)
            .frame(maxWidth: screen.wide ? 1400 : 720)
            .frame(maxWidth: .infinity)
        }
        .background(Theme.bgSoft)
        .navigationTitle("เมนู")
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button { if tab == "menu" { sheet = .add } else { newName = ""; askIngredient = true } } label: { Label("เพิ่ม", systemImage: "plus") }
                    .labelStyle(.titleAndIcon)
            }
        }
        .refreshable { await menu.load() }
        .task { await menu.load() }
        .sheet(item: $sheet) { s in
            switch s {
            case .add: AddItemSheet(categories: categories, menu: menu).presentationDetents([.medium, .large]).solidSheet()
            case .options(let i): OptionsSheet(item: i, ingredients: ingredients, menu: menu).solidSheet()
            case .link(let i): LinkSheet(item: i, ingredients: ingredients, menu: menu).presentationDetents([.medium, .large]).solidSheet()
            }
        }
        .sheet(item: $crop) { job in
            CropView(image: job.image, ratio: 1, title: "รูปเมนู") { img in
                let (full, thumb) = await Task.detached(priority: .userInitiated) { ImageEncoder.menuPhoto(img) }.value
                if await menu.run({ try await APIClient.shared.upload("/shop/menu/items/\(job.target)/image", file: full, thumb: thumb, as: ImageSaved.self) }) { Toast.show("เปลี่ยนรูปแล้ว") }
            }
        }
        .alert("ราคาใหม่ของ \(priceFor?.name ?? "") (บาท)", isPresented: .init(get: { priceFor != nil }, set: { if !$0 { priceFor = nil } }), presenting: priceFor) { i in
            TextField("บาท", text: $price).keyboardType(.decimalPad)
            Button("บันทึก") {
                if let p = satang(price), p > 0 { patch("/shop/menu/items/\(i.id)", i.id, ["price": p]) } else { Toast.show("ใส่ราคาเป็นตัวเลข") }
            }
            Button("ยกเลิก", role: .cancel) {}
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
        .confirm("ลบ \(deleting?.name ?? "")?", isPresented: .init(get: { deleting != nil }, set: { if !$0 { deleting = nil } }), presenting: deleting) { i in
            Button("ลบเมนู", role: .destructive) { patch("/shop/menu/items/\(i.id)", i.id, ["deleted": true]) }
            Button("ยกเลิก", role: .cancel) {}
        }
        .confirm("ลบวัตถุดิบ \(removing?.name ?? "")?", isPresented: .init(get: { removing != nil }, set: { if !$0 { removing = nil } }), presenting: removing) { i in
            Button("ลบวัตถุดิบ", role: .destructive) { patch("/shop/ingredients/\(i.id)", i.id, ["deleted": true]) }
            Button("ยกเลิก", role: .cancel) {}
        }
    }

    // MARK: - เมนู

    @ViewBuilder
    private func items(_ d: MenuResponse) -> some View {
        ChipRow {
            Chip(title: "ทั้งหมด · \(d.items.count)", on: category == "all") { category = "all" }
            ForEach(categories) { c in
                Chip(title: "\(c.name) · \(d.items.filter { $0.categoryId == c.id }.count)", on: category == c.id) { category = c.id }
            }
            Chip(title: "+ หมวด") {
                newName = ""
                askCategory = true
            }
        }
        if d.items.isEmpty { EmptyNote(text: "ยังไม่มีเมนู กด \"+ เพิ่ม\" เพื่อเริ่ม") }
        CardGrid { ForEach(d.items.filter { category == "all" || $0.categoryId == category }) { i in row(i) } }
        if !d.items.isEmpty { Text("ปิดเมนูที่หมดแล้ว ลูกค้าจะเห็นเป็น \"หมดแล้ว\" และสั่งไม่ได้ทันที").hint() }
    }

    private func row(_ i: MenuItem) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 12) {
                PickImageButton { img in crop = CropJob(image: img, target: i.id) } label: {
                    RemoteImage(path: thumb(i.imageUrl), icon: "camera").frame(width: 64, height: 64).clipShape(RoundedRectangle(cornerRadius: 12))
                }
                .accessibilityLabel("เปลี่ยนรูป \(i.name)")
                VStack(alignment: .leading, spacing: 2) {
                    Text(i.name).font(.kBody.weight(.semibold)).foregroundStyle(i.sellable ? Theme.ink : Theme.muted)
                    Text(baht(i.price)).font(.kSubheadline).foregroundStyle(Theme.muted)
                    if let w = why(i) {
                        Text(w).font(.kCaption).foregroundStyle(Theme.bad)
                    } else if let ids = i.ingredients, !ids.isEmpty {
                        Text("ใช้ \(names(ids))").font(.kCaption).foregroundStyle(Theme.muted).lineLimit(1)
                    }
                }
                Spacer(minLength: 4)
                stock(i.available, on: "มีขาย") { patch("/shop/menu/items/\(i.id)", i.id, ["available": !i.available]) }
                    .opacity(working.contains(i.id) ? 0.5 : 1)
                    .disabled(working.contains(i.id))
            }
            HStack(spacing: 8) {
                small("แก้ราคา") {
                    price = bahtInput(i.price)
                    priceFor = i
                }
                small("ตัวเลือก" + (i.optionGroups.isEmpty ? "" : " (\(i.optionGroups.count))")) { sheet = .options(i) }
                small("วัตถุดิบ" + ((i.ingredients ?? []).isEmpty ? "" : " (\(i.ingredients!.count))")) { sheet = .link(i) }
                Button { deleting = i } label: { Image(systemName: "trash").frame(width: 40, height: 36).foregroundStyle(Theme.bad) }.accessibilityLabel("ลบ \(i.name)")
            }
        }
        .card()
    }

    private func small(_ title: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) { Text(title).lineLimit(1).minimumScaleFactor(0.75) }.buttonStyle(SecondaryButtonStyle(height: 36))
    }

    private func stock(_ on: Bool, on label: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(on ? label : "หมด").font(.kSubheadline.weight(.semibold)).frame(minWidth: 64, minHeight: 38)
                .foregroundStyle(on ? Theme.ok : Theme.bad).background(on ? Theme.okBg : Theme.badBg, in: Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(on ? "\(label) แตะเมื่อหมด" : "หมด แตะเพื่อเปิดขาย")
    }

    private func names(_ ids: [String]) -> String { ids.compactMap { id in ingredients.first { $0.id == id }?.name }.joined(separator: ", ") }

    private func why(_ i: MenuItem) -> String? {
        guard i.available, !i.sellable else { return nil }
        let out = i.stockOut ?? []
        return out.isEmpty ? "หมดเพราะตัวเลือกบังคับหมดทุกตัว" : "หมดเพราะวัตถุดิบ: \(names(out))"
    }

    // MARK: - วัตถุดิบ

    @ViewBuilder
    private func ingredientList(_ d: MenuResponse) -> some View {
        if ingredients.isEmpty { EmptyNote(text: "ยังไม่มีวัตถุดิบ เพิ่มแล้วไปผูกกับเมนูหรือตัวเลือกในแท็บเมนู") }
        CardGrid {
            ForEach(ingredients) { x in
                HStack(spacing: 8) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(x.name).font(.kBody.weight(.semibold)).foregroundStyle(x.available ? Theme.ink : Theme.bad)
                        Text(usage(x.id, d.items)).hint()
                    }
                    Spacer(minLength: 4)
                    stock(x.available, on: "มีของ") { patch("/shop/ingredients/\(x.id)", x.id, ["available": !x.available]) }
                        .disabled(working.contains(x.id))
                    Button { removing = x } label: { Image(systemName: "xmark").frame(width: 36, height: 40).foregroundStyle(Theme.muted) }.accessibilityLabel("ลบวัตถุดิบ \(x.name)")
                }
                .card()
            }
        }
        Text("กด \"หมด\" ครั้งเดียว ทุกเมนู/ตัวเลือกที่ใช้วัตถุดิบนี้หมดตามทันที · กด \"มีของ\" เพื่อเปิดขายคืน").hint()
    }

    private func usage(_ id: String, _ items: [MenuItem]) -> String {
        let menus = items.filter { ($0.ingredients ?? []).contains(id) }
        let choices = items.flatMap { i in i.optionGroups.flatMap(\.choices).filter { ($0.ingredients ?? []).contains(id) }.map { "\(i.name) · \($0.name)" } }
        if menus.isEmpty, choices.isEmpty { return "ยังไม่ได้ผูกกับเมนูไหน" }
        return [menus.isEmpty ? nil : "ใช้ใน \(menus.count) เมนู", choices.isEmpty ? nil : "ตัวเลือก: \(choices.joined(separator: ", "))"].compactMap { $0 }.joined(separator: " · ")
    }

    // MARK: - คำสั่ง

    private func patch(_ path: String, _ id: String, _ json: [String: Any?]) {
        working.insert(id)
        Task {
            if await menu.run({ try await APIClient.shared.run("PATCH", path, json) }) { Haptic.success() } else { Toast.show(menu.error ?? "บันทึกไม่สำเร็จ") }
            working.remove(id)
        }
    }

    private func create(_ path: String) {
        let name = String(newName.trimmingCharacters(in: .whitespaces).prefix(40))
        guard !name.isEmpty else { return }
        Task { if !(await menu.run { try await APIClient.shared.run("POST", path, ["name": name]) }) { Toast.show(menu.error ?? "บันทึกไม่สำเร็จ") } }
    }
}

/// เพิ่มเมนูใหม่ (เพิ่มต่อเนื่องได้หลายรายการ)
private struct AddItemSheet: View {
    let categories: [MenuCategory]
    @ObservedObject var menu: Loader<MenuResponse>
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var price = ""
    @State private var category = ""

    var body: some View {
        NavigationStack {
            Page(title: "เพิ่มเมนู", form: true) {
                Field(label: "ชื่อเมนู", text: $name, placeholder: "เช่น ข้าวมันไก่ต้ม")
                Field(label: "ราคา (บาท)", text: $price, placeholder: "45", keyboard: .decimalPad)
                HStack {
                    Text("หมวด").font(.kSubheadline.weight(.medium))
                    Spacer()
                    Picker("หมวด", selection: $category) {
                        Text("ไม่ระบุ").tag("")
                        ForEach(categories) { Text($0.name).tag($0.id) }
                    }
                    .tint(Theme.brandDark)
                }
                ErrorBanner(message: menu.error)
                Button(menu.busy ? "กำลังบันทึก…" : "เพิ่มเมนู") {
                    Task {
                        let ok = await menu.run { try await APIClient.shared.run("POST", "/shop/menu/items", ["name": name.trimmingCharacters(in: .whitespaces), "price": satang(price) ?? 0, "category_id": orNull(category.isEmpty ? nil : category)]) }
                        if ok {
                            Toast.show("เพิ่ม \(name) แล้ว")
                            name = ""
                            price = ""
                        }
                    }
                }
                .buttonStyle(PrimaryButtonStyle())
                .disabled(menu.busy || name.trimmingCharacters(in: .whitespaces).isEmpty || (satang(price) ?? 0) <= 0)
                Text("เพิ่มรูปได้โดยแตะช่องรูปในรายการเมนู").hint()
            }
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("เสร็จ") { dismiss() } } }
        }
    }
}

/// ผูกวัตถุดิบหลักกับเมนู (หมดตัวไหน = เมนูหมด)
private struct LinkSheet: View {
    let item: MenuItem
    let ingredients: [Ingredient]
    @ObservedObject var menu: Loader<MenuResponse>
    @Environment(\.dismiss) private var dismiss
    @State private var picked: [String]

    init(item: MenuItem, ingredients: [Ingredient], menu: Loader<MenuResponse>) {
        self.item = item
        self.ingredients = ingredients
        self.menu = menu
        _picked = State(initialValue: item.ingredients ?? [])
    }

    var body: some View {
        NavigationStack {
            Page(title: "วัตถุดิบของ \(item.name)", form: true) {
                Text("วัตถุดิบหลักของเมนู (หมด = เมนูหมด) · ถ้าใช้แค่บางตัวเลือก ให้ผูกที่ปุ่ม \"ตัวเลือก\" แทน").hint()
                if ingredients.isEmpty { EmptyNote(text: "ยังไม่มีวัตถุดิบ เพิ่มได้ที่แท็บวัตถุดิบ") }
                FlowLayout {
                    ForEach(ingredients) { x in
                        Chip(title: x.available ? x.name : "\(x.name) (หมด)", on: picked.contains(x.id)) {
                            if let i = picked.firstIndex(of: x.id) { picked.remove(at: i) } else if picked.count < 8 { picked.append(x.id) }
                        }
                    }
                }
                ErrorBanner(message: menu.error)
                Button("บันทึก") {
                    Task { if await menu.run({ try await APIClient.shared.run("PATCH", "/shop/menu/items/\(item.id)", ["ingredients": picked]) }) { dismiss() } }
                }
                .buttonStyle(PrimaryButtonStyle())
                .disabled(menu.busy)
            }
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } } }
        }
    }
}

/// แก้ตัวเลือกของเมนู (ขนาด ท็อปปิ้ง) ผูกวัตถุดิบต่อตัวเลือกได้
private struct OptionsSheet: View {
    struct Choice: Identifiable { var id = OptionsSheet.newId(); var name = ""; var price = "0"; var ingredient = "" }
    struct Group: Identifiable { var id = OptionsSheet.newId(); var name = ""; var required = false; var max = "1"; var choices = [Choice()] }

    let item: MenuItem
    let ingredients: [Ingredient]
    @ObservedObject var menu: Loader<MenuResponse>
    @Environment(\.dismiss) private var dismiss
    @State private var groups: [Group]
    @State private var error: String?

    static func newId() -> String { String((0..<8).map { _ in "abcdefghijklmnopqrstuvwxyz0123456789".randomElement()! }) }

    init(item: MenuItem, ingredients: [Ingredient], menu: Loader<MenuResponse>) {
        self.item = item
        self.ingredients = ingredients
        self.menu = menu
        _groups = State(initialValue: item.optionGroups.map { g in
            Group(id: g.id, name: g.name, required: g.min >= 1, max: String(g.max), choices: g.choices.map { Choice(id: $0.id, name: $0.name, price: bahtInput($0.price), ingredient: $0.ingredients?.first ?? "") })
        })
    }

    var body: some View {
        NavigationStack {
            Page(title: "ตัวเลือก · \(item.name)", form: true) {
                Text("\"บังคับเลือก 1\" ใช้กับขนาด (ราคาที่ใส่คือส่วนที่บวกจากราคาเมนู) · ไม่บังคับ ใช้กับท็อปปิ้ง" + (ingredients.isEmpty ? "" : " · ผูกวัตถุดิบกับตัวเลือก: วัตถุดิบหมด = ตัวเลือกนั้นกดไม่ได้ แต่เมนูยังขายได้")).hint()
                if groups.isEmpty { EmptyNote(text: "เมนูนี้ยังไม่มีตัวเลือก ลูกค้ากด + แล้วลงตะกร้าเลย") }
                ForEach($groups) { $g in groupCard($g) }
                FlowLayout {
                    Chip(title: "+ ขนาด (ธรรมดา/พิเศษ)") { groups.append(Group(name: "ขนาด", required: true, choices: [Choice(name: "ธรรมดา"), Choice(name: "พิเศษ", price: "5")])) }
                    Chip(title: "+ เพิ่มเติม (ท็อปปิ้ง)") { groups.append(Group(name: "เพิ่มเติม", max: "3", choices: [Choice(name: "ไข่ดาว", price: "10")])) }
                    Chip(title: "+ กลุ่มว่าง") { groups.append(Group()) }
                }
                ErrorBanner(message: error)
                Button(menu.busy ? "กำลังบันทึก…" : "บันทึกตัวเลือก") { save() }.buttonStyle(PrimaryButtonStyle()).disabled(menu.busy)
            }
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } } }
        }
    }

    private func groupCard(_ g: Binding<Group>) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .bottom) {
                Field(label: "ชื่อกลุ่ม", text: g.name, placeholder: "เช่น ขนาด")
                Button { groups.removeAll { $0.id == g.wrappedValue.id } } label: { Image(systemName: "trash").frame(width: 44, height: 44).foregroundStyle(Theme.bad) }.accessibilityLabel("ลบกลุ่ม \(g.wrappedValue.name)")
            }
            SwitchRow(title: "บังคับเลือก 1", on: g.required)
            if !g.wrappedValue.required {
                HStack {
                    Text("เลือกได้สูงสุด").font(.kSubheadline)
                    Spacer()
                    SmallNumber(label: "เลือกได้สูงสุด", text: g.max)
                }
            }
            Divider()
            ForEach(g.choices) { $c in
                VStack(alignment: .leading, spacing: 6) {
                    HStack(spacing: 8) {
                        TextField("เช่น พิเศษ", text: $c.name).font(.kBody).padding(.horizontal, 12).frame(height: 42)
                            .background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 10)).overlay(RoundedRectangle(cornerRadius: 10).stroke(Theme.line)).accessibilityLabel("ชื่อตัวเลือก")
                        Text("+฿").font(.kSubheadline)
                        SmallNumber(label: "ราคาเพิ่ม \(c.name)", text: $c.price, width: 64)
                        Button { g.wrappedValue.choices.removeAll { $0.id == c.id } } label: { Image(systemName: "xmark").frame(width: 32, height: 42).foregroundStyle(Theme.muted) }.accessibilityLabel("ลบตัวเลือก \(c.name)")
                    }
                    if !ingredients.isEmpty {
                        Picker("วัตถุดิบ", selection: $c.ingredient) {
                            Text("ผูกวัตถุดิบ: —").tag("")
                            ForEach(ingredients) { x in Text(x.available ? x.name : "\(x.name) (หมด)").tag(x.id) }
                        }
                        .tint(Theme.brandDark)
                    }
                }
            }
            Button("+ เพิ่มตัวเลือก") { g.wrappedValue.choices.append(Choice()) }.font(.kSubheadline.weight(.semibold))
        }
        .card()
    }

    private func save() {
        var out: [[String: Any]] = []
        for g in groups {
            let choices: [[String: Any]] = g.choices.filter { !$0.name.trimmingCharacters(in: .whitespaces).isEmpty }.map {
                ["id": $0.id, "name": $0.name.trimmingCharacters(in: .whitespaces), "price": satang($0.price) ?? 0, "ingredients": $0.ingredient.isEmpty ? [String]() : [$0.ingredient]]
            }
            let name = g.name.trimmingCharacters(in: .whitespaces)
            guard !name.isEmpty, !choices.isEmpty else {
                error = "ทุกกลุ่มต้องมีชื่อ และมีตัวเลือกอย่างน้อย 1 อย่าง"
                return
            }
            let top = g.required ? 1 : max(1, min(Int(g.max) ?? 1, choices.count))
            out.append(["id": g.id, "name": name, "min": g.required ? 1 : 0, "max": top, "choices": choices])
        }
        error = nil
        Task {
            if await menu.run({ try await APIClient.shared.run("PATCH", "/shop/menu/items/\(item.id)", ["options": out]) }) {
                Toast.show("บันทึกตัวเลือกแล้ว")
                dismiss()
            } else { error = menu.error }
        }
    }
}
