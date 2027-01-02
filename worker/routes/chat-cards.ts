/**
 * การ์ดในแชทออเดอร์ + ขอเพิ่มเมนู (แอป iOS ตามแคนวาส) — mount ที่ /
 *
 * ลูกค้าส่งการ์ดได้ 3 แบบผ่าน POST /orders/:id/messages (kind = order | arrived | pickup) — ดู engage.ts
 * ขอเพิ่มเมนู: ลูกค้าขอ → ร้านรับ/ไม่รับ → ลูกค้าสแกน QR พร้อมเพย์ของร้าน (ยอดส่วนเพิ่มเท่านั้น) + แนบสลิป → ร้านยืนยันรับเงิน
 * เงินเข้าบัญชีพร้อมเพย์ของร้านโดยตรง แอปแค่สร้าง QR · ไม่แก้ orders.total (ยอดใหม่ = total + ส่วนเพิ่มที่ร้านรับ)
 */
import { payeeNames } from "../services/pay-ways.ts";
import { openMeta, sealChat } from "../lib/chat-crypt.ts";
import { problemChatState } from "../services/problems.ts";
import { Hono } from "hono";
import { renderSVG } from "uqr";
import type { AppEnv, Env, Order, Shop } from "../types.ts";
import { newId, now, requireUser } from "../services/auth.ts";
import { loadOrderFor, statusIn } from "../services/orders.ts";
import { dropCharge } from "../services/charges.ts";
import { notifyShopTeam } from "../services/staff.ts";
import { notify } from "../services/notify.ts";
import { syncLive } from "../services/live.ts";
import { isShopBlocked } from "../services/blocks.ts";
import { rateLimit } from "../services/ratelimit.ts";
import { promptPayPayload } from "../lib/promptpay.ts";
import { unseal } from "../lib/vault.ts";
import { takeSlip } from "../services/slip-intake.ts";
import { askBankForShop } from "../services/slip-bank.ts";
import { amountMatches } from "../../shared/slip-amount.ts";
import { crossBad, crossCheck, transferTime } from "../../shared/slip-cross.ts";
import { readSlipText } from "../../shared/slip-read.ts";
import { slipDate, slipDateMatches } from "../../shared/slip.ts";
import { claimSlipRef, findSlipOwner, refuseSlipRef, slipRefKeys } from "../services/slip-refs.ts";
import { outIngredients, stockItem } from "../services/stock.ts";
import { endedExtra, inTotal } from "../services/chat-live.ts";
import { addToRefund, canAddToRefund, notInRefund, refundOf } from "../services/refund-due.ts";
import { chatGate } from "./engage.ts";
import { deleteSlip, getSlip, putSlip } from "../services/storage.ts";

const chatCards = new Hono<AppEnv>();

const TERMINAL = ["completed", "cancelled", "rejected"];
const CANCELLED: Order["status"][] = ["cancelled", "rejected"];
/** ขอเพิ่มได้หลังจ่ายเงินออเดอร์หลักแล้ว จนกว่าออเดอร์จะจบ */
export const EXTRA_OK: Order["status"][] = ["slip_review", "preparing", "ready", "delivering", "delivered", "served"];
export const MAX_OPEN_EXTRAS = 3;
const MAX_EXTRA_ITEMS = 10;

export type ExtraRow = {
  id: string;
  order_id: string;
  items: string;
  note: string;
  amount: number;
  status: "pending" | "accepted" | "rejected" | "paid_review" | "paid" | "cancelled";
  /** ร้านขอเก็บเงินเพิ่ม (#211) = shop · items ว่าง */
  asked_by: "customer" | "shop";
  in_refund: number | null;
  slip_key: string | null;
  slip_uploaded_at: number | null;
  created_at: number;
  updated_at: number;
};

export function extraView(e: ExtraRow) {
  const { slip_key, items, in_refund: _r, ...rest } = e;
  return { ...rest, items: JSON.parse(items) as { item_id: string; name: string; qty: number; price: number }[], has_slip: Boolean(slip_key) };
}

export const bahtText = (satang: number) => (satang / 100).toLocaleString("th-TH", { minimumFractionDigits: satang % 100 ? 2 : 0 });

/** ใส่ข้อความระบบ/การ์ดลงแชท (ทุกแบบมี body อ่านได้ ใช้กับหน้าเว็บเก่าและตัวอย่างในรายการแชท) */
export async function chatInsert(
  env: Env,
  orderId: string,
  sender: "customer" | "shop",
  kind: string,
  body: string,
  meta: unknown,
  t: number,
  id: string = newId(),
  author: string | null = null
) {
  return env.DB.prepare("INSERT INTO order_messages (id, order_id, sender, body, created_at, kind, meta, author_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(
    id,
    orderId,
    sender,
    await sealChat(env, body.slice(0, 500)),
    t,
    kind,
    meta == null ? null : await sealChat(env, JSON.stringify(meta)),
    author
  );
}

