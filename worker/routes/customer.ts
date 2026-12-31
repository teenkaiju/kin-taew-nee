import { extrasOf, receiptOf } from "../services/receipt.ts";
import { orderChats } from "../services/pick.ts";
import { deviceOf } from "./ads.ts";
import { groupsByShop } from "../services/food-index.ts";
import { isCustomerBlocked } from "../services/blocks.ts";
import { openChat, openChatRows } from "../lib/chat-crypt.ts";
import { Hono, type Context } from "hono";
import { renderSVG } from "uqr";
import type { AppEnv, Order, Shop } from "../types.ts";
import { newId, now, requireUser } from "../services/auth.ts";
import { computeDeliveryFee, parseDeliveryConfig, roadDistanceKm } from "../lib/delivery-fee.ts";
import { promptPayPayload } from "../lib/promptpay.ts";
import { deliverySummary, imageUrl, openShop, publicShop } from "../services/shops.ts";
import { notifyShopTeam } from "../services/staff.ts";
import {
  CUSTOMER_CAN_COMPLETE,
  countCleanOrder,
  loadOrderFor,
  loadOrderItems,
  orderCode,
  customerOrderView,
  orderView,
  pickupCode,
} from "../services/orders.ts";
import { takeSlip } from "../services/slip-intake.ts";
import { askBankForShop, bankDecides } from "../services/slip-bank.ts";
import { restPaid, withBank, type SlipRest } from "../../shared/slip-bank.ts";
import { recheckLater } from "../services/slip-recheck.ts";
import { addStrike, strikeOf } from "../services/slip-memory.ts";
import { bkkDate, bkkTime, slipCheck, slipDate, slipDateMatches } from "../../shared/slip.ts";
import { amountMatches } from "../../shared/slip-amount.ts";
import { readSlipText } from "../../shared/slip-read.ts";
import { crossBad, crossCheck, transferTime } from "../../shared/slip-cross.ts";
import { listedSql, notSuspendedSql } from "../../shared/shop-hold.ts";
import { bkkYmd, closureOn, methodsOff, parseClosures, partClosureAt } from "../../shared/closures.ts";
import { readSlip } from "../services/slip-ocr.ts";
import { claimSlipRef, findSlipOwner, refuseSlipRef, slipRefKeys, wasRefused } from "../services/slip-refs.ts";
import { seal, unseal } from "../lib/vault.ts";
import { getSlip, isImageBytes, maxSlipBytes, putSlip, thumbKeys } from "../services/storage.ts";
import { priceSelection } from "../lib/menu-options.ts";
import { outIngredients, stockItem } from "../services/stock.ts";
import { markAdOrder, markBannerOrder, sponsoredShopIds } from "../services/ads.ts";
import { isShopOpen } from "../../shared/hours.ts";
import { notify, slipPassedNote } from "../services/notify.ts";
import { chatGate } from "./engage.ts";
import { teamPeek, teamUnreadForCustomer } from "../services/team-chat.ts";
import { disputeNote, notifyAdmins } from "../services/admin-alerts.ts";
import { rateLimit } from "../services/ratelimit.ts";
import {
  refreshRefund,
  refundForCustomer,
  closeRefund,
  loadSavedRefundAccount,
  refundChatEnds,
  refundKeepsChatSql,
  saveRefundAccount,
  type Refund,
} from "../services/refunds.ts";
import { parseRefundAccount, type RefundAccount } from "../lib/refund-account.ts";
import { QUEUE_LAST, bumpQueue, orderQueue, queueCounts, shopQueueCount } from "../services/queue.ts";
import { liveOf, syncLive } from "../services/live.ts";
import { refundDue } from "../services/refund-due.ts";
import { customerAskUnread, customerAsks } from "../services/ask.ts";
import { canRenewQr } from "../../shared/live.ts";
import { pickupSlots } from "../../shared/queue.ts";
import { bkkDay, bkkMonth, monthStart, nextMonth } from "../lib/bkk-time.ts";
import { applyCode, publicCodes } from "../services/discounts.ts";
import { applyPlatformCode, onPlatformOrderCompleted, type PlatformApplied } from "../services/invite.ts";
import { customerCodeOver } from "../services/customer-codes.ts";
import { dietNote, parseDiet } from "../../shared/diet.ts";
import { comboable, livePromos, publicPromos } from "../services/promos.ts";
import { applyPromos, comboIdOf, type ComboConfig, type PromoLine } from "../../shared/promo.ts";
import { payshopMethods } from "../services/shops.ts";
import { demoOrderError } from "../services/demo.ts";
import { CUSTOMER_TERMS_VERSION } from "../../shared/terms.ts";
import { normalizeTableLabel } from "../../shared/table.ts";
import { withBusy } from "../../shared/busy.ts";

const customer = new Hono<AppEnv>();

// ---------- ร้านและเมนู (ไม่ต้อง login) ----------
/** รายการร้าน (หน้าแรก) จากแถวใน shops */
async function shopSummaries(env: AppEnv["Bindings"], rows: Shop[]) {
  const [sponsored, queues, groups] = await Promise.all([sponsoredShopIds(env), queueCounts(env, now()), groupsByShop(env)]);
  return rows.map((s) => ({
    ...publicShop(s),
    groups: groups(s),
    delivery_summary: deliverySummary(s.delivery_config),
    sponsored: sponsored.has(s.id),
    queue_count: queues.get(s.id) ?? 0,
    demo: Boolean(s.demo_only),
  }));
}

customer.get("/shops", async (c) => {
  // ร้านที่ค้างค่าแพลตฟอร์มเกินกำหนดไม่แสดงในรายการ (เข้าลิงก์ร้านตรงยังได้) · ร้านทดลองไม่แสดง (คำตอบนี้แคชร่วมกันทุกคน)
  const { results } = await c.env.DB.prepare(
    `SELECT * FROM shops WHERE status = 'approved' AND fee_overdue = 0 AND demo_only = 0 AND ${listedSql()} ORDER BY name`
  ).all<Shop>();
  return c.json({ shops: await shopSummaries(c.env, results) });
});

// ร้านทดลอง: เฉพาะบัญชีทดลอง (ไม่แคช เพราะขึ้นกับผู้ใช้)
customer.get("/demo/shops", requireUser, async (c) => {
  if (!c.var.user!.is_demo) return c.json({ shops: [] });
  const { results } = await c.env.DB.prepare("SELECT * FROM shops WHERE status = 'approved' AND demo_only = 1 ORDER BY name").all<Shop>();
  return c.json({ shops: await shopSummaries(c.env, results) });
});

customer.get("/shops/:id", async (c) => {
  const shop = await c.env.DB.prepare(`SELECT * FROM shops WHERE id = ? AND status = 'approved' AND ${notSuspendedSql()}`)
    .bind(c.req.param("id"))
    .first<Shop>();
  if (!shop) return c.json({ error: "ไม่พบร้าน" }, 404);
  const [cats, items, out, queueCount, live] = await Promise.all([
    c.env.DB.prepare("SELECT id, name FROM menu_categories WHERE shop_id = ? ORDER BY sort, name").bind(shop.id).all(),
    c.env.DB.prepare(
      "SELECT id, category_id, name, description, price, available, options, ingredients, image_key FROM menu_items WHERE shop_id = ? AND deleted_at IS NULL ORDER BY sort, name"
    )
      .bind(shop.id)
      .all<any>(),
    outIngredients(c.env, [shop.id]),
    shopQueueCount(c.env, shop.id, now()),
    livePromos(c.env, shop.id, now()),
  ]);
  const menuItems = items.results.map(({ image_key, ...i }: any) => {
    const st = stockItem(i as { available: number; options: string; ingredients: string }, out);
    return {
      ...i,
      available: st.available,
      ingredients: undefined,
      image_url: imageUrl(image_key),
      options: st.options.map((g) => ({ ...g, choices: g.choices.map(({ ingredients: _c, ...ch }) => ch) })),
    };
  });
  return c.json({
    shop: { ...publicShop(shop), delivery_summary: deliverySummary(shop.delivery_config), queue_count: queueCount },
    // หมวดว่างไม่ส่งไป
    categories: (cats.results as { id: string }[]).filter((x) => menuItems.some((i: any) => i.category_id === x.id)),
    // ลูกค้าไม่ต้องรู้ว่าวัตถุดิบตัวไหน เห็นแค่ "หมด" ที่เมนู/ตัวเลือก
    items: menuItems,
    ...publicPromos(live, menuItems),
  });
});

// ช่วงนัดรับที่เลือกได้วันนี้ (ไม่แคช เพราะที่ว่างเปลี่ยนทุกออเดอร์)
customer.get("/shops/:id/slots", async (c) => {
  const shop = await c.env.DB.prepare(`SELECT * FROM shops WHERE id = ? AND status = 'approved' AND ${notSuspendedSql()}`)
    .bind(c.req.param("id"))
    .first<Shop>();
  if (!shop) return c.json({ error: "ไม่พบร้าน" }, 404);
  return c.json({ slots: await openSlots(c.env, shop, now()) });
});

