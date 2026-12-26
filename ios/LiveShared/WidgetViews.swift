import SwiftUI
import WidgetKit

/// สีของวิดเจ็ต: การ์ดปกติตามโหมดสว่าง/มืดของเครื่อง · พร้อมรับหรือถึงตาลูกค้า = ส้มทั้งใบ
enum WidgetColor {
    static let card = Color(uiColor: .systemBackground)
    static let muted = Color(uiColor: .secondaryLabel)
    static let off = Color(uiColor: .systemGray4)
    static let night = Color(red: 0x1C / 255, green: 0x19 / 255, blue: 0x17 / 255)
}

/// ออเดอร์ตอนนี้ · ไม่มีออเดอร์ = สั่งเหมือนเดิม หรือร้านโปรดที่เปิดอยู่
struct OrderWidgetView: View {
    let snap: WidgetSnap?
    /// ข้อมูลเก่าเกิน 20 นาที: ไม่โชว์จำนวนคิวที่อาจไม่จริงแล้ว
    var stale = false
    let family: WidgetFamily

    private var info: OrderLiveAttributes? {
        snap?.order.map { OrderLiveAttributes(orderId: $0.id, code: $0.code, shopId: "", shopName: $0.shop, method: $0.method) }
    }

    private var words: LiveWords? { info.flatMap { a in snap?.order.map { LiveWords(a, $0.live, stale: stale) } } }

    static func hot(_ s: WidgetSnap?, _ family: WidgetFamily) -> Bool {
        guard let o = s?.order, family == .systemSmall || family == .systemMedium else { return false }
        return ["ready", "answer", "here"].contains(o.live.phase)
    }

    var url: URL {
        if let info { return LiveAction.order.url(info) }
        if let again = snap?.again { return WidgetLink.again(again.id).url }
        return WidgetLink.home.url
    }

    var body: some View {
        switch family {
        case .accessoryCircular: circle
        case .accessoryRectangular: rectangle
        case .systemMedium: medium
        default: small
        }
    }

    private func pinto(_ tiers: Int, _ size: CGFloat, hot: Bool = false) -> some View {
        LivePinto(tiers: tiers, frame: hot ? .white : .primary, full: hot ? .white : .primary, empty: hot ? LiveColor.offBrand : WidgetColor.off, now: hot ? .white : LiveColor.brand, size: size)
    }

    // MARK: เล็ก

