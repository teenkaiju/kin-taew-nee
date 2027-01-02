import SwiftUI

/// สวิตช์ใหญ่ให้พนักงานเปิด/ปิดรับงานเอง (เว็บ: DutySwitch.tsx)
struct DutyCard: View {
    @EnvironmentObject private var store: ShopStore
    /// ค่าที่เพิ่งกดและกำลังบันทึก · สวิตช์ต้องอยู่ตามที่นิ้วกดทันที
    /// ถ้ารอค่าจากหลังบ้านก่อน สวิตช์กับข้อความจะไม่ตรงกันชั่วครู่ กดครั้งต่อไปแล้วส่งค่าเดิมซ้ำ (เหมือนกดไม่ติด)
    @State private var saving: Bool?

    var body: some View {
        let on = saving ?? store.onDuty, rider = store.role == .delivery
        HStack(spacing: 14) {
            Circle().fill(on ? Theme.ok : Theme.muted).frame(width: 12, height: 12)
            VStack(alignment: .leading, spacing: 1) {
                Text(rider ? (on ? "เปิดรับงานอยู่" : "ปิดรับงานอยู่") : (on ? "เข้างานอยู่" : "เลิกงานแล้ว")).font(.b(18, .bold))
                Text(rider ? (on ? "ร้านมอบงานใหม่ให้คุณได้" : "ร้านมอบงานใหม่ไม่ได้ งานที่รับไว้ยังต้องส่งให้จบ") : (on ? "ออเดอร์ใหม่จะเด้งเตือน" : "ออเดอร์ใหม่จะไม่เด้งเตือน"))
                    .font(.b(14)).foregroundStyle(Theme.muted).fixedSize(horizontal: false, vertical: true)
            }
            .accessibilityElement(children: .combine)
            Spacer(minLength: 6)
            Toggle(rider ? "รับงานส่ง" : "เข้างาน", isOn: Binding(get: { on }, set: { v in
                guard saving == nil else { return }
                saving = v
                Task {
                    await store.setDuty(v)
                    saving = nil // บันทึกไม่สำเร็จ = กลับเป็นค่าเดิม
                }
            }))
            .labelsHidden()
            .tint(Theme.ok)
            .disabled(saving != nil)
        }
        .foregroundStyle(Theme.ink)
        .padding(16)
        .frame(maxWidth: .infinity, minHeight: 76, alignment: .leading)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }
}

/// จุดบอกว่าพนักงานออนไลน์อยู่ไหม
struct OnlineDot: View {
    let on: Bool
    var body: some View {
        Circle().fill(on ? Theme.ok : Color(hex: 0x8E8E93)).frame(width: 13, height: 13).overlay(Circle().stroke(Theme.surface, lineWidth: 2)).accessibilityHidden(true)
    }
}

extension StaffResponse.Person {
    /// "ออนไลน์ งานค้าง 2" · "ปิดรับงาน"
    var status: String {
        let jobs = role == "delivery" && (activeJobs ?? 0) > 0 ? " งานค้าง \(activeJobs ?? 0)" : ""
        return (online ? "ออนไลน์" : role == "delivery" ? "ปิดรับงาน" : "เลิกงานแล้ว") + jobs
    }
}

extension StaffResponse {
    /// ร้านรับออเดอร์ส่ง แต่คนส่งปิดรับงานหมด
    func noRider(_ shop: MyShop?) -> Bool {
        let riders = staff.filter { $0.role == "delivery" }
        return shop?.acceptDelivery == true && !riders.isEmpty && !riders.contains(where: \.online)
    }

    static let noRiderText = "ตอนนี้ไม่มีคนส่งออนไลน์ มอบงานให้ใครไม่ได้ ส่งเองหรือพักร้านส่งจากหน้าออเดอร์"
}
