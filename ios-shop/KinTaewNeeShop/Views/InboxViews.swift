import SwiftUI

// แจ้งเตือนของร้าน (เว็บ: NotificationsPage.tsx · shared/shop-notes.ts)

/// หมวดที่ปิดเสียงไว้ จำในเครื่องให้เสียงแชทเงียบตาม
enum NotePrefs {
    private static let key = "ktn.shop.muted"
    static func remember(_ p: [String: Bool]) { UserDefaults.standard.set(p.filter { !$0.value }.map(\.key), forKey: key) }
    static func muted(_ category: String) -> Bool { (UserDefaults.standard.stringArray(forKey: key) ?? []).contains(category) }

    static let labels: [String: (String, String)] = [
        "order": ("ออเดอร์", "เปิดไว้เสมอ กันพลาดออเดอร์"),
        "money": ("การเงิน", "คืนเงิน ยอดโอนคืน Token"),
        "chat": ("แชท", "ลูกค้าและแอดมินทักมา"),
        "problem": ("ปัญหา", "ลูกค้าแจ้งปัญหา ข้อพิพาท"),
        "promote": ("โปรโมท", "แบนเนอร์ โค้ด ชวนร้านเพื่อน"),
        "shop": ("ร้าน", "รีวิว พนักงาน วันหยุด"),
    ]
    static func label(_ category: String) -> String { labels[category]?.0 ?? category }
}

