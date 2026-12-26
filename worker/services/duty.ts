/** พนักงานเปิด/ปิดรับงาน (เจ้าของสั่ง 23 ธ.ค.) · เก็บแค่สถานะตอนนี้ ไม่เก็บตำแหน่งหรือประวัติเข้าออก */
import type { Env } from "../types.ts";
import { isShopOpen, nextOpenAt, openState } from "../../shared/hours.ts";
import { withBusy } from "../../shared/busy.ts";
import { notify } from "./notify.ts";

/** ร้านปิดแต่จะเปิดอีกภายในเวลานี้ (เช่น พักบ่าย) = ยังไม่ปิดสวิตช์ให้ */
const BREAK_SEC = 4 * 3600;

export async function dutyOf(env: Env, shopId: string, userId: string): Promise<boolean> {
  const r = await env.DB.prepare("SELECT on_duty FROM shop_staff WHERE shop_id = ? AND user_id = ? AND removed_at IS NULL")
    .bind(shopId, userId)
    .first<{ on_duty: number }>();
  return Boolean(r?.on_duty);
}

/** กดสวิตช์ · คืน true ถ้าเพิ่งเปลี่ยน */
export async function setDuty(env: Env, shopId: string, userId: string, on: boolean): Promise<boolean> {
  const r = await env.DB.prepare(
    "UPDATE shop_staff SET on_duty = ?1, duty_used = 1 WHERE shop_id = ?2 AND user_id = ?3 AND removed_at IS NULL AND (on_duty > 0) <> (?1 > 0)"
  )
    .bind(on ? 1 : 0, shopId, userId)
    .run();
  return r.meta.changes > 0;
}

/** คนนี้ปิดรับงานแล้วไม่เหลือใครในตำแหน่งเดียวกัน ระหว่างร้านเปิด → บอกเจ้าของ */
export async function warnIfNobody(env: Env, shopId: string, role: "front" | "delivery", t: number) {
  const s = await env.DB.prepare("SELECT * FROM shops WHERE id = ?")
    .bind(shopId)
    .first<{ owner_id: string; is_open: number; closures: string | null; hours: string | null; prep_minutes: number; accept_delivery: number }>();
  if (!s || !isShopOpen(s, t) || (role === "delivery" && !withBusy(s, t).accept_delivery)) return;
  const left = await env.DB.prepare("SELECT 1 FROM shop_staff WHERE shop_id = ? AND role = ? AND removed_at IS NULL AND on_duty > 0 LIMIT 1")
    .bind(shopId, role)
    .first();
  if (left) return;
  await notify(env, s.owner_id, {
    kind: "staff_duty",
    title: role === "delivery" ? ["ตอนนี้ไม่มีคนส่งออนไลน์", "No riders online"] : ["ตอนนี้ไม่มีพนักงานหน้าร้านออนไลน์", "No front staff online"],
    body:
      role === "delivery"
        ? ["ร้านยังรับออเดอร์ร้านส่งอยู่ ส่งเอง หรือพักร้านส่งได้", "Delivery orders are still on. Deliver yourself or pause delivery"]
        : ["ร้านยังเปิดรับออเดอร์อยู่", "The shop is still taking orders"],
    url: "/shop/staff",
  });
}

/** ทุก 5 นาที: ร้านปิดและส่งหมดแล้ว → ปิดสวิตช์ให้ (เฉพาะคนที่เคยกดเอง) */
export async function closeDuty(env: Env, t: number): Promise<{ off: number }> {
  const { results } = await env.DB.prepare(
    `SELECT st.id, st.on_duty, s.is_open, s.hours, s.closed_until, s.closures,
       EXISTS (SELECT 1 FROM orders o WHERE o.courier_id = st.user_id AND o.shop_id = st.shop_id AND o.status IN ('preparing','delivering')) AS working
     FROM shop_staff st JOIN shops s ON s.id = st.shop_id
     WHERE st.on_duty > 0 AND st.duty_used = 1 AND st.removed_at IS NULL`
  ).all<{ id: string; on_duty: number; is_open: number; hours: string | null; closed_until: number | null; closures: string | null; working: number }>();
  const opened: string[] = [];
  const off: string[] = [];
  for (const r of results) {
    const state = openState(r, t);
    if (state === "open" && r.on_duty === 1) opened.push(r.id);
    if (state !== "closed" || r.on_duty !== 2 || r.working) continue;
    const next = nextOpenAt(r, t);
    if (next == null || next - t > BREAK_SEC) off.push(r.id);
  }
  const set = (v: number, ids: string[]) => ids.map((id) => env.DB.prepare("UPDATE shop_staff SET on_duty = ? WHERE id = ?").bind(v, id));
  const stmts = [...set(2, opened), ...set(0, off)];
  if (stmts.length) await env.DB.batch(stmts);
  return { off: off.length };
}
