/**
 * ข้อความด่วนในแชทออเดอร์ตามสถานะ (#215) · ชุดเดียวของทุกแอป: เซิร์ฟเวอร์เลือกให้แล้วส่งไปในช่อง quick_now
 * ห้องถามก่อนสั่งและห้องทีมงานไม่มีออเดอร์ จึงไม่ใช้ชุดนี้
 */
export type QuickWho = "customer" | "shop" | "courier";
type Stage = "unpaid" | "waiting" | "cooking" | "ready" | "out" | "arrived" | "served" | "done";
type Lines = { customer: string[]; shop: string[]; courier?: string[] };

const ASKING = ["ขอไม่ใส่ผักชี", "ขอช้อนส้อม", "ขอแก้ออเดอร์"];
const LINES: Record<Stage, Lines> = {
  // ยังไม่จ่าย: ร้านยังไม่มีเงินให้เช็กและยังไม่ได้รับออเดอร์
  unpaid: { customer: ASKING, shop: ["รอสักครู่นะ"] },
  waiting: { customer: ASKING, shop: ["รอเช็กเงินแป๊บนะ", "รับออเดอร์แล้ว"], courier: ["รอสักครู่นะ"] },
  cooking: { customer: ["อีกกี่คิว", "ขอเพิ่มเมนูได้ไหม"], shop: ["กำลังทำให้อยู่", "ใกล้เสร็จแล้ว", "คิวเยอะ ขอเวลาอีกนิดนะ"], courier: ["รอรับของที่ร้านอยู่"] },
  ready: { customer: ["กำลังไป", "อีก 5 นาทีถึง", "ขอไปช้าหน่อยนะ"], shop: ["พร้อมแล้ว มารับได้เลย", "ร้านใกล้ปิดแล้ว"] },
  out: { customer: ["ถึงแล้วโทรมาได้เลย", "วางไว้หน้าห้องได้เลย"], shop: ["ออกจากร้านแล้ว", "หาตึกไม่เจอ ช่วยบอกทางหน่อย"] },
  arrived: { customer: ["กำลังลงไป", "วางไว้หน้าห้องได้เลย", "รอแป๊บนะ"], shop: ["รออยู่หน้าตึก", "วางไว้ให้แล้ว"] },
  served: { customer: ["ขอน้ำเปล่าเพิ่ม", "ขอช้อนส้อม"], shop: ["รับอะไรเพิ่มบอกได้"] },
  done: { customer: ["ขอบคุณนะ", "อร่อยมาก"], shop: ["ขอบคุณ แวะมาใหม่นะ"] },
};

export type QuickOrder = { status: string; method: string; arrived?: boolean };

export function quickStage({ status, method, arrived }: QuickOrder): Stage {
  switch (status) {
    case "pending_payment":
    case "awaiting_slip":
      return "unpaid";
    case "slip_review":
      return "waiting";
    case "preparing":
      return "cooking";
    // ร้านส่ง: อาหารพร้อมแต่ยังไม่ออกจากร้าน ลูกค้ายังรออยู่ที่ห้อง
    case "ready":
      return method === "delivery" ? "out" : method === "dinein" ? "served" : "ready";
    case "delivering":
      return arrived ? "arrived" : "out";
    case "served":
      return "served";
    default:
      return "done";
  }
}

/** own = ข้อความที่ร้านตั้งเอง ขึ้นก่อนชุดของสถานะ ไม่ซ้ำกัน */
export function quickReplies(who: QuickWho, order: QuickOrder, own: string[] = []): string[] {
  const stage = quickStage(order);
  const l = LINES[stage];
  // ออเดอร์ที่ถูกยกเลิกไม่มีอาหารให้ชม
  const cut = who === "customer" && ["cancelled", "rejected"].includes(order.status) ? l.customer.slice(0, 1) : null;
  const list = cut ?? (who === "courier" ? (l.courier ?? l.shop) : l[who]);
  return [...new Set([...(who === "shop" ? own : []), ...list])];
}
