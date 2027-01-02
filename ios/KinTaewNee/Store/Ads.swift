import UIKit

/// โฆษณา (กติกาเดียวกับเว็บ · ดู FEATURES.md "โฆษณา" และ shared/banner-rotation.ts, src/lib/ad-source.ts)
/// - แบนเนอร์: สุ่มลำดับถ่วงน้ำหนักที่เครื่อง · นับยอดแสดง (เครื่องเดิมนับแบนเนอร์เดิม 1 ครั้งต่อ 30 นาที) + ยอดกด
/// - การ์ดโฆษณาในรายการร้าน: จำว่าเข้าร้านจากการ์ด แล้วส่ง fromAd ตอนสั่งภายใน 2 ชม. (เซิร์ฟเวอร์คิด 2 Token เมื่อออเดอร์สำเร็จ)
enum Ads {
    static let adCards = 2
    private static let adOrderWindow: TimeInterval = 2 * 3600

    private static let newShopBoost = 1.25
    private static let repeatLimit = 3
    private static let repeatWindow: TimeInterval = 3600
    private static let repeatPenalty = 0.2
    private static let maxShare = 0.4
    private static let nearBoost = 0.2
    private static let nearKm = 2.0
    private static let walkKm = 3.0
    private static let viewGap: TimeInterval = 30 * 60
    private static let eventsMax = 5

    private static let store = UserDefaults.standard
    private static var now: TimeInterval { Date().timeIntervalSince1970 }

    // MARK: การ์ดโฆษณา → สั่ง

    static func markFromAd(_ shopId: String) {
        store.set(shopId, forKey: "ktn.ads.fromShop")
        store.set(now, forKey: "ktn.ads.fromAt")
    }
    static func cameFromAd(_ shopId: String) -> Bool {
        store.string(forKey: "ktn.ads.fromShop") == shopId && store.double(forKey: "ktn.ads.fromAt") > now - adOrderWindow
    }
    static func clearFromAd() {
        store.removeObject(forKey: "ktn.ads.fromShop")
        store.removeObject(forKey: "ktn.ads.fromAt")
    }

    /// กดการ์ดโฆษณา: บันทึกยอดกดให้ร้านเห็น + จำไว้คิดเงินตอนสั่ง
    static func tapAdCard(_ shopId: String) {
        markFromAd(shopId)
        Task { let _: EmptyResponse? = try? await APIClient.shared.post("/ads/click", json: ["shopId": shopId]) }
    }

    /// การ์ดโฆษณาที่ขึ้นจอ: นับคนเห็นวันละครั้งต่อร้าน (ไม่คิดเงิน)
    @MainActor private static var sawCards: Set<String> = []
    @MainActor static func seeAdCard(_ shopId: String) {
        let key = "\(Int((now + 7 * 3600) / 86400))-\(shopId)"
        guard sawCards.insert(key).inserted else { return }
        Task { let _: EmptyResponse? = try? await APIClient.shared.post("/ads/card-views", json: ["shops": [shopId]]) }
    }

    // MARK: แบนเนอร์

    /// ลูกค้าที่อยู่ห่าง km สั่งร้านนี้ได้ไหม (ร้านส่งถึง หรือรับเอง/กินที่ร้านในระยะเดิน) · ไม่รู้ระยะ = ได้
    static func canServe(_ m: Methods, maxDeliveryKm: Double?, km: Double?) -> Bool {
        guard let km else { return true }
        if m.delivery, let maxKm = maxDeliveryKm, km <= maxKm { return true }
        return (m.pickup || m.dinein) && km <= walkKm
    }

    private static func nearFactor(_ km: Double?) -> Double {
        guard let km, km >= 0 else { return 1 }
        return 1 + nearBoost * max(0, 1 - km / nearKm)
    }

    /// ประวัติรูปแรกที่เห็น (เก็บไว้ตอนโหลดหน้า ลำดับจะได้ไม่เปลี่ยนกลางคัน)
    static func firstSeen() -> [String: [Double]] {
        store.dictionary(forKey: "ktn.ads.firstSeen") as? [String: [Double]] ?? [:]
    }

