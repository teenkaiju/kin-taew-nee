import PhotosUI
import SwiftUI

/// แจ้งว่าแอปมีปัญหา (เจ้าของสั่ง 2 ม.ค. 2570) · ส่งเข้าแชททีมงานเดิม หัวข้อ "แอปมีปัญหา" · คู่กับเว็บ components/AppReport.tsx
struct AppReportView: View {
    let onDone: () -> Void
    private static let sendPath = "/team-chat/messages"
    private static let photoPath = "/team-chat/photo?topic=app"
    /// ตรงกับ shared/help-topics.ts APP_PROBLEMS
    private static let kinds = ["แอปค้างหรือเด้ง", "ปุ่มกดไม่ได้", "โหลดไม่ขึ้น", "แสดงผลผิด", "อื่น ๆ"]
    private static let most = 3

    @State private var kind: String?
    @State private var text = ""
    @State private var withDevice = true
    @State private var picks: [PhotosPickerItem] = []
    @State private var photos: [Shot] = []
    /// ข้อความถึงทีมแล้ว เหลือรูปที่ส่งไม่ผ่าน: กดอีกครั้งส่งเฉพาะรูป
    @State private var said = false
    @State private var busy = false
    @State private var error: String?
    private struct Shot: Identifiable { let id = UUID(); let image: UIImage }
    private let device = DeviceNote.text

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                VStack(alignment: .leading, spacing: 8) {
                    Text("เกิดอะไรขึ้น").font(.kHeadline).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
                    WrapLayout(spacing: 8) {
                        ForEach(Self.kinds, id: \.self) { k in
                            let on = kind == k
                            Button { kind = k; error = nil } label: {
                                Text(k).font(.noto(15, .subheadline, .medium)).foregroundStyle(on ? Theme.onInk : Theme.ink)
                                    .padding(.horizontal, 16).frame(minHeight: 44)
                                    .background(on ? Theme.ink : Theme.surface, in: Capsule())
                                    .overlay { if !on { Capsule().strokeBorder(Theme.line) } }
                            }
                            .buttonStyle(.plain)
                            .accessibilityAddTraits(on ? .isSelected : [])
                        }
                    }
                }
                VStack(alignment: .leading, spacing: 8) {
                    Text(kind == "อื่น ๆ" ? "เล่าเพิ่มเติม (จำเป็น)" : "เล่าเพิ่มเติม (ไม่บังคับ)").font(.kHeadline).foregroundStyle(Theme.ink)
                    TextField("", text: $text, prompt: Text("เช่น กดจ่ายเงินแล้วจอขาว").foregroundStyle(Theme.muted), axis: .vertical)
                        .font(.kBody).lineLimit(3...6)
                        .padding(14).background(Theme.surface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(Theme.line))
                        .onChange(of: text) { _, v in if v.count > 500 { text = String(v.prefix(500)) } }
                        .accessibilityLabel("เล่าเพิ่มเติม")
                }
                shots
                Toggle(isOn: $withDevice) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("แนบข้อมูลเครื่อง ช่วยให้หาสาเหตุเร็วขึ้น").font(.noto(15, .subheadline, .medium)).foregroundStyle(Theme.ink)
                        Text(device).font(.kFootnote).foregroundStyle(Theme.muted)
                    }
                }
                .tint(Theme.brand)
                ErrorBanner(message: error)
                Button { Task { await send() } } label: {
                    Text(busy ? "กำลังส่ง…" : "ส่งให้ทีมงาน").font(.kHeadline).foregroundStyle(.white)
                        .frame(maxWidth: .infinity, minHeight: 54).background(Theme.brand, in: Capsule())
                }
                .buttonStyle(.plain)
                .disabled(busy)
            }
            .padding(16)
            .frame(maxWidth: 620)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(Theme.bgSoft)
        .navigationTitle("แอปมีปัญหา")
        .navigationBarTitleDisplayMode(.inline)
        .onChange(of: picks) { _, list in Task { await add(list) } }
    }

    private var shots: some View {
        VStack(alignment: .leading, spacing: 10) {
            if !photos.isEmpty {
                HStack(spacing: 12) {
                    ForEach(Array(photos.enumerated()), id: \.element.id) { i, p in
                        Image(uiImage: p.image).resizable().scaledToFill().frame(width: 76, height: 100)
                            .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                            .overlay(alignment: .topTrailing) {
                                Button { photos.removeAll { $0.id == p.id } } label: {
                                    Image(systemName: "xmark").font(.system(size: 11, weight: .bold)).foregroundStyle(Theme.onInk)
                                        .frame(width: 24, height: 24).background(Theme.ink, in: Circle())
                                        .frame(width: 44, height: 44)
                                }
                                .offset(x: 16, y: -16)
                                .accessibilityLabel("เอารูปที่ \(i + 1) ออก")
                            }
                            .accessibilityLabel("รูปที่ \(i + 1)")
                    }
                }
                .padding(.top, 6)
            }
            if photos.count < Self.most {
                PhotosPicker(selection: $picks, maxSelectionCount: Self.most - photos.count, matching: .images) {
                    Label("แนบภาพหน้าจอ (\(photos.count)/\(Self.most))", systemImage: "photo.on.rectangle").font(.noto(15, .subheadline, .medium)).foregroundStyle(Theme.ink)
                        .frame(maxWidth: .infinity, minHeight: 48)
                        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(Theme.muted, style: StrokeStyle(lineWidth: 1, dash: [5, 4])))
                        .contentShape(Rectangle())
                }
            }
        }
    }

    private func add(_ list: [PhotosPickerItem]) async {
        guard !list.isEmpty else { return }
        for item in list where photos.count < Self.most {
            if let raw = try? await item.loadTransferable(type: Data.self), let image = UIImage(data: raw) { photos.append(Shot(image: image)) }
        }
        picks = []
    }

    private func send() async {
        guard let kind else { error = "เลือกว่าเกิดอะไรขึ้นก่อน"; return }
        let more = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if kind == "อื่น ๆ", more.isEmpty { error = "เล่าเรื่องที่เกิดขึ้นสั้น ๆ"; return }
        busy = true
        defer { busy = false }
        error = nil
        do {
            if !said {
                let body = ["แอปมีปัญหา: \(kind)", more, withDevice ? "ข้อมูลเครื่อง: \(device)" : ""].filter { !$0.isEmpty }.joined(separator: "\n")
                let _: EmptyResponse = try await APIClient.shared.post(Self.sendPath, json: ["topic": "app", "body": String(body.prefix(1000))])
                said = true
            }
            while let p = photos.first {
                let shot = await Task.detached(priority: .userInitiated) { ImageEncoder.chatPhoto(p.image) }.value
                try await APIClient.shared.uploadPhoto(path: Self.photoPath, image: shot)
                photos.removeFirst()
            }
            onDone()
        } catch {
            self.error = said ? "ส่งข้อความแล้ว แต่ยังส่งรูปไม่ครบ กดส่งอีกครั้ง" : error.localizedDescription
        }
    }
}

