import { forgetPins } from "./place-learn.ts";
import { ids } from "./pick.ts";
import { deleteAsk } from "./ask.ts";
/**
 * ลบบัญชี (DELETE /api/account · ข้อกำหนด App Store 5.1.1(v)) · เจ้าของร้านและพนักงานดู shop-close.ts
 *
 * แถวใน users ยังอยู่ เพราะออเดอร์/รีวิว/เรื่องร้องเรียนของร้านอ้างถึง แต่ล้างข้อมูลส่วนตัวทั้งหมด:
 * ชื่อ → "ผู้ใช้ที่ลบบัญชีแล้ว" · อีเมลเปลี่ยนเป็นค่าที่ไม่ซ้ำ (บัญชี Google/LINE/Apple เดิมสมัครใหม่ได้) · ปลดการผูก Apple
 * ลบที่อยู่ที่บันทึกไว้ ร้านและเมนูโปรด โค้ดที่เก็บ รีวิว (หักดาวออกจากร้าน) บัญชีรับเงินคืน Push แจ้งเตือน บล็อก วันที่เข้าใช้
 * เครื่องที่เข้าสู่ระบบ และ session ทั้งหมด (หลุดทุกเครื่องทันที) · ตารางใหม่ที่ผูกกับผู้ใช้ต้องเพิ่มที่นี่ (tests/unit/appstore.test.ts ไล่เช็กทุกตาราง)
 * ออเดอร์เก็บไว้ให้ร้าน แต่ล้างเบอร์โทร จุดส่ง แชท และรูปสลิป · ออเดอร์ที่ยังไม่จ่ายยกเลิกให้อัตโนมัติ
 */
import type { Env } from "../types.ts";
import { deletePrefix, deleteSlip } from "./storage.ts";
import { deleteTeamChatStatements } from "./team-chat.ts";
import { appleGrantOf, revokeAppleGrant } from "./apple-revoke.ts";
import { leaveShopChats, leaveShopStatements, shopAftermath, type AccountShop } from "./shop-close.ts";

export const DELETED_NAME = "ผู้ใช้ที่ลบบัญชีแล้ว";
const FINISHED = "('completed', 'cancelled', 'rejected')";
/** ออเดอร์ที่ยังไม่จ่าย (ยกเลิกเองได้อยู่แล้ว) → ยกเลิกให้ตอนลบบัญชี */
const UNPAID = "status IN ('pending_payment', 'awaiting_slip') AND paid_claimed_at IS NULL";

export type DeleteBlock = { code: "has_shop" | "is_staff" | "is_admin" | "open_orders" | "open_refund"; error: string };

/** เหตุที่ยังลบบัญชีไม่ได้ (null = ลบได้) · withShop = ปิดร้าน/ออกจากร้านไปพร้อมกัน จึงไม่นับว่าเป็นเจ้าของร้านหรือพนักงาน */
export async function accountDeleteBlock(env: Env, userId: string, withShop = false): Promise<DeleteBlock | null> {
  const row = await env.DB.prepare(
    `SELECT
       (SELECT role FROM users WHERE id = ?1) AS role,
       (SELECT COUNT(*) FROM shops WHERE owner_id = ?1 AND closed_at IS NULL) AS shops,
       (SELECT COUNT(*) FROM shop_staff WHERE user_id = ?1 AND removed_at IS NULL) AS staff,
       (SELECT COUNT(*) FROM orders WHERE customer_id = ?1 AND status NOT IN ${FINISHED} AND NOT (${UNPAID})) AS open_orders,
       (SELECT COUNT(*) FROM refunds r JOIN orders o ON o.id = r.order_id WHERE o.customer_id = ?1 AND r.status != 'done') AS open_refunds`
  )
    .bind(userId)
    .first<{ role: string | null; shops: number; staff: number; open_orders: number; open_refunds: number }>();
  if (!row) return null;
  if (row.role === "admin") return { code: "is_admin", error: "บัญชีแอดมินลบจากแอปไม่ได้ ถอดสิทธิ์แอดมินก่อน" };
  if (!withShop && row.shops > 0) return { code: "has_shop", error: "บัญชีนี้เป็นเจ้าของร้าน ลบได้ในแอปร้านค้าหรือเว็บร้านค้า (ร้านจะปิดถาวร)" };
  if (!withShop && row.staff > 0) return { code: "is_staff", error: "บัญชีนี้เป็นพนักงานร้านอยู่ กดออกจากร้านก่อนลบบัญชี" };
  if (row.open_orders > 0) return { code: "open_orders", error: "ยังมีออเดอร์ที่ยังไม่จบ รอให้ออเดอร์จบหรือยกเลิกก่อนลบบัญชี" };
  if (row.open_refunds > 0) return { code: "open_refund", error: "ยังมีเรื่องคืนเงินที่ยังไม่ปิด รอรับเงินคืนและกดยืนยันก่อนลบบัญชี" };
  return null;
}

