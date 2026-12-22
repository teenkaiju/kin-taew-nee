import Foundation

/// ค่าตั้งของแอปร้านค้า (ไม่มีความลับ · repo เป็นสาธารณะ)
enum Config {
    /// เว็บลูกค้า (QR โต๊ะและหน้าข้อกำหนด)
    static let customerOrigin = URL(string: "https://kin-taew-nee.kintaewnee.workers.dev")!
    /// เว็บร้านค้า (ลิงก์ชวนร้านเพื่อน)
    static let shopOrigin = URL(string: "https://kin-taew-nee-shop.kintaewnee.workers.dev")!

    /// API: เรียกผ่านเว็บร้าน (ส่งต่อไป API กลางตัวเดียวกัน) เพื่อให้แจ้งเตือนและตัวเลขยังไม่อ่าน
    /// นับเฉพาะเรื่องของร้าน ไม่ปนกับเรื่องที่สั่งอาหารในแอปลูกค้า (worker/services/inbox)
    static var apiBase: URL {
        #if DEBUG
        // ใช้ตอนทดสอบกับเซิร์ฟเวอร์ในเครื่อง: เปิดแอปด้วย -ktn.apiBase http://localhost:8787/api
        if let s = UserDefaults.standard.string(forKey: "ktn.apiBase"), let u = URL(string: s) { return u }
        #endif
        return shopOrigin.appendingPathComponent("api")
    }

    /// ที่อยู่เว็บของ API (ใช้แปลงที่อยู่รูป "/api/img/...")
    static var imageOrigin: URL { apiBase.deletingLastPathComponent() }

    /// Client ID แบบ iOS จาก Google Cloud · ตอนนี้ใช้ตัวเดียวกับแอปลูกค้า (เซิร์ฟเวอร์รับอยู่แล้ว)
    /// ก่อนขึ้น App Store ควรสร้างตัวใหม่ของ com.kintaewnee.shop แล้วเพิ่มใน GOOGLE_APP_CLIENT_IDS ของ wrangler.jsonc ด้วย
    static let googleIOSClientID = "266374563479-198ab89gf43hfg8lqtohvjk7dhnpg3bv.apps.googleusercontent.com"

    static let platform = "ios"
}