/** ฝั่งร้านตอบแล้ว = ร้านอ่านถึงตรงนี้ · คนส่งเป็นคนตอบ = คนส่งอ่านแล้วด้วย */
export const shopSeen = (env: Env, orderId: string, t: number, courier: boolean) =>
  env.DB.prepare(`UPDATE orders SET chat_seen_shop = ?1${courier ? ", chat_seen_courier = ?1" : ""} WHERE id = ?2`).bind(t, orderId);

/** มีเรื่องที่ต้องตอบค้างอยู่ในห้องไหม (คืนข้อความบอกผู้ใช้) · ใช้ก่อนลบแชท */
export async function chatPending(env: Env, order: Order): Promise<string | null> {
  if ((await problemChatState(env, order.id)).open) return "มีเรื่องแจ้งปัญหาที่ยังไม่จบ ลบแชทนี้ยังไม่ได้";
  if (["completed", "cancelled", "rejected"].includes(order.status)) return null;
  const extra = await env.DB.prepare("SELECT 1 AS x FROM order_extras WHERE order_id = ? AND status IN ('pending','accepted','paid_review') LIMIT 1")
    .bind(order.id)
    .first();
  if (extra) return "มีคำขอเพิ่มเมนูหรือเก็บเงินเพิ่มที่ยังไม่จบ ลบแชทนี้ยังไม่ได้";
  if (!SWAP_OK.includes(order.status)) return null;
  const { results } = await env.DB.prepare("SELECT meta FROM order_messages WHERE order_id = ? AND kind = 'swap'").bind(order.id).all<{ meta: string }>();
  const metas = await Promise.all(results.map((m) => openMeta(env, m.meta) as Promise<SwapMeta | null>));
  return metas.some((m) => m?.status === "pending") ? "มีข้อเสนอเปลี่ยนเมนูที่ยังไม่ตอบ ลบแชทนี้ยังไม่ได้" : null;
}

/** สรุปออเดอร์สำหรับการ์ด "ส่งออเดอร์": ร้านเห็นรายการ ยอดเงิน สถานะ และรหัสรับ ไม่เห็นเบอร์โทรหรือข้อมูลอื่นของลูกค้า */
export async function orderCardMeta(env: Env, o: Order) {
  const { results } = await env.DB.prepare("SELECT name, qty FROM order_items WHERE order_id = ? ORDER BY rowid LIMIT 20")
    .bind(o.id)
    .all<{ name: string; qty: number }>();
  return {
    order_id: o.id,
    code: o.code,
    status: o.status,
    method: o.method,
    total: o.total,
    pickup_code: o.pickup_code ?? null,
    items: results.map((r) => ({ name: r.name, qty: r.qty })),
  };
}

async function loadExtra(env: Env, orderId: string, id: string) {
  return env.DB.prepare("SELECT * FROM order_extras WHERE id = ? AND order_id = ?").bind(id, orderId).first<ExtraRow>();
}

// ---------- ลูกค้า: ออเดอร์ของฉันที่ส่งเข้าแชทร้านนี้ได้ ----------
chatCards.get("/orders/:id/chat/shareable", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found || found.role !== "customer") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const { results } = await c.env.DB.prepare(
    `SELECT o.id, o.code, o.status, o.method, o.total, o.created_at,
       (SELECT GROUP_CONCAT(i.name || ' x' || i.qty, ' · ') FROM order_items i WHERE i.order_id = o.id) AS item_summary
     FROM orders o WHERE o.customer_id = ? AND o.shop_id = ? AND o.created_at > ? ORDER BY o.created_at DESC LIMIT 10`
  )
    .bind(found.order.customer_id, found.shop.id, now() - 30 * 86400)
    .all();
  return c.json({ orders: results });
});

// ---------- ขอเพิ่มเมนู ----------
chatCards.get("/orders/:id/extras", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"), { staff: true, courier: true });
  if (!found) return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const { results } = await c.env.DB.prepare("SELECT * FROM order_extras WHERE order_id = ? ORDER BY created_at").bind(found.order.id).all<ExtraRow>();
  const extras = results.map((e) => endedExtra(extraView(e), found.order.status));
  const added = extras.filter(inTotal).reduce((s, e) => s + e.amount, 0);
  return c.json({ extras, base_total: found.order.total, new_total: found.order.total + added });
});

