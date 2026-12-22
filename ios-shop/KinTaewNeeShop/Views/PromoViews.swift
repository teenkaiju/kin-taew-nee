import SwiftUI

// ส่งเสริมการขาย และโค้ดส่วนลด · ส่วนลดออกจากเงินของร้าน

private let promoKinds: [(String, String, String)] = [
    ("combo", "ชุดคอมโบ", "หลายเมนูราคาพิเศษ"),
    ("item", "ลดราคาเมนู", "ลดเป็นบาทหรือ %"),
    ("spend", "ซื้อครบลด", "ครบ X บาท ลด Y หรือส่งฟรี"),
    ("bogo", "ซื้อ 1 แถม 1", "เมนูที่เลือก"),
]

struct PromosPage: View {
    @StateObject private var promos = Loader<PromosResponse>("/shop/promotions")
    @StateObject private var menu = Loader<MenuResponse>("/shop/menu")
    @State private var editing: PromoDraft?
    @State private var deleting: Promo?

    private var byId: [String: MenuItem] { Dictionary((menu.data?.items ?? []).map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a }) }

    var body: some View {
        Page(title: "ส่งเสริมการขาย", refresh: { await promos.load(); await menu.load() }) {
            if let d = promos.data {
                let now = nowSec
                HStack(spacing: 10) {
                    StatBox(label: "ใช้อยู่ตอนนี้", value: "\(d.promotions.filter { $0.live(now) }.count)")
                    StatBox(label: "ออเดอร์ 30 วัน", value: num(d.month.orders))
                    StatBox(label: "ส่วนลด 30 วัน", value: baht(d.month.saving), sub: "ออกจากเงินร้าน")
                }
                Button("+ สร้างโปรโมชัน") { editing = PromoDraft() }.buttonStyle(PrimaryButtonStyle()).disabled(d.promotions.count >= d.max || menu.data == nil)
                ErrorBanner(message: promos.error)
                if d.promotions.isEmpty { EmptyNote(text: "ยังไม่มีโปรโมชัน กด \"สร้างโปรโมชัน\" เพื่อเริ่ม") }
                ForEach(d.promotions) { p in card(p, now) }
                if !d.promotions.isEmpty { Text("ชุดที่มีเมนู/วัตถุดิบหมด จะหมดตามอัตโนมัติ").hint() }
                NoteBox(text: "โปรคิดอัตโนมัติในตะกร้า 1 เมนูได้ 1 โปร (เอาที่ลดมากกว่า) ซื้อครบลดใช้ได้ 1 โปรต่อออเดอร์ แล้วจึงหักโค้ดส่วนลด")
            } else {
                LoadingOrError(error: promos.error) { await promos.load() }
            }
        }
        .task {
            await menu.load()
            await promos.load()
        }
        .sheet(item: $editing) { d in PromoForm(draft: d, items: menu.data?.items ?? [], promos: promos).solidSheet() }
        .confirmationDialog("ลบโปร \(deleting?.name ?? "")? ออเดอร์ที่ใช้ไปแล้วไม่เปลี่ยน", isPresented: .init(get: { deleting != nil }, set: { if !$0 { deleting = nil } }), titleVisibility: .visible, presenting: deleting) { p in
            Button("ลบโปรโมชัน", role: .destructive) {
                Task { await promos.run { try await APIClient.shared.run("POST", "/shop/promotions/\(p.id)/delete") } }
            }
            Button("ยกเลิก", role: .cancel) {}
        }
    }

    private func card(_ p: Promo, _ now: Int) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Pill(text: promoKinds.first { $0.0 == p.kind }?.1 ?? p.kind, tone: .brand)
                status(p, now)
                Spacer()
                Toggle("เปิดใช้ \(p.name)", isOn: Binding(get: { p.active }, set: { on in Task { await promos.run { try await APIClient.shared.run("PATCH", "/shop/promotions/\(p.id)", ["active": on]) } } }))
                    .labelsHidden().tint(Theme.brand)
            }
            Text(p.name).font(.kHeadline)
            Text(describe(p) + " · " + (p.schedule.map(scheduleText) ?? "ทุกวัน") + (p.endsAt.map { " · ถึง \(BKK.day($0))" } ?? "")).hint()
            HStack(spacing: 8) {
                Button("แก้ไข") { editing = PromoDraft(p) }.buttonStyle(SecondaryButtonStyle(height: 38))
                Button("ลบ") { deleting = p }.buttonStyle(SecondaryButtonStyle(danger: true, height: 38))
            }
        }
        .card()
    }

    private func status(_ p: Promo, _ now: Int) -> Pill {
        if !p.active { return Pill(text: "ปิดอยู่") }
        if let e = p.endsAt, e < now { return Pill(text: "หมดอายุ") }
        return p.live(now) ? Pill(text: "ใช้อยู่ตอนนี้", tone: .ok) : Pill(text: "นอกช่วงเวลา", tone: .warn)
    }

    private func scheduleText(_ s: PromoSchedule) -> String {
        let d = s.days
        let run = d.count > 1 && zip(d, d.dropFirst()).allSatisfy { $1 == $0 + 1 }
        let days = d.count == 7 ? "ทุกวัน" : run ? "\(dayShort[d.first!])–\(dayShort[d.last!])" : d.map { dayShort[$0] }.joined(separator: " ")
        return "\(days) \(hhmm(s.from))–\(hhmm(s.to))"
    }

    private func describe(_ p: Promo) -> String {
        let c = p.config
        let off: String = {
            guard let v = c.value else { return "" }
            return c.mode == "percent" ? "\(v)%" + (c.max.map { " สูงสุด \(baht($0))" } ?? "") : baht(v)
        }()
        switch p.kind {
        case "combo":
            let items = c.items ?? []
            let normal = items.reduce(0) { $0 + (byId[$1.id]?.price ?? 0) * $1.qty }
            let names = items.map { (byId[$0.id]?.name ?? "?") + ($0.qty > 1 ? " ×\($0.qty)" : "") }.joined(separator: " + ")
            return "\(names) \(baht(c.price ?? 0))" + (normal > (c.price ?? 0) ? " (ปกติ \(baht(normal)))" : "")
        case "item":
            let names = (c.itemIds ?? []).compactMap { byId[$0]?.name }
            let what = names.isEmpty ? "เมนูที่ร่วมรายการ" : names.count > 2 ? "\(names.prefix(2).joined(separator: ", ")) และอีก \(names.count - 2) เมนู" : names.joined(separator: ", ")
            return "\(what) ลด \(off)"
        case "spend":
            return c.mode == "free_delivery" ? "ซื้อครบ \(baht(c.min ?? 0)) ส่งฟรี" : "ซื้อครบ \(baht(c.min ?? 0)) ลด \(off)"
        default:
            return "ซื้อ 1 แถม 1 \(c.itemId.flatMap { byId[$0]?.name } ?? "")"
        }
    }
}

