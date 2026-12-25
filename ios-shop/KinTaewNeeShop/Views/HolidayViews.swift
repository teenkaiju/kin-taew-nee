import SwiftUI

// วันหยุดร้าน (เว็บ: ClosuresPage.tsx, MonthGrid.tsx)

/// ปฏิทิน แตะวันเริ่มแล้ววันจบ · ทั้งวัน บางช่วงเวลา หรืองดบางบริการ · หยุดซ้ำทุกสัปดาห์ · เปิดก่อนกำหนด
struct ClosuresPage: View {
    @EnvironmentObject private var store: ShopStore
    @State private var from: String?
    @State private var to: String?
    @State private var month = String(BKK.today.prefix(7))
    @State private var kind = Kind.day
    @State private var start = 13 * 60
    @State private var end = 15 * 60
    @State private var allDay = true
    @State private var only: Set<String> = ["delivery"]
    @State private var note = ""
    @State private var ahead = 7
    @State private var weeks = 1
    @State private var busy = false
    @State private var asking = false

    private enum Kind { case day, time, method }
    private static let limit = 40
    private static let reasons = ["ธุระส่วนตัว", "ไม่สบาย", "วัตถุดิบหมด", "กลับบ้าน", "ปรับปรุงร้าน", "วันหยุดนักขัตฤกษ์"]

    private var today: String { BKK.today }
    private var list: [Closure] { store.shop?.closures ?? [] }
    private var last: String? { to ?? from }
    private var single: Bool { from != nil && from == last }
    private var waiting: Int { (store.orders ?? []).filter { ["slip_review", "preparing", "ready", "delivering"].contains($0.status) }.count }
    private var hasTime: Bool { kind == .time || (kind == .method && !allDay) }

    private var offered: [(String, String)] {
        guard let s = store.shop else { return [] }
        let on = ["pickup": s.acceptPickup, "delivery": s.acceptDelivery, "dinein": s.acceptDinein]
        return Closure.methods.filter { on[$0.0] == true }
    }

    private var draft: Closure? {
        guard let from, let last else { return nil }
        let word = String(note.trimmingCharacters(in: .whitespacesAndNewlines).prefix(80))
        return Closure(
            from: from, to: last, note: word.isEmpty ? nil : word,
            at: hasTime ? [start, end] : nil,
            only: kind == .method ? Closure.methods.map(\.0).filter(only.contains) : nil,
            ahead: ahead == 7 ? nil : ahead
        )
    }

    private var problem: String? {
        if from == nil { return "แตะวันที่จะหยุดในปฏิทิน" }
        if hasTime, start >= end { return "เวลาจบต้องหลังเวลาเริ่ม" }
        if kind == .method, only.isEmpty { return "เลือกบริการที่งด" }
        return nil
    }

    var body: some View {
        Page(title: "วันหยุดร้าน", refresh: { await store.load() }) {
            if let now = list.first(where: { $0.fullDay && $0.covers(today) }) { reopenCard(now) }
            calendarCard
            detailCard
            savedCard
        }
        .confirm("ยังมีออเดอร์ค้าง \(waiting) ใบ", isPresented: $asking) {
            Button("หยุดวันนี้") { commit() }
            Button("ยกเลิก", role: .cancel) {}
        } message: {
            Text("หยุดแล้วร้านไม่รับออเดอร์ใหม่ แต่ใบที่รับไว้ยังต้องทำให้เสร็จ")
        }
    }

    // MARK: ส่วนของหน้า

    private func reopenCard(_ c: Closure) -> some View {
        Section2(title: "วันนี้ร้านหยุด (\(c.text))", note: "เปิดก่อนกำหนดได้ ร้านกลับไปเปิดตามเวลาปกติ") {
            Button(c.to > today ? "เปิดตั้งแต่วันนี้" : "เปิดวันนี้") { save(reopened(rest: true), "ยกเลิกวันหยุดที่เหลือแล้ว") }
                .buttonStyle(PrimaryButtonStyle())
                .disabled(busy)
            if c.to > today {
                Button("เปิดเฉพาะวันนี้") { save(reopened(rest: false), "เปิดเฉพาะวันนี้แล้ว") }
                    .buttonStyle(SecondaryButtonStyle())
                    .disabled(busy)
            }
        }
    }

