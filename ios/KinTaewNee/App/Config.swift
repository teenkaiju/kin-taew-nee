import Foundation

/// ค่าตั้งของแอป (ไม่มีความลับ · repo เป็นสาธารณะ)
enum Config {
    /// เว็บลูกค้า (ใช้แปลงที่อยู่รูป "/api/img/..." และเปิดหน้าข้อกำหนด)
    static let siteOrigin: URL = testOrigin ?? URL(string: "https://kin-taew-nee.kintaewnee.workers.dev")!
    /// API กลาง (ตัวเดียวกับเว็บ ล็อกอินแบบ Bearer token · ดู docs/APP-API.md)
    static let apiBase: URL = siteOrigin.appendingPathComponent("api")

    /// เฉพาะ Debug ตอนทดสอบกับเซิร์ฟเวอร์ในเครื่อง: เปิดแอปด้วย -ktn.origin http://localhost:8787
    private static var testOrigin: URL? {
        #if DEBUG
        UserDefaults.standard.string(forKey: "ktn.origin").flatMap(URL.init(string:))
        #else
        nil
        #endif
    }

    /// Client ID แบบ iOS จาก Google Cloud (เช่น "1234-abcd.apps.googleusercontent.com")
    /// ว่าง = ปุ่ม Google ขึ้นว่ายังไม่ได้ตั้งค่า · ต้องใส่ค่าเดียวกันใน GOOGLE_APP_CLIENT_IDS ของ wrangler.jsonc ด้วย
    static let googleIOSClientID = "266374563479-198ab89gf43hfg8lqtohvjk7dhnpg3bv.apps.googleusercontent.com"

    /// ชื่อเครื่องที่ส่งให้เซิร์ฟเวอร์ (แสดงในรายการเครื่องที่เข้าสู่ระบบ)
    static let platform = "ios"
}
