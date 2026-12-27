import PhotosUI
import SwiftUI
import UIKit

// MARK: - โครงหน้า

/// หน้าย่อยทั่วไป: เลื่อนได้ การ์ดเรียงลงมา ดึงลงเพื่อรีเฟรช
/// จอกว้าง: การ์ดเรียงหลายคอลัมน์ตามที่ว่าง (form = แบบกรอก คงคอลัมน์เดียว)
struct Page<Content: View>: View {
    let title: String
    var form = false
    var refresh: (() async -> Void)?
    @ViewBuilder let content: () -> Content
    @Environment(\.screen) private var screen

    private var columns: Bool { screen.wide && !form }

    var body: some View {
        ScrollView {
            (columns ? AnyLayout(CardColumns()) : AnyLayout(VStackLayout(alignment: .leading, spacing: 14))) { content() }
                .padding(16)
                .frame(maxWidth: columns ? 1240 : 720)
                .frame(maxWidth: .infinity)
        }
        .background(Theme.bgSoft)
        .scrollDismissesKeyboard(.interactively)
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
        .modifier(OptionalRefresh(action: refresh))
    }
}

private struct OptionalRefresh: ViewModifier {
    let action: (() async -> Void)?
    func body(content: Content) -> some View {
        if let action { content.refreshable { await action() } } else { content }
    }
}

/// โหลดข้อมูลหน้าเดียวจาก path เดียว
@MainActor
final class Loader<T: Decodable>: ObservableObject {
    @Published var data: T?
    @Published var error: String?
    @Published var busy = false
    let path: String

    init(_ path: String) { self.path = path }

    func load() async {
        do {
            data = try await APIClient.shared.get(path)
            error = nil
        } catch {
            if let m = userMessage(error) { self.error = m }
        }
    }

    /// ทำคำสั่งแล้วโหลดใหม่ · ผิดพลาด = แสดงข้อความในหน้า · คืน true เมื่อสำเร็จ
    @discardableResult
    func run(_ work: () async throws -> Void) async -> Bool {
        busy = true
        defer { busy = false }
        do {
            try await work()
            error = nil
            await load()
            return true
        } catch {
            Haptic.error()
            Chime.shared.play(.error)
            if let m = userMessage(error) { self.error = m }
            return false
        }
    }
}

/// หมุนรอ หรือบอกว่าโหลดไม่ได้พร้อมปุ่มลองใหม่
struct LoadingOrError: View {
    let error: String?
    let retry: () async -> Void
    var body: some View {
        VStack(spacing: 12) {
            if let error {
                Text(error).font(.kSubheadline).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
                Button("ลองใหม่") { Task { await retry() } }.buttonStyle(SecondaryButtonStyle(full: false))
            } else {
                ProgressView()
            }
        }
        .frame(maxWidth: .infinity, minHeight: 200)
    }
}

// MARK: - การ์ด ป้าย ปุ่ม

struct CardBackground: ViewModifier {
    func body(content: Content) -> some View {
        content
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Theme.line.opacity(0.7), lineWidth: 1))
    }
}

extension View {
    func card() -> some View { modifier(CardBackground()).columnItem() }
    func solidSheet() -> some View { presentationBackground(Theme.bgSoft) }
    /// ข้อความรอง
    func hint() -> some View { font(.kFootnote).foregroundStyle(Theme.muted).fixedSize(horizontal: false, vertical: true) }
}

/// การ์ดที่มีหัวข้อ
struct Section2<Content: View>: View {
    let title: String
    var note: String?
    @ViewBuilder let content: () -> Content
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title).font(.kHeadline).accessibilityAddTraits(.isHeader)
            if let note { Text(note).hint() }
            content()
        }
        .card()
    }
}

struct Pill: View {
    enum Tone { case gray, ok, warn, bad, brand, dark }
    let text: String
    var tone: Tone = .gray

    var body: some View {
        Text(text)
            .font(.kCaption.weight(.semibold))
            .padding(.horizontal, 9).padding(.vertical, 4)
            .foregroundStyle(colors.0)
            .background(colors.1, in: Capsule())
            .lineLimit(1)
    }

