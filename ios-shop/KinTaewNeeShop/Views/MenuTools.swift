import SwiftUI

// เครื่องมือหน้าเมนูที่ใช้ทั้งมือถือและจอกว้าง: แก้หลายเมนู จัดหมวด (เว็บ: MenuTools.tsx, MenuPage.tsx)

/// เมนูเกินนี้ขึ้นช่องค้นหา · วัตถุดิบเกินนี้พับไว้
enum MenuLimits {
    static let search = 10
    static let stock = 6
}

/// กำลังดูอะไรอยู่: หมวด คำค้น และเมนูที่เลือกไว้แก้
struct MenuView: Equatable {
    /// all · out (หมดอยู่) · id หมวด
    var category = "all"
    var query = ""
    /// nil = ดูปกติ
    var picks: Set<String>?

    private static func flat(_ s: String) -> String { s.filter { !$0.isWhitespace }.lowercased() }
    var searching: Bool { !Self.flat(query).isEmpty }

    func shows(_ i: MenuItem) -> Bool {
        let word = Self.flat(query)
        return (category == "all" || (category == "out" ? !i.sellable : i.categoryId == category)) && (word.isEmpty || Self.flat(i.name).contains(word))
    }

    mutating func tap(_ id: String) {
        guard var p = picks else { return }
        if p.remove(id) == nil { p.insert(id) }
        picks = p
    }
}

extension MenuDesk {
    /// แก้หลายเมนู แล้วให้กดเลิกทำได้
    func apply(_ menu: Loader<MenuResponse>, _ items: [MenuItem], _ json: [String: Any]) async -> Bool {
        let want = json["available"] as? Bool
        let hit = want == nil ? items : items.filter { $0.available != want }
        guard !hit.isEmpty else {
            Toast.show("เป็นแบบนี้อยู่แล้ว")
            return true
        }
        guard await bulk(menu, hit.map(\.id), json) else { return false }
        Haptic.success()
        let n = hit.count
        let said: String
        var back: [([String], [String: Any])]
        let ids = hit.map(\.id)
        if json["deleted"] != nil {
            said = "ลบ \(n) เมนูแล้ว"
            back = [(ids, ["deleted": false])]
        } else if let add = json["price_add"] as? Int {
            said = "แก้ราคา \(n) เมนูแล้ว"
            back = [(ids, ["price_add": -add])]
        } else if json["category_id"] != nil {
            said = "ย้าย \(n) เมนูแล้ว"
            back = Dictionary(grouping: hit, by: \.categoryId).map { from, list in (list.map(\.id), ["category_id": orNull(from)]) }
        } else {
            said = (want == true ? "เปิดขาย " : "ปิดขาย ") + (n == 1 ? hit[0].name : "\(n) เมนู") + "แล้ว"
            back = [(ids, ["available": want != true])]
        }
        Toast.show(said, good: true) { Task { for (ids, json) in back { _ = await self.bulk(menu, ids, json) } } }
        return true
    }

    func bulk(_ menu: Loader<MenuResponse>, _ ids: [String], _ json: [String: Any]) async -> Bool {
        var body: [String: Any?] = json
        body["ids"] = ids
        let sent = body
        let ok = await menu.run { try await APIClient.shared.run("PATCH", "/shop/menu/bulk", sent) }
        if !ok { Toast.show(menu.error ?? "บันทึกไม่สำเร็จ") }
        return ok
    }

    /// เปิดปิดขายเมนูเดียว · ปิดแล้วมีปุ่มเลิกทำ
    func flip(_ menu: Loader<MenuResponse>, _ i: MenuItem, _ on: Bool) {
        working.insert(i.id)
        Task {
            _ = await apply(menu, [i], ["available": on])
            working.remove(i.id)
        }
    }