chatCards.post("/orders/:id/extras", requireUser, rateLimit("extra", 10, 600), async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found || found.role !== "customer") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const { order, shop } = found;
  if (!EXTRA_OK.includes(order.status)) return c.json({ error: "ขอเพิ่มเมนูได้หลังจ่ายเงินแล้ว และก่อนออเดอร์จบ" }, 409);
  if (order.pay_method === "payshop") return c.json({ error: "ออเดอร์ที่จ่ายตรงกับร้านขอเพิ่มเมนูกับร้านโดยตรง" }, 409);
  if (await isShopBlocked(c.env, order.customer_id, shop.id)) return c.json({ error: "คุณบล็อกร้านนี้อยู่" }, 409);
  const open = await c.env.DB.prepare("SELECT COUNT(*) n FROM order_extras WHERE order_id = ? AND status IN ('pending','accepted','paid_review')")
    .bind(order.id)
    .first<{ n: number }>();
  if ((open?.n ?? 0) >= MAX_OPEN_EXTRAS) return c.json({ error: "มีคำขอที่ยังไม่จบหลายรายการแล้ว รอร้านก่อน" }, 409);

  const b = await c.req.json<{ items?: unknown; note?: unknown }>().catch(() => ({}) as { items?: unknown; note?: unknown });
  const want = new Map<string, number>();
  for (const x of Array.isArray(b.items) ? b.items : []) {
    const id = typeof x?.item_id === "string" ? x.item_id : "";
    const qty = Math.floor(Number(x?.qty));
    if (id && qty > 0 && qty <= 20) want.set(id, Math.min(20, (want.get(id) ?? 0) + qty));
  }
  if (!want.size || want.size > MAX_EXTRA_ITEMS) return c.json({ error: "เลือกเมนูที่จะขอเพิ่ม" }, 400);
  const ids = [...want.keys()];
  const { results: menu } = await c.env.DB.prepare(
    `SELECT id, name, price FROM menu_items WHERE shop_id = ? AND deleted_at IS NULL AND available = 1 AND id IN (${ids.map(() => "?").join(",")})`
  )
    .bind(shop.id, ...ids)
    .all<{ id: string; name: string; price: number }>();
  if (menu.length !== ids.length) return c.json({ error: "บางเมนูหมดหรือไม่มีแล้ว ลองเลือกใหม่" }, 409);
  const items = menu.map((m) => ({ item_id: m.id, name: m.name, qty: want.get(m.id)!, price: m.price }));
  const amount = items.reduce((s, i) => s + i.qty * i.price, 0);
  if (amount <= 0) return c.json({ error: "ยอดส่วนเพิ่มต้องมากกว่า 0" }, 400);
  const note = typeof b.note === "string" ? b.note.trim().slice(0, 140) : "";

  const t = now();
  const id = newId();
  const summary = items.map((i) => `${i.name} ×${i.qty}`).join(", ");
  await c.env.DB.batch([
    c.env.DB.prepare(
      "INSERT INTO order_extras (id, order_id, items, note, amount, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)"
    ).bind(id, order.id, JSON.stringify(items), note, amount, t, t),
    await chatInsert(c.env, order.id, "customer", "extra", `ขอเพิ่มเมนู: ${summary} (${bahtText(amount)}฿)`, { extra_id: id }, t),
    c.env.DB.prepare("UPDATE orders SET chat_seen_customer = ? WHERE id = ?").bind(t, order.id),
  ]);
  c.executionCtx.waitUntil(
    notifyShopTeam(c.env, shop, {
      kind: "chat",
      title: [`#${order.code} ขอเพิ่มเมนู`, `#${order.code} asks to add items`],
      body: [`${summary} · ${bahtText(amount)}฿ กดรับหรือไม่รับในแชท`, `${summary} · ${bahtText(amount)}฿ · accept or decline in chat`],
      url: `/shop?chat=${order.id}`,
    })
  );
  return c.json({ id, amount, status: "pending" });
});

/** ลูกค้ายกเลิกคำขอที่ร้านยังไม่ตอบ หรือร้านรับแล้วแต่ยังไม่จ่าย · ร้านขอเก็บเงินเพิ่ม: ร้านยกเลิก หรือลูกค้าไม่จ่าย (chat-charge.ts) */
chatCards.post("/orders/:id/extras/:eid/cancel", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"), { staff: true });
  if (!found) return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const asked = await loadExtra(c.env, found.order.id, c.req.param("eid"));
  if (asked?.asked_by === "shop") return dropCharge(c, found, asked);
  if (found.role !== "customer") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const t = now();
  const r = await c.env.DB.prepare(
    "UPDATE order_extras SET status = 'cancelled', updated_at = ? WHERE id = ? AND order_id = ? AND status IN ('pending','accepted')"
  )
    .bind(t, c.req.param("eid"), found.order.id)
    .run();
  if (!r.meta.changes) return c.json({ error: "ยกเลิกคำขอนี้ไม่ได้แล้ว" }, 409);
  await (
    await chatInsert(c.env, found.order.id, "customer", "extra_update", "ยกเลิกคำขอเพิ่มเมนู", { extra_id: c.req.param("eid"), status: "cancelled" }, t)
  ).run();
  return c.json({ ok: true });
});

