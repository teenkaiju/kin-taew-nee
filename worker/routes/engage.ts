/**
 * แชทชั่วคราวต่อออเดอร์ · แจ้งเตือน Push · รีวิว · ค้นหาเมนูข้ามร้าน — mount ที่ /
 */
import { openRoom, shopChanged } from "../services/live-room.ts";
import { canCharge } from "../services/charges.ts";
import { authorViews, endedExtra, inTotal, liveOrderCards, liveProblemCards } from "../services/chat-live.ts";
import { readReplyTo, withReplies } from "../services/chat-reply.ts";
import { mayUnsend, OWN_UNSEND_SEC } from "../services/unsend.ts";
import { searchFood, suggestFood } from "../../shared/food-search.ts";
import { foodIndex } from "../services/food-index.ts";
import { maskBadWords } from "../../shared/clean-words.ts";
import { openChatRows, openMeta } from "../lib/chat-crypt.ts";
import { outIngredients, stockItem } from "../services/stock.ts";
import { Hono } from "hono";
import { newId, now, requireUser } from "../services/auth.ts";
import { loadOrderFor } from "../services/orders.ts";
import { asShopSees } from "../services/order-step.ts";
import { markShopReplied } from "../services/problems.ts";
import { notifyShopTeam } from "../services/staff.ts";
import { isShopBlocked } from "../services/blocks.ts";
import { allowedPushEndpoint, INBOX_DAYS, inboxScope, notify, pushConfigured, type Note } from "../services/notify.ts";
import { syncLive } from "../services/live.ts";
import { apnsConfigured } from "../lib/apns.ts";
import { rateLimit } from "../services/ratelimit.ts";
import { imageUrl } from "../services/shops.ts";
import { isShopOpen } from "../../shared/hours.ts";
import { inboxSql } from "../../shared/inbox.ts";
import { kindsOf } from "../../shared/shop-notes.ts";
import { listedSql } from "../../shared/shop-hold.ts";
import { chatInsert, chatPending, extraView, orderCardMeta, type ExtraRow } from "./chat-cards.ts";
import { PHOTO_EXT, photoFile, putChatPhoto, sendChatPhoto } from "../services/chat-photo.ts";
import { maxSlipBytes, readImageUpload } from "../services/storage.ts";
import type { AppEnv, Env, Order } from "../types.ts";
import { quickReplies } from "../../shared/chat-quick.ts";
import { readSaid, saidMeta } from "../services/stickers.ts";
import { ownQuickReplies, placedAt, shopQuickReplies, statusEvents } from "../lib/chat-extras.ts";
import { noteEvents, notesOfOrder, shopNotes, withItemNotes } from "../services/order-notes.ts";
import { orderQueue } from "../services/queue.ts";
import { CHAT_SHOW, chatSignal } from "../lib/chat-signal.ts";
import { problemChatState } from "../services/problems.ts";
import { receiptOf, type ReceiptRefund } from "../services/receipt.ts";
import { refundChatUntil } from "../services/refunds.ts";
import { AUTO_HIDDEN, reviewRules, tellHeld } from "../services/review-rules.ts";
import { postSupport } from "./support.ts";
import { REVIEW_TAG_LABEL, cleanReviewTags, parseReviewTags, reviewTagsValue, type ReviewTag } from "../../shared/review-tags.ts";

const engage = new Hono<AppEnv>();

const TERMINAL = ["completed", "cancelled", "rejected"];

/**
 * แชทปิดหรือยัง: ออเดอร์จบแล้วคุยต่อได้อีก 24 ชม. ครบแล้วปิดและลบ (เจ้าของสั่ง 26 ธ.ค. 2569)
 * มีเรื่องแจ้งปัญหาที่ยังเปิด = ยังไม่เริ่มนับ (ผู้ใช้ตัดสินใจ 16 ธ.ค.: แจ้งปัญหาคุยกันในแชทออเดอร์)
 * endsAt = เวลาที่แชทปิดและลบ (ปิดเรื่องปัญหาทีหลัง → นับจากเวลาปิดเรื่อง) · null = ออเดอร์ยังไม่จบ
 */
export async function chatGate(env: AppEnv["Bindings"], order: { id: string; status: string; updated_at: number }) {
  if (!TERMINAL.includes(order.status)) return { closed: false, endsAt: null as number | null };
  const p = await problemChatState(env, order.id);
  if (p.open) return { closed: false, endsAt: null as number | null };
  const endsAt = Math.max(Math.max(order.updated_at, p.closed_at ?? 0) + CHAT_KEEP_SEC, (await refundChatUntil(env, order)) ?? 0);
  return { closed: now() > endsAt, endsAt };
}
/** แชทคุยได้และเก็บไว้ 24 ชม. หลังออเดอร์ปิด แล้ว cron ลบทิ้ง */
export const CHAT_KEEP_SEC = 24 * 3600;
const REVIEW_WINDOW_SEC = 7 * 86400;
/** เห็น "กำลังพิมพ์…" ถ้าอีกฝั่งพิมพ์ล่าสุดไม่เกินกี่วินาที */
const TYPING_SEC = 6;
/** ตอบอัตโนมัติเมื่อร้านปิด: ไม่เกินชั่วโมงละครั้งต่อออเดอร์ */
const AUTO_REPLY_GAP_SEC = 3600;
/** คุยกันก่อนจ่าย: เลื่อนเวลาล่าสุดของออเดอร์ แชทจึงอยู่ในเมนูแชทของร้านต่อ (นับจากข้อความล่าสุด) */
const KEEP_UNPAID_CHAT = ", updated_at = CASE WHEN status IN ('pending_payment','awaiting_slip') THEN ?1 ELSE updated_at END";
/** เวลาที่ฝั่งนี้ลบแชทล่าสุด (แอดมินเห็นครบ) */
const clearedAt = (o: Order, role: string) => (role === "customer" ? o.chat_cleared_customer : role === "shop" ? o.chat_cleared_shop : 0) ?? 0;
/** เวลาเก็บเป็นวินาที: ข้อความใหม่ต้องมาหลังเวลาที่ลบเสมอ ไม่งั้นจะไม่ขึ้นให้ฝั่งที่เพิ่งลบ */
const nextAt = (o: Order) => Math.max(now(), Math.max(o.chat_cleared_customer ?? 0, o.chat_cleared_shop ?? 0) + 1);
// ---------- แชท ----------
const ROW = "rowid AS seq, id, sender, body, created_at, kind, meta, author_id";
type MsgRow = { seq: number; id: string; sender: string; body: string; created_at: number; kind: string; meta: string | null; author_id: string | null };

