import Photos
import PhotosUI
import SwiftUI
import UIKit

// รูปในแชททุกห้อง (แคนวาส "รูปในแชท" · docs/CHAT-UI.md ข้อ 7) · คู่กับ ChatPhotos.tsx บนเว็บ (ไฟล์นี้เหมือนกันทั้งแอปลูกค้าและแอปร้าน)
// ในห้องโหลดเฉพาะรูปเล็ก · แตะแล้วค่อยโหลดรูปเต็มและปัดดูทุกรูปในห้องได้ · เลือกส่งได้ครั้งละ 10 รูป
// สลิปไม่อยู่ในนี้ เปิดดูแยก

/// รูปหนึ่งรูปในห้อง
struct ChatPic: Identifiable, Equatable {
    /// กำลังส่ง: รอส่ง · กำลังส่ง · ส่งไม่ไป (แตะเพื่อส่งใหม่)
    enum Sending { case waiting, now, failed }
    let id: String
    /// ที่อยู่รูปเต็ม นับจากหลัง /api (ต่อ ?s=1 = รูปเล็ก)
    let path: String
    let who: String
    let at: Int
    var w: Int?
    var h: Int?
    var local: UIImage?
    var sending: Sending?

    static func == (a: ChatPic, b: ChatPic) -> Bool { a.id == b.id && a.path == b.path && a.sending == b.sending && a.w == b.w && a.h == b.h }
}

extension ChatPic {
    /// รูปในคิวรอส่ง
    @MainActor
    init(_ item: Outbox.Item, image: UIImage) {
        let state: Sending?
        switch item.state {
        case .failed: state = .failed
        case .sending: state = item.tries > 0 ? .now : .waiting
        case .queued: state = .waiting
        case .sent: state = nil
        }
        self.init(id: item.id, path: "", who: "คุณ", at: item.at, w: Int(image.size.width), h: Int(image.size.height), local: image, sending: state)
    }
}

/// ห่างจากรูปก่อนหน้าไม่เกินนี้ถือว่าส่งมาด้วยกัน (วินาที)
let photoGap = 60

/// จำนวนรูปตั้งแต่ตำแหน่ง i ที่อยู่แถวเดียวกัน (ไม่ใช่รูป = 0) · กติกาเดียวกับ photoRun ใน src/lib/photo-groups.ts
/// photo = คืนค่าเมื่อเป็นรูป: ใครส่ง และเวลา
func photoRun<T>(_ list: [T], _ i: Int, photo: (T) -> (who: String, at: Int)?) -> Int {
    guard var last = photo(list[i]) else { return 0 }
    var n = i + 1
    while n < list.count, let next = photo(list[n]), next.who == last.who, next.at - last.at <= photoGap,
          Calendar.current.isDate(Date(timeIntervalSince1970: TimeInterval(last.at)), inSameDayAs: Date(timeIntervalSince1970: TimeInterval(next.at))) {
        last = next
        n += 1
    }
    return n - i
}

/// แถวที่วาดจริง: รูปที่ติดกันรวมเป็นแถวเดียว ข้อความอื่นแถวละหนึ่ง
struct PhotoRuns {
    /// ตำแหน่งแรกของแถวรูป → จำนวนรูป
    private(set) var starts: [Int: Int] = [:]
    /// รูปที่อยู่ในแถวของรูปก่อนหน้าแล้ว ไม่ต้องวาดซ้ำ
    private(set) var inside: Set<Int> = []

    /// แถวที่มีรูปตำแหน่งนี้ (รูปแรกของแถว)
    func row(_ i: Int) -> Int {
        var k = i
        while inside.contains(k) { k -= 1 }
        return k
    }

    init<T>(_ list: [T], photo: (T) -> (who: String, at: Int)?) {
        var i = 0
        while i < list.count {
            let n = photoRun(list, i, photo: photo)
            if n > 0 {
                starts[i] = n
                for k in (i + 1)..<(i + n) { inside.insert(k) }
            }
            i += max(n, 1)
        }
    }
}

/// ย่อให้พอดีกรอบ 180×160 โดยไม่ตัดรูปและไม่ขยายเกินจริง
func fitPhoto(_ w: Int, _ h: Int) -> CGSize {
    guard w > 0, h > 0 else { return CGSize(width: 160, height: 160) }
    let k = min(1, 180 / CGFloat(w), 160 / CGFloat(h))
    return CGSize(width: max(44, (CGFloat(w) * k).rounded()), height: max(44, (CGFloat(h) * k).rounded()))
}