struct PromoDraft: Identifiable {
    let id = UUID()
    var promoId: String?
    var kind = "combo"
    var name = ""
    var combo: [String: Int] = [:]
    var comboPrice = ""
    var itemIds: [String] = []
    var mode = "baht"
    var value = ""
    var max = ""
    var min = ""
    var bogoItem = ""
    var timed = false
    var days: Set<Int> = [1, 2, 3, 4, 5]
    var from = 14 * 60
    var to = 16 * 60
    var hasEnd = false
    var end = Date().addingTimeInterval(7 * 86400)

    init() {}

    init(_ p: Promo) {
        promoId = p.id
        kind = p.kind
        name = p.name
        let c = p.config
        combo = Dictionary((c.items ?? []).map { ($0.id, $0.qty) }, uniquingKeysWith: { a, _ in a })
        comboPrice = c.price.map(bahtInput) ?? ""
        itemIds = c.itemIds ?? []
        mode = c.mode ?? "baht"
        value = mode == "free_delivery" ? "" : c.value.map { mode == "percent" ? String($0) : bahtInput($0) } ?? ""
        max = c.max.map(bahtInput) ?? ""
        min = c.min.map(bahtInput) ?? ""
        bogoItem = c.itemId ?? ""
        if let s = p.schedule {
            timed = true
            days = Set(s.days)
            from = s.from
            to = s.to
        }
        if let e = p.endsAt {
            hasEnd = true
            end = Date(timeIntervalSince1970: TimeInterval(e))
        }
    }