engage.get("/orders/:id/messages", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"), { staff: true, courier: true });
  if (!found) return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const { shop, role, courier } = found;
  // ร้านเห็นสถานะที่เพิ่งกดแล้ว ลูกค้ายังเห็นของเดิมจนครบ 10 วินาที
  const order = role === "shop" ? await asShopSees(c.env, found.order) : found.order;
  // แชทชั่วคราว: ออเดอร์จบเกิน 24 ชม. ถือว่าหมดอายุ (cron ลบจริงทุกคืน)
  const gate = await chatGate(c.env, order);
  const expired = gate.closed;
  // ลบแชทฝั่งตัวเองไว้: เห็นเฉพาะข้อความหลังจากนั้น
  const cleared = clearedAt(order, role);
  const me = role === "shop" ? "shop" : "customer";
  // ถาม D1 พร้อมกันรอบเดียว (เดิมรอทีละคำสั่ง): ข้อความ · คำขอเพิ่มเมนู · บล็อก · บันทึกว่าเปิดอ่านแล้ว
  // คนส่งอ่านแยกจากหน้าร้าน: ฝั่งหนึ่งเปิดอ่าน อีกฝั่งยังเห็นว่ามีข้อความใหม่
  const seenCol = courier ? "chat_seen_courier" : role === "shop" ? "chat_seen_shop" : "chat_seen_customer";
  const seenBefore = (courier ? order.chat_seen_courier : role === "shop" ? order.chat_seen_shop : order.chat_seen_customer) ?? 0;
  const [{ results }, { results: extraRows }, blockedRaw, notes] = await Promise.all([
    c.env.DB.prepare(
      // เวลาเก็บเป็นวินาที: วินาทีเดียวกันเรียงตามลำดับที่บันทึก (rowid) ไม่ใช่รหัสสุ่ม
      `SELECT * FROM (SELECT ${ROW} FROM order_messages WHERE order_id = ? AND created_at > ?
       ORDER BY created_at DESC, seq DESC LIMIT ${CHAT_SHOW}) ORDER BY created_at, seq`
    )
      .bind(order.id, cleared)
      .all<MsgRow>(),
    // คำขอเพิ่มเมนู: การ์ดในแชทอ่านสถานะล่าสุดจากตารางนี้
    c.env.DB.prepare("SELECT * FROM order_extras WHERE order_id = ? ORDER BY created_at").bind(order.id).all<ExtraRow>(),
    // ลูกค้าบล็อกร้านนี้: ไม่เห็นข้อความของร้าน (ร้านส่งใหม่ไม่ได้อยู่แล้ว)
    role !== "admin" ? isShopBlocked(c.env, order.customer_id, shop.id) : Promise.resolve(false),
    // หมายเหตุที่ร้านใส่ในออเดอร์: บรรทัดในแชท และแถบใต้รายการในการ์ด
    shopNotes(c.env, order),
  ]);
  // การ์ดออเดอร์ที่ขึ้นเอง: รายการ จำนวนคิว และเรื่องคืนเงิน ณ ตอนนี้
  const placed = placedAt(order);
  const showCard = !expired && placed != null && placed > cleared;
  const [lines, queue, refund] = showCard
    ? await Promise.all([
        c.env.DB.prepare("SELECT id, name, qty, note FROM order_items WHERE order_id = ? ORDER BY rowid LIMIT 30")
          .bind(order.id)
          .all<{ id: string; name: string; qty: number; note: string | null }>()
          .then((r) => withItemNotes(r.results, notes)),
        ["slip_review", "preparing"].includes(order.status) ? orderQueue(c.env, order, shop, now()) : null,
        TERMINAL.includes(order.status)
          ? c.env.DB.prepare("SELECT amount, status, created_at, updated_at FROM refunds WHERE order_id = ?").bind(order.id).first<ReceiptRefund>()
          : null,
      ])
    : [[], null, null];
  const extras = extraRows.map((e) => endedExtra(extraView(e), order.status));
  const added = extras.filter(inTotal).reduce((s, e) => s + e.amount, 0);
  const blocked = !!blockedRaw;
  // เพิ่งเปิดอ่านข้อความใหม่ของอีกฝั่ง → บอกห้องแชท ให้อีกฝั่งขึ้น "อ่านแล้ว" ทันที (อ่านซ้ำไม่บอก กันวนกัน)
  const peerRole = role === "shop" ? "customer" : "shop";
  const fresh = role !== "admin" && results.some((m) => m.sender === peerRole && m.created_at >= seenBefore);
  if (fresh) {
    // เขียนเฉพาะตอนมีข้อความใหม่ของอีกฝั่ง: หน้านี้ถูกดึงซ้ำตลอดที่เปิดห้องไว้
    await c.env.DB.prepare(`UPDATE orders SET ${seenCol} = ? WHERE id = ?`).bind(now(), order.id).run();
    c.executionCtx.waitUntil(chatSignal(c.env, order.id, { t: "seen", role: me }, me));
    // เครื่องอื่นของร้าน: ตัวเลขข้อความค้างลดตามทันที
    if (role === "shop") c.executionCtx.waitUntil(shopChanged(c.env, shop.id));
  }
  // เปิดแชทแล้ว แจ้งเตือนของห้องนี้ถือว่าอ่าน · open=1 = เพิ่งเปิดห้อง (คนอื่นในร้านอ่านไปก่อนแล้วก็ต้องเคลียร์ของคนนี้ด้วย)
  if (fresh || (role !== "admin" && c.req.query("open"))) {
    c.executionCtx.waitUntil(
      c.env.DB.prepare("UPDATE notifications SET read_at = ? WHERE user_id = ? AND kind = 'chat' AND url = ? AND read_at IS NULL")
        .bind(now(), c.var.user!.id, role === "shop" ? `/shop?chat=${order.id}` : `/o/${order.id}?chat=1`)
        .run()
    );
  }
  /** เฉพาะข้อความที่คนอ่านเห็นได้ · by = ใครในร้านเป็นคนพิมพ์ (ลูกค้าเห็นแค่ร้านหรือคนส่ง ไม่เห็นชื่อ) */
  const view = async (rows: MsgRow[]) => {
    const visible = blocked && role === "customer" ? rows.filter((m) => m.sender !== "shop") : rows;
    const opened = await Promise.all(
      (await openChatRows(c.env, visible, "body")).map(async (m) => ({ ...m, meta: await openMeta(c.env, m.meta), mine: m.sender === me }))
    );
    const [cards, authors] = await Promise.all([
      liveOrderCards(c.env, opened, "order_id").then((l) => liveProblemCards(c.env, l)),
      authorViews(c.env, order, shop.owner_id, opened, { shopSide: role === "shop", me: c.var.user!.id }),
    ]);
    return cards.map(({ author_id, seq: _seq, ...m }) => ({ ...m, by: (author_id && authors.get(author_id)) || null }));
  };
  const older = (ids: string[]) =>
    c.env.DB.prepare(`SELECT ${ROW} FROM order_messages WHERE order_id = ? AND created_at > ? AND id IN (SELECT value FROM json_each(?))`)
      .bind(order.id, cleared, JSON.stringify(ids))
      .all<MsgRow>()
      .then((r) => view(r.results));
  const shown = expired ? [] : await withReplies(await view(results), (m) => ({ by: m.by }), older);
  // unsend_until = คนที่เปิดอยู่ยกเลิกข้อความนี้ได้ถึงเมื่อไร (เซิร์ฟเวอร์ตรวจซ้ำตอนกด)
  const viewer = { side: me, owner: role === "shop" && shop.owner_id === c.var.user!.id };
  const messages = shown.map((m) => (role !== "admin" && mayUnsend(m, m.by, viewer) ? { ...m, unsend_until: m.created_at + OWN_UNSEND_SEC } : m));
  const peerSeen = role === "shop" ? order.chat_seen_customer : Math.max(order.chat_seen_shop ?? 0, order.chat_seen_courier ?? 0);
  const peerTyping = role === "shop" ? order.typing_customer_at : order.typing_shop_at;
  return c.json({
    me,
    // คนส่งของออเดอร์นี้: ตอบได้ แต่ไม่เห็นสลิปและยืนยันเงินส่วนเพิ่มไม่ได้
    courier,
    open: role !== "admin" && !gate.closed,
    // อ่านแล้ว: เวลาที่อีกฝั่งเปิดดูแชทล่าสุด · กำลังพิมพ์: อีกฝั่งพิมพ์ใน 6 วินาทีที่ผ่านมา
    peer_seen_at: peerSeen ?? 0,
    peer_typing: !!peerTyping && now() - peerTyping <= TYPING_SEC,
    muted: !!(role === "shop" ? order.chat_mute_shop : order.chat_mute_customer),
    events: expired ? [] : [...statusEvents(order), ...noteEvents(notes, role === "shop")].filter((e) => e.at > cleared).sort((a, b) => a.at - b.at),
    // ร้าน: ข้อความด่วนที่ตั้งเอง
    quick: role === "shop" ? shopQuickReplies(shop.chat_quick_replies) : null,
    // ข้อความด่วนของคนที่เปิดอยู่ ตามสถานะตอนนี้ (shared/chat-quick.ts)
    quick_now:
      role === "admin"
        ? []
        : quickReplies(
            courier ? "courier" : role,
            { status: order.status, method: order.method, arrived: !!order.arrived_at },
            ownQuickReplies(shop.chat_quick_replies)
          ),
    // ร้านขอเก็บเงินเพิ่มด้วย QR ได้ (คนส่งไม่ได้)
    can_charge: role === "shop" && !courier && !blocked && canCharge(order, shop),
    // ออเดอร์จบแล้ว: คุยต่อได้ถึงเวลานี้ แล้วแชทลบเอง
    deletes_at: gate.endsAt,
    closes_note: gate.closed ? "ออเดอร์จบเกิน 24 ชม. แล้ว แชทนี้ปิดแล้ว" : null,
    // blocked: ลูกค้าบล็อกร้านนี้ (ฝั่งลูกค้าเห็นปุ่มยกเลิกบล็อก · ฝั่งร้านส่งข้อความไม่ได้)
    blocked,
    messages,
    extras: expired ? [] : extras,
    // หัวห้องแชทของลูกค้าใช้ชื่อร้าน
    shop: { id: shop.id, name: shop.name, lat: shop.lat ?? null, lng: shop.lng ?? null },
    order: {
      code: order.code,
      status: order.status,
      method: order.method,
      total: order.total,
      new_total: order.total + added,
      pickup_code: order.pickup_code ?? null,
      // การ์ดออเดอร์ที่ขึ้นเอง · null = ไม่มีการ์ด (ยังไม่จ่าย หรือลบแชทไปแล้ว)
      placed_at: showCard ? placed : null,
      items: lines,
      shop_notes: showCard ? notesOfOrder(notes) : [],
      ahead: queue?.ahead ?? null,
      arrived: !!order.arrived_at,
      // เหตุผลที่ร้านหรือลูกค้ายกเลิก
      reason: (order.status === "rejected" ? order.reject_reason : order.status === "cancelled" ? order.cancel_reason : null) ?? null,
      refund: refund && { amount: refund.amount, status: refund.status },
      // ลูกค้า: ออเดอร์จบแล้วและมีใบเสร็จ การ์ดมีลิงก์ "ดูใบเสร็จ"
      receipt: role === "customer" && showCard && TERMINAL.includes(order.status) && !!receiptOf(order, extraRows, refund),
      // คนส่งไม่เห็นเรื่องเงิน
      ...(courier ? { refund: null } : {}),
    },
  });
});

