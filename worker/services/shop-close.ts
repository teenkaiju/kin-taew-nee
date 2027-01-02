import { deleteAsk } from "./ask.ts";
/**
 * ลบบัญชีของคนในร้าน (เจ้าของสั่ง 23 ธ.ค. · PRODUCT-RULES หมวดบัญชี)
 * - เจ้าของร้าน: ร้านปิดถาวรพร้อมกัน ต้องเคลียร์ออเดอร์ เงินคืน และเรื่องร้องเรียนก่อน · Token ที่เหลือหาย · พนักงานหลุดจากร้าน
 * - พนักงาน: ออกจากร้านให้เอง งานส่งที่ถืออยู่กลับมาที่ร้าน
 * แอปต้องส่ง with_shop=1 (หน้าที่บอกเรื่องพวกนี้แล้ว) แอปรุ่นเก่าไม่ส่ง = ลบไม่ได้เหมือนเดิม
 */
import type { Env, StaffRole } from "../types.ts";
import { newId } from "./auth.ts";
import { notify } from "./notify.ts";
import { DUE_SQL } from "./payback.ts";
import { releaseDeliveries, staffContext } from "./staff.ts";
import { deleteImage, deleteSlip, deletePrefix } from "./storage.ts";
import { PAYOUT_KEEP_DAYS } from "./retention.ts";

export const SHOP_CLOSED_NOTE = "เจ้าของลบบัญชีและปิดร้านถาวร";

type ShopBlock = { code: "shop_orders" | "shop_refunds" | "shop_disputes" | "is_demo"; error: string };
export type AccountShop = {
  id: string;
  role: StaffRole;
  name: string;
  /** สิ่งที่จะหายไป (เจ้าของร้านเท่านั้น) */
  tokens: number;
  staff: number;
  /** ยอดที่แอปยังต้องโอนคืนร้าน (สตางค์) · ปิดร้านแล้วยังโอนเข้าพร้อมเพย์เดิมให้ */
  payback: number;
  block: ShopBlock | null;
};

/** ร้านที่ผูกกับบัญชีนี้ + เหตุที่ยังปิดร้านไม่ได้ · null = ไม่เกี่ยวกับร้านไหน */
export async function accountShop(env: Env, userId: string): Promise<AccountShop | null> {
  const ctx = await staffContext(env, userId);
  if (!ctx) return null;
  const s = await env.DB.prepare(
    `SELECT s.name, s.demo_only, s.token_balance,
       (SELECT COUNT(*) FROM shop_staff x WHERE x.shop_id = s.id AND x.removed_at IS NULL) AS staff,
       (SELECT COALESCE(SUM(o.platform_discount), 0) FROM orders o WHERE o.shop_id = s.id AND ${DUE_SQL}) AS payback,
       (SELECT COUNT(*) FROM orders o WHERE o.shop_id = s.id AND o.status NOT IN ('completed', 'cancelled', 'rejected')) AS orders,
       (SELECT COUNT(*) FROM refunds r JOIN orders o ON o.id = r.order_id WHERE o.shop_id = s.id AND r.status != 'done') AS refunds,
       (SELECT COUNT(*) FROM disputes d WHERE d.shop_id = s.id AND d.status = 'open') AS disputes
     FROM shops s WHERE s.id = ?`
  )
    .bind(ctx.shopId)
    .first<{ name: string; demo_only: number; token_balance: number; staff: number; payback: number; orders: number; refunds: number; disputes: number }>();
  if (!s) return null;
  const owner = ctx.role === "owner";
  const block: ShopBlock | null = s.demo_only
    ? { code: "is_demo", error: "บัญชีร้านทดลองใช้ร่วมกันหลายคน ลบไม่ได้" }
    : !owner
      ? null
      : s.orders
        ? { code: "shop_orders", error: `ร้านยังมีออเดอร์ค้าง ${s.orders} รายการ ทำให้จบหรือยกเลิกก่อน` }
        : s.refunds
          ? { code: "shop_refunds", error: `ร้านยังมีเรื่องคืนเงินค้าง ${s.refunds} รายการ โอนคืนให้จบก่อน` }
          : s.disputes
            ? { code: "shop_disputes", error: "ร้านยังมีเรื่องร้องเรียนที่ทีมงานตรวจอยู่ รอให้ปิดเรื่องก่อน" }
            : null;
  return {
    id: ctx.shopId,
    role: ctx.role,
    name: s.name,
    tokens: owner ? s.token_balance : 0,
    staff: owner ? s.staff : 0,
    payback: owner ? s.payback : 0,
    block,
  };
}

/** แชทของร้านที่ปิดถาวร (อยู่ฐานแชท จึงเป็นคนละชุดกับคำสั่งปิดร้าน) */
export const leaveShopChats = ({ DB: db }: Env, shop: AccountShop, t: number): D1PreparedStatement[] =>
  shop.role !== "owner"
    ? []
    : [
        db.prepare("DELETE FROM support_messages WHERE shop_id = ?").bind(shop.id),
        db.prepare("DELETE FROM support_threads WHERE shop_id = ?").bind(shop.id),
        db.prepare("UPDATE support_cases SET closed_at = COALESCE(closed_at, ?), note = NULL WHERE side = 'shop' AND ref_id = ?").bind(t, shop.id),
        ...deleteAsk(db, "shop_id = ?", shop.id),
      ];

