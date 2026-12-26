import SwiftUI
import WidgetKit

struct ShopEntry: TimelineEntry {
    let date: Date
    let snap: ShopSnap?
}

/// โหลดเองตามรอบที่ iOS ให้ · แอปสั่งโหลดใหม่ทันทีเมื่อจำนวนเปลี่ยนตอนเปิดแอป (WidgetSync)
/// ทุกขนาดที่มีที่พอโชว์เวลาอัปเดตล่าสุด เพราะวิดเจ็ตช้ากว่าแอปได้หลายนาที ห้ามใช้แทนเสียงออเดอร์ใหม่
struct ShopProvider: TimelineProvider {
    func placeholder(in context: Context) -> ShopEntry { ShopEntry(date: .now, snap: nil) }

    func getSnapshot(in context: Context, completion: @escaping (ShopEntry) -> Void) {
        if context.isPreview {
            return completion(ShopEntry(date: .now, snap: ShopSnap(at: Int(Date().timeIntervalSince1970), kind: "board", state: "open", wait: 3, cooking: 5, ready: 2)))
        }
        Task { completion(ShopEntry(date: .now, snap: await WidgetBox.fetch())) }
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<ShopEntry>) -> Void) {
        Task {
            let s = await WidgetBox.fetch()
            let busy = s?.isOpen == true || (s?.total ?? 0) > 0
            completion(Timeline(entries: [ShopEntry(date: .now, snap: s)], policy: .after(Date().addingTimeInterval(busy ? 10 * 60 : 30 * 60))))
        }
    }
}

struct ShopHomeWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "shop", provider: ShopProvider()) { ShopWidgetRoot(entry: $0) }
            .configurationDisplayName("หน้าร้านตอนนี้")
            .description("ออเดอร์ที่รอรับ กำลังทำ และพร้อมแล้ว · คนส่งเห็นงานส่งของตัวเอง")
            .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular])
    }
}

private struct ShopWidgetRoot: View {
    let entry: ShopEntry
    @Environment(\.widgetFamily) private var family
    var body: some View {
        let v = ShopWidgetView(snap: entry.snap, family: family)
        v.widgetURL(v.url).containerBackground(for: .widget) { ShopWidgetView.dark(entry.snap, family) ? JobColor.ground : Color.white }
    }
}
