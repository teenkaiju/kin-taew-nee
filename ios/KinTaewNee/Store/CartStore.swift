import Foundation

/// 1 รายการในตะกร้า (เมนู + ตัวเลือก + หมายเหตุ) · ราคาเป็นราคาโดยประมาณ ราคาจริงมาจาก POST /quote
struct CartLine: Codable, Identifiable, Hashable {
    var id: String { key }
    let key: String
    let itemId: String
    let name: String
    /// ราคาเมนู + ตัวเลือก (สตางค์)
    let unitPrice: Int
    /// ["groupId:choiceId", ...]
    let choices: [String]
    let choiceText: String
    let note: String
    var qty: Int

    /// เหมือน lineKey ของเว็บ: เมนูเดียวกัน ตัวเลือกเดียวกัน หมายเหตุเดียวกัน = รวมเป็นแถวเดียว
    static func makeKey(itemId: String, choices: [String], note: String) -> String {
        let n = note.trimmingCharacters(in: .whitespacesAndNewlines)
        if choices.isEmpty && n.isEmpty { return itemId }
        return "\(itemId)#\(choices.sorted().joined(separator: ","))#\(n)"
    }
}

/// ตะกร้าแยกตามร้าน เก็บในเครื่อง (UserDefaults) เหมือน localStorage ของเว็บ
@MainActor
final class CartStore: ObservableObject {
    @Published private var carts: [String: [CartLine]] = [:]
    private let defaults = UserDefaults.standard
    private let storageKey = "ktn.carts"

    init() {
        if let data = defaults.data(forKey: storageKey), let saved = try? JSONDecoder().decode([String: [CartLine]].self, from: data) {
            carts = saved
        }
    }

    func lines(_ shopId: String) -> [CartLine] { carts[shopId] ?? [] }
    func count(_ shopId: String) -> Int { lines(shopId).reduce(0) { $0 + $1.qty } }
    func total(_ shopId: String) -> Int { lines(shopId).reduce(0) { $0 + $1.qty * $1.unitPrice } }
    func qty(of itemId: String, in shopId: String) -> Int { lines(shopId).filter { $0.itemId == itemId }.reduce(0) { $0 + $1.qty } }

    func add(shopId: String, item: MenuItem, choices: [String] = [], note: String = "", qty: Int = 1) {
        var list = lines(shopId)
        let key = CartLine.makeKey(itemId: item.id, choices: choices, note: note)
        if let i = list.firstIndex(where: { $0.key == key }) {
            list[i].qty = min(50, list[i].qty + qty)
        } else {
            let picked = (item.options ?? []).flatMap { g in g.choices.filter { choices.contains("\(g.id):\($0.id)") } }
            list.append(CartLine(
                key: key, itemId: item.id, name: item.name,
                unitPrice: item.price + picked.reduce(0) { $0 + $1.price },
                choices: choices, choiceText: picked.map(\.name).joined(separator: ", "),
                note: note.trimmingCharacters(in: .whitespacesAndNewlines), qty: qty
            ))
        }
        set(shopId, list)
    }

    /// สั่งซ้ำ: ใส่เมนูเดิมพร้อมตัวเลือกเดิม (ราคาคิดใหม่ตอน /quote)
    func addLine(shopId: String, itemId: String, name: String, unitPrice: Int, choices: [String], choiceText: String, note: String, qty: Int) {
        var list = lines(shopId)
        let key = CartLine.makeKey(itemId: itemId, choices: choices, note: note)
        if let i = list.firstIndex(where: { $0.key == key }) {
            list[i].qty = min(50, list[i].qty + qty)
        } else {
            list.append(CartLine(key: key, itemId: itemId, name: name, unitPrice: unitPrice, choices: choices, choiceText: choiceText,
                                 note: note.trimmingCharacters(in: .whitespacesAndNewlines), qty: min(50, qty)))
        }
        set(shopId, list)
    }

    /// ลดเมนูธรรมดา (ไม่มีตัวเลือก) ทีละ 1
    func removeOne(shopId: String, itemId: String) {
        var list = lines(shopId)
        guard let i = list.lastIndex(where: { $0.itemId == itemId }) else { return }
        list[i].qty -= 1
        set(shopId, list)
    }

    func setQty(shopId: String, key: String, qty: Int) {
        var list = lines(shopId)
        guard let i = list.firstIndex(where: { $0.key == key }) else { return }
        list[i].qty = max(0, min(50, qty))
        set(shopId, list)
    }

    /// ปรับหลายแถวพร้อมกัน (กล่อง "มีในตะกร้าแล้ว") · 0 = เอาออก
    func setQtys(shopId: String, _ next: [String: Int]) {
        set(shopId, lines(shopId).map { l in
            var l = l
            if let n = next[l.key] { l.qty = max(0, min(50, n)) }
            return l
        })
    }

    /// โค้ดที่กด "ใช้" จากหน้าร้าน รอใส่ให้ในตะกร้า (จำเฉพาะตอนเปิดแอปอยู่)
    @Published private var codes: [String: String] = [:]
    func code(_ shopId: String) -> String? { codes[shopId] }
    func useCode(_ shopId: String, _ code: String?) { if codes[shopId] != code { codes[shopId] = code } }

    func clear(_ shopId: String) { set(shopId, []); useCode(shopId, nil) }

    /// รายการที่ส่งให้ /quote และ /orders
    func payload(_ shopId: String) -> [[String: Any]] {
        lines(shopId).map { l in
            var d: [String: Any] = ["id": l.itemId, "qty": l.qty, "choices": l.choices]
            if !l.note.isEmpty { d["note"] = l.note }
            return d
        }
    }

    private func set(_ shopId: String, _ list: [CartLine]) {
        let clean = list.filter { $0.qty > 0 }
        if !clean.isEmpty && lines(shopId).isEmpty { Funnel.track("add_cart") }
        carts[shopId] = clean.isEmpty ? nil : clean
        if let data = try? JSONEncoder().encode(carts) { defaults.set(data, forKey: storageKey) }
    }
}
