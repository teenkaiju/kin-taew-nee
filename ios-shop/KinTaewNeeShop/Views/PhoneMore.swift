import SwiftUI

// เพิ่มเติม ตั้งค่า รายงาน คืนเงิน รีวิว พนักงาน บัญชี บนมือถือ
// แบบ: MS-More MS-Setup MS-Report MS-Refund MS-Reviews MS-Staff SR-JobsMe

struct PhoneMore: View {
    @ObservedObject var desk: MoreDesk
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var store: ShopStore

    var body: some View {
        VStack(spacing: 0) {
            PhoneTitle("เพิ่มเติม")
            TimelineView(.periodic(from: .now, by: 30)) { ctx in
                PhoneScroll(refresh: load) { rows(Int(ctx.date.timeIntervalSince1970)) }
            }
        }
        .phoneRoot()
        .task { await load() }
        .onAppear { Task { await load() } }
        .onChange(of: store.refundsPending) { _, _ in Task { await desk.load() } }
    }

    private func load() async {
        async let a: () = session.refreshUnread()
        async let b: () = store.loadBadges()
        await desk.load()
        _ = await (a, b)
    }

    @ViewBuilder
    private func rows(_ now: Int) -> some View {
        if !desk.refunds.isEmpty || !desk.problems.isEmpty { duty(now) }
        PhoneGroup {
            row(.report, "chart.bar", "รายงานยอดขาย", store.stats.map { baht($0.salesToday ?? 0) })
            PhoneLine()
            row(.promos, "tag", "ส่งเสริมการขาย", desk.promos.map { "ใช้อยู่ \($0)" })
            PhoneLine()
            row(.codes, "ticket", "โค้ดส่วนลด", desk.codes.map { "ใช้อยู่ \($0)" })
            PhoneLine()
            row(.tokens, "megaphone", "Token และโฆษณา", desk.tokens.map { "เหลือ \(num($0))" })
            PhoneLine()
            row(.payback, "building.columns", "ยอดโอนคืนจากแอป", "รอบ 11:00")
        }
        PhoneGroup {
            row(.reviews, "star", "รีวิว", desk.rating.map { String(format: "%.1f", $0) })
            PhoneLine()
            row(.staff, "person.2", "พนักงาน", desk.staff.map { "\($0) คน" })
            PhoneLine()
            row(.settings, "slider.horizontal.3", "ตั้งค่าร้าน")
            PhoneLine()
            row(.holidays, "calendar", "วันหยุดร้าน")
            PhoneLine()
            row(.tables, "qrcode", "พิมพ์ QR โต๊ะ")
            PhoneLine()
            row(.poster, "doc.richtext", "โปสเตอร์และ QR ร้าน")
        }
        PhoneGroup {
            row(.ready, "speaker.wave.2", "เช็กก่อนเปิดร้าน")
            PhoneLine()
            row(.practice, "list.clipboard", "ซ้อมรับออเดอร์")
        }
        PhoneGroup {
            row(.refunds, "arrow.uturn.backward", "คืนเงินลูกค้าทั้งหมด")
            PhoneLine()
            row(.problems, "exclamationmark.triangle", "ลูกค้าแจ้งปัญหา")
            PhoneLine()
            row(.blocked, "hand.raised", "ลูกค้าที่บล็อก")
            PhoneLine()
            row(.support, "questionmark.circle", "แชทกับแอดมิน", store.supportUnread > 0 ? "\(store.supportUnread) ใหม่" : nil, hot: store.supportUnread > 0)
            PhoneLine()
            row(.account, "person", "บัญชี เสียง และหน้าจอ")
        }
    }

    private func row(_ route: Route, _ icon: String, _ title: String, _ value: String? = nil, hot: Bool = false) -> some View {
        NavigationLink(value: route) { PhoneRow(icon: icon, title: title, value: value, hot: hot, chevron: value == nil) }
    }

