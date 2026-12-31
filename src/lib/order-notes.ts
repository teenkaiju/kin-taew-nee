/** หมายเหตุที่ร้านใส่ในออเดอร์จากแชท (#213) · แสดงต่อจากหมายเหตุที่ลูกค้าเขียนตอนสั่ง */
export type ShopNote = { id: string; body: string };
type Noted = { note?: string | null; shop_notes?: ShopNote[] };

/** หมายเหตุทั้งหมดของรายการ หรือของทั้งออเดอร์ เป็นบรรทัดเดียว · ว่าง = ไม่มี */
export const noteText = (x: Noted) => [x.note, ...(x.shop_notes ?? []).map((n) => n.body)].filter(Boolean).join(" · ");