/// โหลดรูปพร้อม token แล้วเก็บไว้ในหน่วยความจำ · รูปเล็กกับรูปเต็มเก็บแยกกัน รูปเต็มไม่ดันรูปเล็กในห้องออก
@MainActor
enum ChatPhotoStore {
    private static let small = cache(count: 300, bytes: 40 * 1024 * 1024)
    private static let full = cache(count: 30, bytes: 120 * 1024 * 1024)

    private static func cache(count: Int, bytes: Int) -> NSCache<NSString, UIImage> {
        let c = NSCache<NSString, UIImage>()
        c.countLimit = count
        c.totalCostLimit = bytes
        return c
    }

    static func cached(_ path: String, thumb: Bool) -> UIImage? { (thumb ? small : full).object(forKey: path as NSString) }

    /// เพิ่งส่งถึง: ใช้รูปในเครื่องต่อ ไม่ต้องโหลดกลับมา
    static func keep(_ image: UIImage, _ path: String) {
        let k = min(1, 320 / max(image.size.width, image.size.height, 1))
        let size = CGSize(width: image.size.width * k, height: image.size.height * k)
        guard let thumb = image.preparingThumbnail(of: size) else { return }
        small.setObject(thumb, forKey: path as NSString, cost: Int(size.width * size.height * 4))
    }

    static func load(_ path: String, thumb: Bool) async -> UIImage? {
        if let hit = cached(path, thumb: thumb) { return hit }
        guard let (data, _) = try? await APIClient.shared.raw(thumb ? path + "?s=1" : path), let raw = UIImage(data: data) else { return nil }
        let image = await raw.byPreparingForDisplay() ?? raw
        let cost = Int(image.size.width * image.size.height * image.scale * image.scale * 4)
        (thumb ? small : full).setObject(image, forKey: path as NSString, cost: cost)
        return image
    }
}

// MARK: - แถวรูปในห้อง

/// รูปเดียวไม่ตัด · หลายรูปเป็นช่องละ 84 แถวเดียว ไม่เกิน 3 ช่อง ที่เหลือขึ้น "+จำนวน"
struct PhotoRow: View {
    let pics: [ChatPic]
    /// เมนูกดค้างของรูปแต่ละใบ
    var menu: ((ChatPic) -> MessageMenu?)?
    let onOpen: (ChatPic) -> Void

    /// รูปที่ส่งไม่ไปต้องเห็นเสมอ ไม่ซ่อนใน +จำนวน
    private var tiles: [ChatPic] {
        guard pics.count > 3 else { return pics }
        let shown = Set((pics.filter { $0.sending == .failed } + pics.filter { $0.sending != .failed }).prefix(3).map(\.id))
        return pics.filter { shown.contains($0.id) }
    }

