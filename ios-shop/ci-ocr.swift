// อ่านข้อความบนภาพหน้าจอด้วย Vision แล้วพิมพ์เป็นบรรทัด (ใช้ใน ci-screenshots.sh เท่านั้น)
import AppKit
import Vision

var failed = false
for path in CommandLine.arguments.dropFirst() {
    guard let image = NSImage(contentsOfFile: path), let cg = image.cgImage(forProposedRect: nil, context: nil, hints: nil) else { continue }
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.recognitionLanguages = ["th-TH", "en-US"]
    try? VNImageRequestHandler(cgImage: cg).perform([request])
    let lines = (request.results ?? []).sorted { $0.boundingBox.maxY > $1.boundingBox.maxY }.compactMap { r in
        r.topCandidates(1).first.map { "\(Int((1 - r.boundingBox.maxY) * 100))% \($0.string)" }
    }
    print("SCREEN \((path as NSString).lastPathComponent): \(lines.joined(separator: " | "))")
    if ["เกิดข้อผิดพลาด", "ไม่ได้ ลองใหม่", "เชื่อมต่อไม่ได้", "ระบบขัดข้อง"].contains(where: { e in lines.contains { $0.contains(e) } }) {
        print("::error::หน้า \((path as NSString).lastPathComponent) โหลดข้อมูลไม่สำเร็จ")
        failed = true
    }
    // หน้าอื่นต้องไม่ค้างอยู่ที่หน้าออเดอร์
    if !path.contains("orders"), lines.contains(where: { $0.contains("รอนานสุด") }) {
        print("::error::\((path as NSString).lastPathComponent) ยังอยู่หน้าออเดอร์ ไม่ได้เปิดหน้าที่สั่ง")
        failed = true
    }
}
exit(failed ? 1 : 0)
