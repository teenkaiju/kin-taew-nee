import SwiftUI

/// ร้านเลื่อนสถานะแล้วย้อนกลับได้ 10 วินาที (#214) · เซิร์ฟเวอร์เป็นคนนับและแจ้งลูกค้า แอปแค่แสดงเวลาที่เหลือ
/// คู่กับ src/features/shop/undo.ts และ components/UndoBar.tsx
@MainActor
final class UndoStep: ObservableObject {
    static let shared = UndoStep()

    struct Held: Identifiable, Equatable {
        /// รหัสของขั้นนี้: ย้อนได้เฉพาะขั้นที่กด
        let id: String
        let order: String
        let code: String
        let to: String
        let ends: Date
        let path: String
        var done: String {
            switch to {
            case "preparing": return "รับออเดอร์แล้ว"
            case "delivering": return "ออกไปส่งแล้ว"
            case "served": return "เสิร์ฟแล้ว"
            default: return "พร้อมรับแล้ว"
            }
        }
        /// บอกลูกค้าเมื่อย้อนไม่ทัน
        var sorry: String {
            switch to {
            case "preparing": return "ขอโทษ ขอตรวจสลิปอีกครั้งก่อน"
            case "delivering": return "ขอโทษ ยังไม่ได้ออกไปส่ง"
            default: return "ขอโทษ ยังไม่เสร็จ"
            }
        }
    }

    private struct Answer: Decodable {
        struct Undo: Decodable { let id: String; let to: String; let leftMs: Int }
        let undo: Undo?
    }

    @Published private(set) var held: [Held] = []
    /// ออเดอร์ที่เพิ่งย้อนกลับ: ห้องแชทบอกว่ายังไม่ได้แจ้งลูกค้า
    @Published private(set) var undone: String?
    /// ย้อนไม่ทัน: ลูกค้าได้รับแจ้งแล้ว
    @Published var late: Held?
    /// ห้องแชทที่เปิดอยู่แสดงแถบเอง แถบลอยไม่ขึ้นซ้อน
    @Published var rooms = 0
    /// เปลี่ยนทุกครั้งที่ย้อน: หน้าที่เปิดอยู่โหลดของตัวเองใหม่
    @Published private(set) var stamp = 0

    /// ส่งคำสั่งเลื่อนสถานะ · from = สถานะบนจอ: อีกเครื่องกดไปก่อนแล้วจะไม่ข้ามขั้น
    func send(_ path: String, order: String, code: String, from: String, back: String) async throws {
        let r: Answer = try await APIClient.shared.post(path, json: ["undo": true, "from": from])
        withAnimation(Motion.move) {
            held.removeAll { $0.order == order }
            undone = nil
            guard let u = r.undo else { return }
            held.append(.init(id: u.id, order: order, code: code, to: u.to, ends: Date().addingTimeInterval(Double(u.leftMs) / 1000), path: back))
        }
        guard let u = r.undo else { return }
        Task {
            try? await Task.sleep(nanoseconds: UInt64(max(0, u.leftMs)) * 1_000_000)
            withAnimation(Motion.move) { self.held.removeAll { $0.id == u.id } }
        }
    }

    /// ย้อนกลับ 1 ออเดอร์หรือทั้งชุด
    func undo(_ list: [Held]) {
        let ids = Set(list.map(\.id))
        withAnimation(Motion.move) { held.removeAll { ids.contains($0.id) } }
        Task {
            var back: [Held] = []
            for h in list {
                do {
                    try await APIClient.shared.run("POST", h.path, ["id": h.id])
                    back.append(h)
                } catch let e as APIError where e.code == "too_late" { late = h } catch { Toast.show(error) }
            }
            if let first = back.first {
                Haptic.success()
                undone = first.order
                Toast.show(back.count == 1 ? "ย้อน #\(first.code) แล้ว ยังไม่ได้แจ้งลูกค้า" : "ย้อน \(back.count) ออเดอร์แล้ว ยังไม่ได้แจ้งลูกค้า")
            }
            stamp += 1
        }
    }

    func tell(_ h: Held) {
        Task {
            do {
                try await APIClient.shared.run("POST", "/orders/\(h.order)/messages", ["body": h.sorry])
                Toast.show("ส่งข้อความแล้ว", good: true)
            } catch { Toast.show(error) }
        }
    }
}

extension DeliveryJob {
    /// คนส่งออกจากร้าน: ย้อนกลับได้ 10 วินาที
    @MainActor
    func goOut() async throws {
        let path = "/shop/deliveries/\(id)"
        try await UndoStep.shared.send("\(path)/out", order: id, code: code, from: status, back: "\(path)/undo")
    }
}

/// แถบ "แจ้งลูกค้าในอีก N วินาที" กับปุ่มย้อนกลับ
struct UndoBar: View {
    @ObservedObject private var step = UndoStep.shared
    /// เปิดรายการทีละออเดอร์
    @State private var each = false