    /// แบบ "ลดราคาเมนู" ไม่มีส่งฟรี
    var amountMode: String { kind == "item" && mode == "free_delivery" ? "baht" : mode }

    var config: [String: Any] {
        let percent = amountMode == "percent"
        let amount = percent ? Int(value) ?? 0 : satang(value) ?? 0
        let top = orNull(percent ? satang(max) : nil)
        switch kind {
        case "combo": return ["items": combo.map { ["id": $0.key, "qty": $0.value] as [String: Any] }, "price": satang(comboPrice) ?? 0]
        case "item": return ["item_ids": itemIds, "mode": amountMode, "value": amount, "max": top]
        case "spend": return ["min": satang(min) ?? 0, "mode": mode, "value": mode == "free_delivery" ? 0 : amount, "max": top]
        default: return ["item_id": bogoItem]
        }
    }

    var json: [String: Any?] {
        [
            "kind": kind, "name": name.trimmingCharacters(in: .whitespaces), "config": config,
            "schedule": orNull(timed ? ["days": days.sorted(), "from": from, "to": to == 1439 ? 1440 : to] as [String: Any] : nil),
            "ends_at": orNull(hasEnd ? BKK.dayEnd(end) : nil),
        ]
    }

    /// ราคาหลังลดต่อชิ้น (ตัวอย่างในฟอร์ม)
    func reduced(_ price: Int) -> Int {
        var d = amountMode == "percent" ? price * (Int(value) ?? 0) / 100 : satang(value) ?? 0
        if amountMode == "percent", let top = satang(max) { d = Swift.min(d, top) }
        return price - Swift.max(0, Swift.min(d, price))
    }
}

private struct PromoForm: View {
    @State var draft: PromoDraft
    let items: [MenuItem]
    @ObservedObject var promos: Loader<PromosResponse>
    @Environment(\.dismiss) private var dismiss
    @State private var error: String?
    @State private var busy = false

    private var comboable: [MenuItem] { items.filter { !$0.optionGroups.contains { $0.min > 0 } } }
    private func price(_ id: String) -> Int { items.first { $0.id == id }?.price ?? 0 }
    private var normal: Int { draft.combo.reduce(0) { $0 + price($1.key) * $1.value } }

