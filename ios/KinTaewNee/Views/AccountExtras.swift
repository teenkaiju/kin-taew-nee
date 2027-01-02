import SwiftUI

/// บัญชีรับเงินคืนที่บันทึกไว้ (แสดงแบบปิดบางส่วน) · ลบได้
struct SavedRefundAccountSection: View {
    @Binding var saved: SavedRefundAccount?
    @State private var ask = false
    @State private var error: String?

    var body: some View {
        Group {
            if let s = saved {
                Section {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(s.channel == "promptpay" ? "พร้อมเพย์ \(s.accountHint ?? "")" : "\(s.bank ?? "") \(s.accountHint ?? "")")
                        Text(s.accountName).font(.kFootnote).foregroundStyle(Theme.muted)
                    }
                    Button("ลบบัญชีรับเงินคืน", role: .destructive) { ask = true }
                    if let error { ErrorBanner(message: error) }
                } header: {
                    Text("บัญชีรับเงินคืน")
                } footer: {
                    Text("ใช้ตอนร้านต้องโอนเงินคืน กรอกครั้งเดียวไม่ต้องกรอกใหม่")
                }
                .confirm("ลบบัญชีรับเงินคืน?", isPresented: $ask) {
                    Button("ลบ", role: .destructive) {
                        Task {
                            do { try await APIClient.shared.delete("/account/refund-account"); saved = nil } catch { self.error = error.localizedDescription }
                        }
                    }
                } message: { Text("ครั้งหน้าที่ต้องรับเงินคืนจะต้องกรอกใหม่") }
            }
        }
    }
}
