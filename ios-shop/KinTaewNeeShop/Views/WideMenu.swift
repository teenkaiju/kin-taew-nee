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
    @State private var view = MenuView()
    @State private var allStock = false
    @State private var askReopen = false
    /// เมนูที่กำลังแก้ · "" = เพิ่มเมนูใหม่
    @State private var editing: String?
    @State private var dirty = false
    @State private var wants: String?
    @State private var askCategory = false
    @State private var askIngredient = false
    @State private var removing: Ingredient?

    var body: some View {
        HStack(alignment: .top, spacing: Screen.gap) {
            if let d = menu.data {
                side(d).frame(width: screen.roomy ? 168 : 148)
                grid(d)
                if let editing, view.picks == nil {
                    ItemForm(item: d.items.first { $0.id == editing }, category: ["all", "out"].contains(view.category) ? nil : view.category, menu: menu, wide: true, dirty: $dirty) { r in
                        dirty = false
                        switch r {
                        case .saved(let id): self.editing = id
                        case .deleted: self.editing = menu.data?.items.first?.id ?? ""
                        case .more: break
                        }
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
                    let out = d.items.filter { !$0.sellable }.count
                    if out > 0 { row("หมดอยู่", out, "out") }
                    ForEach(d.categories ?? []) { c in row(c.name, d.items.filter { $0.categoryId == c.id }.count, c.id) }
                    Button { askCategory = true } label: { Label("จัดหมวด", systemImage: "folder").font(.b(14, .semibold)).foregroundStyle(Theme.muted).padding(.horizontal, 14).frame(minHeight: 44) }
                    Button { edit("") } label: { Label("เพิ่มเมนู", systemImage: "plus") }.buttonStyle(OutlineButtonStyle())
                    Spacer(minLength: 24)
                    HStack(spacing: 0) {
                        Text("วัตถุดิบ แตะเมื่อหมด").font(.b(14, .bold)).lineLimit(1).minimumScaleFactor(0.8)
                        Spacer(minLength: 0)
                        Menu {
                            Button("เพิ่มวัตถุดิบ", systemImage: "plus") { askIngredient = true }
                            if !ings.isEmpty { Menu("ลบวัตถุดิบ") { ForEach(ings) { x in Button(x.name, role: .destructive) { removing = x } } } }
                        } label: { Image(systemName: "ellipsis").font(.system(size: 15, weight: .semibold)).foregroundStyle(Theme.ink).frame(width: 36, height: 36) }
                            .accessibilityLabel("จัดการวัตถุดิบ")
                    }
                    .padding(.leading, 2)
                    if ings.isEmpty { Text("เพิ่มวัตถุดิบแล้วผูกกับเมนู กดหมดครั้งเดียวปิดทุกเมนูที่ใช้").font(.b(13)).foregroundStyle(Theme.muted) }
                    ForEach(allStock ? ings : ings.enumerated().filter { $0.offset < MenuLimits.stock || !$0.element.available }.map(\.element)) { x in
                        StockChip(name: x.name, on: x.available, full: true) { desk.patch(menu, "/shop/ingredients/\(x.id)", x.id, ["available": !x.available]) }.disabled(desk.working.contains(x.id))
                    }
                    if ings.count > MenuLimits.stock {
                        Button(allStock ? "ย่อวัตถุดิบ" : "ดูทั้งหมด \(ings.count)") { allStock.toggle() }.font(.b(14, .semibold)).foregroundStyle(Theme.brandDark).padding(.horizontal, 2).frame(minHeight: 44)
                    }
                }
                .buttonStyle(RowButtonStyle())
                .padding(.bottom, 16)
                .frame(minHeight: g.size.height, alignment: .top)
            }
        }
    }

    private func row(_ name: String, _ count: Int, _ id: String) -> some View {
        let on = view.category == id
        return Button { view.category = id } label: {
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
        let shown = d.items.filter(view.shows)
        return VStack(spacing: 8) {
            if !d.items.isEmpty {
                HStack(spacing: 8) {
                    if d.items.count > MenuLimits.search { MenuSearch(text: $view.query) } else { Spacer(minLength: 0) }
                    if view.category == "out", view.picks == nil { Button("เปิดขายทั้งหมด") { askReopen = true }.buttonStyle(OutlineButtonStyle()).fixedSize() }
                    if view.picks == nil {
                        Button("แก้หลายเมนู") {
                            if dirty { Toast.show("บันทึกเมนูที่แก้อยู่ก่อน") } else { withAnimation(Motion.move) { view.picks = [] } }
                        }
                        .buttonStyle(OutlineButtonStyle()).fixedSize()
                    }
                }
            }
            ScrollView(showsIndicators: false) {
                if d.items.isEmpty { EmptyNote(text: "ยังไม่มีเมนู ใส่ชื่อกับราคาทางขวาเพื่อเริ่ม") } else if shown.isEmpty { EmptyNote(text: view.searching ? "ไม่พบเมนูนี้" : "ไม่มีเมนูในหมวดนี้") }
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 260), spacing: 8)], spacing: 8) {
                    ForEach(shown) { i in
                        if let picks = view.picks { pick(i, picks.contains(i.id)) } else {
                            MenuCell(item: i, ingredients: d.ingredients ?? [], selected: editing == i.id, working: desk.working.contains(i.id), open: { edit(i.id) }) { on in desk.flip(menu, i, on) }
                        }
                    }
                }
                .padding(.bottom, 16)
            }
            .refreshable { await menu.load() }
            if view.picks != nil { BulkBar(menu: menu, desk: desk, view: $view).clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous)).padding(.bottom, 10) }
        }
        .frame(maxWidth: .infinity)
    }

    private func pick(_ i: MenuItem, _ on: Bool) -> some View {
        Button {
            Haptic.tap()
            view.tap(i.id)
        } label: {
            HStack(spacing: 12) {
                PickBox(on: on)
                VStack(alignment: .leading, spacing: 0) {
                    Text(i.name).font(.b(15, .semibold)).foregroundStyle(Theme.ink).lineLimit(2).multilineTextAlignment(.leading)
                    Text(baht(i.price) + (i.sellable ? "" : " หมดอยู่")).font(.b(13)).foregroundStyle(i.sellable ? Theme.muted : Theme.bad)
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 12).frame(maxWidth: .infinity, minHeight: 80)
            .background(on ? Theme.brandTint : Theme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(on ? Theme.brand : Theme.hair, lineWidth: on ? 2 : 1))
        }
        .buttonStyle(RowButtonStyle())
        .accessibilityAddTraits(on ? .isSelected : [])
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