    func reopen(_ menu: Loader<MenuResponse>) {
        Task {
            if await menu.run({ try await APIClient.shared.run("POST", "/shop/menu/reopen") }) { Toast.show("เปิดขายทั้งหมดแล้ว", good: true) } else { Toast.show(menu.error ?? "บันทึกไม่สำเร็จ") }
        }
    }

    /// สลับที่กับเมนูข้าง ๆ ในหมวดเดียวกัน
    func move(_ menu: Loader<MenuResponse>, _ i: MenuItem, _ step: Int) {
        guard let all = menu.data?.items else { return }
        let peers = all.filter { $0.categoryId == i.categoryId }
        guard let at = peers.firstIndex(where: { $0.id == i.id }), peers.indices.contains(at + step) else { return }
        var ids = all.map(\.id)
        guard let a = ids.firstIndex(of: i.id), let b = ids.firstIndex(of: peers[at + step].id) else { return }
        ids.swapAt(a, b)
        let next = ids
        Haptic.tap()
        Task { if !(await menu.run { try await APIClient.shared.run("PUT", "/shop/menu/order", ["items": next]) }) { Toast.show(menu.error ?? "บันทึกไม่สำเร็จ") } }
    }
}

/// ช่องค้นหาเมนู
struct MenuSearch: View {
    @Binding var text: String
    var body: some View {
        HStack(spacing: 8) {
            Image(systemName: "magnifyingglass").font(.system(size: 16, weight: .medium)).foregroundStyle(Theme.muted).accessibilityHidden(true)
            TextField("ค้นหาเมนู", text: $text).font(.b(16)).submitLabel(.done).autocorrectionDisabled()
            if !text.isEmpty {
                Button { text = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Theme.muted).frame(width: 44, height: 44) }.accessibilityLabel("ล้างคำค้น")
            }
        }
        .padding(.leading, 14).padding(.trailing, text.isEmpty ? 14 : 0)
        .frame(minHeight: 48)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 15, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 15, style: .continuous).strokeBorder(Theme.line))
    }
}

/// ช่องติ๊กของเมนูตอนแก้หลายเมนู
struct PickBox: View {
    let on: Bool
    var body: some View {
        RoundedRectangle(cornerRadius: 8, style: .continuous).fill(on ? Theme.brand : .clear)
            .overlay(RoundedRectangle(cornerRadius: 8, style: .continuous).strokeBorder(on ? Theme.brand : Theme.dim, lineWidth: 2))
            .overlay { if on { Image(systemName: "checkmark").font(.system(size: 13, weight: .bold)).foregroundStyle(.white) } }
            .frame(width: 26, height: 26)
    }
}

/// แถบล่างตอนเลือกหลายเมนู
struct BulkBar: View {
    @ObservedObject var menu: Loader<MenuResponse>
    @ObservedObject var desk: MenuDesk
    @Binding var view: MenuView
    @State private var askPrice = false
    @State private var askMove = false

    private var items: [MenuItem] { menu.data?.items ?? [] }
    private var picked: [MenuItem] { items.filter { view.picks?.contains($0.id) == true } }

