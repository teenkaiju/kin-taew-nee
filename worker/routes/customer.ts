import { Hono } from "hono";
import { renderSVG } from "uqr";
import type { AppEnv, Order, Shop } from "../types.ts";
import { newId, now, requireUser } from "../services/auth.ts";
import { computeDeliveryFee, parseDeliveryConfig, roadDistanceKm } from "../lib/delivery-fee.ts";
import { promptPayPayload } from "../lib/promptpay.ts";
import { deliverySummary, imageUrl, openShop, publicShop } from "../services/shops.ts";
import { CUSTOMER_CAN_COMPLETE, countCleanOrder, loadOrderFor, loadOrderItems, orderCode, orderView, pickupCode } from "../services/orders.ts";
import { parseSlipQr, sha256Hex } from "../lib/slip-qr.ts";
import { findSlipOwner, saveSlipRef, slipRefKeys } from "../services/slip-refs.ts";
import { seal, unseal } from "../lib/vault.ts";
import { getSlip, maxSlipBytes, putSlip } from "../services/storage.ts";
import { priceSelection } from "../lib/menu-options.ts";
import { outIngredients, stockItem } from "../services/stock.ts";
import { sponsoredShopIds } from "../services/ads.ts";
import { isShopOpen } from "../../shared/hours.ts";
import { notify } from "../services/notify.ts";
import { rateLimit } from "../services/ratelimit.ts";
import { refreshRefund, refundForCustomer, closeRefund, type Refund } from "../services/refunds.ts";
import { QUEUE_LAST, bumpQueue, orderQueue, queueCounts, shopQueueCount } from "../services/queue.ts";
import { pickupSlots } from "../../shared/queue.ts";
import { bkkDay } from "../lib/bkk-time.ts";

const customer = new Hono<AppEnv>();

// ---------- ร้านและเมนู (ไม่ต้อง login) ----------
customer.get("/shops", async (c) => {
  // ร้านที่ค้างค่าแพลตฟอร์มเกินกำหนดไม่แสดงในรายการ (เข้าลิงก์ร้านตรงยังได้)
  const [{ results }, sponsored, queues] = await Promise.all([
    c.env.DB.prepare("SELECT * FROM shops WHERE status = 'approved' AND fee_overdue = 0 ORDER BY name").all<Shop>(),
    sponsoredShopIds(c.env),
    queueCounts(c.env, now()),
  ]);
  return c.json({
    shops: results.map((s) => ({
      ...publicShop(s),
      delivery_summary: deliverySummary(s.delivery_config),
      sponsored: sponsored.has(s.id),
      queue_count: queues.get(s.id) ?? 0,
    })),
  });
});

customer.get("/shops/:id", async (c) => {
  const shop = await c.env.DB.prepare("SELECT * FROM shops WHERE id = ? AND status = 'approved'").bind(c.req.param("id")).first<Shop>();
  if (!shop) return c.json({ error: "ไม่พบร้าน" }, 404);
  const [cats, items, out, queueCount] = await Promise.all([
    c.env.DB.prepare("SELECT id, name FROM menu_categories WHERE shop_id = ? ORDER BY sort, name").bind(shop.id).all(),
    c.env.DB.prepare(
      "SELECT id, category_id, name, description, price, available, options, ingredients, image_key FROM menu_items WHERE shop_id = ? AND deleted_at IS NULL ORDER BY sort, name"
    )
      .bind(shop.id)
      .all<any>(),
    outIngredients(c.env, [shop.id]),
    shopQueueCount(c.env, shop.id, now()),
  ]);
  return c.json({
    shop: { ...publicShop(shop), delivery_summary: deliverySummary(shop.delivery_config), queue_count: queueCount },
    categories: cats.results,
    // ลูกค้าไม่ต้องรู้ว่าวัตถุดิบตัวไหน เห็นแค่ "หมด" ที่เมนู/ตัวเลือก
    items: items.results.map(({ image_key, ...i }: any) => {
      const st = stockItem(i as { available: number; options: string; ingredients: string }, out);
      return {
        ...i,
        available: st.available,
        ingredients: undefined,
        image_url: imageUrl(image_key),
        options: st.options.map((g) => ({ ...g, choices: g.choices.map(({ ingredients: _c, ...ch }) => ch) })),
      };
    }),
  });
});