    private var colors: (Color, Color) {
        switch tone {
        case .gray: return (Theme.muted, Theme.fill)
        case .ok: return (Theme.ok, Theme.okBg)
        case .warn: return (Theme.warn, Theme.warnBg)
        case .bad: return (Theme.bad, Theme.badBg)
        case .brand: return (Theme.brandDark, Theme.brandTint)
        case .dark: return (.white, Theme.heroBg)
        }
    }

    /// สีป้ายตามสถานะออเดอร์
    static func order(_ status: String) -> Pill {
        let tone: Tone
        switch status {
        case "cancelled", "rejected": tone = .bad
        case "ready", "delivered", "served", "completed": tone = .ok
        case "delivering": tone = .brand
        default: tone = .warn
        }
        return Pill(text: Labels.status(status), tone: tone)
    }
}

/// ปุ่มหลักส้มอิฐ
struct PrimaryButtonStyle: ButtonStyle {
    var full = true
    var height: CGFloat = 50
    /// กว้างสุดบนจอกว้าง (.infinity = มีปุ่มอื่นต่อท้ายในแถว ให้เต็มที่ว่าง)
    var cap: CGFloat = 720
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.kHeadline)
            .multilineTextAlignment(.center)
            .padding(.horizontal, 16)
            .frame(maxWidth: full ? cap : nil, minHeight: height)
            .foregroundStyle(.white)
            .background(enabled ? Theme.brand : Theme.muted.opacity(0.5), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            .opacity(configuration.isPressed ? 0.85 : 1)
            .modifier(PressEffect(pressed: configuration.isPressed))
            .contentShape(Rectangle())
            .frame(maxWidth: full ? .infinity : nil)
    }
}

/// ปุ่มรองพื้นขาวมีขอบ (danger = ตัวแดง)
struct SecondaryButtonStyle: ButtonStyle {
    var full = true
    var danger = false
    var height: CGFloat = 44
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.kSubheadline.weight(.semibold))
            .multilineTextAlignment(.center)
            .padding(.horizontal, 14)
            .frame(maxWidth: full ? 720 : nil, minHeight: height)
            .foregroundStyle(danger ? Theme.bad : Theme.ink)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(danger ? Theme.bad.opacity(0.35) : Theme.line))
            .opacity(!enabled ? 0.45 : configuration.isPressed ? 0.75 : 1)
            .modifier(PressEffect(pressed: configuration.isPressed))
            .contentShape(Rectangle())
            .frame(maxWidth: full ? .infinity : nil)
    }
}

struct Chip: View {
    let title: String
    var on = false
    /// ของหมด: ตัวแดงขีดฆ่า
    var off = false
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Text(title)
                .font(.kSubheadline.weight(on ? .semibold : .regular))
                .strikethrough(off)
                .padding(.horizontal, 14)
                .frame(minHeight: 38)
                .foregroundStyle(off ? Theme.bad : on ? Theme.onInk : Theme.ink)
                .background(off ? Theme.badBg : on ? Theme.ink : Theme.surface, in: Capsule())
                .overlay(Capsule().stroke(on || off ? Color.clear : Theme.line))
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// แถวชิปเลื่อนแนวนอน
struct ChipRow<Content: View>: View {
    @ViewBuilder let content: () -> Content
    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) { content() }.padding(.horizontal, 16)
        }
        .padding(.horizontal, -16)
    }
}

/// เรียงชิปหลายบรรทัด
struct FlowLayout: Layout {
    var spacing: CGFloat = 8
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let rows = arrange(proposal.width ?? 320, subviews)
        return CGSize(width: proposal.width ?? rows.width, height: rows.height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let rows = arrange(bounds.width, subviews)
        for (i, p) in rows.points.enumerated() {
            subviews[i].place(at: CGPoint(x: bounds.minX + p.x, y: bounds.minY + p.y), proposal: ProposedViewSize(width: min(bounds.width, subviews[i].sizeThatFits(.unspecified).width), height: nil))
        }
    }

