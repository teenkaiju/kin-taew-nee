import type { Env } from "../types.ts";
import { bkkDay, hourOf } from "../lib/bkk-time.ts";
import { notifyAdmins } from "./admin-alerts.ts";
import { firstToday } from "./db-move.ts";
import { DUE_SQL } from "./payback.ts";

/**
 * คลังออเดอร์เก่า (เจ้าของสั่ง 28 ธ.ค. 2569): รายการอาหารและส่วนเพิ่มของออเดอร์ที่จบเกิน 90 วัน → order_archive 1 แถวต่อออเดอร์
 * ตัวออเดอร์ (เลข ร้าน ลูกค้า วันที่ ยอด สถานะ โค้ดที่ใช้) อยู่ใน orders ต่อ: ยังใช้นับสิทธิ์โค้ด ลูกค้าใหม่ และรายงานยอดขาย
 */
export const ARCHIVE_DAYS = 90;
const BATCH = 500;

export type ArchivedItem = {
  id: string;
  menu_item_id: string;
  name: string;
  price: number;
  qty: number;
  options_text: string | null;
  note: string | null;
  choices: string | null;
};
export type ArchivedExtra = {
  id: string;
  items: string;
  note: string | null;
  amount: number;
  status: string;
  asked_by?: string;
  slip_key: null;
  slip_uploaded_at: number | null;
  created_at: number;
  updated_at: number;
};
/** shop_notes = หมายเหตุที่ร้านใส่จากแชท (คลังที่ย้ายก่อน 31 ธ.ค. 2569 ไม่มี) */
export type ArchiveDetail = {
  items: ArchivedItem[];
  extras: ArchivedExtra[];
  shop_notes?: { id: string; item_id: string | null; body: string; created_at: number }[];
};

export async function archivedDetail(env: Env, orderId: string): Promise<ArchiveDetail | null> {
  // คลังล่ม: ออเดอร์เก่ายังเปิดดูได้ แค่ไม่เห็นรายการอาหาร
  const r = await env.DB.prepare("SELECT detail FROM order_archive WHERE order_id = ?")
    .bind(orderId)
    .first<{ detail: string }>()
    .catch((e) => (console.error("archive db failed", e), null));
  return r ? (JSON.parse(r.detail) as ArchiveDetail) : null;
}

/** จบแล้วเกินกำหนด และไม่มีเรื่องค้าง: ข้อพิพาท คืนเงิน แจ้งปัญหา ส่วนลดที่ยังไม่โอนคืนร้าน หรือสลิปที่ยังไม่ครบกำหนดลบ */
const READY = `SELECT o.id FROM orders o WHERE o.archived_at IS NULL AND o.updated_at < ?1 AND o.status IN ('completed','cancelled','rejected')
  AND NOT EXISTS (SELECT 1 FROM disputes d WHERE d.order_id = o.id AND d.status = 'open')
  AND NOT EXISTS (SELECT 1 FROM refunds r WHERE r.order_id = o.id AND r.status != 'done')
  AND NOT EXISTS (SELECT 1 FROM order_problems p WHERE p.order_id = o.id AND p.status != 'closed')
  AND NOT (${DUE_SQL})
  AND NOT EXISTS (SELECT 1 FROM order_extras e WHERE e.order_id = o.id AND e.slip_key IS NOT NULL)
  LIMIT ?2`;
const IDS = "(SELECT value FROM json_each(?))";
type Sum = { id: string; n: number; amount: number; extras: number };