/** ช่วงนัดรับพร้อมที่ว่าง (นับออเดอร์ที่ยังไม่ยกเลิก/ปฏิเสธ และไม่ใช่ออเดอร์ที่ทิ้งไว้ไม่จ่ายเกิน 30 นาที) */
async function openSlots(env: AppEnv["Bindings"], raw: Shop, t: number) {
  const shop = withBusy(raw, t);
  if (!shop.accept_pickup || !(shop.slot_capacity ?? 0)) return [];
  // วันหยุดที่ตั้งไว้: ไม่มีช่วงนัดรับ (นัดได้แค่วันนี้)
  const off = parseClosures(shop.closures ?? null);
  if (closureOn(off, bkkYmd(t))) return [];
  const { results } = await env.DB.prepare(
    `SELECT pickup_at, COUNT(*) AS n FROM orders
     WHERE shop_id = ? AND pickup_at >= ? AND status NOT IN ('cancelled','rejected')
       AND NOT (status IN ('pending_payment','awaiting_slip') AND created_at < ?)
     GROUP BY pickup_at`
  )
    .bind(shop.id, t - 3600, t - 30 * 60)
    .all<{ pickup_at: number; n: number }>();
  const taken: Record<number, number> = {};
  for (const r of results) taken[r.pickup_at] = r.n;
  // ช่วงที่หยุดหรืองดรับที่ร้านไว้ นัดไม่ได้
  return pickupSlots(shop, t, shop.slot_capacity ?? 0, taken).filter((x) => !partClosureAt(off, x.at) && !methodsOff(off, x.at).includes("pickup"));
}