/// เลขแอป รุ่นเครื่อง เลขระบบ และหน้าล่าสุด · ไม่มีข้อมูลที่บอกตัวตน
enum DeviceNote {
    /// หน้าที่เปิดล่าสุดก่อนเข้าหน้าช่วยเหลือ
    @MainActor static var page = "หลัก"

    @MainActor static var text: String {
        var info = utsname()
        uname(&info)
        let model = withUnsafeBytes(of: &info.machine) { String(decoding: $0.prefix { $0 != 0 }, as: UTF8.self) }
        let v = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? ""
        let b = Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? ""
        return ["แอป \(v) (\(b))", model, "\(UIDevice.current.systemName) \(UIDevice.current.systemVersion)", "หน้า\(page)"].joined(separator: " · ")
    }
}

extension View {
    /// จำไว้ว่าเพิ่งเปิดหน้านี้ (แนบไปกับการแจ้งว่าแอปมีปัญหา)
    func notePage(_ name: String) -> some View { onAppear { DeviceNote.page = name } }
}

/// ฟอร์มในแผ่น (เปิดจากห้องแชททีมงาน)
struct AppReportSheet: View {
    let onDone: () -> Void
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        NavigationStack {
            AppReportView { dismiss(); onDone() }
                .toolbar { ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } } }
        }
    }
}

/// แจ้งปัญหา: เลือกก่อนว่าเรื่องออเดอร์หรือเรื่องแอป
struct ReportPickView: View {
    @State private var sent = false
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text("เป็นเรื่องอะไร").font(.kHeadline).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
                RowGroup {
                    NavigationLink { AcctProblemView() } label: { InfoRow(icon: "bag", title: "ออเดอร์ของฉัน", sub: "ของไม่ครบ ของผิด หรือคุยกับร้าน") { RowNext() } }.buttonStyle(RowPress())
                    RowLine()
                    NavigationLink { AppReportView { sent = true } } label: { InfoRow(icon: "exclamationmark.triangle", title: "แอปมีปัญหา", sub: "ค้าง เด้ง กดไม่ได้ โหลดไม่ขึ้น") { RowNext() } }.buttonStyle(RowPress())
                    RowLine()
                    NavigationLink { TeamChatView() } label: { InfoRow(icon: "questionmark.circle", title: "เรื่องอื่น", sub: "แชทกับทีมงาน") { RowNext() } }.buttonStyle(RowPress())
                }
            }
            .padding(16).frame(maxWidth: 620).frame(maxWidth: .infinity)
        }
        .background(Theme.bgSoft)
        .navigationTitle("แจ้งปัญหา")
        .navigationBarTitleDisplayMode(.inline)
        .navigationDestination(isPresented: $sent) { TeamChatView() }
    }
}