    private var calendarCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            FlowLayout {
                ForEach(shortcuts, id: \.label) { s in
                    Chip(title: s.label, on: from == s.from && last == s.to) {
                        (from, to, weeks) = (s.from, s.to, 1)
                        month = String(s.from.prefix(7))
                    }
                }
            }
            MonthGrid(month: $month, from: from, to: last, min: today, max: BKK.addDays(today, 366), mark: mark, pick: pick)
            Text(from != nil && to == nil ? "แตะวันสุดท้ายถ้าหยุดหลายวัน" : "แตะวันแรก แล้วแตะวันสุดท้าย").hint()
        }
        .card()
    }

    private var detailCard: some View {
        VStack(alignment: .leading, spacing: 16) {
            group("หยุดแบบไหน") {
                Chip(title: "ทั้งวัน", on: kind == .day) { kind = .day }
                Chip(title: "บางช่วงเวลา", on: kind == .time) { kind = .time }
                if offered.count > 1 { Chip(title: "งดบางบริการ", on: kind == .method) { kind = .method } }
            }
            if kind == .method {
                group("งดอะไร") {
                    ForEach(offered, id: \.0) { m in
                        Chip(title: m.1, on: only.contains(m.0)) { if only.remove(m.0) == nil { only.insert(m.0) } }
                    }
                }
                Toggle("งดทั้งวัน", isOn: $allDay).font(.kSubheadline).tint(Theme.brand)
            }
            if hasTime {
                HStack(spacing: 8) {
                    MinutePicker(label: "ตั้งแต่", minute: $start)
                    Text("ถึง").font(.kSubheadline)
                    MinutePicker(label: "ถึง", minute: $end)
                }
            }
            group("บอกลูกค้า (ไม่บังคับ)") {
                ForEach(Self.reasons, id: \.self) { r in Chip(title: r, on: note == r) { note = note == r ? "" : r } }
            }
            Field(label: "ข้อความอื่น", text: $note, placeholder: "เช่น กลับบ้านช่วงปีใหม่")
            group("ให้ลูกค้าเห็นล่วงหน้า") {
                ForEach([3, 7, 14], id: \.self) { n in Chip(title: "\(n) วัน", on: ahead == n) { ahead = n } }
            }
            if single {
                group("หยุดซ้ำทุกสัปดาห์") {
                    ForEach([1, 4, 8], id: \.self) { n in Chip(title: n == 1 ? "ไม่ซ้ำ" : "\(n) สัปดาห์", on: weeks == n) { weeks = n } }
                }
            }
            if let draft, problem == nil {
                VStack(alignment: .leading, spacing: 2) {
                    Text("\(draft.text) · \(draft.what)").font(.kBody.weight(.semibold))
                    Text([single && weeks > 1 ? "ซ้ำ \(weeks) สัปดาห์" : nil, "ลูกค้าเห็นล่วงหน้า \(ahead) วัน", draft.note].compactMap { $0 }.joined(separator: " · ")).hint()
                }
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Theme.brandTint, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
            Button(problem ?? "บันทึกวันหยุด") { add() }
                .buttonStyle(PrimaryButtonStyle())
                .disabled(busy || problem != nil)
        }
        .card()
    }

    private var savedCard: some View {
        Section2(title: "วันหยุดที่ตั้งไว้") {
            if list.isEmpty { Text("ยังไม่มีวันหยุด").hint() }
            ForEach(list, id: \.self) { c in
                HStack {
                    VStack(alignment: .leading, spacing: 1) {
                        Text("\(c.text) · \(c.what)").font(.kBody)
                        if let n = c.note, !n.isEmpty { Text(n).hint() }
                    }
                    Spacer()
                    Button("ลบ") { save(list.filter { $0 != c }, "ลบวันหยุดแล้ว") }
                        .font(.kSubheadline.weight(.semibold))
                        .foregroundStyle(Theme.bad)
                        .frame(minWidth: 44, minHeight: 44)
                        .disabled(busy)
                        .accessibilityLabel("ลบวันหยุด \(c.text)")
                }
            }
        }
    }

    private func group<C: View>(_ title: String, @ViewBuilder _ chips: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title).font(.kSubheadline.weight(.medium))
            FlowLayout { chips() }
        }
    }

    // MARK: กฎ (ตรงกับ shared/closures.ts)

    private struct Shortcut { let label: String; let from: String; let to: String }

    private var shortcuts: [Shortcut] {
        let t = today
        let dow = BKK.date(t).map { BKK.calendar.component(.weekday, from: $0) - 1 } ?? 0
        let sat = dow == 0 ? t : BKK.addDays(t, 6 - dow)
        var out = [
            Shortcut(label: "วันนี้", from: t, to: t),
            Shortcut(label: "พรุ่งนี้", from: BKK.addDays(t, 1), to: BKK.addDays(t, 1)),
            Shortcut(label: "เสาร์–อาทิตย์นี้", from: sat, to: dow == 0 ? t : BKK.addDays(sat, 1)),
        ]
        let year = Int(t.prefix(4)) ?? 0
        for (label, a, b, cross) in [("ปีใหม่", "12-31", "01-01", 1), ("สงกรานต์", "04-13", "04-15", 0)] {
            let y = "\(year + cross)-\(b)" >= t ? year : year + 1
            let first = "\(y)-\(a)"
            if first <= BKK.addDays(t, 60) { out.append(Shortcut(label: label, from: max(first, t), to: "\(y + cross)-\(b)")) }
        }
        return out
    }

    private func mark(_ day: String) -> MonthGrid.Mark? {
        let hit = list.filter { $0.covers(day) }
        return hit.isEmpty ? nil : hit.contains(where: \.fullDay) ? .full : .part
    }

    private func pick(_ day: String) {
        guard let from, to == nil, day >= from else { return (self.from, to) = (day, nil) }
        to = day
        if day != from { weeks = 1 }
    }

    private func reopened(rest: Bool) -> [Closure] {
        let t = today
        return list.flatMap { c -> [Closure] in
            guard c.fullDay, c.covers(t) else { return [c] }
            var out: [Closure] = []
            if c.from < t { out.append(c.moved(from: c.from, to: BKK.addDays(t, -1))) }
            if !rest, c.to > t { out.append(c.moved(from: BKK.addDays(t, 1), to: c.to)) }
            return out
        }
    }

    private func add() {
        guard let draft, problem == nil else { return }
        if draft.fullDay, draft.from <= today, waiting > 0 { asking = true } else { commit() }
    }

    private func commit() {
        guard let draft else { return }
        let new = (0 ..< (single ? weeks : 1))
            .map { draft.moved(from: BKK.addDays(draft.from, $0 * 7), to: BKK.addDays(draft.to, $0 * 7)) }
            .filter { c in !list.contains { $0.from == c.from && $0.to == c.to && $0.at == c.at && $0.only == c.only } }
        if list.count + new.count > Self.limit { return Toast.show("ตั้งวันหยุดได้ไม่เกิน \(Self.limit) ช่วง ลบช่วงเก่าก่อน") }
        save(list + new, "บันทึกวันหยุดแล้ว") { (from, to, note, weeks) = (nil, nil, "", 1) }
    }

    private func save(_ next: [Closure], _ message: String, _ done: @escaping () -> Void = {}) {
        busy = true
        Task {
            do {
                try await store.patch(["closures": next.map(\.json)])
                Haptic.success()
                Toast.show(message)
                done()
            } catch { Toast.show(error) }
            busy = false
        }
    }
}

