import AVFoundation
import SwiftUI
import UIKit

// สแกน QR ติดโต๊ะ (กินที่ร้าน) · ทำไว้แต่ซ่อน: แสดงเมื่อ GET /auth/config → features.table_scan = true
// (แอดมินเปิดที่หน้า "สถานะระบบ") · กติกาเดียวกับเว็บ shared/table.ts และ src/lib/table.ts

extension Session {
    /// เปิดสแกน QR โต๊ะในแอปไหม (ค่าเริ่มต้นปิด · โหลด config ไม่ได้ = ปิด)
    var tableScanOn: Bool { config?.features?.tableScan == true }
    /// ที่อยู่เว็บลูกค้าที่ลิงก์ในคิวอาร์โต๊ะใช้ได้
    var tableQrOrigins: [String] { config?.tableQrOrigins ?? [Config.siteOrigin.absoluteString] }
}

/// ร้านและโต๊ะที่ได้จากคิวอาร์
struct ScannedTable: Hashable, Identifiable {
    let shopId: String
    let label: String
    var id: String { "\(shopId)|\(label)" }
}

enum TableQR {
    /// ชื่อโต๊ะยาวสุด (ตรงกับ TABLE_LABEL_MAX)
    static let labelMax = 20

    /// เหมือน normalizeTableLabel: อักขระควบคุม/มองไม่เห็น → ช่องว่าง · ยุบช่องว่าง · ตัดหัวท้าย · ไม่เกิน 20 ตัว
    static func normalize(_ raw: String?) -> String? {
        guard let raw else { return nil }
        let hidden: (Unicode.Scalar) -> Bool = { s in
            let v = s.value
            return v <= 0x1f || (0x7f...0x9f).contains(v) || (0x200b...0x200f).contains(v) || (0x2028...0x202e).contains(v)
                || (0x2066...0x2069).contains(v) || v == 0xfeff
        }
        var scalars = String.UnicodeScalarView()
        for s in raw.unicodeScalars { scalars.append(hidden(s) ? " " : s) }
        let clean = String(scalars).split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
        var cut = String.UnicodeScalarView()
        for s in clean.unicodeScalars.prefix(labelMax) { cut.append(s) }
        let out = String(cut).trimmingCharacters(in: .whitespaces)
        return out.isEmpty ? nil : out
    }

    /// เหมือน parseTableQr: ต้องเป็น https ของเว็บลูกค้า · path /s/<shopId> · มี ?table= ที่ใช้ได้
    static func parse(_ text: String, origins: [String]) -> ScannedTable? {
        guard let comps = URLComponents(string: text.trimmingCharacters(in: .whitespacesAndNewlines)),
              comps.scheme == "https", let host = comps.host?.lowercased() else { return nil }
        let origin = "https://\(host)" + (comps.port.map { ":\($0)" } ?? "")
        guard origins.contains(origin) else { return nil }
        let parts = comps.percentEncodedPath.split(separator: "/", omittingEmptySubsequences: false)
        // "/s/<id>" หรือ "/s/<id>/" → ["", "s", id] หรือ ["", "s", id, ""]
        guard parts.count == 3 || (parts.count == 4 && parts[3].isEmpty), parts[0].isEmpty, parts[1] == "s",
              let shopId = String(parts[2]).removingPercentEncoding, !shopId.isEmpty else { return nil }
        guard let label = normalize(comps.queryItems?.first(where: { $0.name == "table" })?.value) else { return nil }
        return ScannedTable(shopId: shopId, label: label)
    }
}

/// โต๊ะที่นั่งอยู่ (ที่เก็บเดียวกับ TableSession ใน CheckoutView · 4 ชม.)
enum TableSeat {
    private static func key(_ shopId: String) -> String { "ktn.table.\(shopId)" }

    static func current(_ shopId: String) -> String? {
        guard let saved = UserDefaults.standard.dictionary(forKey: key(shopId)),
              let at = saved["at"] as? Double, Date().timeIntervalSince1970 - at < 4 * 3600 else { return nil }
        return saved["label"] as? String
    }

    /// เหมือน scanTable บนเว็บ: โต๊ะเดิม = ใช้รอบเดิม (สั่งเพิ่ม) · โต๊ะใหม่ = เริ่มรอบใหม่
    static func scan(_ t: ScannedTable) {
        if current(t.shopId) == t.label { return }
        UserDefaults.standard.set(
            ["label": t.label, "sid": UUID().uuidString.lowercased(), "at": Date().timeIntervalSince1970], forKey: key(t.shopId))
    }
}

/// ปุ่มสแกน (ซ่อนเองเมื่อฟีเจอร์ปิด)
struct TableScanButton: View {
    @EnvironmentObject private var session: Session
    var compact = false
    let onFound: (ScannedTable) -> Void
    @State private var open = false