/** ร้าน: รับ / ไม่รับคำขอเพิ่มเมนู */
chatCards.post("/orders/:id/extras/:eid/answer", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"), { staff: true, courier: true });
  if (!found || found.role !== "shop") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const { order, shop } = found;
  if (TERMINAL.includes(order.status)) return c.json({ error: "ออเดอร์ปิดแล้ว" }, 409);
  const b = await c.req.json<{ accept?: unknown }>().catch(() => ({}) as { accept?: unknown });
  const accept = b.accept === true;
  const ex = await loadExtra(c.env, order.id, c.req.param("eid"));
  if (!ex || ex.status !== "pending") return c.json({ error: "คำขอนี้ตอบไปแล้วหรือถูกยกเลิก" }, 409);
  if (accept && !shop.promptpay_id) return c.json({ error: "ร้านยังไม่ได้ตั้งพร้อมเพย์ รับคำขอที่ต้องจ่ายเพิ่มไม่ได้" }, 409);
  const t = now();
  const status = accept ? "accepted" : "rejected";
  const r = await c.env.DB.prepare("UPDATE order_extras SET status = ?, updated_at = ? WHERE id = ? AND status = 'pending'").bind(status, t, ex.id).run();
  if (!r.meta.changes) return c.json({ error: "คำขอนี้ตอบไปแล้ว" }, 409);
  const text = accept ? `ร้านรับคำขอเพิ่มเมนูแล้ว จ่ายเพิ่ม ${bahtText(ex.amount)}฿` : "ร้านไม่รับคำขอเพิ่มเมนูนี้";
  await c.env.DB.batch([
    await chatInsert(c.env, order.id, "shop", "extra_update", text, { extra_id: ex.id, status }, t, undefined, c.var.user!.id),
    shopSeen(c.env, order.id, t, found.courier),
  ]);
  c.executionCtx.waitUntil(
    notify(c.env, order.customer_id, {
      kind: "chat",
      title: [`${shop.name}`, `${shop.name}`],
      body: [text, accept ? `Added items accepted · pay ${(ex.amount / 100).toLocaleString("en-US")}฿ more` : "The shop declined the added items"],
      url: `/o/${order.id}?chat=1`,
    })
  );
  return c.json({ ok: true, status });
});

/** ลูกค้า: QR พร้อมเพย์ของร้าน ยอดส่วนเพิ่มเท่านั้น (หลังร้านรับคำขอ) */
chatCards.get("/orders/:id/extras/:eid/qr.svg", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found || found.role !== "customer") return c.text("not found", 404);
  const ex = await loadExtra(c.env, found.order.id, c.req.param("eid"));
  if (!ex || ex.status !== "accepted" || TERMINAL.includes(found.order.status)) return c.text("QR ใช้ไม่ได้แล้ว", 410);
  const pp = await unseal(c.env, (found.shop as Shop).promptpay_id);
  if (!pp) return c.text("ร้านยังไม่ได้ตั้งพร้อมเพย์", 410);
  const svg = renderSVG(promptPayPayload(pp, ex.amount), { ecc: "M", border: 2 });
  return c.body(svg, 200, { "Content-Type": "image/svg+xml", "Cache-Control": "private, no-store" });
});

/** ลูกค้า (แอป): ข้อความ QR พร้อมเพย์ส่วนเพิ่ม ให้แอปวาด QR เองและบันทึกลงคลังรูปได้ */
chatCards.get("/orders/:id/extras/:eid/qr", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found || found.role !== "customer") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const ex = await loadExtra(c.env, found.order.id, c.req.param("eid"));
  if (!ex || ex.status !== "accepted" || TERMINAL.includes(found.order.status)) return c.json({ error: "QR ใช้ไม่ได้แล้ว" }, 410);
  const pp = await unseal(c.env, (found.shop as Shop).promptpay_id);
  if (!pp) return c.json({ error: "ร้านยังไม่ได้ตั้งพร้อมเพย์" }, 410);
  c.header("Cache-Control", "private, no-store");
  return c.json({ payload: promptPayPayload(pp, ex.amount), amount: ex.amount, promptpay_name: found.shop.promptpay_name ?? null });
});