engage.post("/orders/:id/messages", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"), { staff: true, courier: true });
  if (!found || found.role === "admin") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const { order, shop, role } = found;
  if ((await chatGate(c.env, order)).closed) return c.json({ error: "ออเดอร์จบเกิน 24 ชม. แล้ว ส่งข้อความไม่ได้" }, 409);
  if (role === "shop" && (await isShopBlocked(c.env, order.customer_id, shop.id)))
    return c.json({ error: "ลูกค้าบล็อกร้านนี้ ส่งข้อความหาลูกค้าไม่ได้", code: "blocked" }, 403);
  const b = await c.req
    .json<{ body?: unknown; kind?: unknown; sticker?: unknown; reply_to?: unknown; order_id?: unknown; note?: unknown; lat?: unknown; lng?: unknown }>()
    .catch(() => ({}) as Record<string, unknown>);
  const sender = role === "shop" ? "shop" : "customer";
  // การ์ด: order = ส่งออเดอร์ · arrived = ถึงร้านแล้ว (ลูกค้าเท่านั้น) · pickup = จุดรับของ (ส่งได้ทั้งสองฝั่ง)
  const kind = b.kind === "pickup" || (sender === "customer" && (b.kind === "order" || b.kind === "arrived")) ? b.kind : "text";
  const said = kind === "text" ? readSaid(b, (v) => (typeof v === "string" ? v.trim().slice(0, 500) : ""), "พิมพ์ข้อความก่อน") : null;
  if (said && "error" in said) return c.json({ error: said.error }, 400);
  let body = said?.body ?? "";
  let meta: unknown = null;
  if (kind === "order") {
    const oid = typeof b.order_id === "string" ? b.order_id : order.id;
    const o = await c.env.DB.prepare("SELECT * FROM orders WHERE id = ? AND customer_id = ? AND shop_id = ?")
      .bind(oid, order.customer_id, shop.id)
      .first<Order>();
    if (!o) return c.json({ error: "ส่งได้เฉพาะออเดอร์ของคุณที่ร้านนี้" }, 404);
    meta = await orderCardMeta(c.env, o);
    body = `ส่งออเดอร์ #${o.code}`;
  } else if (kind === "arrived") {
    meta = { code: order.code, pickup_code: order.pickup_code ?? null };
    body = order.pickup_code ? `ถึงร้านแล้ว · รหัสรับ ${order.pickup_code}` : `ถึงร้านแล้ว · ออเดอร์ #${order.code}`;
  } else if (kind === "pickup") {
    const note = typeof b.note === "string" ? b.note.trim().slice(0, 140) : "";
    const lat = Number(b.lat);
    const lng = Number(b.lng);
    const hasPos = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && b.lat != null && b.lng != null;
    if (!note && !hasPos) return c.json({ error: "บอกจุดรับของก่อน" }, 400);
    meta = { note, ...(hasPos ? { lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5 } : {}) };
    body = `จุดรับของ: ${note || "ตำแหน่งที่แชร์"}`;
  }
  const reply = said ? await readReplyTo(c.env, { table: "order_messages", col: "order_id", id: order.id }, b.reply_to) : { id: null };
  if ("error" in reply) return c.json(reply, 400);
  if (said) meta = saidMeta(said.sticker, reply.id);
  const t = nextAt(order);
  const id = c.var.sendId ?? newId();
  await c.env.DB.batch([
    await chatInsert(c.env, order.id, sender, said?.kind ?? kind, body, meta, t, id, c.var.user!.id),
    c.env.DB.prepare(
      `UPDATE orders SET ${sender === "shop" ? "chat_seen_shop" : "chat_seen_customer"} = ?1, ${found.courier ? "chat_seen_courier = ?1, " : ""}${sender === "shop" ? "typing_shop_at" : "typing_customer_at"} = 0${KEEP_UNPAID_CHAT} WHERE id = ?2`
    ).bind(t, order.id),
    // ร้านตอบในแชท → เรื่องแจ้งปัญหาที่เปิดอยู่ไม่ต้องส่งต่อทีมงาน
    ...(sender === "shop" ? [markShopReplied(c.env, order.id, t)] : []),
  ]);
  if (said) c.set("sent", { id, body, created_at: t, from: sender, courier: found.courier || undefined, ...saidMeta(said.sticker, reply.id) });
  const preview = body.length > 80 ? `${body.slice(0, 80)}…` : body;
  c.executionCtx.waitUntil(notifyChat(c.env, order, shop, sender, [preview, preview]));
  // ร้านปิดอยู่และตั้งข้อความตอบอัตโนมัติไว้: ตอบลูกค้าให้ (ไม่เกินชั่วโมงละครั้งต่อออเดอร์)
  const auto = shop.chat_auto_reply?.trim();
  if (sender === "customer" && auto && !isShopOpen(shop, t) && t - (order.chat_auto_at ?? 0) >= AUTO_REPLY_GAP_SEC) {
    await c.env.DB.batch([
      await chatInsert(c.env, order.id, "shop", "text", auto, { auto: true }, t + 1),
      c.env.DB.prepare("UPDATE orders SET chat_auto_at = ? WHERE id = ?").bind(t, order.id),
    ]);
  }
  return c.json({ id, created_at: t });
});