// รูปร้าน/เมนู (สาธารณะ แคชได้นาน เพราะชื่อไฟล์เป็น hash)
customer.get("/img/*", async (c) => {
  const key = c.req.path.replace(/^\/api\/img\//, "");
  if (!/^images\/[a-z0-9/_-]+\.(jpeg|png|webp|svg)$/i.test(key)) return c.text("not found", 404);
  // ?s=sm = รูปเล็กสำหรับการ์ด · รูปเก่าที่ยังไม่มีรูปเล็กใช้รูปเต็มแทน (แคชสั้น)
  let obj = null;
  let thumbMissing = false;
  if (c.req.query("s") === "sm") {
    for (const k of thumbKeys(key)) if ((obj = await getSlip(c.env, k))) break;
    thumbMissing = !obj;
  }
  obj ??= await getSlip(c.env, key);
  if (!obj) return c.text("not found", 404);
  return c.body(obj.body, 200, {
    "Content-Type": obj.contentType,
    "Cache-Control": thumbMissing ? "public, max-age=86400" : "public, max-age=31536000, immutable",
    // ภาพประกอบ SVG ของระบบ: ห้ามรันสคริปต์ถ้ามีคนเปิดไฟล์ตรง ๆ
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    "X-Content-Type-Options": "nosniff",
  });
});

// ---------- คำนวณราคา / สร้างออเดอร์ ----------
type CartInput = {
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
  /** โค้ดส่วนลดของร้าน (1 โค้ดต่อออเดอร์) */
  discountCode?: string;
  /** ส่งข้อมูลการกิน (แพ้อาหาร ระดับเผ็ด) ที่ตั้งไว้ในบัญชีให้ร้านในออเดอร์นี้ */
  sendDiet?: boolean;
  /** promptpay = QR พร้อมเพย์ + สลิป (ค่าเริ่มต้น), payshop = จ่ายตรงกับร้านผ่านเป๋าตัง */
  payMethod?: "promptpay" | "payshop";
};

async function priceCart(c: { env: AppEnv["Bindings"] }, input: CartInput, userId: string | null) {
  const raw = await c.env.DB.prepare(`SELECT * FROM shops WHERE id = ? AND status = 'approved' AND ${notSuspendedSql()}`).bind(input.shopId).first<Shop>();
  if (!raw) return { error: "ไม่พบร้าน" } as const;
  const shop = withBusy(await openShop(c.env, raw), now());
  if (!isShopOpen(shop, now())) return { error: "ร้านปิดอยู่ตอนนี้" } as const;
  if (input.method === "delivery" && raw.accept_delivery && !shop.accept_delivery) return { error: "ร้านพักการส่งชั่วคราว เลือกรับที่ร้านหรือกินที่ร้านได้" } as const;
  const methodOk = { pickup: shop.accept_pickup, delivery: shop.accept_delivery, dinein: shop.accept_dinein }[input.method];
  if (!methodOk) return { error: "ร้านไม่ได้เปิดรับวิธีนี้" } as const;
  const lines = (input.items ?? []).filter((l) => Number.isInteger(l.qty) && l.qty > 0 && l.qty <= 50);
  if (!lines.length) return { error: "ตะกร้าว่าง" } as const;

  // โปรที่ใช้ได้ตอนนี้ (คอมโบคิดเป็นราคาบรรทัด ที่เหลือคิดเป็นส่วนลด)
  const live = await livePromos(c.env, shop.id, now());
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
    ? await c.env.DB.prepare(
        `SELECT id, name, price, available, options, ingredients FROM menu_items WHERE shop_id = ? AND deleted_at IS NULL AND id IN (${ids.map(() => "?").join(",")})`
      )
        .bind(shop.id, ...ids)
        .all<{ id: string; name: string; price: number; available: number; options: string; ingredients: string }>()
    : { results: [] };
  const out = await outIngredients(c.env, [shop.id]);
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
    const km = roadDistanceKm(shop.lat, shop.lng, input.lat, input.lng, Number(c.env.ROAD_FACTOR) || 1.3);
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
    const d = await applyCode(c.env, shop.id, input.discountCode, userId, subtotal - promoDiscount, now());
    if ("error" in d) {
      const p = d.notFound ? await applyPlatformCode(c.env, input.discountCode, userId, subtotal - promoDiscount, now(), shop.id) : null;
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

customer.post("/quote", async (c) => {
  const input = await c.req.json<CartInput>();
  const r = await priceCart(c, input, c.var.user?.id ?? null);
  if ("error" in r) return c.json(r, 400);
  return c.json({
    subtotal: r.subtotal,
    delivery_fee: r.deliveryFee,
    promo_discount: r.promoDiscount,
    promos: r.promoApplied,
    free_delivery: r.freeDelivery,
    discount: r.discount,
    discount_code: r.discountCode?.code ?? r.platform?.code ?? null,
    // ส่วนลดจากโค้ดแพลตฟอร์ม (รหัสชวนเพื่อน/โค้ดรางวัล) · ร้านได้เต็มราคา
    platform_discount: r.platform?.amount ?? 0,
    discount_error: r.discountError,
    total: r.total,
    distance_m: r.distanceM,
    next_free_at: r.nextFreeAt,
  });
});

customer.post("/orders", requireUser, rateLimit("order", 15, 600), async (c) => {
  const user = c.var.user!;
  const input = await c.req.json<CartInput>();
  // ต้องกดยอมรับข้อกำหนด (ฉบับล่าสุด) และกรอกชื่อ-ชื่อเล่นก่อนสั่ง
  if (!user.is_demo && user.terms_version !== CUSTOMER_TERMS_VERSION) return c.json({ error: "กดยอมรับข้อกำหนดการใช้งานก่อนสั่งอาหาร", needs: "terms" }, 403);
  if (!user.is_demo && !(user.nickname ?? "").trim()) return c.json({ error: "กรอกชื่อ-นามสกุลและชื่อเล่นก่อนเริ่มสั่ง", needs: "profile" }, 403);
  const target = await c.env.DB.prepare("SELECT id, demo_only FROM shops WHERE id = ?")
    .bind(input?.shopId ?? "")
    .first<{ id: string; demo_only: number }>();
  const demoErr = target ? demoOrderError(c, target) : null;
  if (demoErr) return c.json({ error: demoErr }, 403);
  if (target && (await isCustomerBlocked(c.env, target.id, user.id))) return c.json({ error: "ร้านนี้ไม่รับออเดอร์จากบัญชีของคุณ", code: "blocked_by_shop" }, 403);
  const r = await priceCart(c, input, user.id);
  if ("error" in r) return c.json(r, 400);
  if (r.discountError) return c.json({ error: r.discountError }, 400);
  const phone = (input.phone ?? "").replace(/[^\d+]/g, "");
  if (input.method === "delivery" && phone.length < 9) return c.json({ error: "กรุณาใส่เบอร์โทร" }, 400);
  let pickupAt: number | null = null;
  if (input.pickupAt != null) {
    if (input.method !== "pickup") return c.json({ error: "นัดเวลารับได้เฉพาะรับที่ร้าน" }, 400);
    const slot = (await openSlots(c.env, r.shop, now())).find((s) => s.at === input.pickupAt);
    if (!slot) return c.json({ error: "ช่วงเวลานัดรับนี้เลือกไม่ได้แล้ว" }, 409);
    if (slot.left <= 0) return c.json({ error: "ช่วงเวลานี้เต็มแล้ว เลือกช่วงอื่น" }, 409);
    pickupAt = slot.at;
  }

  const id = newId();
  const t = now();
  const ttl = (Number(c.env.QR_TTL_MIN) || 10) * 60;
  const code = orderCode();
  // ยอด 0 บาท (เมนูฟรีล้วน หรือส่วนลดหักหมด): ไม่มีอะไรให้จ่าย ไปรอร้านรับเลย (เจ้าของตัดสิน 26 ธ.ค. 2569)
  const free = r.total === 0;
  const stmts = [
    c.env.DB.prepare(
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
      await seal(c.env, free || r.payMethod === "payshop" ? "" : promptPayPayload(r.shop.promptpay_id, r.total)),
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
      c.env.DB.prepare(
        "INSERT INTO order_items (id, order_id, menu_item_id, name, price, qty, options_text, note, choices) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(newId(), id, l.id, l.name, l.price, l.qty, l.options_text, l.note, l.choices.length ? JSON.stringify(l.choices) : null)
    ),
  ];
  // auto_passed: แอปร้านรุ่นเก่าที่ไม่รู้จัก free จะขึ้นปุ่มรับออเดอร์ได้เลย ไม่ถามหาสลิป
  if (free)
    stmts.push(
      bumpQueue(c.env, r.shop.id, t),
      c.env.DB.prepare(`UPDATE orders SET status = 'slip_review', paid_claimed_at = ?, slip_check = ?, queue_no = ${QUEUE_LAST} WHERE id = ?`).bind(
        t,
        JSON.stringify({ free: true, auto_passed: true, verdict: "pass" }),
        r.shop.id,
        bkkDay(t),
        id
      )
    );
  await c.env.DB.batch(stmts);
  if (r.platform?.codeId && (await customerCodeOver(c.env, r.platform.codeId, id, t))) {
    await c.env.DB.batch([
      c.env.DB.prepare("DELETE FROM order_items WHERE order_id = ?").bind(id),
      c.env.DB.prepare("DELETE FROM orders WHERE id = ?").bind(id),
    ]);
    return c.json({ error: "โค้ดนี้มีคนใช้ครบแล้ว" }, 409);
  }
  // กดแบนเนอร์ร้านนี้มาวันนี้ = คนที่สั่งจากแบนเนอร์ (สถิติอย่างเดียว ไม่คิดเงิน)
  c.executionCtx.waitUntil(
    deviceOf(c)
      .then((d) => markBannerOrder(c.env, r.shop.id, [`u:${user.id}`, d]))
      .catch(() => {})
  );
  // ออเดอร์ฟรีไม่นับเป็นออเดอร์จากโฆษณา = ไม่หัก Token
  if (input.fromAd === true && !free) await markAdOrder(c.env, id, r.shop.id, user.id);
  if (free) {
    c.executionCtx.waitUntil(
      notifyShopTeam(c.env, r.shop, {
        kind: "order_new",
        title: [`ออเดอร์ใหม่ #${code} 🔔`, `New order #${code} 🔔`],
        body: ["ออเดอร์ฟรี ไม่ต้องเก็บเงิน กดรับออเดอร์ได้เลย", "Free order, nothing to collect · accept the order"],
        url: "/shop",
      })
    );
    c.executionCtx.waitUntil(syncLive(c.env, r.shop.id, t));
  }
  return c.json({ id, code });
});

// ---------- ออเดอร์ของลูกค้า ----------
// ประวัติออเดอร์: ?filter=pickup|delivery|dinein|cancelled · ?q=ชื่อร้าน/เมนู · ?before=created_at (หน้าถัดไป) · ?limit (สูงสุด 50)
customer.get("/orders", requireUser, async (c) => {
  const filter = c.req.query("filter");
  const q = (c.req.query("q") ?? "").trim().slice(0, 40);
  const before = Number(c.req.query("before"));
  const limit = Math.min(50, Math.max(1, Number(c.req.query("limit")) || 50));
  const where: string[] = ["o.customer_id = ?"];
  const args: (string | number)[] = [c.var.user!.id];
  if (filter === "pickup" || filter === "delivery" || filter === "dinein") {
    where.push("o.method = ? AND o.status NOT IN ('cancelled','rejected')");
    args.push(filter);
  } else if (filter === "cancelled") where.push("o.status IN ('cancelled','rejected')");
  if (q) {
    where.push(
      "(instr(lower(s.name), ?) > 0 OR EXISTS (SELECT 1 FROM order_items i WHERE i.order_id = o.id AND instr(lower(i.name), ?) > 0) OR instr(lower(COALESCE(o.items_text, '')), ?) > 0)"
    );
    // instr ไม่ใช่ LIKE: D1 จำกัดคำค้นของ LIKE ไว้ 50 ไบต์ (ไทยราว 16 ตัว)
    args.push(q.toLowerCase(), q.toLowerCase(), q.toLowerCase());
  }
  if (Number.isFinite(before) && before > 0) {
    where.push("o.created_at < ?");
    args.push(before);
  }
  const { results } = await c.env.DB.prepare(
    `SELECT o.*, s.name AS shop_name,
       COALESCE(o.items_count, (SELECT COALESCE(SUM(i.qty), 0) FROM order_items i WHERE i.order_id = o.id)) AS item_count,
       COALESCE(o.items_text, (SELECT GROUP_CONCAT(i.name || ' x' || i.qty, ' · ') FROM order_items i WHERE i.order_id = o.id)) AS item_summary,
       (SELECT r.status FROM refunds r WHERE r.order_id = o.id) AS refund_status
     FROM orders o JOIN shops s ON s.id = o.shop_id
     WHERE ${where.join(" AND ")} ORDER BY o.created_at DESC LIMIT ${limit}`
  )
    .bind(...args)
    .all<Order & { shop_name: string; item_count: number; item_summary: string | null; refund_status: string | null }>();
  // จำนวนชิ้น สรุปเมนูสั้น ๆ และสถานะเงินคืน สำหรับการ์ดในหน้าออเดอร์ของฉัน
  return c.json({
    orders: results.map((o) => {
      const { item_count, item_summary, refund_status, shop_name, ...rest } = o;
      return {
        ...customerOrderView(rest as Order),
        shop_name,
        item_count,
        item_summary: item_summary && item_summary.length > 80 ? item_summary.slice(0, 79) + "…" : item_summary,
        refund_status,
      };
    }),
  });
});

// รายการแชทของลูกค้า (แท็บแชทในแอป iOS): ออเดอร์ที่ยังเปิดอยู่ หรือปิดไม่เกิน 24 ชม. (แชทยังไม่ถูกลบ)
// อ่านอย่างเดียว ไม่ปรับเวลาอ่าน (เปิดแชทจริงที่ GET /orders/:id/messages ถึงนับว่าอ่าน)
customer.get("/chats", requireUser, async (c) => {
  const t = now();
  const since = t - 24 * 3600;
  // ร้านที่ลูกค้าบล็อก: ไม่โชว์ข้อความของร้านและไม่นับยังไม่อ่าน (เหมือน GET /orders/:id/messages)
  const blocked = "EXISTS (SELECT 1 FROM shop_blocks b WHERE b.user_id = o.customer_id AND b.shop_id = o.shop_id)";
  const list = c.env.DB.prepare(
    `SELECT o.id, o.code, o.status, o.shop_id, s.name AS shop_name, o.created_at, o.updated_at,
       ${blocked} AS blocked, MAX(COALESCE(o.chat_seen_shop, 0), COALESCE(o.chat_seen_courier, 0)) AS chat_seen_shop, o.chat_seen_customer, o.chat_cleared_customer,
       r.status AS refund_status, r.updated_at AS refund_at
     FROM orders o JOIN shops s ON s.id = o.shop_id LEFT JOIN refunds r ON r.order_id = o.id
     WHERE o.customer_id = ? AND (o.status NOT IN ('completed', 'cancelled', 'rejected') OR o.updated_at > ? OR ${refundKeepsChatSql("o", String(t))})
     ORDER BY o.created_at DESC LIMIT 200`
  )
    .bind(c.var.user!.id, since)
    .all<{
      id: string;
      code: string;
      status: string;
      shop_id: string;
      shop_name: string;
      created_at: number;
      updated_at: number;
      blocked: number;
      chat_seen_shop: number | null;
      chat_seen_customer: number | null;
      chat_cleared_customer: number | null;
      refund_status: string | null;
      refund_at: number | null;
    }>()
    .then(async ({ results }) => {
      // ลบแชทฝั่งลูกค้าไว้: เห็นเฉพาะข้อความหลังจากนั้น และห้องหายจากรายการจนกว่าจะมีข้อความใหม่
      const chats = await orderChats(
        c.env,
        results.map((o) => ({ id: o.id, seen: o.chat_seen_customer, cleared: o.chat_cleared_customer, hideShop: !!o.blocked })),
        "shop"
      );
      return results
        .map((o) => {
          const chat = chats.get(o.id);
          return {
            ...o,
            last_body: chat?.last?.body ?? null,
            last_sender: chat?.last?.sender ?? null,
            last_at: chat?.last?.at ?? null,
            unread: chat?.unread ?? 0,
          };
        })
        .filter((o) => !o.chat_cleared_customer || o.last_at != null)
        .sort((a, b) => (b.last_at ?? b.created_at) - (a.last_at ?? a.created_at))
        .slice(0, 30);
    });
  // แถว "ทีมงานกินแถวนี้": ข้อความล่าสุดกับจำนวนที่ยังไม่อ่าน (มาพร้อมกัน แอปไม่ต้องเรียกเพิ่ม)
  const [sealed, team, asks] = await Promise.all([list, teamPeek(c.env, c.var.user!.id), customerAsks(c.env, c.var.user!.id, now())]);
  const results = await openChatRows(c.env, sealed, "last_body");
  return c.json({
    team,
    // ทักร้านก่อนสั่ง (ห้องของร้าน ไม่ผูกออเดอร์) · แอปรุ่นเก่าไม่รู้จัก จึงแยกช่อง
    asks,
    chats: results.map((r) => ({
      order_id: r.id,
      code: r.code,
      status: r.status,
      shop_id: r.shop_id,
      shop_name: r.shop_name,
      created_at: r.created_at,
      last_body: r.last_body && r.last_body.length > 80 ? r.last_body.slice(0, 79) + "…" : r.last_body,
      last_mine: r.last_sender === "customer",
      // ข้อความล่าสุดเป็นของเรา และร้านเปิดอ่านแล้ว
      last_read: r.last_sender === "customer" && (r.chat_seen_shop ?? 0) > (r.last_at ?? 0),
      last_at: r.last_at,
      unread: r.unread,
      // ออเดอร์จบแล้วยังคุยต่อได้ถึง deletes_at (รายการนี้มีเฉพาะห้องที่ยังไม่ครบ 24 ชม.)
      open: true,
      // ออเดอร์จบแล้ว: แชทลบเองเวลานี้ (24 ชม. หลังจบ) · ยังเปิดอยู่ = null
      deletes_at: ["completed", "cancelled", "rejected"].includes(r.status)
        ? Math.max(r.updated_at + 24 * 3600, (r.refund_status && refundChatEnds(r.updated_at, { status: r.refund_status, updated_at: r.refund_at! })) || 0)
        : null,
      blocked: Boolean(r.blocked),
    })),
  });
});

/**
 * แจ้งข้อความใหม่ขณะอยู่หน้าอื่น (แถบบนสุด + ตัวเลขบนแท็บแชท): จำนวนแชทที่ยังไม่อ่าน + ข้อความล่าสุดจากร้าน
 * เบากว่า /chats · นับชุดเดียวกัน (ออเดอร์ที่ยังเปิด หรือจบไม่เกิน 24 ชม.) · ไม่นับร้านที่บล็อก
 */
customer.get("/chats/unread", requireUser, async (c) => {
  const blocked = "EXISTS (SELECT 1 FROM shop_blocks b WHERE b.user_id = o.customer_id AND b.shop_id = o.shop_id)";
  const uid = c.var.user!.id;
  const [open, team, asks] = await Promise.all([
    c.env.DB.prepare(
      `SELECT o.id, o.code, s.name AS shop_name, o.chat_seen_customer FROM orders o JOIN shops s ON s.id = o.shop_id
       WHERE o.customer_id = ? AND (o.status NOT IN ('completed', 'cancelled', 'rejected') OR o.updated_at > ? OR ${refundKeepsChatSql("o", String(now()))}) AND NOT ${blocked}
       ORDER BY o.created_at DESC LIMIT 200`
    )
      .bind(uid, now() - 24 * 3600)
      .all<{ id: string; code: string; shop_name: string; chat_seen_customer: number | null }>(),
    teamUnreadForCustomer(c.env, uid),
    customerAskUnread(c.env, uid, now()),
  ]);
  const unread = await orderChats(
    c.env,
    open.results.map((o) => ({ id: o.id, seen: o.chat_seen_customer, cleared: 0 })),
    "shop"
  );
  const results = open.results
    .flatMap((o) => {
      const last = unread.get(o.id)?.unread_last;
      return last ? [{ ...o, ...(JSON.parse(last) as { body: string; at: number }) }] : [];
    })
    .sort((a, b) => b.at - a.at);
  const top = results[0];
  // ข้อความเก็บแบบเข้ารหัส ต้องถอดก่อนตัดให้สั้น
  const text = top ? await openChat(c.env, top.body) : "";
  return c.json({
    chats: new Set(results.map((r) => r.id)).size,
    // ข้อความจากทีมงานที่ยังไม่อ่าน (GET /team-chat)
    team,
    // ร้านตอบคำถามก่อนสั่ง: จำนวนห้องและข้อความล่าสุด
    asks: asks.count,
    latest_ask: asks.latest,
    latest: top ? { order_id: top.id, code: top.code, shop_name: top.shop_name, body: text.length > 80 ? text.slice(0, 79) + "…" : text, at: top.at } : null,
  });
});

// ใบเสร็จรายเดือน: ออเดอร์ที่จ่ายแล้ว + สถานะคืนเงิน · ?month=YYYY-MM (นับจากเวลาที่จ่าย)
// paid_total = เงินที่จ่ายจริงรวมส่วนเพิ่มในแชท · null = ยังไม่มีใบเสร็จ (ร้านยังไม่ยืนยันเงิน)
customer.get("/orders/history", requireUser, async (c) => {
  const uid = c.var.user!.id;
  const q = c.req.query("month") ?? "";
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(q) ? q : bkkMonth(now());
  const from = monthStart(month);
  const to = monthStart(nextMonth(month));
  const PAY_AT = "COALESCE(o.slip_uploaded_at, o.paid_claimed_at, o.paid_at)";
  const [{ results: rows }, { results: months }] = await Promise.all([
    c.env.DB.prepare(
      `SELECT o.id, o.code, o.status, o.method, o.total, o.created_at, o.paid_at, o.slip_uploaded_at, o.paid_claimed_at, o.archived_at,
         o.reject_reason, o.cancel_reason, s.name AS shop_name, ${PAY_AT} AS pay_at,
         r.status AS refund_status, r.amount AS refund_amount, r.created_at AS refund_opened, r.updated_at AS refund_updated
       FROM orders o JOIN shops s ON s.id = o.shop_id LEFT JOIN refunds r ON r.order_id = o.id
       WHERE o.customer_id = ? AND ${PAY_AT} >= ? AND ${PAY_AT} < ?
       ORDER BY pay_at DESC LIMIT 200`
    )
      .bind(uid, from, to)
      .all<HistoryRow>(),
    c.env.DB.prepare(
      `SELECT DISTINCT strftime('%Y-%m', ${PAY_AT} + 25200, 'unixepoch') AS m FROM orders o WHERE o.customer_id = ? AND ${PAY_AT} IS NOT NULL ORDER BY m DESC LIMIT 12`
    )
      .bind(uid)
      .all<{ m: string }>(),
  ]);
  const { by, down } = await extrasOf(c.env, rows);
  const receipts = rows.map((o) =>
    receiptOf(
      o,
      by.get(o.id) ?? [],
      o.refund_status ? { status: o.refund_status, amount: o.refund_amount!, created_at: o.refund_opened!, updated_at: o.refund_updated! } : null
    )
  );
  // จ่ายไป = เฉพาะที่มีใบเสร็จ · คืนแล้ว = เรื่องคืนเงินที่ปิดแล้ว
  const paid = receipts.reduce((n, r) => n + (r?.paid ?? 0), 0);
  const refunded = receipts.reduce((n, r) => n + (r?.state === "refunded" ? r.refund_amount! : 0), 0);
  return c.json({
    month,
    months: months.map((r) => r.m),
    orders: rows.map((o, i) => ({
      id: o.id,
      code: o.code,
      status: o.status,
      method: o.method,
      total: o.total,
      created_at: o.created_at,
      paid_at: o.paid_at,
      shop_name: o.shop_name,
      refund_status: o.refund_status,
      refund_amount: o.refund_amount,
      pay_at: o.pay_at,
      paid_total: receipts[i]?.paid ?? null,
      receipt_state: receipts[i]?.state ?? null,
    })),
    paid,
    refunded,
    spent: paid - refunded,
    // คลังออเดอร์เก่าเปิดไม่ได้ชั่วคราว: ยอดของออเดอร์เก่ายังไม่รวมส่วนเพิ่มในแชท
    ...(down ? { partial: true } : {}),
  });
});
type HistoryRow = Pick<
  Order,
  | "id"
  | "code"
  | "status"
  | "method"
  | "total"
  | "created_at"
  | "paid_at"
  | "slip_uploaded_at"
  | "reject_reason"
  | "paid_claimed_at"
  | "cancel_reason"
  | "archived_at"
> & {
  shop_name: string;
  pay_at: number;
  refund_status: Refund["status"] | null;
  refund_amount: number | null;
  refund_opened: number | null;
  refund_updated: number | null;
};

// สั่งอีกครั้ง (หน้าแรก): ออเดอร์ล่าสุดที่สำเร็จ ร้านละ 1 สูงสุด 2 ร้าน พร้อมรายการเดิมและคิวตอนนี้
customer.get("/orders/again", requireUser, async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT o.id, o.shop_id, o.total, o.created_at FROM orders o JOIN shops s ON s.id = o.shop_id
     WHERE o.customer_id = ? AND o.status = 'completed' AND s.status = 'approved' AND s.fee_overdue = 0 AND ${listedSql("s")}
     ORDER BY o.created_at DESC LIMIT 20`
  )
    .bind(c.var.user!.id)
    .all<{ id: string; shop_id: string; total: number; created_at: number }>();
  const latest = results.filter((o, i) => results.findIndex((x) => x.shop_id === o.shop_id) === i).slice(0, 2);
  if (!latest.length) return c.json({ orders: [] });
  const t = now();
  const [queues, shops] = await Promise.all([
    queueCounts(c.env, t),
    c.env.DB.prepare(`SELECT * FROM shops WHERE id IN (${latest.map(() => "?").join(",")})`)
      .bind(...latest.map((o) => o.shop_id))
      .all<Shop>(),
  ]);
  const byId = new Map(shops.results.map((s) => [s.id, s]));
  const orders = await Promise.all(
    latest.map(async (o) => {
      const s = byId.get(o.shop_id)!;
      const items = (await loadOrderItems(c.env, o.id)).filter((i: any) => i.menu_item_id);
      return {
        id: o.id,
        total: o.total,
        shop: { ...publicShop(s), queue_count: queues.get(s.id) ?? 0 },
        items: items.map((i: any) => ({ menu_item_id: i.menu_item_id, name: i.name, qty: i.qty, choices: i.choices ?? [], note: i.note ?? "" })),
      };
    })
  );
  return c.json({ orders: orders.filter((o) => o.items.length) });
});

customer.get("/orders/:id", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found) return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const { order, shop } = found;
  const t = now();
  const count = (sql: string, ...args: unknown[]) =>
    c.env.DB.prepare(sql)
      .bind(...args)
      .first<{ n: number }>()
      .then((r) => r?.n ?? 0);
  // หน้านี้ถูกดึงซ้ำทุกไม่กี่วินาทีระหว่างรออาหาร: ถามทุกอย่างพร้อมกัน ไม่รอทีละคำสั่ง
  const [refund, { queue, live }, items, rounds, chat_unread, extras, promptpay] = await Promise.all([
    c.env.DB.prepare("SELECT * FROM refunds WHERE order_id = ?")
      .bind(order.id)
      .first<Refund>()
      .then((r) => (r ? refreshRefund(c.env, r) : null)),
    // แจ้งเตือนสด (Dynamic Island หน้าจอล็อก Android) · null = ไม่ต้องมี
    orderQueue(c.env, order, shop, t).then(async (queue) => ({ queue, live: await liveOf(c.env, order, shop, t, queue) })),
    loadOrderItems(c.env, order.id),
    // กินที่ร้านเป็นรอบ: ทุกรอบของโต๊ะนี้ (แต่ละรอบจ่ายแยก)
    found.role === "customer" && order.table_session
      ? c.env.DB.prepare("SELECT id, code, status, total, created_at FROM orders WHERE customer_id = ? AND table_session = ? ORDER BY created_at LIMIT 20")
          .bind(order.customer_id, order.table_session)
          .all()
          .then((r) => r.results)
      : [],
    count("SELECT COUNT(*) n FROM order_messages WHERE order_id = ? AND sender = 'shop' AND created_at > ?", order.id, order.chat_seen_customer ?? 0).catch(
      () => 0
    ),
    // ขอเพิ่มเมนูในแชท (ออเดอร์เก่าอยู่ในคลัง)
    extrasOf(c.env, [order]),
    unseal(c.env, shop.promptpay_id),
  ]);
  const extraRows = extras.by.get(order.id) ?? [];
  // ส่วนเพิ่มที่ร้านรับแล้ว (ยอดใหม่ = total + extras_total) · ออเดอร์จบแล้ว: ที่ยังไม่จ่ายปิดไปแล้ว ไม่นับเป็นยอด
  const counted = ["paid_review", "paid", ...(["completed", "cancelled", "rejected"].includes(order.status) ? [] : ["accepted"])];
  const extras_total = extraRows.reduce((n, e) => n + (counted.includes(e.status) ? e.amount : 0), 0);
  // รูปตอนส่งถึงอยู่ในแชท: แชทปิดแล้วเปิดรูปไม่ได้ จึงไม่ส่งรหัสรูป
  if (order.delivered_photo && (await chatGate(c.env, order)).closed) order.delivered_photo = null;
  return c.json({
    order: found.role === "customer" ? customerOrderView(order) : orderView(order),
    queue,
    live,
    refund: refund && refundForCustomer(refund),
    // ใบเสร็จ: เงินที่จ่ายจริงและส่วนเพิ่มที่จ่ายแล้ว · null = ยังไม่มีใบเสร็จ · receipt_down = คลังออเดอร์เก่าเปิดไม่ได้ชั่วคราว
    receipt: extras.down ? null : receiptOf(order, extraRows, refund),
    ...(extras.down ? { receipt_down: true } : {}),
    items,
    rounds,
    shop: { id: shop.id, name: shop.name, phone: shop.phone, promptpay_name: shop.promptpay_name, lat: shop.lat ?? null, lng: shop.lng ?? null },
    chat_unread,
    extras_total,
    promptpay_hint: (promptpay ?? "").replace(/\D/g, "").replace(/^(\d*)(\d{4})$/, (_m: string, a: string, b: string) => "x".repeat(a.length) + b),
  });
});

customer.get("/orders/:id/qr.svg", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found || found.role !== "customer") return c.text("not found", 404);
  if (found.order.status !== "pending_payment" || found.order.pay_method === "payshop") return c.text("QR หมดอายุ", 410);
  const svg = renderSVG((await unseal(c.env, found.order.qr_payload))!, { ecc: "M", border: 2 });
  return c.body(svg, 200, { "Content-Type": "image/svg+xml", "Cache-Control": "private, no-store" });
});

/** QR หมดอายุและยังไม่ได้โอน: ขอ QR ใหม่ในออเดอร์เดิม อายุเท่าเดิม ราคาเดิม (เจ้าของอนุมัติ 26 ธ.ค. 2569)
 *  ได้ภายใน 30 นาทีหลังสั่ง ร้านต้องยังเปิดและของยังไม่หมด */
customer.post("/orders/:id/new-qr", requireUser, rateLimit("new-qr", 10, 600), async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found || found.role !== "customer") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const { order, shop } = found;
  const t = now();
  if (!["pending_payment", "awaiting_slip"].includes(order.status) || order.paid_claimed_at || order.pay_method === "payshop")
    return c.json({ error: "ออเดอร์นี้ขอ QR ใหม่ไม่ได้" }, 409);
  // QR เดิมยังใช้ได้ (กดซ้ำ หรือเวลาในเครื่องเดินเร็ว) = ใช้อันเดิม
  if (order.status === "pending_payment" && order.qr_expires_at > t) return c.json({ ok: true, qr_expires_at: order.qr_expires_at });
  if (!canRenewQr(order, t)) return c.json({ error: "สั่งไว้นานเกิน 30 นาทีแล้ว สั่งใหม่อีกครั้ง", code: "order_too_old" }, 409);
  if (shop.status !== "approved" || shop.fee_overdue || !isShopOpen(shop, t)) return c.json({ error: "ร้านปิดรับออเดอร์แล้ว", code: "shop_closed" }, 409);
  const open = withBusy(shop, t);
  if (!{ pickup: open.accept_pickup, delivery: open.accept_delivery, dinein: open.accept_dinein }[order.method])
    return c.json({ error: "ร้านหยุดรับวิธีนี้ชั่วคราว" }, 409);
  if (order.pickup_at && order.pickup_at <= t) return c.json({ error: "เลยเวลานัดรับแล้ว สั่งใหม่แล้วเลือกเวลาอีกครั้ง" }, 409);
  // เมนูในออเดอร์ต้องยังขายอยู่ (ชุดโปรเช็กทุกเมนูในชุดไม่ได้จากออเดอร์ จึงเช็กเฉพาะเมนูเดี่ยว)
  const { results: menu } = await c.env.DB.prepare(
    `SELECT DISTINCT i.name AS line, m.id, m.name, m.available, m.options, m.ingredients, m.deleted_at FROM order_items i LEFT JOIN menu_items m ON m.id = i.menu_item_id AND m.shop_id = ?
     WHERE i.order_id = ? AND i.menu_item_id NOT LIKE 'combo:%'`
  )
    .bind(shop.id, order.id)
    .all<{ line: string; id: string | null; name: string; available: number; options: string; ingredients: string; deleted_at: number | null }>();
  const out = await outIngredients(c.env, [shop.id]);
  const gone = menu.find((m) => !m.id || m.deleted_at || !stockItem(m, out).available);
  if (gone) return c.json({ error: `${gone.line} หมดแล้ว สั่งใหม่โดยเลือกเมนูอื่น`, code: "item_gone" }, 409);
  const until = t + (Number(c.env.QR_TTL_MIN) || 10) * 60;
  const r = await c.env.DB.prepare(
    "UPDATE orders SET status = 'pending_payment', qr_payload = ?, qr_expires_at = ?, updated_at = ? WHERE id = ? AND status IN ('pending_payment','awaiting_slip') AND paid_claimed_at IS NULL"
  )
    .bind(await seal(c.env, promptPayPayload((await unseal(c.env, shop.promptpay_id)) ?? "", order.total)), until, t, order.id)
    .run();
  if (!r.meta.changes) return c.json({ error: "สถานะออเดอร์เปลี่ยนไปแล้ว รีเฟรชดูอีกครั้ง" }, 409);
  return c.json({ ok: true, qr_expires_at: until });
});

/** เผื่อเวลาจ่ายหลัง QR หมดอายุ (ใช้ตอนเทียบวันที่โอนบนสลิป) */
const SLIP_PAY_GRACE = 2 * 3600;

customer.post("/orders/:id/slip", requireUser, rateLimit("slip", 10, 600), async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found || found.role !== "customer") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const { order } = found;
  if (!["pending_payment", "awaiting_slip"].includes(order.status)) return c.json({ error: "ออเดอร์นี้แนบสลิปไม่ได้แล้ว" }, 409);

  const slip = await takeSlip(c.env, await c.req.formData());
  if ("error" in slip) return c.json({ error: slip.error, ...(slip.code ? { code: slip.code } : {}) }, slip.status);
  const slipQr = slip.qr;

  // วันที่โอน (เฉพาะธนาคารที่ QR บอกวันที่ได้) ต้องตรงกับวันที่สั่ง — กันสลิปเก่า
  const date = slipDate(slipQr, order.created_at);
  if (date && !slipDateMatches(date, order.created_at, order.qr_expires_at + SLIP_PAY_GRACE))
    return c.json(
      { error: "วันที่โอนบนสลิปไม่ตรงกับวันที่สั่งซื้อ ใช้สลิปของการโอนครั้งนี้", code: "slip_date_mismatch", slip_date: date, expected_date: bkkDate(order.created_at) },
      422
    );

  // กันสลิปซ้ำ: เลขอ้างอิงจาก QR หรือรูปเดิมเป๊ะ
  const refKeys = await slipRefKeys(c.env, slipQr.transRef, slip.hash);
  const owner = await findSlipOwner(c.env, refKeys);
  if (owner && owner !== order.id) return c.json({ error: "สลิปนี้ถูกใช้กับออเดอร์อื่นแล้ว" }, 409);

  const insisted = await wasRefused(c.env, refKeys, order.id);
  const t = now();
  if (!(await claimSlipRef(c.env, refKeys, order.id, t))) return c.json({ error: "สลิปนี้ถูกใช้กับออเดอร์อื่นแล้ว" }, 409);
  const key = `slips/${order.id}/${refKeys.img.replace(/^h:/, "").slice(0, 24)}.${slip.ext}`;

  const late = t > order.qr_expires_at;
  // ยอดเงินบนรูปสลิป (QR ไม่มียอด จึงอ่านจากรูป) · อ่านไม่ได้ = null
  // เครื่องลูกค้าอ่านตัวหนังสือมาให้แล้ว (OCR) ก็ไม่ต้องใช้ AI · แอปที่ยังไม่ส่ง text มา = อ่านด้วย Workers AI เหมือนเดิม
  const { amount: amountRead, text } = slip.text
    ? readSlipText(slip.text, { qr: slipQr, payee: found.shop.promptpay_name, shopName: found.shop.name })
    : await readSlip(c.env, slip.buf, slip.type);
  const amountOk = amountMatches(amountRead, order.total);
  // เทียบตัวหนังสือบนรูปกับ QR ชื่อบัญชีร้าน และเวลาที่สั่ง: ไม่ตรง = ให้ร้านตรวจเพิ่ม ไม่ปฏิเสธเอง
  // เวลาโอนต้องใกล้กับเวลาที่สั่ง (จับสลิปเก่า) · โอนหรือแนบช้ากว่าอายุ QR แต่เวลายังใกล้ = ไม่เตือน (เจ้าของสั่ง 26 ธ.ค. 2569)
  const transfer = transferTime(text, { orderedAt: order.created_at, sentAt: t });
  const base = slipCheck(slipQr, { late: late && transfer.state !== "ok", date });
  const cross = crossCheck(text, { qr: slipQr, image: slip.image, payee: found.shop.promptpay_name, shopName: found.shop.name, transfer });
  const odd = crossBad(cross);
  // ผ่านครบ (เซิร์ฟเวอร์อ่าน QR ในรูปเองได้ ธนาคารที่รู้จัก วันที่โอนตรง ไม่ซ้ำ ไม่ช้า ยอดตรง ข้อมูลในรูปไม่ขัดกับ QR) และลูกค้าไม่ได้ถูกตั้งธง → ติดป้าย "สลิปผ่านอัตโนมัติ"
  // ร้านยังต้องกด "รับออเดอร์" เองถึงจะเริ่มทำ (เจ้าของตัดสิน 11 ธ.ค.) · ยอดไม่ตรง/อ่านไม่ได้ = ร้านตรวจเอง (12 ธ.ค.)
  const own = base.verdict === "pass" && slip.image === "match" && amountOk && !odd && transfer.state === "ok";
  // ร้านเปิดตรวจกับธนาคารไว้: เชื่อธนาคารก่อน · ถามไม่ได้หรือครบจำนวนของเดือน = ใช้ผลด้านบน (เจ้าของสั่ง 28 ธ.ค. 2569)
  // ด่านของเราไม่ผ่านแน่นอนแล้ว (QR ในรูปไม่ใช่ใบที่ส่ง) ไม่ส่งไปถาม ประหยัดเครดิต (เจ้าของสั่ง 28 ธ.ค. 2569)
  const bank =
    c.var.user!.is_demo || slip.image === "mismatch"
      ? null
      : await askBankForShop(c.env, found.shop, slipQr, { amount: order.total, from: order.created_at, until: t, kind: "order" });
  // ธนาคารยืนยันว่าเงินเข้าบัญชีอื่นหรือเป็นสลิปเก่า หรือ QR ในรูปไม่ใช่ใบที่ส่ง: ให้แนบใหม่ทันที (เจ้าของสั่ง 28 ธ.ค. 2569)
  // แนบใบเดิมซ้ำ = ยืนยันว่าโอนแล้ว ส่งให้ร้านตรวจ · โอนขาดไม่ตีกลับ เพราะเงินเข้าร้านแล้ว
  if (!insisted && owner === null && (slip.image === "mismatch" || bank?.payee === "mismatch" || bank?.time === "mismatch")) {
    await refuseSlipRef(c.env, refKeys, order.id);
    return c.json({ error: "สลิปนี้ใช้กับออเดอร์นี้ไม่ได้ แนบสลิปที่โอนให้ร้านนี้ ถ้ามั่นใจว่าใช่ แนบใบเดิมอีกครั้ง ร้านจะตรวจให้", code: "slip_refused" }, 422);
  }
  await putSlip(c.env, key, slip.buf, slip.type);
  const auto = bankDecides(bank, own) && slip.image !== "mismatch" && owner === null && !c.var.user!.verify_mode;
  const read = {
    ...base,
    // แอปรุ่นเก่าไม่รู้จัก cross และ transfer: ตั้งเป็น warn ให้ต้องเปิดดูสลิปก่อนรับ
    ...(odd || transfer.state !== "ok" ? { verdict: "warn" as const } : {}),
    cross,
    transfer,
    image_qr: slip.image,
    amount_read: amountRead,
    amount_expected: order.total,
    amount_match: amountRead == null ? null : amountOk,
    uploaded_after_qr_expiry: late,
    minutes_since_order: Math.round((t - order.created_at) / 60),
    needs_shop_confirm: true,
    ...(owner === null ? {} : { reused: true }),
    ...(auto ? { auto_passed: true } : {}),
  };
  const check = withBank(read, bank);
  // แนบสลิป = เข้าคิว: ได้เลขคิวต่อจากคิวล่าสุดของร้านวันนี้ (แนบซ้ำใช้เลขเดิม)
  const day = bkkDay(t);
  await c.env.DB.batch([
    ...(order.queue_no == null ? [bumpQueue(c.env, order.shop_id, t)] : []),
    c.env.DB.prepare(
      `UPDATE orders SET status = ?, paid_at = ?, slip_key = ?, slip_trans_ref = ?, slip_bank = ?, slip_uploaded_at = ?,
       rest_slip_key = NULL, rest_trans_ref = NULL, rest_bank = NULL, slip_check = ?, updated_at = ?, queue_no = COALESCE(queue_no, ${QUEUE_LAST}) WHERE id = ?`
    ).bind("slip_review", null, key, await seal(c.env, slipQr.transRef), slipQr.bankCode, t, JSON.stringify(check), t, order.shop_id, day, order.id),
  ]);
  c.executionCtx.waitUntil(recheckLater(c.env, bank, auto, { kind: "order", id: order.id, key }));
  const strike = strikeOf(bank, {
    image: slip.image,
    printed: amountRead === order.total,
    shopGood: Boolean(found.shop.slip_bank_good),
    orderedAt: order.created_at,
  });
  if (strike) c.executionCtx.waitUntil(addStrike(c.env, { order: order.id, code: order.code, customer: order.customer_id, shop: order.shop_id, kind: strike }));
  const baht = [(order.total / 100).toLocaleString("th-TH"), (order.total / 100).toLocaleString("en-US")];
  c.executionCtx.waitUntil(
    notifyShopTeam(c.env, found.shop, {
      kind: "order_new",
      title: [`ออเดอร์ใหม่ #${order.code} 🔔`, `New order #${order.code} 🔔`],
      body: auto
        ? bank?.state === "ok"
          ? [`ธนาคารยืนยันสลิป ${baht[0]}฿ กดรับออเดอร์ได้เลย`, `Bank confirmed ${baht[1]}฿ · accept the order`]
          : [`สลิปผ่านอัตโนมัติ ${baht[0]}฿ กดรับออเดอร์ได้เลย`, `Slip auto-passed · ${baht[1]}฿ · accept the order`]
        : bank?.state === "not_found"
          ? [`⚠️ ธนาคารไม่พบรายการโอน ${baht[0]}฿ เช็กเงินเข้าก่อนรับ`, `⚠️ The bank has no such transfer · ${baht[1]}฿ · check your bank app`]
          : check.amount_match === false && check.amount_read != null
            ? [
                `⚠️ ยอดในสลิป ${(check.amount_read / 100).toLocaleString("th-TH")}฿ ไม่ตรงกับ ${baht[0]}฿ เช็กแอปธนาคารก่อน`,
                `⚠️ Slip shows ${(check.amount_read / 100).toLocaleString("en-US")}฿, order is ${baht[1]}฿ · check your bank app`,
              ]
            : check.transfer.state === "far" && check.transfer.at
              ? [
                  `⚠️ โอน ${bkkTime(check.transfer.at)} · สั่ง ${bkkTime(check.transfer.ordered)} · ${baht[0]}฿ ตรวจก่อนรับ`,
                  `⚠️ Paid at ${bkkTime(check.transfer.at)}, ordered at ${bkkTime(check.transfer.ordered)} · ${baht[1]}฿ · check before accepting`,
                ]
              : crossBad(check.cross)
                ? [`⚠️ ข้อมูลในรูปสลิปไม่ตรงกัน ${baht[0]}฿ ตรวจเพิ่มก่อนรับ`, `⚠️ Details on the slip don't match · ${baht[1]}฿ · check before accepting`]
                : [`รอตรวจสลิป ${baht[0]}฿`, `Slip to check · ${baht[1]}฿`],
      url: "/shop",
    })
  );
  // เก็บในกล่องแจ้งเตือนอย่างเดียว ไม่เด้ง Push: ลูกค้าเพิ่งแนบสลิปและเห็นผลบนจออยู่แล้ว · แนบซ้ำหลังผ่านแล้วไม่แจ้งอีก
  if (auto && !order.slip_check?.includes('"auto_passed":true'))
    c.executionCtx.waitUntil(notify(c.env, order.customer_id, slipPassedNote(found.shop.name, order.code, order.id, order.total), { push: false }));
  // ไม่บอกลูกค้าว่าข้อไหนไม่ตรง (คนแต่งสลิปจะรู้ว่าต้องแก้อะไร)
  const { cross: _cross, transfer: _transfer, image_qr: _image, bank: _bank, rest: _rest, ...shown } = check;
  return c.json({ ok: true, check: shown, status: "slip_review" });
});

