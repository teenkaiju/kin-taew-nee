import SwiftUI
import UIKit

/// ส่งถึงแล้ว: ถ่ายหรือเลือกรูปแล้วจบงานในครั้งเดียว · again = จบงานไปแล้ว ส่งรูปตามหลัง · คู่กับ DeliverSheet.tsx
struct DeliverSheet: View {
    let job: DeliveryJob
    var again = false
    let onDone: () async -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var image: UIImage?
    @State private var camera = false
    @State private var busy = false
    @State private var error: String?

    private var hasCamera: Bool { UIImagePickerController.isSourceTypeAvailable(.camera) }

    var body: some View {
        PhoneSheet(title: again ? "ส่งรูป #\(job.code)" : "ส่งถึงแล้ว #\(job.code)", sub: "ถ่ายจุดที่วางของหรือตอนส่งให้ลูกค้า ลูกค้าจะเห็นรูปนี้") {
            VStack(spacing: 10) {
                if !again, !job.paid { JobPaid(job: job) }
                if let image {
                    Image(uiImage: image).resizable().scaledToFit().frame(maxWidth: .infinity, maxHeight: 340)
                        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                        .accessibilityLabel("รูปที่จะส่ง")
                }
                ErrorBanner(message: error)
                HStack(spacing: 8) {
                    if hasCamera {
                        Button { camera = true } label: { Label(image == nil ? "ถ่ายรูป" : "ถ่ายใหม่", systemImage: "camera") }
                            .buttonStyle(PhoneButtonStyle(look: image == nil ? .brand : .line))
                    }
                    PickImageButton(onPick: { image = $0 }) {
                        Text("เลือกจากเครื่อง").font(.b(16, .bold)).foregroundStyle(Theme.ink)
                            .frame(maxWidth: .infinity, minHeight: 52)
                            .background(Theme.surface, in: RoundedRectangle(cornerRadius: 15, style: .continuous))
                            .overlay(RoundedRectangle(cornerRadius: 15, style: .continuous).strokeBorder(Theme.line))
                    }
                }
                if let image {
                    Button { send(image) } label: { Text(busy ? "กำลังส่ง…" : again ? "ส่งรูปให้ลูกค้า" : "ส่งรูปและจบงาน") }
                        .buttonStyle(PhoneButtonStyle(look: .brand, height: 58, size: 18))
                } else if !again {
                    Button { send(nil) } label: { Text(busy ? "กำลังบันทึก…" : "จบงานโดยไม่มีรูป").font(.b(16, .semibold)).foregroundStyle(Theme.muted).frame(maxWidth: .infinity, minHeight: 48).contentShape(Rectangle()) }
                        .buttonStyle(RowButtonStyle())
                }
                Text("เห็นเฉพาะลูกค้ากับร้าน ลบเอง 24 ชม. หลังออเดอร์จบ").font(.b(13)).foregroundStyle(Theme.muted)
            }
            .disabled(busy)
            .padding(.top, 14)
        }
        .interactiveDismissDisabled(busy)
        .fullScreenCover(isPresented: $camera) { CameraPicker { image = $0 }.ignoresSafeArea() }
    }

    private func send(_ photo: UIImage?) {
        busy = true
        error = nil
        Task {
            defer { busy = false }
            let path = "/shop/deliveries/\(job.id)/\(again ? "photo" : "done")"
            do {
                if let photo {
                    let file = await Task.detached(priority: .userInitiated) { ImageEncoder.chatPhoto(photo) }.value
                    try await APIClient.shared.upload(path, file: file.file, thumb: file.thumb, fields: file.fields, as: EmptyResponse.self)
                } else {
                    try await APIClient.shared.run("POST", path)
                }
                Haptic.success()
                Chime.shared.play(.done)
                dismiss()
                await onDone()
            } catch {
                Haptic.error()
                Chime.shared.play(.error)
                self.error = userMessage(error)
            }
        }
    }
}

/// งานที่ส่งแล้ว: ดูรูปที่ส่งไป ส่งรูปตามหลัง และคุยกับลูกค้าต่อ
struct JobDoneTools: View {
    let job: DeliveryJob
    let send: () -> Void
    @State private var viewing = false
    var body: some View {
        HStack(spacing: 6) {
            if let path = job.photoPath {
                Button { viewing = true } label: {
                    AuthImage(path: path).frame(width: 44, height: 44).clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                }
                .buttonStyle(RowButtonStyle())
                .accessibilityLabel("ดูรูปตอนส่งถึง #\(job.code)")
                .fullScreenCover(isPresented: $viewing) { PhotoGallery(ChatPic(id: path, path: path, who: "รูปตอนส่งถึง", at: job.updatedAt ?? 0)) }
            }
            PhoneIconButton(icon: "camera", label: job.photo == nil ? "ส่งรูป #\(job.code)" : "ส่งรูปใหม่ #\(job.code)", action: send)
        }
    }
}
