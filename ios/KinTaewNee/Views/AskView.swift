import SwiftUI

/// ถามร้านก่อนสั่ง (ไม่ผูกออเดอร์): ร้านเห็นแค่ชื่อเล่น · เงียบ 3 วันลบเอง · ดึงซ้ำทุก 5 วินาที · คู่กับ AskPage.tsx
struct AskView: View {
    let shopId: String
    var shopName = ""
    @EnvironmentObject private var session: Session
    @Environment(\.screen) private var screen
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var data: AskResponse?
    @State private var text = ""
    @State private var busy = false
    @State private var error: String?
    @State private var sentCount = 0
    @State private var peerTyping = false
    @State private var heard: String?
    @State private var confirmBlock = false
    @State private var confirmDelete = false
    @Environment(\.dismiss) private var dismiss
    @State private var reporting = false
    @State private var reported = false
    @FocusState private var typing: Bool

    private static let quick = ["วันนี้เปิดถึงกี่โมง", "มีที่นั่งไหม", "รอนานไหม"]
    private var name: String { data?.shop.name ?? shopName }
    private var canSend: Bool { !busy && !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

    var body: some View {
        Group {
            if session.isLoggedIn { room } else { LoginRequiredView(title: "ยังไม่ได้เข้าสู่ระบบ", message: "เข้าสู่ระบบเพื่อถามร้าน") }
        }
        .background(Theme.bgSoft)
        .navigationTitle(name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbarRole(.editor)
        .toolbar {
            ToolbarItem(placement: .principal) {
                VStack(spacing: 0) {
                    Text(name).font(.kHeadline).lineLimit(1)
                    Text("ถามก่อนสั่ง" + (data.map { $0.shop.open ? " · ร้านเปิดอยู่" : " · ร้านปิดอยู่" } ?? "")).font(.kCaption).foregroundStyle(Theme.muted)
                }
            }
            if data != nil { ToolbarItem(placement: .topBarTrailing) { options } }
        }
        .modifier(DeleteChat(asking: $confirmDelete, path: "/shops/\(shopId)/ask", name: name) { dismiss() })
        .confirm("บล็อก\(name)?", isPresented: $confirmBlock) {
            Button("บล็อกร้านนี้", role: .destructive) { Task { await setBlocked(true) } }
        } message: { Text("ร้านนี้ส่งข้อความหาคุณไม่ได้ และจะไม่ขึ้นในหน้าแรก เลิกบล็อกได้ที่ บัญชี") }
        .confirm("แจ้งข้อความไม่เหมาะสม", isPresented: $reporting) {
            ForEach(Safety.reasons, id: \.self) { r in Button(r) { Task { await report(r) } } }
        } message: { Text("ทีมงานจะเห็นข้อความล่าสุดในห้องนี้ ร้านไม่รู้ว่าใครแจ้ง") }
        .alert("ส่งเรื่องแล้ว", isPresented: $reported) { Button("ตกลง") {} } message: { Text("ขอบคุณที่แจ้ง ผู้ดูแลจะตรวจข้อความนี้") }
        .liveRoom("/shops/\(shopId)/ask/ws", enabled: session.isLoggedIn, peerTyping: $peerTyping, draft: text) { await load() }
        .sensoryFeedback(.impact(weight: .light), trigger: sentCount)
        .sensoryFeedback(.error, trigger: error) { _, new in new != nil }
    }

    private var options: some View {
        Menu {
            if data?.messages.isEmpty == false {
                Button("แจ้งข้อความไม่เหมาะสม", systemImage: "exclamationmark.bubble") { reporting = true }
                Button("ลบแชท", systemImage: "trash", role: .destructive) { confirmDelete = true }
            }
            if data?.blocked == true {
                Button("เลิกบล็อกร้านนี้", systemImage: "hand.raised.slash") { Task { await setBlocked(false) } }
            } else {
                Button("บล็อกร้านนี้", systemImage: "hand.raised", role: .destructive) { confirmBlock = true }
            }
        } label: { Image(systemName: "ellipsis").foregroundStyle(Theme.ink) }
            .accessibilityLabel("ตัวเลือกแชท")
    }

    private var room: some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(spacing: 10) {
                    if let d = data {
                        if d.messages.isEmpty {
                            VStack(spacing: 14) {
                                Pinto(ink: Theme.brand, height: 64).accessibilityHidden(true)
                                Text("ถามอะไรร้านก็ได้ก่อนสั่ง\nร้านเห็นแค่ชื่อเล่น · แชทลบเองเมื่อเงียบ 3 วัน")
                                    .font(.kFootnote).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
                            }
                            .padding(.top, 48)
                        }
                        let marks = receiptMarks(d.messages, mine: \.mine) { d.peerSeenAt >= $0.createdAt }
                        ForEach(Array(d.messages.enumerated()), id: \.element.id) { i, m in
                            if i == 0 || dayText(d.messages[i - 1].createdAt) != dayText(m.createdAt) {
                                Text(dayText(m.createdAt)).font(.kCaption).foregroundStyle(Theme.muted)
                                    .padding(.horizontal, 12).padding(.vertical, 4).background(Theme.fill, in: Capsule())
                                    .frame(maxWidth: .infinity).padding(.vertical, 4)
                            }
                            let next = i + 1 < d.messages.count ? d.messages[i + 1] : nil
                            let joined = marks[m.id] == nil && next.map { sameGroup(m.mine, m.createdAt, $0.mine, $0.createdAt) } == true
                            SayBubble(text: m.body, mine: m.mine, meta: joined ? nil : (m.auto == true ? "ข้อความอัตโนมัติ · " : "") + timeText(m.createdAt), read: marks[m.id])
                                .padding(.bottom, joined ? -8 : 0)
                                .id(m.id)
                        }
                        if peerTyping { TypingBubble(name: name).id("typing") }
                    } else if error == nil {
                        ProgressView().padding(.top, 80)
                    }
                }
                .padding()
                .frame(maxWidth: 820)
                .frame(maxWidth: .infinity)
                .animation(reduceMotion ? nil : .spring(duration: 0.28), value: data?.messages.count)
            }
            .defaultScrollAnchor(data?.messages.isEmpty == false ? .bottom : .top)
            .scrollDismissesKeyboard(.interactively)
            .onChange(of: peerTyping) { _, on in if on { withAnimation { proxy.scrollTo("typing", anchor: .bottom) } } }
            .onChange(of: data?.messages.count) { _, _ in
                if let last = data?.messages.last { withAnimation { proxy.scrollTo(last.id, anchor: .bottom) } }
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if data != nil { composer } else { ErrorBanner(message: error).padding(error == nil ? 0 : 16) }
        }
    }