// ---------- โอนขาด: จ่ายเฉพาะส่วนที่ขาด (ธนาคารยืนยันก้อนแรกแล้วเท่านั้น) ----------
async function restOrder(c: Context<AppEnv>) {
  const found = await loadOrderFor(c, c.req.param("id")!);
  if (!found || found.role !== "customer" || found.order.status !== "slip_review") return null;
  const check = JSON.parse(found.order.slip_check ?? "{}") as { rest?: SlipRest };
  return check.rest && check.rest.state !== "ok" ? { ...found, check: check as any, rest: check.rest } : null;
}
/** แอปวาด QR เอง · เว็บใช้รูป */
customer.get("/orders/:id/rest-qr", requireUser, async (c) => {
  const f = await restOrder(c);
  const pp = f && (await unseal(c.env, f.shop.promptpay_id));
  if (!f || !pp) return c.json({ error: "ออเดอร์นี้ไม่มียอดที่ต้องจ่ายเพิ่ม" }, 409);
  c.header("Cache-Control", "private, no-store");
  return c.json({ payload: promptPayPayload(pp, f.rest.due), amount: f.rest.due, promptpay_name: f.shop.promptpay_name ?? null });
});
customer.get("/orders/:id/rest-qr.svg", requireUser, async (c) => {
  const f = await restOrder(c);
  const pp = f && (await unseal(c.env, f.shop.promptpay_id));
  if (!f || !pp) return c.text("not found", 404);
  return c.body(renderSVG(promptPayPayload(pp, f.rest.due), { ecc: "M", border: 2 }), 200, {
    "Content-Type": "image/svg+xml",
    "Cache-Control": "private, no-store",
  });
});
customer.post("/orders/:id/rest-slip", requireUser, rateLimit("slip", 10, 600), async (c) => {
  const f = await restOrder(c);
  if (!f) return c.json({ error: "ออเดอร์นี้ไม่มียอดที่ต้องจ่ายเพิ่ม" }, 409);
  const { order, shop, check, rest } = f;
  const slip = await takeSlip(c.env, await c.req.formData());
  if ("error" in slip) return c.json({ error: slip.error, ...(slip.code ? { code: slip.code } : {}) }, slip.status);
  const owner = `rest:${order.id}`;
  const refKeys = await slipRefKeys(c.env, slip.qr.transRef, slip.hash);
  const used = await findSlipOwner(c.env, refKeys);
  if (used && used !== owner) return c.json({ error: used === order.id ? "สลิปนี้ส่งไปแล้ว ใช้สลิปของการโอนส่วนที่ขาด" : "สลิปนี้ถูกใช้แล้ว" }, 409);
  const t = now();
  if (!(await claimSlipRef(c.env, refKeys, owner, t))) return c.json({ error: "สลิปนี้ถูกใช้แล้ว" }, 409);
  const key = `slips/${order.id}/rest-${refKeys.img.replace(/^h:/, "").slice(0, 24)}.${slip.ext}`;
  await putSlip(c.env, key, slip.buf, slip.type);
  const bank =
    slip.image === "mismatch" ? null : await askBankForShop(c.env, shop, slip.qr, { amount: rest.due, from: order.created_at, until: t, kind: "rest" });
  const ok = bank?.state === "ok" && slip.image !== "mismatch";
  const auto = ok && !check.reused && !c.var.user!.verify_mode;
  const next = ok
    ? { ...restPaid(check, rest, bank.at), ...(auto ? { auto_passed: true } : {}) }
    : { ...check, rest: { paid: rest.paid, due: rest.due, sent: true, ...(slip.image === "mismatch" ? { state: "bad" } : bank ? { state: bank.state } : {}) } };
  const saved = await c.env.DB.prepare(
    `UPDATE orders SET rest_slip_key = ?, rest_trans_ref = ?, rest_bank = ?, slip_check = ?, updated_at = ? WHERE id = ? AND status = 'slip_review' AND slip_check = ?`
  )
    .bind(key, await seal(c.env, slip.qr.transRef), slip.qr.bankCode, JSON.stringify(next), t, order.id, order.slip_check)
    .run();
  if (!saved.meta.changes) return c.json({ error: "สถานะออเดอร์เปลี่ยนไปแล้ว รีเฟรชดูอีกครั้ง" }, 409);
  c.executionCtx.waitUntil(recheckLater(c.env, bank, ok, { kind: "rest", id: order.id, key }));
  const due = [(rest.due / 100).toLocaleString("th-TH"), (rest.due / 100).toLocaleString("en-US")];
  c.executionCtx.waitUntil(
    notifyShopTeam(c.env, shop, {
      kind: "order",
      title: [`#${order.code} จ่ายส่วนที่ขาดแล้ว`, `#${order.code} paid the rest`],
      body: ok
        ? [`ธนาคารยืนยันอีก ${due[0]}฿ ครบแล้ว กดรับออเดอร์ได้เลย`, `Bank confirmed ${due[1]}฿ more · accept the order`]
        : [`ส่งสลิปอีก ${due[0]}฿ เช็กเงินเข้าก่อนรับ`, `Slip for ${due[1]}฿ more · check your bank app`],
      url: "/shop",
    })
  );
  return c.json({ ok: true, paid: ok });
});
customer.get("/orders/:id/rest-slip", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"), { staff: true });
  const obj = found?.order.rest_slip_key ? await getSlip(c.env, found.order.rest_slip_key) : null;
  return obj ? c.body(obj.body, 200, { "Content-Type": obj.contentType, "Cache-Control": "private, max-age=300" }) : c.text("not found", 404);
});