    private static func weights(_ list: [(Banner, Double?)], seen: [String: [Double]]) -> [Double] {
        let t = now
        let raw = list.map { b, km -> Double in
            var w = (b.weight ?? 1) > 0 ? (b.weight ?? 1) : 1
            if b.newShop == true { w *= newShopBoost }
            w *= nearFactor(km)
            if (seen[b.id] ?? []).filter({ $0 > t - repeatWindow }).count >= repeatLimit { w *= repeatPenalty }
            return w
        }
        return capShare(raw, cap: maxShare)
    }

    private static func capShare(_ weights: [Double], cap: Double) -> [Double] {
        let n = weights.count
        if n == 0 || cap * Double(n) < 1 { return weights }
        var w = weights
        var fixed = Array(repeating: false, count: n)
        for _ in 0..<n {
            let total = w.reduce(0, +)
            guard let over = w.indices.first(where: { !fixed[$0] && w[$0] > cap * total + 1e-9 }) else { return w }
            let fixedShare = Double(fixed.filter { $0 }.count) * cap
            fixed[over] = true
            let freeSum = w.indices.filter { !fixed[$0] }.reduce(0) { $0 + w[$1] }
            let restShare = 1 - fixedShare - cap
            if restShare <= 0 || freeSum <= 0 { return w }
            let unit = freeSum / restShare
            for i in 0..<n where fixed[i] { w[i] = cap * unit }
        }
        return w
    }

    /// สุ่มเรียงถ่วงน้ำหนัก (dice = ผลสุ่มต่อแบนเนอร์ คงที่ตลอดการเปิดหน้า)
    static func order(_ list: [(Banner, Double?)], seen: [String: [Double]], dice: (String) -> Double) -> [Banner] {
        if list.count < 2 { return list.map(\.0) }
        let w = weights(list, seen: seen)
        let keys = list.indices.map { i in log(min(max(dice(list[i].0.id), 1e-12), 1)) / max(w[i], 1e-9) }
        return list.indices.sorted { keys[$0] > keys[$1] }.map { list[$0].0 }
    }

    /// บันทึกว่าแบนเนอร์นี้ขึ้นเป็นรูปแรก (เห็นซ้ำบ่อยใน 1 ชม. จะถูกเลื่อนไปท้าย ๆ ครั้งหน้า)
    static func noteFirstSeen(_ id: String) {
        let t = now
        var out = firstSeen().mapValues { $0.filter { $0 > t - repeatWindow } }.filter { !$0.value.isEmpty }
        out[id] = Array(((out[id] ?? []) + [t]).suffix(repeatLimit * 2))
        store.set(out, forKey: "ktn.ads.firstSeen")
    }

    /// ส่งยอดแสดงที่ค้างไว้ (นับแบนเนอร์เดิมไม่เกิน 1 ครั้งต่อ 30 นาทีต่อเครื่อง)
    static func flushViews(_ pending: Set<String>) {
        guard !pending.isEmpty else { return }
        let t = now
        let last = store.dictionary(forKey: "ktn.ads.views") as? [String: Double] ?? [:]
        let ids = pending.filter { (last[$0] ?? 0) <= t - viewGap }.sorted()
        guard !ids.isEmpty else { return }
        var keep = last.filter { $0.value > t - viewGap }
        for id in ids { keep[id] = t }
        store.set(keep, forKey: "ktn.ads.views")
        for start in stride(from: 0, to: ids.count, by: eventsMax) {
            let chunk = Array(ids[start..<min(start + eventsMax, ids.count)])
            // ขอเวลาเพิ่มจากระบบ: ส่งให้เสร็จแม้เพิ่งพับแอป
            Task { @MainActor in
                let bg = UIApplication.shared.beginBackgroundTask()
                let _: EmptyResponse? = try? await APIClient.shared.post("/ads/banner-events", json: ["views": chunk])
                if bg != .invalid { UIApplication.shared.endBackgroundTask(bg) }
            }
        }
    }

    static func tapBanner(_ id: String) {
        Task { let _: EmptyResponse? = try? await APIClient.shared.post("/ads/banner-events", json: ["tap": id]) }
    }
}
