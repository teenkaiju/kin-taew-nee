import SwiftUI

/// เลือกวัตถุดิบจากรายชื่อสำเร็จรูป (ค้นหา แยกหมวด เลือกหลายอย่าง) ไม่มีค่อยพิมพ์เพิ่ม · คู่กับ IngredientPicker.tsx และ IngredientPicker.kt
/// draft = เลือกให้ฟอร์มเมนู (ยังไม่บันทึก) · nil = เพิ่มเข้าร้าน แล้วเลือกได้ว่าใช้กับเมนูไหน
struct IngredientSheet: View {
    struct Draft { let name: String; let picked: [String]; let onPick: ([String]) -> Void }
    let draft: Draft?
    @ObservedObject var menu: Loader<MenuResponse>
    @Environment(\.dismiss) private var dismiss
    @State private var data: IngredientNames?
    @State private var error: String?
    @State private var picked: [String]
    @State private var query = ""
    /// เมนูที่จะผูก (nil = ยังอยู่หน้าเลือกวัตถุดิบ)
    @State private var using: [String]?
    @State private var busy = false
    private static let max = 8

    init(draft: Draft? = nil, menu: Loader<MenuResponse>) {
        self.draft = draft
        self.menu = menu
        _picked = State(initialValue: draft?.picked ?? [])
    }

    private var own: [Ingredient] { menu.data?.ingredients ?? [] }
    private var items: [MenuItem] { menu.data?.items ?? [] }
    private var find: String { Self.flat(query) }
    private static func flat(_ s: String) -> String { s.filter { !$0.isWhitespace }.lowercased() }
    private func hit(_ name: String, _ also: [String] = []) -> Bool { find.isEmpty || ([name] + also).contains { Self.flat($0).contains(find) } }

    /// หมวดที่เหลือหลังค้นหา
    private var groups: [IngredientNames.Group] {
        (data?.groups ?? []).compactMap { g in
            let names = g.names.filter { hit($0.name, $0.also) }
            return names.isEmpty ? nil : .init(title: g.title, names: names)
        }
    }
    private var known: Bool {
        let all = own.map(\.name) + (data?.groups ?? []).flatMap { g in g.names.flatMap { [$0.name] + $0.also } }
        return all.contains { Self.flat($0) == find }
    }
    /// พิมพ์เพิ่มเอง: ไม่อยู่ในร้านและไม่อยู่ในรายชื่อ
    private var typed: [String] {
        let all = Set(own.map(\.name) + (data?.groups ?? []).flatMap { g in g.names.map(\.name) })
        return picked.filter { !all.contains($0) }
    }

