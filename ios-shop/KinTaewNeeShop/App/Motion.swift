import SwiftUI
import UIKit

/// จังหวะการเคลื่อนไหวชุดเดียวกันทุกแพลตฟอร์ม (ค่าเวลาตามแนวทาง transitions.dev)
/// เข้า 250 ms · ออก 150 ms · กดปุ่ม 80/150 ms · เปิด "ลดการเคลื่อนไหว" ในเครื่อง = ไม่เลื่อน ไม่ย่อ
enum Motion {
    static var reduced: Bool { UIAccessibility.isReduceMotionEnabled }

    static func curve(_ seconds: Double) -> Animation { .timingCurve(0.22, 1, 0.36, 1, duration: seconds) }

    /// เลื่อนตำแหน่ง ยุบ/ขยาย แถวเข้า แท็บ
    static var move: Animation { reduced ? .easeInOut(duration: 0.15) : curve(0.25) }
    /// สลับข้อความ/ปิด
    static var quick: Animation { reduced ? .easeInOut(duration: 0.15) : curve(0.15) }
    static var toastIn: Animation { reduced ? .easeInOut(duration: 0.15) : curve(0.35) }

    static let pressScale: CGFloat = 0.97
}

/// ปุ่มยุบลงใต้นิ้วเล็กน้อย: กด 80 ms ปล่อย 150 ms
struct PressEffect: ViewModifier {
    let pressed: Bool
    func body(content: Content) -> some View {
        content
            .scaleEffect(pressed && !Motion.reduced ? Motion.pressScale : 1)
            .animation(Motion.curve(pressed ? 0.08 : 0.15), value: pressed)
    }
}

/// แถว/การ์ดที่แตะได้ (แทน .plain เพื่อให้รู้ว่ากดติด)
struct RowButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.opacity(configuration.isPressed ? 0.75 : 1).modifier(PressEffect(pressed: configuration.isPressed))
    }
}