    var body: some View {
        NavigationStack {
            Page(title: draft.promoId == nil ? "สร้างโปรโมชัน" : "แก้โปรโมชัน") {
                if draft.promoId == nil {
                    LazyVGrid(columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible())], spacing: 8) {
                        ForEach(promoKinds, id: \.0) { k in
                            Button { draft.kind = k.0 } label: {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(k.1).font(.kSubheadline.weight(.semibold))
                                    Text(k.2).font(.kCaption).foregroundStyle(Theme.muted).multilineTextAlignment(.leading)
                                }
                                .foregroundStyle(Theme.ink)
                                .padding(12)
                                .frame(maxWidth: .infinity, minHeight: 64, alignment: .topLeading)
                                .background(draft.kind == k.0 ? Theme.brandTint : Theme.surface, in: RoundedRectangle(cornerRadius: 12))
                                .overlay(RoundedRectangle(cornerRadius: 12).stroke(draft.kind == k.0 ? Theme.brand : Theme.line))
                            }
                            .buttonStyle(RowButtonStyle())
                            .accessibilityAddTraits(draft.kind == k.0 ? .isSelected : [])
                        }
                    }
                }
                Field(label: "ชื่อโปร", text: $draft.name, placeholder: "เช่น ชุดอิ่มคุ้ม")
                VStack(alignment: .leading, spacing: 12) {
                    switch draft.kind {
                    case "combo": combo
                    case "item": discounted
                    case "spend":
                        Field(label: "ซื้อครบ (บาท)", text: $draft.min, keyboard: .decimalPad)
                        amount(free: true)
                    default: bogo
                    }
                }
                .card()
                VStack(alignment: .leading, spacing: 12) {
                    Text("ใช้ได้เมื่อไหร่").font(.kHeadline)
                    Segments(options: [(false, "ทุกวัน ตลอดเวลาเปิดร้าน"), (true, "เลือกวันและเวลา")], value: $draft.timed)
                    if draft.timed {
                        FlowLayout(spacing: 6) {
                            ForEach([1, 2, 3, 4, 5, 6, 0], id: \.self) { d in
                                Chip(title: dayShort[d], on: draft.days.contains(d)) { if draft.days.contains(d) { draft.days.remove(d) } else { draft.days.insert(d) } }
                            }
                        }
                        HStack {
                            Text("ตั้งแต่").font(.kSubheadline)
                            MinutePicker(label: "ตั้งแต่", minute: $draft.from)
                            Text("ถึง").font(.kSubheadline)
                            MinutePicker(label: "ถึง", minute: $draft.to)
                        }
                    }
                    SwitchRow(title: "มีวันหมดเขต", on: $draft.hasEnd)
                    if draft.hasEnd { DayPicker(label: "ใช้ได้ถึงวันที่", date: $draft.end, from: BKK.date(BKK.today)) }
                }
                .card()
                ErrorBanner(message: error)
                Button(busy ? "กำลังบันทึก…" : "บันทึกโปรโมชัน") { save() }.buttonStyle(PrimaryButtonStyle())
                    .disabled(busy || draft.name.trimmingCharacters(in: .whitespaces).isEmpty)
            }
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("ยกเลิก") { dismiss() } } }
        }
        .interactiveDismissDisabled(busy)
    }

    @ViewBuilder
    private var combo: some View {
        Text("เมนูในชุด").font(.kHeadline)
        ForEach(items.filter { draft.combo[$0.id] != nil }) { m in
            HStack {
                Text("\(m.name) \(baht(m.price))").font(.kSubheadline)
                Spacer()
                Stepper("จำนวน \(m.name)", value: Binding(get: { draft.combo[m.id] ?? 0 }, set: { draft.combo[m.id] = $0 <= 0 ? nil : Swift.min(10, $0) }), in: 0...10).labelsHidden()
                Text("×\(draft.combo[m.id] ?? 0)").font(.kHeadline).frame(width: 36)
            }
        }
        Menu {
            ForEach(comboable.filter { draft.combo[$0.id] == nil }) { m in Button("\(m.name) \(baht(m.price))") { draft.combo[m.id] = 1 } }
        } label: { Label("เพิ่มเมนูในชุด", systemImage: "plus").font(.kSubheadline.weight(.semibold)) }
        if comboable.count < items.count { Text("เมนูที่ลูกค้าต้องเลือกตัวเลือก (เช่น ขนาด) ใส่ในชุดไม่ได้").hint() }
        Field(label: "ราคาชุด (บาท)", text: $draft.comboPrice, keyboard: .decimalPad)
        if let p = satang(draft.comboPrice), p > 0, normal > 0 {
            Text(p < normal ? "ลูกค้าประหยัด \(baht(normal - p)) (\((normal - p) * 100 / normal)%)" : "ราคาชุดไม่ถูกกว่าซื้อแยก (\(baht(normal)))")
                .font(.kSubheadline).foregroundStyle(p < normal ? Theme.ok : Theme.bad)
        }
    }

    @ViewBuilder
    private var discounted: some View {
        Text("เมนูที่ลดราคา").font(.kHeadline)
        FlowLayout {
            ForEach(items) { m in
                Chip(title: "\(m.name) \(baht(m.price))", on: draft.itemIds.contains(m.id)) {
                    if let i = draft.itemIds.firstIndex(of: m.id) { draft.itemIds.remove(at: i) } else { draft.itemIds.append(m.id) }
                }
            }
        }
        amount(free: false)
        if !draft.value.isEmpty, !draft.itemIds.isEmpty {
            Text(items.filter { draft.itemIds.contains($0.id) }.prefix(3).map { "\($0.name) \(baht(draft.reduced($0.price)))" }.joined(separator: " · ")).font(.kSubheadline).foregroundStyle(Theme.ok)
        }
    }

    @ViewBuilder
    private var bogo: some View {
        Text("เมนูที่ซื้อ 1 แถม 1").font(.kHeadline)
        FlowLayout { ForEach(items) { m in Chip(title: "\(m.name) \(baht(m.price))", on: draft.bogoItem == m.id) { draft.bogoItem = m.id } } }
    }

    @ViewBuilder
    private func amount(free: Bool) -> some View {
        Segments(options: [("baht", "บาท"), ("percent", "%")] + (free ? [("free_delivery", "ส่งฟรี")] : []), value: Binding(get: { free ? draft.mode : draft.amountMode }, set: { draft.mode = $0 }))
        if !(free && draft.mode == "free_delivery") {
            let percent = draft.amountMode == "percent"
            Field(label: percent ? "ลด (%)" : "ลด (บาท)", text: $draft.value, keyboard: percent ? .numberPad : .decimalPad)
            if percent { Field(label: "ลดสูงสุด (บาท)", text: $draft.max, placeholder: "ไม่จำกัด", keyboard: .decimalPad) }
        }
    }

    private func save() {
        busy = true
        Task {
            let ok = await promos.run {
                if let id = draft.promoId { try await APIClient.shared.run("PATCH", "/shop/promotions/\(id)", draft.json) } else { try await APIClient.shared.run("POST", "/shop/promotions", draft.json) }
            }
            busy = false
            if ok {
                Toast.show("บันทึกโปรโมชันแล้ว")
                dismiss()
            } else {
                error = promos.error
            }
        }
    }
}