    var body: some View {
        let shown = items.filter(view.shows), n = picked.count
        let all = !shown.isEmpty && shown.allSatisfy { view.picks?.contains($0.id) == true }
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 4) {
                Text(n == 0 ? "แตะเมนูที่จะแก้" : "เลือกแล้ว \(n) เมนู").font(.b(16, .bold)).contentTransition(.numericText())
                Spacer(minLength: 0)
                link(all ? "ไม่เลือกเลย" : "เลือกทั้งหมด") { view.picks = all ? [] : Set(shown.map(\.id)) }
                link("เสร็จ") { withAnimation(Motion.move) { view.picks = nil } }
            }
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    act("เปิดขาย") { go(["available": true]) }
                    act("ปิดขาย") { go(["available": false]) }
                    act("แก้ราคา") { askPrice = true }
                    if menu.data?.categories?.isEmpty == false { act("ย้ายหมวด") { askMove = true } }
                    if n == 1, !view.searching, view.category != "out", let one = picked.first {
                        act("เลื่อนขึ้น") { desk.move(menu, one, -1) }
                        act("เลื่อนลง") { desk.move(menu, one, 1) }
                    }
                    act("ลบ", bad: true) {
                        go(["deleted": true])
                        view.picks = []
                    }
                }
                .padding(.horizontal, 16)
            }
            .padding(.horizontal, -16)
            .disabled(n == 0 || menu.busy)
        }
        .padding(.horizontal, 16).padding(.top, 4).padding(.bottom, 10)
        .background(Theme.surface)
        .overlay(alignment: .top) { Rectangle().fill(Theme.line).frame(height: 0.5) }
        .onAppear { Toast.shared.lift = 104 }
        .onDisappear { Toast.shared.lift = 0 }
        .confirmationDialog("ย้าย \(n) เมนูไปหมวด", isPresented: $askMove, titleVisibility: .visible) {
            ForEach(menu.data?.categories ?? []) { c in Button(c.name) { go(["category_id": c.id]) } }
            Button("ไม่มีหมวด") { go(["category_id": orNull(nil)]) }
            Button("ยกเลิก", role: .cancel) {}
        }
        .sheet(isPresented: $askPrice) {
            BulkPrice(items: picked) { add in await desk.apply(menu, picked, ["price_add": add]) }
                .presentationDetents([.height(420), .large])
        }
    }

    private func go(_ json: [String: Any]) {
        let list = picked
        Task { _ = await desk.apply(menu, list, json) }
    }

    private func link(_ title: String, _ action: @escaping () -> Void) -> some View {
        Button(title, action: action).font(.b(15, .semibold)).foregroundStyle(Theme.brandDark).padding(.horizontal, 8).frame(minHeight: 44)
    }

    private func act(_ title: String, bad: Bool = false, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title).font(.b(15, .semibold)).foregroundStyle(bad ? Theme.bad : Theme.ink)
                .padding(.horizontal, 16).frame(minHeight: 46)
                .background(Theme.surface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(Theme.line))
        }
        .buttonStyle(RowButtonStyle())
        .opacity(picked.isEmpty ? 0.45 : 1)
    }
}

/// ขึ้นหรือลดราคาหลายเมนูเท่ากัน
private struct BulkPrice: View {
    let items: [MenuItem]
    let save: (Int) async -> Bool
    @Environment(\.dismiss) private var dismiss
    @State private var up = true
    @State private var amount = "5"
    @State private var busy = false

    private var add: Int { (up ? 1 : -1) * (satang(amount) ?? 0) }

    var body: some View {
        NavigationStack {
            Page(title: "แก้ราคา \(items.count) เมนู", form: true) {
                Segments(options: [(true, "ขึ้นราคา"), (false, "ลดราคา")], value: $up)
                Field(label: "เมนูละกี่บาท", text: $amount, keyboard: .decimalPad)
                FlowLayout { ForEach(["5", "10", "20"], id: \.self) { v in Chip(title: v, on: amount == v) { amount = v } } }
                if add != 0, let i = items.first { Text("เช่น \(i.name) จาก \(baht(i.price)) เป็น \(baht(max(0, i.price + add)))").hint() }
                Button(busy ? "กำลังบันทึก…" : "ใช้ราคาใหม่") {
                    busy = true
                    Task {
                        if await save(add) { dismiss() }
                        busy = false
                    }
                }
                .buttonStyle(PrimaryButtonStyle()).disabled(add == 0 || busy)
            }
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } } }
        }
    }
}

/// จัดหมวด: ลากเรียง แตะชื่อเพื่อเปลี่ยน ปัดเพื่อลบ (เมนูไม่หาย) แตะชื่อสำเร็จรูปเพื่อเพิ่ม
struct CategorySheet: View {
    @ObservedObject var menu: Loader<MenuResponse>
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var renaming: MenuCategory?
    @State private var newName = ""
    @State private var removing: MenuCategory?