/** กำลังพิมพ์ (แอปส่งไม่เกินทุก 3 วินาทีขณะพิมพ์) · ไม่เขียนซ้ำถ้าเพิ่งบันทึกไป */
engage.post("/orders/:id/typing", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"), { staff: true, courier: true });
  if (!found || found.role === "admin") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const { order, role } = found;
  if ((await chatGate(c.env, order)).closed) return c.json({ ok: true });
  const col = role === "shop" ? "typing_shop_at" : "typing_customer_at";
  const t = now();
  await c.env.DB.prepare(`UPDATE orders SET ${col} = ? WHERE id = ? AND ${col} < ?`)
    .bind(t, order.id, t - 2)
    .run();
  const me = role === "shop" ? "shop" : "customer";
  c.executionCtx.waitUntil(chatSignal(c.env, order.id, { t: "typing", role: me }, me));
  return c.json({ ok: true });
});

/**
 * แชทเรียลไทม์: เปิดสาย WebSocket ไปห้องแชทของออเดอร์ (Durable Object) · โปรโตคอลใน docs/CHAT-REALTIME.md
 * - เว็บใช้คุกกี้ (ต้องมาจากเว็บเรา กันเว็บอื่นแอบเปิดสาย) · แอปมือถือใช้ Authorization: Bearer
 * - ออเดอร์ปิดแล้ว/ไม่มีห้อง = 409/503 แอปดึงแบบเดิมต่อ
 */
engage.get("/orders/:id/ws", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"), { staff: true, courier: true });
  if (!found || found.role === "admin") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  if ((await chatGate(c.env, found.order)).closed) return c.json({ error: "ออเดอร์ปิดแล้ว" }, 409);
  return openRoom(c, found.order.id, found.role === "shop" ? "shop" : "customer");
});

/**
 * ลบแชทฝั่งตัวเอง: หายจากรายการและห้องของเรา อีกฝั่งยังเห็น · อีกฝั่งทักใหม่ = ห้องกลับมาเฉพาะข้อความใหม่ · ร้าน = ทั้งทีม (คนส่งลบไม่ได้)
 * ยังมีเรื่องที่ต้องตอบในห้อง (แจ้งปัญหา ขอเพิ่มเมนู เสนอเมนูแทน) ลบไม่ได้ กันพลาดเรื่องเงินและออเดอร์
 */
engage.delete("/orders/:id/chat", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"), { staff: true });
  if (!found || found.role === "admin") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const { order, role } = found;
  const busy = await chatPending(c.env, order);
  if (busy) return c.json({ error: busy, code: "chat_pending" }, 409);
  const last = await c.env.DB.prepare("SELECT MAX(created_at) AS at FROM order_messages WHERE order_id = ?").bind(order.id).first<{ at: number | null }>();
  const t = Math.max(last?.at ?? 0, now());
  await c.env.DB.prepare(`UPDATE orders SET chat_cleared_${role} = ?, chat_seen_${role} = ? WHERE id = ?`).bind(t, t, order.id).run();
  c.executionCtx.waitUntil(
    c.env.DB.prepare("UPDATE notifications SET read_at = ? WHERE user_id = ? AND kind = 'chat' AND url = ? AND read_at IS NULL")
      .bind(t, c.var.user!.id, role === "shop" ? `/shop?chat=${order.id}` : `/o/${order.id}?chat=1`)
      .run()
  );
  return c.json({ ok: true });
});

/** ปิด/เปิดเสียงแจ้งเตือนแชทนี้ (ยังเห็นในกล่องแจ้งเตือน แต่ไม่ส่ง Push) · ร้าน = ทั้งทีม คนส่งจึงปิดเองไม่ได้ */
engage.post("/orders/:id/chat/mute", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"), { staff: true });
  if (!found || found.role === "admin") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const b = await c.req.json<{ muted?: unknown }>().catch(() => ({}) as { muted?: unknown });
  const muted = b.muted === true ? 1 : 0;
  const col = found.role === "shop" ? "chat_mute_shop" : "chat_mute_customer";
  await c.env.DB.prepare(`UPDATE orders SET ${col} = ? WHERE id = ?`).bind(muted, found.order.id).run();
  return c.json({ ok: true, muted: !!muted });
});