/** ย้าย 1 ชุด: คัดลอก → อ่านคลังกลับมารวมยอดเทียบทีละออเดอร์ → ตรงเท่านั้นจึงลบรายละเอียดจากฐานหลัก */
export async function archiveBatch(env: Env, t: number, limit = BATCH) {
  const { results: ready } = await env.DB.prepare(READY)
    .bind(t - ARCHIVE_DAYS * 86400, limit)
    .all<{ id: string }>();
  if (!ready.length) return { moved: 0, bad: 0 };
  const json = JSON.stringify(ready.map((r) => r.id));
  const [orders, items, extras, notes] = await env.DB.batch<any>([
    env.DB.prepare(`SELECT id, shop_id, created_at FROM orders WHERE id IN ${IDS}`).bind(json),
    env.DB.prepare(`SELECT * FROM order_items WHERE order_id IN ${IDS} ORDER BY rowid`).bind(json),
    env.DB.prepare(`SELECT * FROM order_extras WHERE order_id IN ${IDS} ORDER BY created_at, rowid`).bind(json),
    env.DB.prepare(`SELECT id, order_id, item_id, body, created_at FROM order_shop_notes WHERE order_id IN ${IDS} ORDER BY created_at, rowid`).bind(json),
  ]);
  const detail = new Map<string, ArchiveDetail>(ready.map((r) => [r.id, { items: [], extras: [] }]));
  for (const { order_id, ...i } of items.results) detail.get(order_id)!.items.push(i);
  for (const { order_id, ...e } of extras.results) detail.get(order_id)!.extras.push(e);
  for (const { order_id, ...n } of notes.results) (detail.get(order_id)!.shop_notes ??= []).push(n);
  const rows = orders.results.map((o: { id: string; shop_id: string; created_at: number }) => {
    const d = detail.get(o.id)!;
    return {
      id: o.id,
      shop: o.shop_id,
      month: bkkDay(o.created_at).slice(0, 7),
      n: d.items.reduce((s, i) => s + i.qty, 0),
      amount: d.items.reduce((s, i) => s + i.qty * i.price, 0),
      detail: JSON.stringify(d),
    };
  });
  // ชุดละไม่เกิน 100 ออเดอร์ต่อคำสั่ง (D1 รับค่าได้ไม่เกิน 2 MB)
  for (let i = 0; i < rows.length; i += 100)
    await env.DB.prepare(
      `INSERT OR REPLACE INTO order_archive (order_id, shop_id, month, item_count, amount, detail, archived_at)
       SELECT json_extract(value, '$.id'), json_extract(value, '$.shop'), json_extract(value, '$.month'), json_extract(value, '$.n'), json_extract(value, '$.amount'), json_extract(value, '$.detail'), ?1
       FROM json_each(?2)`
    )
      .bind(t, JSON.stringify(rows.slice(i, i + 100)))
      .run();
  // เทียบจากของที่เก็บจริง ไม่ใช่จากตัวแปรในหน่วยความจำ
  const [kept, live, liveExtras] = await Promise.all([
    env.DB.prepare(
      `SELECT a.order_id AS id, (SELECT COALESCE(SUM(json_extract(i.value, '$.qty')), 0) FROM json_each(a.detail, '$.items') i) AS n,
         (SELECT COALESCE(SUM(json_extract(i.value, '$.qty') * json_extract(i.value, '$.price')), 0) FROM json_each(a.detail, '$.items') i) AS amount,
         (SELECT COALESCE(SUM(json_extract(e.value, '$.amount')), 0) FROM json_each(a.detail, '$.extras') e) AS extras
       FROM order_archive a WHERE a.order_id IN ${IDS}`
    )
      .bind(json)
      .all<Sum>(),
    env.DB.prepare(`SELECT order_id AS id, SUM(qty) AS n, SUM(qty * price) AS amount FROM order_items WHERE order_id IN ${IDS} GROUP BY order_id`)
      .bind(json)
      .all<Sum>(),
    env.DB.prepare(`SELECT order_id AS id, SUM(amount) AS extras FROM order_extras WHERE order_id IN ${IDS} GROUP BY order_id`).bind(json).all<Sum>(),
  ]);
  const of = <T extends { id: string }>(list: T[]) => new Map(list.map((r) => [r.id, r]));
  const [k, l, x] = [of(kept.results), of(live.results), of(liveExtras.results)];
  const ok = ready
    .map((r) => r.id)
    .filter((id) => {
      const a = k.get(id);
      return !!a && a.n === (l.get(id)?.n ?? 0) && a.amount === (l.get(id)?.amount ?? 0) && a.extras === (x.get(id)?.extras ?? 0);
    });
  const good = JSON.stringify(ok);
  if (ok.length)
    await env.DB.batch([
      env.DB.prepare(
        `UPDATE orders SET archived_at = ?1, qr_payload = '', slip_check = NULL,
           items_count = (SELECT COALESCE(SUM(i.qty), 0) FROM order_items i WHERE i.order_id = orders.id),
           items_text = (SELECT GROUP_CONCAT(i.name || ' x' || i.qty, ' · ') FROM order_items i WHERE i.order_id = orders.id)
         WHERE archived_at IS NULL AND id IN (SELECT value FROM json_each(?2))`
      ).bind(t, good),
      env.DB.prepare(`DELETE FROM order_items WHERE order_id IN ${IDS}`).bind(good),
      env.DB.prepare(`DELETE FROM order_extras WHERE order_id IN ${IDS}`).bind(good),
      env.DB.prepare(`DELETE FROM order_shop_notes WHERE order_id IN ${IDS}`).bind(good),
    ]);
  return { moved: ok.length, bad: ready.length - ok.length };
}

/** คืนวันอาทิตย์ ตี 1 ถึง 6 เวลาไทย ชั่วโมงละชุด (cron 5 นาทีรอบแรกของชั่วโมง) */
export const archiveTime = (t: number) => new Date((t + 7 * 3600) * 1000).getUTCDay() === 0 && hourOf(t) >= 1 && hourOf(t) <= 6 && t % 3600 < 300;

export async function runArchive(env: Env, t: number) {
  if (!archiveTime(t)) return null;
  const r = await archiveBatch(env, t);
  if (r.bad && (await firstToday(env, "archive_mismatch")))
    await notifyAdmins(env, "quota", {
      title: ["คลังออเดอร์เก่า: มีรายการที่ยอดไม่ตรง", "Order archive: some totals do not match"],
      body: [`${r.bad} ออเดอร์ ยังไม่ลบจากฐานหลัก ข้อมูลอยู่ครบ`, `${r.bad} orders were kept in the main database, nothing was deleted`],
      url: "/admin/system",
    });
  return r;
}