/** ลูกค้า: แนบสลิปส่วนเพิ่ม (ตรวจเหมือนสลิปออเดอร์: ต้องอ่าน QR ได้ วันที่ตรง ไม่ซ้ำ) */
chatCards.post("/orders/:id/extras/:eid/slip", requireUser, rateLimit("slip", 10, 600), async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found || found.role !== "customer") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const { order, shop } = found;
  const ex = await loadExtra(c.env, order.id, c.req.param("eid"));
  if (!ex || ex.status !== "accepted") return c.json({ error: "คำขอนี้แนบสลิปไม่ได้แล้ว" }, 409);
  // โอนไปก่อนออเดอร์จบ: ยังแนบได้ตลอดที่แชทเปิดอยู่ · ร้านโอนคืนรอบแรกไปแล้วเพิ่มยอดไม่ได้
  if ((await chatGate(c.env, order)).closed) return c.json({ error: "แชทนี้ปิดแล้ว แจ้งปัญหาจากหน้าออเดอร์ได้ภายใน 7 วัน" }, 409);
  if (CANCELLED.includes(order.status) && !canAddToRefund(await refundOf(c.env, order.id)))
    return c.json({ error: "ร้านโอนคืนเงินออเดอร์นี้ไปแล้ว แจ้งปัญหาจากหน้าออเดอร์เรื่องส่วนที่จ่ายเพิ่ม" }, 409);

  const slip = await takeSlip(c.env, await c.req.formData());
  if ("error" in slip) return c.json({ error: slip.error, ...(slip.code ? { code: slip.code } : {}) }, slip.status);
  const slipQr = slip.qr;
  const t = now();
  const date = slipDate(slipQr, ex.updated_at);
  if (date && !slipDateMatches(date, ex.created_at, t))
    return c.json({ error: "วันที่โอนบนสลิปไม่ตรงกับวันที่ขอเพิ่มเมนู ใช้สลิปของการโอนครั้งนี้", code: "slip_date_mismatch" }, 422);
  const owner = `extra:${ex.id}`;
  const refKeys = await slipRefKeys(c.env, slipQr.transRef, slip.hash);
  const used = await findSlipOwner(c.env, refKeys);
  if (used && used !== owner) return c.json({ error: "สลิปนี้ถูกใช้แล้ว" }, 409);

  if (!(await claimSlipRef(c.env, refKeys, owner, t))) return c.json({ error: "สลิปนี้ถูกใช้แล้ว" }, 409);
  // เทียบเหมือนสลิปออเดอร์ · มีข้อขัดกันหรือยอดไม่ตรง = เตือนร้านในแจ้งเตือน (ไม่บอกลูกค้าว่าข้อไหน)
  const read = slip.text ? readSlipText(slip.text, { qr: slipQr, payee: payeeNames(shop), shopName: shop.name }) : null;
  const transfer = transferTime(read?.text ?? { date: null, time: null }, { orderedAt: ex.updated_at, sentAt: t });
  const ownOdd =
    (read?.amount != null && !amountMatches(read.amount, ex.amount)) ||
    crossBad(
      crossCheck(read?.text ?? { ref: null, to: null, date: null, time: null }, {
        qr: slipQr,
        image: slip.image,
        payee: payeeNames(shop),
        shopName: shop.name,
        transfer,
      })
    );
  const bank =
    c.var.user!.is_demo || slip.image === "mismatch"
      ? null
      : await askBankForShop(c.env, shop as Shop, slipQr, { amount: ex.amount, from: ex.created_at, until: t, kind: "extra" });
  const answered = !!bank && bank.state !== "off";
  const sure = bank?.state === "ok" && slip.image !== "mismatch";
  const odd = slip.image === "mismatch" || (answered ? bank.state === "bad" || bank.state === "not_found" : ownOdd);

  const key = `slips/${order.id}/extra-${refKeys.img.replace(/^h:/, "").slice(0, 24)}.${slip.ext}`;
  await putSlip(c.env, key, slip.buf, slip.type);
  // จองก่อน: แนบซ้อนกันหรือยกเลิกไปก่อน ต้องไม่มีข้อความในแชทและไม่แจ้งร้าน
  const saved = await c.env.DB.prepare(
    "UPDATE order_extras SET status = 'paid_review', slip_key = ?, slip_uploaded_at = ?, updated_at = ? WHERE id = ? AND status = 'accepted'"
  )
    .bind(key, t, t, ex.id)
    .run();
  if (!saved.meta.changes) {
    const cur = await c.env.DB.prepare("SELECT slip_key FROM order_extras WHERE id = ?").bind(ex.id).first<{ slip_key: string | null }>();
    if (cur?.slip_key !== key) await deleteSlip(c.env, key);
    if (!cur?.slip_key) await refuseSlipRef(c.env, refKeys, owner);
    return c.json({ error: "คำขอนี้แนบสลิปไม่ได้แล้ว" }, 409);
  }
  await c.env.DB.batch([
    await chatInsert(c.env, order.id, "customer", "extra_update", `แนบสลิปส่วนเพิ่ม ${bahtText(ex.amount)}฿ แล้ว`, { extra_id: ex.id, status: "paid_review" }, t),
    c.env.DB.prepare("UPDATE orders SET chat_seen_customer = ? WHERE id = ?").bind(t, order.id),
  ]);
  c.executionCtx.waitUntil(
    notifyShopTeam(c.env, shop, {
      kind: "chat",
      title: [`#${order.code} แนบสลิปส่วนเพิ่ม`, `#${order.code} sent an extra slip`],
      body: odd
        ? [
            `⚠️ ข้อมูลบนสลิปไม่ตรง ${bahtText(ex.amount)}฿ เช็กแอปธนาคารก่อนยืนยัน`,
            `⚠️ Slip details don't match · ${(ex.amount / 100).toLocaleString("en-US")}฿ · check your bank first`,
          ]
        : sure
          ? [`ธนาคารยืนยันสลิป ${bahtText(ex.amount)}฿ กดยืนยันในแชทได้เลย`, `Bank confirmed ${(ex.amount / 100).toLocaleString("en-US")}฿ · confirm in chat`]
          : [`${bahtText(ex.amount)}฿ เช็กเงินเข้าแล้วกดยืนยันในแชท`, `${(ex.amount / 100).toLocaleString("en-US")}฿ · check your bank and confirm in chat`],
      url: `/shop?chat=${order.id}`,
    })
  );
  return c.json({ ok: true, status: "paid_review" });
});

