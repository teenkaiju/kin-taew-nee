// อ่านข้อความบนภาพหน้าจอด้วย Vision แล้วพิมพ์เป็นบรรทัด (ใช้ใน ci-screenshots.sh เท่านั้น)
import AppKit
import Vision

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
}
