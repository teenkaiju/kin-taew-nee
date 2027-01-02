/** ขอเพิ่มเมนูได้หลังจ่ายเงินแล้ว และก่อนออเดอร์จบ (ตรงกับเซิร์ฟเวอร์) */
export const EXTRA_OK = ["slip_review", "preparing", "ready", "delivering", "delivered", "served"];

/** สีป้ายสถานะออเดอร์ (ใช้ในแถบออเดอร์และรายการแชท) */
export function statusTone(status: string) {
  if (["cancelled", "rejected"].includes(status)) return "bad";
  if (["ready", "delivered", "served", "completed"].includes(status)) return "ok";
  if (status === "delivering") return "brand";
  return "warn";
}