// MARK: - โค้ดส่วนลด

struct CodesPage: View {
    @StateObject private var codes = Loader<CodesResponse>("/shop/discount-codes")
    @State private var editing: CodeDraft?

    var body: some View {
        Page(title: "โค้ดส่วนลด", refresh: { await codes.load() }) {
            if let d = codes.data {
                HStack(spacing: 10) {
                    StatBox(label: "โค้ดที่เปิดอยู่", value: "\(d.codes.filter { status($0).tone == .ok }.count)")
                    StatBox(label: "ใช้เดือนนี้", value: "\(num(d.month.uses)) ครั้ง")
                    StatBox(label: "ส่วนลดเดือนนี้", value: baht(d.month.discountTotal), sub: "ออกจากเงินร้าน")
                }
                Button("+ สร้างโค้ดใหม่") { editing = CodeDraft() }.buttonStyle(PrimaryButtonStyle())
                ErrorBanner(message: codes.error)
                if d.codes.isEmpty { EmptyNote(text: "ยังไม่มีโค้ดส่วนลด กด \"สร้างโค้ดใหม่\" เพื่อเริ่ม") }
                ForEach(d.codes) { c in card(c) }
                NoteBox(text: "ใช้ได้ 1 โค้ดต่อออเดอร์ ลดจากค่าอาหาร (ไม่รวมค่าส่ง) ปิดโค้ดแล้ว ออเดอร์ที่ใช้ไปแล้วไม่เปลี่ยน")
            } else {
                LoadingOrError(error: codes.error) { await codes.load() }
            }
        }
        .task { await codes.load() }
        .sheet(item: $editing) { d in CodeForm(draft: d, codes: codes).solidSheet() }
    }

