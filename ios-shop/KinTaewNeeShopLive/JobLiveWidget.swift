import ActivityKit
import SwiftUI
import WidgetKit

@main
struct KinTaewNeeShopLiveBundle: WidgetBundle {
    var body: some Widget {
        JobLiveWidget()
        ShopHomeWidget()
    }
}

struct JobLiveWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: JobLiveAttributes.self) { ctx in
            JobLockCard(state: ctx.state)
                .activityBackgroundTint(JobColor.ground)
                .activitySystemActionForegroundColor(.white)
                .widgetURL(JobLink.job(ctx.state))
        } dynamicIsland: { ctx in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Image(systemName: "bicycle").font(.system(size: 26, weight: .semibold)).foregroundStyle(.white).padding(.leading, 4).accessibilityHidden(true)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    VStack(alignment: .trailing, spacing: 0) {
                        Text("#\(ctx.state.code)").font(.system(size: 12)).foregroundStyle(JobColor.muted)
                        if let km = ctx.state.km { Text(km).font(.system(size: 22, weight: .bold)).monospacedDigit().foregroundStyle(.white) }
                    }
                    .fixedSize().padding(.trailing, 4)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(alignment: .leading, spacing: 10) {
                        Text(ctx.state.place).font(.system(size: 17, weight: .bold)).foregroundStyle(.white).lineLimit(1)
                        JobButtons(state: ctx.state, island: true)
                    }
                    .padding(.horizontal, 4)
                }
            } compactLeading: {
                Image(systemName: "bicycle").foregroundStyle(.white)
            } compactTrailing: {
                JobChip(state: ctx.state)
            } minimal: {
                Image(systemName: "bicycle").foregroundStyle(.white).accessibilityLabel("กำลังไปส่ง \(ctx.state.place)")
            }
            .widgetURL(JobLink.job(ctx.state))
        }
    }
}