    private func arrange(_ width: CGFloat, _ subviews: Subviews) -> (points: [CGPoint], width: CGFloat, height: CGFloat) {
        var points: [CGPoint] = []
        var x: CGFloat = 0, y: CGFloat = 0, line: CGFloat = 0, widest: CGFloat = 0
        for v in subviews {
            let s = v.sizeThatFits(ProposedViewSize(width: width, height: nil))
            let w = min(s.width, width)
            if x > 0, x + w > width {
                x = 0
                y += line + spacing
                line = 0
            }
            points.append(CGPoint(x: x, y: y))
            x += w + spacing
            widest = max(widest, x - spacing)
            line = max(line, s.height)
        }
        return (points, widest, y + line)
    }
}

struct ErrorBanner: View {
    let message: String?
    var body: some View {
        if let message {
            Text(message)
                .font(.kSubheadline)
                .foregroundStyle(Theme.bad)
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Theme.badBg, in: RoundedRectangle(cornerRadius: 12))
                .accessibilityLabel("ผิดพลาด: \(message)")
        }
    }
}

struct NoteBox: View {
    enum Tone { case warn, ok, info, bad }
    let text: String
    var tone: Tone = .info
    var body: some View {
        Text(text)
            .font(.kSubheadline)
            .foregroundStyle(tone == .warn ? Theme.warn : tone == .ok ? Theme.ok : tone == .bad ? Theme.bad : Theme.ink)
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(tone == .warn ? Theme.warnBg : tone == .ok ? Theme.okBg : tone == .bad ? Theme.badBg : Theme.fill, in: RoundedRectangle(cornerRadius: 12))
    }
}

struct EmptyNote: View {
    let text: String
    var body: some View {
        Text(text)
            .font(.kSubheadline).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
            .padding(24)
            .frame(maxWidth: .infinity)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Theme.line, style: StrokeStyle(lineWidth: 1, dash: [5, 4])))
    }
}

// MARK: - ช่องกรอก

struct Field: View {
    let label: String
    @Binding var text: String
    var placeholder = ""
    var keyboard: UIKeyboardType = .default
    var hint: String?
    var multiline = false
    var caps: TextInputAutocapitalization = .sentences

    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(label).font(.kSubheadline.weight(.medium))
            TextField(placeholder, text: $text, axis: multiline ? .vertical : .horizontal)
                .lineLimit(multiline ? 2...5 : 1...1)
                .font(.kBody)
                .keyboardType(keyboard)
                .textInputAutocapitalization(caps)
                .autocorrectionDisabled()
                .padding(.horizontal, 12)
                .padding(.vertical, 11)
                .background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 10))
                .overlay(RoundedRectangle(cornerRadius: 10).stroke(Theme.line))
                .accessibilityLabel(label)
            if let hint { Text(hint).hint() }
        }
    }
}

/// ช่องตัวเลขเล็กในแถว
struct SmallNumber: View {
    let label: String
    @Binding var text: String
    var width: CGFloat = 76
    var body: some View {
        TextField("0", text: $text)
            .font(.kBody)
            .keyboardType(.decimalPad)
            .multilineTextAlignment(.center)
            .frame(width: width, height: 42)
            .background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 10))
            .overlay(RoundedRectangle(cornerRadius: 10).stroke(Theme.line))
            .accessibilityLabel(label)
    }
}

/// สวิตช์พร้อมคำอธิบาย
struct SwitchRow: View {
    let title: String
    var sub: String?
    @Binding var on: Bool
    var body: some View {
        Toggle(isOn: $on) {
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.kBody)
                if let sub { Text(sub).hint() }
            }
        }
        .tint(Theme.brand)
    }
}

