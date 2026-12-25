import Foundation

// ตัวช่วยแสดงเงินและเวลา · เงินเป็นสตางค์ · เวลาเป็น Unix วินาที · วันและเวลาเปิดร้านคิดตามเวลาไทยเสมอ

private let decimal: NumberFormatter = {
    let f = NumberFormatter()
    f.numberStyle = .decimal
    f.locale = Locale(identifier: "en_US")
    f.maximumFractionDigits = 2
    return f
}()

/// สตางค์ → "45฿" หรือ "45.5฿"
func baht(_ satang: Int) -> String {
    (decimal.string(from: NSNumber(value: Double(satang) / 100)) ?? "\(satang / 100)") + "฿"
}

/// 12345 → "12,345"
func num(_ v: Int) -> String { decimal.string(from: NSNumber(value: v)) ?? "\(v)" }

/// สตางค์ → ข้อความในช่องกรอก เช่น 4550 → "45.5"
func bahtInput(_ satang: Int) -> String {
    satang % 100 == 0 ? String(satang / 100) : String(Double(satang) / 100)
}

/// ข้อความในช่องกรอก (บาท) → สตางค์ · ว่างหรือไม่ใช่ตัวเลข = nil
func satang(_ text: String) -> Int? {
    let clean = text.replacingOccurrences(of: ",", with: "").trimmingCharacters(in: .whitespaces)
    guard let v = Double(clean), v.isFinite, abs(v) < 100_000_000 else { return nil }
    return Int((v * 100).rounded())
}

/// 1.0 → "1" · 1.5 → "1.5"
func short(_ v: Double) -> String { v == v.rounded() ? String(Int(v)) : String(format: "%g", v) }

var nowSec: Int { Int(Date().timeIntervalSince1970) }

enum BKK {
    static let zone = TimeZone(secondsFromGMT: 7 * 3600)!
    static let calendar: Calendar = {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = zone
        return c
    }()

    private static var cache: [String: DateFormatter] = [:]
    private static let lock = NSLock()

    private static func formatter(_ format: String, _ locale: String) -> DateFormatter {
        lock.lock()
        defer { lock.unlock() }
        let key = locale + format
        if let f = cache[key] { return f }
        let f = DateFormatter()
        f.calendar = calendar
        f.locale = Locale(identifier: locale)
        f.timeZone = zone
        f.dateFormat = format
        cache[key] = f
        return f
    }

    static func text(_ sec: Int, _ format: String) -> String {
        formatter(format, "th_TH").string(from: Date(timeIntervalSince1970: TimeInterval(sec)))
    }

    /// "12:30"
    static func time(_ sec: Int) -> String { text(sec, "HH:mm") }
    /// "24 ธ.ค."
    static func day(_ sec: Int) -> String { text(sec, "d MMM") }
    static func dayTime(_ sec: Int) -> String { text(sec, "d MMM HH:mm") }

    /// "2026-12-24"
    static func ymd(_ date: Date) -> String { formatter("yyyy-MM-dd", "en_US_POSIX").string(from: date) }
    static func date(_ ymd: String) -> Date? { formatter("yyyy-MM-dd", "en_US_POSIX").date(from: ymd) }
    static var today: String { ymd(Date()) }
    static func addDays(_ ymd: String, _ n: Int) -> String {
        guard let d = date(ymd) else { return ymd }
        return self.ymd(d.addingTimeInterval(TimeInterval(n * 86400)))
    }

    /// 00:00 ของวันนั้น (วินาที)
    static func dayStart(_ date: Date) -> Int { Int(calendar.startOfDay(for: date).timeIntervalSince1970) }
    /// 23:59:59 ของวันนั้น (วินาที)
    static func dayEnd(_ date: Date) -> Int { dayStart(date) + 86400 - 1 }

    /// วันในสัปดาห์ (0 = อาทิตย์) และนาทีของวัน
    static func clock(_ sec: Int) -> (day: Int, minute: Int) {
        let local = sec + 7 * 3600
        let days = local / 86400
        return ((days + 4) % 7, (local % 86400) / 60)
    }

    static func isToday(_ sec: Int) -> Bool { ymd(Date(timeIntervalSince1970: TimeInterval(sec))) == today }

    /// "12:52" วันนี้ · "เมื่อวาน" · "8 ธ.ค."
    static func relative(_ sec: Int) -> String {
        let d = ymd(Date(timeIntervalSince1970: TimeInterval(sec)))
        if d == today { return time(sec) }
        if d == addDays(today, -1) { return "เมื่อวาน" }
        return day(sec)
    }
}

/// นาทีของวัน → "09:30"
func hhmm(_ minute: Int) -> String { String(format: "%02d:%02d", minute / 60, minute % 60) }

/// ช่วงนัดรับ 15 นาที เช่น "12:15–12:30" (shared/queue.ts slotText)
func slotText(_ at: Int) -> String { "\(BKK.time(at))–\(BKK.time(at + 15 * 60))" }

/// เลขคิว 7 → "07"
func queueLabel(_ n: Int) -> String { String(format: "%02d", n) }

/// ที่อยู่รูปจาก API ("/api/img/..." หรือ https://...) → URL เต็ม
func imageURL(_ path: String?) -> URL? {
    guard let path, !path.isEmpty else { return nil }
    if path.hasPrefix("http") { return URL(string: path) }
    if path.hasPrefix("/api/") { return URL(string: path, relativeTo: Config.imageOrigin)?.absoluteURL }
    return URL(string: path, relativeTo: Config.customerOrigin)?.absoluteURL
}

/// รูปเล็กสำหรับแถวรายการ (เบากว่ารูปเต็ม · src/lib/thumb.ts)
func thumb(_ path: String?) -> String? {
    guard let path, path.hasPrefix("/api/img/") else { return path }
    return path + "?s=sm"
}

let dayNames = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"]
let dayShort = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"]
let cuisines = ["ข้าวมันไก่", "ก๋วยเตี๋ยว", "ตามสั่ง", "ชานม กาแฟ", "ของหวาน", "ของทานเล่น", "อื่นๆ"]

/// เวลาที่ผ่านไป: ไม่ถึงชั่วโมง = นาที · เกิน = ชั่วโมงกับนาที · เกินวัน = วัน (src/lib/duration.ts)
func waitText(_ m: Int) -> String {
    if m < 60 { return "\(m) นาที" }
    if m >= 1440 { return "\(m / 1440) วัน" }
    return m % 60 == 0 ? "\(m / 60) ชม." : "\(m / 60) ชม. \(m % 60) นาที"
}

/// หมวดในหน้าแรกของแอปลูกค้า (ตรงกับ FOOD_GROUPS ใน shared/dishes.ts) · ร้านเลือกได้ไม่เกิน groupsMax
let foodGroups = ["ข้าวมันไก่", "ข้าวราด", "ก๋วยเตี๋ยว", "ตามสั่ง", "อีสาน", "ชานม กาแฟ", "ของหวาน", "ของทานเล่น"]
let groupsMax = 3
