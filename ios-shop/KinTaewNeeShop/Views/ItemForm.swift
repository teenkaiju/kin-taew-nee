import SwiftUI

// ฟอร์มเมนูหน้าเดียวครบ (เพิ่มและแก้) ใช้ทั้งมือถือ (PhoneMenu.swift) และจอกว้าง (WideMenu.swift) · คู่กับ ItemForm.tsx และ ItemForm.kt

/// สิ่งที่กรอกในฟอร์ม · ของเมนูใหม่เก็บเป็นร่างไว้ในเครื่อง (ไม่รวมรูป) ออกไปแล้วกลับมาทำต่อได้
struct ItemDraft: Codable, Hashable {
    var name = ""
    var price = ""
    var category = ""
    var about = ""
    var options: [OptGroup] = []
    var ingredients: [String] = []
    var available = true

    init() {}
    init(_ i: MenuItem, _ own: [Ingredient]) {
        name = i.name
        price = bahtInput(i.price)
        category = i.categoryId ?? ""
        about = i.description ?? ""
        options = i.optionGroups
        ingredients = (i.ingredients ?? []).compactMap { id in own.first { $0.id == id }?.name }
        available = i.available
    }

    var cleanName: String { name.trimmingCharacters(in: .whitespaces) }
    var cleanAbout: String { about.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var blank: Bool {
        var x = self
        x.category = ""
        return x == ItemDraft()
    }
    func same(_ o: ItemDraft) -> Bool {
        cleanName == o.cleanName && satang(price) == satang(o.price) && category == o.category && cleanAbout == o.cleanAbout
            && options == o.options && Set(ingredients) == Set(o.ingredients) && available == o.available
    }

    private static let key = "ktn.menuDraft"
    static func kept() -> ItemDraft? { UserDefaults.standard.data(forKey: key).flatMap { try? JSONDecoder().decode(ItemDraft.self, from: $0) } }
    static func keep(_ d: ItemDraft?) {
        if let d, !d.blank, let data = try? JSONEncoder().encode(d) { UserDefaults.standard.set(data, forKey: key) } else { UserDefaults.standard.removeObject(forKey: key) }
    }
}

extension OptGroup {
    var json: [String: Any] {
        ["id": id, "name": name, "min": min, "max": max, "choices": choices.map { ["id": $0.id, "name": $0.name, "price": $0.price, "ingredients": $0.ingredients ?? []] as [String: Any] }]
    }
}

struct ItemForm: View {
    enum Done { case saved(String), more, deleted }

    /// nil = เพิ่มเมนูใหม่
    let item: MenuItem?
    @ObservedObject var menu: Loader<MenuResponse>
    let wide: Bool
    @Binding var dirty: Bool
    let done: (Done) -> Void

    @State private var d: ItemDraft
    @State private var resumed: Bool
    @State private var photo: UIImage?
    @State private var suggest: [String] = []
    @State private var newCat: String?
    @State private var error: String?
    @State private var picking = false
    @State private var choosing = false
    @State private var crop: CropJob?
    @State private var deleting = false
    @State private var savedId = ""
    @FocusState private var typingCat: Bool
    private static let max = 8

    init(item: MenuItem?, category: String? = nil, menu: Loader<MenuResponse>, wide: Bool = false, dirty: Binding<Bool> = .constant(false), done: @escaping (Done) -> Void) {
        self.item = item
        self.menu = menu
        self.wide = wide
        self.done = done
        _dirty = dirty
        let kept = item == nil ? ItemDraft.kept() : nil
        var start = kept ?? ItemDraft()
        if let item { start = ItemDraft(item, menu.data?.ingredients ?? []) } else if kept == nil { start.category = category ?? "" }
        _d = State(initialValue: start)
        _resumed = State(initialValue: kept != nil)
    }

