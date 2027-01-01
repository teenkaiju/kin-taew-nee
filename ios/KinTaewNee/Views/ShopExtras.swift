import SwiftUI

// เวลาเปิดร้าน วันหยุด โหมดยุ่ง รีวิว สั่งอีกครั้ง (เหมือนเว็บ ShopPage/OrderAgain + shared/hours.ts, shared/closures.ts)

enum ShopTime {
    static let dayTH = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"]
    static let th = Locale(identifier: "th_TH")

    static func fmt(_ m: Int) -> String { String(format: "%02d:%02d", m / 60, m % 60) }
    static func slots(_ list: [[Int]]) -> String { list.filter { $0.count == 2 }.map { "\(fmt($0[0]))–\(fmt($0[1]))" }.joined(separator: ", ") }

    /// วันในสัปดาห์ (0 = อาทิตย์) และนาทีของวัน ตามเวลาไทย
    static func clock(_ sec: Int) -> (day: Int, minute: Int) {
        let s = sec + 7 * 3600
        let days = Int(floor(Double(s) / 86400))
        return (((days + 4) % 7 + 7) % 7, ((s % 86400) + 86400) % 86400 / 60) // 1970-01-01 = พฤหัสบดี
    }

    static func currentSlot(_ h: Hours, _ sec: Int) -> [Int]? {
        let c = clock(sec)
        guard c.day < h.days.count else { return nil }
        return h.days[c.day].first { $0.count == 2 && c.minute >= $0[0] && c.minute < $0[1] }
    }

    /// จันทร์ → อาทิตย์ รวมวันที่เวลาเท่ากันและอยู่ติดกันเป็นบรรทัดเดียว
    struct Row: Identifiable { let id: Int; var days: String; let text: String; var now: Bool }
    static func rows(_ h: Hours, today: Int) -> [Row] {
        var out: [Row] = []
        for d in [1, 2, 3, 4, 5, 6, 0] {
            let text = d < h.days.count ? slots(h.days[d]) : ""
            if let last = out.last, last.text == text {
                out[out.count - 1].days = "\(dayTH[last.id]) – \(dayTH[d])"
                out[out.count - 1].now = last.now || d == today
            } else {
                out.append(Row(id: d, days: dayTH[d], text: text, now: d == today))
            }
        }
        return out
    }

    /// "24–26 ธ.ค." / "1 ม.ค."
    static func closureText(_ from: String, _ to: String) -> String {
        let p = DateFormatter()
        p.locale = Locale(identifier: "en_US_POSIX"); p.timeZone = TimeZone(identifier: "UTC"); p.dateFormat = "yyyy-MM-dd"
        func d(_ s: String, _ month: Bool) -> String {
            guard let date = p.date(from: s) else { return s }
            let f = DateFormatter()
            f.locale = th; f.timeZone = TimeZone(identifier: "UTC"); f.dateFormat = month ? "d MMM" : "d"
            return f.string(from: date)
        }
        if from == to { return d(from, true) }
        return "\(d(from, from.prefix(7) != to.prefix(7)))–\(d(to, true))"
    }

    /// "เปิดอยู่ · ปิด 20:00" หรือ "ปิดอยู่ · วันนี้ 10:00–14:00"
    static func openLine(_ shop: ShopDetail.Shop) -> String {
        let now = Int(Date().timeIntervalSince1970)
        if shop.isOpen {
            if let h = shop.hours, h.auto, let slot = currentSlot(h, now) { return "เปิดอยู่ · ปิด \(fmt(slot[1] % 1440))" }
            return "เปิดอยู่"
        }
        guard let h = shop.hours, h.auto else { return "ปิดอยู่ · สั่งไม่ได้ตอนนี้" }
        let day = clock(now).day
        let today = day < h.days.count ? slots(h.days[day]) : ""
        return "ปิดอยู่ · " + (today.isEmpty ? "วันนี้ร้านหยุด" : "วันนี้ \(today)")
    }
}

/// สถานะร้านบนหน้าร้าน: วันหยุด · เปิด/ปิด · พักการส่ง · ร้านยุ่ง
struct ShopStatusExtras: View {
    let shop: ShopDetail.Shop
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            ShopClosures(shop: shop)
            Text(ShopTime.openLine(shop)).font(.kSubheadline).foregroundStyle(shop.isOpen ? Theme.ok : Theme.bad)
            if shop.isOpen, shop.busy?.deliveryOffered == true, let until = shop.busy?.deliveryPausedUntil {
                NoteBox(text: "ร้านพักการส่งชั่วคราวถึง \(ShopTime.fmt(ShopTime.clock(until).minute)) · รับที่ร้านหรือกินที่ร้านได้ตามปกติ", tone: .warn)
            }
            if shop.isOpen, (shop.busy?.extraMin ?? 0) > 0 {
                Text("ร้านยุ่งอยู่ อาจช้ากว่าปกติ").font(.kFootnote).foregroundStyle(Theme.muted)
            }
        }
    }
}

