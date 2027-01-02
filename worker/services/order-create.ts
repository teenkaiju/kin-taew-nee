/**
 * สั่งอาหาร: คิดราคาตะกร้า แล้วบันทึกออเดอร์ · ตัวรับคำขออยู่ใน routes/customer.ts
 */
import { withBusy } from "../../shared/busy.ts";
import { dietNote, parseDiet } from "../../shared/diet.ts";
import { isShopOpen } from "../../shared/hours.ts";
import { applyPromos, comboIdOf, type ComboConfig, type PromoLine } from "../../shared/promo.ts";
import { notSuspendedSql } from "../../shared/shop-hold.ts";
import { normalizeTableLabel } from "../../shared/table.ts";
import { bkkDay } from "../lib/bkk-time.ts";
import { computeDeliveryFee, parseDeliveryConfig, roadDistanceKm } from "../lib/delivery-fee.ts";
import { priceSelection } from "../lib/menu-options.ts";
import { promptPayPayload } from "../lib/promptpay.ts";
import { seal, unseal } from "../lib/vault.ts";
import type { Env, Order, Shop, User } from "../types.ts";
import { newId, now } from "./auth.ts";
import { customerCodeOver } from "./customer-codes.ts";
import { applyCode } from "./discounts.ts";
import { applyPlatformCode, type PlatformApplied } from "./invite.ts";
import { orderCode, pickupCode } from "./orders.ts";
import { comboable, livePromos } from "./promos.ts";
import { bumpQueue, QUEUE_LAST } from "./queue.ts";
import { openShop, payshopMethods } from "./shops.ts";
import { outIngredients, stockItem } from "./stock.ts";

export type CartInput = {
  shopId: string;
  items: { id: string; qty: number; choices?: string[]; note?: string }[];
  method: Order["method"];
  lat?: number;
  lng?: number;
  phone?: string;
  note?: string;
  /** ชื่อจุดส่งมาจากไหน (แอปรุ่นเก่าไม่ส่ง) */
  placeBy?: string;
  tableLabel?: string;
  /** รหัสรอบโต๊ะ (กินที่ร้าน สั่งเพิ่มหลายรอบ) สร้างจากเครื่องลูกค้า */
  tableSession?: string;
  /** นัดรับ: เวลาเริ่มช่วง (unix) เฉพาะรับที่ร้าน · ไม่ส่ง = รับเร็วที่สุด */
  pickupAt?: number;
  /** ลูกค้าเข้าร้านจากการ์ดโฆษณาในรายการร้าน (คิดค่าโฆษณาเมื่อออเดอร์สำเร็จ) */
  fromAd?: boolean;
  /** ลูกค้าติ๊ก "จำเบอร์นี้ไว้ใช้ครั้งหน้า" */
  savePhone?: boolean;
  /** โค้ดส่วนลดของร้าน (1 โค้ดต่อออเดอร์) */
  discountCode?: string;
  /** ส่งข้อมูลการกิน (แพ้อาหาร ระดับเผ็ด) ที่ตั้งไว้ในบัญชีให้ร้านในออเดอร์นี้ */
  sendDiet?: boolean;
  /** promptpay = QR พร้อมเพย์ + สลิป (ค่าเริ่มต้น), payshop = จ่ายตรงกับร้านผ่านเป๋าตัง */
  payMethod?: "promptpay" | "payshop";
};

