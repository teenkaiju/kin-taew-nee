import SwiftUI
import UIKit
import CoreText

/// สีและค่าดีไซน์ (ชุดเดียวกับแอปลูกค้าและเว็บร้าน): ปุ่มหลักส้มอิฐ #C2410C · หัวน้ำตาลร้านค้า #7C2D12 · การ์ดขาวมุมมน · โหมดสว่างอย่างเดียว (เจ้าของตัดสิน 22 ธ.ค. · ตั้งที่ UIUserInterfaceStyle)
enum Theme {
    static let brand = Color(hex: 0xC2410C)
    /// สีของฝั่งร้านค้า (หัวแอป โลโก้ร้าน)
    static let shop = Color(hex: 0x7C2D12)
    static let brandDark = Color(hex: 0x9A3412)
    static let brandTint = Color(hex: 0xFFEDE3)
    /// พื้นเทาอุ่นกลางๆ แทนส้มอ่อน (ช่องรูป ชิป ป้าย)
    static let fill = Color(hex: 0xF0F0F0)
    static let amber = Color(hex: 0xFBBF24)
    /// ส้มเข้ม ใช้กับพื้นหลังที่มีตัวหนังสือขาว (ไม่เปลี่ยนตามโหมด)
    static let brandDeep = Color(hex: 0x9A3412)
    static let heroBg = Color(hex: 0x1C1917)
    static let heroText = Color(hex: 0xFAFAF9)
    /// ตัวหนังสือหลัก / รอง
    static let ink = Color(hex: 0x111111)
    static let muted = Color(hex: 0x6E6E73)
    static let line = Color(hex: 0xE5E5EA)
    /// ตัวหนังสือบนปุ่มดำ
    static let onInk = Color(hex: 0xFFFFFF)
    /// พื้นหลังหน้า (อุ่น) และพื้นการ์ด
    static let bgSoft = Color(hex: 0xF6F6F6)
    static let surface = Color(hex: 0xFFFFFF)
    static let okBg = Color(hex: 0xE7F8EE)
    static let ok = Color(hex: 0x166534)
    static let warnBg = Color(hex: 0xFFF7E0)
    static let warn = Color(hex: 0x92400E)
    static let badBg = Color(hex: 0xFEF0F0)
    static let bad = Color(hex: 0x991B1B)
    static let radius: CGFloat = 18
    // บอร์ดบนจอกว้าง: พื้นคอลัมน์ ใหม่ / กำลังทำ / พร้อม · หัวการ์ด หัวช่อง และเส้นขอบบาง
    static let laneNew = Color(hex: 0xFFE4D3)
    static let laneCook = Color(hex: 0xE9E9EC)
    static let laneReady = Color(hex: 0xDDF3E5)
    static let cardHead = Color(hex: 0xF6F6F7)
    static let zoneHead = Color(hex: 0xF0F0F2)
    static let hair = Color(hex: 0xECECEE)
    static let online = Color(hex: 0x22C55E)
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
}

/// ฟอนต์ Noto Sans Thai ตามขนาดตัวอักษรของระบบ (Dynamic Type)
extension Font {
    static func noto(_ size: CGFloat, _ style: Font.TextStyle, _ weight: Font.Weight = .regular) -> Font {
        .custom(Theme.fontName, size: size, relativeTo: style).weight(weight)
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

enum Labels {
    static let status: [String: String] = [
        "pending_payment": "ยังไม่จ่าย",
        "awaiting_slip": "ยังไม่จ่าย",
        "slip_review": "รอตรวจสลิป",
        "preparing": "กำลังทำ",
        "ready": "พร้อมรับ",
        "delivering": "กำลังส่ง",
        "delivered": "ส่งถึงแล้ว",
        "served": "เสิร์ฟแล้ว",
        "completed": "เสร็จสิ้น",
        "cancelled": "ยกเลิกแล้ว",
        "rejected": "ร้านยกเลิก",
    ]
    static let method: [String: String] = ["pickup": "รับที่ร้าน", "delivery": "ร้านส่ง", "dinein": "กินที่ร้าน"]
    static func status(_ s: String) -> String { status[s] ?? s }
    static func method(_ m: String) -> String { method[m] ?? m }

    /// ปุ่มขั้นถัดไปของออเดอร์ (ตรงกับ NEXT_LABEL ในเว็บร้าน)
    static func next(method: String, status: String) -> String? {
        switch (method, status) {
        case ("pickup", "preparing"): return "ทำเสร็จ · เรียกลูกค้า"
        case ("pickup", "ready"): return "ลูกค้ารับแล้ว"
        case ("delivery", "preparing"): return "ทำเสร็จ · ออกไปส่ง"
        case ("delivery", "delivering"): return "ส่งถึงแล้ว"
        case ("delivery", "delivered"): return "ปิดออเดอร์"
        case ("dinein", "preparing"): return "ทำเสร็จ · เสิร์ฟแล้ว"
        case ("dinein", "served"): return "ปิดออเดอร์"
        default: return nil
        }
    }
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
