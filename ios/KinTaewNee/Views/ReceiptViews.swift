import SwiftUI

// ใบเสร็จของลูกค้า (แบบ docs/design/receipt · คู่กับ src/features/customer/receipt บนเว็บ)
// ยอดมาจากหลังบ้านทั้งหมด (OrderDetail.receipt) แอปไม่คิดเอง · รูปที่บันทึกวาดในเครื่องจาก ReceiptPaper ตัวเดียวกับบนจอ

private enum ReceiptDate {
    private static func text(_ sec: Int, _ format: String, _ zone: TimeZone = AcctFormat.bangkok) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "th_TH"); f.timeZone = zone; f.dateFormat = format
        return f.string(from: Date(timeIntervalSince1970: TimeInterval(sec)))
    }

    static var now: Int { Int(Date().timeIntervalSince1970) }
    static func time(_ sec: Int) -> String { text(sec, "HH:mm") }

    /// "30 ธ.ค." · คนละปี = "30 ธ.ค. 2568"
    static func day(_ sec: Int) -> String {
        text(sec, AcctFormat.monthKey(sec).prefix(4) == AcctFormat.monthKey(now).prefix(4) ? "d MMM" : "d MMM yyyy")
    }

    static func full(_ sec: Int) -> String { day(sec) + " " + time(sec) }

    /// หัวกลุ่มวันในรายการ
    static func group(_ sec: Int) -> String {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = AcctFormat.bangkok
        let d = Date(timeIntervalSince1970: TimeInterval(sec))
        if cal.isDateInToday(d) { return "วันนี้" }
        if cal.isDateInYesterday(d) { return "เมื่อวาน" }
        return day(sec)
    }

    /// "2026-12" → "ธ.ค. 2569"
    static func month(_ key: String) -> String {
        let p = DateFormatter()
        p.locale = Locale(identifier: "en_US_POSIX"); p.timeZone = AcctFormat.bangkok; p.dateFormat = "yyyy-MM"
        guard let d = p.date(from: key) else { return key }
        return text(Int(d.timeIntervalSince1970), "MMM yyyy")
    }
}

// MARK: - เนื้อหา

/// คำและยอดบนใบเสร็จ (ชุดเดียวกับ receipt/model.ts)
struct ReceiptModel {
    enum Tone { case ok, wait, off }
    struct Line: Identifiable {
        let id: Int
        let name: String
        var sub: String? = nil
        let price: String
    }

    let code: String
    let shop: String
    let amount: String
    /// คืนครบแล้ว: ขีดฆ่ายอด
    let struck: Bool
    let status: String
    let tone: Tone
    let items: [Line]
    let extras: [Line]
    let fees: [Line]
    let meta: [Line]