/** ร้าน: ดูสลิปส่วนเพิ่ม (ลูกค้าดูของตัวเองได้ด้วย) */
chatCards.get("/orders/:id/extras/:eid/slip", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"), { staff: true });
  if (!found || found.role === "admin") return c.text("not found", 404);
  const ex = await loadExtra(c.env, found.order.id, c.req.param("eid"));
  const obj = ex?.slip_key ? await getSlip(c.env, ex.slip_key) : null;
  if (!obj) return c.text("not found", 404);
  return c.body(obj.body as ArrayBuffer, 200, { "Content-Type": obj.contentType, "Cache-Control": "private, no-store" });
});

/** ร้าน: ยืนยันได้รับเงินส่วนเพิ่ม (ok: false = ไม่พบเงินเข้า ให้ลูกค้าแนบใหม่) */
chatCards.post("/orders/:id/extras/:eid/confirm", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"), { staff: true });
  if (!found || found.role !== "shop") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const { order, shop } = found;
  const ex = await loadExtra(c.env, order.id, c.req.param("eid"));
  const b = await c.req.json<{ ok?: unknown }>().catch(() => ({}) as { ok?: unknown });
  const ok = b.ok !== false;
  // ร้านกด "ไม่พบเงินเข้า" ไปแล้ว แล้วเงินเพิ่งเข้า: ยืนยันจากสลิปเดิมได้ (เฉพาะที่ร้านขอเก็บเพิ่ม)
  const found2nd = ok && ex?.asked_by === "shop" && ex.status === "accepted" && !!ex.slip_key;
  if (!ex || (ex.status !== "paid_review" && !found2nd)) return c.json({ error: "ยังไม่มีสลิปส่วนเพิ่มให้ยืนยัน" }, 409);
  const t = now();
  // ออเดอร์ถูกยกเลิก: สลิปที่แนบก่อนยกเลิกรวมอยู่ในยอดคืนแล้ว · แนบทีหลัง = เพิ่มเข้ายอดคืนเมื่อร้านยืนยันว่าเงินเข้า
  const dropped = CANCELLED.includes(order.status);
  const refund = dropped ? await refundOf(c.env, order.id) : null;
  const late = dropped && notInRefund(refund, ex);
  if (dropped && !late && !ok) return c.json({ error: "ส่วนเพิ่มนี้รวมอยู่ในยอดที่ต้องคืนแล้ว ถ้าเงินไม่เข้าจริง ทักทีมงานในแชท" }, 409);
  if (late && ok && !canAddToRefund(refund)) return c.json({ error: "เรื่องคืนเงินของออเดอร์นี้โอนไปแล้ว ตกลงส่วนนี้กับลูกค้าในแชท" }, 409);
  const status = ok ? "paid" : "accepted";
  const text = !ok ? "ร้านยังไม่พบเงินส่วนเพิ่ม เช็กสลิปแล้วแนบใหม่" : `ร้านได้รับเงินส่วนเพิ่ม ${bahtText(ex.amount)}฿ แล้ว${late ? " รวมในยอดที่ร้านต้องคืน" : ""}`;
  // จองก่อน: กดสองเครื่องพร้อมกันต้องเพิ่มยอดคืนครั้งเดียว
  // ออเดอร์เพิ่งถูกยกเลิกระหว่างนี้ก็ไม่ผ่าน (ยอดคืนนับไปแล้วจากสถานะเดิม) กดใหม่จะเข้าทางของออเดอร์ที่ยกเลิก
  const won = await c.env.DB.prepare(
    `UPDATE order_extras SET status = ?1, updated_at = ?2, in_refund = CASE WHEN ?3 THEN 1 ELSE in_refund END WHERE id = ?4 AND status = ?5
       AND (SELECT ${statusIn(CANCELLED)} FROM orders WHERE id = ?6) = ?7`
  )
    .bind(status, t, late && ok ? 1 : 0, ex.id, ex.status, order.id, dropped ? 1 : 0)
    .run();
  if (!won.meta.changes) return c.json({ error: "คำขอนี้เพิ่งเปลี่ยนไป เปิดแชทดูอีกครั้ง" }, 409);
  await c.env.DB.batch([
    ...(late && ok ? [addToRefund(c.env, order.id, ex.amount, t)] : []),
    await chatInsert(c.env, order.id, "shop", "extra_update", text, { extra_id: ex.id, status }, t, undefined, c.var.user!.id),
    c.env.DB.prepare("UPDATE orders SET chat_seen_shop = ? WHERE id = ?").bind(t, order.id),
  ]);
  c.executionCtx.waitUntil(
    notify(c.env, order.customer_id, {
      kind: "chat",
      title: [shop.name, shop.name],
      body: [text, ok ? "The shop received your extra payment" : "The shop hasn't found your extra payment yet"],
      url: `/o/${order.id}?chat=1`,
    })
  );
  return c.json({ ok: true, status });
});

