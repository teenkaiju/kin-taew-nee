import { archivedDetail } from "./archive.ts";
import type { Env, Order, Shop, User } from "../types.ts";
import { now } from "./auth.ts";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function orderCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(5));
  return [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

export function pickupCode(): string {
  return String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, "0");
}

/** สถานะถัดไปเมื่อร้านกด "ไปขั้นต่อไป" แยกตามวิธีรับ */
export const NEXT_STATUS: Record<Order["method"], Partial<Record<Order["status"], Order["status"]>>> = {
  pickup: { preparing: "ready", ready: "completed" },
  delivery: { preparing: "delivering", delivering: "delivered", delivered: "completed" },
  dinein: { preparing: "served", served: "completed" },
};

/** สถานะที่ลูกค้ากด "ได้รับแล้ว" ได้ */
export const CUSTOMER_CAN_COMPLETE: Order["status"][] = ["ready", "delivered", "served"];

/** มีคนเปลี่ยนสถานะไปก่อนระหว่างที่กด (อีกฝั่งยกเลิก รับ หรือกดซ้ำ): ตอบ 409 พร้อมข้อความนี้ */
export const ORDER_MOVED = "สถานะออเดอร์เปลี่ยนไปแล้ว รีเฟรชดูอีกครั้ง";

/**
 * เงื่อนไข "ออเดอร์ยังอยู่สถานะที่อ่านมา" สำหรับคำสั่งอื่นใน batch เดียวกับการเปลี่ยนสถานะ (bind: order id)
 * วางคำสั่งพวกนั้นไว้ก่อน UPDATE สถานะ แล้วทั้งชุดจะทำหรือไม่ทำพร้อมกัน
 */
export const orderStillIn = (...statuses: Order["status"][]) => `EXISTS (SELECT 1 FROM orders WHERE id = ? AND ${statusIn(statuses)})`;
/** สถานะเรื่อง "เงินไม่เข้า" ของออเดอร์ในตาราง orders ที่กำลังถาม (null = ไม่เคยแจ้ง · ออเดอร์ละเรื่องเดียว) */
export const unpaidCaseSql = (orderId: string) => `(SELECT d.status FROM disputes d WHERE d.order_id = ${orderId} AND d.kind = 'payment_not_received')`;
export const statusIn = (statuses: Order["status"][]) => `status IN (${statuses.map((s) => `'${s}'`).join(",")})`;

/** ลูกค้าที่โดนตั้งธง สั่งปกติครบเท่านี้ ธงหายเอง */
export const VERIFY_CLEAR = 5;

/** ออเดอร์สำเร็จ 1 ครั้ง: ลูกค้าที่โดนตั้งธง ครบ VERIFY_CLEAR ออเดอร์ไม่มีปัญหา → กลับเป็นปกติ · only = นับเฉพาะเมื่อออเดอร์ยังอยู่สถานะนี้ */
export function countCleanOrder(env: Env, customerId: string, only?: { order: string; in: Order["status"][] }) {
  return env.DB.prepare(
    `UPDATE users SET clean_orders_since_flag = clean_orders_since_flag + 1,
       verify_mode = CASE WHEN verify_mode = 1 AND clean_orders_since_flag + 1 >= ? THEN 0 ELSE verify_mode END
     WHERE id = ?${only ? ` AND ${orderStillIn(...only.in)}` : ""}`
  ).bind(VERIFY_CLEAR, customerId, ...(only ? [only.order] : []));
}

/** QR หมดอายุแล้วแต่ยังไม่แนบสลิป → awaiting_slip (ทำแบบ lazy ตอนอ่าน) */
export async function refreshExpiry(env: Env, order: Order): Promise<Order> {
  // จ่ายตรงกับร้านไม่มี QR หมดอายุ (ลูกค้าสแกน QR ถุงเงินของร้าน)
  if (order.status === "pending_payment" && order.pay_method !== "payshop" && order.qr_expires_at <= now()) {
    await env.DB.prepare("UPDATE orders SET status = 'awaiting_slip', updated_at = ? WHERE id = ? AND status = 'pending_payment'").bind(now(), order.id).run();
    return { ...order, status: "awaiting_slip" };
  }
  return order;
}

export async function loadOrderItems(env: Env, orderId: string) {
  const { results } = await env.DB.prepare("SELECT id, menu_item_id, name, price, qty, options_text, note, choices FROM order_items WHERE order_id = ?")
    .bind(orderId)
    .all<{ choices: string | null }>();
  // ทุกออเดอร์มีรายการอาหาร: ไม่เจอ = ย้ายเข้าคลังแล้ว (ออเดอร์เกิน 90 วัน)
  const rows = results.length ? results : ((await archivedDetail(env, orderId))?.items ?? []);
  return rows.map((r) => ({ ...r, choices: r.choices ? (JSON.parse(r.choices) as string[]) : [] }));
}

