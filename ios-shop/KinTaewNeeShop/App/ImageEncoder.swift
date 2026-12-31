import UIKit
import Vision
import libwebp

/// ย่อและบีบรูปก่อนส่งขึ้นเซิร์ฟเวอร์: WebP ผ่าน libwebp · บีบไม่ได้ = ใช้ JPEG แทน
/// ขนาดตามที่ตกลง 12 ธ.ค. (ตรงกับเว็บ): สลิปขาวดำ 1080px q65 · รูปแชท 1280px q75 · รูปเมนู/ร้าน q82
enum ImageEncoder {
    struct Encoded {
        let data: Data
        let mime: String
        var ext: String { mime == "image/webp" ? "webp" : "jpg" }
    }

    static func slip(_ image: UIImage) -> Encoded { encode(image, maxSide: 1080, quality: 65, gray: true) }
    /// รูปในแชท: รูปเต็ม + รูปเล็ก 320px ที่โชว์ในห้อง + ขนาด (อีกฝั่งจองที่ไว้ก่อนรูปโหลดเสร็จ)
    struct ChatPhoto {
        let file: Encoded
        let thumb: Encoded
        let width: Int
        let height: Int
        var fields: [String: String] { ["w": String(width), "h": String(height)] }
    }

    static func chatPhoto(_ image: UIImage) -> ChatPhoto {
        let (w, h) = fitted(image, maxSide: 1280)
        return ChatPhoto(file: encode(image, maxSide: 1280, quality: 75), thumb: encode(image, maxSide: 320, quality: 70), width: w, height: h)
    }

    /// ขนาดพิกเซลหลังย่อให้ด้านยาวไม่เกิน maxSide
    private static func fitted(_ image: UIImage, maxSide: CGFloat) -> (Int, Int) {
        let (w, h) = (image.size.width * image.scale, image.size.height * image.scale)
        let k = min(1, maxSide / max(w, h, 1))
        return (max(1, Int((w * k).rounded())), max(1, Int((h * k).rounded())))
    }

    /// รูปหน้าร้าน 16:9 (1200) + รูปเล็ก 480 · รูปเมนูจัตุรัส 800 + รูปเล็ก 320 · แบนเนอร์ 3:1 กว้าง 1200 · QR ถุงเงิน 1000 คมชัด
    static func shopPhoto(_ image: UIImage) -> (Encoded, Encoded) { (encode(image, maxSide: 1200, quality: 82), encode(image, maxSide: 480, quality: 75)) }
    static func menuPhoto(_ image: UIImage) -> (Encoded, Encoded) { (encode(image, maxSide: 800, quality: 82), encode(image, maxSide: 320, quality: 75)) }
    static func banner(_ image: UIImage) -> Encoded { encode(image, maxSide: 1200, quality: 82) }
    static func payQR(_ image: UIImage) -> Encoded { encode(image, maxSide: 1000, quality: 92) }

    static func encode(_ image: UIImage, maxSide: CGFloat, quality: Float, gray: Bool = false) -> Encoded {
        guard let px = pixels(image, maxSide: maxSide, gray: gray) else {
            return Encoded(data: image.jpegData(compressionQuality: CGFloat(quality) / 100) ?? Data(), mime: "image/jpeg")
        }
        if let webp = webp(px.data, width: px.width, height: px.height, quality: quality) {
            return Encoded(data: webp, mime: "image/webp")
        }
        return Encoded(data: px.image.jpegData(compressionQuality: CGFloat(quality) / 100) ?? Data(), mime: "image/jpeg")
    }

    /// วาดรูปลงพื้นขาวขนาดด้านยาวไม่เกิน maxSide (หมุนตามทิศรูปแล้ว) ได้พิกเซล RGBA
    private static func pixels(_ image: UIImage, maxSide: CGFloat, gray: Bool) -> (data: [UInt8], width: Int, height: Int, image: UIImage)? {
        let srcW = image.size.width * image.scale
        let srcH = image.size.height * image.scale
        guard srcW > 0, srcH > 0 else { return nil }
        let (w, h) = fitted(image, maxSide: maxSide)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        let drawn = UIGraphicsImageRenderer(size: CGSize(width: w, height: h), format: format).image { ctx in
            UIColor.white.setFill()
            ctx.fill(CGRect(x: 0, y: 0, width: w, height: h))
            image.draw(in: CGRect(x: 0, y: 0, width: w, height: h))
        }
        guard let cg = drawn.cgImage else { return nil }
        var data = [UInt8](repeating: 255, count: w * h * 4)
        let ok = data.withUnsafeMutableBytes { buf -> Bool in
            guard let ctx = CGContext(
                data: buf.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
                space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
            ) else { return false }
            ctx.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: h))
            return true
        }
        guard ok else { return nil }
        if gray {
            // ความสว่างตามสูตร Rec.601 (เหมือนเว็บ)
            var i = 0
            while i < data.count {
                let y = (Int(data[i]) * 299 + Int(data[i + 1]) * 587 + Int(data[i + 2]) * 114) / 1000
                data[i] = UInt8(y); data[i + 1] = UInt8(y); data[i + 2] = UInt8(y)
                i += 4
            }
        }
        let out: UIImage
        if gray, let provider = CGDataProvider(data: Data(data) as CFData),
           let g = CGImage(width: w, height: h, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: w * 4,
                           space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue),
                           provider: provider, decode: nil, shouldInterpolate: true, intent: .defaultIntent) {
            out = UIImage(cgImage: g)
        } else {
            out = drawn
        }
        return (data, w, h, out)
    }

    /// บีบ RGBA เป็น WebP แบบมีการสูญเสีย (คุณภาพ 0–100) · ไม่สำเร็จคืน nil
    private static func webp(_ rgba: [UInt8], width: Int, height: Int, quality: Float) -> Data? {
        var output: UnsafeMutablePointer<UInt8>?
        let size = rgba.withUnsafeBufferPointer { buf in
            WebPEncodeRGBA(buf.baseAddress, Int32(width), Int32(height), Int32(width * 4), quality, &output)
        }
        guard size > 0, let output else { return nil }
        defer { WebPFree(output) }
        return Data(bytes: output, count: size)
    }
}

/// อ่าน QR บนสลิปด้วย Vision ในเครื่อง (เซิร์ฟเวอร์ใช้ข้อมูล QR ตรวจสลิป)
enum SlipReader {
    static let help = "อ่าน QR บนสลิปไม่ได้ ใช้รูปสลิปเต็มที่บันทึกจากแอปธนาคาร (ไม่ครอป ไม่ถ่ายจากจอ) แล้วลองใหม่"

    static func readQR(_ image: UIImage) -> String? {
        guard let cg = image.cgImage else { return nil }
        let request = VNDetectBarcodesRequest()
        request.symbologies = [.qr]
        try? VNImageRequestHandler(cgImage: cg, options: [:]).perform([request])
        return request.results?.compactMap(\.payloadStringValue).first
    }
}