// ช่วงนัดรับที่เลือกได้วันนี้ (ไม่แคช เพราะที่ว่างเปลี่ยนทุกออเดอร์)
customer.get("/shops/:id/slots", async (c) => {
  const shop = await c.env.DB.prepare("SELECT * FROM shops WHERE id = ? AND status = 'approved'").bind(c.req.param("id")).first<Shop>();
  if (!shop) return c.json({ error: "ไม่พบร้าน" }, 404);
  return c.json({ slots: await openSlots(c.env, shop, now()) });
});

/** ช่วงนัดรับพร้อมที่ว่าง (นับออเดอร์ที่ยังไม่ยกเลิก/ปฏิเสธ และไม่ใช่ออเดอร์ที่ทิ้งไว้ไม่จ่ายเกิน 30 นาที) */
async function openSlots(env: AppEnv["Bindings"], shop: Shop, t: number) {
  if (!shop.accept_pickup || !(shop.slot_capacity ?? 0)) return [];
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
  return pickupSlots(shop, t, shop.slot_capacity ?? 0, taken);
}

// รูปร้าน/เมนู (สาธารณะ แคชได้นาน เพราะชื่อไฟล์เป็น hash)
customer.get("/img/*", async (c) => {
  const key = c.req.path.replace(/^\/api\/img\//, "");
  if (!/^images\/[a-z0-9/_-]+\.(jpeg|png|webp|svg)$/i.test(key)) return c.text("not found", 404);
  const obj = await getSlip(c.env, key);
  if (!obj) return c.text("not found", 404);
  return c.body(obj.body, 200, {
    "Content-Type": obj.contentType,
    "Cache-Control": "public, max-age=31536000, immutable",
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
  tableLabel?: string;
  /** นัดรับ: เวลาเริ่มช่วง (unix) เฉพาะรับที่ร้าน · ไม่ส่ง = รับเร็วที่สุด */
  pickupAt?: number;
};

async function priceCart(c: { env: AppEnv["Bindings"] }, input: CartInput) {
  const raw = await c.env.DB.prepare("SELECT * FROM shops WHERE id = ? AND status = 'approved'").bind(input.shopId).first<Shop>();
  if (!raw) return { error: "ไม่พบร้าน" } as const;
  const shop = await openShop(c.env, raw);
  if (!isShopOpen(shop, now())) return { error: "ร้านปิดอยู่ตอนนี้" } as const;
  const methodOk = { pickup: shop.accept_pickup, delivery: shop.accept_delivery, dinein: shop.accept_dinein }[input.method];
  if (!methodOk) return { error: "ร้านไม่ได้เปิดรับวิธีนี้" } as const;
  const lines = (input.items ?? []).filter((l) => Number.isInteger(l.qty) && l.qty > 0 && l.qty <= 50);
  if (!lines.length) return { error: "ตะกร้าว่าง" } as const;

  const ids = lines.map((l) => l.id);
  const { results: menu } = await c.env.DB.prepare(
    `SELECT id, name, price, available, options, ingredients FROM menu_items WHERE shop_id = ? AND deleted_at IS NULL AND id IN (${ids.map(() => "?").join(",")})`
  )
    .bind(shop.id, ...ids)
    .all<{ id: string; name: string; price: number; available: number; options: string; ingredients: string }>();
  const out = await outIngredients(c.env, [shop.id]);
  const byId = new Map(menu.map((m) => [m.id, stockItem(m, out)]));
  const priced = [];
  for (const l of lines) {
    const m = byId.get(l.id);
    if (!m) return { error: "มีเมนูที่ไม่มีแล้วในตะกร้า" } as const;
    if (!m.available) return { error: `${m.name} หมดแล้ว` } as const;
    const sel = priceSelection(m.options, Array.isArray(l.choices) ? l.choices.slice(0, 40).map(String) : []);
    if ("error" in sel) return { error: `${m.name}: ${sel.error}` } as const;
    const note = typeof l.note === "string" ? l.note.trim().slice(0, 100) || null : null;
    const choices = Array.isArray(l.choices) ? l.choices.slice(0, 40).map(String).sort() : [];
    priced.push({ id: m.id, name: m.name, available: m.available, price: m.price + sel.extra, qty: l.qty, options_text: sel.text, note, choices });
  }
  const subtotal = priced.reduce((s, l) => s + l.price * l.qty, 0);

  let deliveryFee = 0;
  let distanceM: number | null = null;
  let nextFreeAt: number | null = null;
  if (input.method === "delivery") {
    if (typeof input.lat !== "number" || typeof input.lng !== "number") return { error: "กรุณาปักหมุดจุดส่ง", needsPin: true } as const;
    if (shop.lat == null || shop.lng == null) return { error: "ร้านยังไม่ได้ตั้งตำแหน่งร้าน" } as const;
    const km = roadDistanceKm(shop.lat, shop.lng, input.lat, input.lng, Number(c.env.ROAD_FACTOR) || 1.3);
    distanceM = Math.round(km * 1000);
    const fee = computeDeliveryFee(parseDeliveryConfig(shop.delivery_config), subtotal, km);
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
  return { shop, priced, subtotal, deliveryFee, distanceM, nextFreeAt, total: subtotal + deliveryFee } as const;
}

customer.post("/quote", async (c) => {
  const input = await c.req.json<CartInput>();
  const r = await priceCart(c, input);
  if ("error" in r) return c.json(r, 400);
  return c.json({
    subtotal: r.subtotal,
    delivery_fee: r.deliveryFee,
    total: r.total,
    distance_m: r.distanceM,
    next_free_at: r.nextFreeAt,
  });
});

customer.post("/orders", requireUser, rateLimit("order", 15, 600), async (c) => {
  const user = c.var.user!;
  const input = await c.req.json<CartInput>();
  const r = await priceCart(c, input);
  if ("error" in r) return c.json(r, 400);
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
  const stmts = [
    c.env.DB.prepare(
      `INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, delivery_fee, total, phone,
        delivery_lat, delivery_lng, delivery_note, distance_m, table_label, pickup_code, qr_payload, qr_expires_at, created_at, updated_at, pickup_at)
       VALUES (?, ?, ?, ?, ?, 'pending_payment', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
      input.method === "dinein" ? (input.tableLabel ?? "").slice(0, 20) || null : null,
      input.method === "pickup" ? pickupCode() : null,
      await seal(c.env, promptPayPayload(r.shop.promptpay_id, r.total)),
      t + ttl,
      t,
      t,
      pickupAt
    ),
    ...r.priced.map((l) =>
      c.env.DB.prepare(
        "INSERT INTO order_items (id, order_id, menu_item_id, name, price, qty, options_text, note, choices) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(newId(), id, l.id, l.name, l.price, l.qty, l.options_text, l.note, l.choices.length ? JSON.stringify(l.choices) : null)
    ),
  ];
  await c.env.DB.batch(stmts);
  return c.json({ id, code });
});

// ---------- ออเดอร์ของลูกค้า ----------
customer.get("/orders", requireUser, async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT o.*, s.name AS shop_name FROM orders o JOIN shops s ON s.id = o.shop_id
     WHERE o.customer_id = ? ORDER BY o.created_at DESC LIMIT 50`
  )
    .bind(c.var.user!.id)
    .all<Order & { shop_name: string }>();
  return c.json({ orders: results.map((o) => ({ ...orderView(o), shop_name: o.shop_name })) });
});

customer.get("/orders/:id", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found) return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const { order, shop } = found;
  const rawRefund = await c.env.DB.prepare("SELECT * FROM refunds WHERE order_id = ?").bind(order.id).first<Refund>();
  const refund = rawRefund ? refundForCustomer(await refreshRefund(c.env, rawRefund)) : null;
  return c.json({
    order: orderView(order),
    queue: await orderQueue(c.env, order, shop, now()),
    refund,
    items: await loadOrderItems(c.env, order.id),
    shop: { id: shop.id, name: shop.name, phone: shop.phone, promptpay_name: shop.promptpay_name },
    chat_unread:
      (
        await c.env.DB.prepare("SELECT COUNT(*) n FROM order_messages WHERE order_id = ? AND sender = 'shop' AND created_at > ?")
          .bind(order.id, order.chat_seen_customer ?? 0)
          .first<{ n: number }>()
      )?.n ?? 0,
    promptpay_hint: ((await unseal(c.env, shop.promptpay_id)) ?? "")
      .replace(/\D/g, "")
      .replace(/^(\d*)(\d{4})$/, (_m: string, a: string, b: string) => "x".repeat(a.length) + b),
  });
});

customer.get("/orders/:id/qr.svg", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found || found.role !== "customer") return c.text("not found", 404);
  if (found.order.status !== "pending_payment") return c.text("QR หมดอายุ", 410);
  const svg = renderSVG((await unseal(c.env, found.order.qr_payload))!, { ecc: "M", border: 2 });
  return c.body(svg, 200, { "Content-Type": "image/svg+xml", "Cache-Control": "private, no-store" });
});

customer.post("/orders/:id/slip", requireUser, rateLimit("slip", 10, 600), async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found || found.role !== "customer") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const { order } = found;
  if (!["pending_payment", "awaiting_slip"].includes(order.status)) return c.json({ error: "ออเดอร์นี้แนบสลิปไม่ได้แล้ว" }, 409);

  const form = await c.req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return c.json({ error: "กรุณาเลือกรูปสลิป" }, 400);
  if (file.size > maxSlipBytes(c.env)) return c.json({ error: "รูปใหญ่เกินไป" }, 400);
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return c.json({ error: "รองรับเฉพาะรูป JPG, PNG, WEBP" }, 400);

  const buf = await file.arrayBuffer();
  const hash = await sha256Hex(buf);
  const qrText = String(form.get("qr") ?? "");
  const slipQr = qrText ? parseSlipQr(qrText) : null;

  // กันสลิปซ้ำ: เลขอ้างอิงจาก QR หรือรูปเดิมเป๊ะ
  const refKeys = await slipRefKeys(c.env, slipQr?.transRef ?? null, hash);
  const owner = await findSlipOwner(c.env, refKeys);
  if (owner && owner !== order.id) return c.json({ error: "สลิปนี้ถูกใช้กับออเดอร์อื่นแล้ว" }, 409);

  const t = now();
  const ext = file.type.split("/")[1];
  const key = `slips/${order.id}/${refKeys.img.replace(/^h:/, "").slice(0, 24)}.${ext}`;
  await putSlip(c.env, key, buf, file.type);

  const check = {
    qr_read: Boolean(slipQr),
    bank_code: slipQr?.bankCode ?? null,
    uploaded_after_qr_expiry: t > order.qr_expires_at,
    minutes_since_order: Math.round((t - order.created_at) / 60),
    // ระยะแรก: ตรวจยอด/เวลาโอน/ชื่อผู้รับจากรูปยังไม่ได้ (รอ OCR) ร้านต้องยืนยันเอง
    needs_shop_confirm: true,
  };
  // แนบสลิป = เข้าคิว: ได้เลขคิวต่อจากคิวล่าสุดของร้านวันนี้ (แนบซ้ำใช้เลขเดิม)
  const day = bkkDay(t);
  await c.env.DB.batch([
    saveSlipRef(c.env, refKeys, order.id, t),
    ...(order.queue_no == null ? [bumpQueue(c.env, order.shop_id, t)] : []),
    c.env.DB.prepare(
      `UPDATE orders SET status = 'slip_review', slip_key = ?, slip_trans_ref = ?, slip_bank = ?, slip_uploaded_at = ?,
       slip_check = ?, updated_at = ?, queue_no = COALESCE(queue_no, ${QUEUE_LAST}) WHERE id = ?`
    ).bind(key, await seal(c.env, slipQr?.transRef ?? null), slipQr?.bankCode ?? null, t, JSON.stringify(check), t, order.shop_id, day, order.id),
  ]);
  c.executionCtx.waitUntil(
    notify(c.env, found.shop.owner_id, {
      kind: "order_new",
      title: [`ออเดอร์ใหม่ #${order.code} 🔔`, `New order #${order.code} 🔔`],
      body: [`รอตรวจสลิป ${(order.total / 100).toLocaleString("th-TH")}฿`, `Slip to check · ${(order.total / 100).toLocaleString("en-US")}฿`],
      url: "/shop",
    })
  );
  return c.json({ ok: true, check });
});