struct Segments<T: Hashable>: View {
    let options: [(T, String)]
    @Binding var value: T
    @Namespace private var pill
    var body: some View {
        HStack(spacing: 4) {
            ForEach(Array(options.enumerated()), id: \.offset) { _, o in
                Button {
                    withAnimation(Motion.move) { value = o.0 }
                } label: {
                    Text(o.1)
                        .font(.kSubheadline.weight(value == o.0 ? .semibold : .regular))
                        .lineLimit(1).minimumScaleFactor(0.75)
                        .frame(maxWidth: .infinity, minHeight: 38)
                        .foregroundStyle(value == o.0 ? Theme.ink : Theme.muted)
                        .background { if value == o.0 { RoundedRectangle(cornerRadius: 9).fill(Theme.surface).matchedGeometryEffect(id: "pill", in: pill) } }
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(value == o.0 ? .isSelected : [])
            }
        }
        .padding(3)
        .background(Theme.fill, in: RoundedRectangle(cornerRadius: 12))
    }
}

/// ข้อมูล 1 บรรทัด: ชื่อซ้าย ค่าขวา
struct KV: View {
    let key: String
    let value: String
    var body: some View {
        HStack(alignment: .top) {
            Text(key).font(.kSubheadline).foregroundStyle(Theme.muted)
            Spacer(minLength: 12)
            Text(value).font(.kSubheadline.weight(.medium)).multilineTextAlignment(.trailing).textSelection(.enabled)
        }
    }
}

struct StatBox: View {
    let label: String
    let value: String
    var sub: String?
    var hot = false
    /// มีคำอธิบาย: ขึ้นปุ่ม ⓘ แทนบรรทัดเล็ก ช่องจึงสูงเท่ากัน
    var info: String?
    @State private var explain = false
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label).font(.kCaption).foregroundStyle(hot ? Theme.brandDark : Theme.muted).lineLimit(1).minimumScaleFactor(0.8)
            Text(value).font(.kTitle3).foregroundStyle(hot ? Theme.brandDark : Theme.ink).lineLimit(1).minimumScaleFactor(0.6)
                .contentTransition(.numericText())
            if let sub { Text(sub).font(.kCaption2).foregroundStyle(hot ? Theme.brandDark : Theme.muted).lineLimit(1).minimumScaleFactor(0.75) }
        }
        .padding(10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(hot ? Theme.brandTint : Theme.surface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay(alignment: .bottomTrailing) {
            if info != nil {
                Button { explain = true } label: { Image(systemName: "info.circle").font(.system(size: 16)).foregroundStyle(Theme.muted).frame(width: 44, height: 44) }
                    .accessibilityLabel("\(label) คืออะไร")
            }
        }
        .alert(label, isPresented: $explain) { Button("เข้าใจแล้ว") {} } message: { Text(info ?? "") }
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(hot ? Theme.brand.opacity(0.4) : Theme.line))
        .accessibilityElement(children: .combine)
    }
}

// MARK: - รูป

/// แคชรูปในหน่วยความจำ + ย่อก่อนวาด (รายการเลื่อนลื่น ไม่โหลดซ้ำ)
@MainActor
enum ImageCache {
    static let shared: NSCache<NSString, UIImage> = {
        let c = NSCache<NSString, UIImage>()
        c.totalCostLimit = 60 * 1024 * 1024
        return c
    }()

    static func put(_ image: UIImage, _ key: String) {
        shared.setObject(image, forKey: key as NSString, cost: Int(image.size.width * image.size.height * image.scale * image.scale * 4))
    }

    static func get(_ key: String) -> UIImage? { shared.object(forKey: key as NSString) }
}

/// รูปสาธารณะจาก API (รูปร้าน รูปเมนู)
struct RemoteImage: View {
    let path: String?
    var icon = "fork.knife"
    @State private var image: UIImage?

    var body: some View {
        Theme.fill
            .overlay {
                if let image {
                    Image(uiImage: image).resizable().scaledToFill()
                } else {
                    Image(systemName: icon).font(.title3).foregroundStyle(Theme.muted.opacity(0.7))
                }
            }
            .clipped()
            .accessibilityHidden(true)
            .task(id: path) { await load() }
    }

    private func load() async {
        guard let url = imageURL(path) else {
            image = nil
            return
        }
        if let hit = ImageCache.get(url.absoluteString) {
            image = hit
            return
        }
        guard let (data, _) = try? await URLSession.shared.data(from: url), let raw = UIImage(data: data) else { return }
        let ready = await raw.byPreparingForDisplay() ?? raw
        ImageCache.put(ready, url.absoluteString)
        if !Task.isCancelled { image = ready }
    }
}

