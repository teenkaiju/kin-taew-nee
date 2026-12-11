import SwiftUI

/// สีและค่าดีไซน์ตามเว็บ (src/styles/tokens.css)
enum Theme {
    static let brand = Color(hex: 0xC2410C)
    static let brandDark = Color(hex: 0x9A3412)
    static let brandTint = Color(hex: 0xFFF4ED)
    static let amber = Color(hex: 0xFBBF24)
    static let heroBg = Color(hex: 0x1C1917)
    static let heroText = Color(hex: 0xFAFAF9)
    static let ink = Color(hex: 0x111827)
    static let muted = Color(hex: 0x6B7280)
    static let line = Color(hex: 0xE5E7EB)
    static let bgSoft = Color(hex: 0xF9FAFB)
    static let okBg = Color(hex: 0xECFDF3)
    static let ok = Color(hex: 0x166534)
    static let warnBg = Color(hex: 0xFFFBEB)
    static let warn = Color(hex: 0x92400E)
    static let badBg = Color(hex: 0xFEF2F2)
    static let bad = Color(hex: 0x991B1B)
    static let radius: CGFloat = 12
}

extension Color {
    init(hex: UInt32) {
        self.init(
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255
        )
    }
}

/// สตางค์ → "45฿" หรือ "45.50฿"
func baht(_ satang: Int) -> String {
    let f = NumberFormatter()
    f.numberStyle = .decimal
    f.minimumFractionDigits = satang % 100 == 0 ? 0 : 2
    f.maximumFractionDigits = 2
    return (f.string(from: NSNumber(value: Double(satang) / 100)) ?? "\(satang / 100)") + "฿"
}

/// Unix วินาที → "12:30"
func timeText(_ sec: Int) -> String {
    let f = DateFormatter()
    f.locale = Locale(identifier: "th_TH")
    f.dateFormat = "HH:mm"
    return f.string(from: Date(timeIntervalSince1970: TimeInterval(sec)))
}

/// ที่อยู่รูปจาก API ("/api/img/..." หรือ https://...) → URL เต็ม
func imageURL(_ path: String?) -> URL? {
    guard let path, !path.isEmpty else { return nil }
    if path.hasPrefix("http") { return URL(string: path) }
    return URL(string: path, relativeTo: Config.siteOrigin)?.absoluteURL
}

enum Labels {
    static let status: [String: String] = [
        "pending_payment": "รอชำระเงิน",
        "awaiting_slip": "QR หมดอายุ · รอแนบสลิป",
        "slip_review": "รอร้านตรวจสลิป",
        "preparing": "ร้านกำลังทำอาหาร",
        "ready": "อาหารพร้อมแล้ว",
        "delivering": "ร้านกำลังไปส่ง",
        "delivered": "ส่งถึงแล้ว",
        "served": "เสิร์ฟแล้ว",
        "completed": "เสร็จสิ้น",
        "cancelled": "ยกเลิกแล้ว",
        "rejected": "ร้านปฏิเสธออเดอร์",
    ]
    static let method: [String: String] = ["pickup": "รับที่ร้าน", "delivery": "ร้านส่ง", "dinein": "กินที่ร้าน"]
    static func status(_ s: String) -> String { status[s] ?? s }
    static func method(_ m: String) -> String { method[m] ?? m }
}
