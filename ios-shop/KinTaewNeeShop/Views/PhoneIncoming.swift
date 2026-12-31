import SwiftUI

// ออเดอร์ใหม่เต็มจอบนมือถือ (แอปเปิดอยู่): ดังซ้ำจนกดรับหรือกดดูทีหลัง
// ใบเดียว = MS-Incoming · ตั้งแต่ 2 ใบ = MS-Many รับทีละใบ หรือรับพร้อมกันทุกใบที่จ่ายครบ

struct PhoneIncoming: View {
    @EnvironmentObject private var store: ShopStore
    @EnvironmentObject private var router: Router
    @EnvironmentObject private var desk: PhoneDesk
    @AppStorage(Chime.key) private var sound = true
    @State private var ask: PhoneAsk?
    /// เคยเห็นหลายใบแล้ว: เหลือใบเดียวก็ยังอยู่หน้ารายการ ไม่สลับหน้าใต้นิ้ว
    @State private var many = false
    /// ใบที่กดรับแล้วไม่ผ่าน อยู่ต่อพร้อมเหตุผล
    @State private var failed: Set<String> = []
    @State private var working: Set<String> = []
    @State private var accepted: Set<String> = []
    @State private var all = ActButton.Step.idle
    @State private var count = 0

    private var waiting: [ShopOrder] {
        (store.orders ?? []).filter { $0.status == "slip_review" && !accepted.contains($0.id) }
            .sorted { ($0.mustCheckSlip ? 1 : 0, $0.clockStart) < ($1.mustCheckSlip ? 1 : 0, $1.clockStart) }
    }