/** คำสั่งที่ต้องรันพร้อมกับการลบบัญชี (อยู่ใน batch เดียวกัน) */
export function leaveShopStatements(env: Env, userId: string, shop: AccountShop, t: number): D1PreparedStatement[] {
  const db = env.DB;
  if (shop.role !== "owner")
    return [
      db.prepare("UPDATE shop_staff SET removed_at = ?, removed_by = 'self' WHERE user_id = ? AND removed_at IS NULL").bind(t, userId),
      releaseDeliveries(env, shop.id, userId),
    ];
  return [
    db
      .prepare(
        `INSERT INTO token_ledger (id, shop_id, delta, kind, note, created_at)
         SELECT ?, id, -token_balance, 'closed', ?, ? FROM shops WHERE id = ? AND token_balance != 0`
      )
      .bind(newId(), SHOP_CLOSED_NOTE, t, shop.id),
    // พร้อมเพย์เก็บไว้จนกว่าแอปโอนคืนส่วนลดครบ (clearClosedShops ลบให้) · ที่เหลือล้างทันที
    db
      .prepare(
        `UPDATE shops SET status = 'rejected', closed_at = ?, admin_note = ?, is_open = 0, phone = '', token_balance = 0, fee_overdue = 0, hours = NULL,
           closures = NULL, chat_quick_replies = NULL, chat_auto_reply = NULL, image_key = NULL, payshop_enabled = 0, payshop_qr_key = NULL WHERE id = ?`
      )
      .bind(t, SHOP_CLOSED_NOTE, shop.id),
    db.prepare("UPDATE shop_staff SET removed_at = ?, removed_by = 'owner' WHERE shop_id = ? AND removed_at IS NULL").bind(t, shop.id),
    db.prepare("UPDATE staff_invites SET revoked_at = ? WHERE shop_id = ? AND used_at IS NULL AND revoked_at IS NULL").bind(t, shop.id),
    // แถวเมนูยังอยู่เปล่า ๆ เพราะตารางอื่นอ้างถึง แต่เนื้อหาหายหมด (ออเดอร์เก่าเก็บชื่อและราคาของตัวเองไว้แล้ว)
    db
      .prepare(
        "UPDATE menu_items SET deleted_at = COALESCE(deleted_at, ?), name = '-', description = '', image_key = NULL, options = '[]', ingredients = '[]' WHERE shop_id = ?"
      )
      .bind(t, shop.id),
    db.prepare("UPDATE promotions SET active = 0, deleted_at = COALESCE(deleted_at, ?), name = '-' WHERE shop_id = ?").bind(t, shop.id),
    db.prepare("UPDATE discount_codes SET active = 0 WHERE shop_id = ?").bind(shop.id),
    db.prepare("UPDATE ad_search SET active = 0 WHERE shop_id = ?").bind(shop.id),
    db.prepare("UPDATE ad_banners SET status = 'cancelled' WHERE shop_id = ? AND status = 'active'").bind(shop.id),
    db.prepare("UPDATE help_grants SET status = 'revoked', ended_at = ? WHERE shop_id = ? AND status IN ('requested', 'granted')").bind(t, shop.id),
    db.prepare("DELETE FROM customer_blocks WHERE shop_id = ?").bind(shop.id),
  ];
}

/** อ่านไฟล์และพนักงานก่อนปิดร้าน แล้วคืนงานที่ทำหลัง batch (ลบรูป บอกพนักงาน) */
export async function shopAftermath(env: Env, shop: AccountShop): Promise<() => Promise<void>> {
  if (shop.role !== "owner") return async () => {};
  const files = await env.DB.prepare("SELECT image_key, payshop_qr_key FROM shops WHERE id = ?")
    .bind(shop.id)
    .first<{ image_key: string | null; payshop_qr_key: string | null }>();
  const { results: team } = await env.DB.prepare("SELECT user_id FROM shop_staff WHERE shop_id = ? AND removed_at IS NULL")
    .bind(shop.id)
    .all<{ user_id: string }>();
  return async () => {
    await deleteImage(env, files?.image_key);
    await deleteSlip(env, files?.payshop_qr_key);
    for (const dir of ["shop", "menu", "banners"]) await deletePrefix(env, `images/${dir}/${shop.id}/`);
    await deletePrefix(env, `support/${shop.id}/`);
    for (const { user_id } of team)
      await notify(env, user_id, {
        kind: "staff_removed",
        title: ["ร้านปิดถาวรแล้ว", "The shop has closed"],
        body: [`${shop.name} ปิดร้านแล้ว คุณออกจากร้านโดยอัตโนมัติ`, `${shop.name} closed for good. You have left the shop automatically`],
        url: "/shop",
      });
  };
}

/** cron: ประวัติบัญชีรับเงินของร้านที่ปิดถาวรเกิน 1 ปีและลบพร้อมเพย์แล้ว */
export const clearPayoutHistory = (env: Pick<Env, "DB">, t: number) =>
  env.DB.prepare("DELETE FROM payout_changes WHERE shop_id IN (SELECT id FROM shops WHERE closed_at < ? AND promptpay_id = '')").bind(
    t - PAYOUT_KEEP_DAYS * 86400
  );

/** cron: ร้านที่ปิดถาวรและไม่มียอดค้างโอนคืนแล้ว → ลบพร้อมเพย์ */
export const clearClosedShops = (env: Pick<Env, "DB">) =>
  env.DB.prepare(
    `UPDATE shops SET promptpay_id = '', promptpay_name = '', bank_account = NULL, bank_holder = NULL WHERE closed_at IS NOT NULL AND promptpay_id != ''
       AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.shop_id = shops.id AND ${DUE_SQL})`
  );