/** แจ้งอีกฝั่งว่ามีข้อความใหม่ในแชท */
function notifyChat(env: Env, order: Order, shop: { id: string; owner_id: string; name: string }, sender: "customer" | "shop", body: [string, string]) {
  const toShop = () => {
    const note: Note = {
      kind: "chat",
      title: [`ลูกค้า #${order.code} ส่งข้อความ`, `Customer #${order.code} sent a message`],
      body,
      url: `/shop?chat=${order.id}`,
    };
    // คนส่งของออเดอร์นี้ได้ด้วยเสมอ (ร้านปิดเสียงห้องไว้ก็ยังต้องรู้) · เฉพาะช่วงที่งานยังอยู่ในหน้างานส่ง
    const rider = order.courier_id && (["preparing", "delivering"].includes(order.status) || order.updated_at > now() - 6 * 3600) ? order.courier_id : null;
    return Promise.all([notifyShopTeam(env, shop, note, { push: !order.chat_mute_shop }), rider ? notify(env, rider, note) : null]);
  };
  // ปิดเสียงแชทนี้ไว้: ยังเก็บในกล่องแจ้งเตือน แต่ไม่ส่ง Push
  return sender === "shop"
    ? notify(
        env,
        order.customer_id,
        {
          kind: "chat",
          title: [`ข้อความจาก ${shop.name}`, `Message from ${shop.name}`],
          body,
          url: `/o/${order.id}?chat=1`,
        },
        { push: !order.chat_mute_customer }
      )
    : toShop();
}

// ---------- รูปในแชท ----------
/** ขนาดไฟล์สูงสุดต่อรูป: แอปย่อเป็น WebP 1280px ก่อนส่ง (ปกติไม่เกิน 300 KB) */
const CHAT_PHOTO_BYTES = 3 * 1024 * 1024;

/** ส่งรูปในแชท (ลูกค้าหรือร้าน): เก็บแบบเข้ารหัสใน chat/{orderId}/ ลบพร้อมแชท 24 ชม. หลังออเดอร์ปิด */
engage.post("/orders/:id/messages/photo", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"), { staff: true, courier: true });
  if (!found || found.role === "admin") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const { order, shop, role } = found;
  if ((await chatGate(c.env, order)).closed) return c.json({ error: "ออเดอร์จบเกิน 24 ชม. แล้ว ส่งรูปไม่ได้" }, 409);
  if (role === "shop" && (await isShopBlocked(c.env, order.customer_id, shop.id)))
    return c.json({ error: "ลูกค้าบล็อกร้านนี้ ส่งข้อความหาลูกค้าไม่ได้", code: "blocked" }, 403);
  const up = await readImageUpload(c, Math.min(CHAT_PHOTO_BYTES, maxSlipBytes(c.env)));
  if ("error" in up) return c.json({ error: up.error }, 400);
  const sender = role === "shop" ? "shop" : "customer";
  const id = c.var.sendId ?? newId();
  const t = nextAt(order);
  const meta = await putChatPhoto(c.env, `chat/${order.id}`, `${id}.${PHOTO_EXT[up.type]}`, up);
  await c.env.DB.batch([
    await chatInsert(c.env, order.id, sender, "image", "ส่งรูป", meta, t, id, c.var.user!.id),
    c.env.DB.prepare(
      `UPDATE orders SET ${sender === "shop" ? "chat_seen_shop" : "chat_seen_customer"} = ?1, ${found.courier ? "chat_seen_courier = ?1, " : ""}${sender === "shop" ? "typing_shop_at" : "typing_customer_at"} = 0${KEEP_UNPAID_CHAT} WHERE id = ?2`
    ).bind(t, order.id),
  ]);
  if (sender === "shop") await markShopReplied(c.env, order.id, t).run();
  c.executionCtx.waitUntil(notifyChat(c.env, order, shop, sender, ["ส่งรูป", "Sent a photo"]));
  return c.json({ id, created_at: t });
});

/** ดูรูปในแชท: เฉพาะลูกค้าและร้านของออเดอร์นี้ · แอดมินดูได้เฉพาะรูปที่ถูกแจ้ง */
engage.get("/orders/:id/messages/:mid/photo", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"), { staff: true, courier: true });
  if (!found) return c.text("not found", 404);
  const { order, shop, role } = found;
  const gate = await chatGate(c.env, order);
  if (gate.closed) return c.text("not found", 404);
  const m = await c.env.DB.prepare("SELECT id, sender, meta FROM order_messages WHERE id = ? AND order_id = ? AND kind = 'image'")
    .bind(c.req.param("mid"), order.id)
    .first<{ id: string; sender: string; meta: string | null }>();
  if (!m) return c.text("not found", 404);
  if (role === "admin") {
    const rep = await c.env.DB.prepare("SELECT id FROM chat_reports WHERE order_id = ? AND message_id = ? LIMIT 1").bind(order.id, m.id).first();
    if (!rep) return c.text("not found", 404);
  } else if (role === "customer" && m.sender === "shop" && (await isShopBlocked(c.env, order.customer_id, shop.id))) {
    return c.text("not found", 404);
  }
  const file = photoFile(await openMeta(c.env, m.meta));
  return file ? sendChatPhoto(c, `chat/${order.id}/${file}`) : c.text("not found", 404);
});

// ---------- ข้อพิพาทเรื่องเงิน: ยินยอมให้แอดมินดูสลิป ----------
/** ใครเป็นเจ้าของสลิปในข้อพิพาทแต่ละแบบ */
const SLIP_OWNER: Record<string, "customer" | "shop"> = { payment_not_received: "customer", refund_not_received: "shop" };

engage.get("/orders/:id/dispute", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found) return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const d = await c.env.DB.prepare("SELECT id, kind, status, slip_shared_at FROM disputes WHERE order_id = ? AND status = 'open' LIMIT 1")
    .bind(found.order.id)
    .first<{ id: string; kind: string; status: string; slip_shared_at: number | null }>();
  if (!d) return c.json({ dispute: null });
  return c.json({
    dispute: { kind: d.kind, slip_shared: Boolean(d.slip_shared_at), can_share: SLIP_OWNER[d.kind] === found.role && !d.slip_shared_at },
  });
});

engage.post("/orders/:id/dispute/share-slip", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found) return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const d = await c.env.DB.prepare("SELECT id, kind FROM disputes WHERE order_id = ? AND status = 'open' LIMIT 1")
    .bind(found.order.id)
    .first<{ id: string; kind: string }>();
  if (!d || SLIP_OWNER[d.kind] !== found.role) return c.json({ error: "ไม่มีเรื่องที่ต้องยินยอม" }, 409);
  await c.env.DB.prepare("UPDATE disputes SET slip_shared_at = ? WHERE id = ? AND slip_shared_at IS NULL").bind(now(), d.id).run();
  return c.json({ ok: true });
});

// ---------- Push ----------
/** แอป iOS: ลงทะเบียน device token ของ APNs (ส่งแจ้งเตือนจริงได้เมื่อมีคีย์ APNs · ตอนนี้เก็บไว้ก่อน) */
engage.post("/push/apns", requireUser, rateLimit("push", 10, 3600), async (c) => {
  const b = await c.req.json<{ token?: unknown; environment?: unknown }>().catch(() => ({}) as { token?: unknown; environment?: unknown });
  const token = typeof b.token === "string" && /^[0-9a-f]{32,200}$/i.test(b.token) ? b.token.toLowerCase() : "";
  if (!token) return c.json({ error: "token ไม่ถูกต้อง" }, 400);
  const env = b.environment === "sandbox" ? "sandbox" : "production";
  const t = now();
  await c.env.DB.prepare(
    `INSERT INTO apns_tokens (token, user_id, environment, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (token) DO UPDATE SET user_id = excluded.user_id, environment = excluded.environment, updated_at = excluded.updated_at`
  )
    .bind(token, c.var.user!.id, env, t, t)
    .run();
  return c.json({ ok: true });
});