/** ล้างข้อมูลส่วนตัวและตัดการเข้าสู่ระบบทั้งหมด (D1 batch เดียว) — เรียกหลัง accountDeleteBlock ตอบ null */
/** คืนงานที่ทำหลังตอบผู้ใช้ได้ (ยกเลิกสิทธิ์ Apple ลบรูปร้าน บอกพนักงาน) */
export async function deleteAccount(env: Env, userId: string, t: number, shop: AccountShop | null = null): Promise<() => Promise<void>> {
  const db = env.DB;
  const apple = await appleGrantOf(env, userId);
  const after = shop ? await shopAftermath(env, shop) : null;
  const mine = "SELECT id FROM orders WHERE customer_id = ?";
  const orders = ids((await db.prepare(mine).bind(userId).all<{ id: string }>()).results.map((o) => o.id));
  // รูปที่ส่งในแชท: ลบไฟล์ก่อนลบข้อความ (ข้อความหายแล้วงานล้างประจำวันจะหาไฟล์ไม่เจอ)
  if (env.SLIPS) {
    const { results } = await db
      .prepare("SELECT DISTINCT order_id AS id FROM order_messages WHERE kind = 'image' AND order_id IN (SELECT value FROM json_each(?)) LIMIT 100")
      .bind(orders)
      .all<{ id: string }>();
    for (const { id } of results) await deletePrefix(env, `chat/${id}/`);
    await deletePrefix(env, `team/${userId}/`);
  }
  // รูปสลิปของคนนี้ (มีชื่อผู้โอน) · ออเดอร์ที่มีข้อพิพาทเปิดอยู่รอปิดเรื่องก่อน แล้วลบตามกำหนด
  const noDispute = "NOT EXISTS (SELECT 1 FROM disputes d WHERE d.order_id = o.id AND d.status = 'open')";
  const { results: slips } = await db
    .prepare(
      `SELECT o.slip_key AS k FROM orders o WHERE o.customer_id = ?1 AND o.slip_key IS NOT NULL AND ${noDispute}
       UNION SELECT o.rest_slip_key FROM orders o WHERE o.customer_id = ?1 AND o.rest_slip_key IS NOT NULL AND ${noDispute}
       UNION SELECT e.slip_key FROM order_extras e JOIN orders o ON o.id = e.order_id WHERE o.customer_id = ?1 AND e.slip_key IS NOT NULL AND ${noDispute}
       UNION SELECT r.slip_key FROM refunds r JOIN orders o ON o.id = r.order_id WHERE o.customer_id = ?1 AND r.slip_key IS NOT NULL AND ${noDispute}`
    )
    .bind(userId)
    .all<{ k: string }>();
  const free = `SELECT o.id FROM orders o WHERE o.customer_id = ? AND ${noDispute}`;
  await forgetPins(env, userId);
  // ข้อมูลในฐานเสริม (แชท แจ้งเตือน สถิติ) ลบก่อน: พลาดตรงนี้ผู้ใช้เห็น error แล้วกดใหม่ได้ ไม่มีข้อมูลค้างหลังบัญชีหายไปแล้ว
  await db.batch([
    ...(shop ? leaveShopChats(env, shop, t) : []),
    db.prepare("DELETE FROM order_messages WHERE order_id IN (SELECT value FROM json_each(?))").bind(orders),
    db.prepare("DELETE FROM usage_days WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM presence WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM presence_hours WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM ad_people WHERE viewer = ?").bind(`u:${userId}`),
    db.prepare("DELETE FROM chat_notes WHERE side = 'customer' AND ref_id = ?").bind(userId),
    db.prepare("DELETE FROM notifications WHERE user_id = ?").bind(userId),
    ...deleteAsk(db, "customer_id = ?", userId),
    ...deleteTeamChatStatements(db, userId),
  ]);
  await db.batch([
    ...(shop ? leaveShopStatements(env, userId, shop, t) : []),
    db.prepare(`UPDATE orders SET status = 'cancelled', cancel_reason = 'ลูกค้าลบบัญชี', updated_at = ? WHERE customer_id = ? AND ${UNPAID}`).bind(t, userId),
    // ออเดอร์เก็บไว้ให้ร้าน แต่ไม่มีเบอร์/จุดส่ง/หมายเหตุของคนนี้แล้ว (ชื่อมาจาก users ซึ่งถูกล้างด้านล่าง)
    db
      .prepare("UPDATE orders SET phone = NULL, delivery_lat = NULL, delivery_lng = NULL, delivery_note = NULL, diet_note = NULL WHERE customer_id = ?")
      .bind(userId),
    // หมายเหตุที่ร้านคัดลอกจากแชทของคนนี้
    db.prepare(`DELETE FROM order_shop_notes WHERE order_id IN (${mine})`).bind(userId),
    db.prepare(`UPDATE refunds SET account_no = NULL, account_name = NULL, bank = NULL WHERE order_id IN (${mine})`).bind(userId),
    db.prepare(`UPDATE orders SET slip_key = NULL, slip_trans_ref = NULL, rest_slip_key = NULL, rest_trans_ref = NULL WHERE id IN (${free})`).bind(userId),
    db.prepare(`UPDATE order_extras SET slip_key = NULL WHERE order_id IN (${free})`).bind(userId),
    db.prepare(`UPDATE refunds SET slip_key = NULL WHERE order_id IN (${free})`).bind(userId),
    db.prepare("DELETE FROM slip_strikes WHERE customer_id = ?").bind(userId),
    db.prepare("DELETE FROM favorites WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM home_seen WHERE viewer = ?").bind(`u:${userId}`),
    db.prepare("DELETE FROM favorite_menus WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM saved_addresses WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM saved_codes WHERE user_id = ?").bind(userId),
    // รีวิวเป็นข้อความที่คนนี้เขียน: ลบทั้งรีวิวและหักดาวออกจากคะแนนร้าน
    db
      .prepare(
        `UPDATE shops SET
           rating_sum = MAX(0, rating_sum - (SELECT COALESCE(SUM(r.rating), 0) FROM reviews r WHERE r.shop_id = shops.id AND r.customer_id = ?1 AND r.hidden_at IS NULL)),
           rating_count = MAX(0, rating_count - (SELECT COUNT(*) FROM reviews r WHERE r.shop_id = shops.id AND r.customer_id = ?1 AND r.hidden_at IS NULL))
         WHERE id IN (SELECT shop_id FROM reviews WHERE customer_id = ?1)`
      )
      .bind(userId),
    db.prepare("DELETE FROM reviews WHERE customer_id = ?").bind(userId),
    db.prepare("UPDATE order_problems SET body = '', status = 'closed', closed_at = COALESCE(closed_at, ?) WHERE customer_id = ?").bind(t, userId),
    db.prepare("DELETE FROM saved_refund_accounts WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM push_subscriptions WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM apns_tokens WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM live_activities WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM fcm_tokens WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM shop_blocks WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM customer_blocks WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM admin_alert_prefs WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM app_grants WHERE user_id = ?").bind(userId),
    db
      .prepare(
        `UPDATE users SET name = ?, nickname = NULL, home_note = NULL, avatar_url = NULL, email = ?, apple_sub = NULL, apple_refresh = NULL, apple_client = NULL,
         phone = NULL, phone_verified_at = NULL, password_hash = NULL, password_set_at = NULL, promo_opt_in = 0,
         diet_json = NULL, notify_prefs = NULL, invite_code = NULL, last_seen_at = NULL, role = 'customer', deleted_at = ?
       WHERE id = ?`
      )
      .bind(DELETED_NAME, `deleted+${userId}@deleted.invalid`, t, userId),
  ]);
  return async () => {
    await revokeAppleGrant(env, apple);
    for (const { k } of slips) await deleteSlip(env, k);
    await after?.();
  };
}