/// ปฏิทินเดือน · วันที่เป็น "YYYY-MM-DD"
struct MonthGrid: View {
    enum Mark { case full, part }
    @Binding var month: String
    let from: String?
    let to: String?
    let min: String
    let max: String
    let mark: (String) -> Mark?
    let pick: (String) -> Void

    private let columns = Array(repeating: GridItem(.flexible(), spacing: 0), count: 7)

    var body: some View {
        let first = "\(month)-01"
        let start = BKK.date(first) ?? Date()
        let lead = BKK.calendar.component(.weekday, from: start) - 1
        let count = BKK.calendar.range(of: .day, in: .month, for: start)?.count ?? 30
        VStack(spacing: 4) {
            HStack {
                arrow("chevron.left", "เดือนก่อน", month > min.prefix(7)) { move(-1) }
                Spacer()
                Text(BKK.text(Int(start.timeIntervalSince1970), "LLLL") + " \((Int(month.prefix(4)) ?? 0) + 543)").font(.kHeadline)
                Spacer()
                arrow("chevron.right", "เดือนถัดไป", month < max.prefix(7)) { move(1) }
            }
            LazyVGrid(columns: columns, spacing: 2) {
                ForEach(["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"], id: \.self) { Text($0).font(.kFootnote).foregroundStyle(Theme.muted).frame(minHeight: 28).accessibilityHidden(true) }
                ForEach(0 ..< lead, id: \.self) { i in Color.clear.frame(height: 44).id("gap\(i)") }
                ForEach(0 ..< count, id: \.self) { i in day(BKK.addDays(first, i), i + 1) }
            }
        }
    }

