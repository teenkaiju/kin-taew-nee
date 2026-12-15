import Foundation

/// นับขั้นของลูกค้าแบบไม่ระบุตัวตน (เหมือน src/lib/funnel.ts): เครื่องละ 1 ครั้งต่อขั้นต่อวัน · ส่งพลาดไม่เป็นไร
enum Funnel {
    /// step: "view_shop" | "add_cart"
    static func track(_ step: String) {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = TimeZone(identifier: "Asia/Bangkok")
        f.dateFormat = "yyyy-MM-dd"
        let today = f.string(from: Date())
        let key = "ktn.funnel.\(step)"
        if UserDefaults.standard.string(forKey: key) == today { return }
        UserDefaults.standard.set(today, forKey: key)
        Task { _ = try? await APIClient.shared.post("/funnel", json: ["step": step], as: EmptyResponse.self) }
    }
}