    @ViewBuilder
    private var small: some View {
        let hot = Self.hot(snap, family)
        let soft: Color = hot ? LiveColor.onBrand : WidgetColor.muted
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top) {
                pinto(words?.tiers ?? 0, 46, hot: hot)
                Spacer(minLength: 4)
                if let w = words, !w.big.isEmpty, !hot { Text(w.big).font(.system(size: 20, weight: .bold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7) }
            }
            Spacer(minLength: 4)
            if let w = words {
                if hot, !w.big.isEmpty {
                    Text(w.cap).font(.system(size: 13)).foregroundStyle(soft)
                    Text(w.big).font(.system(size: 36, weight: .bold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
                } else { title(w.title) }
                line(snap?.order?.shop ?? "", soft)
            } else if let a = snap?.again {
                title("สั่งเหมือนเดิม")
                line(a.items, soft)
                line(a.shop, soft)
            } else {
                title(snap == nil ? "กินแถวนี้" : "หิวหรือยัง")
                line(snap == nil ? "เปิดแอปเพื่อเริ่มใช้" : "แตะเพื่อเลือกร้าน", soft)
            }
        }
        .foregroundStyle(hot ? Color.white : Color.primary)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }

    private func title(_ t: String) -> some View { Text(t).font(.system(size: 17, weight: .bold)).lineLimit(1).minimumScaleFactor(0.75) }
    private func line(_ t: String, _ c: Color) -> some View { Text(t).font(.system(size: 13)).foregroundStyle(c).lineLimit(1) }

    // MARK: กลาง

    @ViewBuilder
    private var medium: some View {
        if let w = words, let o = snap?.order {
            let hot = Self.hot(snap, family)
            let soft: Color = hot ? LiveColor.onBrand : WidgetColor.muted
            VStack(spacing: 0) {
                HStack(spacing: 12) {
                    pinto(w.tiers, 46, hot: hot)
                    VStack(alignment: .leading, spacing: 0) {
                        Text(w.title).font(.system(size: 18, weight: .bold)).lineLimit(1).minimumScaleFactor(0.75)
                        Text(o.shop).font(.system(size: 14)).foregroundStyle(soft).lineLimit(1)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    if !w.big.isEmpty {
                        VStack(alignment: .trailing, spacing: 0) {
                            Text(w.cap).font(.system(size: 12)).foregroundStyle(soft)
                            Text(w.big).font(.system(size: hot ? 34 : 26, weight: .bold)).monospacedDigit()
                        }
                        .fixedSize()
                    }
                }
                Spacer(minLength: 8)
                VStack(spacing: 6) {
                    LiveBar(tiers: w.tiers, full: hot ? .white : .primary, empty: hot ? LiveColor.offBrand : WidgetColor.off, now: hot ? .white : LiveColor.brand)
                    HStack(spacing: 5) {
                        ForEach(Array(LiveWords.steps(o.method).enumerated()), id: \.offset) { i, name in
                            Text(name).font(.system(size: 12, weight: i == w.tiers - 1 ? .semibold : .regular)).foregroundStyle(i == w.tiers - 1 ? (hot ? Color.white : Color.primary) : soft)
                                .frame(maxWidth: .infinity, alignment: .leading)
                        }
                    }
                    .accessibilityHidden(true)
                }
                if (snap?.more ?? 0) > 0 { Text("และอีก \(snap?.more ?? 0) ออเดอร์").font(.system(size: 12)).foregroundStyle(soft).frame(maxWidth: .infinity, alignment: .leading).padding(.top, 4) }
            }
            .foregroundStyle(hot ? Color.white : Color.primary)
            .accessibilityElement(children: .combine)
        } else if let favs = snap?.favs, !favs.isEmpty {
            VStack(alignment: .leading, spacing: 0) {
                Text("ร้านโปรดที่เปิดอยู่").font(.system(size: 13, weight: .semibold)).foregroundStyle(WidgetColor.muted)
                ForEach(favs) { f in
                    Link(destination: WidgetLink.shop(f.id).url) {
                        HStack {
                            Text(f.name).font(.system(size: 15, weight: .semibold)).foregroundStyle(.primary).lineLimit(1)
                            Spacer(minLength: 8)
                            if !stale { Text(f.queue > 0 ? "รอ \(f.queue) คิว" : "ไม่มีคิว").font(.system(size: 14, weight: .semibold)).foregroundStyle(f.queue > 0 ? Color.orange : Color.green) }
                        }
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .contentShape(Rectangle())
                    }
                    .accessibilityElement(children: .combine)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        } else {
            small
        }
    }

    // MARK: หน้าจอล็อก (ระบบเติมสีเอง)

    private var circle: some View {
        ZStack {
            AccessoryWidgetBackground()
            LivePinto(tiers: words?.tiers ?? 0, frame: .white, full: .white, empty: .white.opacity(0.35), now: .white, size: 40)
        }
        .accessibilityElement()
        .accessibilityLabel(words?.title ?? "กินแถวนี้ ไม่มีออเดอร์")
    }

    private var rectangle: some View {
        HStack(spacing: 8) {
            LivePinto(tiers: words?.tiers ?? 0, frame: .white, full: .white, empty: .white.opacity(0.35), now: .white, size: 40)
            VStack(alignment: .leading, spacing: 0) {
                if let w = words, let o = snap?.order {
                    Text(o.live.phase == "ready" && !w.big.isEmpty ? "รหัสรับ \(w.big)" : w.title).font(.system(size: 16, weight: .bold))
                    Text(o.live.phase != "ready" && !w.big.isEmpty ? w.chip : o.shop).font(.system(size: 14))
                } else {
                    Text(snap?.again == nil ? "กินแถวนี้" : "สั่งเหมือนเดิม").font(.system(size: 16, weight: .bold))
                    Text(snap?.again?.shop ?? "แตะเพื่อเลือกร้าน").font(.system(size: 14))
                }
            }
            .lineLimit(1).minimumScaleFactor(0.8)
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .combine)
    }
}

/// เขย่าปิ่นโต: ทางลัดไปหน้าจับฉลาก
struct SpinWidgetView: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            LivePinto(tiers: 3, frame: .white, full: .white, empty: .white, now: .white, size: 44)
            Spacer(minLength: 4)
            Text("วันนี้กินอะไรดี").font(.system(size: 17, weight: .bold)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.8)
            Text("แตะเพื่อเขย่าปิ่นโต").font(.system(size: 13)).foregroundStyle(Color(red: 0.84, green: 0.83, blue: 0.82)).lineLimit(1).minimumScaleFactor(0.8)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }
}
