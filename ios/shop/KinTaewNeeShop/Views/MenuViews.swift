import SwiftUI

// แผ่นแก้เมนูที่ใช้ร่วมกันทั้งมือถือ (PhoneMenu.swift) และจอกว้าง (WideMenu.swift)

/// แก้ตัวเลือกของเมนู (ขนาด ท็อปปิ้ง) ผูกวัตถุดิบต่อตัวเลือกได้ · ส่งกลับให้ฟอร์มเมนู บันทึกพร้อมเมนู
struct OptionsSheet: View {
    struct Choice: Identifiable { var id = OptionsSheet.newId(); var name = ""; var price = "0"; var ingredient = "" }
    struct Group: Identifiable { var id = OptionsSheet.newId(); var name = ""; var required = false; var max = "1"; var choices = [Choice()] }

    let title: String
    let ingredients: [Ingredient]
    let onPick: ([OptGroup]) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var groups: [Group]
    @State private var error: String?

    static func newId() -> String { String((0..<8).map { _ in "abcdefghijklmnopqrstuvwxyz0123456789".randomElement()! }) }

    init(title: String, groups: [OptGroup], ingredients: [Ingredient], onPick: @escaping ([OptGroup]) -> Void) {
        self.title = title
        self.ingredients = ingredients
        self.onPick = onPick
        _groups = State(initialValue: groups.map { g in
            Group(id: g.id, name: g.name, required: g.min >= 1, max: String(g.max), choices: g.choices.map { Choice(id: $0.id, name: $0.name, price: bahtInput($0.price), ingredient: $0.ingredients?.first ?? "") })
        })
    }

    var body: some View {
        NavigationStack {
            Page(title: "ตัวเลือก · \(title)", form: true) {
                Text("\"บังคับเลือก 1\" ใช้กับขนาด (ราคาที่ใส่คือส่วนที่บวกจากราคาเมนู) · ไม่บังคับ ใช้กับท็อปปิ้ง" + (ingredients.isEmpty ? "" : " · ผูกวัตถุดิบกับตัวเลือก: วัตถุดิบหมด = ตัวเลือกนั้นกดไม่ได้ แต่เมนูยังขายได้")).hint()
                if groups.isEmpty { EmptyNote(text: "เมนูนี้ยังไม่มีตัวเลือก ลูกค้ากด + แล้วลงตะกร้าเลย") }
                ForEach($groups) { $g in groupCard($g) }
                FlowLayout {
                    Chip(title: "+ ขนาด (ธรรมดา/พิเศษ)") { groups.append(Group(name: "ขนาด", required: true, choices: [Choice(name: "ธรรมดา"), Choice(name: "พิเศษ", price: "5")])) }
                    Chip(title: "+ เพิ่มเติม (ท็อปปิ้ง)") { groups.append(Group(name: "เพิ่มเติม", max: "3", choices: [Choice(name: "ไข่ดาว", price: "10")])) }
                    Chip(title: "+ กลุ่มว่าง") { groups.append(Group()) }
                }
                ErrorBanner(message: error)
                Button("ใช้ตัวเลือกนี้") { save() }.buttonStyle(PrimaryButtonStyle())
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
        var out: [OptGroup] = []
        for g in groups {
            let choices = g.choices.filter { !$0.name.trimmingCharacters(in: .whitespaces).isEmpty }.map {
                OptChoice(id: $0.id, name: $0.name.trimmingCharacters(in: .whitespaces), price: satang($0.price) ?? 0, ingredients: $0.ingredient.isEmpty ? [] : [$0.ingredient])
            }
            let name = g.name.trimmingCharacters(in: .whitespaces)
            guard !name.isEmpty, !choices.isEmpty else {
                error = "ทุกกลุ่มต้องมีชื่อ และมีตัวเลือกอย่างน้อย 1 อย่าง"
                return
            }
            let top = g.required ? 1 : max(1, min(Int(g.max) ?? 1, choices.count))
            out.append(OptGroup(id: g.id, name: name, min: g.required ? 1 : 0, max: top, choices: choices))
        }
        onPick(out)
        dismiss()
    }
}
