import SwiftUI

/// แถวในหน้ารวมแชท: ออเดอร์และคนที่ถามก่อนสั่งปนกัน ล่าสุดอยู่บน เหมือนแอปแชททั่วไป
enum ChatEntry: Identifiable, Hashable {
    case order(ShopOrder), ask(ShopAskRow)
    var id: String {
        switch self {
        case .order(let o): o.id
        case .ask(let a): "ask-" + a.id
        }
    }
    var at: Int {
        switch self {
        case .order(let o): o.lastChatAt
        case .ask(let a): a.last?.at ?? a.createdAt
        }
    }
    var needsReply: Bool {
        switch self {
        case .order(let o): o.needsReply
        case .ask(let a): a.unread > 0 || a.awaiting != nil
        }
    }
    var route: Route {
        switch self {
        case .order(let o): .chat(o.id)
        case .ask(let a): .ask(a.id)
        }
    }
}

/// ตอบลูกค้าที่ถามก่อนสั่ง: เห็นแค่ชื่อเล่น ไม่มีเบอร์และที่อยู่ · เงียบ 3 วันลบเอง · ดึงซ้ำทุก 5 วินาที · คู่กับ AskRoom.tsx
struct AskRoom: View {
    let id: String
    @EnvironmentObject private var store: ShopStore
    @Environment(\.screen) private var screen
    @Environment(\.dismiss) private var dismiss
    @State private var data: AskResponse?
    @State private var text = ""
    @State private var busy = false
    @State private var peerTyping = false
    @State private var error: String?