engage.delete("/push/apns/:token", requireUser, async (c) => {
  await c.env.DB.prepare("DELETE FROM apns_tokens WHERE token = ? AND user_id = ?").bind(c.req.param("token").toLowerCase(), c.var.user!.id).run();
  return c.json({ ok: true });
});
/** แอป iOS: token ของการ์ดแจ้งเตือนสดหนึ่งใบ (Live Activity) */
engage.post("/orders/:id/live", requireUser, rateLimit("live", 60, 3600), async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found || found.role !== "customer") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const b = await c.req.json<{ token?: unknown; environment?: unknown }>().catch(() => ({}) as { token?: unknown; environment?: unknown });
  const token = typeof b.token === "string" && /^[0-9a-f]{32,400}$/i.test(b.token) ? b.token.toLowerCase() : "";
  if (!token) return c.json({ error: "token ไม่ถูกต้อง" }, 400);
  const t = now();
  await c.env.DB.prepare(
    `INSERT INTO live_activities (token, order_id, shop_id, user_id, environment, state, created_at) VALUES (?, ?, ?, ?, ?, NULL, ?)
     ON CONFLICT (token) DO UPDATE SET order_id = excluded.order_id, shop_id = excluded.shop_id, user_id = excluded.user_id, environment = excluded.environment, state = NULL`
  )
    .bind(token, found.order.id, found.shop.id, c.var.user!.id, b.environment === "sandbox" ? "sandbox" : "production", t)
    .run();
  // สถานะอาจเปลี่ยนไประหว่างที่แอปขอ token
  c.executionCtx.waitUntil(syncLive(c.env, found.shop.id, t));
  // push = หลังบ้านส่งอัปเดตตอนแอปปิดได้ไหม (มีกุญแจ APNs แล้ว)
  return c.json({ ok: true, push: apnsConfigured(c.env) });
});

engage.delete("/live/:token", requireUser, async (c) => {
  await c.env.DB.prepare("DELETE FROM live_activities WHERE token = ? AND user_id = ?").bind(c.req.param("token").toLowerCase(), c.var.user!.id).run();
  return c.json({ ok: true });
});
/** แอป Android: ลงทะเบียน FCM token (ส่งแจ้งเตือนจริงเมื่อมี secret FCM_SERVICE_ACCOUNT · ไม่มี = เก็บไว้ก่อน) */
engage.post("/push/fcm", requireUser, rateLimit("push", 10, 3600), async (c) => {
  const b = await c.req.json<{ token?: unknown }>().catch(() => ({}) as { token?: unknown });
  const token = typeof b.token === "string" && /^[A-Za-z0-9_:\-]{20,400}$/.test(b.token) ? b.token : "";
  if (!token) return c.json({ error: "token ไม่ถูกต้อง" }, 400);
  const t = now();
  await c.env.DB.prepare(
    `INSERT INTO fcm_tokens (token, user_id, created_at, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (token) DO UPDATE SET user_id = excluded.user_id, updated_at = excluded.updated_at`
  )
    .bind(token, c.var.user!.id, t, t)
    .run();
  return c.json({ ok: true });
});

engage.delete("/push/fcm/:token", requireUser, async (c) => {
  await c.env.DB.prepare("DELETE FROM fcm_tokens WHERE token = ? AND user_id = ?").bind(c.req.param("token"), c.var.user!.id).run();
  return c.json({ ok: true });
});
engage.get("/push/key", (c) => c.json({ key: pushConfigured(c.env) ? c.env.VAPID_PUBLIC_KEY : null }));

engage.post("/push/subscribe", requireUser, rateLimit("push", 10, 3600), async (c) => {
  const b = await c.req.json<{ endpoint?: unknown }>().catch(() => ({}) as { endpoint?: unknown });
  const endpoint = typeof b.endpoint === "string" ? b.endpoint : "";
  if (!allowedPushEndpoint(endpoint)) return c.json({ error: "เบราว์เซอร์นี้ยังไม่รองรับการแจ้งเตือน" }, 400);
  await c.env.DB.prepare("INSERT OR REPLACE INTO push_subscriptions (endpoint, user_id, created_at) VALUES (?, ?, ?)")
    .bind(endpoint, c.var.user!.id, now())
    .run();
  return c.json({ ok: true });
});

engage.post("/push/unsubscribe", requireUser, async (c) => {
  const b = await c.req.json<{ endpoint?: unknown }>().catch(() => ({}) as { endpoint?: unknown });
  if (typeof b.endpoint === "string")
    await c.env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?").bind(b.endpoint, c.var.user!.id).run();
  return c.json({ ok: true });
});

/** service worker เรียกเมื่อได้สัญญาณ push: คืนแจ้งเตือนที่ยังไม่ได้แสดง (ไม่มีก็คืนอันล่าสุด) */
engage.get("/push/inbox", async (c) => {
  const user = c.var.user;
  if (!user) return c.json({ notifications: [] });
  const en = c.req.query("lang") === "en";
  const t = now();
  const { results: sealed } = await c.env.DB.prepare(
    `SELECT id, title, body, title_en, body_en, url, kind FROM notifications
     WHERE user_id = ? AND delivered_at IS NULL AND created_at > ? ORDER BY created_at LIMIT 5`
  )
    .bind(user.id, t - 3600)
    .all<{ id: string; title: string; body: string; title_en: string; body_en: string; url: string; kind: string }>();
  const results = await openChatRows(c.env, sealed, "body", "body_en");
  if (results.length)
    await c.env.DB.prepare(`UPDATE notifications SET delivered_at = ? WHERE id IN (${results.map(() => "?").join(",")})`)
      .bind(t, ...results.map((r) => r.id))
      .run();
  return c.json({
    notifications: results.map((r) => ({
      id: r.id,
      tag: r.kind === "chat" ? `chat-${r.url}` : r.id,
      title: en && r.title_en ? r.title_en : r.title,
      body: en && r.body_en ? r.body_en : r.body,
      url: r.url,
    })),
  });
});