    private func arrow(_ icon: String, _ label: String, _ on: Bool, _ tap: @escaping () -> Void) -> some View {
        Button(action: tap) { Image(systemName: icon).frame(width: 44, height: 44).background(Theme.fill, in: Circle()) }
            .buttonStyle(.plain)
            .disabled(!on)
            .opacity(on ? 1 : 0.35)
            .accessibilityLabel(label)
    }

    private func move(_ n: Int) {
        guard let d = BKK.date("\(month)-01"), let next = BKK.calendar.date(byAdding: .month, value: n, to: d) else { return }
        month = String(BKK.ymd(next).prefix(7))
    }

    private func day(_ ymd: String, _ number: Int) -> some View {
        let last = to ?? from
        let on = from.map { ymd >= $0 && ymd <= (last ?? $0) } ?? false
        let edge = ymd == from || (ymd == last && from != nil)
        let off = ymd < min || ymd > max
        let m = mark(ymd)
        let dot = edge ? Color.white : Theme.bad
        return Button { pick(ymd) } label: {
            Text("\(number)")
                .font(.kBody.weight(edge ? .bold : .regular))
                .foregroundStyle(edge ? Color.white : off ? Theme.muted.opacity(0.5) : Theme.ink)
                .frame(maxWidth: .infinity, minHeight: 44)
                .overlay(alignment: .bottom) {
                    if let m {
                        Circle()
                            .strokeBorder(dot, lineWidth: 1.5)
                            .background(Circle().fill(m == .full ? dot : Color.clear))
                            .frame(width: 7, height: 7)
                            .padding(.bottom, 4)
                    }
                }
                .background(edge ? Theme.brand : on ? Theme.brandTint : Color.clear, in: RoundedRectangle(cornerRadius: edge ? 12 : 0, style: .continuous))
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(off)
        .accessibilityLabel([BKK.date(ymd).map { BKK.day(Int($0.timeIntervalSince1970)) } ?? ymd, m == .full ? "หยุด" : m == .part ? "หยุดบางส่วน" : nil].compactMap { $0 }.joined(separator: " "))
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}
