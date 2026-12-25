import SwiftUI

// ตั้งร้านให้ครบ และหมวดในหน้าแรกของลูกค้า (เว็บ: SetupCard.tsx, GroupPicker.tsx)

/// การ์ดบนหน้าออเดอร์ (เจ้าของร้านเท่านั้น): บอกว่าเหลืออะไร แตะแล้วไปหน้านั้น · ครบหรือกดซ่อนแล้วหายไป
struct SetupCard: View {
    @EnvironmentObject private var store: ShopStore
    @EnvironmentObject private var router: Router
    @Environment(\.screen) private var screen
    @AppStorage("setupHidden") private var hiddenShop = ""
    @State private var data: ShopSetup?

    private struct Step: Identifiable {
        let done: Bool, title: String, why: String, menu: Bool
        var id: String { title }
    }

    private func steps(_ d: ShopSetup) -> [Step] {
        [
            Step(done: d.steps.menu, title: "เพิ่มเมนูแรก", why: "ลูกค้าสั่งได้เมื่อมีเมนู", menu: true),
            Step(done: d.steps.cover, title: "ใส่รูปหน้าร้าน", why: "ขึ้นในหน้าแรกของลูกค้า", menu: false),
            Step(done: d.steps.photos, title: "ใส่รูปเมนูอย่างน้อยครึ่งหนึ่ง", why: "มีรูปแล้ว \(d.photos) จาก \(d.menus) เมนู", menu: true),
            Step(done: d.steps.hours, title: "ตั้งเวลาเปิด-ปิด", why: "ร้านเปิดและปิดเองตามเวลา", menu: false),
            Step(done: d.steps.groups, title: "เลือกหมวดอาหาร", why: "ลูกค้าแตะหมวดแล้วเจอร้านนี้", menu: false),
        ]
    }

    var body: some View {
        // VStack ว่างยังเรียก .task ได้ (Group ที่ว่างไม่เรียก)
        VStack(spacing: 0) {
            if store.isOwner, let shop = store.shop, hiddenShop != shop.id, let data {
                let all = steps(data), left = all.filter { !$0.done }
                if !left.isEmpty { card(all, screen.wide ? Array(left.prefix(1)) : left, shop.id) }
            }
        }
        .task(id: store.shop?.id) {
            guard store.isOwner, let id = store.shop?.id, hiddenShop != id else { return }
            data = try? await APIClient.shared.get("/shop/setup")
        }
    }

    private func card(_ all: [Step], _ rows: [Step], _ shopId: String) -> some View {
        let done = all.filter(\.done).count
        return VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 8) {
                Text("ตั้งร้านให้ครบ").font(.b(17, .bold)).accessibilityAddTraits(.isHeader)
                Spacer(minLength: 0)
                Text("\(done) จาก \(all.count)").font(.b(14)).foregroundStyle(Theme.muted)
                Button("ซ่อน") { withAnimation(Motion.move) { hiddenShop = shopId } }
                    .font(.b(14, .semibold)).foregroundStyle(Theme.muted).frame(minWidth: 44, minHeight: 44)
            }
            GeometryReader { g in
                Capsule().fill(Theme.brandTint).overlay(alignment: .leading) { Capsule().fill(Theme.brand).frame(width: g.size.width * CGFloat(done) / CGFloat(all.count)) }
            }
            .frame(height: 5).accessibilityHidden(true)
            ForEach(rows) { r in
                Button {
                    if r.menu { router.tab = .menu } else { router.home.append(.settings) }
                } label: {
                    HStack {
                        VStack(alignment: .leading, spacing: 0) {
                            Text(r.title).font(.b(16, .semibold))
                            Text(r.why).font(.b(14)).foregroundStyle(Theme.muted)
                        }
                        .multilineTextAlignment(.leading)
                        Spacer(minLength: 0)
                        Image(systemName: "chevron.right").font(.system(size: 13, weight: .semibold)).foregroundStyle(Theme.dim)
                    }
                    .frame(minHeight: 54)
                    .contentShape(Rectangle())
                }
                .buttonStyle(RowButtonStyle())
            }
        }
        .foregroundStyle(Theme.ink)
        .padding(.horizontal, 16).padding(.top, 4).padding(.bottom, 6)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
    }
}

/// หมวดในหน้าแรกของลูกค้า: ปกติระบบจัดให้จากชื่อเมนู · แตะเลือกเองได้ไม่เกิน groupsMax หมวด
struct GroupPicker: View {
    @Binding var value: [String]?
    @State private var auto: [String] = []

    var body: some View {
        let now = value ?? auto
        VStack(alignment: .leading, spacing: 8) {
            Text("หมวดในหน้าแรกของลูกค้า").font(.kSubheadline.weight(.medium))
            FlowLayout {
                ForEach(foodGroups, id: \.self) { g in
                    Chip(title: g, on: now.contains(g)) {
                        let next = now.contains(g) ? now.filter { $0 != g } : Array((now + [g]).suffix(groupsMax))
                        value = next.isEmpty ? nil : next
                    }
                }
            }
            Text(value != nil ? "ร้านเลือกเอง ไม่เกิน \(groupsMax) หมวด" : auto.isEmpty ? "ยังไม่มีเมนูที่เข้าหมวดไหน แตะเลือกหมวดของร้าน" : "ระบบจัดให้จากชื่อเมนู แตะเพื่อเปลี่ยนเอง").hint()
            if value != nil { Button("ให้ระบบจัดให้") { value = nil }.font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.brandDark).frame(minHeight: 44) }
        }
        .task { auto = (try? await APIClient.shared.get("/shop/setup", as: ShopSetup.self))?.auto ?? [] }
    }
}