    init(_ d: OrderDetail, _ r: OrderReceipt) {
        let o = d.order
        // ร้านไม่พบเงินออเดอร์ มีแค่ส่วนเพิ่มที่เข้าแล้ว: ไม่ใส่รายการที่ไม่ได้จ่าย
        let main = r.orderPaid > 0 || o.total == 0
        code = o.code
        shop = d.shop.name
        amount = baht(r.paid)
        let part = r.refundAmount.flatMap { $0 < r.paid ? baht($0) : nil }
        struck = r.state == "refunded" && part == nil
        switch r.state {
        case "refunding": (tone, status) = (.wait, "รอเงินคืน" + (part.map { " " + $0 } ?? ""))
        case "refunded": (tone, status) = (.off, "คืนเงินแล้ว " + [part, r.refundedAt.map(ReceiptDate.full)].compactMap { $0 }.joined(separator: " · "))
        case "free": (tone, status) = (.ok, "ไม่มีค่าใช้จ่าย")
        default: (tone, status) = (.ok, "จ่ายแล้ว")
        }
        items = !main ? [] : d.items.enumerated().map { n, i in
            Line(id: n, name: "\(i.name) ×\(i.qty)", sub: i.optionsText.flatMap { $0.isEmpty ? nil : $0 }, price: baht(i.price * i.qty))
        }
        extras = r.extras.enumerated().map { n, i in Line(id: n, name: "\(i.name) ×\(i.qty)", price: baht(i.price * i.qty)) }
        var fees: [(String, String)] = []
        if main {
            if let f = o.deliveryFee, f > 0 { fees.append(("ค่าส่ง", baht(f))) }
            if let x = o.discount, x > 0 { fees.append((["ส่วนลด", o.discountCode ?? ""].filter { !$0.isEmpty }.joined(separator: " "), "−" + baht(x))) }
            if let x = o.promoDiscount, x > 0 { fees.append(("ส่วนลดโปรโมชัน", "−" + baht(x))) }
            if r.orderPaid < o.total { fees.append(("โอนมาไม่ครบ", "−" + baht(o.total - r.orderPaid))) }
        }
        self.fees = fees.enumerated().map { Line(id: $0, name: $1.0, price: $1.1) }
        var meta = [("ออเดอร์", "#\(o.code)"), (r.state == "free" ? "สั่งเมื่อ" : "จ่ายเมื่อ", ReceiptDate.full(r.paidAt))]
        if let by = r.cancelledBy {
            meta.append((by == "shop" ? "ร้านยกเลิก" : "คุณยกเลิก", r.reason.flatMap { $0.isEmpty ? nil : $0 } ?? "ไม่ได้บอกเหตุผล"))
        } else if r.state != "free" {
            meta.append(("จ่ายด้วย", o.payMethod == "payshop" ? "เป๋าตัง" : "พร้อมเพย์"))
        }
        self.meta = meta.enumerated().map { Line(id: $0, name: $1.0, price: $1.1) }
    }
}

// MARK: - กระดาษ

/// ใบเสร็จ 1 ใบ · ใช้ทั้งบนจอและวาดเป็นรูป
struct ReceiptPaper: View {
    let v: ReceiptModel
    var side: CGFloat = 24

    var body: some View {
        VStack(spacing: 0) {
            head
            ReceiptTear(tint: true)
            middle
            ReceiptTear(tint: false)
            VStack(spacing: 6) {
                ForEach(v.meta) { l in
                    HStack(alignment: .top, spacing: 16) {
                        Text(l.name).foregroundStyle(Theme.muted).fixedSize()
                        Text(l.price).foregroundStyle(Theme.ink).multilineTextAlignment(.trailing).frame(maxWidth: .infinity, alignment: .trailing)
                    }
                    .accessibilityElement(children: .combine)
                }
            }
            .font(.kSubheadline)
            .padding(.horizontal, side).padding(.top, 12).padding(.bottom, 24)
            .frame(maxWidth: .infinity)
            .background(Theme.surface)
        }
        .monospacedDigit()
        .fixedSize(horizontal: false, vertical: true)
        .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
    }

    private var head: some View {
        VStack(spacing: 0) {
            HStack(spacing: 7) {
                Image("ReceiptPinto").resizable().scaledToFit().frame(height: 24)
                Image("ReceiptName").resizable().scaledToFit().frame(height: 19)
            }
            .foregroundStyle(Theme.brandText)
            .padding(.bottom, 16)
            .accessibilityElement()
            .accessibilityLabel("กินแถวนี้")
            Text(v.shop).font(.kHeadline).foregroundStyle(Theme.ink)
            Text(v.amount).font(.noto(44, .largeTitle, .semibold))
                .strikethrough(v.struck)
                .foregroundStyle(v.struck ? Theme.muted : Theme.ink)
                .lineLimit(1).minimumScaleFactor(0.5)
            Text(v.status).font(.kSubheadline.weight(.semibold))
                .foregroundStyle(v.tone == .ok ? Theme.receiptOk : v.tone == .wait ? Theme.brandText : Theme.muted)
        }
        .multilineTextAlignment(.center)
        .padding(.horizontal, side).padding(.top, 20).padding(.bottom, 18)
        .frame(maxWidth: .infinity)
        .background(Theme.receiptHead)
    }