customer.get("/orders/:id/slip", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"), { staff: true });
  if (!found || !found.order.slip_key) return c.text("not found", 404);
  const obj = await getSlip(c.env, found.order.slip_key);
  if (!obj) return c.text("not found", 404);
  return c.body(obj.body, 200, {
    "Content-Type": obj.contentType,
    "Cache-Control": "private, max-age=300",
  });
});

// ---------- จ่ายตรงกับร้าน (เป๋าตัง/สิทธิรัฐ) ----------
// รูป QR ถุงเงินของร้าน: เห็นเฉพาะลูกค้าเจ้าของออเดอร์ที่เลือกจ่ายวิธีนี้ (และร้านเอง)
customer.get("/orders/:id/payshop-qr", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found || found.order.pay_method !== "payshop" || !found.shop.payshop_qr_key) return c.text("not found", 404);
  const obj = await getSlip(c.env, found.shop.payshop_qr_key);
  if (!obj) return c.text("not found", 404);
  return c.body(obj.body, 200, { "Content-Type": obj.contentType, "Cache-Control": "private, max-age=300" });
});

// ลูกค้ากด "จ่ายในเป๋าตังแล้ว" → เข้าคิว รอร้านเช็กยอดในแอปถุงเงินแล้วกดยืนยันรับเงิน (ใช้ขั้นตอนเดียวกับตรวจสลิป)
customer.post("/orders/:id/paid-at-shop", requireUser, rateLimit("slip", 10, 600), async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found || found.role !== "customer") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const { order } = found;
  if (order.pay_method !== "payshop") return c.json({ error: "ออเดอร์นี้จ่ายด้วยพร้อมเพย์" }, 409);
  if (order.status !== "pending_payment") return c.json({ error: "ออเดอร์นี้แจ้งจ่ายแล้ว" }, 409);
  const t = now();
  const check = { pay_method: "payshop", needs_shop_confirm: true, minutes_since_order: Math.round((t - order.created_at) / 60) };
  await c.env.DB.batch([
    ...(order.queue_no == null ? [bumpQueue(c.env, order.shop_id, t)] : []),
    c.env.DB.prepare(
      `UPDATE orders SET status = 'slip_review', paid_claimed_at = ?, slip_check = ?, updated_at = ?,
       queue_no = COALESCE(queue_no, ${QUEUE_LAST}) WHERE id = ? AND status = 'pending_payment'`
    ).bind(t, JSON.stringify(check), t, order.shop_id, bkkDay(t), order.id),
  ]);
  c.executionCtx.waitUntil(
    notifyShopTeam(c.env, found.shop, {
      kind: "order_new",
      title: [`ออเดอร์ใหม่ #${order.code} 🔔`, `New order #${order.code} 🔔`],
      body: [
        `จ่ายผ่านเป๋าตัง ${(order.total / 100).toLocaleString("th-TH")}฿ เช็กยอดในแอปถุงเงิน`,
        `Paid via Pao Tang · ${(order.total / 100).toLocaleString("en-US")}฿ · check your Tung Ngern app`,
      ],
      url: "/shop",
    })
  );
  return c.json({ ok: true });
});

