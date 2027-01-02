import SwiftUI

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
            .font(.b(13)).foregroundStyle(Theme.muted)
    }
}
