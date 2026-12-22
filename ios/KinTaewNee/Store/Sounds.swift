import AVFoundation
import SwiftUI

/// เสียงในแอปลูกค้า (ไฟล์ใน Sounds/ ชุดเดียวกับ Android และเว็บ) · เงียบตามปุ่มปิดเสียงของเครื่อง ไม่หยุดเพลงที่เปิดอยู่ · ปิดได้ใน ตั้งค่าแอป
/// กฎว่าเหตุการณ์ไหนมีเสียง: shared/order-sounds.ts
final class Sounds: @unchecked Sendable {
    enum Name: String {
        /// อาหารพร้อม หรือส่งถึงแล้ว
        case ready = "sound_ready"
        /// ส่งสลิปแล้ว / แจ้งจ่ายแล้ว
        case paid = "sound_paid"
        case shake = "sound_shake"
        case chat = "sound_chat"
        case error = "sound_error"
    }

    static let shared = Sounds()
    static let key = "ktn.sound"
    static var enabled: Bool { UserDefaults.standard.object(forKey: key) as? Bool ?? true }

    /// เปิดเสียงนอกเธรดหลัก (ครั้งแรกระบบใช้เวลาเตรียมเสียง ไม่ให้หน้าจอสะดุด)
    private let queue = DispatchQueue(label: "ktn.sounds", qos: .userInitiated)
    private var player: AVAudioPlayer?
    private var last: (name: Name, at: Date)?

    func play(_ name: Name) {
        guard Self.enabled else { return }
        queue.async { [self] in
            // เสียงเดิมซ้ำใน 2 วินาที = ครั้งเดียว
            if let last, last.name == name, Date().timeIntervalSince(last.at) < 2 { return }
            guard let url = Bundle.main.url(forResource: name.rawValue, withExtension: "wav") else { return }
            try? AVAudioSession.sharedInstance().setCategory(.ambient)
            guard let p = try? AVAudioPlayer(contentsOf: url) else { return }
            player?.stop()
            player = p
            last = (name, Date())
            p.play()
        }
    }

    /// สถานะออเดอร์เปลี่ยน: ส่งสลิปแล้ว และอาหารพร้อม/ส่งถึง มีเสียง · ร้านรับออเดอร์และกำลังไปส่ง = เงียบ
    func status(from before: String?, to now: String) {
        guard let before, before != now else { return }
        if ["pending_payment", "awaiting_slip"].contains(before) {
            if ["slip_review", "preparing"].contains(now) { play(.paid) }
        } else if now == "ready" || now == "delivered" {
            play(.ready)
        }
    }
}