// โค้ดส่วนลดที่ร้านเปิดให้เห็น (หน้าโปรของร้าน)
customer.get("/shops/:id/codes", async (c) => {
  const shop = await c.env.DB.prepare("SELECT id FROM shops WHERE id = ? AND status = 'approved'").bind(c.req.param("id")).first<{ id: string }>();
  if (!shop) return c.json({ error: "ไม่พบร้าน" }, 404);
  return c.json({ codes: await publicCodes(c.env, shop.id, now()) });
});

/** เหตุผลที่ลูกค้ายกเลิกเองเลือกได้ (อื่นๆ = พิมพ์เอง) */
export const CANCEL_REASONS = ["สั่งผิดเมนูหรือผิดร้าน", "รอนานเกินไป", "เปลี่ยนใจแล้ว"];

customer.post("/orders/:id/cancel", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found || found.role !== "customer") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const { order, shop } = found;
  const b = (await c.req.json<Record<string, unknown>>().catch(() => ({}))) as Record<string, unknown>;
  const reason = typeof b.reason === "string" ? b.reason.trim().slice(0, 120) || null : null;
  const t = now();
  // ยังไม่ได้จ่าย → ยกเลิกได้เลย
  if (["pending_payment", "awaiting_slip"].includes(order.status) && !order.paid_claimed_at) {
    const r = await c.env.DB.prepare("UPDATE orders SET status = 'cancelled', cancel_reason = ?, updated_at = ? WHERE id = ? AND status = ?")
      .bind(reason, t, order.id, order.status)
      .run();
    if (!r.meta.changes) return c.json({ error: "สถานะออเดอร์เปลี่ยนไปแล้ว รีเฟรชดูอีกครั้ง" }, 409);
    return c.json({ ok: true, refund: false });
  }
  // แนบสลิปพร้อมเพย์แล้ว แต่ร้านยังไม่รับ → ยกเลิกได้ ร้านโอนคืนเต็ม (ขั้นตอนเดียวกับร้านปฏิเสธ)
  if (order.status === "slip_review" && order.pay_method !== "payshop") {
    const r = await c.env.DB.prepare("UPDATE orders SET status = 'cancelled', cancel_reason = ?, updated_at = ? WHERE id = ? AND status = 'slip_review'")
      .bind(reason, t, order.id)
      .run();
    if (!r.meta.changes) return c.json({ error: "ร้านรับออเดอร์ไปแล้ว ยกเลิกเองไม่ได้ ติดต่อร้านในแชท" }, 409);
    const due = await refundDue(c.env, order);
    if (due > 0)
      await c.env.DB.prepare("INSERT OR IGNORE INTO refunds (id, order_id, amount, reason, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(newId(), order.id, due, `ลูกค้ายกเลิกก่อนร้านรับ${reason ? `: ${reason}` : ""}`, t, t)
        .run();
    c.executionCtx.waitUntil(
      notifyShopTeam(c.env, shop, {
        kind: "order_cancelled",
        title: ["ลูกค้ายกเลิกออเดอร์", "Customer cancelled an order"],
        body: [
          due > 0 ? `#${order.code} ยกเลิกก่อนร้านรับ · โอนคืน ${due / 100}฿ เมื่อลูกค้าส่งบัญชี` : `#${order.code} ออเดอร์ฟรี ยกเลิกก่อนร้านรับ`,
          due > 0 ? `#${order.code} cancelled before you accepted · refund ${due / 100}฿` : `#${order.code} free order, cancelled before you accepted`,
        ],
        url: due > 0 ? "/shop/refunds" : "/shop",
      })
    );
    c.executionCtx.waitUntil(syncLive(c.env, shop.id, t));
    return c.json({ ok: true, refund: due > 0 });
  }
  return c.json({ error: "ร้านรับออเดอร์ไปแล้ว ยกเลิกเองไม่ได้ ติดต่อร้านในแชท" }, 409);
});