    /// เรื่องที่มีกำหนดเวลา ขึ้นก่อนทุกอย่าง
    private func duty(_ now: Int) -> some View {
        VStack(spacing: 0) {
            ForEach(desk.refunds) { r in
                dutyRow(.refund(r.id), "arrow.uturn.backward", "โอนคืน \(baht(r.amount)) #\(r.code)", r.deadlineAt.map { "เหลือเวลา \(timeLeft($0, now))" } ?? "")
                if r.id != desk.refunds.last?.id || !desk.problems.isEmpty { Rectangle().fill(.white.opacity(0.14)).frame(height: 1) }
            }
            if let p = desk.problems.first {
                dutyRow(.problems, "exclamationmark.triangle", desk.problems.count == 1 ? "ลูกค้าแจ้งปัญหา #\(p.code)" : "ลูกค้าแจ้งปัญหา \(desk.problems.count) เรื่อง", "ตอบใน \(timeLeft(p.createdAt + 86400, now)) ก่อนทีมงานรับเรื่อง")
            }
        }
        .padding(.horizontal, 16)
        .background(Theme.shop, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .buttonStyle(RowButtonStyle())
    }

    private func dutyRow(_ route: Route, _ icon: String, _ title: String, _ sub: String) -> some View {
        NavigationLink(value: route) {
            HStack(spacing: 14) {
                Image(systemName: icon).font(.system(size: 18, weight: .semibold)).frame(width: 24)
                VStack(alignment: .leading, spacing: 0) {
                    Text(title).font(.b(16, .bold)).multilineTextAlignment(.leading)
                    if !sub.isEmpty { Text(sub).font(.b(14)).opacity(0.85).multilineTextAlignment(.leading) }
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(.system(size: 13, weight: .semibold)).opacity(0.7)
            }
            .foregroundStyle(.white)
            .frame(minHeight: 66)
            .contentShape(Rectangle())
        }
    }
}

// MARK: - บัญชี (พนักงาน = แท็บบัญชี · เจ้าของ = แถวในเพิ่มเติม)

struct PhoneMe: View {
    /// เป็นหน้าแรกของแท็บ
    var root = false
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var store: ShopStore
    @AppStorage(Chime.key) private var sound = true
    @AppStorage("ktn.shop.awake") private var awake = true
    @State private var leaving = false
    @State private var leavingApp = false

    var body: some View {
        if root {
            VStack(spacing: 0) {
                PhoneTitle("บัญชี")
                page
            }
            .phoneRoot()
        } else { page.phonePage("บัญชีและเสียง") }
    }

    private var name: String { [session.user?.nickname, session.user?.name].compactMap { $0 }.first { !$0.isEmpty } ?? "ผู้ใช้" }

    private var page: some View {
        PhoneScroll(refresh: { await session.refreshUnread() }) {
            PhoneCard {
                HStack(spacing: 14) {
                    Initial(name: name, size: 56)
                    VStack(alignment: .leading, spacing: 0) {
                        Text(name).font(.b(20, .bold))
                        Text("\(store.role.title) \(store.shop?.name ?? "")").font(.b(14)).foregroundStyle(Theme.muted)
                        if let e = session.user?.email { Text(e).font(.b(13)).foregroundStyle(Theme.muted).lineLimit(1).truncationMode(.middle).privacySensitive() }
                    }
                }
                .accessibilityElement(children: .combine)
            }
            if store.role == .front || store.role == .delivery { DutyCard() }
            PhoneHead("แอป")
            PhoneGroup {
                PhoneSwitch(icon: "speaker.wave.2", title: "เสียงเตือน", sub: store.role == .delivery ? "งานใหม่ แชทใหม่ และเสียงสั้นตอนกดปุ่ม ต้องเปิดแอปอยู่" : "ออเดอร์ใหม่ ออเดอร์รอนาน แชทใหม่ และเสียงสั้นตอนกดปุ่ม ต้องเปิดแอปอยู่", on: $sound)
                PhoneLine()
                Button { Chime.shared.play(.newOrder, force: true) } label: { PhoneRow(icon: "play.circle", title: "ลองฟังเสียง", chevron: false) }
                PhoneLine()
                PhoneSwitch(icon: "sun.max", title: "ไม่ให้หน้าจอดับ", sub: "ตอนเปิดหน้าออเดอร์ค้างไว้", on: $awake)
            }
            PhoneGroup {
                if !store.isOwner {
                    Button { leaving = true } label: { PhoneRow(icon: "person.badge.minus", title: "ออกจากร้านนี้") }
                    PhoneLine()
                }
                Button { leavingApp = true } label: { PhoneRow(icon: "rectangle.portrait.and.arrow.right", title: "ออกจากระบบ") }
                PhoneLine()
                NavigationLink(value: Route.deleteAccount) { PhoneRow(icon: "trash", title: "ลบบัญชี", ink: Theme.bad) }
            }
            VStack(alignment: .leading, spacing: 8) {
                TermsLinks()
                Text("เวอร์ชัน \(Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "-")").font(.b(12)).foregroundStyle(Theme.muted)
            }
            .padding(.horizontal, 4)
        }
        .confirm("ออกจากร้าน \(store.shop?.name ?? "")?", isPresented: $leaving) {
            Button("ออกจากร้าน", role: .destructive) { leave() }
            Button("อยู่ต่อ", role: .cancel) {}
        } message: { Text("ต้องขอรหัสเชิญใหม่จากเจ้าของร้านถ้าจะกลับมา") }
        .confirm("ออกจากระบบ?", isPresented: $leavingApp) {
            Button("ออกจากระบบ", role: .destructive) { Task { await session.logout() } }
            Button("ยกเลิก", role: .cancel) {}
        } message: { Text("ออเดอร์ใหม่จะไม่เตือนในเครื่องนี้จนกว่าจะเข้าใหม่") }
    }

    private func leave() {
        Task {
            do {
                try await APIClient.shared.run("POST", "/staff/leave")
                store.reset()
                await session.reload()
                await store.load()
            } catch { Toast.show(error) }
        }
    }
}

// MARK: - ตั้งค่าร้าน

/// เรื่องที่เปลี่ยนบ่อยเป็นสวิตช์ ที่เหลือเปิดหน้าข้อมูลร้านเต็ม
struct PhoneSetup: View {
    @EnvironmentObject private var store: ShopStore
    @AppStorage(Chime.key) private var sound = true
    @State private var saving: String?

    var body: some View {
        TimelineView(.periodic(from: .now, by: 30)) { ctx in
            PhoneScroll(refresh: { await store.load() }) {
                if let s = store.shop { rows(s, Int(ctx.date.timeIntervalSince1970)) }
            }
        }
        .phonePage("ตั้งค่าร้าน")
    }

    @ViewBuilder
    private func rows(_ s: MyShop, _ now: Int) -> some View {
        let extra = s.extraMinutes(now), paused = s.deliveryPaused(now)
        PhoneHead("ตอนนี้")
        PhoneGroup {
            PhoneSwitch(icon: "clock", title: extra > 0 ? "ร้านยุ่ง บวกเวลา \(extra) นาที" : "ร้านยุ่ง บวกเวลา 10 นาที", sub: extra > 0 ? "ถึง \(BKK.time(s.busyUntil ?? now))" : "ลูกค้าเห็นเวลารอนานขึ้น 1 ชม.", on: flag("extra", extra > 0) { on in
                await busy(on ? ["action": "extra", "minutes": 10] : ["action": "clear"], keep: !on && paused ? ["action": "pause_delivery", "minutes": minutes(s.deliveryPauseUntil, now)] : nil)
            }, busy: saving != nil || !s.isOpen)
            if s.acceptDelivery {
                PhoneLine()
                PhoneSwitch(icon: "bicycle", title: paused ? "พักส่งอยู่" : "พักส่ง 15 นาที", sub: paused ? "ถึง \(BKK.time(s.deliveryPauseUntil ?? now))" : "รับที่ร้านและกินที่ร้านยังได้", on: flag("pause", paused) { on in
                    await busy(on ? ["action": "pause_delivery", "minutes": 15] : ["action": "clear"], keep: !on && extra > 0 ? ["action": "extra", "minutes": extra] : nil)
                }, busy: saving != nil || !s.isOpen)
            }
        }
        PhoneHead("วิธีรับ")
        PhoneGroup {
            method(s, "accept_pickup", "bag", "รับที่ร้าน", nil, s.acceptPickup)
            PhoneLine()
            method(s, "accept_delivery", "bicycle", "ร้านส่ง", fee(s), s.acceptDelivery)
            PhoneLine()
            method(s, "accept_dinein", "fork.knife", "กินที่ร้าน", nil, s.acceptDinein)
        }
        PhoneHead("ร้าน")
        PhoneGroup {
            form(.info, "storefront", "ชื่อ รูป เบอร์ ตำแหน่ง")
            PhoneLine()
            form(.hours, "calendar", hours(s))
            PhoneLine()
            form(.methods, "bicycle", fee(s) ?? "ยังไม่ได้ตั้งค่าส่ง")
            PhoneLine()
            form(.pay, "building.columns", [s.promptpayId.map { "ลงท้าย \($0.suffix(4))" }, s.promptpayName].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " "))
            PhoneLine()
            PhoneSwitch(icon: "speaker.wave.2", title: "เสียงออเดอร์ใหม่", sub: "ตอนเปิดแอปอยู่ ดังซ้ำจนกดรับหรือดูทีหลัง", on: $sound)
        }
    }

    private func form(_ section: ShopSection, _ icon: String, _ sub: String) -> some View {
        NavigationLink(value: Route.phone(.shopForm(section))) { PhoneRow(icon: icon, title: section.title, sub: sub.isEmpty ? "ยังไม่ได้ตั้ง" : sub) }
    }

    private func method(_ s: MyShop, _ key: String, _ icon: String, _ title: String, _ sub: String?, _ now: Bool) -> some View {
        PhoneSwitch(icon: icon, title: title, sub: sub, on: flag(key, now) { on in
            if !on, [s.acceptPickup, s.acceptDelivery, s.acceptDinein].filter({ $0 }).count == 1 {
                Toast.show("ต้องเปิดวิธีรับอย่างน้อย 1 แบบ")
                return
            }
            do {
                try await store.patch([key: on])
                Haptic.success()
            } catch { Toast.show(error) }
        }, busy: saving != nil)
    }

    private func flag(_ key: String, _ now: Bool, _ set: @escaping (Bool) async -> Void) -> Binding<Bool> {
        Binding(get: { now }, set: { on in
            saving = key
            Task {
                await set(on)
                saving = nil
            }
        })
    }

    /// หลังบ้านมีแต่คำสั่งกลับปกติทั้งสองอย่างพร้อมกัน: ปิดอย่างเดียวแล้วตั้งอีกอย่างคืน
    private func busy(_ json: [String: Any?], keep: [String: Any?]?) async {
        await store.busy(json)
        if let keep { await store.busy(keep) }
    }

    private func minutes(_ until: Int?, _ now: Int) -> Int { ((until ?? now) - now) / 60 > 15 ? 30 : 15 }

    private func fee(_ s: MyShop) -> String? {
        s.deliveryConfig?.feeTiers.first.map { "ใน \(short($0.upToKm)) กม. ค่าส่ง \(baht($0.fee))" }
    }

    private func hours(_ s: MyShop) -> String {
        guard let h = s.hours, h.auto else { return "เปิดปิดเอง" }
        let days = h.days.map { $0.map { $0.count == 2 ? "\(hhmm($0[0])) ถึง \(hhmm($0[1] % 1440))" : "" }.joined(separator: ", ") }
        if let first = days.first, !first.isEmpty, days.allSatisfy({ $0 == first }) { return "ทุกวัน \(first)" }
        let today = days.indices.contains(BKK.clock(nowSec).day) ? days[BKK.clock(nowSec).day] : ""
        return "วันนี้ " + (today.isEmpty ? "หยุด" : today)
    }
}

// MARK: - รายงาน

struct PhoneReport: View {
    @StateObject private var report = Loader<ReportResponse>("/shop/report")
    @State private var period = "today"
    @State private var list = "day"