// ---------- กล่องแจ้งเตือนในแอป ----------
engage.get("/notifications", requireUser, async (c) => {
  const en = c.req.query("lang") === "en";
  const { results: sealed } = await c.env.DB.prepare(
    `SELECT id, kind, title, body, title_en, body_en, url, created_at, read_at FROM notifications
     WHERE user_id = ? AND created_at > ?${inboxScope(c.req.url)} ORDER BY created_at DESC LIMIT 50`
  )
    .bind(c.var.user!.id, now() - INBOX_DAYS * 86400)
    .all<{
      id: string;
      kind: string;
      title: string;
      body: string;
      title_en: string;
      body_en: string;
      url: string;
      created_at: number;
      read_at: number | null;
    }>();
  const results = await openChatRows(c.env, sealed, "body", "body_en");
  // ร้านของแต่ละเรื่อง (ให้แอปขึ้นรูปร้าน): ลิงก์หน้าร้านบอกอยู่แล้ว ลิงก์ออเดอร์ถามฐานหลัก (คนละฐานกับแจ้งเตือน)
  const orderIds = [...new Set(results.flatMap((r) => /^\/o\/([^/?]+)/.exec(r.url)?.[1] ?? []))];
  const shopOf = new Map<string, string>();
  if (orderIds.length) {
    const { results: rows } = await c.env.DB.prepare("SELECT id, shop_id FROM orders WHERE id IN (SELECT value FROM json_each(?)) AND customer_id = ?")
      .bind(JSON.stringify(orderIds), c.var.user!.id)
      .all<{ id: string; shop_id: string }>();
    for (const r of rows) shopOf.set(r.id, r.shop_id);
  }
  return c.json({
    notifications: results.map((r) => ({
      id: r.id,
      kind: r.kind,
      title: en && r.title_en ? r.title_en : r.title,
      body: en && r.body_en ? r.body_en : r.body,
      url: r.url,
      shop_id: /^\/s\/([^/?]+)/.exec(r.url)?.[1] ?? shopOf.get(/^\/o\/([^/?]+)/.exec(r.url)?.[1] ?? "") ?? null,
      created_at: r.created_at,
      read: r.read_at != null,
    })),
    days: INBOX_DAYS,
  });
});

/** อ่านแล้ว: ส่ง ids = อ่านเฉพาะอันนั้น · category = ทั้งหมวดของร้าน (เช่น เปิดหน้าออเดอร์) · ไม่ส่ง = อ่านทั้งหมด */
engage.post("/notifications/read", requireUser, async (c) => {
  const b = await c.req.json<{ ids?: unknown; category?: unknown }>().catch(() => ({}) as { ids?: unknown; category?: unknown });
  const t = now();
  const ids = Array.isArray(b.ids) ? b.ids.filter((x): x is string => typeof x === "string" && x.length <= 64).slice(0, 50) : null;
  if (ids && !ids.length) return c.json({ ok: true });
  if (typeof b.category === "string") {
    const kinds = kindsOf(b.category);
    if (!kinds.length) return c.json({ error: "หมวดไม่ถูกต้อง" }, 400);
    await c.env.DB.prepare(
      `UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL${inboxSql("shop")} AND kind IN (${kinds.map(() => "?").join(",")})`
    )
      .bind(t, c.var.user!.id, ...kinds)
      .run();
    return c.json({ ok: true });
  }
  await c.env.DB.prepare(
    `UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL${ids ? ` AND id IN (${ids.map(() => "?").join(",")})` : inboxScope(c.req.url)}`
  )
    .bind(t, c.var.user!.id, ...(ids ?? []))
    .run();
  return c.json({ ok: true });
});

// ---------- รีวิว ----------
engage.post("/orders/:id/review", requireUser, rateLimit("review", 10, 3600), async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found || found.role !== "customer") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const { order, shop } = found;
  if (order.status !== "completed") return c.json({ error: "รีวิวได้หลังได้รับอาหารแล้ว" }, 409);
  if (now() - order.updated_at > REVIEW_WINDOW_SEC) return c.json({ error: "รีวิวได้ภายใน 7 วันหลังออเดอร์สำเร็จ" }, 409);
  const b = await c.req.json<{ rating?: unknown; body?: unknown; tags?: unknown }>().catch(() => ({}) as { rating?: unknown; body?: unknown; tags?: unknown });
  const rating = Math.round(Number(b.rating));
  if (!(rating >= 1 && rating <= 5)) return c.json({ error: "เลือกดาว 1–5" }, 400);
  const raw = typeof b.body === "string" ? b.body.trim().slice(0, 300) : "";
  const body = maskBadWords(raw);
  const tags = cleanReviewTags(b.tags) ?? [];
  const t = now();
  const rules = await reviewRules(c.env);
  // มีคำหยาบ: ซ่อนไว้ก่อน แอดมินดูแล้วค่อยแสดง (ไม่นับดาวระหว่างซ่อน)
  const held = rules.auto_hide && body !== raw;
  const r = await c.env.DB.prepare(
    "INSERT OR IGNORE INTO reviews (order_id, shop_id, customer_id, rating, body, tags, created_at, hidden_at, hidden_note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
  )
    .bind(order.id, shop.id, order.customer_id, rating, body, reviewTagsValue(tags), t, held ? t : null, held ? AUTO_HIDDEN : null)
    .run();
  if (!r.meta.changes) return c.json({ error: "รีวิวออเดอร์นี้ไปแล้ว" }, 409);
  if (held) {
    c.executionCtx.waitUntil(tellHeld(c.env, shop.id, order.code));
    return c.json({ ok: true });
  }
  await c.env.DB.prepare("UPDATE shops SET rating_sum = rating_sum + ?, rating_count = rating_count + 1 WHERE id = ?").bind(rating, shop.id).run();
  c.executionCtx.waitUntil(
    notify(c.env, shop.owner_id, {
      kind: "review",
      title: [`รีวิวใหม่ ${"★".repeat(rating)}`, `New review ${"★".repeat(rating)}`],
      body: [body || tags.map((k) => REVIEW_TAG_LABEL[k]).join(" · ") || `ออเดอร์ #${order.code}`, body || `Order #${order.code}`],
      url: "/shop/reviews",
    })
  );
  if (rules.low_alert && rating <= 2)
    c.executionCtx.waitUntil(
      postSupport(c.env, shop.id, "system", null, `มีรีวิว ${rating} ดาว ออเดอร์ #${order.code} ตอบลูกค้าได้ที่หน้ารีวิว`, { keepClosed: true }).catch(() => {})
    );
  return c.json({ ok: true });
});

engage.get("/orders/:id/review", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found) return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const row = await c.env.DB.prepare("SELECT rating, body, tags, reply, team_reply, created_at FROM reviews WHERE order_id = ?")
    .bind(found.order.id)
    .first<{ tags: string | null }>();
  const review = row ? { ...row, tags: parseReviewTags(row.tags) } : null;
  const canReview = found.role === "customer" && !review && found.order.status === "completed" && now() - found.order.updated_at <= REVIEW_WINDOW_SEC;
  return c.json({ review, can_review: canReview });
});

