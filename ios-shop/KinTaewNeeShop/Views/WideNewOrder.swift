import MapKit
import SwiftUI

// ออเดอร์ใหม่เต็มจอ (จอกว้าง แอปเปิดอยู่): ดังจนกดรับหรือกดหยุดเสียง
// ใบเดียว = เห็นครบทั้งใบ · ตั้งแต่ 2 ใบ = ตาราง รับทีละใบหรือรับพร้อมกันทุกใบที่จ่ายครบ · แบบ: S2-NewOrder1 / S2-NewOrder4

struct NewOrderScreen: View {
    @EnvironmentObject private var store: ShopStore
    @EnvironmentObject private var router: Router
    @Environment(\.screen) private var screen
    @AppStorage(Chime.key) private var sound = true
    @StateObject private var menu = Loader<MenuResponse>("/shop/menu")
    @State private var working: Set<String> = []
    @State private var toggling: Set<String> = []

    private var waiting: [ShopOrder] { (store.orders ?? []).filter { $0.status == "slip_review" }.sorted { $0.clockStart < $1.clockStart } }
    private var cooking: [ShopOrder] { (store.orders ?? []).filter { $0.status == "preparing" }.sorted { $0.clockStart < $1.clockStart } }

    var body: some View {
        TimelineView(.periodic(from: .now, by: 15)) { ctx in
            let now = Int(ctx.date.timeIntervalSince1970)
            let list = waiting
            VStack(spacing: 10) {
                bar(list.count)
                HStack(alignment: .top, spacing: Screen.gap) {
                    if list.count == 1, let o = list.first { single(o, now) } else { many(list, now) }
                }
            }
            .padding(.horizontal, Screen.edge)
            .padding(.top, 4).padding(.bottom, 10)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Theme.shop.ignoresSafeArea())
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
        .task { await menu.load() }
        .task(id: sound) {
            // ดังซ้ำจนกว่าจะมีคนกด (รอบแรกดังตอนออเดอร์เข้าแล้ว)
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 5_000_000_000)
                if !Task.isCancelled, sound { Chime.shared.play(.newOrder) }
            }
        }
        .onAppear { UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil) }
        .accessibilityAddTraits(.isModal)
    }

    private func bar(_ count: Int) -> some View {
        HStack(spacing: 14) {
            Text("ออเดอร์ใหม่ \(count)").font(.b(count == 1 ? 34 : 28, .bold)).contentTransition(.numericText()).accessibilityAddTraits(.isHeader)
            Label(sound ? "กำลังดัง" : "ปิดเสียงอยู่", systemImage: sound ? "speaker.wave.2" : "speaker.slash")
                .font(.b(17, .semibold)).padding(.horizontal, 16).frame(height: 40).background(Theme.brandDeep, in: Capsule()).fixedSize()
            Spacer(minLength: 0)
            Button { withAnimation(Motion.move) { store.silence() } } label: {
                Text("หยุดเสียง ดูทีหลัง").font(.b(17, .semibold)).padding(.horizontal, 24).frame(height: 52)
                    .background(.white.opacity(0.16), in: Capsule()).overlay(Capsule().stroke(.white.opacity(0.3))).fixedSize()
            }
            .buttonStyle(RowButtonStyle())
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 4)
        .frame(height: 56)
    }

    // MARK: - ใบเดียว

    @ViewBuilder
    private func single(_ o: ShopOrder, _ now: Int) -> some View {
        ticket(o, now).frame(maxWidth: .infinity, maxHeight: .infinity)
        if screen.roomy {
            VStack(spacing: Screen.gap) {
                place(o).frame(maxHeight: .infinity)
                payment(o)
            }
            .frame(width: 340)
            VStack(spacing: Screen.gap) {
                before(now).frame(maxHeight: .infinity)
                kitchen(now, big: true)
                soldOut
            }
            .frame(width: 330)
        } else {
            VStack(spacing: Screen.gap) {
                place(o).frame(maxHeight: .infinity)
                payment(o)
                kitchen(now, big: false)
                soldOut
            }
            .frame(width: 330)
        }
    }

    private func ticket(_ o: ShopOrder, _ now: Int) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 14) {
                Text("#\(o.code)").font(.b(48, .bold)).kerning(-1).lineLimit(1).minimumScaleFactor(0.7)
                VStack(alignment: .leading, spacing: 0) {
                    Text([o.customer, o.queueNo.map { "คิว \(queueLabel($0))" }].compactMap { $0 }.joined(separator: " ")).font(.b(17, .semibold)).lineLimit(1)
                    Text(o.minutes(now) < 1 ? "เพิ่งเข้า" : "รอมา \(o.minutes(now)) นาที").font(.b(15)).foregroundStyle(Theme.muted)
                }
            }
            HStack(spacing: 8) {
                Image(systemName: o.methodIcon).font(.system(size: 17, weight: .bold)).foregroundStyle(Theme.brandDark)
                Text(o.placeText).font(.b(18, .bold))
                Spacer(minLength: 0)
                if let at = o.pickupAt { Text("นัด \(slotText(at))").font(.b(17, .bold)).foregroundStyle(Theme.brandDark) }
            }
            .padding(.horizontal, 14).padding(.vertical, 12)
            .background(Theme.brandTint, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            ScrollView(showsIndicators: false) {
                VStack(alignment: .leading, spacing: 14) {
                    ForEach(Array(o.items.enumerated()), id: \.offset) { _, i in ItemLine(qty: i.qty, name: i.line, note: i.noted, size: 24, box: 40) }
                    if let d = o.shopNotes.line { NoteTag(text: d, size: 17) }
                    if let d = o.dietNote, !d.isEmpty { NoteTag(text: d, size: 17, bad: true) }
                    if o.method != "delivery", let n = o.deliveryNote, !n.isEmpty { NoteTag(text: n, size: 17) }
                    Rectangle().fill(Theme.line).frame(height: 1)
                    if let f = o.deliveryFee, f > 0 { money("ค่าส่ง", baht(f)) }
                    let off = (o.discount ?? 0) + (o.promoDiscount ?? 0)
                    if off > 0 { money("ส่วนลด", "−" + baht(off)) }
                    HStack(alignment: .firstTextBaseline) {
                        Text("รวม").font(.b(18, .bold))
                        Spacer()
                        Text(baht(o.total)).font(.b(26, .bold))
                    }
                }
                .padding(.vertical, 6)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            let shared = together(o)
            if !shared.isEmpty {
                VStack(alignment: .leading, spacing: 8) {
                    Text("รวมทำกับใบอื่นได้").font(.b(15, .bold))
                    ForEach(shared, id: \.name) { s in
                        HStack(alignment: .top, spacing: 8) {
                            Text("\(s.name) กำลังทำอยู่ \(s.qty)").font(.b(16, .medium))
                            Spacer(minLength: 0)
                            Text(s.codes.map { "#\($0)" }.joined(separator: " ")).font(.b(15, .semibold)).foregroundStyle(Theme.brandDark).multilineTextAlignment(.trailing)
                        }
                    }
                }
                .padding(.horizontal, 16).padding(.vertical, 14)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            }
            accept(o, "รับออเดอร์ เริ่มทำ", height: 68, size: 22)
        }
        .foregroundStyle(Theme.ink)
        .padding(.horizontal, 22).padding(.top, 14).padding(.bottom, 22)
        .background(.white, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
    }

    private func money(_ k: String, _ v: String) -> some View {
        HStack {
            Text(k).font(.b(16)).foregroundStyle(Theme.muted)
            Spacer()
            Text(v).font(.b(16, .medium))
        }
    }

    /// เมนูเดียวกันที่กำลังทำอยู่ในใบอื่น (สูงสุด 2 อย่าง)
    private func together(_ o: ShopOrder) -> [(name: String, qty: Int, codes: [String])] {
        var out: [(name: String, qty: Int, codes: [String])] = []
        for id in o.items.compactMap(\.menuItemId) where out.count < 2 {
            let name = o.items.first { $0.menuItemId == id }?.name ?? ""
            guard !out.contains(where: { $0.name == name }) else { continue }
            let same = cooking.map { c in (c.code, c.items.filter { $0.menuItemId == id }.reduce(0) { $0 + $1.qty }) }.filter { $0.1 > 0 }
            if !same.isEmpty { out.append((name, same.reduce(0) { $0 + $1.1 }, same.prefix(3).map(\.0))) }
        }
        return out
    }

    /// ร้านส่ง = แผนที่กับที่อยู่ · วิธีอื่น = บอกว่าลูกค้าจะมารับหรือนั่งที่ไหน
    private func place(_ o: ShopOrder) -> some View {
        Box {
            if o.method == "delivery", let lat = o.deliveryLat, let lng = o.deliveryLng {
                RouteMap(shop: shopPoint, spot: Coord(lat: lat, lng: lng))
                    .frame(minHeight: 60, maxHeight: .infinity)
                    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                HStack(alignment: .top, spacing: 8) {
                    Image(systemName: "mappin.and.ellipse").font(.system(size: 18, weight: .semibold)).padding(.top, 4)
                    VStack(alignment: .leading, spacing: 0) {
                        Text((o.deliveryNote ?? "").isEmpty ? "ส่งตามหมุดบนแผนที่" : o.deliveryNote!).font(.b(17, .bold)).lineLimit(3)
                        if let km = o.km { Text("\(km) จากร้าน").font(.b(14)).foregroundStyle(Theme.muted) }
                    }
                }
            } else {
                Spacer(minLength: 0)
                VStack(spacing: 8) {
                    Image(systemName: o.methodIcon).font(.system(size: 40, weight: .semibold)).foregroundStyle(Theme.brandDark)
                    Text(o.placeText).font(.b(26, .bold)).multilineTextAlignment(.center)
                    Text(o.method == "dinein" ? "ทำเสร็จแล้วเสิร์ฟที่โต๊ะ" : (o.pickupCode ?? "").isEmpty ? "ทำเสร็จแล้วเรียกลูกค้า" : "ลูกค้าบอกรหัส \(o.pickupCode!) ตอนมารับ").font(.b(15)).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
                }
                .frame(maxWidth: .infinity)
                Spacer(minLength: 0)
            }
            Button {
                store.silence()
                router.openChat(o.id)
            } label: { Label("แชทกับ\(o.customer)", systemImage: "bubble.left").lineLimit(1) }
                .buttonStyle(OutlineButtonStyle(height: 46))
        }
    }

    private var shopPoint: Coord? {
        guard let lat = store.shop?.lat, let lng = store.shop?.lng else { return nil }
        return Coord(lat: lat, lng: lng)
    }

    private func payment(_ o: ShopOrder) -> some View {
        Box {
            if o.slipOK {
                Label(o.free ? o.paidText : "สลิปตรง \(baht(o.total))", systemImage: "checkmark").font(.b(17, .bold)).foregroundStyle(Theme.ok)
                if let ask = o.moneyAsk { MoneyAsk(text: ask, ok: o.bankOK) }
                if !o.free { Text("ยอดตรง ไม่ซ้ำ" + (o.slipUploadedAt.map { " แนบสลิป \(BKK.time($0)) น." } ?? "")).font(.b(14)).foregroundStyle(Theme.muted) }
            } else {
                Label(o.slipIssue ?? "ต้องตรวจสลิป", systemImage: "exclamationmark.triangle").font(.b(17, .bold)).foregroundStyle(o.payshop ? Theme.brandDark : Theme.bad)
                Text("เช็กในแอปธนาคารก่อนรับออเดอร์").font(.b(14)).foregroundStyle(Theme.muted)
            }
            if !o.payshop, !o.free {
                Button("ดูสลิป") { openSlip(o) }.buttonStyle(OutlineButtonStyle(height: 46))
            }
        }
    }

    private func before(_ now: Int) -> some View {
        Box {
            HStack {
                Text("กำลังทำก่อนหน้า").font(.b(16, .bold))
                Spacer()
                Text("รอนานสุดก่อน").font(.b(13)).foregroundStyle(Theme.muted)
            }
            ScrollView(showsIndicators: false) {
                VStack(spacing: 14) {
                    if cooking.isEmpty { Text("ครัวว่างอยู่").font(.b(15)).foregroundStyle(Theme.muted).frame(maxWidth: .infinity, alignment: .leading) }
                    ForEach(cooking) { c in
                        HStack(spacing: 8) {
                            Text("#\(c.code)").font(.b(17, .bold)).lineLimit(1).frame(minWidth: 66, alignment: .leading)
                            Text(c.boardSub).font(.b(15)).foregroundStyle(Theme.muted).lineLimit(1)
                            Spacer(minLength: 0)
                            Text("\(c.minutes(now)) นาที").font(.b(15, .bold)).foregroundStyle(c.isLate(now, prep: store.shop?.prepMinutes ?? 15) ? Theme.brandDark : Theme.ink).fixedSize()
                        }
                        .frame(minHeight: 36)
                    }
                }
            }
        }
    }

    // MARK: - หลายใบ

    @ViewBuilder
    private func many(_ list: [ShopOrder], _ now: Int) -> some View {
        GeometryReader { g in
            // สองแถวพอดีจอ ถ้าเกิน 4 ใบเลื่อนลงดูต่อ
            let h = max(250, (g.size.height - Screen.gap) / (screen.roomy ? 2 : 3))
            ScrollView(showsIndicators: false) {
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: Screen.gap), count: screen.roomy ? 2 : 1), spacing: Screen.gap) {
                    ForEach(list) { o in tile(o, now).frame(minHeight: screen.roomy ? h : 250) }
                }
            }
        }
        VStack(spacing: Screen.gap) {
            total(list).frame(maxHeight: .infinity)
            kitchen(now, big: false)
            soldOut
            let ready = list.filter(\.slipOK)
            if ready.count > 1 {
                if working.isEmpty, let ask = ready.moneyAsk { MoneyAsk(text: ask) }
                Button { acceptAll(ready) } label: {
                    Text(working.isEmpty ? "รับ \(ready.count) ใบที่สลิปตรง" : "กำลังรับ…").font(.b(18, .semibold)).foregroundStyle(Theme.ink)
                        .frame(maxWidth: .infinity, minHeight: 60).background(.white, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                }
                .buttonStyle(RowButtonStyle())
                .disabled(!working.isEmpty)
            }
        }
        .frame(width: screen.roomy ? 330 : 290)
    }

    private func tile(_ o: ShopOrder, _ now: Int) -> some View {
        let late = o.isLate(now, prep: 0)
        return VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 12) {
                Text("#\(o.code)").font(.b(38, .bold)).kerning(-0.5).lineLimit(1).minimumScaleFactor(0.7)
                VStack(alignment: .leading, spacing: 0) {
                    HStack(spacing: 6) {
                        Image(systemName: o.methodIcon).font(.system(size: 14, weight: .bold))
                        Text(o.method == "dinein" ? o.tableLabel.map { TableQR.title($0) } ?? "กินที่ร้าน" : o.method == "delivery" ? "ส่ง \(o.km ?? "")" : "รับที่ร้าน").font(.b(17, .bold)).lineLimit(1)
                    }
                    Text([o.customer, o.pickupAt.map { "นัด \(BKK.time($0))" } ?? o.queueNo.map { "คิว \(queueLabel($0))" }].compactMap { $0 }.joined(separator: " ")).font(.b(14)).foregroundStyle(Theme.muted).lineLimit(1)
                }
                Spacer(minLength: 0)
                Text(o.boardClock(now)).font(.b(15, .bold)).foregroundStyle(late ? .white : Theme.ink).padding(.horizontal, 12).frame(height: 34).background(late ? Theme.brand : Theme.fill, in: Capsule()).fixedSize()
            }
            Rectangle().fill(Theme.line).frame(height: 1)
            VStack(alignment: .leading, spacing: 6) {
                ForEach(Array(o.items.enumerated()), id: \.offset) { _, i in
                    HStack(alignment: .top, spacing: 6) {
                        Text("\(i.qty)×").font(.b(22, .bold)).foregroundStyle(Theme.brandDark).frame(minWidth: 34, alignment: .leading)
                        VStack(alignment: .leading, spacing: 0) {
                            Text(i.line).font(.b(22, .bold)).fixedSize(horizontal: false, vertical: true)
                            if let n = i.noted { Text(n).font(.b(18, .bold)).foregroundStyle(Theme.brandDark) }
                        }
                    }
                }
                if let d = o.shopNotes.line { NoteTag(text: d, size: 17) }
                if let d = o.dietNote, !d.isEmpty { NoteTag(text: d, size: 17, bad: true) }
            }
            Spacer(minLength: 0)
            if o.slipOK, let ask = o.moneyAsk { MoneyAsk(text: ask) }
            HStack(spacing: 10) {
                VStack(alignment: .leading, spacing: 0) {
                    Text(baht(o.slipGap == nil ? o.total : o.slipCheck?.amountRead ?? o.total)).font(.b(20, .bold)).foregroundStyle(o.slipOK || o.payshop ? Theme.ink : Theme.bad)
                    HStack(spacing: 4) {
                        Image(systemName: o.slipOK ? "checkmark" : "exclamationmark.triangle").font(.system(size: 11, weight: .bold))
                        Text(o.free ? "ฟรี" : o.slipOK ? "สลิปตรง" : o.payshop ? "เป๋าตัง" : o.slipGap.map { ($0 > 0 ? "ขาด " : "เกิน ") + baht(abs($0)) } ?? "ต้องตรวจ").font(.b(14, .semibold)).lineLimit(1)
                    }
                    .foregroundStyle(o.slipOK ? Theme.ok : o.payshop ? Theme.brandDark : Theme.bad)
                }
                .frame(width: 104, alignment: .leading)
                accept(o, "รับ เริ่มทำ", height: 56, size: 18)
            }
        }
        .foregroundStyle(Theme.ink)
        .padding(.horizontal, 18).padding(.top, 12).padding(.bottom, 18)
        .background(.white, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
        .accessibilityElement(children: .contain)
    }

    private func total(_ list: [ShopOrder]) -> some View {
        var sum: [(name: String, qty: Int)] = []
        for i in list.flatMap(\.items) {
            if let k = sum.firstIndex(where: { $0.name == i.name }) { sum[k].qty += i.qty } else { sum.append((i.name, i.qty)) }
        }
        sum.sort { $0.qty > $1.qty }
        return Box {
            Text("ต้องทำรวม \(list.count) ใบ").font(.b(16, .bold))
            ScrollView(showsIndicators: false) {
                VStack(spacing: 14) {
                    ForEach(sum, id: \.name) { s in
                        HStack(alignment: .firstTextBaseline, spacing: 8) {
                            Text(s.name).font(.b(17, .semibold))
                            Spacer(minLength: 0)
                            Text("\(s.qty)").font(.b(22, .bold)).foregroundStyle(Theme.brandDark)
                        }
                    }
                }
            }
        }
    }

    // MARK: - ครัวและของหมด

    private func kitchen(_ now: Int, big: Bool) -> some View {
        Box {
            HStack {
                Text("ครัวตอนนี้").font(.b(16, .bold))
                Spacer()
                if let first = cooking.first { Text("รอนานสุด \(first.minutes(now)) นาที").font(.b(14, .bold)).foregroundStyle(Theme.brandDark) }
            }
            HStack(spacing: 12) {
                Text("\(cooking.count)").font(.b(big ? 52 : 40, .bold))
                VStack(alignment: .leading, spacing: 0) {
                    Text("ใบกำลังทำ").font(.b(16, .semibold))
                    Text("พร้อมแล้ว \((store.orders ?? []).filter(\.isLater).count)").font(.b(14)).foregroundStyle(Theme.muted)
                }
            }
            .frame(height: big ? 56 : 44)
            Rectangle().fill(Theme.line).frame(height: 1)
            if let shop = store.shop {
                if shop.busy(now) {
                    HStack {
                        Text(shop.extraMinutes(now) > 0 ? "ลูกค้าเห็น +\(shop.extraMinutes(now)) นาทีอยู่" : "พักร้านส่งอยู่").font(.b(14, .semibold)).foregroundStyle(Theme.warn)
                        Spacer()
                        Button("กลับปกติ") { Task { await store.busy(["action": "clear"]) } }.font(.b(14, .semibold)).foregroundStyle(Theme.brandDark).frame(minHeight: 44)
                    }
                } else {
                    Text("ทำไม่ทัน บวกเวลาให้ลูกค้าเห็น").font(.b(14, .semibold)).foregroundStyle(Theme.muted)
                    HStack(spacing: 8) {
                        ForEach([10, 20], id: \.self) { m in
                            Button("+\(m) นาที") { Task { await store.busy(["action": "extra", "minutes": m]) } }.buttonStyle(OutlineButtonStyle(height: 48))
                        }
                        if shop.acceptDelivery {
                            Button("พักส่ง 15") { Task { await store.busy(["action": "pause_delivery", "minutes": 15]) } }.buttonStyle(OutlineButtonStyle(height: 48))
                        }
                    }
                }
            }
        }
    }

    /// วัตถุดิบ (ถ้าไม่มีใช้ชื่อเมนูในใบที่รออยู่)
    @ViewBuilder
    private var soldOut: some View {
        if let d = menu.data {
            let ings = (d.ingredients ?? []).map { (id: $0.id, name: $0.name, on: $0.available, path: "/shop/ingredients/\($0.id)") }
            let ids = Set(waiting.flatMap(\.items).compactMap(\.menuItemId))
            let chips = ings.isEmpty ? d.items.filter { ids.contains($0.id) }.map { (id: $0.id, name: $0.name, on: $0.available, path: "/shop/menu/items/\($0.id)") } : ings
            if !chips.isEmpty {
                Box {
                    HStack {
                        Text("แตะถ้าของหมด").font(.b(16, .bold))
                        Spacer()
                        Button("ดูทั้งหมด") {
                            store.silence()
                            router.tab = .menu
                        }
                        .font(.b(14, .semibold)).foregroundStyle(Theme.brandDark)
                    }
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(chips, id: \.id) { c in
                                StockChip(name: c.name, on: c.on) { flip(c.id, c.path, !c.on) }.fixedSize().opacity(toggling.contains(c.id) ? 0.5 : 1).disabled(toggling.contains(c.id))
                            }
                        }
                    }
                }
            }
        }
    }

    private func flip(_ id: String, _ path: String, _ on: Bool) {
        toggling.insert(id)
        Task {
            if !(await menu.run { try await APIClient.shared.run("PATCH", path, ["available": on]) }) { Toast.show(menu.error ?? "บันทึกไม่สำเร็จ") }
            toggling.remove(id)
        }
    }

    // MARK: - รับออเดอร์

    @ViewBuilder
    private func accept(_ o: ShopOrder, _ title: String, height: CGFloat, size: CGFloat) -> some View {
        if o.slipOK || o.payshop {
            Button(working.contains(o.id) ? "กำลังรับ…" : o.payshop ? "เงินเข้าแล้ว เริ่มทำ" : title) { acceptAll([o]) }
                .buttonStyle(BoardButtonStyle(dark: o.payshop, height: height, size: size))
                .disabled(!working.isEmpty)
        } else {
            Button("ตรวจสลิป") { openSlip(o) }.buttonStyle(BoardButtonStyle(dark: true, height: height, size: size))
        }
    }

    private func acceptAll(_ list: [ShopOrder]) {
        working = Set(list.map(\.id))
        Task {
            for o in list { await store.act(o, "confirm-payment") }
            working = []
        }
    }

    private func openSlip(_ o: ShopOrder) {
        store.silence()
        router.slip = o.id
    }
}

