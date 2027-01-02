import SwiftUI

/// หน้าร้านที่ลูกค้าเห็น: การ์ดในหน้าแรก เมนูแนะนำ และสิ่งที่ยังขาด · เว็บ: pages/FrontPage.tsx
struct FrontPage: View {
    @StateObject private var list = Loader<ShopFront>("/shop/front")
    @EnvironmentObject private var store: ShopStore
    @Environment(\.openURL) private var openURL
    @State private var all = false
    /// เมนูที่ไม่มีรูปที่โชว์ก่อนกดดูทั้งหมด
    private static let short = 5

    var body: some View {
        Page(title: "หน้าร้านที่ลูกค้าเห็น", refresh: { await list.load() }) {
            if let f = list.data, let shop = store.shop {
                ErrorBanner(message: list.error)
                if !f.listed { NoteBox(text: "ตอนนี้ลูกค้ายังไม่เห็นร้านในรายการ ทักทีมงานได้ในแชทแอดมิน", tone: .warn) }
                if f.menus == 0 { PintoEmpty(title: "ยังไม่มีเมนู", sub: "เพิ่มเมนูแล้วจะเห็นว่าลูกค้าเห็นอะไรก่อน") } else {
                    home(f, shop)
                    if !f.recommended.isEmpty { best(f) }
                }
                if !f.has.all || !f.noPhoto.isEmpty { todo(f) }
                Button { openURL(Config.customerOrigin.appendingPathComponent("s/\(shop.id)")) } label: { Label("เปิดหน้าร้านจริง", systemImage: "safari") }
                    .buttonStyle(PhoneButtonStyle(height: 54, size: 17))
            } else {
                LoadingOrError(error: list.error) { await list.load() }
            }
        }
        .toolbar { ToolbarItem(placement: .principal) { Text("หน้าร้านที่ลูกค้าเห็น").font(.b(17, .bold)).lineLimit(1).accessibilityAddTraits(.isHeader) } }
        .toolbarRole(.editor)
        .foregroundStyle(Theme.ink)
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        // กลับมาจากหน้าใส่รูปแล้วรายการต้องใหม่
        .onAppear { Task { await list.load() } }
    }

    private func head(_ s: String) -> some View { Text(s).font(.b(17, .bold)).accessibilityAddTraits(.isHeader) }
    private func sub(_ s: String) -> some View { Text(s).font(.b(14)).foregroundStyle(Theme.muted) }

    private func home(_ f: ShopFront, _ shop: MyShop) -> some View {
        PhoneCard {
            head("การ์ดในหน้าแรก")
            VStack(alignment: .leading, spacing: 12) {
                HStack(spacing: 12) {
                    RemoteImage(path: thumb(shop.imageUrl), icon: "storefront").frame(width: 64, height: 64).clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                    VStack(alignment: .leading, spacing: 0) {
                        Text(shop.name).font(.b(16, .semibold))
                        if let d = shop.description, !d.isEmpty { sub(d).lineLimit(1) }
                        sub(f.rating.map { "★ " + String(format: "%.1f", $0) + " (\(f.ratingCount ?? 0))" } ?? "★ ใหม่")
                    }
                }
                if !f.top.isEmpty {
                    HStack(alignment: .top, spacing: 8) {
                        ForEach(f.top) { m in
                            VStack(alignment: .leading, spacing: 2) {
                                RemoteImage(path: thumb(m.imageUrl)).aspectRatio(1, contentMode: .fit).clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                                Text(m.name).font(.b(13)).lineLimit(2)
                                Text(baht(m.price)).font(.b(13, .semibold))
                            }
                            .frame(maxWidth: 160, alignment: .leading)
                            .accessibilityElement(children: .combine)
                        }
                    }
                }
            }
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(Theme.line))
            sub(f.top.isEmpty ? "ทุกเมนูหมดอยู่ การ์ดจึงไม่มีเมนู เปิดขายแล้วจะขึ้นเอง" : "ระบบเลือก 3 เมนูที่ขายดีใน 30 วัน เมนูที่หมดไม่ขึ้น เปลี่ยนตามยอดขายเอง")
            ForEach(f.top) { m in
                PhoneLine()
                HStack(alignment: .top, spacing: 12) {
                    Text(m.name).font(.b(15))
                    Spacer(minLength: 0)
                    sub((m.sold ?? 0) > 0 ? "ขายได้ \(num(m.sold ?? 0)) จาน" : "ยังไม่ขายใน 30 วัน ใช้ลำดับในเมนู").multilineTextAlignment(.trailing)
                }
                .accessibilityElement(children: .combine)
            }
        }
    }

    private func best(_ f: ShopFront) -> some View {
        PhoneCard {
            head("เมนูแนะนำในหน้าร้าน")
            sub((f.recommended.first?.reviews ?? 0) > 0 ? "นับจากออเดอร์ที่ลูกค้าให้ 4 ถึง 5 ดาว" : "ยังไม่มีเมนูที่ได้ 4 ถึง 5 ดาวและเปิดขายอยู่ ระบบใช้เมนูขายดีแทน")
            ForEach(f.recommended) { m in
                HStack(spacing: 12) {
                    RemoteImage(path: thumb(m.imageUrl)).frame(width: 52, height: 52).clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                    VStack(alignment: .leading, spacing: 0) {
                        Text(m.name).font(.b(16, .semibold))
                        if let n = m.reviews, n > 0 { sub("ได้ดาวดีจาก \(num(n)) ออเดอร์") }
                    }
                    Spacer(minLength: 0)
                    Text(baht(m.price)).font(.b(15, .semibold))
                }
                .accessibilityElement(children: .combine)
            }
        }
    }

    private func todo(_ f: ShopFront) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            head("เพิ่มแล้วลูกค้าเห็นชัดขึ้น").padding(.horizontal, 4)
            if !f.has.all {
                PhoneGroup {
                    if !f.has.cover { link(.info, "ใส่รูปหน้าร้าน", "ขึ้นในหน้าแรกและหัวหน้าร้าน") }
                    if !f.has.pin { link(.info, "ปักหมุดร้าน", "ลูกค้าเห็นระยะทางและกดนำทางมาได้") }
                    if !f.has.hours { link(.hours, "ตั้งเวลาเปิด-ปิด", "ลูกค้าเห็นเวลาเปิดของแต่ละวัน") }
                    if !f.has.about { link(.info, "บอกว่าร้านขายอะไร", "ขึ้นใต้ชื่อร้าน") }
                }
            }
            if !f.noPhoto.isEmpty {
                PhoneGroup {
                    PhoneRow(icon: "camera", title: "ยังไม่มีรูป \(f.noPhoto.count) จาก \(f.menus) เมนู", sub: "แตะเมนูเพื่อใส่รูป", chevron: false)
                    ForEach(all ? f.noPhoto : Array(f.noPhoto.prefix(Self.short))) { m in
                        PhoneLine()
                        NavigationLink(value: Route.phone(.item(m.id))) { PhoneRow(title: m.name, value: m.first ? "ลูกค้าเห็นก่อน" : nil, hot: m.first) }
                    }
                    if !all, f.noPhoto.count > Self.short {
                        PhoneLine()
                        Button { withAnimation(Motion.move) { all = true } } label: { PhoneRow(title: "ดูอีก \(f.noPhoto.count - Self.short) เมนู", chevron: false) }
                    }
                }
            }
        }
    }

    private func link(_ section: ShopSection, _ title: String, _ why: String) -> some View {
        NavigationLink(value: Route.phone(.shopForm(section))) { PhoneRow(title: title, sub: why) }
    }
}