    private struct Day: Identifiable { let id: String; let orders: Int; let revenue: Int }

    var body: some View {
        PhoneScroll(refresh: { await report.load() }) {
            if let r = report.data { content(r) } else { LoadingOrError(error: report.error) { await report.load() } }
        }
        .phonePage("รายงานยอดขาย")
        .task { await report.load() }
    }

    private func days(_ r: ReportResponse) -> [Day] {
        let hit = Dictionary(r.days.map { ($0.d, $0) }, uniquingKeysWith: { a, _ in a })
        return (0..<30).reversed().map { i in
            let d = BKK.addDays(r.today, -i)
            return Day(id: d, orders: hit[d]?.orders ?? 0, revenue: hit[d]?.revenue ?? 0)
        }
    }

    @ViewBuilder
    private func content(_ r: ReportResponse) -> some View {
        let all = days(r)
        let week = Array(all.suffix(7))
        let month = r.months.first { $0.m == r.month }
        let picked = period == "today" ? Array(all.suffix(1)) : week
        let revenue = period == "month" ? (month?.revenue ?? 0) : picked.reduce(0) { $0 + $1.revenue }
        let orders = period == "month" ? (month?.orders ?? 0) : picked.reduce(0) { $0 + $1.orders }
        PhoneSegs(options: [("today", "วันนี้"), ("week", "7 วัน"), ("month", "เดือนนี้")], value: $period)
        PhoneCard(spacing: 0) {
            Text(period == "today" ? "ยอดขายวันนี้" : period == "week" ? "ยอดขาย 7 วัน" : "ยอดขายเดือนนี้").font(.b(14)).foregroundStyle(Theme.muted)
            HStack {
                Text(baht(revenue)).font(.b(38, .bold)).lineLimit(1).minimumScaleFactor(0.5).contentTransition(.numericText(value: Double(revenue))).animation(Motion.number, value: revenue)
                Spacer(minLength: 8)
                if period == "today", all.count > 1 { compare(all[all.count - 1].revenue, all[all.count - 2].revenue) }
            }
            if period == "today", r.hoursToday != nil {
                if r.hours.isEmpty {
                    Text("วันนี้ยังไม่มีออเดอร์สำเร็จ").font(.b(15)).foregroundStyle(Theme.muted).padding(.top, 14)
                } else {
                    HourBars(hours: r.hours).padding(.top, 14)
                    Text("ยอดรายชั่วโมง นับเฉพาะออเดอร์สำเร็จ").font(.b(13)).foregroundStyle(Theme.muted).padding(.top, 8)
                }
            } else {
                bars(week, r.today).padding(.top, 14)
                Text("ยอดรายวัน 7 วันล่าสุด นับเฉพาะออเดอร์สำเร็จ").font(.b(13)).foregroundStyle(Theme.muted).padding(.top, 8)
            }
        }
        HStack(spacing: 10) {
            tile("ออเดอร์", num(orders))
            tile("เฉลี่ยต่อใบ", orders > 0 ? baht(Int((Double(revenue) / Double(orders) / 100).rounded()) * 100) : "–")
            if period == "today", let n = r.rejectedToday { tile("ยกเลิก", num(n)) } else { tile("ยกเลิกเดือนนี้", num(r.rejectedThisMonth)) }
        }
        let today = period == "today" ? r.topToday : nil
        PhoneCard {
            Text(today != nil ? "ขายดีวันนี้" : "ขายดีเดือนนี้").font(.b(16, .bold))
            if (today ?? r.topItems).isEmpty { Text(today != nil ? "วันนี้ยังไม่มีออเดอร์สำเร็จ" : "ยังไม่มีข้อมูล").font(.b(15)).foregroundStyle(Theme.muted) }
            ForEach(Array((today ?? r.topItems).enumerated()), id: \.offset) { i, t in
                HStack(spacing: 12) {
                    Text("\(i + 1)").font(.b(15)).foregroundStyle(Theme.muted).frame(minWidth: 14)
                    Text(t.name).font(.b(15, .medium))
                    Spacer(minLength: 0)
                    Text("\(num(t.qty)) จาน").font(.b(15, .bold)).fixedSize()
                }
                .accessibilityElement(children: .combine)
            }
        }
        if !r.methods.isEmpty {
            PhoneCard {
                Text("วิธีรับเดือนนี้").font(.b(16, .bold))
                ForEach(r.methods, id: \.method) { m in line(Labels.method(m.method), "\(num(m.orders)) ออเดอร์") }
            }
        }
        PhoneCard {
            Text(list == "day" ? "30 วันล่าสุด" : "รายเดือน").font(.b(16, .bold))
            PhoneSegs(options: [("day", "รายวัน"), ("month", "รายเดือน")], value: $list)
            let rows = (list == "day" ? all : r.months.map { Day(id: $0.m, orders: $0.orders, revenue: $0.revenue) }.sorted { $0.id < $1.id }).reversed().filter { $0.orders > 0 }
            if rows.isEmpty { Text("ยังไม่มีออเดอร์สำเร็จ").font(.b(15)).foregroundStyle(Theme.muted) }
            ForEach(rows) { d in line(label(d.id), "\(num(d.orders)) ออเดอร์ \(baht(d.revenue))") }
        }
    }

