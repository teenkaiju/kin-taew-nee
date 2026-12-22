import SwiftUI

/// ดูสลิปเต็ม (จีบซูมได้)
struct SlipSheet: View {
    let order: ShopOrder
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    KV(key: "ยอดออเดอร์ #\(order.code)", value: baht(order.total))
                    SlipText(check: order.slipCheck)
                    ZoomImage(path: "/orders/\(order.id)/slip")
                }
                .padding(16)
            }
            .background(Theme.bgSoft)
            .navigationTitle("สลิป #\(order.code)")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("ปิด") { dismiss() } } }
        }
    }
}

/// รูปที่ต้องล็อกอิน + จีบเพื่อซูม แตะสองครั้งเพื่อซูม 2 เท่า
struct ZoomImage: View {
    let path: String
    @State private var zoom: CGFloat = 1
    @GestureState private var pinch: CGFloat = 1
    var body: some View {
        AuthImage(path: path, fit: true)
            .frame(maxWidth: .infinity, minHeight: 320)
            .scaleEffect(max(1, zoom * pinch))
            .gesture(MagnifyGesture().updating($pinch) { v, s, _ in s = v.magnification }.onEnded { v in zoom = min(4, max(1, zoom * v.magnification)) })
            .onTapGesture(count: 2) { withAnimation(Motion.move) { zoom = zoom > 1 ? 1 : 2 } }
            .accessibilityLabel("รูป")
    }
}

/// โครงแผ่นถามก่อนทำ
struct AskSheet<Content: View>: View {
    let title: String
    let message: String
    let ok: String
    var cancel = "ยกเลิก"
    var danger = true
    var disabled = false
    let action: () async -> Bool
    @ViewBuilder let content: () -> Content
    @Environment(\.dismiss) private var dismiss
    @State private var busy = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text(title).font(.kTitle3)
                Text(message).font(.kSubheadline).foregroundStyle(Theme.muted)
                content()
                Button(busy ? "กำลังบันทึก…" : ok) {
                    busy = true
                    Task {
                        if await action() { dismiss() }
                        busy = false
                    }
                }
                .font(.kHeadline)
                .foregroundStyle(.white)
                .frame(maxWidth: .infinity, minHeight: 50)
                .background(disabled || busy ? Theme.muted.opacity(0.5) : danger ? Color(hex: 0xB91C1C) : Theme.brand, in: RoundedRectangle(cornerRadius: 12))
                .disabled(disabled || busy)
                Button(cancel) { dismiss() }.buttonStyle(SecondaryButtonStyle()).disabled(busy)
            }
            .padding(20)
        }
        .solidSheet()
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.visible)
    }
}

/// ไม่พบเงินเข้า: ไม่ต้องคืนเงิน ระบบแจ้งแอดมิน
struct NotPaidSheet: View {
    let order: ShopOrder
    @EnvironmentObject private var store: ShopStore
    @State private var reason = ""
    var body: some View {
        AskSheet(
            title: "ยกเลิก #\(order.code) เพราะเงินไม่เข้า?",
            message: "ยืนยันว่าเช็ก\(order.payshop ? "แอปถุงเงิน" : "แอปธนาคาร")แล้วไม่พบเงินเข้า \(baht(order.total)) ลูกค้าจะได้ข้อความในแชท และระบบจะแจ้งแอดมิน ไม่ต้องคืนเงินเพราะเงินไม่ได้เข้าร้าน",
            ok: "ยกเลิกออเดอร์", cancel: order.payshop ? "กลับไปเช็กอีกครั้ง" : "กลับไปดูสลิป",
            action: {
                let r = reason.trimmingCharacters(in: .whitespacesAndNewlines)
                return await store.act(order, "reject", ["not_paid": true, "reason": r.isEmpty ? nil : r])
            }
        ) {
            Field(label: "ข้อความถึงลูกค้า (ไม่ใส่ก็ได้)", text: $reason, placeholder: "เช่น ยอดในสลิปไม่ตรง ช่วยส่งสลิปใหม่ในแชท", multiline: true)
        }
    }
}

