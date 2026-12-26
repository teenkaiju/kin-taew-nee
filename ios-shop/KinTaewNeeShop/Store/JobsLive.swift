import ActivityKit
import UIKit

/// แจ้งเตือนสดของคนส่ง: มีงานที่กำลังไปส่ง = ขึ้น · ส่งครบ = หายทันที
/// เปลี่ยนตามที่คนส่งกดในแอปเอง จึงไม่ต้องใช้ Push · งานใหม่ตอนปิดแอปยังไม่ขึ้นที่นี่
@MainActor
final class JobsLive {
    static let shared = JobsLive()
    private typealias Card = Activity<JobLiveAttributes>
    /// งานที่คนส่งปัดการ์ดทิ้งแล้ว ไม่ขึ้นมาอีกจนกว่าจะออกไปส่งรอบใหม่
    private var shown: Set<String> = []

    func apply(_ jobs: [DeliveryJob]) {
        let going = jobs.filter { $0.status == "delivering" }.sorted { $0.rank < $1.rank }
        let card = Card.activities.first { $0.activityState == .active || $0.activityState == .stale }
        guard let j = going.first else {
            shown = []
            if let card { Task { await card.end(nil, dismissalPolicy: .immediate) } }
            return
        }
        let state = JobLiveAttributes.ContentState(
            id: j.id, code: j.code, place: j.place, km: j.km, lat: j.deliveryLat, lng: j.deliveryLng, left: going.count, called: j.arrivedAt != nil
        )
        let ids = Set(going.map(\.id))
        if let card {
            shown.formUnion(ids)
            if card.content.state != state { Task { await card.update(ActivityContent(state: state, staleDate: nil)) } }
            return
        }
        guard !ids.subtracting(shown).isEmpty, ActivityAuthorizationInfo().areActivitiesEnabled, UIApplication.shared.applicationState == .active else { return }
        if (try? Card.request(attributes: JobLiveAttributes(), content: ActivityContent(state: state, staleDate: nil), pushType: nil)) != nil { shown.formUnion(ids) }
    }

    /// ออกจากระบบ
    func forget() async {
        shown = []
        for card in Card.activities { await card.end(nil, dismissalPolicy: .immediate) }
    }
}