    @ViewBuilder
    private func compare(_ now: Int, _ before: Int) -> some View {
        if before > 0, now != before {
            let pct = Int((Double(abs(now - before)) / Double(before) * 100).rounded())
            Pill(text: now > before ? "มากกว่าเมื่อวาน \(pct)%" : "น้อยกว่าเมื่อวาน \(pct)%", tone: now > before ? .ok : .gray).fixedSize()
        }
    }

    private func bars(_ week: [Day], _ today: String) -> some View {
        let top = max(1, week.map(\.revenue).max() ?? 1)
        return HStack(alignment: .bottom, spacing: 7) {
            ForEach(week) { d in
                VStack(spacing: 4) {
                    Text(d.revenue > 0 ? num(d.revenue / 100) : " ").font(.b(12, .bold)).lineLimit(1).minimumScaleFactor(0.6).foregroundStyle(d.id == today ? Theme.ink : Theme.muted)
                    UnevenRoundedRectangle(topLeadingRadius: 6, bottomLeadingRadius: 3, bottomTrailingRadius: 3, topTrailingRadius: 6)
                        .fill(d.id == today ? Theme.brand : Color(hex: 0xF2C9B5))
                        .frame(height: max(4, 106 * CGFloat(d.revenue) / CGFloat(top)))
                    Text(BKK.date(d.id).map { dayShort[BKK.clock(Int($0.timeIntervalSince1970)).day] } ?? "").font(.b(12)).foregroundStyle(Theme.muted)
                }
                .frame(maxWidth: .infinity)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(label(d.id)) \(baht(d.revenue)) \(d.orders) ออเดอร์")
            }
        }
        .frame(height: 150, alignment: .bottom)
    }

