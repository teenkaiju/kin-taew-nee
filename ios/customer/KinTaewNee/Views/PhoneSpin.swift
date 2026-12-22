import SwiftUI

// จับฉลากบนมือถือ (M-Spin): ปิ่นโตใหญ่กลางจอ ได้ร้านแล้วขึ้นการ์ดใต้ปิ่นโต · ตัวกรองอยู่หลังปุ่มมุมขวา

extension SpinView {
    private var filtered: Bool { !openOnly || budget > 0 || method != "all" }

    var phone: some View {
        VStack(spacing: 0) {
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 8) {
                    Text("คิดไม่ออก เขย่าเลย").font(.noto(28, .largeTitle, .bold)).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
                    Spacer(minLength: 0)
                    Button { filterOpen = true } label: {
                        RoundIcon(name: "slider.horizontal.3")
                            .overlay(alignment: .topTrailing) { if filtered { Circle().fill(Theme.brand).frame(width: 10, height: 10).padding(3) } }
                    }
                    .buttonStyle(PressDown())
                    .accessibilityLabel("ตัวกรอง")
                    .accessibilityValue(filtered ? filterText : "ค่าเริ่มต้น")
                }
                Text(status).font(.kBody).foregroundStyle(Theme.muted)
            }
            .padding(.top, 8)
            ErrorBanner(message: error).padding(.top, 8)
            Spacer(minLength: 12)
            Button { shake() } label: {
                // จอเตี้ยหรือตัวหนังสือใหญ่: ปิ่นโตเล็กลงให้ปุ่มไม่ตกจอ
                ViewThatFits(in: .vertical) {
                    art(306)
                    art(240)
                    art(170)
                    art(110)
                }
            }
            .buttonStyle(.plain)
            .disabled(pool.isEmpty)
            .accessibilityLabel("แตะปิ่นโตเพื่อสุ่มร้าน")
            Spacer(minLength: 12)
            Group {
                if let w = winner {
                    VStack(spacing: 4) {
                        NavigationLink(value: Route.shop(w.id)) { card(w) }.buttonStyle(PressDown())
                        Button("ไม่เอาร้านนี้วันนี้") {
                            skipToday.add(w.id)
                            withAnimation(Motion.slide) { winner = nil }
                        }
                        .font(.noto(14, .subheadline, .semibold)).foregroundStyle(Theme.muted).frame(minHeight: 44)
                    }
                    .id(w.id)
                    .transition(still ? .opacity : .scale(scale: 0.92).combined(with: .opacity))
                } else if loaded, pool.isEmpty {
                    VStack(spacing: 4) {
                        Text(skipToday.ids.isEmpty ? "ลองปิด \"เปิดอยู่เท่านั้น\" หรือเพิ่มงบ" : "ร้านที่ตรงเงื่อนไขถูกข้ามไว้วันนี้ทั้งหมด").font(.kCallout).foregroundStyle(Theme.muted)
                        if !skipToday.ids.isEmpty {
                            Button("ล้างร้านที่ข้ามไว้วันนี้") { skipToday.clear() }
                                .font(.noto(15, .callout, .semibold)).foregroundStyle(Theme.brandDark).frame(minHeight: 44)
                        }
                    }
                } else {
                    Text("เขย่าเครื่อง หรือแตะที่ปิ่นโต").font(.kCallout).foregroundStyle(Theme.muted)
                }
            }
            .frame(minHeight: 100)
            Spacer(minLength: 8)
            Button(winner == nil ? "เขย่าเลย" : "เขย่าอีกที") { shake() }
                .buttonStyle(PillButton())
                .disabled(pool.isEmpty || shaking)
        }
        .padding(.horizontal, 16).padding(.bottom, tab ? 16 : 8)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Theme.bgSoft)
        .toolbar(tab ? .hidden : .visible, for: .navigationBar)
        .toolbarRole(.editor)
        .sheet(isPresented: $filterOpen) { filterSheet }
    }

    private var status: String {
        if !loaded { return "กำลังโหลดร้าน…" }
        if pool.isEmpty { return "ไม่มีร้านที่ตรงเงื่อนไข" }
        return openOnly ? "ได้ร้านเดียวไปเลย จากร้านที่เปิดอยู่ \(pool.count) ร้าน" : "ได้ร้านเดียวไปเลย จาก \(pool.count) ร้าน"
    }

    private func art(_ h: CGFloat) -> some View {
        Pinto(height: h)
            .phaseAnimator([0.0, -10, 9, -7, 5, 0], trigger: wobble) { v, deg in v.rotationEffect(.degrees(still ? 0 : deg), anchor: .top) } animation: { _ in .easeInOut(duration: 0.12) }
            .frame(maxWidth: .infinity)
            .contentShape(Rectangle())
    }

    private func card(_ s: ShopSummary) -> some View {
        let from = menus.filter { $0.shopId == s.id }.map(\.price).min()
        let sub = [loc.distanceText(lat: s.lat, lng: s.lng), s.isOpen ? "ราว \(s.waitMinutes) นาที" : "ปิดอยู่", from.map { "เริ่ม \(baht($0))" }].compactMap { $0 }.joined(separator: " ")
        return HStack(spacing: 12) {
            Thumb(path: s.imageUrl, size: 76, radius: 16)
            VStack(alignment: .leading, spacing: 0) {
                Text(Self.clean(s.name)).font(.noto(17, .headline, .semibold)).foregroundStyle(Theme.ink).lineLimit(2)
                Text(sub).font(.noto(14, .subheadline)).foregroundStyle(Theme.muted).lineLimit(1)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            RowNext()
        }
        .padding(12)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .padding(.horizontal, 16)
        .accessibilityElement(children: .combine)
        .accessibilityHint("ไปที่ร้านนี้")
    }

    private var filterSheet: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("ร้านแบบไหน").font(.kTitle2).foregroundStyle(Theme.ink)
            Toggle(isOn: $openOnly) { Text("เปิดอยู่เท่านั้น").font(.noto(16, .body, .medium)).foregroundStyle(Theme.ink) }.toggleStyle(SpringSwitch())
            Text("งบต่อเมนู").font(.kHeadline).foregroundStyle(Theme.ink)
            WrapLayout(spacing: 8) {
                ForEach(Self.budgets, id: \.self) { b in Chip(title: b == 0 ? "ไม่จำกัด" : "ไม่เกิน \(baht(b))", on: budget == b) { budget = b } }
            }
            Text("วิธีรับ").font(.kHeadline).foregroundStyle(Theme.ink)
            WrapLayout(spacing: 8) {
                ForEach(["all", "pickup", "delivery", "dinein"], id: \.self) { m in Chip(title: m == "all" ? "ทุกแบบ" : Labels.method(m), on: method == m) { method = m } }
            }
            Button(pool.isEmpty ? "ไม่มีร้านที่ตรงเงื่อนไข" : "ใช้ตัวกรองนี้ \(pool.count) ร้าน") { filterOpen = false }
                .buttonStyle(PillButton())
        }
        .padding(.horizontal, 16).padding(.top, 26).padding(.bottom, 8)
        .fitSheet()
    }
}
