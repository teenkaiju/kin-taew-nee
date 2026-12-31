import SwiftUI

// สติกเกอร์ปิ่นโตในแชท ใช้ทุกห้อง (#216 · docs/CHAT-UI.md ข้อ 9) · รูปอยู่ในแอป (Assets.xcassets/Stickers) · คู่กับ Stickers.tsx บนเว็บ (ไฟล์นี้เหมือนกันทั้งแอปลูกค้าและแอปร้าน)

/// รหัสและชื่อตรงกับ shared/stickers.ts
enum Sticker: String, CaseIterable, Identifiable {
    case hello, thanks, ok, wait, cooking, done, coming, here, yummy, hungry, sorry, nevermind

    var id: String { rawValue }
    var name: String {
        switch self {
        case .hello: "สวัสดี"
        case .thanks: "ขอบคุณนะ"
        case .ok: "โอเค"
        case .wait: "รอแป๊บนะ"
        case .cooking: "กำลังทำ"
        case .done: "เสร็จแล้ว"
        case .coming: "กำลังไป"
        case .here: "ถึงแล้ว"
        case .yummy: "อร่อยมาก"
        case .hungry: "หิวแล้ว"
        case .sorry: "ขอโทษนะ"
        case .nevermind: "ไม่เป็นไร"
        }
    }
    /// ข้อความที่รายการแชทและแอปรุ่นเก่าอ่านได้
    var text: String { "สติกเกอร์ \(name)" }

    /// รหัสที่แอปรุ่นนี้รู้จัก · ไม่รู้จัก = ห้องแสดงชื่อเป็นข้อความธรรมดา
    init?(_ code: String?) {
        guard let code, let s = Sticker(rawValue: code) else { return nil }
        self = s
    }
}

struct StickerView: View {
    let sticker: Sticker
    var width: CGFloat = 116
    var body: some View {
        Image("Stickers/\(sticker.rawValue)").resizable().scaledToFit().frame(width: width)
            .shadow(color: .black.opacity(width > 60 ? 0.16 : 0), radius: 1.5, y: 1)
            .accessibilityLabel(sticker.text)
    }
}

/// ปุ่มหน้ายิ้มท้ายช่องพิมพ์: เปิดแผงสติกเกอร์แทนแป้นพิมพ์
struct StickerButton: View {
    @Binding var open: Bool
    /// หุบแป้นพิมพ์และแผงอื่นของห้อง
    let onOpen: () -> Void
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        Button {
            if !open { onOpen() }
            withAnimation(reduceMotion ? nil : .spring(duration: 0.3)) { open.toggle() }
        } label: {
            Image(systemName: "face.smiling").font(.system(size: 20, weight: .medium))
                .foregroundStyle(open ? Theme.brand : Theme.muted)
                .frame(width: 46, height: 46).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(open ? "ปิดสติกเกอร์" : "สติกเกอร์")
    }
}

/// แตะแล้วส่งทันที แผงยังเปิดอยู่
struct StickerPanel: View {
    let onPick: (Sticker) -> Void
    @State private var recent = false
    /// จำไว้ตอนเปิดแผง: แตะแล้วปุ่มไม่สลับที่ใต้นิ้ว
    @State private var used = StickerPanel.saved

    private static let key = "ktn.stickers"
    private static var saved: [Sticker] { (UserDefaults.standard.stringArray(forKey: key) ?? []).compactMap { Sticker($0) } }
    private static func remember(_ s: Sticker) {
        UserDefaults.standard.set(Array(([s] + saved.filter { $0 != s }).prefix(8)).map(\.rawValue), forKey: key)
    }

    var body: some View {
        let list = recent ? used : Sticker.allCases
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 4) {
                tab("ทั้งหมด", !recent) { recent = false }
                tab("ใช้ล่าสุด", recent) { recent = true }
            }
            if list.isEmpty {
                Text("สติกเกอร์ที่ส่งจะขึ้นที่นี่").font(.kFootnote).foregroundStyle(Theme.muted).frame(maxWidth: .infinity, minHeight: 80)
            } else {
                ScrollView {
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 72), spacing: 4)], spacing: 4) {
                        ForEach(list) { s in
                            Button {
                                Self.remember(s)
                                onPick(s)
                            } label: { StickerView(sticker: s, width: 68).padding(.vertical, 6).frame(maxWidth: .infinity).contentShape(Rectangle()) }
                                .buttonStyle(.plain)
                        }
                    }
                }
                .frame(maxHeight: 264)
                .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(.horizontal, 12)
        .frame(maxWidth: 820)
    }

    private func tab(_ title: String, _ on: Bool, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title).font(.kSubheadline.weight(.semibold)).foregroundStyle(on ? Theme.brand : Theme.muted)
                .padding(.horizontal, 14).frame(minHeight: 36)
                .background(on ? Theme.brandTint : .clear, in: Capsule())
                .frame(minHeight: 44).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}