    private func tile(_ k: String, _ v: String) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(k).font(.b(13)).foregroundStyle(Theme.muted).lineLimit(1).minimumScaleFactor(0.7)
            Text(v).font(.b(21, .bold)).lineLimit(1).minimumScaleFactor(0.6).contentTransition(.numericText()).animation(Motion.number, value: v)
        }
        .padding(.horizontal, 14).padding(.vertical, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    private func line(_ k: String, _ v: String) -> some View {
        HStack {
            Text(k).font(.b(15, .medium))
            Spacer(minLength: 8)
            Text(v).font(.b(15, .semibold)).multilineTextAlignment(.trailing)
        }
        .accessibilityElement(children: .combine)
    }

    private func label(_ d: String) -> String {
        guard let date = BKK.date(d.count == 7 ? d + "-01" : d) else { return d }
        return BKK.text(Int(date.timeIntervalSince1970), d.count == 7 ? "MMM yyyy" : "d MMM")
    }
}

/// ยอดวันนี้รายชั่วโมง: เน้นชั่วโมงที่ขายได้มากสุดพร้อมตัวเลข
struct HourBars: View {
    let hours: [ReportResponse.Hour]
    var body: some View {
        let top = hours.map(\.revenue).max() ?? 0
        HStack(alignment: .bottom, spacing: hours.count > 9 ? 4 : 7) {
            ForEach(hours) { h in
                let best = h.revenue == top && top > 0
                VStack(spacing: 4) {
                    Text(best ? num(h.revenue / 100) : " ").font(.b(12, .bold)).lineLimit(1).fixedSize()
                    UnevenRoundedRectangle(topLeadingRadius: 6, bottomLeadingRadius: 3, bottomTrailingRadius: 3, topTrailingRadius: 6)
                        .fill(best ? Theme.brand : Color(hex: 0xF2C9B5))
                        .frame(height: max(4, 106 * CGFloat(h.revenue) / CGFloat(max(1, top))))
                    Text("\(h.h)").font(.b(12)).lineLimit(1).minimumScaleFactor(0.6).foregroundStyle(Theme.muted)
                }
                .frame(minWidth: 0, maxWidth: .infinity)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(h.h) นาฬิกา \(baht(h.revenue)) \(h.orders) ออเดอร์")
            }
        }
        .frame(height: 150, alignment: .bottom)
    }
}

// MARK: - คืนเงิน

struct PhoneRefund: View {
    let id: String
    @StateObject private var refunds = Loader<RefundsResponse>("/shop/refunds")
    @EnvironmentObject private var store: ShopStore
    @EnvironmentObject private var router: Router
    @State private var step = ActButton.Step.idle
    @State private var full = false