    private var cats: [MenuCategory] { menu.data?.categories ?? [] }
    private func count(_ c: MenuCategory) -> Int { (menu.data?.items ?? []).filter { $0.categoryId == c.id }.count }

    var body: some View {
        NavigationStack {
            List {
                if !cats.isEmpty {
                    Section {
                        ForEach(cats) { c in
                            Button {
                                newName = c.name
                                renaming = c
                            } label: {
                                VStack(alignment: .leading, spacing: 0) {
                                    Text(c.name).font(.b(16, .semibold)).foregroundStyle(Theme.ink)
                                    Text("\(count(c)) เมนู").font(.b(14)).foregroundStyle(Theme.muted)
                                }
                            }
                            .accessibilityHint("แตะเพื่อเปลี่ยนชื่อ")
                        }
                        .onMove { from, to in
                            var ids = cats.map(\.id)
                            ids.move(fromOffsets: from, toOffset: to)
                            run("PUT", "/shop/menu/order", ["categories": ids])
                        }
                        .onDelete { at in removing = at.first.map { cats[$0] } }
                    } footer: { Text("ลูกค้าเห็นตามลำดับนี้ หมวดที่ไม่มีเมนูไม่ขึ้นให้ลูกค้าเห็น") }
                }
                if let ideas = menu.data?.categoryIdeas, !ideas.isEmpty {
                    Section("แตะเพื่อเพิ่ม") {
                        FlowLayout { ForEach(ideas, id: \.self) { n in Chip(title: "+ \(n)") { add(n) } } }.buttonStyle(.plain).padding(.vertical, 4)
                    }
                }
                Section("หรือพิมพ์ชื่อหมวดเอง") {
                    HStack {
                        TextField("เช่น เครื่องดื่ม", text: $name).submitLabel(.done).onSubmit { addTyped() }
                        Button("เพิ่ม") { addTyped() }.disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
                    }
                }
            }
            .environment(\.editMode, .constant(.active))
            .disabled(menu.busy)
            .navigationTitle("จัดหมวด").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("เสร็จ") { dismiss() } } }
            .alert("เปลี่ยนชื่อหมวด", isPresented: .init(get: { renaming != nil }, set: { if !$0 { renaming = nil } }), presenting: renaming) { c in
                TextField("ชื่อหมวด", text: $newName)
                Button("บันทึก") { if let n = clean(newName), n != c.name { run("PATCH", "/shop/menu/categories/\(c.id)", ["name": n]) } }
                Button("ยกเลิก", role: .cancel) {}
            }
            .confirmationDialog("ลบหมวด \(removing?.name ?? "")?", isPresented: .init(get: { removing != nil }, set: { if !$0 { removing = nil } }), titleVisibility: .visible, presenting: removing) { c in
                Button("ลบหมวด", role: .destructive) { run("PATCH", "/shop/menu/categories/\(c.id)", ["deleted": true]) }
                Button("ยกเลิก", role: .cancel) {}
            } message: { c in Text(count(c) > 0 ? "เมนู \(count(c)) รายการไม่หาย จะย้ายไปอยู่ ไม่มีหมวด" : "หมวดนี้ไม่มีเมนู") }
        }
        .tint(Theme.brandDark)
    }

    private func clean(_ s: String) -> String? {
        let n = String(s.trimmingCharacters(in: .whitespaces).prefix(40))
        return n.isEmpty ? nil : n
    }
    private func add(_ n: String) { run("POST", "/shop/menu/categories", ["name": n]) }
    private func addTyped() {
        guard let n = clean(name) else { return }
        name = ""
        add(n)
    }
    private func run(_ method: String, _ path: String, _ json: [String: Any?]) {
        Task { if !(await menu.run { try await APIClient.shared.run(method, path, json) }) { Toast.show(menu.error ?? "บันทึกไม่สำเร็จ") } }
    }
}
