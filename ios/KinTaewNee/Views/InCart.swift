import SwiftUI

// แตะเมนูที่มีในตะกร้าแล้ว (เจ้าของสั่ง 2 ม.ค. 2570) และคำอธิบายเมนูแบบย่อ · คู่กับ phone/InCartSheet.tsx

/// กล่องปรับจำนวนของเมนูที่อยู่ในตะกร้า
/// เมนูธรรมดา = ตัวปรับจำนวนเดียว · เมนูที่ปรับแต่งได้ = ทุกแบบที่เลือกไว้ พร้อม "ปรับแต่งใหม่" · 0 = เอาออก · ปิดกล่อง = ไม่เปลี่ยน
struct InCartSheet: View {
    let shopId: String
    let item: MenuItem
    let onNew: () -> Void
    @EnvironmentObject private var cart: CartStore
    @Environment(\.dismiss) private var dismiss
    @State private var qtys: [String: Int] = [:]
    @State private var tall: CGFloat = 320

    private var mine: [CartLine] { cart.lines(shopId).filter { $0.itemId == item.id } }
    private func qty(_ l: CartLine) -> Int { qtys[l.key] ?? l.qty }
    private var changed: Bool { mine.contains { qty($0) != $0.qty } }
    private var left: Int { mine.reduce(0) { $0 + qty($1) } }
    private var total: Int { mine.reduce(0) { $0 + qty($1) * $1.unitPrice } }
    /// เมนูธรรมดาแบบเดียว ไม่มีหมายเหตุ
    private var plain: Bool { !item.hasOptions && mine.count == 1 && mine[0].note.isEmpty }

    /// ตัวเลือกเดิมที่หมดหรือร้านเอาออกแล้ว: เพิ่มไม่ได้ ลดได้
    private func gone(_ l: CartLine) -> Bool {
        let now = Set((item.options ?? []).flatMap { g in g.choices.filter { $0.soldOut != true }.map { "\(g.id):\($0.id)" } })
        return !l.choices.allSatisfy(now.contains)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 0) {
                    Text(item.name).font(.noto(22, .title2, .bold)).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
                    Text("มีในตะกร้าแล้ว \(mine.reduce(0) { $0 + $1.qty })\(mine.count > 1 ? " · \(mine.count) แบบ" : "")").font(.kSubheadline).foregroundStyle(Theme.muted)
                }
                Spacer(minLength: 12)
                Button { dismiss() } label: { RoundIcon(name: "xmark", glyph: 15, fill: Theme.surface) }
                    .buttonStyle(PressDown()).accessibilityLabel("ปิด ไม่เปลี่ยนตะกร้า")
            }
            RowGroup {
                ForEach(Array(mine.enumerated()), id: \.element.id) { n, l in
                    if n > 0 { RowLine() }
                    row(l, n)
                }
            }
            if !plain {
                Button { dismiss(); onNew() } label: {
                    HStack(spacing: 12) {
                        VStack(alignment: .leading, spacing: 0) {
                            Text("ปรับแต่งใหม่").font(.noto(16, .body, .semibold)).foregroundStyle(Theme.brandDark)
                            Text("เลือกตัวเลือกอีกแบบ แยกเป็นอีกรายการ").font(.kFootnote).foregroundStyle(Theme.muted)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        RowNext()
                    }
                    .padding(.horizontal, 16).frame(minHeight: 64)
                    .background(Theme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                    .contentShape(Rectangle())
                }
                .buttonStyle(PressDown())
            }
            Button {
                cart.setQtys(shopId: shopId, qtys)
                dismiss()
            } label: {
                HStack {
                    Text(changed && left == 0 ? "เอาออกจากตะกร้า" : "อัปเดตตะกร้า")
                    Spacer()
                    if left > 0 { SoftPrice(value: total) }
                }
                .font(.noto(17, .headline, .bold)).foregroundStyle(changed ? .white : Theme.muted)
                .padding(.horizontal, 20).frame(maxWidth: .infinity, minHeight: 54)
                .background(changed ? (left == 0 ? Color(hex: 0xB91C1C) : Theme.brand) : Theme.fill, in: Capsule())
            }
            .buttonStyle(PressDown())
            .disabled(!changed)
            .padding(.top, 4)
        }
        .padding(.horizontal, 16).padding(.top, 24).padding(.bottom, 12)
        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { tall = $0 }
        .frame(maxHeight: .infinity, alignment: .top)
        .background(Theme.bgSoft)
        .presentationDetents([.height(tall)])
        .presentationDragIndicator(.visible)
        .presentationCornerRadius(26)
        .presentationBackground(Theme.bgSoft)
    }

    private func row(_ l: CartLine, _ n: Int) -> some View {
        let out = gone(l)
        return HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 1) {
                Text(plain ? "จำนวน" : "\(mine.count > 1 ? "แบบที่ \(n + 1)" : "แบบเดิม") · \(baht(l.unitPrice))").font(.noto(16, .body, .semibold)).foregroundStyle(Theme.ink)
                if plain {
                    Text("ราคา \(baht(l.unitPrice))").font(.kFootnote).foregroundStyle(Theme.muted)
                } else {
                    Text(l.choiceText.isEmpty ? "ธรรมดา" : l.choiceText).font(.kFootnote).foregroundStyle(Theme.muted)
                    if !l.note.isEmpty { Text("“\(l.note)”").font(.kFootnote).foregroundStyle(Theme.muted) }
                }
                if out { Text("ตัวเลือกนี้หมดแล้ว เพิ่มไม่ได้").font(.kFootnote).foregroundStyle(Theme.bad) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            QtyPill(qty: qty(l), name: l.name, width: 44, height: 44, onMinus: { qtys[l.key] = max(0, qty(l) - 1) },
                    onPlus: { if !out || qty(l) < l.qty { qtys[l.key] = min(50, qty(l) + 1) } })
        }
        .padding(.vertical, 10)
        .frame(minHeight: 72)
    }
}

/// คำอธิบายเมนูในหน้าร้าน: ไม่เกิน 2 บรรทัด ยาวกว่านั้นลงท้าย "… อ่านต่อ" (แตะแถวแล้วเห็นเต็มในแผ่นเมนู)
struct ShortAbout: View {
    let text: String
    @State private var whole: CGFloat = 0
    @State private var two: CGFloat = 0
    private var long: Bool { whole > two + 1 }

    var body: some View {
        Text(text).lineLimit(2).multilineTextAlignment(.leading)
            .frame(maxWidth: .infinity, alignment: .leading)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { two = $0 }
            .background(alignment: .top) {
                // วัดความสูงจริงของข้อความเต็ม
                Text(text).fixedSize(horizontal: false, vertical: true).hidden()
                    .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { whole = $0 }
                    .accessibilityHidden(true)
            }
            .overlay(alignment: .bottomTrailing) {
                if long {
                    Text("… \(Text("อ่านต่อ").fontWeight(.semibold).foregroundStyle(Theme.ink))")
                        .padding(.leading, 22)
                        .background(LinearGradient(stops: [.init(color: Theme.surface.opacity(0), location: 0), .init(color: Theme.surface, location: 0.28)], startPoint: .leading, endPoint: .trailing))
                        .accessibilityHidden(true)
                }
            }
            .font(.kFootnote).foregroundStyle(Theme.muted)
    }
}

extension MenuItem {
    /// คำอธิบายที่มีข้อความจริง
    var about: String? {
        let d = (description ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        return d.isEmpty ? nil : d
    }
}