    var body: some View {
        let list = step.held
        if let last = list.last {
            VStack(alignment: .leading, spacing: 8) {
                HStack(spacing: 12) {
                    TimelineView(.periodic(from: .now, by: 0.25)) { ctx in
                        let left = max(0, last.ends.timeIntervalSince(ctx.date))
                        VStack(alignment: .leading, spacing: 2) {
                            Text(list.count > 1 ? "\(list.count) ออเดอร์" : "#\(last.code) \(last.done)").font(.b(15, .bold)).foregroundStyle(.white).fixedSize(horizontal: false, vertical: true)
                            Text("แจ้งลูกค้าในอีก \(Int(left.rounded(.up))) วินาที").font(.b(13)).monospacedDigit().foregroundStyle(Color(hex: 0xD6D3D1))
                            GeometryReader { g in
                                Capsule().fill(Color(hex: 0x57534E))
                                    .overlay(alignment: .leading) { Capsule().fill(Color(hex: 0xFDBA74)).frame(width: g.size.width * min(1, left / 10)) }
                            }
                            .frame(height: 4).padding(.top, 4)
                            .accessibilityHidden(true)
                        }
                    }
                    .accessibilityElement(children: .combine)
                    back(list, list.count > 1 ? "ย้อนทั้งหมด" : "ย้อนกลับ", main: true)
                }
                if list.count > 1 {
                    Button(each ? "ซ่อนรายการ" : "เลือกทีละออเดอร์") { withAnimation(Motion.move) { each.toggle() } }
                        .font(.b(14, .semibold)).foregroundStyle(.white).frame(minHeight: 44).contentShape(Rectangle())
                    if each {
                        ScrollView {
                            VStack(spacing: 6) {
                                ForEach(list) { h in
                                    HStack {
                                        Text("#\(h.code) \(h.done)").font(.b(14)).foregroundStyle(.white)
                                        Spacer(minLength: 8)
                                        back([h], "ย้อนกลับ #\(h.code)", main: false)
                                    }
                                }
                            }
                        }
                        .frame(maxHeight: 180).fixedSize(horizontal: false, vertical: true)
                    }
                }
            }
            .buttonStyle(RowButtonStyle())
            .padding(.leading, 16).padding(.trailing, 10).padding(.vertical, 12)
            .background(Color(hex: 0x1C1917), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            .frame(maxWidth: 460)
            .transition(.opacity)
        }
    }

    private func back(_ list: [UndoStep.Held], _ title: String, main: Bool) -> some View {
        Button { step.undo(list) } label: {
            Label(title, systemImage: "arrow.uturn.backward").font(.b(15, .bold)).lineLimit(1)
                .padding(.horizontal, 14).frame(minHeight: main ? 46 : 44)
                .foregroundStyle(main ? Color(hex: 0x1C1917) : .white)
                .background(main ? .white : Color(hex: 0x44403C), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .contentShape(Rectangle())
        }
    }
}

/// ลอยเหนือแถบล่างทุกหน้าของร้าน และแผ่น "ย้อนไม่ทัน"
struct UndoPlace: ViewModifier {
    @ObservedObject private var step = UndoStep.shared
    @EnvironmentObject private var store: ShopStore

    func body(content: Content) -> some View {
        content
            .overlay {
                GeometryReader { g in
                    if step.rooms == 0, !step.held.isEmpty {
                        VStack {
                            Spacer()
                            UndoBar().shadow(color: .black.opacity(0.25), radius: 12, y: 6)
                                .padding(.horizontal, 12).padding(.bottom, g.size.width >= 700 ? 20 : 66)
                        }
                        .frame(maxWidth: .infinity)
                    }
                }
            }
            .onChange(of: step.held.isEmpty) { _, none in Toast.shared.lift = none ? 0 : 92 }
            .onChange(of: step.stamp) { _, _ in Task { await store.resync() } }
            .sheet(item: $step.late) { h in
                ChatAskSheet(title: "แจ้งลูกค้าไปแล้ว", note: "ส่งข้อความบอกลูกค้าของ #\(h.code) ได้", yes: "ส่ง “\(h.sorry)”", no: "ปิด", stack: true, calm: true) { step.tell(h) }
            }
    }
}

/// ในห้องแชท: แถบเดียวกันอยู่เหนือช่องพิมพ์ · ย้อนแล้วมีบรรทัดบอกว่ายังไม่ได้แจ้งลูกค้า
struct UndoInRoom: View {
    let order: String
    @ObservedObject private var step = UndoStep.shared

    var body: some View {
        Group {
            if !step.held.isEmpty {
                UndoBar().padding(.horizontal, 12)
            } else if step.undone == order {
                Label("ย้อนกลับแล้ว ยังไม่ได้แจ้งลูกค้า · เห็นแค่ร้าน", systemImage: "arrow.uturn.backward").font(.kFootnote).foregroundStyle(Theme.muted)
            } else {
                Color.clear.frame(height: 0)
            }
        }
        .onAppear { step.rooms += 1 }
        .onDisappear { step.rooms -= 1 }
    }
}