/** คิดราคาตะกร้า: เมนู โปร ค่าส่ง โค้ด · error = สั่งไม่ได้ พร้อมข้อความบอกลูกค้า */
export async function priceCart(env: Env, input: CartInput, userId: string | null) {
  const raw = await env.DB.prepare(`SELECT * FROM shops WHERE id = ? AND status = 'approved' AND ${notSuspendedSql()}`).bind(input.shopId).first<Shop>();
  if (!raw) return { error: "ไม่พบร้าน" } as const;
  const shop = withBusy(await openShop(env, raw), now());
  if (!isShopOpen(shop, now())) return { error: "ร้านปิดอยู่ตอนนี้" } as const;
  if (input.method === "delivery" && raw.accept_delivery && !shop.accept_delivery) return { error: "ร้านพักการส่งชั่วคราว เลือกรับที่ร้านหรือกินที่ร้านได้" } as const;
  const methodOk = { pickup: shop.accept_pickup, delivery: shop.accept_delivery, dinein: shop.accept_dinein }[input.method];
  if (!methodOk) return { error: "ร้านไม่ได้เปิดรับวิธีนี้" } as const;
  const lines = (input.items ?? []).filter((l) => Number.isInteger(l.qty) && l.qty > 0 && l.qty <= 50);
  if (!lines.length) return { error: "ตะกร้าว่าง" } as const;

  // โปรที่ใช้ได้ตอนนี้ (คอมโบคิดเป็นราคาบรรทัด ที่เหลือคิดเป็นส่วนลด)
  const live = await livePromos(env, shop.id, now());
  const comboById = new Map(live.filter((p) => p.kind === "combo").map((p) => [p.id, p]));
  const comboIds = [...new Set(lines.map((l) => comboIdOf(l.id)).filter((x): x is string => !!x))];
  for (const cid of comboIds) if (!comboById.has(cid)) return { error: "โปรชุดในตะกร้าหมดเวลาแล้ว ลบออกแล้วสั่งใหม่" } as const;
  const ids = [
    ...new Set([
      ...lines.filter((l) => !comboIdOf(l.id)).map((l) => l.id),
      ...comboIds.flatMap((cid) => (comboById.get(cid)!.config as ComboConfig).items.map((x) => x.id)),
    ]),
  ];
  const { results: menu } = ids.length
    ? await env.DB.prepare(
        `SELECT id, name, price, available, options, ingredients FROM menu_items WHERE shop_id = ? AND deleted_at IS NULL AND id IN (${ids.map(() => "?").join(",")})`
      )
        .bind(shop.id, ...ids)
        .all<{ id: string; name: string; price: number; available: number; options: string; ingredients: string }>()
    : { results: [] };
  const out = await outIngredients(env, [shop.id]);
  const byId = new Map(menu.map((m) => [m.id, stockItem(m, out)]));
  const priced = [];
  const promoLines: PromoLine[] = [];
  for (const l of lines) {
    const note = typeof l.note === "string" ? l.note.trim().slice(0, 100) || null : null;
    const cid = comboIdOf(l.id);
    if (cid) {
      const p = comboById.get(cid)!;
      const cfg = p.config as ComboConfig;
      const parts = cfg.items.map((x) => ({ ...x, m: byId.get(x.id) }));
      if (parts.some((x) => !x.m)) return { error: `${p.name}: มีเมนูในชุดที่ไม่มีแล้ว` } as const;
      const gone = parts.find((x) => !x.m!.available || !comboable(x.m!));
      if (gone) return { error: `${p.name}: ${gone.m!.name} หมดแล้ว` } as const;
      const text = parts.map((x) => (x.qty > 1 ? `${x.m!.name} ×${x.qty}` : x.m!.name)).join(" + ");
      priced.push({ id: l.id, name: p.name, available: 1, price: cfg.price, qty: l.qty, options_text: text, note, choices: [] as string[] });
      continue;
    }
    const m = byId.get(l.id);
    if (!m) return { error: "มีเมนูที่ไม่มีแล้วในตะกร้า" } as const;
    if (!m.available) return { error: `${m.name} หมดแล้ว` } as const;
    const sel = priceSelection(m.options, Array.isArray(l.choices) ? l.choices.slice(0, 40).map(String) : []);
    if ("error" in sel) return { error: `${m.name}: ${sel.error}` } as const;
    const choices = Array.isArray(l.choices) ? l.choices.slice(0, 40).map(String).sort() : [];
    priced.push({ id: m.id, name: m.name, available: m.available, price: m.price + sel.extra, qty: l.qty, options_text: sel.text, note, choices });
    promoLines.push({ id: m.id, base: m.price, qty: l.qty });
  }
  const subtotal = priced.reduce((s, l) => s + l.price * l.qty, 0);
  // โปรเมนู/แถม หักก่อนคิดค่าส่ง (ขั้นค่าส่งและขั้นต่ำใช้ค่าอาหารหลังหักโปรเมนู)
  const itemOnly = applyPromos(live, promoLines, subtotal, 0);
  const foodAfterItems = subtotal - itemOnly.itemSaving;

  let deliveryFee = 0;
  let distanceM: number | null = null;
  let nextFreeAt: number | null = null;
  if (input.method === "delivery") {
    if (typeof input.lat !== "number" || typeof input.lng !== "number") return { error: "กรุณาปักหมุดจุดส่ง", needsPin: true } as const;
    if (shop.lat == null || shop.lng == null) return { error: "ร้านยังไม่ได้ตั้งตำแหน่งร้าน" } as const;
    const km = roadDistanceKm(shop.lat, shop.lng, input.lat, input.lng, Number(env.ROAD_FACTOR) || 1.3);
    distanceM = Math.round(km * 1000);
    const fee = computeDeliveryFee(parseDeliveryConfig(shop.delivery_config), foodAfterItems, km);
    if (!fee.ok) {
      const msg =
        fee.reason === "below_min_order"
          ? `ร้านส่งขั้นต่ำ ${(fee.minOrder! / 100).toLocaleString("th-TH")}฿`
          : fee.reason === "too_far"
            ? `ไกลเกินระยะส่งของร้าน (ไม่เกิน ${fee.maxKm} กม.)`
            : "ร้านยังไม่ได้ตั้งค่าส่ง";
      return { error: msg, distanceM } as const;
    }
    deliveryFee = fee.fee;
    nextFreeAt = fee.nextFreeAt;
  }
  const payMethod = input.payMethod === "payshop" ? "payshop" : "promptpay";
  if (payMethod === "payshop") {
    const ps = payshopMethods(shop);
    if (!ps) return { error: "ร้านนี้ไม่ได้เปิดจ่ายผ่านเป๋าตัง" } as const;
    if (input.method === "delivery") return { error: "จ่ายตรงกับร้านใช้ได้เฉพาะรับที่ร้านและกินที่ร้าน" } as const;
    if (!ps[input.method]) return { error: "ร้านไม่ได้เปิดจ่ายผ่านเป๋าตังกับวิธีรับนี้" } as const;
  }
  // ซื้อครบลด / ส่งฟรี (ใช้ค่าส่งจริงเทียบความคุ้ม)
  const promo = applyPromos(live, promoLines, subtotal, deliveryFee);
  if (promo.freeDelivery) {
    deliveryFee = 0;
    nextFreeAt = null;
  }
  const promoDiscount = promo.itemSaving + promo.spendSaving;
  const promoText =
    promo.applied
      .map((a) => a.name)
      .join(", ")
      .slice(0, 200) || null;
  // โค้ดส่วนลด: ลดจากค่าอาหารหลังหักโปร (ไม่รวมค่าส่ง) · ใช้ไม่ได้ = แจ้งเหตุผล แต่ยังคิดราคาปกติให้ดูได้
  // ไม่ใช่โค้ดร้าน → ลองเป็นโค้ดของแพลตฟอร์ม (รหัสชวนเพื่อน / โค้ดรางวัล ใช้ได้ทุกร้าน · แพลตฟอร์มออกส่วนลด ร้านได้เต็มราคา)
  let discount = 0;
  let discountCode: { id: string; code: string } | null = null;
  let discountError: string | null = null;
  let platform: PlatformApplied | null = null;
  if (typeof input.discountCode === "string" && input.discountCode.trim()) {
    const d = await applyCode(env, shop.id, input.discountCode, userId, subtotal - promoDiscount, now());
    if ("error" in d) {
      const p = d.notFound ? await applyPlatformCode(env, input.discountCode, userId, subtotal - promoDiscount, now(), shop.id) : null;
      if (p && "error" in p) discountError = p.error;
      else if (p) {
        platform = p;
        discount = p.amount;
      } else discountError = d.error;
    } else {
      discount = d.amount;
      discountCode = { id: d.code.id, code: d.code.code };
    }
  }
  return {
    shop,
    priced,
    subtotal,
    deliveryFee,
    distanceM,
    nextFreeAt,
    payMethod,
    promoDiscount,
    promoText,
    promoApplied: promo.applied,
    freeDelivery: promo.freeDelivery,
    discount,
    discountCode,
    discountError,
    platform,
    total: subtotal - promoDiscount - discount + deliveryFee,
  } as const;
}