    private var middle: some View {
        VStack(alignment: .leading, spacing: 16) {
            if !v.items.isEmpty {
                VStack(spacing: 10) { ForEach(v.items) { row($0) } }
            }
            if !v.extras.isEmpty {
                VStack(alignment: .leading, spacing: 2) {
                    Text("เพิ่มในแชท").font(.kFootnote).foregroundStyle(Theme.muted).accessibilityAddTraits(.isHeader)
                    VStack(spacing: 10) { ForEach(v.extras) { row($0) } }
                }
            }
            if !v.fees.isEmpty {
                VStack(spacing: 6) {
                    Theme.line.frame(height: 1).padding(.bottom, 10)
                    ForEach(v.fees) { row($0) }
                }
                .font(.kSubheadline).foregroundStyle(Theme.muted)
            }
        }
        .font(.kCallout).foregroundStyle(Theme.ink)
        .padding(.horizontal, side).padding(.top, 14).padding(.bottom, 22)
        .frame(maxWidth: .infinity)
        .background(Theme.surface)
    }

    private func row(_ l: ReceiptModel.Line) -> some View {
        HStack(alignment: .top, spacing: 16) {
            VStack(alignment: .leading, spacing: 0) {
                Text(l.name)
                if let sub = l.sub { Text(sub).font(.kFootnote).foregroundStyle(Theme.muted) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            Text(l.price).fixedSize()
        }
        .accessibilityElement(children: .combine)
    }
}

/// รอยฉีก: เว้าสองข้างจริง (เห็นพื้นหลังทะลุ) และเส้นประ
private struct ReceiptTear: View {
    let tint: Bool
    var body: some View {
        VStack(spacing: 0) {
            tint ? Theme.receiptHead : Theme.surface
            Theme.surface
        }
        .clipShape(Notches())
        .overlay {
            Dash().stroke(Theme.receiptDash, style: StrokeStyle(lineWidth: 2, dash: [6, 4])).padding(.horizontal, 20)
        }
        .frame(height: 20)
        .accessibilityHidden(true)
    }

    private struct Notches: Shape {
        func path(in r: CGRect) -> Path {
            let c = r.height / 2
            var p = Path()
            p.move(to: CGPoint(x: r.minX, y: r.minY))
            p.addLine(to: CGPoint(x: r.maxX, y: r.minY))
            p.addArc(center: CGPoint(x: r.maxX, y: r.midY), radius: c, startAngle: .degrees(-90), endAngle: .degrees(90), clockwise: true)
            p.addLine(to: CGPoint(x: r.minX, y: r.maxY))
            p.addArc(center: CGPoint(x: r.minX, y: r.midY), radius: c, startAngle: .degrees(90), endAngle: .degrees(-90), clockwise: true)
            p.closeSubpath()
            return p
        }
    }

    private struct Dash: Shape {
        func path(in r: CGRect) -> Path {
            Path { p in
                p.move(to: CGPoint(x: r.minX, y: r.midY))
                p.addLine(to: CGPoint(x: r.maxX, y: r.midY))
            }
        }
    }
}

/// รูปที่บันทึกและแชร์: กระดาษบนพื้นเทา สว่างเสมอ ขนาดตัวหนังสือคงที่ ไม่ตามการตั้งค่าเครื่อง
private struct ReceiptPicture: View {
    let v: ReceiptModel
    var body: some View {
        VStack(spacing: 12) {
            ReceiptPaper(v: v)
            Text("ไม่ใช่ใบกำกับภาษี").font(.kFootnote).foregroundStyle(Theme.muted)
        }
        .padding(.horizontal, 21).padding(.top, 21).padding(.bottom, 18)
        .background(Theme.bgSoft)
        .dynamicTypeSize(.large)
    }
}

// MARK: - หน้าใบเสร็จ

/// ใบเสร็จของออเดอร์ · บันทึกเป็นรูป (วาดในเครื่อง) · แชร์
struct ReceiptView: View {
    let orderId: String
    /// อยู่ในช่องขวาของหน้ารายการใบเสร็จ: ไม่มีหัวหน้าของตัวเอง
    var embedded = false
    @Environment(\.screen) private var screen
    @State private var data: OrderDetail?
    @State private var error: String?
    @State private var image: UIImage?
    @State private var toast: String?
    @State private var denied = false

    private var model: ReceiptModel? { data.flatMap { d in d.receipt.map { ReceiptModel(d, $0) } } }

    var body: some View {
        if embedded { page } else { page.phoneBar("ใบเสร็จ") }
    }

    private var page: some View {
        ScrollView {
            VStack(spacing: 18) {
                if let error {
                    LoadError(message: error) { await load() }
                } else if let v = model {
                    ReceiptPaper(v: v, side: screen.wide ? 32 : 24)
                    if screen.wide { actions(v, height: 44, full: false) }
                } else if let d = data {
                    Text(["cancelled", "rejected"].contains(d.order.status) ? "ออเดอร์นี้ไม่มีใบเสร็จ" : "ใบเสร็จออกได้หลังร้านยืนยันเงินเข้า")
                        .font(.kCallout).foregroundStyle(Theme.muted).multilineTextAlignment(.center).padding(.top, 56)
                } else {
                    ProgressView().padding(.top, 60)
                }
            }
            .frame(maxWidth: 420)
            .padding(.horizontal, 16).padding(.top, 8).padding(.bottom, 24)
            .frame(maxWidth: .infinity)
            .overlay(alignment: .top) { if !screen.wide { PintoPull() } }
        }
        .refreshable { if screen.wide { await load() } else { await PintoPull.hold { await load() } } }
        .background(Theme.bgSoft)
        // ก่อน safeAreaInset: ข้อความลอยเหนือปุ่ม ไม่ทับปุ่ม
        .toast($toast)
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if !screen.wide, error == nil, let v = model {
                actions(v, height: 50, full: true)
                    .padding(.horizontal, 16).padding(.top, 20).padding(.bottom, 10)
                    .background { LinearGradient(stops: [.init(color: Theme.bgSoft.opacity(0), location: 0), .init(color: Theme.bgSoft, location: 0.3)], startPoint: .top, endPoint: .bottom).ignoresSafeArea(edges: .bottom) }
            }
        }
        .confirm("บันทึกรูปไม่สำเร็จ", isPresented: $denied) {
            Button("เปิดการตั้งค่า") { if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) } }
            Button("ปิด", role: .cancel) {}
        } message: { Text("อนุญาตให้แอปเพิ่มรูปได้ที่ การตั้งค่า > กินแถวนี้ > รูปภาพ") }
        .task { await load() }
    }

    private func actions(_ v: ReceiptModel, height: CGFloat, full: Bool) -> some View {
        HStack(spacing: 10) {
            Button { save() } label: { Label("บันทึกรูป", systemImage: "arrow.down.to.line") }
                .buttonStyle(ReceiptButton(height: height, full: full))
            if let image {
                let picture = Image(uiImage: image)
                ShareLink(item: picture, preview: SharePreview("ใบเสร็จ #\(v.code)", image: picture)) { Label("แชร์", systemImage: "square.and.arrow.up") }
                    .buttonStyle(ReceiptButton(main: full, height: height, full: full))
            }
        }
    }

    private func save() {
        guard let image else { return }
        Task {
            if await PhotoSaver.save(image) { toast = "บันทึกรูปแล้ว" } else { denied = true }
        }
    }

    private func load() async {
        do {
            let d: OrderDetail = try await APIClient.shared.get("/orders/\(orderId)")
            guard !Task.isCancelled else { return }
            if d.receiptDown == true { error = "เปิดใบเสร็จเก่ายังไม่ได้ตอนนี้ ลองใหม่อีกครั้ง"; return }
            image = d.receipt.flatMap { snapshot(ReceiptPicture(v: ReceiptModel(d, $0)), width: 400) }
            data = d
            error = nil
        } catch is CancellationError {
        } catch {
            if !Task.isCancelled, data == nil { self.error = error.localizedDescription }
        }
    }
}