/// รูปที่ต้องล็อกอินก่อนถึงดูได้ (สลิป รูปในแชท QR ถุงเงิน) · path นับจากหลัง /api
struct AuthImage: View {
    let path: String
    var fit = false
    var onLoad: ((UIImage) -> Void)?
    @State private var image: UIImage?
    @State private var failed = false

    var body: some View {
        Group {
            if let image {
                if fit {
                    Image(uiImage: image).resizable().scaledToFit()
                } else {
                    Color.clear.overlay { Image(uiImage: image).resizable().scaledToFill() }.clipped()
                }
            } else {
                Theme.fill.overlay {
                    if failed { Image(systemName: "photo.badge.exclamationmark").foregroundStyle(Theme.muted) } else { ProgressView() }
                }
            }
        }
        .task(id: path) {
            if let hit = ImageCache.get(path) {
                image = hit
                onLoad?(hit)
                return
            }
            failed = false
            guard let (data, _) = try? await APIClient.shared.raw(path), let raw = UIImage(data: data) else {
                if !Task.isCancelled { failed = true }
                return
            }
            let ready = await raw.byPreparingForDisplay() ?? raw
            ImageCache.put(ready, path)
            image = ready
            onLoad?(ready)
        }
    }
}

/// รูปในกล่องแชท: เห็นเต็มรูปทั้งแนวตั้งและแนวนอน ไม่ตัดขอบ (ไม่เกิน 220×300)
struct ChatThumb: View {
    let path: String
    @State private var size = CGSize(width: 200, height: 200)
    var body: some View {
        AuthImage(path: path, fit: true) { img in
            guard img.size.width > 0, img.size.height > 0 else { return }
            let k = min(220 / img.size.width, 300 / img.size.height)
            size = CGSize(width: max(80, img.size.width * k), height: max(60, img.size.height * k))
        }
        .frame(width: size.width, height: size.height)
        .background(Theme.fill)
        .clipShape(RoundedRectangle(cornerRadius: 16))
    }
}

/// ปุ่มเลือกรูปจากคลัง (ไม่ต้องขอสิทธิ์อ่านคลังรูป)
struct PickImageButton<L: View>: View {
    let onPick: (UIImage) async -> Void
    @ViewBuilder let label: () -> L
    @State private var item: PhotosPickerItem?
    var body: some View {
        PhotosPicker(selection: $item, matching: .images) { label() }
            .onChange(of: item) { _, picked in
                guard let picked else { return }
                Task {
                    if let data = try? await picked.loadTransferable(type: Data.self), let image = UIImage(data: data) {
                        await onPick(image)
                    } else {
                        Toast.show("เปิดรูปนี้ไม่ได้ ลองรูปอื่น")
                    }
                    item = nil
                }
            }
    }
}

/// กล้องถ่ายรูป
struct CameraPicker: UIViewControllerRepresentable {
    let onPick: (UIImage) -> Void
    @Environment(\.dismiss) private var dismiss

    func makeUIViewController(context: Context) -> UIImagePickerController {
        let picker = UIImagePickerController()
        picker.sourceType = .camera
        picker.delegate = context.coordinator
        return picker
    }

    func updateUIViewController(_ controller: UIImagePickerController, context: Context) {}

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let parent: CameraPicker
        init(_ parent: CameraPicker) { self.parent = parent }

        func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            if let image = info[.originalImage] as? UIImage { parent.onPick(image) }
            parent.dismiss()
        }

        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { parent.dismiss() }
    }
}

struct Stars: View {
    let value: Double
    var size: CGFloat = 15
    var body: some View {
        HStack(spacing: 1) {
            ForEach(1...5, id: \.self) { i in
                Image(systemName: value >= Double(i) - 0.25 ? "star.fill" : value >= Double(i) - 0.75 ? "star.leadinghalf.filled" : "star")
                    .font(.system(size: size))
                    .foregroundStyle(Color(hex: 0xF59E0B))
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(short(value)) ดาว")
    }
}
