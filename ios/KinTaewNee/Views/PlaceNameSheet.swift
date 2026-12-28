import SwiftUI

/// แตะ "สั่งจาก" → ตั้งชื่อที่นี่ (บันทึกเป็นที่อยู่ส่ง) · ที่ที่เคยบันทึก แก้ชื่อเดิม ไม่สร้างซ้ำ · เหมือน PlaceSheet.tsx ในเว็บ
struct PlaceNameSheet: View {
    @ObservedObject var loc: LocationProvider
    @EnvironmentObject private var session: Session
    @Environment(\.dismiss) private var dismiss
    @State private var nick = ""
    @State private var place = ""
    @State private var note = ""
    @State private var pin: MapPoint?
    @State private var searches = 0
    @State private var busy = false
    @State private var error: String?
    @State private var showLogin = false

    var body: some View {
        NavigationStack {
            Form {
                if session.isLoggedIn {
                    Section {
                        PlaceFields(nick: $nick, place: $place, near: loc.nearNames)
                        TextField("ชั้น ห้อง หรือจุดสังเกต (ไม่บังคับ)", text: $note)
                    }
                    Section {
                        PinPicker(point: pin, height: 240, onLocate: { loc.request() }, onSearch: { searches += 1 }, onName: { n, _ in place = n }) { pin = $0 }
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
            .navigationTitle(loc.savedHere == nil ? "ที่นี่คือที่ไหน" : "แก้ที่นี่")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } }
                if session.isLoggedIn {
                    ToolbarItem(placement: .confirmationAction) {
                        Button(busy ? "กำลังบันทึก…" : "บันทึก") { Task { await save() } }
                            .disabled(busy || pin == nil || place.trimmingCharacters(in: .whitespaces).isEmpty)
                    }
                }
            }
            .onAppear {
                nick = loc.savedHere?.nick ?? ""
                place = loc.savedHere?.placeName ?? loc.nearNames.first ?? ""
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
        let body = SavedAddress.names(nick: nick, place: place).merging(["note": note, "lat": pin.lat, "lng": pin.lng]) { $1 }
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

/// ช่องชื่อของที่อยู่ที่บันทึก: ชื่อเรียกที่เห็นคนเดียว + ชื่อสถานที่ที่ร้านเห็น · เหมือน PlaceFields.tsx ในเว็บ
struct PlaceFields: View {
    @Binding var nick: String
    @Binding var place: String
    var near: [String] = []

    var body: some View {
        TextField("ชื่อเรียก คุณเห็นคนเดียว (ไม่บังคับ)", text: $nick)
        row(["บ้าน", "คอนโด", "หอ", "ห้อง", "ที่ทำงาน"], on: nick) { nick = nick == $0 ? "" : $0 }
        TextField("ชื่อสถานที่ ร้านเห็นตอนส่ง", text: $place)
        if near.contains(where: { $0 != place }) { row(near, on: place) { place = $0 } }
    }

    private func row(_ list: [String], on: String, pick: @escaping (String) -> Void) -> some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) { ForEach(list, id: \.self) { n in Chip(title: n, on: on == n) { pick(n) } } }.padding(.vertical, 1)
        }
    }
}
