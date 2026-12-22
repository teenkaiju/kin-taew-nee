import SwiftUI
import UIKit

/// ปรับกรอบรูปก่อนส่ง (รูปร้าน 16:9 · เมนู 1:1 · แบนเนอร์ 3:1): ลากเพื่อเลื่อน จีบนิ้วเพื่อซูม
struct CropView: View {
    let image: UIImage
    /// กว้าง ÷ สูง
    let ratio: CGFloat
    let title: String
    let onDone: (UIImage) async -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var zoom: CGFloat = 1
    @State private var offset: CGSize = .zero
    @GestureState private var pinch: CGFloat = 1
    @GestureState private var drag: CGSize = .zero
    @State private var busy = false

    var body: some View {
        NavigationStack {
            GeometryReader { geo in
                let w = geo.size.width - 32
                let frame = CGSize(width: w, height: w / ratio)
                VStack(spacing: 16) {
                    Spacer()
                    ZStack {
                        Color.black
                        Image(uiImage: image)
                            .resizable()
                            .frame(width: base(frame).width * scale, height: base(frame).height * scale)
                            .offset(clamped(frame, CGSize(width: offset.width + drag.width, height: offset.height + drag.height)))
                    }
                    .frame(width: frame.width, height: frame.height)
                    .clipShape(RoundedRectangle(cornerRadius: 12))
                    .contentShape(Rectangle())
                    .gesture(
                        DragGesture()
                            .updating($drag) { v, s, _ in s = v.translation }
                            .onEnded { v in offset = clamped(frame, CGSize(width: offset.width + v.translation.width, height: offset.height + v.translation.height)) }
                    )
                    .simultaneousGesture(
                        MagnifyGesture()
                            .updating($pinch) { v, s, _ in s = v.magnification }
                            .onEnded { v in
                                zoom = min(4, max(1, zoom * v.magnification))
                                offset = clamped(frame, offset)
                            }
                    )
                    .accessibilityLabel("กรอบรูป")
                    HStack {
                        Image(systemName: "minus.magnifyingglass")
                        Slider(value: $zoom, in: 1...4).tint(Theme.brand).accessibilityLabel("ซูมรูป")
                        Image(systemName: "plus.magnifyingglass")
                    }
                    .foregroundStyle(Theme.muted)
                    Text("ลากเพื่อเลื่อนรูป จีบนิ้วเพื่อซูม").hint()
                    Spacer()
                    Button(busy ? "กำลังส่ง…" : "ใช้รูปนี้") {
                        busy = true
                        let out = crop(frame)
                        Task {
                            await onDone(out)
                            busy = false
                            dismiss()
                        }
                    }
                    .buttonStyle(PrimaryButtonStyle())
                    .disabled(busy)
                }
                .padding(16)
            }
            .background(Theme.bgSoft)
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("ยกเลิก") { dismiss() }.disabled(busy) } }
        }
        .interactiveDismissDisabled(busy)
    }

    private var scale: CGFloat { min(4, max(1, zoom * pinch)) }

    /// ขนาดรูปที่เต็มกรอบพอดีตอนซูม 1 เท่า
    private func base(_ frame: CGSize) -> CGSize {
        let k = max(frame.width / image.size.width, frame.height / image.size.height)
        return CGSize(width: image.size.width * k, height: image.size.height * k)
    }

    private func clamped(_ frame: CGSize, _ o: CGSize) -> CGSize {
        let b = base(frame)
        let mx = max(0, (b.width * scale - frame.width) / 2)
        let my = max(0, (b.height * scale - frame.height) / 2)
        return CGSize(width: min(mx, max(-mx, o.width)), height: min(my, max(-my, o.height)))
    }

    private func crop(_ frame: CGSize) -> UIImage {
        let b = base(frame)
        let o = clamped(frame, offset)
        let outW: CGFloat = 1400
        let k = outW / frame.width
        let size = CGSize(width: outW, height: outW / ratio)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        return UIGraphicsImageRenderer(size: size, format: format).image { _ in
            let w = b.width * scale * k, h = b.height * scale * k
            image.draw(in: CGRect(x: (size.width - w) / 2 + o.width * k, y: (size.height - h) / 2 + o.height * k, width: w, height: h))
        }
    }
}

/// รูปที่เลือกแล้วรอปรับกรอบ (ใช้กับ .sheet(item:))
struct CropJob: Identifiable {
    let id = UUID()
    let image: UIImage
    var target = ""
}