    private var refund: ShopRefund? { refunds.data?.refunds.first { $0.id == id } }

    var body: some View {
        let r = refund
        let o = r.flatMap { r in store.orders?.first { $0.id == r.orderId } }
        PhoneScroll(refresh: { await refunds.load() }) {
            if let r {
                head(r, o)
                state(r)
                story(r, o)
                Button { router.openChat(r.orderId) } label: { Label("แชทกับลูกค้า", systemImage: "bubble.left") }.buttonStyle(PhoneButtonStyle(look: .line, height: 50, size: 15, radius: 25))
                ErrorBanner(message: refunds.error)
            } else if refunds.data != nil {
                PintoEmpty(title: "รายการนี้จบแล้ว")
            } else { LoadingOrError(error: refunds.error) { await refunds.load() } }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if let r, r.status == "awaiting_transfer" {
                PhoneFoot {
                    PickImageButton { await send(r, $0) } label: {
                        ActLabel(title: "แนบสลิปโอนคืน", icon: "paperclip", step: step).font(.b(17, .semibold)).foregroundStyle(.white)
                            .frame(maxWidth: .infinity, minHeight: 54).background(Theme.brand, in: RoundedRectangle(cornerRadius: 27, style: .continuous))
                    }
                    .buttonStyle(RowButtonStyle())
                    .disabled(step != .idle)
                }
            }
        }
        .phonePage("คืนเงิน", sub: r.map { "#\($0.code) \(o?.customer ?? "")" })
        .task {
            if store.orders == nil { await store.loadOrders() }
            await refunds.load()
        }
    }