    var body: some View {
        if pics.count == 1, let p = pics.first {
            PhotoTile(pic: p, size: p.w.flatMap { w in p.h.map { fitPhoto(w, $0) } }, radius: 16) { act(p) }.modifier(PicMenu(pic: p, menu: menu)).id(p.id)
        } else {
            HStack(spacing: 3) {
                ForEach(Array(tiles.enumerated()), id: \.element.id) { i, p in
                    PhotoTile(pic: p, size: CGSize(width: 84, height: 84), radius: 0, more: i == 2 && pics.count > 3 ? pics.count - 2 : 0) { act(p) }
                        .modifier(PicMenu(pic: p, menu: menu))
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        }
    }

    private func act(_ p: ChatPic) {
        if p.sending == .failed { Outbox.shared.retry(p.id) } else if p.local == nil { onOpen(p) }
    }
}

/// กดค้างที่รูป: รูปที่กำลังส่งเอาออกจากคิวได้ · รูปในห้องใช้เมนูเดียวกับข้อความ
private struct PicMenu: ViewModifier {
    let pic: ChatPic
    let menu: ((ChatPic) -> MessageMenu?)?
    @ViewBuilder func body(content: Content) -> some View {
        if pic.local != nil {
            content.contextMenu { Button("ยกเลิกข้อความ", systemImage: "trash", role: .destructive) { Outbox.shared.drop(pic.id) } }
        } else {
            content.messageMenu(menu?(pic))
        }
    }
}

struct PhotoTile: View {
    let pic: ChatPic
    /// nil = รูปเก่าที่ไม่รู้ขนาด: รู้ตอนโหลดเสร็จ
    var size: CGSize?
    var radius: CGFloat = 8
    var more = 0
    /// ยืดเต็มช่องของตาราง (หน้ารวมรูป)
    var fill = false
    let action: () -> Void
    @State private var image: UIImage?
    @State private var failed = false
    @State private var round = 0

    private var box: CGSize {
        if let size { return size }
        guard let s = image?.size else { return CGSize(width: 160, height: 160) }
        return fitPhoto(Int(s.width), Int(s.height))
    }

    private var label: String {
        switch pic.sending {
        case .failed: return "ส่งรูปไม่สำเร็จ แตะเพื่อส่งใหม่"
        case .some: return "รูปที่กำลังส่ง"
        case nil: break
        }
        if failed { return "โหลดรูปไม่ได้ แตะเพื่อลองใหม่" }
        let base = pic.who == "คุณ" ? "รูปที่คุณส่ง" : "รูปจาก\(pic.who)"
        return more > 0 ? "\(base) และอีก \(more - 1) รูป" : base
    }

    var body: some View {
        Button {
            if failed { round += 1 } else { action() }
        } label: {
            content
                .overlay { veil }
                .clipShape(RoundedRectangle(cornerRadius: radius, style: .continuous))
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
        .accessibilityHint(pic.sending == nil && !failed ? "แตะเพื่อดูรูปเต็ม" : "")
        .task(id: "\(pic.path)\(round)") { await load() }
    }

    @ViewBuilder private var content: some View {
        let picture = Theme.fill.overlay { if let image = pic.local ?? image { Image(uiImage: image).resizable().scaledToFill() } }.clipped()
        if fill { picture.aspectRatio(1, contentMode: .fit) } else { picture.frame(width: box.width, height: box.height) }
    }

    @ViewBuilder private var veil: some View {
        if pic.sending == .failed {
            VStack(spacing: 2) {
                Image(systemName: "arrow.clockwise").font(.system(size: 20, weight: .semibold))
                Text("ส่งใหม่").font(.kCaption.weight(.semibold))
            }
            .foregroundStyle(.white).frame(maxWidth: .infinity, maxHeight: .infinity).background(.black.opacity(0.6))
        } else if let s = pic.sending {
            Color.black.opacity(0.45).overlay { if s == .now { ProgressView().tint(.white) } }
        } else if failed {
            Image(systemName: "arrow.clockwise").foregroundStyle(Theme.muted)
        } else if more > 0 {
            Color.black.opacity(0.55).overlay { Text("+\(more)").font(.kTitle2).foregroundStyle(.white) }
        }
    }

    private func load() async {
        guard pic.local == nil, image == nil else { return }
        image = ChatPhotoStore.cached(pic.path, thumb: true)
        if image != nil { return }
        failed = false
        let got = await ChatPhotoStore.load(pic.path, thumb: true)
        guard !Task.isCancelled else { return }
        image = got
        failed = got == nil
    }
}

/// ใต้แถวรูปที่กำลังส่ง
struct PhotoSendNote: View {
    let items: [Outbox.Item]
    @ObservedObject private var box = Outbox.shared

    var body: some View {
        let failed = items.filter { $0.state == .failed }
        let left = items.filter { $0.state != .sent }.count
        if let first = failed.first {
            HStack(spacing: 4) {
                Text(first.error ?? "ส่งไม่ไป \(failed.count) รูป แตะที่รูปเพื่อส่งใหม่").multilineTextAlignment(.trailing)
                Button("ลบ") { for f in failed { box.drop(f.id) } }.fontWeight(.semibold).underline().padding(.horizontal, 6).frame(minHeight: 44)
            }
            .font(.kCaption).foregroundStyle(Theme.bad)
        } else {
            Text(left == 0 ? "ส่งแล้ว" : !box.online ? "รอเน็ต จะส่งให้เอง" : "กำลังส่ง \(left) รูป").font(.kCaption).foregroundStyle(Theme.muted)
        }
    }
}

/// คิวรอส่งของห้อง แยกรูปที่อยู่หน้าคิวออกจากข้อความ (รูปวาดเป็นแถวเดียว)
@MainActor
struct WaitingPhotos {
    let photos: [Outbox.Item]
    let rest: [Outbox.Item]

    init(_ items: [Outbox.Item]) {
        let end = items.firstIndex { Outbox.shared.image($0.id) == nil } ?? items.count
        photos = Array(items[..<end])
        rest = Array(items[end...])
    }

    var pics: [ChatPic] { photos.compactMap { p in Outbox.shared.image(p.id).map { ChatPic(p, image: $0) } } }
}

/// แถวรูปที่กำลังส่ง (ยังไม่มีรูปในห้องให้ต่อท้าย)
struct SendingPhotos: View {
    let waiting: WaitingPhotos
    var body: some View {
        if !waiting.photos.isEmpty {
            HStack {
                Spacer(minLength: 48)
                VStack(alignment: .trailing, spacing: 4) {
                    PhotoRow(pics: waiting.pics) { _ in }
                    PhotoSendNote(items: waiting.photos)
                }
            }
        }
    }
}

// MARK: - ดูรูปเต็มจอ

/// เปิดตัวดูรูปที่รูปไหน
struct PhotoStart: Identifiable {
    let pics: [ChatPic]
    let first: String
    var id: String { first }
}

/// ดูรูปเต็มจอในหน้าเดิม: ปัดซ้ายขวาดูทุกรูป · กางนิ้วหรือแตะสองครั้งซูม · ปัดลงปิด · บันทึกรูป
struct PhotoGallery: View {
    /// จำรายการตอนเปิด: มีรูปใหม่เข้ามาระหว่างดู เลขและตำแหน่งไม่กระโดด
    let pics: [ChatPic]
    /// ตอบกลับหรือยกเลิกรูปที่กำลังดู (ปิดตัวดูรูปก่อน)
    let menu: ((ChatPic) -> MessageMenu?)?
    @State private var at: String
    @State private var zoomed = false
    @State private var pull: CGFloat = 0
    @State private var note: String?
    @State private var saving = false
    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    init(_ start: PhotoStart, menu: ((ChatPic) -> MessageMenu?)? = nil) {
        self.menu = menu
        pics = start.pics
        _at = State(initialValue: start.first)
    }

    init(_ pic: ChatPic) { self.init(PhotoStart(pics: [pic], first: pic.id)) }

    private var index: Int { pics.firstIndex { $0.id == at } ?? 0 }

    var body: some View {
        VStack(spacing: 0) {
            header
            TabView(selection: $at) {
                ForEach(Array(pics.enumerated()), id: \.element.id) { i, p in
                    PhotoSlide(pic: p, near: abs(i - index) <= 1, shown: p.id == at, zoomed: $zoomed).tag(p.id)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            .offset(y: pull)
            .simultaneousGesture(pullDown)
            footer
        }
        .background(Color.black.opacity(max(0.35, 1.0 - Double(pull) / 400.0)).ignoresSafeArea())
        .presentationBackground(.clear)
        .environment(\.colorScheme, .dark)
        .onChange(of: at) { _, _ in
            note = nil
            zoomed = false
        }
        .accessibilityAction(.escape) { dismiss() }
    }

    /// ปัดลงเพื่อปิด (ตอนไม่ได้ซูม)
    private var pullDown: some Gesture {
        DragGesture(minimumDistance: 16)
            .onChanged { v in
                guard !zoomed, v.translation.height > 0, v.translation.height > abs(v.translation.width) * 1.5 else { return }
                pull = v.translation.height
            }
            .onEnded { _ in
                if pull > 110 { return dismiss() }
                withAnimation(reduceMotion ? nil : .spring(duration: 0.25)) { pull = 0 }
            }
    }

    private var header: some View {
        HStack(spacing: 12) {
            Button { dismiss() } label: {
                Image(systemName: "xmark").font(.system(size: 17, weight: .semibold)).frame(width: 44, height: 44).background(.white.opacity(0.18), in: Circle())
            }
            .accessibilityLabel("ปิด")
            VStack(alignment: .leading, spacing: 0) {
                Text(pics[index].who).font(.kHeadline).lineLimit(1)
                if pics[index].at > 0 { Text(PhotoTime.long(pics[index].at)).font(.kCaption).opacity(0.75) }
            }
            Spacer()
            if pics.count > 1 { Text("\(index + 1) / \(pics.count)").font(.kSubheadline.weight(.semibold)).monospacedDigit().accessibilityLabel("รูปที่ \(index + 1) จาก \(pics.count)") }
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 12).padding(.vertical, 10)
    }

    private var footer: some View {
        VStack(spacing: 14) {
            if pics.count > 1 { strip }
            HStack(spacing: 10) {
                let m = menu?(pics[index])
                if let m, m.open {
                    Button {
                        dismiss()
                        m.actions.reply = m.quote
                    } label: { act("ตอบกลับ", "arrowshape.turn.up.left") }
                }
                Button { Task { await save() } } label: { act(note ?? (saving ? "กำลังบันทึก…" : "บันทึกรูป"), "square.and.arrow.down") }
                    .disabled(saving)
                if let m, m.canUnsend {
                    Button { unsend(m) } label: {
                        Image(systemName: "trash").font(.system(size: 17, weight: .semibold)).frame(width: 48, height: 48)
                            .background(.white.opacity(0.14), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                    }
                    .accessibilityLabel("ยกเลิกข้อความ")
                }
            }
            .foregroundStyle(.white)
        }
        .frame(maxWidth: 520)
        .padding(.horizontal, 16).padding(.vertical, 12)
    }

    private func act(_ title: String, _ icon: String) -> some View {
        Label(title, systemImage: icon)
            .font(.kSubheadline.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.8).frame(maxWidth: .infinity, minHeight: 48)
            .background(.white.opacity(0.14), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    /// ปิดตัวดูรูปให้จบก่อน แผ่นถามจึงขึ้นได้
    private func unsend(_ m: MessageMenu) {
        dismiss()
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 500_000_000)
            m.actions.asking = m.quote
        }
    }

    /// แถบรูปเล็ก
    private var strip: some View {
        ScrollViewReader { proxy in
            ScrollView(.horizontal, showsIndicators: false) {
                LazyHStack(spacing: 6) {
                    ForEach(Array(pics.enumerated()), id: \.element.id) { i, p in
                        PhotoTile(pic: p, size: CGSize(width: 44, height: 52), radius: 8) { go(p.id, far: abs(i - index) > 1) }
                            .opacity(p.id == at ? 1 : 0.5)
                            .overlay { if p.id == at { RoundedRectangle(cornerRadius: 9, style: .continuous).stroke(.white, lineWidth: 2) } }
                            .accessibilityLabel("รูปที่ \(i + 1)")
                            .accessibilityAddTraits(p.id == at ? .isSelected : [])
                            .id(p.id)
                    }
                }
                .padding(.horizontal, 2)
            }
            .frame(height: 56)
            .onAppear { proxy.scrollTo(at, anchor: .center) }
            .onChange(of: at) { _, id in withAnimation(reduceMotion ? nil : .easeOut(duration: 0.2)) { proxy.scrollTo(id, anchor: .center) } }
        }
    }

    private func go(_ id: String, far: Bool) {
        withAnimation(reduceMotion || far ? nil : .easeOut(duration: 0.25)) { at = id }
    }

    /// บันทึกลงคลังรูป (ขอสิทธิ์เพิ่มรูปอย่างเดียว)
    private func save() async {
        saving = true
        defer { saving = false }
        let pic = pics[index]
        guard let image = await ChatPhotoStore.load(pic.path, thumb: false) else {
            note = "โหลดรูปไม่ได้ ลองใหม่"
            return
        }
        let status = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
        guard status == .authorized || status == .limited else {
            note = "เปิดสิทธิ์รูปภาพในการตั้งค่าก่อน"
            return
        }
        do {
            try await PHPhotoLibrary.shared().performChanges { _ = PHAssetChangeRequest.creationRequestForAsset(from: image) }
            if pics[index].id == pic.id { note = "บันทึกแล้ว" }
        } catch {
            note = "บันทึกไม่สำเร็จ ลองใหม่"
        }
    }
}

/// รูปหนึ่งหน้า: เห็นรูปเล็กก่อน แล้วรูปเต็มมาแทน (โหลดเฉพาะรูปที่ดูอยู่กับรูปข้าง ๆ)
private struct PhotoSlide: View {
    let pic: ChatPic
    let near: Bool
    let shown: Bool
    @Binding var zoomed: Bool
    @State private var image: UIImage?
    @State private var full = false
    @State private var failed = false
    @State private var round = 0

    var body: some View {
        ZStack {
            if let image {
                ZoomPhoto(image: image, shown: shown, zoomed: $zoomed).accessibilityLabel("รูปจาก\(pic.who)")
            } else if failed {
                Button("โหลดรูปไม่ได้ แตะเพื่อลองใหม่") { round += 1 }.font(.kSubheadline).foregroundStyle(.white).frame(minHeight: 44)
            } else {
                ProgressView().tint(.white)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .task(id: "\(near)\(round)") {
            if image == nil { image = pic.local ?? ChatPhotoStore.cached(pic.path, thumb: true) }
            guard near, !full, pic.local == nil else { return }
            failed = false
            let got = await ChatPhotoStore.load(pic.path, thumb: false)
            guard !Task.isCancelled else { return }
            if let got { image = got; full = true } else { failed = image == nil }
        }
    }
}

/// ซูมและเลื่อนรูป (UIScrollView): ปัดหน้าของ TabView ยังใช้ได้ตอนไม่ได้ซูม
private struct ZoomPhoto: UIViewRepresentable {
    let image: UIImage
    let shown: Bool
    @Binding var zoomed: Bool

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> Scroll {
        let v = Scroll()
        v.delegate = context.coordinator
        let twice = UITapGestureRecognizer(target: context.coordinator, action: #selector(Coordinator.twice(_:)))
        twice.numberOfTapsRequired = 2
        v.addGestureRecognizer(twice)
        return v
    }

    func updateUIView(_ v: Scroll, context: Context) {
        context.coordinator.parent = self
        if v.picture.image !== image { v.picture.image = image }
        // เลื่อนไปรูปอื่นแล้ว: กลับขนาดเดิม
        if !shown, v.zoomScale != 1 { v.setZoomScale(1, animated: false) }
    }

    final class Scroll: UIScrollView {
        let picture = UIImageView()
        private var last = CGSize.zero

        init() {
            super.init(frame: .zero)
            maximumZoomScale = 4
            showsVerticalScrollIndicator = false
            showsHorizontalScrollIndicator = false
            contentInsetAdjustmentBehavior = .never
            backgroundColor = .clear
            picture.contentMode = .scaleAspectFit
            isAccessibilityElement = true
            accessibilityTraits = .image
            addSubview(picture)
        }

        @available(*, unavailable)
        required init?(coder: NSCoder) { fatalError("init(coder:)") }

        override func layoutSubviews() {
            super.layoutSubviews()
            guard bounds.size != last else { return }
            last = bounds.size
            zoomScale = 1
            picture.frame = CGRect(origin: .zero, size: bounds.size)
            contentSize = bounds.size
        }
    }

    final class Coordinator: NSObject, UIScrollViewDelegate {
        var parent: ZoomPhoto
        init(_ parent: ZoomPhoto) { self.parent = parent }

        func viewForZooming(in v: UIScrollView) -> UIView? { (v as? Scroll)?.picture }

        func scrollViewDidZoom(_ v: UIScrollView) {
            let on = v.zoomScale > 1.01
            if parent.shown, parent.zoomed != on { DispatchQueue.main.async { self.parent.zoomed = on } }
        }

        @objc func twice(_ g: UITapGestureRecognizer) {
            guard let v = g.view as? Scroll else { return }
            let calm = UIAccessibility.isReduceMotionEnabled
            guard v.zoomScale <= 1.01 else { return v.setZoomScale(1, animated: !calm) }
            let p = g.location(in: v.picture)
            let size = CGSize(width: v.bounds.width / 2.5, height: v.bounds.height / 2.5)
            v.zoom(to: CGRect(x: p.x - size.width / 2, y: p.y - size.height / 2, width: size.width, height: size.height), animated: !calm)
        }
    }
}

// MARK: - รูปทั้งหมดในห้อง

struct ChatPhotosPage: View {
    let pics: [ChatPic]
    @Environment(\.dismiss) private var dismiss
    @State private var viewing: PhotoStart?

    private var days: [(day: String, pics: [ChatPic])] {
        var out: [(day: String, pics: [ChatPic])] = []
        for p in pics {
            let d = PhotoTime.day(p.at)
            if out.last?.day == d { out[out.count - 1].pics.append(p) } else { out.append((d, [p])) }
        }
        return out
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                if pics.isEmpty { Text("ยังไม่มีรูป").font(.kSubheadline).foregroundStyle(Theme.muted).padding(.top, 80) }
                LazyVStack(alignment: .leading, spacing: 20) {
                    ForEach(days, id: \.day) { d in
                        VStack(alignment: .leading, spacing: 10) {
                            Text(d.day).font(.kSubheadline.weight(.semibold)).accessibilityAddTraits(.isHeader)
                            LazyVGrid(columns: [GridItem(.adaptive(minimum: 100, maximum: 160), spacing: 4)], spacing: 4) {
                                ForEach(d.pics) { p in PhotoTile(pic: p, fill: true) { viewing = PhotoStart(pics: pics, first: p.id) } }
                            }
                        }
                    }
                }
                .padding(16)
            }
            .background(Theme.surface)
            .navigationTitle("รูปในแชท")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } } }
            .fullScreenCover(item: $viewing) { PhotoGallery($0) }
        }
    }
}

// MARK: - เลือกรูปก่อนส่ง

/// รูปที่เลือกมา รอดูก่อนส่ง
struct PickedPhotos: Identifiable {
    static let max = 10
    let id = UUID()
    var images: [UIImage]
}

private struct PickedSheet: View {
    struct Shot: Identifiable { let id = UUID(); let image: UIImage }
    let onSend: ([UIImage], String) -> Void
    @State private var shots: [Shot]
    @State private var at: UUID?
    @State private var text = ""
    @State private var more: [PhotosPickerItem] = []
    @State private var broken = false
    @Environment(\.dismiss) private var dismiss

    init(_ picked: PickedPhotos, onSend: @escaping ([UIImage], String) -> Void) {
        self.onSend = onSend
        let all = picked.images.map { Shot(image: $0) }
        _shots = State(initialValue: all)
        _at = State(initialValue: all.first?.id)
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                if let shot = shots.first(where: { $0.id == at }) ?? shots.first {
                    Image(uiImage: shot.image).resizable().scaledToFit()
                        .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
                        .padding(20).frame(maxWidth: .infinity, maxHeight: .infinity)
                        .accessibilityLabel("รูปที่ \((shots.firstIndex { $0.id == shot.id } ?? 0) + 1)")
                }
                VStack(spacing: 14) {
                    picked
                    TextField("เขียนข้อความ (ไม่ใส่ก็ได้)", text: $text, axis: .vertical).font(.kBody).lineLimit(1...3)
                        .padding(.horizontal, 14).padding(.vertical, 12)
                        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Theme.line))
                        .onChange(of: text) { _, v in if v.count > 500 { text = String(v.prefix(500)) } }
                    Button {
                        onSend(shots.map(\.image), text.trimmingCharacters(in: .whitespacesAndNewlines))
                        dismiss()
                    } label: {
                        Text("ส่ง \(shots.count) รูป").font(.kHeadline).foregroundStyle(.white).frame(maxWidth: .infinity, minHeight: 50)
                            .background(Theme.brand, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                    }
                    .buttonStyle(.plain)
                    Text(broken ? "บางรูปเปิดไม่ได้ ลองเลือกรูปอื่น" : "ส่งได้ครั้งละ \(PickedPhotos.max) รูป").font(.kCaption).foregroundStyle(broken ? Theme.bad : Theme.muted)
                }
                .frame(maxWidth: 560)
                .padding(16)
                .frame(maxWidth: .infinity)
                .background(Theme.surface)
            }
            .background(Theme.bgSoft)
            .navigationTitle("ส่ง \(shots.count) รูป")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("ยกเลิก") { dismiss() } } }
            .onChange(of: more) { _, items in
                guard !items.isEmpty else { return }
                more = []
                Task {
                    let got = await loadPicked(items)
                    broken = got.count < items.count
                    shots += got.prefix(PickedPhotos.max - shots.count).map { Shot(image: $0) }
                }
            }
        }
    }

    private var picked: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 14) {
                ForEach(Array(shots.enumerated()), id: \.element.id) { i, s in
                    Button { at = s.id } label: {
                        Image(uiImage: s.image).resizable().scaledToFill().frame(width: 64, height: 64)
                            .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                            .overlay { if s.id == at { RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Theme.brand, lineWidth: 2).padding(-3) } }
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("รูปที่ \(i + 1)")
                    .accessibilityAddTraits(s.id == at ? .isSelected : [])
                    .overlay(alignment: .topTrailing) {
                        Button { remove(i) } label: {
                            Image(systemName: "xmark").font(.system(size: 10, weight: .bold)).foregroundStyle(Theme.onInk)
                                .frame(width: 24, height: 24).background(Theme.ink, in: Circle())
                                .frame(width: 44, height: 44).contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .offset(x: 20, y: -20)
                        .accessibilityLabel("เอารูปที่ \(i + 1) ออก")
                    }
                }
                if shots.count < PickedPhotos.max {
                    PhotosPicker(selection: $more, maxSelectionCount: PickedPhotos.max - shots.count, matching: .images) {
                        Image(systemName: "plus").font(.title3).foregroundStyle(Theme.ink).frame(width: 64, height: 64)
                            .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Theme.line))
                    }
                    .accessibilityLabel("เพิ่มรูป")
                }
            }
            .padding(.top, 12).padding(.horizontal, 4).padding(.bottom, 4)
        }
    }

    private func remove(_ i: Int) {
        let gone = shots.remove(at: i)
        if shots.isEmpty { return dismiss() }
        if gone.id == at { at = shots[min(i, shots.count - 1)].id }
    }
}