/// ลูกค้าจ่ายแล้วแต่ร้านทำให้ไม่ได้ → เปิดเรื่องคืนเงิน (ของหมด: ปิดขายเมนูนั้นให้เลย)
struct RefundSheet: View {
    let order: ShopOrder
    @EnvironmentObject private var store: ShopStore
    @State private var reason = "ของหมด"
    @State private var picked: Set<String> = []
    private let presets = ["ของหมด", "ร้านต้องปิดฉุกเฉิน", "ลูกค้าขอยกเลิก (ตกลงในแชท)", "ทำไม่ทัน"]

    private var menuItems: [(String, String)] {
        var seen = Set<String>()
        return order.items.compactMap { i in
            guard let id = i.menuItemId, seen.insert(id).inserted else { return nil }
            return (id, i.name)
        }
    }

    var body: some View {
        AskSheet(
            title: "ทำ #\(order.code) ให้ไม่ได้ ต้องคืนเงินลูกค้า?",
            message: "ลูกค้าจ่ายแล้ว ออเดอร์จะย้ายไป \"ต้องโอนเงินคืน\" ร้านต้องโอนคืน \(baht(order.total)) ให้ลูกค้า ภายใน 24 ชม. หลังลูกค้าส่งบัญชีรับเงินคืน",
            ok: "ยกเลิกและคืนเงิน", cancel: "ทำต่อ", disabled: reason.trimmingCharacters(in: .whitespaces).isEmpty,
            action: {
                let out = reason == "ของหมด" ? Array(picked) : []
                return await store.act(order, "reject", ["reason": reason, "sold_out": out.isEmpty ? nil : out])
            }
        ) {
            Field(label: "เหตุผล (ลูกค้าเห็น)", text: $reason)
            FlowLayout { ForEach(presets, id: \.self) { p in Chip(title: p, on: reason == p) { reason = p } } }
            if reason == "ของหมด", !menuItems.isEmpty {
                Text("เมนูที่หมด (ปิดขายให้เลย)").font(.kSubheadline.weight(.medium))
                ForEach(menuItems, id: \.0) { m in
                    Check(on: Binding(get: { picked.contains(m.0) }, set: { on in if on { picked.insert(m.0) } else { picked.remove(m.0) } }), text: m.1)
                }
            }
        }
    }
}

/// ยืนยันเงินเข้าไปแล้วแต่ภายหลังพบว่าไม่เข้า → แจ้งแอดมิน
struct ReportUnpaidSheet: View {
    let order: ShopOrder
    @EnvironmentObject private var store: ShopStore
    @State private var note = ""
    var body: some View {
        AskSheet(
            title: "แจ้งแอดมินว่าไม่ได้รับเงิน #\(order.code)?",
            message: "ใช้เมื่อยืนยันเงินเข้าไปแล้ว แต่ภายหลังพบว่าเงินไม่เข้าบัญชีร้าน ทีมงานจะติดต่อกลับ",
            ok: "แจ้งแอดมิน", danger: false,
            action: { await store.act(order, "not-paid", ["note": note]) }
        ) {
            Field(label: "รายละเอียด (ถ้ามี)", text: $note, multiline: true)
        }
    }
}

// MARK: - คิวหน้าร้าน

struct WalkinCard: View {
    let onNew: () -> Void
    @EnvironmentObject private var store: ShopStore
    @State private var cancel: Walkin?