customer.get("/orders/:id/slip", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found || !found.order.slip_key) return c.text("not found", 404);
  const obj = await getSlip(c.env, found.order.slip_key);
  if (!obj) return c.text("not found", 404);
  return c.body(obj.body, 200, {
    "Content-Type": obj.contentType,
    "Cache-Control": "private, max-age=300",
  });
});

customer.post("/orders/:id/cancel", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found || found.role !== "customer") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  if (!["pending_payment", "awaiting_slip"].includes(found.order.status)) return c.json({ error: "ยกเลิกเองไม่ได้แล้ว ติดต่อร้าน" }, 409);
  await c.env.DB.prepare("UPDATE orders SET status = 'cancelled', updated_at = ? WHERE id = ?").bind(now(), found.order.id).run();
  return c.json({ ok: true });
});

customer.post("/orders/:id/received", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found || found.role !== "customer") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  if (!CUSTOMER_CAN_COMPLETE.includes(found.order.status)) return c.json({ error: "ยังยืนยันรับไม่ได้" }, 409);
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE orders SET status = 'completed', updated_at = ? WHERE id = ?").bind(now(), found.order.id),
    countCleanOrder(c.env, found.order.customer_id),
  ]);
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
  const b = await c.req.json<{ channel?: string; account_no?: string; account_name?: string; bank?: string }>();
  const channel = b.channel === "bank" ? "bank" : "promptpay";
  const accountNo = (b.account_no ?? "").replace(/\D/g, "");
  const accountName = (b.account_name ?? "").trim().slice(0, 80);
  const bank = channel === "bank" ? (b.bank ?? "").trim().slice(0, 40) : null;
  if (channel === "promptpay" && !/^(0\d{9}|\d{13})$/.test(accountNo)) return c.json({ error: "เบอร์หรือเลขบัตรพร้อมเพย์ไม่ถูกต้อง" }, 400);
  if (channel === "bank" && (!bank || !/^\d{10,15}$/.test(accountNo))) return c.json({ error: "กรุณาเลือกธนาคารและใส่เลขบัญชีให้ถูกต้อง" }, 400);
  if (!accountName) return c.json({ error: "กรุณาใส่ชื่อบัญชี" }, 400);
  const t = now();
  await c.env.DB.prepare(
    `UPDATE refunds SET status = 'awaiting_transfer', channel = ?, account_no = ?, account_name = ?, bank = ?,
     deadline_at = ?, updated_at = ? WHERE id = ?`
  )
    .bind(channel, await seal(c.env, accountNo), await seal(c.env, accountName), await seal(c.env, bank), t + 24 * 3600, t, r.id)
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
  const order = (await c.env.DB.prepare("SELECT shop_id, customer_id FROM orders WHERE id = ?")
    .bind(r.order_id)
    .first<{ shop_id: string; customer_id: string }>())!;
  const t = now();
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE refunds SET status = 'disputed', updated_at = ? WHERE id = ?").bind(t, r.id),
    c.env.DB.prepare(
      "INSERT OR IGNORE INTO disputes (id, kind, order_id, shop_id, customer_id, created_at) VALUES (?, 'refund_not_received', ?, ?, ?, ?)"
    ).bind(newId(), r.order_id, order.shop_id, order.customer_id, t),
  ]);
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