customer.post("/orders/:id/received", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found || found.role !== "customer") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  if (!CUSTOMER_CAN_COMPLETE.includes(found.order.status)) return c.json({ error: "ยังยืนยันรับไม่ได้" }, 409);
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE orders SET status = 'completed', updated_at = ? WHERE id = ?").bind(now(), found.order.id),
    countCleanOrder(c.env, found.order.customer_id),
  ]);
  if (found.order.invited_by || found.order.platform_code_id) c.executionCtx.waitUntil(onPlatformOrderCompleted(c.env, found.order));
  c.executionCtx.waitUntil(syncLive(c.env, found.shop.id, now()));
  return c.json({ ok: true });
});

// ---------- คืนเงิน (ฝั่งลูกค้า) ----------
async function customerRefund(c: any): Promise<Refund | null> {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found || found.role !== "customer") return null;
  const r = await c.env.DB.prepare("SELECT * FROM refunds WHERE order_id = ?").bind(found.order.id).first();
  return r ? refreshRefund(c.env, r) : null;
}

customer.post("/orders/:id/refund-info", requireUser, async (c) => {
  const r = await customerRefund(c);
  if (!r) return c.json({ error: "ไม่พบเรื่องคืนเงิน" }, 404);
  if (r.status !== "awaiting_info" && r.status !== "awaiting_transfer") return c.json({ error: "แก้ข้อมูลไม่ได้แล้ว" }, 409);
  const b = await c.req
    .json<{ channel?: string; account_no?: string; account_name?: string; bank?: string; use_saved?: boolean; save?: boolean }>()
    .catch(() => ({}) as Record<string, never>);
  const user = c.var.user!;
  // บัญชีทดลองใช้ร่วมกันหลายคน: ไม่บันทึก/ไม่ใช้บัญชีที่บันทึกไว้
  const canSave = !user.is_demo;
  let account: RefundAccount;
  if (b.use_saved === true) {
    // ใช้บัญชีที่บันทึกไว้: คัดลอกค่าที่เข้ารหัสในเซิร์ฟเวอร์ เบราว์เซอร์ไม่เคยได้เลขเต็ม
    const saved = canSave ? await loadSavedRefundAccount(c.env, user.id) : null;
    if (!saved) return c.json({ error: "ไม่พบบัญชีที่บันทึกไว้ กรุณากรอกใหม่" }, 404);
    account = saved;
  } else {
    const parsed = parseRefundAccount(b);
    if (!parsed.ok) return c.json({ error: parsed.error }, 400);
    account = parsed.account;
    if (b.save === true && canSave) await saveRefundAccount(c.env, user.id, account);
  }
  const t = now();
  // สำเนาของเรื่องนี้แยกจากที่บันทึกไว้: ร้านเห็นเฉพาะตอนต้องโอน และลบเมื่อปิดเรื่อง (closeRefund)
  await c.env.DB.prepare(
    `UPDATE refunds SET status = 'awaiting_transfer', channel = ?, account_no = ?, account_name = ?, bank = ?,
     deadline_at = ?, updated_at = ? WHERE id = ?`
  )
    .bind(
      account.channel,
      await seal(c.env, account.account_no),
      await seal(c.env, account.account_name),
      await seal(c.env, account.bank),
      t + 24 * 3600,
      t,
      r.id
    )
    .run();
  return c.json({ ok: true });
});

