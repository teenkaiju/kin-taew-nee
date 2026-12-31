/**
 * ใบเสร็จของลูกค้า (เจ้าของสั่ง 30 ธ.ค. 2569 · Issue #217): ยอดต้องตรงกับเงินที่จ่ายจริง
 * มีใบเสร็จเมื่อร้านรับว่าเงินเข้าแล้ว · ส่วนเพิ่มในแชทนับเฉพาะที่ร้านยืนยันแล้ว
 * ออเดอร์ที่ยกเลิก: เงินที่เข้าจริงดูจากยอดที่ร้านต้องคืน (services/refund-due.ts)
 */
export type Receipt = {
  /** paid จ่ายแล้ว · free ไม่มีอะไรต้องจ่าย · refunding รอเงินคืน · refunded คืนแล้ว */
  state: "paid" | "free" | "refunding" | "refunded";
  /** เงินที่จ่ายจริง = ออเดอร์ + ส่วนเพิ่ม (สตางค์) */
  paid: number;
  /** ค่าออเดอร์ (ไม่รวมส่วนเพิ่ม) ที่เข้าร้านจริง · 0 = ร้านไม่พบเงินออเดอร์ มีแค่ส่วนเพิ่ม */
  order_paid: number;
  extras: { name: string; qty: number; price: number }[];
  extras_paid: number;
  paid_at: number;
  refund_amount: number | null;
  refunded_at: number | null;
  cancelled_by: "shop" | "customer" | null;
  reason: string | null;
};