    private var own: [Ingredient] { menu.data?.ingredients ?? [] }
    private var cats: [MenuCategory] { menu.data?.categories ?? [] }
    private var items: [MenuItem] { menu.data?.items ?? [] }
    private var base: ItemDraft { item.map { ItemDraft($0, own) } ?? ItemDraft() }
    private var changed: Bool { photo != nil || !d.same(base) }
    /// 0 บาทตั้งได้ (เมนูฟรี หรือราคาขึ้นกับตัวเลือก) แต่ต้องใส่เลขมา
    private var price: Int { satang(d.price) ?? -1 }

    var body: some View {
        shell
            .onChange(of: d) { _, v in
                error = nil
                if item == nil { ItemDraft.keep(v) }
            }
            .onChange(of: item != nil && changed) { _, v in dirty = v }
            // เปิดปิดขายหรือลบวัตถุดิบจากรายการข้าง ๆ ระหว่างแก้: ฟอร์มตามของจริง ไม่เขียนทับกลับ
            .onChange(of: base.available) { _, v in if item != nil { d.available = v } }
            .onChange(of: base.ingredients) { old, v in if item != nil, Set(d.ingredients) == Set(old) { d.ingredients = v } }
            .task(id: d.cleanName) { await suggestFor(d.cleanName) }
            .sheet(isPresented: $picking) { IngredientSheet(draft: .init(name: d.cleanName, picked: d.ingredients) { d.ingredients = $0 }, menu: menu) }
            .sheet(isPresented: $choosing) { OptionsSheet(title: d.cleanName.isEmpty ? "เมนูใหม่" : d.cleanName, groups: d.options, ingredients: own) { d.options = $0 }.solidSheet() }
            .sheet(item: $crop) { job in CropView(image: job.image, ratio: 1, title: "รูปเมนู") { photo = $0 } }
            .confirm("ลบ \(item?.name ?? "")?", isPresented: $deleting) {
                Button("ลบเมนู", role: .destructive) { remove() }
                Button("ยกเลิก", role: .cancel) {}
            } message: { Text("ลูกค้าจะไม่เห็นเมนูนี้อีก") }
    }