    var body: some View {
        let active = store.walkins.filter { $0.status == "waiting" || $0.status == "ready" }
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("คิวลูกค้าหน้าร้าน").font(.kHeadline)
                Spacer()
                Button("+ ออกคิว", action: onNew).buttonStyle(SecondaryButtonStyle(full: false, height: 38))
            }
            if active.isEmpty { Text("ไม่มีคิวหน้าร้านที่รออยู่").hint() }
            ForEach(active) { w in
                Divider()
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Text("คิว \(queueLabel(w.queueNo))").font(.kHeadline)
                        Text(w.dineIn ? "กินที่ร้าน" : "กลับบ้าน").hint()
                        if w.status == "ready" { Pill(text: "เรียกแล้ว", tone: .ok) }
                    }
                    Text(w.items.map { "\($0.name) ×\($0.qty)" }.joined(separator: " · ") + ((w.note ?? "").isEmpty ? "" : " · \(w.note!)")).font(.kSubheadline)
                    HStack(spacing: 8) {
                        Button(w.status == "waiting" ? "เสร็จ · เรียกคิว" : "ลูกค้ารับแล้ว") { act(w, "advance") }.buttonStyle(PrimaryButtonStyle(height: 44))
                        Button("ยกเลิก") { cancel = w }.buttonStyle(SecondaryButtonStyle(full: false))
                    }
                }
            }
        }
        .card()
        .alert("ยกเลิกคิว \(cancel.map { queueLabel($0.queueNo) } ?? "")?", isPresented: Binding(get: { cancel != nil }, set: { if !$0 { cancel = nil } }), presenting: cancel) { w in
            Button("ยกเลิกคิว", role: .destructive) { act(w, "cancel") }
            Button("ไม่ยกเลิก", role: .cancel) {}
        }
    }

    private func act(_ w: Walkin, _ action: String) {
        Task {
            do {
                try await APIClient.shared.run("POST", "/shop/walkins/\(w.id)/\(action)")
                Haptic.success()
            } catch { Toast.show(error) }
            await store.loadOrders()
        }
    }
}

/// ออกเลขคิวให้ลูกค้าหน้าร้าน (คิวเดียวกับออนไลน์)
struct WalkinSheet: View {
    @EnvironmentObject private var store: ShopStore
    @Environment(\.dismiss) private var dismiss
    @StateObject private var menu = Loader<MenuResponse>("/shop/menu")
    @State private var picked: [String: Int] = [:]
    @State private var dineIn = false
    @State private var note = ""
    @State private var busy = false
    @State private var error: String?
    @State private var issued: Int?