/** มุมมองออเดอร์ที่ส่งออก API (ไม่ส่ง slip_key ภายใน) */
export function orderView(o: Order) {
  // ผู้ชวน/โค้ดแพลตฟอร์ม/รอบโอนคืน เป็นข้อมูลภายใน ไม่ส่งออกไป (ส่ง platform_discount ให้เห็นว่าร้านได้เต็มราคา)
  const {
    slip_key,
    qr_payload,
    slip_check,
    invited_by: _i,
    platform_code_id: _p,
    payback_id: _b,
    chat_cleared_customer: _cc,
    chat_cleared_shop: _cs,
    archived_at: _a,
    items_text: _it,
    items_count: _ic,
    rest_slip_key,
    rest_trans_ref: _rt,
    rest_bank: _rb,
    ...rest
  } = o as Order & { items_text?: string | null; items_count?: number | null };
  const check = slip_check ? JSON.parse(slip_check) : null;
  if (check?.bank) delete check.bank.mark;
  return {
    ...rest,
    has_slip: Boolean(slip_key),
    has_rest_slip: Boolean(rest_slip_key),
    slip_check: check,
    qr_active: o.status === "pending_payment" && o.pay_method !== "payshop" && o.qr_expires_at > now(),
  };
}

/** ฝั่งลูกค้า: ไม่บอกว่ารูปสลิปขัดกับ QR หรือเวลาข้อไหน */
export function customerOrderView(o: Order) {
  const v = orderView(o);
  if (v.slip_check) {
    delete v.slip_check.cross;
    delete v.slip_check.image_qr;
    delete v.slip_check.bank;
    delete v.slip_check.reused;
    // บอกแค่ว่าจ่ายมาเท่าไร ขาดเท่าไร และส่งสลิปแล้วหรือยัง
    const r = v.slip_check.rest;
    if (r) v.slip_check.rest = { paid: r.paid, due: r.due, sent: !!r.sent, done: r.state === "ok" };
    delete v.slip_check.transfer;
  }
  return v;
}

/** โหลดออเดอร์พร้อมบอกว่าผู้ใช้เป็นใครกับออเดอร์นี้ (ลูกค้า / เจ้าของร้าน / แอดมิน) */
export async function loadOrderFor(
  c: { env: Env; var: { user: User | null } },
  id: string,
  opts: { staff?: boolean; courier?: boolean } = {}
): Promise<{ order: Order; shop: Shop; role: "customer" | "shop" | "admin"; courier: boolean } | null> {
  const user = c.var.user;
  if (!user) return null;
  // ถามพร้อมกันรอบเดียว: ทุกหน้าของออเดอร์และแชทผ่านตรงนี้
  const [orders, shops] = await c.env.DB.batch<Order & Shop>([
    c.env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(id),
    c.env.DB.prepare("SELECT * FROM shops WHERE id = (SELECT shop_id FROM orders WHERE id = ?)").bind(id),
  ]);
  const order = orders.results[0] as Order | undefined;
  const shop = shops.results[0] as Shop | undefined;
  if (!order || !shop) return null;
  // แอดมินไม่ได้สิทธิ์ดูออเดอร์/สลิป/ยอดเงินของร้าน (ดูได้เฉพาะสลิปที่เจ้าของยินยอมในข้อพิพาท ผ่าน /admin)
  let role: "customer" | "shop" | null = order.customer_id === user.id ? "customer" : shop.owner_id === user.id ? "shop" : null;
  let courier = false;
  // พนักงานหน้าร้าน/ครัว ตอบแชทและดูสลิปแทนร้านได้ (เฉพาะ route ที่ส่ง staff: true)
  if (!role && opts.staff) {
    const st = await c.env.DB.prepare("SELECT role FROM shop_staff WHERE shop_id = ? AND user_id = ? AND removed_at IS NULL")
      .bind(shop.id, user.id)
      .first<{ role: string }>();
    // พนักงานส่งคุยในแชตออเดอร์ได้เฉพาะออเดอร์ที่ร้านมอบให้ตัวเองส่ง (แทนการโทรหาลูกค้า)
    if (st && (st.role === "front" || (opts.courier && st.role === "delivery" && order.courier_id === user.id))) {
      role = "shop";
      courier = st.role === "delivery";
    }
  }
  if (!role) return null;
  return { order: await refreshExpiry(c.env, order), shop, role, courier };
}
