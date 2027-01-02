import SwiftUI

/// แถบล่างแบบกระจกลอยของมือถือ (Liquid Glass)
/// iPhone iOS 26 ขึ้นไป = แถบเมนูของระบบ ได้แก้วแท้และหยดแก้วที่ลากตามนิ้ว (`system`)
/// iOS 17-25 = แถบวาดเองเป็นแผ่นฝ้าทรงเดียวกัน · ระบบทำให้ทึบเองเมื่อเปิด "ลดความโปร่งใส"
@MainActor
enum GlassBar {
    /// ใช้แถบเมนูของระบบแทนแถบที่วาดเอง
    static let system: Bool = {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) { return UIDevice.current.userInterfaceIdiom == .phone }
        #endif
        return false
    }()

    static let height: CGFloat = 60
    /// ที่ว่างท้ายหน้าที่ต้องเว้นให้แถบ (แถบ + ช่องไฟ)
    static let room: CGFloat = system ? 0 : 68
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

/// แถวแท็บบนแถบกระจก: แตะเพื่อสลับ หรือวางนิ้วแล้วลาก เม็ดสีวิ่งตามนิ้ว ปล่อยแล้วดีดเข้าแท็บที่ใกล้สุด
/// หน้าจอเปลี่ยนตอนปล่อยนิ้วเท่านั้น · ลากไม่ข้ามแท็บ = อยู่หน้าเดิม
struct GlassTabRow<Cell: View>: View {
    let count: Int
    let selected: Int
    /// ลากไปปล่อยที่แท็บอื่น
    let onPick: (Int) -> Void
    /// (ลำดับ, กำลังติดสีอยู่)
    @ViewBuilder let cell: (Int, Bool) -> Cell
    @GestureState private var finger: CGFloat?
    @State private var width: CGFloat = 0
    @Environment(\.accessibilityReduceMotion) private var still

    private var slot: CGFloat { width / CGFloat(max(1, count)) }
    private var lit: Int { finger.map(index) ?? selected }
    private var center: CGFloat {
        guard let finger else { return slot * (CGFloat(selected) + 0.5) }
        return min(max(finger, slot / 2), max(slot / 2, width - slot / 2))
    }

    private func index(_ x: CGFloat) -> Int {
        guard slot > 0 else { return selected }
        return min(max(Int(x / slot), 0), count - 1)
    }

    var body: some View {
        HStack(spacing: 0) { ForEach(0 ..< count, id: \.self) { i in cell(i, i == lit) } }
            .background(alignment: .leading) { pill }
            .onGeometryChange(for: CGFloat.self, of: { $0.size.width }, action: { width = $0 })
            .contentShape(Rectangle())
            .highPriorityGesture(
                DragGesture(minimumDistance: 8)
                    .updating($finger) { v, x, _ in x = v.location.x }
                    .onEnded { v in
                        let i = index(v.location.x)
                        if i != selected { onPick(i) }
                    }
            )
            .sensoryFeedback(.selection, trigger: lit) { _, _ in finger != nil }
    }

    /// เม็ดสีใต้แท็บ: ตอนลากยกตัวใหญ่ขึ้นและมีขอบแสงแบบหยดแก้ว
    private var pill: some View {
        let held = finger != nil
        return Capsule().fill(Theme.brandTint.opacity(held ? 0.65 : 0.85))
            .overlay {
                Capsule().strokeBorder(LinearGradient(colors: [.white.opacity(0.9), .white.opacity(0.25)], startPoint: .top, endPoint: .bottom), lineWidth: 1)
                    .opacity(held ? 1 : 0)
            }
            .shadow(color: .black.opacity(held ? 0.14 : 0), radius: 6, y: 2)
            .frame(width: max(0, slot - 4), height: 52)
            .scaleEffect(x: held && !still ? 1.1 : 1, y: held && !still ? 1.1 : 1)
            .offset(x: center - max(0, slot - 4) / 2)
            .animation(still ? nil : held ? .interactiveSpring(response: 0.18, dampingFraction: 0.82) : .spring(response: 0.36, dampingFraction: 0.76), value: finger)
            .animation(still ? nil : .spring(response: 0.36, dampingFraction: 0.76), value: selected)
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }
}
