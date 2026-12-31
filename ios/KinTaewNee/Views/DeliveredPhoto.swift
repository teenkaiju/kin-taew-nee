import SwiftUI

/// รูปที่คนส่งถ่ายตอนส่งถึง · อยู่ในแชทออเดอร์ (ลบพร้อมแชท) เปิดไม่ได้ = ไม่แสดง · คู่กับ DeliveredPhoto.tsx
struct DeliveredPhoto: View {
    let orderId: String
    let photoId: String
    @State private var image: UIImage?
    @State private var viewing = false
    private var path: String { "/orders/\(orderId)/messages/\(photoId)/photo" }

    var body: some View {
        Group {
            if let image {
                Button { viewing = true } label: {
                    // ของมักวางอยู่ด้านล่างของรูป จึงตัดจากด้านบน
                    Color.clear
                        .aspectRatio(4 / 3, contentMode: .fit)
                        .overlay(alignment: .bottom) { Image(uiImage: image).resizable().scaledToFill() }
                        .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
                        .overlay(alignment: .bottomLeading) {
                            Text("รูปตอนส่งถึง").font(.kFootnote.weight(.semibold)).foregroundStyle(.white)
                                .padding(.horizontal, 12).padding(.vertical, 5)
                                .background(.black.opacity(0.66), in: Capsule())
                                .padding(10)
                        }
                        .contentShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
                }
                .buttonStyle(.plain)
                .frame(maxWidth: 420)
                .accessibilityLabel("ดูรูปตอนส่งถึงแบบเต็ม")
                .fullScreenCover(isPresented: $viewing) { PhotoGallery(ChatPic(id: photoId, path: path, who: "รูปตอนส่งถึง", at: 0)) }
            } else {
                Color.clear.frame(height: 0)
            }
        }
        .task(id: photoId) { image = await ChatPhotoStore.load(path, thumb: false) }
    }
}
