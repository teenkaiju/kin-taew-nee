import SwiftUI

/// แตะ "สั่งจาก" → ตั้งชื่อที่นี่ (บันทึกเป็นที่อยู่ส่ง) · ที่ที่เคยบันทึก แก้ชื่อเดิม ไม่สร้างซ้ำ · เหมือน PlaceSheet.tsx ในเว็บ
struct PlaceNameSheet: View {
    @ObservedObject var loc: LocationProvider
    @EnvironmentObject private var session: Session
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var note = ""
    @State private var pin: MapPoint?
    @State private var searches = 0
    @State private var busy = false
    @State private var error: String?
    @State private var showLogin = false

    private var choices: [String] {
        var out: [String] = []
        for n in loc.nearNames + ["หอ", "บ้าน", "ที่ทำงาน"] where n != name.trimmingCharacters(in: .whitespaces) && !out.contains(n) { out.append(n) }
        return out
    }

    var body: some View {
        NavigationStack {
            Form {
                if session.isLoggedIn {
                    Section {
                        TextField("ชื่อที่นี่ เช่น หอ 3 ห้อง 512", text: $name)
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) { ForEach(choices, id: \.self) { n in Chip(title: n, on: false) { name = n } } }.padding(.vertical, 1)
                        }
                        TextField("ชั้น ห้อง หรือจุดสังเกต (ไม่บังคับ)", text: $note)
                    }
                    Section {
                        PinPicker(point: pin, height: 240, onLocate: { loc.request() }, onSearch: { searches += 1 }, onName: { n, _ in name = n }) { pin = $0 }
                            .id(PinPicker.row)
                            .listRowSeparator(.hidden)
                        pinStatus(set: pin != nil)
                        if let e = loc.error { Text(e).font(.kFootnote).foregroundStyle(Theme.bad) }
                    }
                    if let error { ErrorBanner(message: error) }
                } else {
                    Section {
                        Text("เข้าสู่ระบบเพื่อตั้งชื่อและบันทึกที่นี่ไว้สั่งครั้งหน้า").foregroundStyle(Theme.muted)
                        Button("เข้าสู่ระบบ") { showLogin = true }
                        Button("หาตำแหน่งใหม่") { loc.request(); dismiss() }
                    }
                }
            }
            .showsPicker(on: searches)
            .navigationTitle(loc.savedHere == nil ? "ที่นี่คือที่ไหน" : "แก้ชื่อที่นี่")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } }
                if session.isLoggedIn {
                    ToolbarItem(placement: .confirmationAction) {
                        Button(busy ? "กำลังบันทึก…" : "บันทึก") { Task { await save() } }
                            .disabled(busy || pin == nil || name.trimmingCharacters(in: .whitespaces).isEmpty)
                    }
                }
            }
            .onAppear {
                name = loc.savedHere?.label ?? loc.nearNames.first ?? ""
                note = loc.savedHere?.note ?? ""
                if let a = loc.savedHere {
                    pin = MapPoint(lat: a.lat, lng: a.lng)
                } else if let l = loc.location {
                    pin = MapPoint(lat: l.coordinate.latitude, lng: l.coordinate.longitude)
                }
            }
            .onChange(of: loc.location) { _, l in
                if let l { pin = MapPoint(lat: l.coordinate.latitude, lng: l.coordinate.longitude) }
            }
        }
        .solidSheet()
        .sheet(isPresented: $showLogin) { LoginView() }
    }

    private func save() async {
        guard let pin else { return }
        busy = true
        defer { busy = false }
        let body: [String: Any?] = ["label": name.trimmingCharacters(in: .whitespaces), "note": note, "lat": pin.lat, "lng": pin.lng]
        do {
            if let a = loc.savedHere {
                try await APIClient.shared.send("/account/addresses/\(a.id)", method: "PATCH", json: body)
            } else {
                try await APIClient.shared.send("/account/addresses", method: "POST", json: body)
            }
            await loc.refreshSpot()
            dismiss()
        } catch {
            self.error = error.localizedDescription
        }
    }
}