/** ?tag=tasty กรองตามป้าย · summary นับจากรีวิวที่แสดงอยู่ทั้งหมด ไม่ใช่แค่ที่ส่งมา */
engage.get("/shops/:id/reviews", async (c) => {
  const shop = c.req.param("id");
  const tag = cleanReviewTags([c.req.query("tag")])?.[0] ?? null;
  const [list, stars, tagRows, liked] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT r.order_id AS id, r.rating, r.body, r.tags, r.reply, r.team_reply, r.created_at, u.name,
         (SELECT i.name FROM order_items i WHERE i.order_id = r.order_id ORDER BY i.rowid LIMIT 1) AS menu,
         (SELECT COUNT(DISTINCT i.menu_item_id) FROM order_items i WHERE i.order_id = r.order_id) AS menus
       FROM reviews r JOIN users u ON u.id = r.customer_id
       WHERE r.shop_id = ?1 AND r.hidden_at IS NULL AND (?2 IS NULL OR r.tags LIKE ?2) ORDER BY r.created_at DESC LIMIT 30`
    ).bind(shop, tag && `%"${tag}"%`),
    c.env.DB.prepare("SELECT rating, COUNT(*) AS n FROM reviews WHERE shop_id = ? AND hidden_at IS NULL GROUP BY rating").bind(shop),
    c.env.DB.prepare("SELECT tags, COUNT(*) AS n FROM reviews WHERE shop_id = ? AND hidden_at IS NULL AND tags IS NOT NULL GROUP BY tags").bind(shop),
    // เมนูแนะนำ = เมนูในออเดอร์ที่ได้ 4–5 ดาว และยังขายอยู่
    c.env.DB.prepare(
      `SELECT i.menu_item_id AS id, COUNT(DISTINCT i.order_id) AS n FROM reviews r JOIN order_items i ON i.order_id = r.order_id
       JOIN menu_items m ON m.id = i.menu_item_id AND m.deleted_at IS NULL AND m.available = 1
       WHERE r.shop_id = ? AND r.hidden_at IS NULL AND r.rating >= 4 GROUP BY i.menu_item_id ORDER BY n DESC, m.sort LIMIT 6`
    ).bind(shop),
  ]);
  const count = new Map((stars.results as { rating: number; n: number }[]).map((r) => [r.rating, r.n]));
  const tags: Partial<Record<ReviewTag, number>> = {};
  for (const r of tagRows.results as { tags: string; n: number }[]) for (const k of parseReviewTags(r.tags)) tags[k] = (tags[k] ?? 0) + r.n;
  const best = (liked.results as { id: string; n: number }[]).map((r) => ({ id: r.id, reviews: r.n }));
  const sold = best.length ? [] : ((await foodIndex(c.env)).top.get(shop) ?? []).map((m) => ({ id: m.id, reviews: 0 }));
  const rows = list.results as {
    id: string;
    rating: number;
    body: string;
    tags: string | null;
    reply: string | null;
    team_reply: string | null;
    created_at: number;
    name: string;
    menu: string | null;
    menus: number;
  }[];
  return c.json({
    reviews: rows.map(({ name, tags, menu, menus, ...r }) => ({
      ...r,
      tags: parseReviewTags(tags),
      name: maskName(name),
      menu,
      menu_more: Math.max(0, menus - 1),
    })),
    // stars[0] = 1 ดาว … stars[4] = 5 ดาว
    summary: { stars: [1, 2, 3, 4, 5].map((n) => count.get(n) ?? 0), tags },
    /** reviews = จำนวนออเดอร์ 4–5 ดาวที่สั่งเมนูนี้ · 0 = ร้านยังไม่มีรีวิว จึงใช้เมนูขายดีแทน */
    recommended: best.length ? best : sold,
  });
});

/** ชื่อคนรีวิวที่คนอื่นเห็น: ตัวแรกแล้วปิดที่เหลือ "เมย์" → "ม***" (สระหน้าไม่นับเป็นตัวแรก) */
export function maskName(name: string): string {
  const first = Array.from((name || "").trim().replace(/^[เแโใไ]+/, ""))[0] ?? "ล";
  return `${first.toUpperCase()}***`;
}

export function shortName(name: string): string {
  const parts = (name || "ลูกค้า").trim().split(/\s+/);
  return parts.length > 1 ? `${parts[0]} ${parts[1][0]}.` : parts[0];
}

// ---------- ค้นหาเมนูข้ามร้าน ----------
/**
 * ตอบ items (เมนูที่ตรง รูปแบบเดิมที่แอป Android ใช้อยู่) + results (ร้านที่ตรง พร้อมเมนูในร้านนั้น) + suggest (คำแนะนำระหว่างพิมพ์)
 * วิธีให้คะแนนอยู่ใน shared/food-search.ts · รายละเอียดร้านหน้าจอเอาจาก /shops
 */
engage.get("/search", async (c) => {
  const q = (c.req.query("q") ?? "").trim().slice(0, 60);
  const { shops, menus, rows } = await foodIndex(c.env);
  if (!q) return c.json({ items: [], query: { text: "", fixed: false }, results: [], similar: [], suggest: suggestFood("", shops, menus) });
  const r = searchFood(q, shops, menus);
  const brief = (id: string) => rows.get(id)!;
  return c.json({
    items: r.items.slice(0, 40).map(brief),
    query: { text: r.query.text, fixed: r.query.fixed },
    results: r.shops.slice(0, 40).map((s) => ({ shop_id: s.id, score: s.score, named: s.named, count: s.items.length, items: s.items.slice(0, 6).map(brief) })),
    similar: r.similar.map((shop_id) => ({ shop_id })),
    suggest: suggestFood(q, shops, menus),
  });
});

// ---------- วงล้อสุ่มเมนู (หน้า /spin) ----------
/** เมนูที่พร้อมขายของทุกร้าน (ร้านทดลองแยกไปที่ /demo/spin/menu) · ไม่มีรูป/คำอธิบาย ให้คำตอบเล็ก */
async function spinMenu(env: AppEnv["Bindings"], demo: boolean) {
  const { results } = await env.DB.prepare(
    `SELECT m.id, m.name, m.price, m.image_key, m.available, m.options, m.ingredients, s.id AS shop_id, s.name AS shop_name
     FROM menu_items m JOIN shops s ON s.id = m.shop_id
     WHERE s.status = 'approved' AND s.fee_overdue = 0 AND s.demo_only = ? AND ${listedSql("s")} AND m.deleted_at IS NULL AND m.available = 1
     ORDER BY s.id, m.sort
     LIMIT 800`
  )
    .bind(demo ? 1 : 0)
    .all<{
      id: string;
      name: string;
      price: number;
      image_key: string | null;
      available: number;
      options: string;
      ingredients: string;
      shop_id: string;
      shop_name: string;
    }>();
  const out = await outIngredients(
    env,
    results.map((r) => r.shop_id)
  );
  return results
    .filter((r) => stockItem(r, out).available)
    .map((r) => ({ id: r.id, name: r.name, price: r.price, image_url: imageUrl(r.image_key), shop_id: r.shop_id, shop_name: r.shop_name }));
}

engage.get("/spin/menu", async (c) => c.json({ items: await spinMenu(c.env, false) }));
engage.get("/demo/spin/menu", requireUser, async (c) => c.json({ items: c.var.user!.is_demo ? await spinMenu(c.env, true) : [] }));

export default engage;