private func loadPicked(_ items: [PhotosPickerItem]) async -> [UIImage] {
    var out: [UIImage] = []
    for item in items { if let data = try? await item.loadTransferable(type: Data.self), let image = UIImage(data: data) { out.append(image) } }
    return out
}

// MARK: - ใช้ในห้องแชท

extension View {
    /// ตัวดูรูป หน้ารวมรูป และการเลือกรูปก่อนส่งของห้องนี้ · onSend = nil คือห้องที่ส่งรูปไม่ได้
    func chatPhotos(_ pics: [ChatPic], viewing: Binding<PhotoStart?>, all: Binding<Bool>, picking: Binding<Bool>, menu: ((ChatPic) -> MessageMenu?)? = nil, onSend: (([UIImage], String) -> Void)? = nil) -> some View {
        modifier(ChatPhotoLayer(pics: pics, viewing: viewing, all: all, picking: picking, menu: menu, onSend: onSend))
    }
}

private struct ChatPhotoLayer: ViewModifier {
    let pics: [ChatPic]
    @Binding var viewing: PhotoStart?
    @Binding var all: Bool
    @Binding var picking: Bool
    let menu: ((ChatPic) -> MessageMenu?)?
    let onSend: (([UIImage], String) -> Void)?
    @State private var items: [PhotosPickerItem] = []
    @State private var picked: PickedPhotos?
    @State private var broken = false