    private func status(_ c: DiscountCode) -> Pill {
        if c.adminSuspendedAt != nil { return Pill(text: "ถูกระงับ", tone: .bad) }
        if !c.active { return Pill(text: "ปิดอยู่") }
        if c.expired { return Pill(text: "หมดอายุ") }
        if let t = c.totalLimit, c.used >= t { return Pill(text: "ใช้ครบแล้ว", tone: .warn) }
        if c.startsAt > nowSec { return Pill(text: "ยังไม่ถึงวันเริ่ม", tone: .warn) }
        return Pill(text: "เปิดอยู่", tone: .ok)
    }

    private func card(_ c: DiscountCode) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(c.code).font(.system(.headline, design: .monospaced)).textSelection(.enabled)
                status(c)
                Spacer()
                if c.adminSuspendedAt == nil {
                    Toggle("เปิดใช้โค้ด \(c.code)", isOn: Binding(get: { c.active }, set: { on in Task { await codes.run { try await APIClient.shared.run("PATCH", "/shop/discount-codes/\(c.id)", ["active": on]) } } }))
                        .labelsHidden().tint(Theme.brand)
                }
            }
            if let d = c.description { Text(d).font(.kSubheadline) }
            Text([c.audience == "new" ? "ลูกค้าใหม่ของร้าน" : "ทุกคน", c.endsAt.map { "ถึง \(BKK.day($0))" } ?? "ไม่มีวันหมด", c.showPublic ? nil : "ไม่แสดงในหน้าร้าน"].compactMap { $0 }.joined(separator: " · ")).hint()
            if let t = c.totalLimit, t > 0 {
                Text("ใช้ไป \(c.used) / \(t)").font(.kSubheadline)
                ProgressView(value: Double(min(c.used, t)), total: Double(t)).tint(Theme.brand)
            } else {
                Text("ใช้ไป \(c.used)").font(.kSubheadline)
            }
            if c.adminSuspendedAt != nil {
                NoteBox(text: "ทีมกินแถวนี้ระงับโค้ดนี้: \(c.adminSuspendReason ?? "")", tone: .bad)
            } else {
                Button("แก้ไข") { editing = CodeDraft(c) }.buttonStyle(SecondaryButtonStyle(height: 38))
            }
        }
        .card()
    }
}

struct CodeDraft: Identifiable {
    let id = UUID()
    var codeId: String?
    var code = ""
    var kind = "baht"
    var value = ""
    var minOrder = ""
    var maxDiscount = ""
    var total = ""
    var perUser = 1
    var audience = "all"
    var starts = Date()
    var hasEnd = false
    var ends = Date().addingTimeInterval(7 * 86400)
    var show = true

    init() {}

    init(_ c: DiscountCode) {
        codeId = c.id
        code = c.code
        kind = c.kind
        value = c.kind == "baht" ? bahtInput(c.value) : String(c.value)
        minOrder = c.minOrder > 0 ? bahtInput(c.minOrder) : ""
        maxDiscount = c.maxDiscount.map(bahtInput) ?? ""
        total = c.totalLimit.map(String.init) ?? ""
        perUser = c.perUserLimit == 1 ? 1 : c.perUserLimit == 2 ? 2 : 0
        audience = c.audience
        starts = Date(timeIntervalSince1970: TimeInterval(c.startsAt))
        if let e = c.endsAt {
            hasEnd = true
            ends = Date(timeIntervalSince1970: TimeInterval(e))
        }
        show = c.showPublic
    }

