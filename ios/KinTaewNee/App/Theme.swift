import SwiftUI
import UIKit
import CoreText

/// สีและค่าดีไซน์: ขาว-ดำเป็นหลัก ส้มอิฐ #C2410C ใช้เป็นจุดเน้นเล็กๆ · การ์ดขาวมุมมน · ใช้ได้ทั้งโหมดสว่างและมืด
enum Theme {
    static let brand = Color(hex: 0xC2410C)
    static let brandDark = Color(light: 0x9A3412, dark: 0xFDBA74)
    static let brandTint = Color(light: 0xFFEDE3, dark: 0x3A2218)
    /// พื้นส้มอ่อนของสิ่งที่เลือกอยู่และคำชวน
    static let brandSoft = Color(light: 0xFFF4ED, dark: 0x3A2218)
    /// ใบเสร็จ: หัวกระดาษ เส้นประ และสถานะจ่ายแล้ว (คู่กับ src/styles/receipt.css)
    static let receiptHead = Color(light: 0xFFF4ED, dark: 0x3A2218)
    static let receiptDash = Color(light: 0xF2C4AB, dark: 0x6B4430)
    static let receiptOk = Color(light: 0x15803D, dark: 0x86EFAC)
    /// พื้นเทาอุ่นกลางๆ แทนส้มอ่อน (ช่องรูป ชิป ป้าย)
    static let fill = Color(light: 0xF0F0F0, dark: 0x2C2C2E)
    static let amber = Color(hex: 0xFBBF24)
    /// ส้มเข้ม ใช้กับพื้นหลังที่มีตัวหนังสือขาว (ไม่เปลี่ยนตามโหมด)
    static let brandDeep = Color(hex: 0x9A3412)
    static let heroBg = Color(hex: 0x1C1917)
    static let heroText = Color(hex: 0xFAFAF9)
    /// ตัวหนังสือหลัก / รอง
    static let ink = Color(light: 0x111111, dark: 0xF5F5F5)
    static let muted = Color(light: 0x6E6E73, dark: 0xA1A1A6)
    static let line = Color(light: 0xE5E5EA, dark: 0x38383A)
    /// เส้นขอบช่องและปุ่มบนจอกว้าง
    static let hair = Color(light: 0xECECEE, dark: 0x2C2C2E)
    /// ตัวหนังสือบนปุ่มหลัก (ปุ่มดำในโหมดสว่าง / ขาวในโหมดมืด)
    static let onInk = Color(light: 0xFFFFFF, dark: 0x111111)
    /// พื้นหลังหน้า (อุ่น) และพื้นการ์ด
    static let bgSoft = Color(light: 0xF6F6F6, dark: 0x000000)
    static let surface = Color(light: 0xFFFFFF, dark: 0x1C1C1E)
    static let okBg = Color(light: 0xE7F8EE, dark: 0x12301F)
    static let ok = Color(light: 0x166534, dark: 0x86EFAC)
    static let warnBg = Color(light: 0xFFF7E0, dark: 0x332611)
    static let warn = Color(light: 0x92400E, dark: 0xFCD34D)
    static let badBg = Color(light: 0xFEF0F0, dark: 0x3A1515)
    static let bad = Color(light: 0x991B1B, dark: 0xFCA5A5)
    static let radius: CGFloat = 18
    static let fontName = "Noto Sans Thai"
}

extension Color {
    init(hex: UInt32) {
        self.init(
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255
        )
    }

    /// สีที่เปลี่ยนตามโหมดสว่าง/มืดของเครื่อง
    init(light: UInt32, dark: UInt32) {
        self.init(UIColor { t in UIColor(Color(hex: t.userInterfaceStyle == .dark ? dark : light)) })
    }
}

/// ฟอนต์ Noto Sans Thai ตามขนาดตัวอักษรของระบบ (Dynamic Type)
extension Font {
    static func noto(_ size: CGFloat, _ style: Font.TextStyle, _ weight: Font.Weight = .regular) -> Font {
        .custom(Theme.fontName, size: size, relativeTo: style).weight(weight)
    }
    /// ขนาดตามแบบจอแท็บเล็ต (ยังขยายตามขนาดตัวอักษรของเครื่อง)
    static func b(_ size: CGFloat, _ weight: Font.Weight = .regular) -> Font {
        noto(size, size >= 28 ? .largeTitle : size >= 19 ? .title3 : size >= 15 ? .body : .footnote, weight)
    }
    static let kLargeTitle = noto(32, .largeTitle, .bold)
    static let kTitle = noto(27, .title, .bold)
    static let kTitle2 = noto(22, .title2, .bold)
    static let kTitle3 = noto(19, .title3, .semibold)
    static let kHeadline = noto(16, .headline, .semibold)
    static let kBody = noto(16, .body)
    static let kCallout = noto(15, .callout)
    static let kSubheadline = noto(14, .subheadline)
    static let kFootnote = noto(13, .footnote)
    static let kCaption = noto(12, .caption)
    static let kCaption2 = noto(11, .caption2)
}