    private var total: Int { (menu.data?.items ?? []).reduce(0) { $0 + $1.price * (picked[$1.id] ?? 0) } }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    if let issued { NoteBox(text: "ออกคิว \(queueLabel(issued)) แล้ว", tone: .ok) }
                    ErrorBanner(message: error ?? menu.error)
                    Segments(options: [(true, "กินที่ร้าน"), (false, "กลับบ้าน")], value: $dineIn)
                    if menu.data == nil, menu.error == nil { ProgressView().frame(maxWidth: .infinity, minHeight: 120) }
                    LazyVGrid(columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)], spacing: 8) {
                        ForEach(menu.data?.items ?? []) { m in cell(m) }
                    }
                    Field(label: "หมายเหตุ (ถ้ามี)", text: $note, placeholder: "เช่น ไม่เอาหนัง")
                    Text("ลูกค้าหน้าร้านจ่ายที่ร้านตามปกติ ระบบแค่ใส่เข้าคิวเดียวกับออนไลน์").hint()
                }
                .padding(16)
            }
            .background(Theme.bgSoft)
            .safeAreaInset(edge: .bottom) {
                Button(busy ? "กำลังออกคิว…" : "ออกเลขคิว · \(baht(total))") { issue() }
                    .buttonStyle(PrimaryButtonStyle())
                    .disabled(busy || total == 0)
                    .padding(16)
                    .background(.bar)
            }
            .navigationTitle("ออกคิวหน้าร้าน")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } } }
        }
        .task { await menu.load() }
    }

    private func cell(_ m: MenuItem) -> some View {
        let q = picked[m.id] ?? 0
        return HStack(spacing: 6) {
            Button { picked[m.id] = min(50, q + 1); Haptic.tap() } label: {
                VStack(alignment: .leading, spacing: 2) {
                    Text(m.name).font(.kSubheadline.weight(.semibold)).foregroundStyle(m.sellable ? Theme.ink : Theme.muted).lineLimit(2).multilineTextAlignment(.leading)
                    Text(m.sellable ? baht(m.price) : "หมด").hint()
                }
                .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("เพิ่ม \(m.name)")
            if q > 0 {
                Button { picked[m.id] = q - 1 } label: {
                    Text("\(q) −").font(.kSubheadline.bold()).foregroundStyle(.white).padding(.horizontal, 10).frame(minHeight: 34).background(Theme.brand, in: Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("ลด \(m.name) ตอนนี้ \(q)")
            }
        }
        .padding(10)
        .background(q > 0 ? Theme.brandTint : Theme.surface, in: RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(q > 0 ? Theme.brand : Theme.line))
        .disabled(!m.sellable)
    }

    private func issue() {
        busy = true
        error = nil
        Task {
            do {
                let items = picked.filter { $0.value > 0 }.map { ["id": $0.key, "qty": $0.value] as [String: Any] }
                let r: WalkinCreated = try await APIClient.shared.post("/shop/walkins", json: ["items": items, "dine_in": dineIn, "note": note])
                issued = r.walkin?.queueNo
                picked = [:]
                note = ""
                Haptic.success()
                await store.loadOrders()
            } catch { self.error = userMessage(error) }
            busy = false
        }
    }
}

// MARK: - ของหมดกดเร็ว

struct SoldOutCard: View {
    @State private var open = false
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Button { withAnimation(Motion.move) { open.toggle() } } label: {
                HStack {
                    Text("ของหมด · กดเร็ว").font(.kHeadline).foregroundStyle(Theme.ink)
                    Spacer()
                    Text(open ? "ซ่อน" : "เปิดดู").hint()
                }
                .frame(minHeight: 32)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            if open { SoldOutList() }
        }
        .card()
    }
}

/// กดเมนูหรือวัตถุดิบที่หมด ลูกค้าสั่งไม่ได้ทันที
struct SoldOutList: View {
    @StateObject private var menu = Loader<MenuResponse>("/shop/menu")
    @State private var working: Set<String> = []

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if menu.data == nil { LoadingOrError(error: menu.error) { await menu.load() } }
            if let r = menu.data {
                if let ings = r.ingredients, !ings.isEmpty {
                    Text("วัตถุดิบ (หมดแล้วเมนู/ตัวเลือกที่ผูกไว้หมดตาม)").hint()
                    FlowLayout {
                        ForEach(ings) { x in chip(x.id, x.name, x.available, "/shop/ingredients/\(x.id)") }
                    }
                    Text("เมนู").hint()
                }
                FlowLayout {
                    ForEach(r.items) { i in chip(i.id, i.name, i.available, "/shop/menu/items/\(i.id)") }
                }
                Text("แตะเมื่อหมด แตะอีกครั้งเพื่อเปิดขาย").hint()
            }
        }
        .task { await menu.load() }
    }

    private func chip(_ id: String, _ name: String, _ available: Bool, _ path: String) -> some View {
        Chip(title: available ? name : "\(name) · หมด", off: !available) {
            working.insert(id)
            Task {
                do {
                    try await APIClient.shared.run("PATCH", path, ["available": !available])
                    Haptic.success()
                } catch { Toast.show(error) }
                await menu.load()
                working.remove(id)
            }
        }
        .opacity(working.contains(id) ? 0.5 : 1)
        .disabled(working.contains(id))
        .accessibilityLabel(available ? "\(name) มีขาย แตะเมื่อหมด" : "\(name) หมด แตะเพื่อเปิดขาย")
    }
}

/// แท็บ "ของหมด" ของพนักงานหน้าร้าน/ครัว
struct SoldOutPage: View {
    var body: some View {
        Page(title: "ของหมด") {
            Text("กดเมนูหรือวัตถุดิบที่หมด ลูกค้าจะสั่งไม่ได้จนกว่าจะกดเปิดขายอีกครั้ง · แก้เมนูและราคาได้เฉพาะเจ้าของร้าน").hint()
            SoldOutList().card()
        }
    }
}