    @ViewBuilder
    private var shell: some View {
        if wide {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    HStack {
                        Text(item == nil ? "เพิ่มเมนู" : "แก้เมนู").font(.b(18, .bold)).accessibilityAddTraits(.isHeader)
                        Spacer()
                        if item != nil { deleteButton.frame(minWidth: 44, minHeight: 36) }
                    }
                    content
                }
                .padding(16)
            }
            .scrollDismissesKeyboard(.interactively)
            .safeAreaInset(edge: .bottom, spacing: 0) { VStack(spacing: 10) { foot }.padding(16).background(Theme.surface) }
        } else {
            PhoneScroll(refresh: { await menu.load() }) { content }
                .safeAreaInset(edge: .bottom, spacing: 0) { PhoneFoot { foot } }
                .toolbar { if item != nil { ToolbarItem(placement: .topBarTrailing) { deleteButton } } }
        }
    }

    private var deleteButton: some View {
        Button("ลบ") { deleting = true }.font(.b(16, .semibold)).foregroundStyle(Theme.bad).accessibilityLabel("ลบเมนูนี้")
    }

    /// มือถือ = กล่องขาวแยกเรื่อง · จอกว้างอยู่ในแผงขาวอยู่แล้ว
    @ViewBuilder
    private func box<C: View>(@ViewBuilder _ c: @escaping () -> C) -> some View {
        if wide { VStack(alignment: .leading, spacing: 10) { c() }.frame(maxWidth: .infinity, alignment: .leading) } else { PhoneCard { c() } }
    }

    private func head(_ title: String, _ sub: String? = nil) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(title).font(.b(16, .semibold)).accessibilityAddTraits(.isHeader)
            if let sub { Text(sub).font(.b(13)).foregroundStyle(Theme.muted) }
        }
    }

    // MARK: - เนื้อฟอร์ม

    @ViewBuilder
    private var content: some View {
        if resumed {
            HStack(spacing: 8) {
                Text("ทำต่อจากที่กรอกค้างไว้ (รูปต้องใส่ใหม่)").font(.b(14)).fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
                Button("เริ่มใหม่") {
                    d = ItemDraft()
                    photo = nil
                    resumed = false
                }
                .font(.b(14, .semibold)).foregroundStyle(Theme.brandDark).frame(minHeight: 44).fixedSize()
            }
            .padding(.horizontal, 14)
            .background(Theme.brandTint, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        }
        if item == nil, d.cleanName.isEmpty, !items.isEmpty {
            Menu {
                ForEach(items) { x in
                    Button(x.name) {
                        var copy = ItemDraft(x, own)
                        copy.available = true
                        d = copy
                    }
                }
            } label: { Label("คัดลอกจากเมนูเดิม", systemImage: "doc.on.doc").font(.b(15, .semibold)).foregroundStyle(Theme.ink).frame(minHeight: 44) }
        }
        box {
            HStack(alignment: .top, spacing: 12) {
                tile
                VStack(spacing: 10) {
                    PhoneField(label: "ชื่อเมนู") {
                        TextField("เช่น ข้าวมันไก่ต้ม", text: $d.name)
                            .onChange(of: d.name) { _, v in if v.count > 80 { d.name = String(v.prefix(80)) } }
                    }
                    PhoneField(label: "ราคา") {
                        HStack {
                            TextField("45", text: $d.price).keyboardType(.decimalPad)
                            Text("บาท").font(.b(15)).foregroundStyle(Theme.muted)
                        }
                    }
                }
            }
        }
        box {
            head("หมวด")
            FlowLayout(spacing: 8) {
                Chip(title: "ไม่ระบุ", on: !cats.contains { $0.id == d.category }) { d.category = "" }
                ForEach(cats) { c in Chip(title: c.name, on: d.category == c.id) { d.category = c.id } }
                if newCat == nil {
                    dashed("+ หมวดใหม่") {
                        newCat = ""
                        typingCat = true
                    }
                }
            }
            if newCat != nil {
                HStack(spacing: 8) {
                    PhoneField(label: "ชื่อหมวดใหม่") {
                        TextField("เช่น เครื่องดื่ม", text: Binding(get: { newCat ?? "" }, set: { newCat = String($0.prefix(40)) })).focused($typingCat).submitLabel(.done).onSubmit(addCategory)
                    }
                    Button("เพิ่ม", action: addCategory).buttonStyle(SecondaryButtonStyle(full: false, height: 58)).disabled(menu.busy || (newCat ?? "").trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
        }
        box {
            head("วัตถุดิบหลัก", "หมดตัวไหน เมนูนี้ปิดให้เอง")
            FlowLayout(spacing: 8) {
                ForEach(d.ingredients + suggest.filter { !d.ingredients.contains($0) }, id: \.self) { n in
                    let on = d.ingredients.contains(n)
                    Chip(title: on ? n : "+ \(n)", on: on) { flip(n) }
                }
                dashed("เลือกจากรายชื่อ") { picking = true }
            }
        }
        box {
            Button { choosing = true } label: {
                PhoneRow(title: "ตัวเลือก", sub: d.options.isEmpty ? "เช่น ธรรมดา/พิเศษ หรือเพิ่มไข่ดาว" : d.options.map { g in "\(g.name): " + g.choices.map(\.name).joined(separator: ", ") }.joined(separator: " · "))
            }
            .buttonStyle(RowButtonStyle())
            PhoneField(label: "คำอธิบาย ไม่บังคับ") {
                TextField("เช่น ไก่บ้านต้ม น้ำจิ้มเต้าเจี้ยว", text: $d.about, axis: .vertical).lineLimit(1...4)
                    .onChange(of: d.about) { _, v in if v.count > 200 { d.about = String(v.prefix(200)) } }
            }
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text("หน้าร้านแสดงไม่เกิน 2 บรรทัด ที่เหลือลูกค้ากดอ่านต่อได้").frame(maxWidth: .infinity, alignment: .leading)
                Text("\(d.about.count)/200").monospacedDigit().accessibilityLabel("พิมพ์ไป \(d.about.count) จาก 200 ตัวอักษร")
            }
            .font(.b(13)).foregroundStyle(Theme.muted)
            PhoneSwitch(title: item == nil ? "เปิดขายทันที" : "เปิดขาย", sub: item.flatMap { $0.available && !$0.sellable ? $0.why(own) : nil }, on: $d.available)
        }
        if !d.cleanName.isEmpty, price >= 0 { preview }
    }

    private var tile: some View {
        PickImageButton { img in crop = CropJob(image: img) } label: {
            ZStack {
                if let photo { Image(uiImage: photo).resizable().scaledToFill() }
                else if let url = item?.imageUrl { RemoteImage(path: thumb(url)) }
                else {
                    VStack(spacing: 6) {
                        Image(systemName: "camera").font(.system(size: 22))
                        Text("ใส่รูป").font(.b(14, .semibold))
                    }
                    .foregroundStyle(Theme.muted)
                }
            }
            .frame(width: 126, height: 126)
            .overlay(alignment: .bottom) {
                if hasPhoto { Text("เปลี่ยนรูป").font(.b(13, .semibold)).foregroundStyle(.white).frame(maxWidth: .infinity, minHeight: 30).background(.black.opacity(0.55)) }
            }
            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
            .overlay { if !hasPhoto { RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(Theme.dim, style: StrokeStyle(lineWidth: 1.5, dash: [5, 4])) } }
            .contentShape(Rectangle())
        }
        .accessibilityLabel(hasPhoto ? "เปลี่ยนรูป" : "ใส่รูป")
    }
    private var hasPhoto: Bool { photo != nil || item?.imageUrl != nil }

    private func dashed(_ title: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title).font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.ink).padding(.horizontal, 14).frame(minHeight: 38)
                .overlay(Capsule().strokeBorder(Theme.dim, style: StrokeStyle(lineWidth: 1.5, dash: [4, 3])))
                .contentShape(Capsule())
        }
        .buttonStyle(.plain)
    }

    private var preview: some View {
        box {
            head("ลูกค้าเห็นแบบนี้")
            HStack(spacing: 12) {
                Group {
                    if let photo { Image(uiImage: photo).resizable().scaledToFill() } else { RemoteImage(path: thumb(item?.imageUrl)) }
                }
                .frame(width: 64, height: 64).clipShape(RoundedRectangle(cornerRadius: 13, style: .continuous))
                VStack(alignment: .leading, spacing: 0) {
                    Text(d.cleanName).font(.b(16, .semibold))
                    if !d.cleanAbout.isEmpty { ShortAbout(text: d.cleanAbout) }
                    Text(baht(price)).font(.b(15, .semibold)).foregroundStyle(Theme.brandDark)
                }
                Spacer(minLength: 0)
                if !d.available { Pill(text: "หมด", tone: .bad).fixedSize() }
            }
            .opacity(d.available ? 1 : 0.6)
            .accessibilityElement(children: .combine)
        }
    }

    @ViewBuilder
    private var foot: some View {
        ErrorBanner(message: error ?? menu.error)
        HStack(spacing: 10) {
            if item == nil {
                ActButton(title: "เพิ่มต่ออีกเมนู", look: .line, height: 54, size: 16, radius: 27) { await save(more: true) } then: { done(.more) }
            }
            ActButton(title: item == nil ? "เพิ่มเมนู" : "บันทึก", height: 54, size: 17, radius: 27) { await save(more: false) } then: { done(.saved(savedId)) }
                .disabled(item != nil && !changed)
        }
    }

    // MARK: - คำสั่ง

    private func flip(_ n: String) {
        if let i = d.ingredients.firstIndex(of: n) { d.ingredients.remove(at: i) }
        else if d.ingredients.count >= Self.max { Toast.show("เมนูหนึ่งเลือกวัตถุดิบได้ไม่เกิน \(Self.max) อย่าง") }
        else { d.ingredients.append(n) }
    }

    /// แนะนำวัตถุดิบหลังหยุดพิมพ์ชื่อ
    private func suggestFor(_ name: String) async {
        guard name.count >= 2 else {
            suggest = []
            return
        }
        try? await Task.sleep(nanoseconds: 500_000_000)
        guard !Task.isCancelled else { return }
        let q = name.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? ""
        if let r: IngredientNames = try? await APIClient.shared.get("/shop/ingredient-names?for=\(q)"), !Task.isCancelled { suggest = r.suggest }
    }

    private func addCategory() {
        let name = (newCat ?? "").trimmingCharacters(in: .whitespaces)
        guard !name.isEmpty else { return }
        if let same = cats.first(where: { $0.name == name }) {
            d.category = same.id
            newCat = nil
            return
        }
        Task {
            var id = ""
            if await menu.run({ id = try await APIClient.shared.post("/shop/menu/categories", json: ["name": name], as: ItemCreated.self).id }) {
                d.category = id
                newCat = nil
            }
        }
    }

    private func remove() {
        guard let item else { return }
        Task { if await menu.run({ try await APIClient.shared.run("PATCH", "/shop/menu/items/\(item.id)", ["deleted": true]) }) { done(.deleted) } }
    }

    private func save(more: Bool) async -> Bool {
        guard !menu.busy else { return false }
        let name = d.cleanName, before = base, picture = photo
        guard !name.isEmpty else { return fail("ใส่ชื่อเมนูก่อน") }
        guard price >= 0 else { return fail("ใส่ราคาก่อน") }
        var json: [String: Any?] = [
            "name": name, "price": price, "description": d.cleanAbout,
            "category_id": orNull(cats.contains { $0.id == d.category } ? d.category : nil),
        ]
        // แก้เมนู: ส่งเฉพาะที่เปลี่ยน
        if item == nil || d.options != before.options { json["options"] = d.options.map(\.json) }
        if item == nil || Set(d.ingredients) != Set(before.ingredients) { json["ingredient_names"] = d.ingredients }
        if item == nil || d.available != before.available { json["available"] = d.available }
        let body = json
        var id = item?.id ?? ""
        var photoOk = true
        let ok = await menu.run {
            if item == nil { id = try await APIClient.shared.post("/shop/menu/items", json: body, as: ItemCreated.self).id }
            else { try await APIClient.shared.run("PATCH", "/shop/menu/items/\(id)", body) }
            if let picture {
                let (full, small) = await Task.detached(priority: .userInitiated) { ImageEncoder.menuPhoto(picture) }.value
                photoOk = (try? await APIClient.shared.upload("/shop/menu/items/\(id)/image", file: full, thumb: small, as: ImageSaved.self)) != nil
            }
        }
        guard ok else { return false }
        Haptic.success()
        savedId = id
        if photoOk { photo = nil }
        if item == nil {
            if more {
                let category = d.category
                d = ItemDraft()
                d.category = category
                photo = nil
                resumed = false
            }
            ItemDraft.keep(nil)
        } else if let fresh = items.first(where: { $0.id == id }) { d = ItemDraft(fresh, own) }
        if photoOk { Toast.show(item == nil ? "เพิ่ม \(name) แล้ว" : "บันทึกแล้ว", good: true) } else { Toast.show("บันทึกเมนูแล้ว แต่รูปส่งไม่ผ่าน แตะเมนูเพื่อใส่รูปใหม่") }
        return true
    }

    private func fail(_ m: String) -> Bool {
        Haptic.error()
        error = m
        return false
    }
}