/// ป้ายวันหยุดทั้งหมดของร้าน: ทั้งวัน แล้วตามด้วยบางช่วงหรือบางบริการ
struct ShopClosures: View {
    let shop: ShopDetail.Shop
    var body: some View {
        if let c = shop.closure { ClosureBox(closure: c) }
        if shop.closure?.now != true, let p = shop.closurePart { PartClosureBox(closure: p) }
    }
}

/// "26 ธ.ค. งดร้านส่ง 13:00–15:00"
struct PartClosureBox: View {
    let closure: PartClosure
    private var what: String {
        let time = closure.at.flatMap { $0.count == 2 ? "\(ShopTime.fmt($0[0]))–\(ShopTime.fmt($0[1]))" : nil }
        guard let only = closure.only else { return "ร้านหยุด \(time ?? "")" }
        let names = [("pickup", "รับที่ร้าน"), ("delivery", "ร้านส่ง"), ("dinein", "กินที่ร้าน")].filter { only.contains($0.0) }.map(\.1).joined(separator: ", ")
        return ["งด\(names)", time ?? "ทั้งวัน"].joined(separator: " ")
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text("\(closure.now ? "ตอนนี้" : ShopTime.closureText(closure.from, closure.to)) \(what)").font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.warn)
            if let n = closure.note, !n.isEmpty { Text(n).font(.kFootnote).foregroundStyle(Theme.ink) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .background(Theme.warnBg, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }
}

struct ClosureBox: View {
    let closure: ClosureNotice
    var body: some View {
        let c = closure
        let parts = [
            c.now && c.from != c.to ? "หยุด \(ShopTime.closureText(c.from, c.to))" : nil,
            (c.note ?? "").isEmpty ? nil : c.note,
            c.reopen.isEmpty ? nil : "เปิดอีกครั้ง \(ShopTime.closureText(c.reopen, c.reopen))",
        ].compactMap { $0 }
        VStack(alignment: .leading, spacing: 2) {
            Text(c.now ? "วันนี้ร้านหยุด" : "ร้านจะหยุด \(ShopTime.closureText(c.from, c.to))").font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.warn)
            if !parts.isEmpty { Text(parts.joined(separator: " · ")).font(.kFootnote).foregroundStyle(Theme.ink) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .background(Theme.warnBg, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }
}

/// ตารางเวลาเปิดร้าน จันทร์ → อาทิตย์
struct HoursTable: View {
    let hours: Hours
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("เวลาเปิดร้าน").font(.kHeadline)
            ForEach([1, 2, 3, 4, 5, 6, 0], id: \.self) { d in
                let txt = d < hours.days.count ? ShopTime.slots(hours.days[d]) : ""
                HStack {
                    Text(ShopTime.dayTH[d])
                    Spacer()
                    Text(txt.isEmpty ? "หยุด" : txt).foregroundStyle(txt.isEmpty ? Theme.muted : Theme.ink)
                }
                .font(.kSubheadline)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .card()
    }
}

struct StarsView: View {
    let value: Double
    var body: some View {
        HStack(spacing: 1) {
            ForEach(1...5, id: \.self) { i in
                Image(systemName: Double(i) <= value.rounded() ? "star.fill" : "star").font(.caption).foregroundStyle(Color(hex: 0xF59E0B))
            }
        }
        .accessibilityLabel("\(Int(value.rounded())) ดาว")
    }
}

/// แจ้งรีวิวหรือคำตอบของร้านที่ไม่เหมาะสม (POST /reviews/:id/report · ต้องเข้าสู่ระบบ)
struct ReviewReport: View {
    let id: String
    let hasReply: Bool
    @EnvironmentObject private var session: Session
    @State private var part: String?
    @State private var choosing = false
    @State private var asking = false
    @State private var login = false
    @State private var note: String?
    static let reasons = ["ข้อความหยาบคายหรือคุกคาม", "สแปมหรือโฆษณา", "มีข้อมูลส่วนตัว", "อื่น ๆ"]

    var body: some View {
        Group {
            if let note { Text(note).font(.kFootnote).foregroundStyle(Theme.muted).frame(minHeight: 44) } else {
                Button("แจ้งรีวิวนี้") {
                    if !session.isLoggedIn { login = true } else if hasReply { choosing = true } else { ask("review") }
                }
                .buttonStyle(.plain).font(.kFootnote).foregroundStyle(Theme.muted)
                .frame(minHeight: 44).contentShape(Rectangle())
            }
        }
        .confirm("แจ้งข้อความไหน", isPresented: $choosing) {
            Button("รีวิวของลูกค้า") { ask("review") }
            Button("คำตอบของร้าน") { ask("reply") }
            Button("ยกเลิก", role: .cancel) {}
        }
        .confirm("แจ้งเพราะอะไร", isPresented: $asking) {
            ForEach(Self.reasons, id: \.self) { r in Button(r) { send(r) } }
            Button("ยกเลิก", role: .cancel) {}
        } message: { Text("ทีมงานตรวจก่อนซ่อน คนที่เขียนไม่รู้ว่าใครแจ้ง") }
        .sheet(isPresented: $login) { LoginView() }
    }

    private func ask(_ p: String) {
        part = p
        // รอแผ่นแรกปิดก่อน ไม่งั้นแผ่นที่สองไม่ขึ้น
        Task {
            try? await Task.sleep(nanoseconds: 350_000_000)
            asking = true
        }
    }

    private func send(_ reason: String) {
        Task {
            do {
                let _: EmptyResponse = try await APIClient.shared.post("/reviews/\(id)/report", json: ["reason": reason, "part": part ?? "review"])
                note = "ส่งแล้ว ทีมงานจะตรวจ"
            } catch { note = error.localizedDescription }
        }
    }
}

/// รีวิวของร้าน + คำตอบจากร้าน
struct ReviewsSection: View {
    let shopId: String
    let count: Int
    @State private var list: [Review]?
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("รีวิว (\(count))").font(.kHeadline)
            if let list {
                ForEach(Array(list.enumerated()), id: \.offset) { i, r in
                    VStack(alignment: .leading, spacing: 4) {
                        HStack {
                            StarsView(value: Double(r.rating))
                            Spacer()
                            Text("\(r.name) · \(Self.day(r.createdAt))").font(.kFootnote).foregroundStyle(Theme.muted)
                        }
                        ReviewTagLine(tags: r.tags)
                        if let b = r.body, !b.isEmpty { Text(b) }
                        if let reply = r.reply, !reply.isEmpty {
                            Text("ร้านตอบ: \(reply)").font(.kFootnote)
                                .padding(.horizontal, 10).padding(.vertical, 6)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 8))
                        }
                        if let reply = r.teamReply, !reply.isEmpty {
                            Text("ทีมงานกินแถวนี้ตอบ: \(reply)").font(.kFootnote)
                                .padding(.horizontal, 10).padding(.vertical, 6)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 8))
                        }
                        if let id = r.id { ReviewReport(id: id, hasReply: !(r.reply ?? "").isEmpty) }
                    }
                    if i < list.count - 1 { Divider() }
                }
            } else {
                ProgressView().frame(maxWidth: .infinity)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .card()
        .task(id: shopId) {
            list = (try? await APIClient.shared.get("/shops/\(shopId)/reviews", as: ReviewsResponse.self).reviews) ?? []
        }
    }

    private static func day(_ sec: Int) -> String {
        let f = DateFormatter()
        f.locale = ShopTime.th
        f.dateFormat = "d MMM"
        return f.string(from: Date(timeIntervalSince1970: TimeInterval(sec)))
    }
}