private struct ReceiptButton: ButtonStyle {
    var main = false
    let height: CGFloat
    let full: Bool
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.noto(full ? 16 : 15, .headline, .semibold)).lineLimit(1).minimumScaleFactor(0.8)
            .padding(.horizontal, 18)
            .frame(maxWidth: full ? .infinity : nil, minHeight: height)
            .foregroundStyle(main ? .white : Theme.ink)
            .background(main ? Theme.brand : Theme.surface, in: Capsule())
            .contentShape(Capsule())
            .opacity(configuration.isPressed ? 0.7 : 1)
    }
}

// MARK: - รายการใบเสร็จ

/// บัญชี → ใบเสร็จ: ยอดของเดือน เลือกเดือน รายการตามวันที่จ่าย · ช่องกว้างพอ = รายการซ้าย ใบเสร็จขวา
struct ReceiptsView: View {
    @Environment(\.screen) private var screen
    @State private var month = AcctFormat.monthKey(ReceiptDate.now)
    @State private var months: [String] = []
    @State private var data: PaymentsHistory?
    @State private var error: String?
    @State private var picked: String?

    private var split: Bool { screen.wide && screen.pane >= 700 }
    private var rows: [PaymentsHistory.Row] { (data?.orders ?? []).filter { $0.receiptState != nil } }