    var body: some View {
        if session.tableScanOn {
            Button { open = true } label: {
                if compact {
                    Image(systemName: "qrcode.viewfinder")
                        .font(.title3)
                        .foregroundStyle(Theme.ink)
                        .frame(width: 44, height: 44)
                        .background(Theme.surface, in: Circle())
                } else {
                    Label("สแกน QR โต๊ะ", systemImage: "qrcode.viewfinder")
                }
            }
            .buttonStyle(.plain)
            .accessibilityLabel("สแกน QR โต๊ะ")
            .sheet(isPresented: $open) {
                TableScanSheet(origins: session.tableQrOrigins) { t in
                    open = false
                    onFound(t)
                }
            }
        }
    }
}

/// หน้าสแกน: กล้อง + คำแนะนำ · คิวอาร์ที่ไม่ใช่ของเรา = บอกแล้วสแกนต่อได้
struct TableScanSheet: View {
    let origins: [String]
    let onFound: (ScannedTable) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var message: String?
    @State private var denied = false

    var body: some View {
        NavigationStack {
            VStack(spacing: 16) {
                if denied {
                    VStack(spacing: 12) {
                        Text("แอปยังไม่ได้รับสิทธิ์ใช้กล้อง").font(.kHeadline)
                        Text("เปิดสิทธิ์กล้องให้กินแถวนี้ในการตั้งค่า แล้วกลับมาสแกนใหม่").font(.kSubheadline).foregroundStyle(Theme.muted)
                            .multilineTextAlignment(.center)
                        Button("เปิดการตั้งค่า") {
                            if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
                        }
                        .buttonStyle(PrimaryButtonStyle(orange: true))
                    }
                    .padding()
                    .frame(maxHeight: .infinity)
                } else {
                    QRCameraView { text in
                        if let t = TableQR.parse(text, origins: origins) {
                            UINotificationFeedbackGenerator().notificationOccurred(.success)
                            onFound(t)
                            return true
                        }
                        message = "คิวอาร์นี้ไม่ใช่คิวอาร์ติดโต๊ะของร้านในกินแถวนี้"
                        return false
                    } onDenied: {
                        denied = true
                    }
                    .clipShape(RoundedRectangle(cornerRadius: Theme.radius))
                    .overlay(RoundedRectangle(cornerRadius: Theme.radius).stroke(Theme.brand, lineWidth: 2).padding(48).opacity(0.8))
                    .accessibilityLabel("กล้องสแกนคิวอาร์")
                    Text("ส่องคิวอาร์ที่ติดบนโต๊ะ").font(.kHeadline)
                    if let message { NoteBox(text: message, tone: .warn) }
                }
            }
            .padding()
            .background(Theme.bgSoft)
            .navigationTitle("สแกน QR โต๊ะ")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } }
            }
        }
    }
}

/// กล้องอ่านคิวอาร์ (AVFoundation) · onCode คืน true = ใช้ได้แล้ว หยุดสแกน
struct QRCameraView: UIViewControllerRepresentable {
    let onCode: (String) -> Bool
    let onDenied: () -> Void

    func makeUIViewController(context: Context) -> QRCameraController {
        let c = QRCameraController()
        c.onCode = onCode
        c.onDenied = onDenied
        return c
    }

    func updateUIViewController(_ c: QRCameraController, context: Context) {
        c.onCode = onCode
        c.onDenied = onDenied
    }
}

final class QRCameraController: UIViewController, AVCaptureMetadataOutputObjectsDelegate {
    var onCode: ((String) -> Bool)?
    var onDenied: (() -> Void)?
    private let capture = AVCaptureSession()
    private var preview: AVCaptureVideoPreviewLayer?
    private var lastText: String?
    private var done = false

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized:
            setUp()
        case .notDetermined:
            AVCaptureDevice.requestAccess(for: .video) { ok in
                DispatchQueue.main.async { ok ? self.setUp() : self.onDenied?() }
            }
        default:
            DispatchQueue.main.async { self.onDenied?() }
        }
    }

    private func setUp() {
        guard let device = AVCaptureDevice.default(for: .video), let input = try? AVCaptureDeviceInput(device: device),
              capture.canAddInput(input) else { return }
        capture.addInput(input)
        let output = AVCaptureMetadataOutput()
        guard capture.canAddOutput(output) else { return }
        capture.addOutput(output)
        output.setMetadataObjectsDelegate(self, queue: .main)
        output.metadataObjectTypes = [.qr]
        let layer = AVCaptureVideoPreviewLayer(session: capture)
        layer.videoGravity = .resizeAspectFill
        layer.frame = view.bounds
        view.layer.addSublayer(layer)
        preview = layer
        let session = capture
        DispatchQueue.global(qos: .userInitiated).async { session.startRunning() }
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        preview?.frame = view.bounds
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        let session = capture
        DispatchQueue.global(qos: .userInitiated).async { if session.isRunning { session.stopRunning() } }
    }

    func metadataOutput(_ output: AVCaptureMetadataOutput, didOutput objects: [AVMetadataObject], from connection: AVCaptureConnection) {
        guard !done, let code = objects.compactMap({ ($0 as? AVMetadataMachineReadableCodeObject)?.stringValue }).first,
              code != lastText else { return }
        lastText = code
        if onCode?(code) == true {
            done = true
            let session = capture
            DispatchQueue.global(qos: .userInitiated).async { session.stopRunning() }
        }
    }
}