/// ลงทะเบียนฟอนต์ที่แนบมากับแอป และตั้งฟอนต์แถบนำทาง/แถบล่าง
enum AppFonts {
    static func register() {
        if let url = Bundle.main.url(forResource: "NotoSansThai", withExtension: "ttf") {
            CTFontManagerRegisterFontsForURL(url as CFURL, .process, nil)
        }
        let ink = UIColor(Theme.ink)
        func font(_ size: CGFloat, _ w: UIFont.Weight) -> UIFont {
            let base = UIFont(name: Theme.fontName, size: size) ?? .systemFont(ofSize: size)
            let d = base.fontDescriptor.addingAttributes([.traits: [UIFontDescriptor.TraitKey.weight: w]])
            return UIFont(descriptor: d, size: size)
        }
        let nav = UINavigationBar.appearance()
        nav.titleTextAttributes = [.font: font(17, .semibold), .foregroundColor: ink]
        nav.largeTitleTextAttributes = [.font: font(32, .bold), .foregroundColor: ink]
        UITabBarItem.appearance().setTitleTextAttributes([.font: font(10, .medium)], for: .normal)
        UITabBarItem.appearance().badgeColor = UIColor(Theme.brand)
        UISegmentedControl.appearance().setTitleTextAttributes([.font: font(14, .medium)], for: .normal)
    }
}

/// ตัวจัดรูปแบบใช้ซ้ำ (สร้างใหม่ทุกครั้งช้า และถูกเรียกหลายครั้งต่อการ์ดตอนเลื่อน)
enum Formats {
    static let wholeBaht = decimal(0)
    static let bahtSatang = decimal(2)
    static let clock: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "th_TH")
        f.dateFormat = "HH:mm"
        return f
    }()

    private static func decimal(_ minDigits: Int) -> NumberFormatter {
        let f = NumberFormatter()
        f.numberStyle = .decimal
        f.minimumFractionDigits = minDigits
        f.maximumFractionDigits = 2
        return f
    }
}

/// สตางค์ → "45฿" หรือ "45.50฿"
func baht(_ satang: Int) -> String {
    let f = satang % 100 == 0 ? Formats.wholeBaht : Formats.bahtSatang
    return (f.string(from: NSNumber(value: Double(satang) / 100)) ?? "\(satang / 100)") + "฿"
}

/// Unix วินาที → "12:30"
func timeText(_ sec: Int) -> String {
    Formats.clock.string(from: Date(timeIntervalSince1970: TimeInterval(sec)))
}

/// ที่อยู่รูปจาก API ("/api/img/..." หรือ https://...) → URL เต็ม
func imageURL(_ path: String?) -> URL? {
    guard let path, !path.isEmpty else { return nil }
    if path.hasPrefix("http") { return URL(string: path) }
    return URL(string: path, relativeTo: Config.siteOrigin)?.absoluteURL
}

/// รูปเล็กสำหรับการ์ด (?s=sm: ร้าน 480×270 เมนู 320) เหมือน src/lib/thumb.ts · รูปเก่าที่ไม่มีรูปเล็กเซิร์ฟเวอร์ส่งรูปเต็มให้
func thumbURL(_ path: String?) -> URL? {
    guard let path, path.hasPrefix("/api/img/"), !path.contains("?") else { return imageURL(path) }
    return imageURL(path + "?s=sm")
}

enum Labels {
    static let status: [String: String] = [
        "pending_payment": "รอจ่ายเงิน",
        "awaiting_slip": "รอแนบสลิป",
        "slip_review": "รอร้านรับ",
        "preparing": "กำลังทำ",
        "ready": "พร้อมรับ",
        "delivering": "กำลังไปส่ง",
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

extension String {
    /// ตัวอักษรแรกสำหรับวงกลมแทนรูป: ข้ามสระหน้า (เ แ โ ใ ไ) และเครื่องหมาย เช่น "เจ" → "จ" (src/lib/initial.ts)
    var initial: String {
        for c in unicodeScalars where (0x0E01...0x0E2E).contains(c.value) || (c.isASCII && c.properties.isAlphabetic) || ("0"..."9").contains(Character(c)) {
            return String(c).uppercased()
        }
        return "?"
    }
}