/** QR พร้อมเพย์ของออเดอร์อยู่ได้กี่วินาที */
const qrTtl = (env: Env) => (Number(env.QR_TTL_MIN) || 10) * 60;

type PricedCart = Exclude<Awaited<ReturnType<typeof priceCart>>, { error: string }>;
type NewOrder = { input: CartInput; cart: PricedCart; user: User; phone: string; pickupAt: number | null; t: number };

/** บันทึกออเดอร์กับเมนูในชุดเดียว · ออเดอร์ฟรีเข้าคิวเลย · null = โค้ดแพลตฟอร์มมีคนใช้ครบไปก่อน ไม่มีออเดอร์เกิดขึ้น */
export async function saveOrder(env: Env, { input, cart: r, user, phone, pickupAt, t }: NewOrder): Promise<{ id: string; code: string; free: boolean } | null> {
  const id = newId();
  const ttl = qrTtl(env);
  const code = orderCode();
  // ยอด 0 บาท (เมนูฟรีล้วน หรือส่วนลดหักหมด): ไม่มีอะไรให้จ่าย ไปรอร้านรับเลย (เจ้าของตัดสิน 26 ธ.ค. 2569)
  const free = r.total === 0;
  const stmts = [
    env.DB.prepare(
      `INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, delivery_fee, total, phone,
        delivery_lat, delivery_lng, delivery_note, distance_m, table_label, table_session, pickup_code, qr_payload, qr_expires_at, created_at, updated_at, pickup_at,
        discount, discount_code_id, discount_code, pay_method, promo_discount, promo_text,
        platform_discount, platform_code_id, invited_by, diet_note, place_by)
       VALUES (?, ?, ?, ?, ?, 'pending_payment', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      id,
      code,
      r.shop.id,
      user.id,
      input.method,
      r.subtotal,
      r.deliveryFee,
      r.total,
      phone || null,
      input.method === "delivery" ? input.lat : null,
      input.method === "delivery" ? input.lng : null,
      (input.note ?? "").slice(0, 200) || null,
      r.distanceM,
      input.method === "dinein" ? normalizeTableLabel(input.tableLabel) : null,
      input.method === "dinein" && /^[A-Za-z0-9-]{8,40}$/.test(input.tableSession ?? "") ? input.tableSession : null,
      input.method === "pickup" ? pickupCode() : null,
      // จ่ายตรงกับร้าน: ไม่มี QR พร้อมเพย์ (ลูกค้าสแกน QR ถุงเงินของร้านเอง)
      await seal(env, free || r.payMethod === "payshop" ? "" : promptPayPayload(r.shop.promptpay_id, r.total)),
      r.payMethod === "payshop" ? t : t + ttl,
      t,
      t,
      pickupAt,
      r.discount,
      r.discountCode?.id ?? null,
      r.discountCode?.code ?? r.platform?.code ?? null,
      free ? "promptpay" : r.payMethod,
      r.promoDiscount,
      r.promoText,
      r.platform?.amount ?? 0,
      r.platform?.codeId ?? null,
      r.platform?.invitedBy ?? null,
      // ข้อมูลการกิน: ส่งเฉพาะเมื่อลูกค้าเลือก "ส่งข้อมูลการกินให้ร้าน" ในออเดอร์นี้
      input.sendDiet === true ? dietNote(parseDiet(user.diet_json)) : null,
      input.method === "delivery" && ["typed", "search", "near"].includes(input.placeBy ?? "") ? input.placeBy : null
    ),
    ...r.priced.map((l) =>
      env.DB.prepare(
        "INSERT INTO order_items (id, order_id, menu_item_id, name, price, qty, options_text, note, choices) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(newId(), id, l.id, l.name, l.price, l.qty, l.options_text, l.note, l.choices.length ? JSON.stringify(l.choices) : null)
    ),
  ];
  // auto_passed: แอปร้านรุ่นเก่าที่ไม่รู้จัก free จะขึ้นปุ่มรับออเดอร์ได้เลย ไม่ถามหาสลิป
  if (free)
    stmts.push(
      bumpQueue(env, r.shop.id, t),
      env.DB.prepare(
        `UPDATE orders SET status = 'slip_review', paid_claimed_at = ?, slip_check = ?, queue_no = ${QUEUE_LAST} WHERE id = ? AND status = 'pending_payment'`
      ).bind(t, JSON.stringify({ free: true, auto_passed: true, verdict: "pass" }), r.shop.id, bkkDay(t), id)
    );
  await env.DB.batch(stmts);
  if (r.platform?.codeId && (await customerCodeOver(env, r.platform.codeId, id, t))) {
    await env.DB.batch([env.DB.prepare("DELETE FROM order_items WHERE order_id = ?").bind(id), env.DB.prepare("DELETE FROM orders WHERE id = ?").bind(id)]);
    return null;
  }
  return { id, code, free };
}

/** ออก QR ใหม่ให้ออเดอร์เดิม ราคาเดิม · คืนเวลาหมดอายุใหม่ หรือ null = ออเดอร์เปลี่ยนไปก่อน */
export async function renewQr(env: Env, o: Order, shop: Shop, t: number): Promise<number | null> {
  const until = t + qrTtl(env);
  const r = await env.DB.prepare(
    "UPDATE orders SET status = 'pending_payment', qr_payload = ?, qr_expires_at = ?, updated_at = ? WHERE id = ? AND status IN ('pending_payment','awaiting_slip') AND paid_claimed_at IS NULL"
  )
    .bind(await seal(env, promptPayPayload((await unseal(env, shop.promptpay_id)) ?? "", o.total)), until, t, o.id)
    .run();
  return r.meta.changes ? until : null;
}