    var body: some View {
        TimelineView(.periodic(from: .now, by: 15)) { ctx in
            let now = Int(ctx.date.timeIntervalSince1970)
            let list = waiting
            VStack(spacing: 0) {
                bar
                if !many, let o = list.first { single(o, now) } else { rush(list, now) }
            }
            .onAppear { if list.count > 1 { many = true } }
            .onChange(of: list.count) { _, n in if n > 1 { withAnimation(Motion.move) { many = true } } }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .foregroundStyle(.white)
        .background(Theme.shop.ignoresSafeArea())
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
        .task(id: sound) {
            // รอบแรกดังตอนออเดอร์เข้าแล้ว · หยุดชั่วคราวระหว่างเลือกเหตุผลหรือกำลังรับ
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 5_500_000_000)
                if !Task.isCancelled, sound, ask == nil, working.isEmpty, !waiting.isEmpty { Chime.shared.play(.newOrder) }
            }
        }
        .onAppear { UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil) }
        .phoneAsks($ask)
        .accessibilityAddTraits(.isModal)
    }

    private var bar: some View {
        HStack {
            Label(sound ? "กำลังดัง" : "ปิดเสียงอยู่", systemImage: sound ? "speaker.wave.2" : "speaker.slash")
                .font(.b(15, .semibold)).padding(.horizontal, 16).frame(height: 38).background(Theme.brandDeep, in: Capsule())
            Spacer()
            Button("ดูทีหลัง") { withAnimation(Motion.move) { store.silence() } }
                .font(.b(16, .semibold)).frame(minWidth: 72, minHeight: 44, alignment: .trailing).buttonStyle(RowButtonStyle())
                .disabled(all != .idle)
        }
        .padding(.horizontal, 20)
        .frame(height: 54)
    }

    // MARK: - ใบเดียว

    private func single(_ o: ShopOrder, _ now: Int) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Spacer(minLength: 8)
            VStack(alignment: .leading, spacing: 2) {
                Text("ออเดอร์ใหม่").font(.b(18, .semibold)).foregroundStyle(Color(hex: 0xFDBA74))
                Text("#\(o.code)").font(.b(72, .bold)).kerning(-1).lineLimit(1).minimumScaleFactor(0.5)
                HStack(spacing: 8) {
                    Image(systemName: o.methodIcon).font(.system(size: 18, weight: .semibold))
                    Text([o.method == "delivery" ? "ส่ง \(o.km ?? "")" : o.placeText, o.method == "dinein" ? nil : o.customer, o.queueNo.map { "คิว \($0)" }].compactMap { $0 }.joined(separator: " ")).font(.b(18, .semibold))
                }
                if o.minutes(now) > 0 { Text("รอมา \(o.minutes(now)) นาที").font(.b(15)).opacity(0.8) }
            }
            .padding(.horizontal, 22)
            .accessibilityElement(children: .combine)
            Spacer(minLength: 16)
            VStack(alignment: .leading, spacing: 0) {
                ViewThatFits(in: .vertical) {
                    lines(o)
                    ScrollView { lines(o) }
                }
                Rectangle().fill(Theme.line).frame(height: 1)
                HStack(spacing: 8) {
                    if o.slipOK {
                        Label(o.paidText, systemImage: "checkmark").font(.b(16, .bold)).foregroundStyle(Theme.ok)
                    } else {
                        PhoneAlert(text: o.slipIssue ?? "ต้องตรวจสลิป", soft: o.payshop)
                    }
                    Spacer(minLength: 0)
                    Text(baht(o.total)).font(.b(26, .bold))
                }
                .padding(.vertical, 12)
                if !o.mustCheckSlip, let ask = o.moneyAsk { MoneyAsk(text: ask).padding(.bottom, 12) }
                if o.mustCheckSlip {
                    Button("ตรวจสลิป") { slip(o) }.buttonStyle(PhoneButtonStyle(look: .dark, height: 62, size: 20, radius: 18))
                } else {
                    ActButton(title: o.payshop ? "เงินเข้าแล้ว เริ่มทำ" : "รับออเดอร์ เริ่มทำ", look: o.payshop ? .dark : .brand, height: 62, size: 20, radius: 18) {
                        await take(o)
                    } then: { await close("รับ #\(o.code) แล้ว") }
                }
                HStack(spacing: 8) {
                    if !o.payshop, !o.free { Button("ดูสลิป") { slip(o) } }
                    Button { chat(o) } label: { Label("แชท", systemImage: "bubble.left") }
                    Button("มีปัญหา") {
                        Chime.shared.stop()
                        ask = .problem(o)
                    }
                }
                .buttonStyle(PhoneButtonStyle(look: .line, height: 48, size: 15, radius: 24))
                .padding(.top, 14).padding(.bottom, 8)
            }
            .foregroundStyle(Theme.ink)
            .padding(.horizontal, 20).padding(.top, 22)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
            .background { UnevenRoundedRectangle(topLeadingRadius: 28, topTrailingRadius: 28, style: .continuous).fill(.white).ignoresSafeArea(edges: .bottom) }
        }
    }

    private func lines(_ o: ShopOrder) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            ForEach(Array(o.items.enumerated()), id: \.offset) { _, i in ItemLine(qty: i.qty, name: i.line, note: i.noted, size: 22, box: 42) }
            if let d = o.shopNotes.line { NoteTag(text: d, size: 17) }
            if let d = o.dietNote, !d.isEmpty { NoteTag(text: d, size: 17, bad: true) }
            if let n = o.deliveryNote, !n.isEmpty { if o.method == "delivery" { Label(n, systemImage: "mappin.and.ellipse").font(.b(16, .semibold)) } else { NoteTag(text: n, size: 17) } }
            if let at = o.pickupAt { NoteTag(text: "นัดรับ \(slotText(at))", size: 17) }
            if o.customerFlagged { PhoneAlert(text: "ลูกค้าเคยมีปัญหาเรื่องเงิน") }
        }
        .padding(.bottom, 16)
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    // MARK: - หลายใบ

    private func rush(_ list: [ShopOrder], _ now: Int) -> some View {
        let ok = list.filter(\.slipOK)
        return ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                HStack(spacing: 10) {
                    Text("ออเดอร์ใหม่")
                    Text("\(list.count)").foregroundStyle(Color(hex: 0xFDBA74)).contentTransition(.numericText()).animation(Motion.number, value: list.count)
                }
                .font(.b(28, .bold)).padding(.horizontal, 4)
                .accessibilityElement(children: .combine).accessibilityAddTraits(.isHeader)
                ForEach(list) { o in
                    ticket(o, now).transition(Motion.reduced ? .opacity : .asymmetric(insertion: .opacity, removal: .opacity.combined(with: .offset(y: -4))))
                }
            }
            .padding(.horizontal, 16).padding(.bottom, 16)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            VStack(spacing: 0) {
                Rectangle().fill(.white.opacity(0.14)).frame(height: 1)
                if all == .idle, let ask = ok.moneyAsk { MoneyAsk(text: ask).foregroundStyle(Theme.ink).padding(.horizontal, 16).padding(.top, 12).frame(maxWidth: 640) }
                Group {
                    if ok.isEmpty, all == .idle {
                        Text("เหลือใบที่ต้องตรวจก่อนรับ").font(.b(16, .semibold)).opacity(0.85).frame(maxWidth: .infinity, minHeight: 56)
                    } else {
                        Button { takeAll(ok) } label: { ActLabel(title: all == .idle ? (ok.count == 1 ? "รับออเดอร์ที่เหลือ" : "รับพร้อมกัน \(ok.count) ใบ") : " ", step: all) }
                            .buttonStyle(PhoneButtonStyle(height: 56, size: 17, radius: 28))
                            .disabled(!working.isEmpty && all == .idle)
                    }
                }
                .padding(.horizontal, 16).padding(.top, 12).padding(.bottom, 8)
                .frame(maxWidth: 640)
            }
            .background { Theme.shop.ignoresSafeArea(edges: .bottom) }
        }
    }

    private func ticket(_ o: ShopOrder, _ now: Int) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Button { ask = .detail(o.id) } label: {
                HStack(spacing: 9) {
                    Text("#\(o.code)").font(.b(18, .bold))
                    Image(systemName: o.methodIcon).font(.system(size: 14, weight: .semibold)).foregroundStyle(Theme.muted)
                    Text(o.boardSub).font(.b(14)).foregroundStyle(Theme.muted).lineLimit(1)
                    Spacer(minLength: 4)
                    Text(o.boardClock(now)).font(.b(14, .semibold)).foregroundStyle(o.isLate(now, prep: 0) ? Theme.brandDark : Theme.muted).fixedSize()
                }
                .frame(minHeight: 46)
                .contentShape(Rectangle())
            }
            .buttonStyle(RowButtonStyle())
            PhoneLine()
            VStack(alignment: .leading, spacing: 5) {
                ForEach(Array(o.items.enumerated()), id: \.offset) { _, i in
                    HStack(alignment: .firstTextBaseline, spacing: 10) {
                        Text("\(i.qty)").font(.b(16, .bold)).foregroundStyle(Theme.brandDark).frame(minWidth: 19, alignment: .trailing)
                        VStack(alignment: .leading, spacing: 0) {
                            Text(i.line).font(.b(16, .semibold)).fixedSize(horizontal: false, vertical: true)
                            if let n = i.noted { Text(n).font(.b(13, .bold)).foregroundStyle(Theme.brandDark) }
                        }
                    }
                    .accessibilityElement(children: .combine)
                }
                if let d = o.shopNotes.line { NoteTag(text: d) }
                if let d = o.dietNote, !d.isEmpty { NoteTag(text: d, bad: true) }
                if let at = o.pickupAt { NoteTag(text: "นัดรับ \(slotText(at))") }
            }
            .padding(.vertical, 10)
            if failed.contains(o.id) { PhoneAlert(text: "รับไม่สำเร็จ ลองกดอีกครั้ง").padding(.bottom, 8) }
            HStack(spacing: 8) {
                if o.slipOK {
                    Text(baht(o.total)).font(.b(17, .bold))
                    Label(o.free ? "ฟรี" : "สลิปตรง", systemImage: "checkmark").font(.b(14, .bold)).foregroundStyle(Theme.ok).labelStyle(.titleAndIcon)
                } else {
                    PhoneAlert(text: o.payshop ? "\(baht(o.total)) เช็กแอปถุงเงิน" : o.slipGap.map { "สลิป\($0 > 0 ? "ขาด" : "เกิน") \(baht(abs($0)))" } ?? o.slipIssue ?? "ต้องตรวจ", soft: o.payshop)
                }
                Spacer(minLength: 0)
                Group {
                    if o.mustCheckSlip {
                        Button("ตรวจสลิป") { slip(o) }.buttonStyle(PhoneButtonStyle(look: .dark, height: 46, radius: 23))
                    } else {
                        ActButton(title: "รับ", look: o.payshop ? .dark : .brand, height: 46, radius: 23) { await take(o) } then: { await drop([o]) }
                            .accessibilityLabel("รับ #\(o.code)")
                    }
                }
                .frame(width: 124)
                .disabled(all != .idle)
            }
            .padding(.bottom, 14)
        }
        .foregroundStyle(Theme.ink)
        .padding(.leading, 16).padding(.trailing, 14)
        .background(.white, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .opacity(all != .idle && working.contains(o.id) ? 0.7 : 1)
        .accessibilityElement(children: .contain)
    }

    // MARK: - รับ

    private func take(_ o: ShopOrder) async -> Bool {
        Chime.shared.stop()
        working.insert(o.id)
        let ok = await store.post(o, "confirm-payment")
        working.remove(o.id)
        if ok { count += 1 } else { failed.insert(o.id) }
        return ok
    }

    /// การ์ดที่รับแล้วพับหายก่อน แล้วค่อยดึงรายการใหม่
    private func drop(_ list: [ShopOrder]) async {
        withAnimation(Motion.move) {
            accepted.formUnion(list.map(\.id))
            failed.subtract(list.map(\.id))
        }
        if waiting.isEmpty { await close(count > 1 ? "รับครบทุกออเดอร์แล้ว" : "รับออเดอร์แล้ว") } else { await store.resync() }
    }

    /// ไม่มีคำสั่งรับรวมในหลังบ้าน: ยืนยันทีละใบ ใบที่ไม่ผ่านอยู่ต่อ และบอกว่าใบไหน
    private func takeAll(_ list: [ShopOrder]) {
        guard all == .idle, !list.isEmpty else { return }
        Chime.shared.stop()
        all = .busy
        failed = []
        working = Set(list.map(\.id))
        Task {
            var ok: [ShopOrder] = [], bad: [ShopOrder] = []
            for o in list { if await store.post(o, "confirm-payment", quiet: true) { ok.append(o) } else { bad.append(o) } }
            count += ok.count
            working = []
            if bad.isEmpty {
                Haptic.success()
                Chime.shared.play(.done)
                all = .done
                try? await Task.sleep(nanoseconds: 600_000_000)
                withAnimation(Motion.move) { accepted.formUnion(ok.map(\.id)) }
                let left = waiting.count
                await close(left > 0 ? "รับแล้ว \(ok.count) ใบ เหลือตรวจสลิป \(left)" : "รับครบทุกออเดอร์แล้ว")
            } else {
                Haptic.error()
                Chime.shared.play(.error)
                failed = Set(bad.map(\.id))
                withAnimation(Motion.move) { accepted.formUnion(ok.map(\.id)) }
                Toast.show((ok.isEmpty ? "" : "รับแล้ว \(ok.count) ใบ ") + "ยังไม่ได้รับ " + bad.map { "#\($0.code)" }.joined(separator: " "))
                await store.resync()
            }
            all = .idle
        }
    }

    private func close(_ text: String) async {
        desk.lane = .cooking
        router.tab = .home
        router.home = []
        Toast.show(text, good: true)
        withAnimation(Motion.move) { store.silence() }
        await store.resync()
    }

    private func slip(_ o: ShopOrder) {
        store.silence()
        router.slip = o.id
    }

    private func chat(_ o: ShopOrder) {
        store.silence()
        router.openChat(o.id)
    }
}