    var json: [String: Any?] {
        [
            "code": code, "kind": kind, "value": kind == "baht" ? satang(value) ?? 0 : Int(value) ?? 0,
            "min_order": satang(minOrder) ?? 0, "max_discount": orNull(kind == "percent" ? satang(maxDiscount) : nil),
            "total_limit": orNull(Int(total)), "per_user_limit": orNull(perUser == 0 ? nil : perUser), "audience": audience,
            "starts_at": BKK.dayStart(starts), "ends_at": orNull(hasEnd ? BKK.dayEnd(ends) : nil), "show_public": show,
        ]
    }
}

private struct CodeForm: View {
    @State var draft: CodeDraft
    @ObservedObject var codes: Loader<CodesResponse>
    @Environment(\.dismiss) private var dismiss
    @State private var error: String?
    @State private var busy = false

    var body: some View {
        NavigationStack {
            Page(title: draft.codeId == nil ? "สร้างโค้ดใหม่" : "แก้โค้ด \(draft.code)") {
                VStack(alignment: .leading, spacing: 12) {
                    if draft.codeId == nil {
                        Field(label: "ชื่อโค้ด", text: Binding(get: { draft.code }, set: { draft.code = String($0.uppercased().filter { $0.isASCII && ($0.isLetter || $0.isNumber) }.prefix(16)) }), placeholder: "เช่น KMUTNB10", keyboard: .asciiCapable, hint: "ตัวอักษรภาษาอังกฤษและตัวเลข 3–16 ตัว", caps: .characters)
                    }
                    Segments(options: [("baht", "ลดเป็นบาท"), ("percent", "ลดเป็น %")], value: $draft.kind)
                    Field(label: draft.kind == "baht" ? "ลด (บาท)" : "ลด (%)", text: $draft.value, keyboard: .decimalPad)
                    if draft.kind == "percent" { Field(label: "ลดสูงสุด (บาท)", text: $draft.maxDiscount, placeholder: "ไม่จำกัด", keyboard: .decimalPad) }
                    Field(label: "ซื้อขั้นต่ำ (บาท)", text: $draft.minOrder, placeholder: "0", keyboard: .decimalPad)
                    Field(label: "จำนวนสิทธิ์ทั้งหมด", text: $draft.total, placeholder: "ไม่จำกัด", keyboard: .numberPad)
                }
                .card()
                VStack(alignment: .leading, spacing: 12) {
                    Text("1 คนใช้ได้").font(.kSubheadline.weight(.medium))
                    Segments(options: [(1, "1 ครั้ง"), (2, "2 ครั้ง"), (0, "ไม่จำกัด")], value: $draft.perUser)
                    Text("ใครใช้ได้").font(.kSubheadline.weight(.medium))
                    Segments(options: [("all", "ทุกคน"), ("new", "ลูกค้าใหม่ของร้าน")], value: $draft.audience)
                    DayPicker(label: "เริ่ม", date: $draft.starts)
                    SwitchRow(title: "มีวันหมดเขต", on: $draft.hasEnd)
                    if draft.hasEnd { DayPicker(label: "ถึงวันที่", date: $draft.ends, from: draft.starts) }
                    SwitchRow(title: "แสดงโค้ดในหน้าร้าน", sub: "ให้ลูกค้าเห็นและกดใช้ได้", on: $draft.show)
                }
                .card()
                ErrorBanner(message: error)
                Button(busy ? "กำลังบันทึก…" : "บันทึกโค้ด") { save() }.buttonStyle(PrimaryButtonStyle()).disabled(busy || draft.code.isEmpty || draft.value.isEmpty)
            }
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("ยกเลิก") { dismiss() } } }
        }
        .interactiveDismissDisabled(busy)
    }

    private func save() {
        busy = true
        Task {
            let ok = await codes.run {
                if let id = draft.codeId { try await APIClient.shared.run("PATCH", "/shop/discount-codes/\(id)", draft.json) } else { try await APIClient.shared.run("POST", "/shop/discount-codes", draft.json) }
            }
            busy = false
            if ok {
                Toast.show("บันทึกโค้ดแล้ว")
                dismiss()
            } else {
                error = codes.error
            }
        }
    }
}
