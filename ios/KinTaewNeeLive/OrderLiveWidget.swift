import ActivityKit
import SwiftUI
import WidgetKit

@main
struct KinTaewNeeLiveBundle: WidgetBundle {
    var body: some Widget {
        OrderLiveWidget()
        OrderWidget()
        SpinWidget()
    }
}

/// แจ้งเตือนสดของออเดอร์: การ์ดหน้าจอล็อก และเกาะแบบย่อ แบบจุด แบบขยาย · แบบอยู่ที่ docs/LIVE-NOTIFICATIONS.md
struct OrderLiveWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: OrderLiveAttributes.self) { ctx in
            LiveLockCard(info: ctx.attributes, state: ctx.state, stale: ctx.isStale)
                .activityBackgroundTint(LiveLockCard.background(ctx.state))
                .activitySystemActionForegroundColor(LiveLockCard.background(ctx.state) == .white ? LiveColor.ink : .white)
                .widgetURL(LiveAction.order.url(ctx.attributes))
        } dynamicIsland: { ctx in
            let words = LiveWords(ctx.attributes, ctx.state, stale: ctx.isStale)
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) { LiveIslandPinto(words: words, size: 40).padding(.leading, 4) }
                DynamicIslandExpandedRegion(.trailing) { LiveIslandValue(words: words).padding(.trailing, 4) }
                DynamicIslandExpandedRegion(.bottom) { LiveIslandBottom(info: ctx.attributes, words: words, phase: ctx.state.phase).padding(.horizontal, 4) }
            } compactLeading: {
                LiveIslandPinto(words: words, size: 24)
            } compactTrailing: {
                LiveIslandChip(words: words)
            } minimal: {
                LiveIslandPinto(words: words, size: 22).accessibilityLabel(words.title)
            }
            .widgetURL(LiveAction.order.url(ctx.attributes))
            .keylineTint(LiveColor.brand)
        }
    }
}