    var body: some View {
        NavigationStack {
            Group { if using == nil { names } else { menus } }
                .background(Theme.bgSoft)
                .navigationTitle(draft.map { $0.name.isEmpty ? "วัตถุดิบหลัก" : "วัตถุดิบของ \($0.name)" } ?? "เพิ่มวัตถุดิบ")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } } }
        }
        .presentationDetents([.large])
        .solidSheet()
        .task { await load() }
    }

    private var names: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                ErrorBanner(message: error)
                if data == nil, error == nil { ProgressView().frame(maxWidth: .infinity).padding(.top, 40) }
                if !find.isEmpty, !known {
                    Button("+ เพิ่ม “\(query.trimmingCharacters(in: .whitespaces))”") {
                        let name = String(query.trimmingCharacters(in: .whitespaces).prefix(40))
                        if !picked.contains(name) { flip(name) }
                        query = ""
                    }
                    .buttonStyle(SecondaryButtonStyle())
                }
                if find.isEmpty, let s = data?.suggest, !s.isEmpty { section("แนะนำสำหรับเมนูนี้") { ForEach(s, id: \.self) { chip($0) } } }
                if find.isEmpty, !typed.isEmpty { section("พิมพ์เพิ่มเอง") { ForEach(typed, id: \.self) { chip($0) } } }
                let mine = own.filter { hit($0.name) }
                if !mine.isEmpty, draft != nil {
                    section("ร้านมีอยู่แล้ว") { ForEach(mine) { x in chip(x.name, x.available ? x.name : "\(x.name) (หมด)") } }
                } else if !mine.isEmpty, !find.isEmpty {
                    Text("ร้านมีอยู่แล้ว: " + mine.map(\.name).joined(separator: " · ")).hint()
                }
                ForEach(groups, id: \.title) { g in section(g.title) { ForEach(g.names, id: \.name) { n in chip(n.name) } } }
            }
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .scrollDismissesKeyboard(.interactively)
        .safeAreaInset(edge: .top, spacing: 0) {
            HStack(spacing: 8) {
                Image(systemName: "magnifyingglass").foregroundStyle(Theme.muted)
                TextField("ค้นหา หรือพิมพ์ชื่อใหม่", text: $query).font(.kBody).autocorrectionDisabled().accessibilityLabel("ค้นหาวัตถุดิบ")
            }
            .padding(.horizontal, 14).frame(minHeight: 46)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: 14))
            .overlay(RoundedRectangle(cornerRadius: 14).stroke(Theme.line))
            .padding(.horizontal, 16).padding(.vertical, 8)
            .background(Theme.bgSoft)
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            Button(draft != nil ? "ใช้ \(picked.count)/\(Self.max) อย่าง" : picked.isEmpty ? "แตะเลือกวัตถุดิบ" : "ต่อไป · เลือกแล้ว \(picked.count) อย่าง") {
                if let draft {
                    draft.onPick(picked)
                    dismiss()
                } else if items.isEmpty { save([]) } else { using = [] }
            }
            .buttonStyle(PrimaryButtonStyle())
            .disabled(busy || data == nil || (draft == nil && picked.isEmpty))
            .padding(16)
            .background(.bar)
        }
    }

    private var menus: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text("เลือกเมนูที่ใช้ \(picked.joined(separator: ", ")) ของหมดแล้วเมนูจะปิดให้เอง").hint()
                ErrorBanner(message: error)
                FlowLayout(spacing: 8) {
                    ForEach(items) { i in
                        let on = using?.contains(i.id) ?? false
                        Chip(title: i.name, on: on) { using = on ? using?.filter { $0 != i.id } : (using ?? []) + [i.id] }
                    }
                }
            }
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            HStack(spacing: 8) {
                Button("ย้อนกลับ") { using = nil }.buttonStyle(SecondaryButtonStyle(full: false, height: 50))
                Button((using ?? []).isEmpty ? "เพิ่มโดยยังไม่ผูกเมนู" : "เพิ่มและผูก \((using ?? []).count) เมนู") { save(using ?? []) }.buttonStyle(PrimaryButtonStyle())
            }
            .disabled(busy)
            .padding(16)
            .background(.bar)
        }
    }

    private func section<C: View>(_ title: String, @ViewBuilder _ content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title).font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.muted).accessibilityAddTraits(.isHeader)
            FlowLayout(spacing: 8) { content() }
        }
    }

    private func chip(_ name: String, _ label: String? = nil) -> some View {
        Chip(title: label ?? name, on: picked.contains(name)) { flip(name) }
    }

    private func flip(_ name: String) {
        if let i = picked.firstIndex(of: name) { picked.remove(at: i) }
        else if draft != nil, picked.count >= Self.max { Toast.show("เมนูหนึ่งเลือกวัตถุดิบได้ไม่เกิน \(Self.max) อย่าง") }
        else { picked.append(name) }
    }

    private func load() async {
        let name = (draft?.name ?? "").addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? ""
        do {
            data = try await APIClient.shared.get("/shop/ingredient-names?for=\(name)")
            error = nil
        } catch { if let m = userMessage(error) { self.error = m } }
    }

    private func save(_ itemIds: [String]) {
        busy = true
        let body: [String: Any?] = ["names": picked, "item_ids": itemIds]
        Task {
            if await menu.run({ try await APIClient.shared.run("POST", "/shop/ingredients", body) }) { dismiss() } else { error = menu.error ?? "บันทึกไม่สำเร็จ" }
            busy = false
        }
    }
}