    func body(content: Content) -> some View {
        content
            .fullScreenCover(item: $viewing) { PhotoGallery($0, menu: menu) }
            .sheet(isPresented: $all) { ChatPhotosPage(pics: pics) }
            .photosPicker(isPresented: $picking, selection: $items, maxSelectionCount: PickedPhotos.max, selectionBehavior: .ordered, matching: .images)
            .onChange(of: items) { _, chosen in
                guard !chosen.isEmpty else { return }
                items = []
                Task {
                    let images = await loadPicked(chosen)
                    if images.isEmpty { broken = true } else { picked = PickedPhotos(images: images) }
                }
            }
            .fullScreenCover(item: $picked) { p in PickedSheet(p) { onSend?($0, $1) } }
            .alert("เปิดรูปนี้ไม่ได้", isPresented: $broken) { Button("ตกลง") {} } message: { Text("ลองเลือกรูปอื่น") }
    }
}

/// เวลาของรูป: "วันนี้ 12:12"
enum PhotoTime {
    private static func text(_ sec: Int, _ format: String) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "th_TH")
        f.dateFormat = format
        return f.string(from: Date(timeIntervalSince1970: TimeInterval(sec)))
    }

    static func day(_ sec: Int) -> String {
        let d = Date(timeIntervalSince1970: TimeInterval(sec))
        return Calendar.current.isDateInToday(d) ? "วันนี้" : Calendar.current.isDateInYesterday(d) ? "เมื่อวาน" : text(sec, "d MMM")
    }

    static func long(_ sec: Int) -> String { "\(day(sec)) \(text(sec, "HH:mm"))" }
}
