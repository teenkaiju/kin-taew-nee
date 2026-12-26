import SwiftUI
import WidgetKit

struct OrderEntry: TimelineEntry {
    let date: Date
    let snap: WidgetSnap?
    var stale = false
}

/// โหลดเองตามรอบที่ iOS ให้ (ประมาณ 40–70 ครั้งต่อวัน) · แอปสั่งโหลดใหม่ทันทีเมื่อออเดอร์เปลี่ยนตอนเปิดแอป (WidgetSync)
struct OrderProvider: TimelineProvider {
    /// เก่ากว่านี้ไม่โชว์จำนวนคิว
    static let freshFor: TimeInterval = 20 * 60

    func placeholder(in context: Context) -> OrderEntry { OrderEntry(date: .now, snap: nil) }

    func getSnapshot(in context: Context, completion: @escaping (OrderEntry) -> Void) {
        // หน้าเลือกวิดเจ็ต: ตัวอย่างให้เห็นว่าโชว์อะไร
        if context.isPreview { return completion(OrderEntry(date: .now, snap: .sample)) }
        Task { completion(await entry()) }
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<OrderEntry>) -> Void) {
        Task {
            let first = await entry()
            var all = [first]
            if let s = first.snap, !first.stale {
                all.append(OrderEntry(date: Date(timeIntervalSince1970: TimeInterval(s.at)).addingTimeInterval(Self.freshFor), snap: s, stale: true))
            }
            let next: TimeInterval = first.snap?.order != nil ? 10 * 60 : first.snap == nil ? 60 * 60 : 30 * 60
            completion(Timeline(entries: all, policy: .after(Date().addingTimeInterval(next))))
        }
    }

    private func entry() async -> OrderEntry {
        let s = await WidgetBox.fetch()
        return OrderEntry(date: .now, snap: s, stale: s.map { Date().timeIntervalSince1970 - TimeInterval($0.at) > Self.freshFor } ?? false)
    }
}

extension WidgetSnap {
    static var sample: WidgetSnap {
        WidgetSnap(at: Int(Date().timeIntervalSince1970), order: Order(id: "", code: "A113", shop: "ข้าวมันไก่ป้าแดง", method: "pickup", live: OrderLive(phase: "cooking", ahead: 2)), more: 0, again: nil, favs: [])
    }
}

struct OrderWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "order", provider: OrderProvider()) { OrderWidgetRoot(entry: $0) }
            .configurationDisplayName("ออเดอร์ตอนนี้")
            .description("คิวและรหัสรับ ไม่มีออเดอร์ก็สั่งเหมือนเดิมได้เลย")
            .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular])
    }
}

private struct OrderWidgetRoot: View {
    let entry: OrderEntry
    @Environment(\.widgetFamily) private var family
    var body: some View {
        let v = OrderWidgetView(snap: entry.snap, stale: entry.stale, family: family)
        v.widgetURL(v.url)
            .containerBackground(for: .widget) { OrderWidgetView.hot(entry.snap, family) ? LiveColor.brand : WidgetColor.card }
    }
}

struct SpinWidget: Widget {
    private struct Entry: TimelineEntry { let date: Date }
    private struct Provider: TimelineProvider {
        func placeholder(in context: Context) -> Entry { Entry(date: .now) }
        func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) { completion(Entry(date: .now)) }
        func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) { completion(Timeline(entries: [Entry(date: .now)], policy: .never)) }
    }

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "spin", provider: Provider()) { _ in
            SpinWidgetView().widgetURL(WidgetLink.spin.url).containerBackground(WidgetColor.night, for: .widget)
        }
        .configurationDisplayName("เขย่าปิ่นโต")
        .description("คิดไม่ออกว่ากินอะไร แตะแล้วสุ่มร้าน")
        .supportedFamilies([.systemSmall])
    }
}
