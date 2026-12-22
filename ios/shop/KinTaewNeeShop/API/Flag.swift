import Foundation

/// ค่าใช่/ไม่ใช่จากเซิร์ฟเวอร์: ฐานข้อมูลส่งเป็น 0/1 บางที่ส่งเป็น true/false · ไม่มีช่องนี้ = false
@propertyWrapper
struct Flag: Decodable, Hashable {
    var wrappedValue: Bool

    init(wrappedValue: Bool) { self.wrappedValue = wrappedValue }

    init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if c.decodeNil() {
            wrappedValue = false
        } else if let b = try? c.decode(Bool.self) {
            wrappedValue = b
        } else {
            wrappedValue = ((try? c.decode(Double.self)) ?? 0) != 0
        }
    }
}

extension KeyedDecodingContainer {
    func decode(_ type: Flag.Type, forKey key: Key) throws -> Flag {
        try decodeIfPresent(Flag.self, forKey: key) ?? Flag(wrappedValue: false)
    }
}
