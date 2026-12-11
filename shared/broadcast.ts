/** ประกาศถึงผู้ใช้ — กลุ่มผู้รับ ความยาวข้อความ และการตรวจค่าที่แอดมินส่งมา (ใช้ทั้งเซิร์ฟเวอร์และหน้าเว็บ) */
export type Audience = "shops" | "customers" | "selected";
export const AUDIENCES: Audience[] = ["shops", "customers", "selected"];
export const BROADCAST_TITLE_MAX = 80;
export const BROADCAST_BODY_MAX = 300;
/** ตั้งเวลาส่งล่วงหน้าได้ไม่เกิน 7 วัน */
export const BROADCAST_MAX_AHEAD = 7 * 86400;
/** ลิงก์ที่เปิดเมื่อแตะ: ร้าน = กล่องแจ้งเตือนเว็บร้าน · ลูกค้า = กล่องแจ้งเตือนเว็บลูกค้า */
export const broadcastUrl = (a: Audience) => (a === "customers" ? "/notifications" : "/shop/notifications");

export type BroadcastInput = { audience: Audience; shop_ids: string[]; title: string; body: string; push: boolean; send_at: number };

export function cleanBroadcast(b: unknown, t: number): BroadcastInput | { error: string } {
  const v = (b ?? {}) as Record<string, unknown>;
  const audience = v.audience as Audience;
  if (!AUDIENCES.includes(audience)) return { error: "เลือกกลุ่มผู้รับ" };
  const shop_ids =
    audience === "selected" && Array.isArray(v.shop_ids) ? [...new Set(v.shop_ids.filter((x): x is string => typeof x === "string" && x.length <= 64))] : [];
  if (audience === "selected" && (!shop_ids.length || shop_ids.length > 200)) return { error: "เลือกร้านอย่างน้อย 1 ร้าน" };
  const title = typeof v.title === "string" ? v.title.trim().slice(0, BROADCAST_TITLE_MAX) : "";
  const body = typeof v.body === "string" ? v.body.trim().slice(0, BROADCAST_BODY_MAX) : "";
  if (!title || !body) return { error: "ใส่หัวข้อและข้อความ" };
  let send_at = t;
  if (v.send_at != null && v.send_at !== "") {
    const s = Math.floor(Number(v.send_at));
    if (!Number.isFinite(s) || s < t - 60 || s > t + BROADCAST_MAX_AHEAD) return { error: "ตั้งเวลาส่งได้ตั้งแต่ตอนนี้ถึง 7 วันข้างหน้า" };
    send_at = Math.max(t, s);
  }
  return { audience, shop_ids, title, body, push: v.push !== false, send_at };
}