    var body: some View {
        Group {
            if split {
                HStack(spacing: 0) {
                    list.frame(width: 320)
                    Group {
                        if let id = rows.contains(where: { $0.id == picked }) ? picked : rows.first?.id {
                            ReceiptView(orderId: id, embedded: true).id(id)
                        } else {
                            Color.clear
                        }
                    }
                    .frame(maxWidth: .infinity)
                }
            } else {
                list
            }
        }
        .background(Theme.bgSoft)
        .phoneBar("ใบเสร็จ")
        .task(id: month) { await load() }
    }

    private var list: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                top
                if let error, data == nil {
                    LoadError(message: error) { await load() }
                } else if data == nil {
                    ProgressView().frame(maxWidth: .infinity).padding(.top, 60)
                } else if rows.isEmpty {
                    Text("ยังไม่มีใบเสร็จเดือนนี้").font(.kCallout).foregroundStyle(Theme.muted)
                        .frame(maxWidth: .infinity).padding(.top, 120)
                } else {
                    ForEach(days, id: \.name) { day($0.name, $0.rows) }
                }
                if data?.partial == true {
                    Text("ใบเสร็จเก่ายังโหลดไม่ครบ ยอดอาจน้อยกว่าจริง ลองเปิดใหม่อีกครั้ง").font(.kFootnote).foregroundStyle(Theme.muted).padding(.horizontal, 4)
                }
            }
            .frame(maxWidth: 520)
            .padding(.horizontal, 16).padding(.top, 8).padding(.bottom, 24)
            .frame(maxWidth: .infinity)
            .overlay(alignment: .top) { if !screen.wide { PintoPull() } }
        }
        .refreshable { if screen.wide { await load() } else { await PintoPull.hold { await load() } } }
    }

    private var top: some View {
        HStack(alignment: .bottom, spacing: 12) {
            VStack(alignment: .leading, spacing: 0) {
                Text(month == AcctFormat.monthKey(ReceiptDate.now) ? "จ่ายเดือนนี้" : "จ่ายไป").font(.kFootnote).foregroundStyle(Theme.muted)
                Text(data.map { baht($0.spent) } ?? "–").font(.noto(34, .largeTitle, .semibold)).monospacedDigit().foregroundStyle(Theme.ink)
                    .lineLimit(1).minimumScaleFactor(0.5)
            }
            .accessibilityElement(children: .combine)
            Spacer(minLength: 0)
            Menu {
                Picker("เลือกเดือน", selection: $month) {
                    ForEach(options, id: \.self) { Text(ReceiptDate.month($0)).tag($0) }
                }
            } label: {
                HStack(spacing: 6) {
                    Text(ReceiptDate.month(month)).font(.noto(15, .callout, .semibold))
                    Image(systemName: "chevron.down").font(.system(size: 13, weight: .semibold))
                }
                .fixedSize()
                .foregroundStyle(Theme.ink)
                .padding(.leading, 16).padding(.trailing, 14)
                .frame(minHeight: 44)
                .background(Theme.surface, in: Capsule())
                .contentShape(Capsule())
            }
            .accessibilityLabel("เลือกเดือน")
            .accessibilityValue(ReceiptDate.month(month))
        }
        .padding(.horizontal, 4).padding(.bottom, 8)
    }

    private var options: [String] {
        Array(Set([AcctFormat.monthKey(ReceiptDate.now), month] + months)).sorted(by: >)
    }

    private var days: [(name: String, rows: [PaymentsHistory.Row])] {
        var out: [(name: String, rows: [PaymentsHistory.Row])] = []
        for o in rows {
            let name = ReceiptDate.group(o.payAt ?? o.createdAt)
            if out.last?.name == name { out[out.count - 1].rows.append(o) } else { out.append((name, [o])) }
        }
        return out
    }

    private func day(_ name: String, _ rows: [PaymentsHistory.Row]) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(name).font(.kFootnote.weight(.semibold)).foregroundStyle(Theme.muted).padding(.horizontal, 4).accessibilityAddTraits(.isHeader)
            VStack(spacing: 0) {
                ForEach(rows) { o in
                    if o.id != rows.first?.id { Theme.line.frame(height: 1).padding(.horizontal, 16) }
                    if split {
                        let on = o.id == picked || (picked == nil && o.id == self.rows.first?.id)
                        Button { picked = o.id } label: { line(o) }
                            .buttonStyle(ReceiptRowStyle(on: on))
                            .accessibilityAddTraits(on ? .isSelected : [])
                    } else {
                        NavigationLink { ReceiptView(orderId: o.id) } label: { line(o) }.buttonStyle(ReceiptRowStyle())
                    }
                }
            }
            .background(Theme.surface)
            .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
        }
        .padding(.bottom, 4)
    }

    private func line(_ o: PaymentsHistory.Row) -> some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 0) {
                Text(o.shopName).font(.noto(15, .callout, .semibold)).foregroundStyle(Theme.ink).multilineTextAlignment(.leading)
                Text(ReceiptDate.time(o.payAt ?? o.createdAt)).font(.kFootnote).foregroundStyle(Theme.muted)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            VStack(alignment: .trailing, spacing: 0) {
                Text(baht(o.paidTotal ?? o.total)).font(.noto(15, .callout, .semibold)).foregroundStyle(Theme.ink)
                if let note = note(o) { Text(note).font(.kFootnote).foregroundStyle(Theme.muted) }
            }
            .monospacedDigit()
            .fixedSize()
        }
        .padding(.horizontal, 16).padding(.vertical, 8)
        .frame(minHeight: 64)
        .accessibilityElement(children: .combine)
    }

    private func note(_ o: PaymentsHistory.Row) -> String? {
        switch o.receiptState {
        case "refunding": "รอเงินคืน"
        case "refunded": (o.refundAmount ?? 0) < (o.paidTotal ?? 0) ? "คืนเงินแล้ว \(baht(o.refundAmount ?? 0))" : "คืนเงินแล้ว"
        default: nil
        }
    }

    private func load() async {
        let path = "/orders/history?month=\(month)"
        if data?.month != month { data = APIClient.shared.last(path) }
        error = nil
        do {
            let d: PaymentsHistory = try await APIClient.shared.fetch(path)
            guard !Task.isCancelled else { return }
            data = d
            months = d.months
        } catch {
            if !Task.isCancelled { self.error = error.localizedDescription }
        }
    }
}

private struct ReceiptRowStyle: ButtonStyle {
    var on = false
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .contentShape(Rectangle())
            .background(on ? Theme.receiptHead : configuration.isPressed ? Theme.fill : .clear)
    }
}