/// สิ่งที่ต้องทำปักบน · แยกหมวด · เรื่องเดียวกันยุบแถว · ตั้งการเด้งรายหมวด
struct NotificationsPage: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var store: ShopStore
    @EnvironmentObject private var router: Router
    @StateObject private var inbox = Loader<ShopInbox>("/shop/inbox?lang=th")
    @State private var category = "all"
    @State private var setup = false
    /// จุด "ใหม่" ยังอยู่ระหว่างเปิดหน้านี้ แม้เซิร์ฟเวอร์นับว่าอ่านแล้ว
    @State private var fresh: Set<String> = []

    private struct Row: Identifiable {
        let note: ShopInbox.Note
        var count: Int
        var unread: Bool
        var id: String { note.thread }
    }

    private func rows(_ notes: [ShopInbox.Note], _ category: String) -> [Row] {
        var out: [Row] = []
        var at: [String: Int] = [:]
        for n in notes where category == "all" || n.category == category {
            let new = !n.read || fresh.contains(n.id)
            if let i = at[n.thread] {
                out[i].count += 1
                if new { out[i].unread = true }
            } else {
                at[n.thread] = out.count
                out.append(Row(note: n, count: 1, unread: new))
            }
        }
        return out
    }

    var body: some View {
        Page(title: "แจ้งเตือนของร้าน", form: true, refresh: { await open() }) {
            if let d = inbox.data {
                if !d.todo.isEmpty { todo(d.todo) }
                HStack(alignment: .top) {
                    FlowLayout {
                        ForEach(["all"] + d.categories.filter { c in d.notes.contains { $0.category == c } }, id: \.self) { c in
                            let new = rows(d.notes, c).filter(\.unread).count
                            Chip(title: (c == "all" ? "ทั้งหมด" : NotePrefs.label(c)) + (new > 0 ? " \(new)" : ""), on: category == c) { category = c }
                        }
                    }
                    Button { setup = true } label: { Image(systemName: "slider.horizontal.3").font(.system(size: 17, weight: .medium)).foregroundStyle(Theme.ink).frame(width: 44, height: 44).background(Theme.surface, in: Circle()) }
                        .accessibilityLabel("ตั้งค่าการเด้งเตือน")
                }
                let list = rows(d.notes, category)
                if list.isEmpty { EmptyNote(text: "ยังไม่มีแจ้งเตือน") } else {
                    VStack(spacing: 0) {
                        ForEach(list) { r in
                            row(r)
                            if r.id != list.last?.id { Divider() }
                        }
                    }
                    .card()
                }
                Text("เก็บไว้ \(d.days) วัน · แชท 7 วัน").hint().frame(maxWidth: .infinity)
            } else {
                LoadingOrError(error: inbox.error) { await inbox.load() }
            }
        }
        .task { await open() }
        // มีเรื่องใหม่เข้ามาระหว่างเปิดหน้านี้ค้างไว้
        .onChange(of: store.alertsUnread) { old, new in if (new ?? 0) > (old ?? 0) { Task { await open() } } }
        .sheet(isPresented: $setup) { InboxSetup(inbox: inbox).solidSheet().presentationDetents([.medium, .large]) }
    }

    private func todo(_ items: [ShopInbox.Todo]) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("ต้องทำ").font(.kSubheadline.weight(.bold)).accessibilityAddTraits(.isHeader)
            ForEach(items) { t in
                HStack {
                    Text(t.title).font(.kBody.weight(.semibold))
                    Spacer()
                    Button { router.open(url: t.url) } label: {
                        Text(t.action).font(.kSubheadline.weight(.semibold)).foregroundStyle(.white).padding(.horizontal, 18).frame(minHeight: 44).background(Theme.brand, in: Capsule())
                    }
                    .buttonStyle(.plain)
                }
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.brandTint, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }

    private func row(_ r: Row) -> some View {
        let n = r.note
        return Button { router.open(url: n.url) } label: {
            HStack(alignment: .top, spacing: 10) {
                Circle().fill(r.unread ? Theme.brand : Color.clear).frame(width: 8, height: 8).padding(.top, 7)
                VStack(alignment: .leading, spacing: 3) {
                    HStack(spacing: 6) {
                        Text(n.title).font(.kBody.weight(r.unread ? .semibold : .regular)).foregroundStyle(Theme.ink)
                        if r.count > 1 { Text("\(r.count) เรื่อง").font(.kFootnote.weight(.semibold)).foregroundStyle(Theme.brandDark).fixedSize() }
                    }
                    if let b = n.body, !b.isEmpty { Text(b).font(.kSubheadline).foregroundStyle(Theme.muted) }
                    Text(BKK.isToday(n.createdAt) ? BKK.time(n.createdAt) : BKK.dayTime(n.createdAt)).font(.kCaption).foregroundStyle(Theme.muted)
                }
                .multilineTextAlignment(.leading)
                Spacer(minLength: 0)
            }
            .padding(.vertical, 12)
            .contentShape(Rectangle())
        }
        .buttonStyle(RowButtonStyle())
        .accessibilityHint(r.unread ? "ยังไม่อ่าน" : "")
    }

    /// เปิดดูแล้ว = อ่านแล้วทั้งหมด
    private func open() async {
        await inbox.load()
        guard let d = inbox.data else { return }
        NotePrefs.remember(d.prefs)
        let new = d.notes.filter { !$0.read }.map(\.id)
        guard !new.isEmpty else { return }
        fresh.formUnion(new)
        try? await APIClient.shared.run("POST", "/notifications/read")
        store.alertsUnread = 0
        await session.refreshUnread()
    }
}

/// สวิตช์เด้งรายหมวด · ออเดอร์ปิดไม่ได้
private struct InboxSetup: View {
    @ObservedObject var inbox: Loader<ShopInbox>
    @Environment(\.dismiss) private var dismiss
    @State private var prefs: [String: Bool] = [:]

    var body: some View {
        NavigationStack {
            Page(title: "เด้งเตือนเรื่องไหนบ้าง", form: true) {
                Text("ปิดแล้วไม่เด้งและไม่มีเสียง ยังดูย้อนหลังได้ในหน้านี้").hint()
                VStack(spacing: 12) {
                    ForEach(inbox.data?.categories ?? [], id: \.self) { k in
                        SwitchRow(title: NotePrefs.label(k), sub: NotePrefs.labels[k]?.1, on: Binding(get: { prefs[k] ?? inbox.data?.prefs[k] ?? true }, set: { save(k, $0) }))
                            .disabled(k == "order")
                    }
                }
                .card()
            }
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } } }
        }
    }

    private func save(_ k: String, _ on: Bool) {
        prefs[k] = on
        Task {
            do {
                let r: InboxPrefs = try await APIClient.shared.call("PUT", "/shop/inbox/prefs", [k: on])
                prefs = r.prefs
                NotePrefs.remember(r.prefs)
            } catch {
                prefs[k] = !on
                Toast.show(error)
            }
        }
    }
}