// ---------- ร้านเสนอเมนูแทน (ราคาเท่ากันเท่านั้น ไม่มีเงินเพิ่มหรือคืน) ----------
/** เสนอได้หลังลูกค้าจ่าย จนกว่าอาหารพร้อม */
const SWAP_OK = ["slip_review", "preparing"];
const MAX_OPEN_SWAPS = 3;
type Line = { id: string; menu_item_id: string; name: string; price: number; qty: number };
type SwapMeta = {
  line_id: string;
  from_id: string;
  from: string;
  to_id: string;
  to: string;
  price: number;
  qty: number;
  status: "pending" | "accepted" | "rejected";
};

/** เมนูที่ขายได้ตอนนี้ และไม่บังคับเลือกตัวเลือก (บังคับเลือก = ร้านเลือกแทนลูกค้าไม่ได้) */
async function swapMenu(env: Env, shopId: string) {
  const [{ results }, out] = await Promise.all([
    env.DB.prepare("SELECT * FROM menu_items WHERE shop_id = ? AND deleted_at IS NULL ORDER BY sort, name").bind(shopId).all<any>(),
    outIngredients(env, [shopId]),
  ]);
  return results
    .map((i) => stockItem(i, out))
    .filter((i: any) => i.available && !i.options.some((g: { min: number }) => g.min > 0))
    .map((i: any) => ({ id: i.id as string, name: i.name as string, price: i.price as number }));
}

/** ร้าน: รายการในออเดอร์ พร้อมเมนูราคาเท่ากันที่เสนอแทนได้ */
chatCards.get("/orders/:id/swaps", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"), { staff: true });
  if (!found || found.role !== "shop") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const [{ results }, menu] = await Promise.all([
    c.env.DB.prepare("SELECT id, menu_item_id, name, price, qty FROM order_items WHERE order_id = ? ORDER BY rowid").bind(found.order.id).all<Line>(),
    swapMenu(c.env, found.shop.id),
  ]);
  return c.json({
    lines: results.map((l) => ({
      id: l.id,
      name: l.name,
      price: l.price,
      qty: l.qty,
      choices: menu.filter((m) => m.price === l.price && m.id !== l.menu_item_id).map(({ id, name }) => ({ id, name })),
    })),
  });
});

