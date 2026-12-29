import SwiftUI

/// แถบล่างแบบกระจกลอยของมือถือ (Liquid Glass)
/// iOS 26 ขึ้นไป = กระจกของระบบ · iOS 17-25 = แผ่นฝ้าทรงเดียวกัน · ระบบทำให้ทึบเองเมื่อเปิด "ลดความโปร่งใส"
enum GlassBar {
    static let height: CGFloat = 60
    /// ที่ว่างท้ายหน้าที่ต้องเว้นให้แถบ (แถบ + ช่องไฟ)
    static let room: CGFloat = 68
}

extension View {
    @ViewBuilder
    func glassCapsule() -> some View {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            glassEffect(.regular.interactive(), in: .capsule)
        } else {
            frostedCapsule()
        }
        #else
        frostedCapsule()
        #endif
    }

    private func frostedCapsule() -> some View {
        background {
            Capsule().fill(.regularMaterial)
                .overlay { Capsule().strokeBorder(.white.opacity(0.3), lineWidth: 0.5) }
                .shadow(color: .black.opacity(0.14), radius: 14, y: 6)
        }
    }

    /// iOS 26: ขอบบนของหน้าที่เลื่อนได้เป็นพื้นชัด ไม่ให้เนื้อหาซ้อนกับชื่อหน้า
    @ViewBuilder
    func clearHeader() -> some View {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) { scrollEdgeEffectStyle(.hard, for: .top) } else { self }
        #else
        self
        #endif
    }

    /// วางแถบลอยกลางล่างจอ: เครื่องที่มีขีดกลับบ้านลงไปชิดขีด เครื่องที่ไม่มีเว้นจากขอบ
    func glassDock() -> some View {
        GeometryReader { g in
            self.frame(maxWidth: 520)
                .padding(.horizontal, 16)
                .padding(.bottom, g.safeAreaInsets.bottom > 0 ? -12 : 8)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
        }
    }
}
