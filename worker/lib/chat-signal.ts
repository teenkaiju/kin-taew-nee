/**
 * สัญญาณแชทเรียลไทม์ (ใช้ร่วมกันระหว่าง worker หลักกับห้องแชท Durable Object)
 * ไฟล์นี้ไม่ import "cloudflare:workers" จึงใช้ในเทสต์ node ได้ · โปรโตคอล: docs/CHAT-REALTIME.md
 */

/**
 * ข้อความตัวอักษรที่เพิ่งส่ง · แอปใส่ลงห้องได้เลยไม่ต้องรอโหลด แล้วค่อยโหลดตามเพื่อให้ตรงกับเซิร์ฟเวอร์
 * ห้องส่งผ่านอย่างเดียว ไม่เก็บ · ไม่มีชื่อคนพิมพ์ (ลูกค้าต้องไม่เห็นชื่อคนในร้าน) · รูปและการ์ดไม่ส่งมาทางนี้
 */
export type ChatMsg = {
  id: string;
  body: string;
  created_at: number;
  from: "customer" | "shop" | "team";
  courier?: boolean;
  /** ตอบข้อความไหน (แอปหาข้อความเดิมจากห้องที่เปิดอยู่ · ไม่เจอก็รอโหลด) */
  reply_to?: string;
  /** เป็นสติกเกอร์ (body = ชื่อ ให้แอปที่ยังไม่รู้จักแสดง) */
  sticker?: string;
};

/** เซิร์ฟเวอร์ → แอป */
export type ChatSignal =
  | { t: "hello" }
  /** มีของใหม่ในออเดอร์นี้ (ข้อความ รูป การ์ด สถานะออเดอร์) → โหลด GET /orders/:id/messages */
  | { t: "changed"; msg?: ChatMsg }
  /** อีกฝั่งเปิดอ่านแล้ว → โหลดใหม่เพื่ออัปเดต "อ่านแล้ว" */
  | { t: "seen"; role: string }
  /** อีกฝั่งกำลังพิมพ์ (แสดงไม่เกิน 6 วินาที) */
  | { t: "typing"; role: string };

/** ห้องแชทเปิดมาเห็นกี่ข้อความล่าสุด (ส่งได้ไม่จำกัด ลบเองตามกำหนดของแต่ละห้อง) */
export const CHAT_SHOW = 500;

/** สายต่อห้องสูงสุด (ลูกค้า + ร้านหลายเครื่อง + พนักงาน · ห้องของร้านมีทุกเครื่องของร้าน) */
export const ROOM_MAX_SOCKETS = 30;

/** แปลงข้อความจากแอปเป็นสัญญาณให้อีกฝั่ง · รับแค่ typing · อย่างอื่นทิ้ง */
export function roomEvent(raw: string, role: string | undefined): ChatSignal | null {
  if (!role || raw.length > 200) return null;
  try {
    const m = JSON.parse(raw) as { t?: unknown };
    if (m?.t === "typing") return { t: "typing", role };
  } catch {
    /* ไม่ใช่ JSON */
  }
  return null;
}

type Room = { signal(ev: ChatSignal, skip?: string): Promise<void> };
type ChatEnv = { CHAT?: { idFromName(name: string): unknown; get(id: any): Room } };

/** บอกห้องแชทของออเดอร์ว่ามีของใหม่ (ไม่มีห้อง/ล้มเหลว = เงียบ แอปยังดึงแบบเดิมสำรองอยู่) */
export async function chatSignal(env: ChatEnv, orderId: string, ev: ChatSignal, skip?: string) {
  if (!env.CHAT) return;
  try {
    await env.CHAT.get(env.CHAT.idFromName(orderId)).signal(ev, skip);
  } catch (e) {
    console.log("chat-signal", String(e));
  }
}

/** คำขอที่เปลี่ยนออเดอร์ (POST/PUT/PATCH/DELETE ที่ /orders/:id/... และงานส่ง /shop/deliveries/:id/...) → id ออเดอร์ · typing/mute/ws ไม่นับ */
export function changedOrderId(method: string, path: string): string | null {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(method)) return null;
  const m = /^\/api\/(?:(?:shop\/|admin\/)?orders|shop\/deliveries)\/([A-Za-z0-9_-]{4,64})(\/[^?]*)?$/.exec(path);
  if (!m) return null;
  const rest = m[2] ?? "";
  if (/^\/(typing|chat\/mute|ws|report)$/.test(rest)) return null;
  return m[1];
}
