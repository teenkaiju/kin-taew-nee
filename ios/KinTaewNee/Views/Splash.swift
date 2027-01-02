import SwiftUI

/// หน้าเปิดแอป: พื้นส้ม ปิ่นโตซ้อนทีละชั้นจนร้านหน้าแรกมา · เกิน 5 วินาที = เข้าหน้าแรกแล้วบอกว่าเน็ตช้า
struct SplashView: View {
    var body: some View {
        ZStack {
            Theme.brand.ignoresSafeArea()
            Circle().fill(Color(hex: 0xAB390A)).frame(width: 360, height: 360).offset(y: -40)
            VStack(spacing: 0) {
                StackingPinto(ink: .white, fill: .white, height: 168)
                Text("กินแถวนี้").font(.noto(32, .largeTitle, .bold)).padding(.top, 24)
                Text("ข้าวหลังมอ สั่งก่อน ไปถึงได้เลย").font(.noto(15, .callout))
            }
            .foregroundStyle(.white)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("กินแถวนี้ กำลังโหลด")
    }
}

/// ปิ่นโตวางทีละชั้นจากล่างขึ้นบน วนไปเรื่อย ๆ · ลดการเคลื่อนไหว = ครบสามชั้นนิ่ง ๆ
struct StackingPinto: View {
    var ink: Color = Theme.ink
    var fill: Color = Theme.brand
    let height: CGFloat
    @Environment(\.accessibilityReduceMotion) private var still

    var body: some View {
        if still { Pinto(ink: ink, fill: fill, height: height) } else {
            TimelineView(.animation) { time in
                let t = time.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 1.8)
                ZStack {
                    Pinto(tiers: [.empty, .empty, .empty], ink: ink, empty: .clear, height: height)
                    // ชั้นล่างมาก่อน
                    layer([.empty, .empty, .fill], at: t)
                    layer([.empty, .fill, .empty], at: t - 0.2)
                    layer([.fill, .empty, .empty], at: t - 0.4)
                }
            }
        }
    }

    private func layer(_ tiers: [Pinto.Tier], at t: Double) -> some View {
        let p = min(max(t / 0.4, 0), 1)
        let ease = 1 - pow(1 - p, 3)
        let leave = min(max((1.15 - t) / 0.25, 0), 1)
        return Pinto(tiers: tiers, ink: .clear, fill: fill, empty: .clear, height: height)
            .offset(y: -height * 0.1 * (1 - ease))
            .opacity(ease * leave)
    }
}

/// รอนานเกิน 5 วินาที: บอกว่ายังโหลดอยู่ และให้ลองใหม่ได้
struct SlowNetBar: View {
    static let after: UInt64 = 5_000_000_000
    let waiting: Bool
    let retry: () async -> Void
    @State private var slow = false
    @State private var round = 0

    var body: some View {
        Group {
            if slow, waiting {
                HStack(spacing: 12) {
                    VStack(alignment: .leading, spacing: 0) {
                        Text("เน็ตช้า กำลังโหลดอยู่").font(.noto(15, .callout, .semibold))
                        Text("รออีกนิด หรือลองใหม่ได้เลย").font(.kFootnote)
                    }
                    .foregroundStyle(.white)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    Button {
                        round += 1
                        Task { await retry() }
                    } label: { Text("ลองใหม่").font(.noto(14, .subheadline, .semibold)).foregroundStyle(Color(hex: 0x111111)).padding(.horizontal, 16).frame(minHeight: 44).background(.white, in: Capsule()) }
                        .buttonStyle(PressDown())
                }
                .padding(.leading, 16).padding(.trailing, 12).padding(.vertical, 12)
                .background(Color(hex: 0x1C1917), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                .padding(.horizontal, 16).padding(.bottom, 12)
                .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .animation(Motion.enter, value: slow && waiting)
        .task(id: "\(waiting)-\(round)") {
            slow = false
            guard waiting else { return }
            try? await Task.sleep(nanoseconds: Self.after)
            if !Task.isCancelled { slow = true }
        }
    }
}

/// แท่งเทาระหว่างรอ
struct Bone: View {
    var width: CGFloat?
    var height: CGFloat = 14
    var radius: CGFloat = 7
    var body: some View {
        RoundedRectangle(cornerRadius: radius, style: .continuous).fill(Color(light: 0xE5E5EA, dark: 0x2C2C2E))
            .frame(maxWidth: width == nil ? .infinity : nil).frame(width: width, height: height)
    }
}

/// จางเข้าออกช้า ๆ ให้รู้ว่ายังทำงานอยู่ · ลดการเคลื่อนไหว = นิ่ง
struct Breathing: ViewModifier {
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var dim = false
    func body(content: Content) -> some View {
        content.opacity(dim ? 0.55 : 1)
            .animation(still ? nil : .easeInOut(duration: 0.8).repeatForever(autoreverses: true), value: dim)
            .onAppear { if !still { dim = true } }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("กำลังโหลด")
    }
}

/// รายการร้านหน้าแรกระหว่างรอ
struct ShopBones: View {
    var body: some View {
        VStack(spacing: 12) {
            ForEach(0 ..< 4, id: \.self) { _ in
                HStack(spacing: 14) {
                    Bone(width: 84, height: 84, radius: 16)
                    VStack(alignment: .leading, spacing: 10) { Bone(width: 150); Bone(width: 110); Bone(width: 70) }
                    Spacer(minLength: 0)
                }
                .padding(14)
                .background(Theme.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            }
        }
        .modifier(Breathing())
    }
}

/// เมนูของร้านระหว่างรอ
struct MenuBones: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Bone(width: 215)
            Bone(width: 155)
            HStack(spacing: 18) { Bone(width: 72); Bone(width: 62); Bone(width: 72) }.padding(.vertical, 6)
            ForEach(0 ..< 5, id: \.self) { _ in
                HStack(spacing: 12) {
                    Bone(width: 72, height: 72, radius: 14)
                    VStack(alignment: .leading, spacing: 10) { Bone(width: 138); Bone(width: 82); Bone(width: 44) }
                    Spacer(minLength: 0)
                    Bone(width: 44, height: 44, radius: 22)
                }
                .padding(.vertical, 8)
            }
        }
        .modifier(Breathing())
    }
}