customer.get("/orders/:id/refund-slip", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found) return c.text("not found", 404);
  const r = await c.env.DB.prepare("SELECT slip_key FROM refunds WHERE order_id = ?").bind(found.order.id).first<{ slip_key: string | null }>();
  const obj = r?.slip_key ? await getSlip(c.env, r.slip_key) : null;
  if (!obj) return c.text("not found", 404);
  return c.body(obj.body, 200, { "Content-Type": obj.contentType, "Cache-Control": "private, max-age=300" });
});

customer.post("/orders/:id/refund-received", requireUser, async (c) => {
  const r = await customerRefund(c);
  if (!r || r.status !== "sent") return c.json({ error: "ยังยืนยันไม่ได้" }, 409);
  await closeRefund(c.env, r.id);
  return c.json({ ok: true });
});

customer.post("/orders/:id/refund-not-received", requireUser, async (c) => {
  const r = await customerRefund(c);
  if (!r || r.status !== "sent") return c.json({ error: "แจ้งไม่ได้ตอนนี้" }, 409);
  const order = (await c.env.DB.prepare("SELECT shop_id, customer_id, code FROM orders WHERE id = ?")
    .bind(r.order_id)
    .first<{ shop_id: string; customer_id: string; code: string }>())!;
  // ข้อความเล่าให้ทีมงานฟัง (ไม่บังคับ) แอดมินเห็นในหน้าเรื่องร้องเรียน
  const body = await c.req.json<{ note?: unknown }>().catch(() => ({}) as { note?: unknown });
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) || null : null;
  const t = now();
  const res = await c.env.DB.batch([
    c.env.DB.prepare("UPDATE refunds SET status = 'disputed', updated_at = ? WHERE id = ?").bind(t, r.id),
    c.env.DB.prepare(
      "INSERT OR IGNORE INTO disputes (id, kind, order_id, shop_id, customer_id, note, created_at) VALUES (?, 'refund_not_received', ?, ?, ?, ?, ?)"
    ).bind(newId(), r.order_id, order.shop_id, order.customer_id, note, t),
  ]);
  // กดซ้ำพร้อมกัน = เรื่องเดิม ไม่แจ้งแอดมินอีก
  if ((res[1]?.meta?.changes ?? 0) > 0)
    c.executionCtx.waitUntil(notifyAdmins(c.env, "dispute", disputeNote("refund_not_received", order.code), { shopId: order.shop_id }));
  return c.json({ ok: true });
});

// ---------- ร้านโปรด ----------
customer.get("/favorites", requireUser, async (c) => {
  const { results } = await c.env.DB.prepare("SELECT shop_id FROM favorites WHERE user_id = ? ORDER BY created_at DESC")
    .bind(c.var.user!.id)
    .all<{ shop_id: string }>();
  return c.json({ shop_ids: results.map((r) => r.shop_id) });
});

customer.put("/favorites/:shopId", requireUser, rateLimit("favorite", 60, 600), async (c) => {
  const shop = await c.env.DB.prepare("SELECT id FROM shops WHERE id = ? AND status = 'approved'").bind(c.req.param("shopId")).first<{ id: string }>();
  if (!shop) return c.json({ error: "ไม่พบร้าน" }, 404);
  await c.env.DB.prepare("INSERT OR IGNORE INTO favorites (user_id, shop_id, created_at) VALUES (?, ?, ?)").bind(c.var.user!.id, shop.id, now()).run();
  return c.json({ ok: true });
});

customer.delete("/favorites/:shopId", requireUser, async (c) => {
  await c.env.DB.prepare("DELETE FROM favorites WHERE user_id = ? AND shop_id = ?").bind(c.var.user!.id, c.req.param("shopId")).run();
  return c.json({ ok: true });
});

export default customer;
