import ImageIO
import SwiftUI
import UIKit

/// โหลดรูปของแอป: ถอดรหัสและย่อให้พอดีกรอบนอก main thread แล้วเก็บในหน่วยความจำ
/// (AsyncImage เดิมไม่เก็บรูปที่ถอดแล้ว เลื่อนกลับมาก็โหลดและถอดรูปเต็มใหม่ทุกครั้ง ทำให้เลื่อนหน้าแรกกระตุก)
/// รูปร้าน/เมนู/แบนเนอร์ชื่อไฟล์เป็น hash ไม่เคยเปลี่ยนเนื้อหา จึงเก็บตาม URL ได้เลย
final class ImageLoader: @unchecked Sendable {
    static let shared = ImageLoader()

    private let memory = NSCache<NSString, UIImage>()
    private let lock = NSLock()
    private var running: [String: Task<UIImage?, Never>] = [:]

    private init() {
        memory.totalCostLimit = 80 * 1024 * 1024
        // ไฟล์รูปที่โหลดแล้วอยู่ในเครื่อง เปิดแอปครั้งหน้าไม่ต้องโหลดใหม่
        URLCache.shared = URLCache(memoryCapacity: 16 * 1024 * 1024, diskCapacity: 200 * 1024 * 1024)
    }

    private static func key(_ url: URL, _ maxPixel: Int) -> String { "\(maxPixel)|\(url.absoluteString)" }

    /// รูปที่พร้อมใช้ทันที (อยู่ในหน่วยความจำแล้ว)
    func cached(_ url: URL, maxPixel: Int) -> UIImage? {
        memory.object(forKey: Self.key(url, maxPixel) as NSString)
    }

    /// โหลด + ย่อ + ถอดรหัส · ขอรูปเดียวกันซ้อนกันใช้งานเดียวกัน · โหลดไม่ได้ = nil
    func load(_ url: URL, maxPixel: Int) async -> UIImage? {
        if let hit = cached(url, maxPixel: maxPixel) { return hit }
        let key = Self.key(url, maxPixel)
        let task = lock.withLock { () -> Task<UIImage?, Never> in
            if let t = running[key] { return t }
            let t = Task.detached(priority: .userInitiated) { [memory] () -> UIImage? in
                guard let (data, res) = try? await URLSession.shared.data(from: url),
                      (res as? HTTPURLResponse).map({ (200..<300).contains($0.statusCode) }) ?? true,
                      let image = Self.decode(data, maxPixel: maxPixel) else { return nil }
                let cost = (image.cgImage?.bytesPerRow ?? 0) * (image.cgImage?.height ?? 0)
                memory.setObject(image, forKey: key as NSString, cost: cost)
                return image
            }
            running[key] = t
            return t
        }
        let image = await task.value
        lock.withLock { running[key] = nil }
        return image
    }

    /// ย่อด้านยาวเหลือไม่เกิน maxPixel และถอดรหัสให้เสร็จตรงนี้ (ไม่ไปถอดตอนวาดบน main thread)
    private static func decode(_ data: Data, maxPixel: Int) -> UIImage? {
        guard let src = CGImageSourceCreateWithData(data as CFData, [kCGImageSourceShouldCache: false] as CFDictionary) else { return nil }
        let opts: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceShouldCacheImmediately: true,
            kCGImageSourceThumbnailMaxPixelSize: maxPixel,
        ]
        guard let cg = CGImageSourceCreateThumbnailAtIndex(src, 0, opts as CFDictionary) else { return nil }
        return UIImage(cgImage: cg)
    }
}

/// รูปจาก API (ไม่มีรูป = ไอคอนจานบนพื้นเทา)
struct RemoteImage: View {
    /// card = รูปเล็กบนการ์ด/แถว (ขอ ?s=sm) · full = รูปใหญ่เต็มความกว้างจอ (หัวร้าน แบนเนอร์)
    enum Size { case card, full }

    let path: String?
    var placeholder: String = ""
    var size: Size = .card

    private var url: URL? { size == .card ? thumbURL(path) : imageURL(path) }
    /// ด้านยาวเป็นพิกเซล: การ์ดกว้างสุด 170 pt × 3 · รูปเต็มจอ ~430 pt × 3
    fileprivate static let cardPixel = 540
    private var maxPixel: Int { size == .card ? Self.cardPixel : 1290 }

    /// รูปอยู่ใน overlay ของพื้นสี เพื่อให้ขนาดเท่ากรอบที่ได้รับเสมอ
    /// (scaledToFill ใน ZStack ทำให้รูปกว้างกว่ากรอบ แล้วดันทั้งหน้าล้นขอบจอ)
    var body: some View {
        Theme.fill
            .overlay {
                if let url {
                    LoadedImage(url: url, maxPixel: maxPixel, preview: size == .full ? thumbURL(path) : nil).id(url)
                } else {
                    ImagePlaceholder()
                }
            }
            .clipped()
    }
}

/// แยกเป็น view ย่อย: รูปโหลดเสร็จวาดใหม่แค่ตัวรูป ไม่ใช่ทั้งการ์ด · มีในหน่วยความจำแล้วขึ้นตั้งแต่เฟรมแรก
/// preview = รูปเล็กของรูปเดียวกันที่เคยโหลดบนการ์ด ใช้คั่นระหว่างรอรูปเต็ม
private struct LoadedImage: View {
    let url: URL
    let maxPixel: Int
    @State private var image: UIImage?
    @State private var done: Bool
    /// รูปที่เพิ่งโหลดครั้งแรกค่อย ๆ ชัดขึ้น 0.3 วิ (มีในหน่วยความจำแล้วขึ้นทันที) · การ์ดในรายการจางอย่างเดียว ไม่เบลอ จะได้ไม่หน่วงตอนเลื่อน
    private var arrive: AnyTransition {
        maxPixel > RemoteImage.cardPixel && !UIAccessibility.isReduceMotionEnabled
            ? .modifier(active: Unsharp(blur: 6, opacity: 0), identity: Unsharp(blur: 0, opacity: 1)) : .opacity
    }

    init(url: URL, maxPixel: Int, preview: URL?) {
        self.url = url
        self.maxPixel = maxPixel
        let ready = ImageLoader.shared.cached(url, maxPixel: maxPixel)
        _done = State(initialValue: ready != nil)
        _image = State(initialValue: ready ?? preview.flatMap { ImageLoader.shared.cached($0, maxPixel: RemoteImage.cardPixel) })
    }

    var body: some View {
        Group {
            if let image {
                Image(uiImage: image).resizable().scaledToFill().id(done).transition(arrive)
            } else {
                ImagePlaceholder()
            }
        }
        .task {
            guard !done, let loaded = await ImageLoader.shared.load(url, maxPixel: maxPixel) else { return }
            withAnimation(.easeOut(duration: 0.3)) {
                image = loaded
                done = true
            }
        }
    }
}

private struct Unsharp: ViewModifier {
    let blur: CGFloat
    let opacity: Double
    func body(content: Content) -> some View { content.blur(radius: blur).opacity(opacity) }
}

private struct ImagePlaceholder: View {
    var body: some View {
        Image(systemName: "fork.knife")
            .font(.title3)
            .foregroundStyle(Theme.muted.opacity(0.7))
            .accessibilityHidden(true)
    }
}