/// สั่งอีกครั้ง (หน้าแรก): ออเดอร์ล่าสุดที่สำเร็จ ร้านละ 1 · กดแล้วใส่เมนูเดิมลงตะกร้าแล้วไปหน้ายืนยัน
struct OrderAgainRow: View {
    let list: [AgainOrder]
    /// จอกว้าง: เรียงลงมาในช่องขวา
    var column = false
    @EnvironmentObject private var cart: CartStore
    @State private var busy: String?
    @State private var goShop: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("สั่งอีกครั้ง").font(.kTitle3)
            if column {
                ForEach(list.prefix(4)) { o in card(o) }
            } else {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 10) {
                        ForEach(list) { o in card(o) }
                    }
                }
                // การ์ดเลื่อนไปถึงขอบจอ ไม่ถูกตัดที่ขอบของกอง
                .scrollClipDisabled()
            }
        }
        .opensCheckout($goShop)
    }

    private func card(_ o: AgainOrder) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(o.shop.name).font(.kSubheadline.weight(.semibold)).lineLimit(1)
            Text(o.items.map { "\($0.name) ×\($0.qty)" }.joined(separator: " · ") + " · " + baht(o.total))
                .font(.kFootnote).foregroundStyle(Theme.muted).lineLimit(2)
            Text(o.shop.isOpen ? Queue.text(o.shop.queueCount) : "ปิดอยู่")
                .font(.kCaption).foregroundStyle(o.shop.isOpen ? Theme.ok : Theme.muted)
            Spacer(minLength: 0)
            Button(busy == o.id ? "กำลังใส่ตะกร้า…" : "สั่งเหมือนเดิม") {
                busy = o.id
                Task {
                    // ราคาและตัวเลือกเดิมมาจากรายละเอียดออเดอร์ · เมนูที่หมดหน้ายืนยันจะแจ้งตอนคิดราคา
                    if let d = try? await APIClient.shared.get("/orders/\(o.id)", as: OrderDetail.self) {
                        ReorderBlock.fill(cart, d)
                        goShop = d.shop.id
                    }
                    busy = nil
                }
            }
            .font(.kSubheadline.weight(.semibold))
            .disabled(!o.shop.isOpen || busy != nil)
        }
        .padding(12)
        .frame(maxWidth: column ? .infinity : nil, alignment: .topLeading)
        .frame(width: column ? nil : 220, height: 150, alignment: .topLeading)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
    }
}