    private var name: String { data?.customerName ?? store.asks.first { $0.id == id }?.customerName ?? "ลูกค้า" }
    private var canSend: Bool { !busy && !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(spacing: 10) {
                    Text("ถามก่อนสั่ง · ยังไม่มีออเดอร์ · ลบเองเมื่อเงียบ 3 วัน").font(.b(13, .semibold)).foregroundStyle(Theme.muted)
                        .padding(.horizontal, 14).frame(minHeight: 32).background(Theme.segs, in: Capsule())
                    if let d = data {
                        let marks = receiptMarks(d.messages, mine: \.mine) { d.peerSeenAt >= $0.createdAt }
                        ForEach(Array(d.messages.enumerated()), id: \.element.id) { i, m in
                            if i == 0 || BKK.text(d.messages[i - 1].createdAt, "yyyyMMdd") != BKK.text(m.createdAt, "yyyyMMdd") {
                                Text(BKK.isToday(m.createdAt) ? "วันนี้" : BKK.day(m.createdAt)).font(.kCaption).foregroundStyle(Theme.muted)
                                    .padding(.horizontal, 12).padding(.vertical, 4).background(Theme.fill, in: Capsule())
                            }
                            let next = i + 1 < d.messages.count ? d.messages[i + 1] : nil
                            let joined = marks[m.id] == nil && next.map { sameGroup(m.mine, m.createdAt, $0.mine, $0.createdAt) } == true
                            say(m, joined: joined, read: marks[m.id]).padding(.bottom, joined ? -8 : 0)
                        }
                        if peerTyping { TypingBubble(name: name) }
                    } else {
                        LoadingOrError(error: error) { await load() }
                    }
                    Color.clear.frame(height: 1).id("end")
                }
                .padding(16)
                .frame(maxWidth: 720)
                .frame(maxWidth: .infinity)
            }
            .defaultScrollAnchor(.bottom)
            .scrollDismissesKeyboard(.interactively)
            .onChange(of: peerTyping) { _, on in if on { withAnimation(Motion.move) { proxy.scrollTo("end", anchor: .bottom) } } }
            .onChange(of: data?.messages.count) { old, _ in
                if old == nil { DispatchQueue.main.async { proxy.scrollTo("end", anchor: .bottom) } }
                else { withAnimation(Motion.move) { proxy.scrollTo("end", anchor: .bottom) } }
            }
        }
        .background(Theme.bgSoft)
        .safeAreaInset(edge: .bottom, spacing: 0) { if let d = data { composer(blocked: d.blocked) } }
        .navigationTitle(name)
        .navigationBarTitleDisplayMode(.inline)
        .modifier(PhoneRoomBar(on: !screen.wide, title: name, sub: "ถามก่อนสั่ง", tel: nil))
        .toolbar(.hidden, for: .tabBar)
        .toolbar {
            if data?.blocked == false {
                ToolbarItem(placement: .topBarTrailing) {
                    CustomerFlag(path: "/shop/asks/\(id)", report: "report", block: "block", name: name, owner: store.isOwner, chat: "/shop/asks/\(id)", deleted: { Task { await store.loadOrders() }; dismiss() }) { Task { await load() } }
                }
            }
        }
        .liveRoom("/shop/asks/\(id)/ws", peerTyping: $peerTyping, draft: text) { await load() }
    }

    private func say(_ m: AskMessage, joined: Bool, read: Bool?) -> some View {
        let shape = UnevenRoundedRectangle(topLeadingRadius: 20, bottomLeadingRadius: m.mine ? 20 : 6, bottomTrailingRadius: m.mine ? 6 : 20, topTrailingRadius: 20, style: .continuous)
        return HStack(alignment: .bottom, spacing: 0) {
            if m.mine { Spacer(minLength: 56) }
            VStack(alignment: m.mine ? .trailing : .leading, spacing: 4) {
                Text(m.body).font(.b(16)).fixedSize(horizontal: false, vertical: true)
                    .padding(.horizontal, 14).padding(.vertical, 9)
                    .foregroundStyle(m.mine ? .white : Theme.ink)
                    .background(m.mine ? (screen.wide ? Theme.shop : Theme.brand) : Theme.surface, in: shape)
                if !joined {
                    HStack(spacing: 6) {
                        Text((m.auto == true ? "ข้อความอัตโนมัติ · " : "") + BKK.time(m.createdAt)).foregroundStyle(Theme.muted)
                        if let read { Receipt(read: read) }
                    }
                    .font(.kCaption2)
                }
            }
            if !m.mine { Spacer(minLength: 56) }
        }
        .accessibilityElement(children: .combine)
        .contextMenu { Button("คัดลอก", systemImage: "doc.on.doc") { UIPasteboard.general.string = m.body } }
    }

    private func composer(blocked: Bool) -> some View {
        VStack(spacing: 8) {
            if let error { Text(error).font(.kFootnote).foregroundStyle(Theme.bad) }
            if blocked {
                Text("บล็อกลูกค้าคนนี้อยู่ จึงคุยต่อไม่ได้").hint().frame(maxWidth: .infinity)
            } else {
                HStack(alignment: .bottom, spacing: 8) {
                    TextField("พิมพ์ข้อความถึงลูกค้า", text: $text, axis: .vertical).font(.kBody).lineLimit(1...4)
                        .padding(.horizontal, 14).padding(.vertical, 11).background(Theme.fill, in: RoundedRectangle(cornerRadius: 22))
                        .onChange(of: text) { _, v in if v.count > 500 { text = String(v.prefix(500)) } }
                    Button { Task { await send() } } label: {
                        Image(systemName: "arrow.up").font(.headline).frame(width: 46, height: 46).foregroundStyle(.white)
                            .background(canSend ? Theme.brand : Theme.muted.opacity(0.5), in: Circle())
                    }
                    .buttonStyle(RowButtonStyle())
                    .disabled(!canSend)
                    .accessibilityLabel("ส่งข้อความ")
                }
            }
        }
        .padding(12)
        .frame(maxWidth: 720)
        .frame(maxWidth: .infinity)
        .background(Theme.surface)
    }

    private func load() async {
        do {
            let r: AskResponse = try await APIClient.shared.get("/shop/asks/\(id)")
            if data != r { data = r }
            store.askRead(id)
            error = nil
        } catch {
            if data == nil, let m = userMessage(error) { self.error = m }
        }
    }

    private func send() async {
        let body = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard canSend else { return }
        busy = true
        defer { busy = false }
        do {
            try await APIClient.shared.run("POST", "/shop/asks/\(id)/messages", ["body": body])
            text = ""
            error = nil
            Haptic.success()
            await load()
        } catch {
            Haptic.error()
            self.error = userMessage(error) ?? "ส่งไม่สำเร็จ ลองอีกครั้ง"
        }
    }
}