    private func head(_ r: ShopRefund, _ o: ShopOrder?) -> some View {
        PhoneCard(spacing: 12) {
            HStack(alignment: .bottom) {
                VStack(alignment: .leading, spacing: 0) {
                    Text("โอนคืนให้\(o?.customer ?? "ลูกค้า")").font(.b(15)).foregroundStyle(Theme.muted)
                    Text(baht(r.amount)).font(.b(46, .bold)).lineLimit(1).minimumScaleFactor(0.5)
                }
                Spacer(minLength: 8)
                if r.status == "awaiting_transfer", r.deadlineAt != nil {
                    VStack(alignment: .trailing, spacing: 0) {
                        Text("เหลือเวลา").font(.b(14)).foregroundStyle(Theme.muted)
                        TimelineView(.periodic(from: .now, by: 30)) { ctx in Text(timeLeft(r.deadlineAt, Int(ctx.date.timeIntervalSince1970))).font(.b(18, .bold)).foregroundStyle(Theme.brandDark) }
                    }
                    .padding(.bottom, 8)
                    .accessibilityElement(children: .combine)
                }
            }
            if let no = r.accountNo, r.status == "awaiting_transfer" {
                PhoneLine()
                HStack(spacing: 12) {
                    Button { full.toggle() } label: {
                        HStack(spacing: 12) {
                            Image(systemName: "building.columns").font(.system(size: 17, weight: .medium))
                            VStack(alignment: .leading, spacing: 0) {
                                Text((r.channel == "bank" ? "บัญชี \(r.bank ?? "")" : "พร้อมเพย์") + (full ? " \(no)" : "ลงท้าย \(no.suffix(4))")).font(.b(16, .bold)).multilineTextAlignment(.leading)
                                Text(r.accountName ?? "").font(.b(14)).foregroundStyle(Theme.muted)
                            }
                        }
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(RowButtonStyle())
                    .accessibilityHint(full ? "แตะเพื่อซ่อนเลข" : "แตะเพื่อดูเลขเต็ม")
                    .privacySensitive()
                    Spacer(minLength: 0)
                    CopyButton(text: no, dark: false)
                }
            }
        }
    }

    @ViewBuilder
    private func state(_ r: ShopRefund) -> some View {
        switch r.status {
        case "awaiting_transfer": Text("โอนในแอปธนาคารก่อน แล้วแนบสลิปที่ปุ่มล่าง ระบบลบเลขบัญชีเมื่อลูกค้ายืนยัน").font(.b(14)).foregroundStyle(Theme.muted).padding(.horizontal, 4)
        case "awaiting_info": NoteBox(text: "รอลูกค้าส่งบัญชีรับเงินคืน ได้แล้วจะขึ้นให้โอนที่นี่", tone: .warn)
        case "sent": NoteBox(text: "ส่งสลิปแล้ว รอลูกค้ายืนยันว่าได้รับเงิน" + r.bankNote, tone: .warn)
        case "done": NoteBox(text: "คืนเงินแล้ว ลูกค้ายืนยันแล้ว", tone: .ok)
        default:
            NoteBox(text: "ลูกค้าแจ้งว่ายังไม่ได้รับเงิน แอดมินกำลังตรวจ", tone: .bad)
            DisputeCard(refund: r)
        }
    }

    /// ที่เกิดขึ้น: ใส่เวลาเฉพาะที่ระบบเก็บไว้
    private func story(_ r: ShopRefund, _ o: ShopOrder?) -> some View {
        let who = o?.customer ?? "ลูกค้า"
        var rows: [(String, String, Bool)] = []
        if let o { rows.append(("\(who)สั่งและจ่ายแล้ว", BKK.time(o.paidAt ?? o.slipUploadedAt ?? o.createdAt), false)) }
        rows.append(("ร้านยกเลิก" + (r.reason.map { " \($0)" } ?? ""), o?.status == "rejected" ? o?.updatedAt.map(BKK.time) ?? "" : "", false))
        switch r.status {
        case "awaiting_info": rows.append(("รอ\(who)ส่งบัญชี", "ตอนนี้", true))
        case "awaiting_transfer": rows += [("\(who)ส่งบัญชีรับเงินคืน", "", false), ("รอร้านโอนคืน", "ตอนนี้", true)]
        case "sent": rows += [("ร้านโอนคืนแล้ว", "", false), ("รอ\(who)ยืนยัน", "ตอนนี้", true)]
        case "done": rows += [("ร้านโอนคืนแล้ว", "", false), ("\(who)ได้รับเงินแล้ว", "", false)]
        default: rows.append(("แอดมินกำลังตรวจ", "ตอนนี้", true))
        }
        return PhoneCard(spacing: 14) {
            ForEach(Array(rows.enumerated()), id: \.offset) { _, x in
                HStack(alignment: .firstTextBaseline, spacing: 10) {
                    Circle().fill(x.2 ? Theme.brand : Theme.dim).frame(width: 12, height: 12)
                    Text(x.0).font(.b(15, x.2 ? .bold : .medium))
                    Spacer(minLength: 0)
                    Text(x.1).font(.b(14)).foregroundStyle(Theme.muted)
                }
                .accessibilityElement(children: .combine)
            }
        }
    }

    private func send(_ r: ShopRefund, _ img: UIImage) async {
        step = .busy
        let file = await Task.detached(priority: .userInitiated) { ImageEncoder.slip(img) }.value
        var ok = false
        do {
            let _: EmptyResponse = try await APIClient.shared.upload("/shop/refunds/\(r.id)/slip", file: file)
            ok = true
        } catch {
            Haptic.error()
            Chime.shared.play(.error)
            Toast.show(error)
        }
        if ok {
            Haptic.success()
            step = .done
            try? await Task.sleep(nanoseconds: 600_000_000)
            Toast.show("ส่งสลิปแล้ว รอลูกค้ายืนยัน", good: true)
            await refunds.load()
            await store.loadBadges()
        }
        step = .idle
    }
}

// MARK: - รีวิว

/// ป้ายที่ลูกค้าแตะตอนรีวิว
struct ReviewTags: View {
    let tags: [String]
    var body: some View {
        if !tags.isEmpty {
            FlowLayout(spacing: 6) { ForEach(tags, id: \.self) { Pill(text: $0).fixedSize() } }
                .accessibilityElement(children: .combine)
        }
    }
}

/// คำตอบสำเร็จรูป: แตะแล้วต่อท้ายข้อความที่พิมพ์ไว้ แก้ก่อนส่งได้
struct QuickReplies: View {
    let rating: Int
    @Binding var text: String
    var body: some View {
        FlowLayout(spacing: 8) {
            ForEach(rating >= 4 ? ["ขอบคุณมากนะ", "ไว้มาอีกนะ"] : ["ขอโทษด้วยนะ ร้านจะปรับให้ดีขึ้น", "ขอบคุณที่บอกนะ"], id: \.self) { q in
                Chip(title: q) { text = [text.trimmingCharacters(in: .whitespacesAndNewlines), q].filter { !$0.isEmpty }.joined(separator: " ") }
            }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel("คำตอบสำเร็จรูป")
    }
}

struct PhoneReviews: View {
    @StateObject private var list = Loader<ReviewsResponse>("/shop/reviews")
    @State private var writing: String?
    @State private var draft: [String: String] = [:]
    /// nil = ยังไม่ได้เลือกเอง: มีที่ยังไม่ตอบให้ขึ้นก่อน
    @State private var tab: String?
    @FocusState private var focus: Bool