/// กล่องขาวบนพื้นน้ำตาล
private struct Box<Content: View>: View {
    @ViewBuilder let content: () -> Content
    var body: some View {
        VStack(alignment: .leading, spacing: 10) { content() }
            .foregroundStyle(Theme.ink)
            .padding(.horizontal, 18).padding(.vertical, 16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(.white, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
    }
}

struct OutlineButtonStyle: ButtonStyle {
    var height: CGFloat = 48
    var danger = false
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.b(15, .semibold)).lineLimit(1).minimumScaleFactor(0.75)
            .foregroundStyle(!enabled ? Theme.muted : danger ? Theme.bad : Theme.ink)
            .padding(.horizontal, 6)
            .frame(maxWidth: .infinity, minHeight: height)
            .background(.white, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Theme.line))
            .opacity(configuration.isPressed ? 0.75 : 1)
            .modifier(PressEffect(pressed: configuration.isPressed))
            .contentShape(Rectangle())
    }
}

/// วัตถุดิบ: แตะ = หมด แตะอีกครั้ง = มีของ
struct StockChip: View {
    let name: String
    let on: Bool
    var full = false
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Text(on ? name : "\(name) หมด").font(.b(14, .semibold)).lineLimit(1)
                .foregroundStyle(on ? Theme.ink : Theme.bad)
                .padding(.horizontal, 14)
                .frame(maxWidth: full ? .infinity : nil, minHeight: 44, alignment: full ? .leading : .center)
                .background(on ? .white : Theme.badBg, in: RoundedRectangle(cornerRadius: full ? 12 : 22, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: full ? 12 : 22, style: .continuous).stroke(on ? Theme.line : Theme.bad))
                .contentShape(Rectangle())
        }
        .buttonStyle(RowButtonStyle())
        .accessibilityLabel(on ? "\(name) มีของ แตะเมื่อหมด" : "\(name) หมด แตะเมื่อมีของ")
    }
}