    private var composer: some View {
        VStack(spacing: 8) {
            ErrorBanner(message: error)
            if data?.blocked == true {
                Text("คุณบล็อกร้านนี้อยู่ เลิกบล็อกก่อนจึงจะคุยได้").font(.kFootnote).foregroundStyle(Theme.muted)
            } else {
                if data?.messages.isEmpty == true, text.isEmpty {
                    ScrollView(.horizontal) {
                        HStack(spacing: 8) {
                            ForEach(Self.quick, id: \.self) { q in Chip(title: q, on: false) { Task { await send(q) } } }
                        }
                    }
                    .scrollIndicators(.hidden)
                }
                HStack(spacing: 10) {
                    TextField("พิมพ์ข้อความ", text: $text, axis: .vertical)
                        .font(.kBody)
                        .lineLimit(1...4)
                        .padding(.horizontal, 16).padding(.vertical, 13)
                        .background(Theme.fill, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
                        .focused($typing)
                        .onChange(of: text) { _, v in if v.count > 500 { text = String(v.prefix(500)) } }
                    Button { Task { await send(text) } } label: {
                        Image(systemName: "arrow.up").font(.headline).frame(width: 48, height: 48).foregroundStyle(.white)
                            .background(canSend ? Theme.brand : Theme.muted.opacity(0.5), in: Circle())
                    }
                    .disabled(!canSend)
                    .accessibilityLabel("ส่งข้อความ")
                }
                .frame(maxWidth: 820)
            }
        }
        .padding()
        .background(.bar)
    }

    private func load() async {
        do {
            let r = try await APIClient.shared.get("/shops/\(shopId)/ask", as: AskResponse.self)
            let newest = r.messages.last { !$0.mine }?.id ?? ""
            if let heard, !newest.isEmpty, newest != heard { Sounds.shared.play(.chat) }
            heard = newest
            if data != r { data = r }
            error = nil
        } catch is CancellationError {
        } catch let e as URLError where e.code == .cancelled {
        } catch {
            if data == nil { self.error = error.localizedDescription }
        }
    }

    private func send(_ raw: String) async {
        let body = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !busy, !body.isEmpty else { return }
        busy = true
        defer { busy = false }
        do {
            let _: EmptyResponse = try await APIClient.shared.post("/shops/\(shopId)/ask", json: ["body": body])
            text = ""
            error = nil
            sentCount += 1
            await load()
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func setBlocked(_ on: Bool) async {
        do {
            if on { try await Safety.block(shopId: shopId) } else { try await Safety.unblock(shopId: shopId) }
            await load()
        } catch { self.error = error.localizedDescription }
    }

    private func report(_ reason: String) async {
        do {
            let _: EmptyResponse = try await APIClient.shared.post("/shops/\(shopId)/ask/report", json: ["reason": reason])
            reported = true
        } catch { self.error = error.localizedDescription }
    }
}

/// กรอบข้อความ: กว้างตามตัวหนังสือ (ความกว้างสูงสุดต้องอยู่นอกพื้นหลัง ไม่งั้นทุกกรอบกว้างเท่ากัน) · meta = nil คือข้อความกลางกลุ่ม
struct SayBubble: View {
    let text: String
    let mine: Bool
    let meta: String?
    var read: Bool?
    @Environment(\.screen) private var screen

    var body: some View {
        let shape = UnevenRoundedRectangle(
            topLeadingRadius: 18, bottomLeadingRadius: mine ? 18 : 4, bottomTrailingRadius: mine ? 4 : 18, topTrailingRadius: 18, style: .continuous
        )
        HStack(alignment: .bottom, spacing: 0) {
            if mine { Spacer(minLength: 56) }
            VStack(alignment: mine ? .trailing : .leading, spacing: 4) {
                Text(text)
                    .font(.kBody)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.horizontal, 14).padding(.vertical, 10)
                    .foregroundStyle(mine ? (screen.wide ? Theme.onInk : .white) : Theme.ink)
                    .background(mine ? (screen.wide ? Theme.ink : Theme.brand) : Theme.surface, in: shape)
                    .frame(maxWidth: 520, alignment: mine ? .trailing : .leading)
                if let meta {
                    HStack(spacing: 6) {
                        Text(meta).foregroundStyle(Theme.muted)
                        if let read { Receipt(read: read) }
                    }
                    .font(.kCaption)
                }
            }
            if !mine { Spacer(minLength: 56) }
        }
        .accessibilityElement(children: .combine)
        .contextMenu { Button("คัดลอก", systemImage: "doc.on.doc") { UIPasteboard.general.string = text } }
    }
}