    var body: some View {
        PhoneScroll(refresh: { await list.load() }) {
            if let d = list.data { content(d) } else { LoadingOrError(error: list.error) { await list.load() } }
        }
        .phonePage("รีวิว")
        .task { await list.load() }
    }

    @ViewBuilder
    private func content(_ d: ReviewsResponse) -> some View {
        let canReply = d.canReply != false
        let waiting = canReply ? d.reviews.filter { ($0.reply ?? "").isEmpty } : []
        let show = tab ?? (waiting.isEmpty ? "all" : "todo")
        if let r = d.rating { score(r, d.ratingCount ?? 0, waiting.count) }
        ErrorBanner(message: list.error)
        if d.reviews.isEmpty {
            PintoEmpty(title: "ยังไม่มีรีวิว", sub: "ลูกค้ารีวิวได้หลังได้รับอาหาร")
        } else {
            if canReply {
                PhoneSegs(options: [("todo", "ยังไม่ตอบ \(waiting.count)"), ("all", "ทั้งหมด \(d.reviews.count)")], value: Binding(get: { show }, set: { tab = $0 }))
            }
            if show == "todo", waiting.isEmpty { PintoEmpty(title: "ตอบครบทุกรีวิวแล้ว") }
            ForEach(show == "todo" ? waiting : d.reviews, id: \.orderId) { r in card(r, canReply: canReply) }
            Text("ร้านตอบได้ 1 ครั้งต่อรีวิว ทุกคนเห็นคำตอบ").font(.b(13)).foregroundStyle(Theme.muted).padding(.horizontal, 4)
        }
    }

    private func score(_ rating: Double, _ count: Int, _ left: Int) -> some View {
        PhoneCard {
            HStack(spacing: 14) {
                Text(String(format: "%.1f", rating)).font(.b(44, .bold))
                VStack(alignment: .leading, spacing: 0) {
                    Text("\(count) รีวิว").font(.b(15, .medium))
                    if left > 0 { Text("รอร้านตอบ \(left)").font(.b(14, .bold)).foregroundStyle(Theme.brandDark) }
                }
            }
            .accessibilityElement(children: .combine)
        }
    }

    private func card(_ r: ReviewsResponse.Review, canReply: Bool) -> some View {
        PhoneCard {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(r.name ?? "ลูกค้า").font(.b(16, .bold))
                    Stars(value: Double(r.rating), size: 13)
                }
                Spacer()
                Text(BKK.isToday(r.createdAt) ? "วันนี้" : BKK.relative(r.createdAt)).font(.b(14)).foregroundStyle(Theme.muted)
            }
            ReviewTags(tags: r.tagLabels)
            if let b = r.body, !b.isEmpty { Text(b).font(.b(15)) }
            if let a = r.reply, !a.isEmpty {
                VStack(alignment: .leading, spacing: 0) {
                    Text("ร้านตอบ").font(.b(13, .bold)).foregroundStyle(Theme.brandDark)
                    Text(a).font(.b(14))
                }
                .padding(.horizontal, 13).padding(.vertical, 9)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            } else if writing == r.orderId {
                TextField("ตอบลูกค้า ทุกคนเห็น", text: text(r.orderId), axis: .vertical).font(.b(16)).lineLimit(2...5).focused($focus)
                    .padding(.horizontal, 14).padding(.vertical, 12).background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                QuickReplies(rating: r.rating, text: text(r.orderId))
                HStack(spacing: 8) {
                    Button("ยกเลิก") { writing = nil }.buttonStyle(PhoneButtonStyle(look: .soft, height: 44, size: 15, radius: 22)).frame(width: 110)
                    ActButton(title: "ส่งคำตอบ", height: 44, size: 15, radius: 22) { await reply(r.orderId) } then: { await list.load() }
                        .disabled((draft[r.orderId] ?? "").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            } else if canReply {
                Button("ตอบกลับ") {
                    withAnimation(Motion.move) { writing = r.orderId }
                    focus = true
                }
                .buttonStyle(PhoneButtonStyle(look: .soft, height: 44, size: 15, radius: 22))
            }
            ReviewFlag(orderId: r.orderId, name: r.name ?? "ลูกค้า")
        }
    }

    private func text(_ id: String) -> Binding<String> { Binding(get: { draft[id] ?? "" }, set: { draft[id] = String($0.prefix(300)) }) }

    private func reply(_ id: String) async -> Bool {
        do {
            try await APIClient.shared.run("POST", "/shop/reviews/\(id)/reply", ["reply": (draft[id] ?? "").trimmingCharacters(in: .whitespacesAndNewlines)])
            Haptic.success()
            draft[id] = nil
            return true
        } catch {
            Chime.shared.play(.error)
            Toast.show(error)
            return false
        }
    }
}