/// สรุปรีวิว: คะแนนเฉลี่ย จำนวนแต่ละดาว และป้ายที่ลูกค้าแตะ (ลูกค้าเห็นตัวเลขเดียวกัน)
struct ReviewSummary: View {
    let data: ReviewsResponse

    var body: some View {
        if let r = data.rating {
            let stars = data.summary?.stars ?? [], total = stars.reduce(0, +)
            PhoneCard(spacing: 12) {
                HStack(spacing: 20) {
                    VStack(spacing: 0) {
                        Text(String(format: "%.1f", r)).font(.b(42, .bold))
                        Text("\(data.ratingCount ?? 0) รีวิว").font(.b(14)).foregroundStyle(Theme.muted)
                    }
                    .fixedSize()
                    .accessibilityElement(children: .combine)
                    if stars.count == 5, total > 0 {
                        VStack(spacing: 5) {
                            ForEach([5, 4, 3, 2, 1], id: \.self) { n in
                                HStack(spacing: 8) {
                                    Text("\(n)").frame(width: 10)
                                    GeometryReader { g in
                                        Capsule().fill(Theme.hair).overlay(alignment: .leading) { Capsule().fill(Color(hex: 0xF59E0B)).frame(width: g.size.width * CGFloat(stars[n - 1]) / CGFloat(total)) }
                                    }
                                    .frame(height: 7)
                                    Text("\(stars[n - 1])").frame(minWidth: 16, alignment: .trailing)
                                }
                                .font(.b(13)).monospacedDigit().foregroundStyle(Theme.muted)
                                .accessibilityElement(children: .ignore)
                                .accessibilityLabel("\(n) ดาว \(stars[n - 1]) รีวิว")
                            }
                        }
                        .frame(maxWidth: 360)
                    }
                }
                ReviewTags(tags: ReviewsResponse.tagNames.compactMap { k, name in data.summary?.tags[k].map { "\(name) \($0)" } })
            }
        }
    }
}

/// กรองรีวิวของร้าน: ทั้งหมด · รอร้านตอบ · 3 ดาวลงไป
struct ReviewFilter: View {
    enum Show: Hashable { case all, left, low }
    let data: ReviewsResponse
    @Binding var show: Show

    static func pick(_ data: ReviewsResponse, _ show: Show) -> [ReviewsResponse.Review] {
        let out = data.reviews.filter { show == .all || (show == .left ? data.waits($0) : $0.rating <= 3) }
        // ตอบครบแล้วช่องนั้นหายไป: กลับไปดูทั้งหมด
        return out.isEmpty ? data.reviews : out
    }

    var body: some View {
        let left = data.reviews.filter(data.waits).count, low = data.reviews.filter { $0.rating <= 3 }.count
        if left + low > 0 {
            FlowLayout {
                Chip(title: "ทั้งหมด", on: show == .all) { show = .all }
                if left > 0 { Chip(title: "รอร้านตอบ \(left)", on: show == .left) { show = .left } }
                if low > 0 { Chip(title: "3 ดาวลงไป \(low)", on: show == .low) { show = .low } }
            }
        }
    }
}