/// แผนที่ร้านกับจุดส่ง (ดูอย่างเดียว ไม่มีตำแหน่งคนส่ง)
struct RouteMap: View {
    let shop: Coord?
    let spot: Coord
    /// กันที่ด้านล่างให้การ์ดลอย
    var bottom: CGFloat = 0
    var body: some View {
        Map(initialPosition: .region(region)) {
            if let shop { Marker("ร้าน", systemImage: "storefront.fill", coordinate: shop.point).tint(Theme.brand) }
            Marker("จุดส่ง", systemImage: "house.fill", coordinate: spot.point).tint(Theme.ink)
            UserAnnotation()
        }
        .mapStyle(.standard(pointsOfInterest: .excludingAll))
        .safeAreaPadding(.bottom, bottom)
        .accessibilityLabel("แผนที่ร้านและจุดส่ง")
    }

    private var region: MKCoordinateRegion {
        guard let shop else { return MKCoordinateRegion(center: spot.point, latitudinalMeters: 600, longitudinalMeters: 600) }
        let mid = CLLocationCoordinate2D(latitude: (shop.lat + spot.lat) / 2, longitude: (shop.lng + spot.lng) / 2)
        return MKCoordinateRegion(center: mid, span: MKCoordinateSpan(latitudeDelta: max(0.004, abs(shop.lat - spot.lat) * 1.9), longitudeDelta: max(0.004, abs(shop.lng - spot.lng) * 1.9)))
    }
}
