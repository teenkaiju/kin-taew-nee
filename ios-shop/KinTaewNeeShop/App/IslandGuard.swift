import SwiftUI
import UIKit

/// กันหัวหน้าจอไปอยู่ใต้รอยบาก: ระบบบางครั้งบอกระยะขอบบนมาแค่แถบสถานะเดิม (20) ทั้งที่จอมี Dynamic Island หรือรอยบาก
/// เครื่องที่บอกระยะถูกอยู่แล้ว (44 ขึ้นไป) ไม่เปลี่ยนอะไร
struct IslandGuard: UIViewRepresentable {
    /// เผื่อถึงใต้ Dynamic Island
    static let clear: CGFloat = 59

    /// ต้องเพิ่มขอบบนเท่าไร · screen = ขนาดจอเต็ม window = ขนาดหน้าต่าง top = ขอบบนที่ระบบบอก
    static func extra(screen: CGSize, window: CGSize, top: CGFloat) -> CGFloat {
        let long = max(screen.width, screen.height)
        guard window.height > window.width, abs(window.height - long) < 1, long >= 812, top < 44 else { return 0 }
        return clear - top
    }

    final class Probe: UIView {
        override func didMoveToWindow() {
            super.didMoveToWindow()
            fix()
        }

        override func layoutSubviews() {
            super.layoutSubviews()
            fix()
        }

        override func safeAreaInsetsDidChange() {
            super.safeAreaInsetsDidChange()
            fix()
        }

        private func fix() {
            guard UIDevice.current.userInterfaceIdiom == .phone, let window, let root = window.rootViewController else { return }
            let extra = IslandGuard.extra(screen: window.screen.bounds.size, window: window.bounds.size, top: window.safeAreaInsets.top)
            if root.additionalSafeAreaInsets.top != extra { root.additionalSafeAreaInsets.top = extra }
        }
    }

    func makeUIView(context: Context) -> Probe {
        let v = Probe()
        v.isUserInteractionEnabled = false
        v.isAccessibilityElement = false
        return v
    }

    func updateUIView(_ view: Probe, context: Context) { view.setNeedsLayout() }
}
