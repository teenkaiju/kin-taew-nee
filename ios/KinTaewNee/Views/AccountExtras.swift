import SwiftUI

/// ประวัติการจ่ายรายเดือน (เหมือน PaymentsPage บนเว็บ) · แตะดูใบเสร็จ
struct PaymentsView: View {
    @State private var month: String?
    @State private var data: PaymentsHistory?
    @State private var error: String?

    private static func monthName(_ m: String, short: Bool = false) -> String {
        let p = DateFormatter()
        p.locale = Locale(identifier: "en_US_POSIX"); p.timeZone = TimeZone(identifier: "UTC"); p.dateFormat = "yyyy-MM"
        guard let d = p.date(from: m) else { return m }
        let f = DateFormatter()
        f.locale = Locale(identifier: "th_TH"); f.timeZone = TimeZone(identifier: "UTC"); f.dateFormat = short ? "MMM yy" : "MMMM yyyy"
        return f.string(from: d)
    }

    private static func tag(_ o: PaymentsHistory.Row) -> String {
        if o.refundStatus == "done" { return "คืนเงินแล้ว" }
        if o.refundStatus != nil { return "กำลังคืนเงิน" }
        if o.status == "rejected" || o.status == "cancelled" { return "ยกเลิก" }
        if o.status == "completed" { return "สำเร็จ" }
        if o.paidAt == nil { return "รอร้านยืนยัน" }
        return "กำลังทำ"
    }

    var body: some View {
        List {
            if let error { Section { ErrorBanner(message: error) } }
            if let d = data {
                Section {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(Self.monthName(d.month)).font(.kSubheadline).foregroundStyle(Theme.muted)
                            Text("\(d.orders.count) ออเดอร์" + (d.refunded > 0 ? " · คืนเงินแล้ว \(baht(d.refunded))" : ""))
                                .font(.kFootnote).foregroundStyle(Theme.muted)
                        }
                        Spacer()
                        Text(baht(d.spent)).font(.kTitle2.bold())
                    }
                    let months = d.months.contains(d.month) ? d.months : [d.month] + d.months
                    if months.count > 1 {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                ForEach(months, id: \.self) { m in Chip(title: Self.monthName(m, short: true), on: m == d.month) { month = m } }
                            }
                        }
                    }
                }
                Section {
                    if d.orders.isEmpty {
                        Text("ยังไม่มีการจ่ายเดือนนี้").foregroundStyle(Theme.muted)
                    }
                    ForEach(d.orders) { o in
                        NavigationLink(value: o.paidAt != nil ? Route.receipt(o.id) : Route.order(o.id)) {
                            HStack {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(o.shopName)
                                    Text("\(Self.day(o.createdAt)) · #\(o.code)").font(.kFootnote).foregroundStyle(Theme.muted)
                                }
                                Spacer()
                                VStack(alignment: .trailing, spacing: 2) {
                                    Text(baht(o.total)).fontWeight(.semibold)
                                    Tag(text: Self.tag(o))
                                }
                            }
                        }
                    }
                } footer: {
                    Text("แตะรายการเพื่อดูใบเสร็จ · นับเฉพาะออเดอร์ที่จ่ายแล้ว")
                }
            } else if error == nil {
                ProgressView().frame(maxWidth: .infinity)
            }
        }
        .navigationTitle("ประวัติการจ่าย")
        .navigationBarTitleDisplayMode(.inline)
        .task(id: month) {
            data = nil
            do {
                data = try await APIClient.shared.get("/orders/history" + (month.map { "?month=\($0)" } ?? ""))
                error = nil
            } catch { self.error = error.localizedDescription }
        }
    }

    private static func day(_ sec: Int) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "th_TH")
        f.dateFormat = "d MMM"
        return f.string(from: Date(timeIntervalSince1970: TimeInterval(sec)))
    }
}

/// บัญชีรับเงินคืนที่บันทึกไว้ (แสดงแบบปิดบางส่วน) · ลบได้
struct SavedRefundAccountSection: View {
    @State private var saved: SavedRefundAccount?
    @State private var ask = false
    @State private var error: String?

    var body: some View {
        Group {
            if let s = saved {
                Section {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(s.channel == "promptpay" ? "พร้อมเพย์ \(s.accountHint ?? "")" : "\(s.bank ?? "") \(s.accountHint ?? "")")
                        Text(s.accountName).font(.kFootnote).foregroundStyle(Theme.muted)
                    }
                    Button("ลบบัญชีรับเงินคืน", role: .destructive) { ask = true }
                    if let error { ErrorBanner(message: error) }
                } header: {
                    Text("บัญชีรับเงินคืน")
                } footer: {
                    Text("ใช้ตอนร้านต้องโอนเงินคืน กรอกครั้งเดียวไม่ต้องกรอกใหม่")
                }
                .confirmationDialog("ลบบัญชีรับเงินคืน?", isPresented: $ask, titleVisibility: .visible) {
                    Button("ลบ", role: .destructive) {
                        Task {
                            do { try await APIClient.shared.delete("/account/refund-account"); saved = nil } catch { self.error = error.localizedDescription }
                        }
                    }
                } message: { Text("ครั้งหน้าที่ต้องรับเงินคืนจะต้องกรอกใหม่") }
            }
        }
        .task { saved = try? await APIClient.shared.get("/account/refund-account", as: SavedRefundResponse.self).saved }
    }
}