chatCards.post("/orders/:id/swaps", requireUser, rateLimit("swap", 10, 600), async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"), { staff: true });
  if (!found || found.role !== "shop") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const { order, shop } = found;
  if (!SWAP_OK.includes(order.status)) return c.json({ error: "เสนอเมนูแทนได้หลังลูกค้าจ่าย และก่อนอาหารพร้อม" }, 409);
  if (await isShopBlocked(c.env, order.customer_id, shop.id)) return c.json({ error: "ลูกค้าบล็อกร้านนี้ ส่งข้อความหาลูกค้าไม่ได้", code: "blocked" }, 403);
  const b = await c.req.json<{ line_id?: unknown; menu_item_id?: unknown }>().catch(() => ({}) as { line_id?: unknown; menu_item_id?: unknown });
  const line = await c.env.DB.prepare("SELECT id, menu_item_id, name, price, qty FROM order_items WHERE id = ? AND order_id = ?")
    .bind(String(b.line_id ?? ""), order.id)
    .first<Line>();
  if (!line) return c.json({ error: "ไม่พบรายการนี้ในออเดอร์" }, 404);
  const to = (await swapMenu(c.env, shop.id)).find((m) => m.id === b.menu_item_id);
  if (!to || to.id === line.menu_item_id) return c.json({ error: "เมนูนี้หมดหรือเสนอแทนไม่ได้" }, 409);
  if (to.price !== line.price) return c.json({ error: "เสนอได้เฉพาะเมนูราคาเท่ากัน" }, 409);
  const { results: before } = await c.env.DB.prepare("SELECT meta FROM order_messages WHERE order_id = ? AND kind = 'swap'")
    .bind(order.id)
    .all<{ meta: string }>();
  const open = (await Promise.all(before.map((m) => openMeta(c.env, m.meta) as Promise<SwapMeta | null>))).filter((m) => m?.status === "pending");
  if (open.some((m) => m!.line_id === line.id)) return c.json({ error: "เสนอเมนูแทนรายการนี้ไปแล้ว รอลูกค้าตอบ" }, 409);
  if (open.length >= MAX_OPEN_SWAPS) return c.json({ error: "มีคำขอที่ยังไม่จบหลายรายการแล้ว รอลูกค้าตอบก่อน" }, 409);
  const t = now();
  const id = newId();
  const meta: SwapMeta = {
    line_id: line.id,
    from_id: line.menu_item_id,
    from: line.name,
    to_id: to.id,
    to: to.name,
    price: line.price,
    qty: line.qty,
    status: "pending",
  };
  const text = `${line.name} หมด เสนอ ${to.name} แทน ราคาเท่าเดิม`;
  await c.env.DB.batch([
    await chatInsert(c.env, order.id, "shop", "swap", text, meta, t, id, c.var.user!.id),
    c.env.DB.prepare("UPDATE orders SET chat_seen_shop = ? WHERE id = ?").bind(t, order.id),
  ]);
  c.executionCtx.waitUntil(
    notify(c.env, order.customer_id, {
      kind: "chat",
      title: [shop.name, shop.name],
      body: [`${text} กดตอบในแชท`, `${line.name} is sold out · ${to.name} instead, same price? Reply in chat`],
      url: `/o/${order.id}?chat=1`,
    })
  );
  c.executionCtx.waitUntil(syncLive(c.env, shop.id, t));
  return c.json({ id });
});

/** ลูกค้า: ตกลงเปลี่ยน หรือไม่เปลี่ยน · ตกลง = รายการในออเดอร์เปลี่ยน ยอดเงินเท่าเดิม */
chatCards.post("/orders/:id/swaps/:mid/answer", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found || found.role !== "customer") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const { order, shop } = found;
  if (!SWAP_OK.includes(order.status)) return c.json({ error: "ออเดอร์นี้เปลี่ยนเมนูไม่ได้แล้ว" }, 409);
  const accept = (await c.req.json<{ accept?: unknown }>().catch(() => ({}) as { accept?: unknown })).accept === true;
  const m = await c.env.DB.prepare("SELECT id, meta FROM order_messages WHERE id = ? AND order_id = ? AND kind = 'swap'")
    .bind(c.req.param("mid"), order.id)
    .first<{ id: string; meta: string }>();
  const meta = m && ((await openMeta(c.env, m.meta)) as SwapMeta | null);
  if (!m || !meta) return c.json({ error: "ไม่พบข้อเสนอนี้" }, 404);
  if (meta.status !== "pending") return c.json({ error: "ตอบข้อเสนอนี้ไปแล้ว" }, 409);
  const t = now();
  const next = await sealChat(c.env, JSON.stringify({ ...meta, status: accept ? "accepted" : "rejected" }));
  // เทียบ meta เดิม: กดซ้ำหรือกดสองเครื่องพร้อมกัน มีครั้งเดียวที่ผ่าน
  const r = await c.env.DB.prepare("UPDATE order_messages SET meta = ? WHERE id = ? AND meta = ?").bind(next, m.id, m.meta).run();
  if (!r.meta.changes) return c.json({ error: "ตอบข้อเสนอนี้ไปแล้ว" }, 409);
  const text = accept ? `ตกลง เปลี่ยนเป็น ${meta.to}` : `ไม่เปลี่ยน ${meta.from}`;
  await c.env.DB.batch([
    ...(accept
      ? [
          c.env.DB.prepare(
            "UPDATE order_items SET menu_item_id = ?, name = ?, options_text = NULL, choices = NULL WHERE id = ? AND order_id = ? AND menu_item_id = ? AND price = ?"
          ).bind(meta.to_id, meta.to, meta.line_id, order.id, meta.from_id, meta.price),
        ]
      : []),
    await chatInsert(c.env, order.id, "customer", "text", text, null, t),
    c.env.DB.prepare("UPDATE orders SET chat_seen_customer = ? WHERE id = ?").bind(t, order.id),
  ]);
  c.executionCtx.waitUntil(
    notifyShopTeam(c.env, shop, {
      kind: "chat",
      title: [`#${order.code} ตอบเรื่องเมนูแทน`, `#${order.code} replied about the swap`],
      body: [text, accept ? `OK, change to ${meta.to}` : `Keep ${meta.from}`],
      url: `/shop?chat=${order.id}`,
    })
  );
  c.executionCtx.waitUntil(syncLive(c.env, shop.id, t));
  return c.json({ ok: true });
});

export default chatCards;
