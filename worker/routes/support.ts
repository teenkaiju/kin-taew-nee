import { loadOrderItems } from "../services/orders.ts";
import { names, pick } from "../services/pick.ts";
import { openChat, openChatRows, openMeta, sealChat } from "../lib/chat-crypt.ts";
import { readReplyTo, withReplies } from "../services/chat-reply.ts";
import { readSaid, saidMeta } from "../services/stickers.ts";
import { Hono, type Context } from "hono";
import type { AppEnv, Env } from "../types.ts";
import { newId, now, requireAdmin, requireUser } from "../services/auth.ts";
import { ownShopOf } from "../services/shops.ts";
import { HELP_SEC, currentGrant, grantView, type HelpGrant } from "../services/help.ts";
import { notify } from "../services/notify.ts";
import { notifyAdmins } from "../services/admin-alerts.ts";
import { shortName } from "./engage.ts";
import { closeTeamCase, dropNote, teamUnreadForAdmins, UNSEND_SEC, UNSENT_TEXT } from "../services/team-chat.ts";
import {
  caseCols,
  caseScore,
  caseState,
  caseView,
  CLOSED_TEXT,
  closeCase,
  idleCases,
  inboxCase,
  lastCase,
  rateCase,
  touchCase,
  clearOwnChat,
} from "../services/cases.ts";
import { PHOTO_EXT, photoFile, putChatPhoto, sendChatPhoto } from "../services/chat-photo.ts";
import { deleteImage, maxSlipBytes, readImageUpload } from "../services/storage.ts";
import { ADMIN_INBOX, openRoom, roomSeen, supportRoom, teamRoomChanged } from "../services/live-room.ts";
import { CHAT_SHOW, chatSignal } from "../lib/chat-signal.ts";
import { liveOrderCards } from "../services/chat-live.ts";
import { cleanTopic, topicTitle } from "../../shared/help-topics.ts";

/** ข้อความซัพพอร์ตเก็บ 90 วัน (ลบใน cron รายวัน) */
export const SUPPORT_KEEP_SEC = 90 * 86400;

type Msg = {
  id: string;
  sender: "shop" | "team" | "system";
  author_id: string | null;
  author_name: string | null;
  body: string;
  kind: string;
  meta: string | null;
  created_at: number;
};

type Shape = (m: { sender: string; kind: string; author_name: string | null }) => { author_name: string | null; mine: boolean };
/** ร้านเห็นแค่ "แอดมิน" (หลายคนช่วยกันตอบ) ชื่อจริงอยู่เฉพาะฝั่งแอดมิน */
const forShop: Shape = (m) => ({ author_name: m.sender === "team" ? "แอดมิน" : null, mine: m.sender === "shop" });
const forTeam: Shape = (m) => ({
  author_name: m.sender === "team" ? shortName(m.author_name ?? "แอดมิน") : null,
  mine: m.sender === "team" || m.kind === "grant",
});

/** after = ทีมงานลบแชทไว้ถึงเมื่อไร (เฉพาะฝั่งแอดมิน) · shape = ฝั่งไหนเปิดอ่าน */
async function messages(env: Env, shopId: string, shape: Shape, after = 0) {
  const cols = "id, sender, author_id, body, kind, meta, created_at";
  const view = async (rows: Omit<Msg, "author_name">[]) => {
    const who = await names(
      env,
      "users",
      rows.map((m) => m.author_id)
    );
    return Promise.all(
      (await openChatRows(env, rows, "body")).map(async (m) => ({
        ...m,
        meta: (await openMeta(env, m.meta)) as Record<string, any> | null,
        ...shape({ ...m, author_name: who.get(m.author_id ?? "") ?? null }),
      }))
    );
  };
  const { results } = await env.DB.prepare(
    `SELECT ${cols} FROM support_messages WHERE shop_id = ? AND created_at > ? ORDER BY created_at DESC, rowid DESC LIMIT ${CHAT_SHOW}`
  )
    .bind(shopId, after)
    .all<Omit<Msg, "author_name">>();
  const older = (ids: string[]) =>
    env.DB.prepare(`SELECT ${cols} FROM support_messages WHERE shop_id = ? AND created_at > ? AND id IN (SELECT value FROM json_each(?))`)
      .bind(shopId, after, JSON.stringify(ids))
      .all<Omit<Msg, "author_name">>()
      .then((r) => view(r.results));
  const list = await withReplies(await view(results.reverse()), (m) => ({ author_name: m.author_name }), older);
  const asks = await grantCards(
    env,
    list.flatMap((m) => (m.kind === "grant" && m.meta?.grant ? [String(m.meta.grant)] : []))
  );
  return setupSteps(await liveOrderCards(env, list, "order"), asks).map((m) => {
    // ชื่อไฟล์รูปไม่ต้องออกไปนอกเซิร์ฟเวอร์ (ดูรูปผ่านทางของมันเอง)
    if (m.kind === "image") return { ...m, meta: m.meta?.w ? { w: m.meta.w, h: m.meta.h } : null };
    if (m.kind === "grant") return { ...m, meta: asks.get(String(m.meta?.grant)) ?? null };
    return m;
  });
}

/**
 * การ์ด "ให้แอดมินช่วยตั้งค่า" บอกว่าถึงขั้นไหน จากคำขอสิทธิ์ใบถัดไปในห้อง
 * waiting = รอแอดมิน · asked = รอร้านอนุญาต · allowed = กำลังช่วย · done = เสร็จ · declined = ร้านไม่อนุญาต · closed = ปิดเคสไปก่อน
 */
function setupSteps<T extends { kind: string; sender: string; body: string; meta: Record<string, any> | null }>(
  list: T[],
  asks: Map<string, Record<string, unknown>>
): T[] {
  let state = "waiting";
  const STEP: Record<string, string> = { requested: "asked", granted: "allowed", ended: "done", revoked: "done", declined: "declined" };
  const out = [...list];
  // ไล่จากใหม่ไปเก่า: การ์ดใบไหนก็ดูเหตุการณ์ถัดจากตัวเอง
  for (let i = out.length - 1; i >= 0; i--) {
    const m = out[i];
    // แอดมินยกเลิกคำขอเอง = ไม่นับ ดูใบถัดไปแทน
    if (m.kind === "grant") state = STEP[String(asks.get(String(m.meta?.grant))?.status)] ?? state;
    else if (m.sender === "system" && state === "waiting" && Object.values(CLOSED_TEXT).includes(m.body as never)) state = "closed";
    else if (m.kind === "setup") {
      out[i] = { ...m, meta: { ...m.meta, state } };
      state = "waiting";
    }
  }
  return out;
}

/** การ์ดขอสิทธิ์ช่วยตั้งค่า: สถานะอ่านสดจาก help_grants ทุกครั้ง การ์ดจึงตรงกันสองฝั่งโดยไม่ต้องแก้ข้อความเดิม */
async function grantCards(env: Env, ids: string[]) {
  if (!ids.length) return new Map<string, Record<string, unknown>>();
  const { results } = await env.DB.prepare("SELECT id, status, expires_at, ended_at, decided_at FROM help_grants WHERE id IN (SELECT value FROM json_each(?))")
    .bind(JSON.stringify(ids))
    .all<{ id: string; status: HelpGrant["status"]; expires_at: number | null; ended_at: number | null; decided_at: number | null }>();
  const t = now();
  // จุดที่แอดมินแก้ในรอบนี้ ขึ้นในการ์ดใบเดียวกัน (ร้านไม่ต้องไปหาที่อื่น)
  const { results: log } = await env.DB.prepare(
    "SELECT grant_id, area, summary, created_at FROM help_edits WHERE grant_id IN (SELECT value FROM json_each(?)) ORDER BY created_at, rowid"
  )
    .bind(JSON.stringify(ids))
    .all<{ grant_id: string; area: string; summary: string; created_at: number }>();
  const editsOf = (id: string) => log.filter((e) => e.grant_id === id).map((e) => ({ area: e.area, summary: e.summary, at: e.created_at }));
  return new Map<string, Record<string, unknown>>(
    results.map((g) => {
      const over = g.status === "granted" && (g.expires_at ?? 0) <= t;
      return [
        g.id,
        {
          grant: g.id,
          status: over ? "ended" : g.status,
          expires_at: g.expires_at,
          at: g.ended_at ?? (over ? g.expires_at : g.decided_at),
          started_at: g.status === "granted" || g.status === "revoked" ? g.decided_at : null,
          edits: editsOf(g.id),
        },
      ];
    })
  );
}

async function edits(env: Env, shopId: string) {
  const { results } = await env.DB.prepare(
    `SELECT e.id, e.area, e.summary, e.created_at, u.name AS admin_name
     FROM help_edits e LEFT JOIN users u ON u.id = e.admin_id
     WHERE e.shop_id = ? ORDER BY e.created_at DESC LIMIT 100`
  )
    .bind(shopId)
    .all<{ id: string; area: string; summary: string; created_at: number; admin_name: string | null }>();
  return results.map((e) => ({ ...e, admin_name: shortName(e.admin_name ?? "แอดมิน") }));
}

type PostOpt = {
  topic?: unknown;
  kind?: string;
  meta?: unknown;
  id?: string;
  keepClosed?: boolean;
  /** มี = ตอบคนส่งได้เลยหลังบันทึก ไม่ต้องรอส่งสัญญาณ (waitUntil) */
  later?: (p: Promise<unknown>) => void;
};

/** บันทึกข้อความ · ไม่มีเคสเปิดอยู่ = เปิดเคสใหม่ให้ (keepClosed = ข้อความบอกว่าปิดเคสแล้ว ไม่เปิดใหม่) */
export async function postSupport(env: Env, shopId: string, sender: Msg["sender"], authorId: string | null, body: string, opt: PostOpt = {}) {
  // เวลาเก็บเป็นวินาที: ให้เวลาในห้องเดินหน้าเสมอ ข้อความที่มาในวินาทีเดียวกับที่อีกฝั่งเปิดอ่านจะไม่หายไปว่าอ่านแล้ว
  const th = await env.DB.prepare("SELECT last_at FROM support_threads WHERE shop_id = ?").bind(shopId).first<{ last_at: number }>();
  const t = Math.max(now(), (th?.last_at ?? 0) + 1);
  const id = opt.id ?? newId();
  const [sealed, meta] = await Promise.all([sealChat(env, body), opt.meta ? sealChat(env, JSON.stringify(opt.meta)) : null]);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO support_messages (id, shop_id, sender, author_id, body, created_at, kind, meta) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(
      id,
      shopId,
      sender,
      authorId,
      sealed,
      t,
      opt.kind ?? "text",
      meta
    ),
    ...(opt.keepClosed ? [] : touchCase(env, "shop", shopId, sender === "shop" ? "user" : sender, t, opt.topic)),
    env.DB.prepare(
      `INSERT INTO support_threads (shop_id, last_at, seen_shop, seen_team) VALUES (?1, ?2, ?3, ?4)
       ON CONFLICT(shop_id) DO UPDATE SET last_at = ?2,
         seen_shop = CASE WHEN ?5 = 'shop' THEN ?2 ELSE seen_shop END,
         seen_team = CASE WHEN ?5 = 'team' THEN ?2 ELSE seen_team END`
    ).bind(shopId, t, sender === "shop" ? t : 0, sender === "team" ? t : 0, sender),
  ]);
  const told = teamRoomChanged(
    env,
    supportRoom(shopId),
    // ข้อความและสติกเกอร์เท่านั้น: meta มีแค่รหัสสติกเกอร์และรหัสข้อความที่ตอบ (saidMeta)
    ["text", "sticker"].includes(opt.kind ?? "text") && sender !== "system"
      ? { id, body, created_at: t, from: sender, ...(opt.meta as object | undefined) }
      : undefined
  );
  if (opt.later) opt.later(told);
  else await told;
  return { id, created_at: t };
}

/** เปิดห้องอ่าน: เขียนเฉพาะตอนมีของใหม่ แล้วบอกอีกฝั่งว่าอ่านแล้ว */
async function markSeen(c: Context<AppEnv>, shopId: string, who: "shop" | "team") {
  const col = `seen_${who}`;
  const r = await c.env.DB.prepare(`UPDATE support_threads SET ${col} = MAX(?1, last_at) WHERE shop_id = ?2 AND ${col} < last_at`).bind(now(), shopId).run();
  if (r.meta.changes) c.executionCtx.waitUntil(roomSeen(c.env, supportRoom(shopId), who));
}

const cleanBody = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 1000) : "");

// ================= ฝั่งร้าน: /api/shop/support =================
export const shopSupport = new Hono<AppEnv>();
shopSupport.use("*", requireUser);

const ownShop = (c: Context<AppEnv>) => ownShopOf(c);

shopSupport.get("/support", async (c) => {
  const s = await ownShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  if (c.req.query("peek")) {
    // หน้ารวมแชท: ดูแค่ข้อความล่าสุดและจำนวนที่ยังไม่อ่าน ไม่นับว่าอ่านแล้ว
    const last = await c.env.DB.prepare(
      `SELECT body, sender, created_at, COALESCE((SELECT seen_team FROM support_threads th WHERE th.shop_id = m.shop_id), 0) AS seen
       FROM support_messages m WHERE shop_id = ?1 AND created_at > COALESCE((SELECT cleared_shop FROM support_threads WHERE shop_id = ?1), 0)
       ORDER BY created_at DESC, m.rowid DESC LIMIT 1`
    )
      .bind(s.id)
      .first<{ body: string; sender: string; created_at: number; seen: number }>();
    const mine = last?.sender === "shop";
    return c.json({
      unread: await supportUnreadForShop(c.env, s.id),
      last: last && {
        body: await openChat(c.env, last.body),
        created_at: last.created_at,
        mine,
        read: mine && last.seen >= last.created_at,
        system: last.sender === "system",
      },
    });
  }
  const th = await c.env.DB.prepare("SELECT seen_team, cleared_shop FROM support_threads WHERE shop_id = ?")
    .bind(s.id)
    .first<{ seen_team: number; cleared_shop: number }>();
  const [msgs, grant, log, state] = await Promise.all([
    messages(c.env, s.id, forShop, th?.cleared_shop),
    currentGrant(c.env, s.id),
    edits(c.env, s.id),
    caseState(c.env, "shop", s.id),
  ]);
  await markSeen(c, s.id, "shop");
  return c.json({
    messages: msgs.map((m) => ({ ...m, author_id: null })),
    peer_seen_at: th?.seen_team ?? 0,
    grant: grantView(grant),
    edits: log.map((e) => ({ ...e, admin_name: "แอดมิน" })),
    ...state,
    now: now(),
  });
});

/** ร้านลบแชทฝั่งตัวเองหลังปิดเคส */
shopSupport.delete("/support/chat", async (c) => {
  const s = await ownShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const error = await clearOwnChat(c.env, "shop", s.id);
  return error ? c.json({ error }, 409) : c.json({ ok: true });
});

shopSupport.get("/support/ws", async (c) => {
  const s = await ownShop(c);
  return s ? openRoom(c, supportRoom(s.id), "shop") : c.json({ error: "ยังไม่มีร้าน" }, 404);
});

/** แผงเมนูในห้องแอดมิน: การ์ดที่ร้านส่งได้ · คืนข้อความสั้น (แอปรุ่นเก่าและแจ้งเตือนเห็นแค่นี้) กับรายละเอียดในการ์ด */
type Card = { kind: string; body: string; meta?: Record<string, unknown>; topic?: string; sticker?: string };
const CALL_TIMES = ["โทรได้เลย", "ช่วงเช้า 9:00–12:00", "ช่วงบ่าย 13:00–17:00", "ช่วงเย็น 17:00–21:00"];

async function readCard(c: Context<AppEnv>, shopId: string, input: Record<string, unknown>): Promise<Card | { error: string }> {
  const note = typeof input.note === "string" ? input.note.trim().slice(0, 500) : "";
  switch (input.kind ?? "text") {
    case "text":
    case "sticker":
      return readSaid(input, cleanBody, "พิมพ์ข้อความก่อนส่ง");
    case "order": {
      // ออเดอร์ของร้านตัวเองเท่านั้น · ไม่ใส่ยอดเงิน ชื่อ เบอร์ หรือที่อยู่ลูกค้า (แอดมินไม่เห็นข้อมูลชุดนี้ตามกฎ)
      const o = await c.env.DB.prepare("SELECT id, code, method, status, created_at FROM orders WHERE id = ? AND shop_id = ?")
        .bind(String(input.order_id ?? ""), shopId)
        .first<{ id: string; code: string; method: string; status: string; created_at: number }>();
      if (!o) return { error: "ไม่พบออเดอร์นี้" };
      const results = ((await loadOrderItems(c.env, o.id)) as unknown as { name: string; qty: number }[]).slice(0, 30).map(({ name, qty }) => ({ name, qty }));
      return {
        kind: "order",
        body: `ส่งออเดอร์ #${o.code}`,
        meta: { order: o.id, code: o.code, method: o.method, status: o.status, items: results, created_at: o.created_at },
        topic: "orders",
      };
    }
    case "problem": {
      if (!note) return { error: "บอกรายละเอียดของปัญหาก่อนส่ง" };
      const topic = cleanTopic("shop", input.topic);
      return { kind: "problem", body: `แจ้งปัญหา: ${note}`, meta: { title: topicTitle("shop", topic), note }, topic };
    }
    case "setup":
      if (!note) return { error: "บอกก่อนว่าอยากให้ช่วยตั้งค่าอะไร" };
      return { kind: "setup", body: `ขอให้ทีมช่วยตั้งค่า: ${note}`, meta: { note } };
    case "callback": {
      const phone = String(input.phone ?? "").replace(/[\s-]/g, "");
      if (!/^0\d{8,9}$/.test(phone)) return { error: "ใส่เบอร์โทรให้ถูกต้อง เช่น 0812345678" };
      const when = CALL_TIMES.includes(input.when as string) ? (input.when as string) : CALL_TIMES[0];
      return { kind: "callback", body: `ขอให้โทรกลับ · ${when}`, meta: { phone, when, note: note || null } };
    }
    default:
      return { error: "ส่งแบบนี้ไม่ได้" };
  }
}

/** ร้านส่งมาแล้วทีมยังไม่ได้อ่าน (ร้านพิมพ์ต่อกันหลายข้อความ = แจ้งครั้งเดียว) */
const teamWaiting = (env: Env, shopId: string) =>
  env.DB.prepare(
    `SELECT 1 AS x FROM support_messages m WHERE m.shop_id = ?1 AND m.sender = 'shop'
       AND m.created_at > COALESCE((SELECT seen_team FROM support_threads WHERE shop_id = ?1), 0) LIMIT 1`
  )
    .bind(shopId)
    .first();

const tellAdmins = (c: Context<AppEnv>, shopId: string, body: string) =>
  c.executionCtx.waitUntil(
    notifyAdmins(
      c.env,
      "support",
      (shop) => ({
        title: [`${shop} ทักซัพพอร์ต`, `${shop} sent a support message`],
        body: [body.slice(0, 80), body.slice(0, 80)],
        url: `/admin/support?shop=${shopId}`,
      }),
      { shopId }
    )
  );

shopSupport.post("/support/messages", async (c) => {
  const s = await ownShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const input = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>);
  const card = await readCard(c, s.id, input);
  if ("error" in card) return c.json({ error: card.error }, 400);
  const chatted = card.kind === "text" || card.kind === "sticker";
  const reply = await readReplyTo(c.env, { table: "support_messages", col: "shop_id", id: s.id }, chatted ? input.reply_to : null);
  if ("error" in reply) return c.json(reply, 400);
  const waiting = await teamWaiting(c.env, s.id);
  const sent = await postSupport(c.env, s.id, "shop", c.var.user!.id, card.body, {
    id: c.var.sendId,
    later: (p) => c.executionCtx.waitUntil(p),
    kind: card.kind,
    meta: chatted ? saidMeta(card.sticker, reply.id) : card.meta,
    topic: input.kind === "problem" ? card.topic : (input.topic ?? card.topic),
  });
  // ขอให้โทรกลับต้องถึงแอดมินทุกครั้ง แม้มีข้อความค้างอ่านอยู่
  if (!waiting || card.kind === "callback") tellAdmins(c, s.id, card.body);
  return c.json({ ok: true, ...sent });
});

/** รูปในห้องแอดมิน: เก็บแบบเข้ารหัสใน support/{shopId}/ ลบพร้อมข้อความเมื่อครบ 90 วัน */

shopSupport.post("/support/photo", async (c) => {
  const s = await ownShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const up = await readImageUpload(c, Math.min(3 * 1024 * 1024, maxSlipBytes(c.env)));
  if ("error" in up) return c.json({ error: up.error }, 400);
  const id = c.var.sendId ?? newId();
  const file = `${id}.${PHOTO_EXT[up.type]}`;
  const waiting = await teamWaiting(c.env, s.id);
  const meta = await putChatPhoto(c.env, `support/${s.id}`, file, up);
  await postSupport(c.env, s.id, "shop", c.var.user!.id, "ส่งรูป", { id, kind: "image", meta, topic: c.req.query("topic") });
  if (!waiting) tellAdmins(c, s.id, "ส่งรูป");
  return c.json({ ok: true, id });
});

async function sendPhoto(c: Context<AppEnv>, shopId: string) {
  const m = await c.env.DB.prepare("SELECT meta FROM support_messages WHERE id = ? AND shop_id = ? AND kind = 'image'")
    .bind(c.req.param("mid"), shopId)
    .first<{ meta: string | null }>();
  const file = photoFile(await openMeta(c.env, m?.meta ?? null));
  return file ? sendChatPhoto(c, `support/${shopId}/${file}`) : c.text("not found", 404);
}

shopSupport.get("/support/photos/:mid", async (c) => {
  const s = await ownShop(c);
  return s ? sendPhoto(c, s.id) : c.text("not found", 404);
});

shopSupport.post("/support/cases/:no/rate", async (c) => {
  const s = await ownShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const error = await rateCase(c.env, "shop", s.id, Number(c.req.param("no")), await c.req.json<Record<string, unknown>>().catch(() => ({})));
  return error ? c.json({ error }, 400) : c.json({ ok: true });
});

async function decide(c: Context<AppEnv>, accept: boolean) {
  const s = await ownShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const t = now();
  const g = await c.env.DB.prepare("SELECT * FROM help_grants WHERE id = ? AND shop_id = ? AND status = 'requested'")
    .bind(c.req.param("id"), s.id)
    .first<HelpGrant>();
  if (!g) return c.json({ error: "ไม่พบคำขอ หรือตอบไปแล้ว" }, 404);
  const expires = t + HELP_SEC;
  // กดพร้อมกันสองเครื่อง หรือแอดมินเพิ่งยกเลิก: มีคนเดียวที่ผ่าน
  const r = await c.env.DB.prepare("UPDATE help_grants SET status = ?, decided_at = ?, expires_at = ? WHERE id = ? AND status = 'requested'")
    .bind(accept ? "granted" : "declined", t, accept ? expires : null, g.id)
    .run();
  if (!r.meta.changes) return c.json({ error: "ไม่พบคำขอ หรือตอบไปแล้ว" }, 404);
  await postSupport(c.env, s.id, "system", null, accept ? `ร้านอนุญาตให้ทีมงานช่วยตั้งค่าได้ 1 ชั่วโมง` : "ร้านไม่อนุญาตให้ทีมงานเข้าช่วยตั้งค่า");
  await notify(c.env, g.requested_by, {
    kind: "support",
    title: [accept ? `${s.name} อนุญาตแล้ว` : `${s.name} ไม่อนุญาต`, accept ? `${s.name} allowed access` : `${s.name} declined access`],
    body: [accept ? "เข้าโหมดช่วยแก้ร้านได้ 1 ชั่วโมง" : "ร้านไม่อนุญาตให้ช่วยตั้งค่า", accept ? "You can help edit the shop for 1 hour" : "The shop declined"],
    url: `/admin/support?shop=${s.id}`,
  });
  return c.json({ ok: true, grant: grantView(await currentGrant(c.env, s.id)) });
}

shopSupport.post("/support/grants/:id/accept", (c) => decide(c, true));
shopSupport.post("/support/grants/:id/decline", (c) => decide(c, false));

shopSupport.post("/support/grants/revoke", async (c) => {
  const s = await ownShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const t = now();
  const r = await c.env.DB.prepare(
    "UPDATE help_grants SET status = 'revoked', ended_at = ?1, expires_at = ?1 WHERE shop_id = ?2 AND status = 'granted' AND expires_at > ?1"
  )
    .bind(t, s.id)
    .run();
  if (!r.meta.changes) return c.json({ error: "ไม่มีสิทธิ์ที่เปิดอยู่" }, 404);
  await postSupport(c.env, s.id, "system", null, "ร้านยกเลิกสิทธิ์ช่วยตั้งค่าแล้ว");
  return c.json({ ok: true });
});

/** จำนวนข้อความจากทีมงานที่ร้านยังไม่อ่าน (ใช้ทำตัวเลขบนเมนู) */
export async function supportUnreadForShop(env: Env, shopId: string): Promise<number> {
  const r = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM support_messages m LEFT JOIN support_threads t ON t.shop_id = m.shop_id
     WHERE m.shop_id = ? AND m.sender != 'shop' AND m.created_at > COALESCE(t.seen_shop, 0)`
  )
    .bind(shopId)
    .first<{ n: number }>();
  const g = await currentGrant(env, shopId);
  // คำขอที่ยังไม่ตอบ: เตือนอย่างน้อย 1 จนกว่าจะตอบ (การ์ดคำขอนับเป็นข้อความอยู่แล้ว ไม่บวกซ้ำ)
  return Math.max(r?.n ?? 0, g?.status === "requested" ? 1 : 0);
}

// ================= ฝั่งแอดมิน: /api/admin/support =================
export const adminSupport = new Hono<AppEnv>();
adminSupport.use("*", requireUser, requireAdmin);

adminSupport.get("/support", async (c) => {
  const t = now();
  const { results } = await c.env.DB.prepare(
    `SELECT th.shop_id, th.last_at,
       (SELECT body FROM support_messages m WHERE m.shop_id = th.shop_id ORDER BY created_at DESC, m.rowid DESC LIMIT 1) AS last_body,
       (SELECT sender FROM support_messages m WHERE m.shop_id = th.shop_id ORDER BY created_at DESC, m.rowid DESC LIMIT 1) = 'team' AS last_mine,
       th.seen_shop >= th.last_at AS last_read,
       (SELECT COUNT(*) FROM support_messages m WHERE m.shop_id = th.shop_id AND m.sender = 'shop' AND m.created_at > th.seen_team) AS unread,
       ${caseCols("shop", "th.shop_id")}
     FROM support_threads th WHERE th.last_at > th.cleared_team
     ORDER BY unread > 0 DESC, th.last_at DESC LIMIT 200`
  ).all<{ shop_id: string; last_body: string | null; case_topic: string | null }>();
  // ชื่อร้านและสิทธิ์ช่วยตั้งค่าอยู่ฐานหลัก
  const shops = await pick<{ name: string; grant_status: string | null; grant_expires: number | null }>(
    c.env,
    `SELECT s.id, s.name,
       (SELECT status FROM help_grants g WHERE g.shop_id = s.id AND (g.status = 'requested' OR (g.status = 'granted' AND g.expires_at > ${t}))
          ORDER BY requested_at DESC LIMIT 1) AS grant_status,
       (SELECT expires_at FROM help_grants g WHERE g.shop_id = s.id AND g.status = 'granted' AND g.expires_at > ${t}
          ORDER BY requested_at DESC LIMIT 1) AS grant_expires
     FROM shops s WHERE s.id IN (SELECT value FROM json_each(?))`,
    results.map((r) => r.shop_id)
  );
  const threads = (await openChatRows(c.env, results, "last_body")).flatMap((r) => {
    const s = shops.get(r.shop_id);
    return s ? [inboxCase("shop", { ...r, shop_name: s.name, grant_status: s.grant_status, grant_expires: s.grant_expires })] : [];
  });
  return c.json({ threads, score: await caseScore(c.env), now: t });
});

/** สายสดของแอดมิน: มีใครทักมา (รายการแชทและตัวเลข) และห้องที่เปิดอยู่ */
adminSupport.get("/support-live/ws", (c) => openRoom(c, ADMIN_INBOX, "team"));
adminSupport.get("/support/:shopId/ws", (c) => openRoom(c, supportRoom(c.req.param("shopId")), "team"));

/** ร้านทั้งหมด (สำหรับเริ่มคุยกับร้านที่ยังไม่เคยทัก) */
adminSupport.get("/support/shops", async (c) => {
  const q = (c.req.query("q") ?? "").trim().slice(0, 40).toLowerCase();
  const { results } = await c.env.DB.prepare("SELECT id, name, status FROM shops WHERE instr(lower(name), ?) > 0 ORDER BY name LIMIT 20").bind(q).all();
  return c.json({ shops: results });
});

adminSupport.get("/support/:shopId", async (c) => {
  const shopId = c.req.param("shopId");
  const [shop, th] = await Promise.all([
    c.env.DB.prepare("SELECT id, name, status FROM shops WHERE id = ?").bind(shopId).first<{ id: string; name: string; status: string }>(),
    c.env.DB.prepare("SELECT cleared_team, seen_shop FROM support_threads WHERE shop_id = ?").bind(shopId).first<{ cleared_team: number; seen_shop: number }>(),
  ]);
  if (!shop) return c.json({ error: "ไม่พบร้าน" }, 404);
  const [msgs, grant, log, last] = await Promise.all([
    messages(c.env, shopId, forTeam, th?.cleared_team),
    currentGrant(c.env, shopId),
    edits(c.env, shopId),
    lastCase(c.env, "shop", shopId),
  ]);
  await markSeen(c, shopId, "team");
  return c.json({
    shop,
    messages: msgs,
    peer_seen_at: th?.seen_shop ?? 0,
    grant: grantView(grant),
    edits: log,
    case: await caseView(c.env, last),
    now: now(),
  });
});

adminSupport.post("/support/:shopId/messages", async (c) => {
  const shopId = c.req.param("shopId");
  const input = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>);
  const said = readSaid(input, cleanBody, "พิมพ์ข้อความก่อนส่ง");
  if ("error" in said) return c.json(said, 400);
  const { body } = said;
  const shop = await c.env.DB.prepare("SELECT id, name, owner_id FROM shops WHERE id = ?").bind(shopId).first<{ id: string; name: string; owner_id: string }>();
  if (!shop) return c.json({ error: "ไม่พบร้าน" }, 404);
  const reply = await readReplyTo(c.env, { table: "support_messages", col: "shop_id", id: shopId }, input.reply_to);
  if ("error" in reply) return c.json(reply, 400);
  const sent = await postSupport(c.env, shopId, "team", c.var.user!.id, body, {
    id: c.var.sendId,
    kind: said.kind,
    meta: saidMeta(said.sticker, reply.id),
    later: (p) => c.executionCtx.waitUntil(p),
  });
  c.set("audit", { kind: "support", target_type: "shop", target_id: shopId, detail: "ตอบร้าน" });
  c.executionCtx.waitUntil(
    notify(c.env, shop.owner_id, {
      kind: "support",
      title: ["ข้อความจากทีมกินแถวนี้", "Message from the Kin Taew Nee team"],
      body: [body.slice(0, 80), body.slice(0, 80)],
      url: "/shop/support",
    })
  );
  return c.json({ ok: true, ...sent });
});

adminSupport.post("/support/:shopId/photo", async (c) => {
  const shopId = c.req.param("shopId");
  const shop = await c.env.DB.prepare("SELECT id, owner_id FROM shops WHERE id = ?").bind(shopId).first<{ id: string; owner_id: string }>();
  if (!shop) return c.json({ error: "ไม่พบร้าน" }, 404);
  const up = await readImageUpload(c, Math.min(3 * 1024 * 1024, maxSlipBytes(c.env)));
  if ("error" in up) return c.json({ error: up.error }, 400);
  const id = c.var.sendId ?? newId();
  const file = `${id}.${PHOTO_EXT[up.type]}`;
  const meta = await putChatPhoto(c.env, `support/${shopId}`, file, up);
  await postSupport(c.env, shopId, "team", c.var.user!.id, "ส่งรูป", { id, kind: "image", meta });
  c.set("audit", { kind: "support", target_type: "shop", target_id: shopId, detail: "ส่งรูปให้ร้าน" });
  c.executionCtx.waitUntil(
    notify(c.env, shop.owner_id, {
      kind: "support",
      title: ["ทีมกินแถวนี้ส่งรูปให้คุณ", "The Kin Taew Nee team sent you a photo"],
      body: ["แตะเพื่อเปิดแชท", "Tap to open the chat"],
      url: "/shop/support",
    })
  );
  return c.json({ ok: true, id });
});

adminSupport.get("/support/:shopId/photos/:mid", (c) => sendPhoto(c, c.req.param("shopId")));

/**
 * รายละเอียดออเดอร์ที่ร้านส่งมาในแชท (เจ้าของสั่ง 28 ธ.ค. 2569) · เปิดได้เฉพาะออเดอร์ที่ร้านส่งการ์ดมาเอง
 * ไม่ส่งยอดเงิน ราคา สลิป ชื่อ เบอร์ ที่อยู่ หรือหมายเหตุถึงคนส่ง
 */
adminSupport.get("/support/:shopId/orders/:mid", async (c) => {
  const { shopId, mid } = c.req.param();
  const m = await c.env.DB.prepare("SELECT meta FROM support_messages WHERE id = ? AND shop_id = ? AND kind = 'order'")
    .bind(mid, shopId)
    .first<{ meta: string | null }>();
  const meta = (await openMeta(c.env, m?.meta ?? null)) as { order?: string; code?: string; created_at?: number } | null;
  if (!meta?.code) return c.json({ error: "ไม่พบออเดอร์นี้" }, 404);
  // การ์ดรุ่นก่อนไม่มีรหัสออเดอร์ข้างใน หาจากเลขกับเวลาสั่งแทน
  const o = await c.env.DB.prepare(
    `SELECT id, code, method, status, queue_no, created_at, COALESCE(slip_uploaded_at, paid_claimed_at) AS pay_at, paid_at, updated_at, pickup_at,
       reject_reason, cancel_reason FROM orders WHERE shop_id = ?1 AND (id = ?2 OR (?2 = '' AND code = ?3 AND created_at = ?4))`
  )
    .bind(shopId, meta.order ?? "", meta.code, meta.created_at ?? 0)
    .first<{ id: string; code: string }>();
  if (!o) return c.json({ error: "ออเดอร์นี้ถูกลบไปแล้ว" }, 404);
  const items = ((await loadOrderItems(c.env, o.id)) as unknown as { name: string; qty: number; options_text: string | null; note: string | null }[]).map(
    ({ name, qty, options_text, note }) => ({ name, qty, options: options_text, note })
  );
  c.set("audit", { kind: "support", target_type: "order", target_id: o.id, detail: `ดูออเดอร์ #${o.code} ที่ร้านส่งมา` });
  return c.json({ order: { ...o, items } });
});

/** แอดมินโทรกลับแล้ว: การ์ดขอให้โทรกลับขึ้น "โทรแล้ว" ทั้งสองฝั่ง · กดซ้ำได้ */
adminSupport.post("/support/:shopId/messages/:mid/called", async (c) => {
  const { shopId, mid } = c.req.param();
  const m = await c.env.DB.prepare("SELECT meta FROM support_messages WHERE id = ? AND shop_id = ? AND kind = 'callback'")
    .bind(mid, shopId)
    .first<{ meta: string | null }>();
  const meta = (await openMeta(c.env, m?.meta ?? null)) as Record<string, unknown> | null;
  if (!m || !meta) return c.json({ error: "ไม่พบข้อความนี้" }, 404);
  if (!meta.called_at) {
    await c.env.DB.prepare("UPDATE support_messages SET meta = ? WHERE id = ?")
      .bind(await sealChat(c.env, JSON.stringify({ ...meta, called_at: now() })), mid)
      .run();
    c.set("audit", { kind: "support", target_type: "shop", target_id: shopId, detail: "โทรกลับร้านแล้ว" });
    c.executionCtx.waitUntil(teamRoomChanged(c.env, supportRoom(shopId)));
  }
  return c.json({ ok: true });
});

/** ยกเลิกข้อความของทีมงานภายใน 24 ชม. · อีกฝั่งเห็น "ยกเลิกข้อความแล้ว" แทน รูปถูกลบจริง */
adminSupport.delete("/support/:shopId/messages/:mid", async (c) => {
  const { shopId, mid } = c.req.param();
  const m = await c.env.DB.prepare("SELECT created_at, kind, meta FROM support_messages WHERE id = ? AND shop_id = ? AND sender = 'team' AND kind != 'unsent'")
    .bind(mid, shopId)
    .first<{ created_at: number; kind: string; meta: string | null }>();
  if (!m) return c.json({ error: "ไม่พบข้อความนี้" }, 404);
  if (now() - m.created_at > UNSEND_SEC) return c.json({ error: "ยกเลิกได้ภายใน 24 ชั่วโมงหลังส่ง" }, 409);
  await c.env.DB.prepare("UPDATE support_messages SET body = ?, kind = 'unsent', meta = NULL WHERE id = ?")
    .bind(await sealChat(c.env, UNSENT_TEXT), mid)
    .run();
  const file = m.kind === "image" ? ((await openMeta(c.env, m.meta)) as { photo?: string } | null)?.photo : null;
  if (file) c.executionCtx.waitUntil(deleteImage(c.env, `support/${shopId}/${file}`));
  const shop = await c.env.DB.prepare("SELECT owner_id FROM shops WHERE id = ?").bind(shopId).first<{ owner_id: string }>();
  if (shop) c.executionCtx.waitUntil(dropNote(c.env, shop.owner_id, "support", m.created_at));
  c.set("audit", { kind: "support", target_type: "shop", target_id: shopId, detail: "ยกเลิกข้อความ" });
  await teamRoomChanged(c.env, supportRoom(shopId));
  return c.json({ ok: true });
});

/** ลบแชทฝั่งทีมงาน: หายจากแอดมินทุกคน ร้านยังเห็นตามเดิม · เคสที่เปิดอยู่ปิดให้ก่อน */
adminSupport.delete("/support/:shopId/chat", async (c) => {
  const shopId = c.req.param("shopId");
  await closeShopCase(c.env, shopId, c.var.user!.id);
  const r = await c.env.DB.prepare("UPDATE support_threads SET cleared_team = last_at, seen_team = MAX(seen_team, last_at) WHERE shop_id = ?")
    .bind(shopId)
    .run();
  if (!r.meta.changes) return c.json({ error: "ไม่พบแชทนี้" }, 404);
  c.set("audit", { kind: "support", target_type: "shop", target_id: shopId, detail: "ลบแชทฝั่งทีมงาน" });
  c.executionCtx.waitUntil(chatSignal(c.env, ADMIN_INBOX, { t: "changed" }));
  return c.json({ ok: true });
});

/** ปิดเคสของร้าน + ปิดสิทธิ์ช่วยตั้งค่าที่ค้างอยู่ · by = แอดมินที่กด หรือ 'auto' */
async function closeShopCase(env: Env, shopId: string, by: string): Promise<number | null> {
  const no = await closeCase(env, "shop", shopId, by);
  if (no == null) return null;
  await endGrant(env, shopId);
  await postSupport(env, shopId, "system", null, CLOSED_TEXT[by === "auto" ? "auto" : "team"], { keepClosed: true });
  const shop = await env.DB.prepare("SELECT owner_id FROM shops WHERE id = ?").bind(shopId).first<{ owner_id: string }>();
  if (shop)
    await notify(
      env,
      shop.owner_id,
      {
        kind: "support",
        title: [`ปิดเคส #${no} แล้ว`, `Case #${no} is closed`],
        body: ["ให้ดาวแอดมินได้ภายใน 7 วัน · มีเรื่องอีกพิมพ์มาได้เลย", "Rate the help within 7 days · message us any time for something new"],
        url: "/shop/support",
      },
      { push: by !== "auto" }
    );
  return no;
}

/** งานรายวัน: ทีมงานตอบแล้วเงียบเกิน 3 วัน ปิดเอง (ร้านและลูกค้า) */
export async function closeIdleCases(env: Env): Promise<number> {
  let n = 0;
  for (const k of await idleCases(env, now())) {
    const no = k.side === "shop" ? await closeShopCase(env, k.ref_id, "auto") : await closeTeamCase(env, k.ref_id, "auto");
    if (no != null) n++;
  }
  return n;
}

adminSupport.post("/support/:shopId/close", async (c) => {
  const shopId = c.req.param("shopId");
  const no = await closeShopCase(c.env, shopId, c.var.user!.id);
  if (no == null) return c.json({ error: "เคสนี้ปิดไปแล้ว" }, 409);
  c.set("audit", { kind: "support", target_type: "shop", target_id: shopId, detail: `ปิดเคส #${no}` });
  return c.json({ ok: true, no });
});

adminSupport.post("/support/:shopId/grant-request", async (c) => {
  const shopId = c.req.param("shopId");
  const shop = await c.env.DB.prepare("SELECT id, name, owner_id FROM shops WHERE id = ?").bind(shopId).first<{ id: string; name: string; owner_id: string }>();
  if (!shop) return c.json({ error: "ไม่พบร้าน" }, 404);
  const cur = await currentGrant(c.env, shopId);
  if (cur?.status === "requested") return c.json({ error: "ส่งคำขอไปแล้ว รอร้านกดอนุญาต" }, 409);
  if (cur?.status === "granted") return c.json({ error: "ร้านอนุญาตอยู่แล้ว" }, 409);
  const t = now();
  const grant = newId();
  await c.env.DB.prepare("INSERT INTO help_grants (id, shop_id, requested_by, status, requested_at) VALUES (?, ?, ?, 'requested', ?)")
    .bind(grant, shopId, c.var.user!.id, t)
    .run();
  // sender ยังเป็น system: แอปรุ่นที่ไม่รู้จักการ์ดนี้โชว์เป็นข้อความบรรทัดเดียวเหมือนเดิม
  await postSupport(c.env, shopId, "system", null, "ทีมงานขอสิทธิ์ช่วยตั้งค่าร้าน 1 ชั่วโมง", { kind: "grant", meta: { grant } });
  c.set("audit", { kind: "help_request", target_type: "shop", target_id: shopId, detail: "ขอสิทธิ์ช่วยตั้งค่า 1 ชม." });
  c.executionCtx.waitUntil(
    notify(c.env, shop.owner_id, {
      kind: "support",
      title: ["ทีมงานขอเข้าช่วยตั้งค่าร้าน", "The team asks to help set up your shop"],
      body: ["กดอนุญาตหรือไม่อนุญาตได้ในแชท", "Allow or decline in the chat"],
      url: "/shop/support",
    })
  );
  return c.json({ ok: true, grant: grantView(await currentGrant(c.env, shopId)) });
});

/** คืนสถานะก่อนปิด (requested = ยกเลิกคำขอ · granted = จบการช่วย) · ไม่มีอะไรให้ปิด = null */
async function endGrant(env: Env, shopId: string): Promise<HelpGrant | null> {
  const g = await currentGrant(env, shopId);
  if (!g) return null;
  const r = await env.DB.prepare(
    `UPDATE help_grants SET status = CASE WHEN status = 'requested' THEN 'cancelled' ELSE status END,
       expires_at = CASE WHEN status = 'granted' THEN ?1 ELSE expires_at END, ended_at = ?1
     WHERE shop_id = ?2 AND (status = 'requested' OR (status = 'granted' AND expires_at > ?1))`
  )
    .bind(now(), shopId)
    .run();
  return r.meta.changes > 0 ? g : null;
}

/** ยกเลิกคำขอที่ร้านยังไม่ตอบ หรือออกจากโหมดช่วยแก้ก่อนหมดเวลา */
adminSupport.post("/support/:shopId/grant-end", async (c) => {
  const shopId = c.req.param("shopId");
  const g = await endGrant(c.env, shopId);
  if (!g) return c.json({ error: "ไม่มีคำขอหรือสิทธิ์ที่เปิดอยู่" }, 404);
  const asked = g.status === "requested";
  const n = asked ? 0 : ((await c.env.DB.prepare("SELECT COUNT(*) AS n FROM help_edits WHERE grant_id = ?").bind(g.id).first<{ n: number }>())?.n ?? 0);
  await postSupport(c.env, shopId, "system", null, asked ? "แอดมินยกเลิกคำขอช่วยตั้งค่าแล้ว" : "แอดมินช่วยตั้งค่าเสร็จแล้ว ปิดสิทธิ์แล้ว");
  c.set("audit", { kind: "help_request", target_type: "shop", target_id: shopId, detail: asked ? "ยกเลิกคำขอช่วยตั้งค่า" : "ปิดสิทธิ์ช่วยตั้งค่า" });
  const shop = await c.env.DB.prepare("SELECT owner_id FROM shops WHERE id = ?").bind(shopId).first<{ owner_id: string }>();
  if (shop && !asked)
    c.executionCtx.waitUntil(
      notify(c.env, shop.owner_id, {
        kind: "support",
        title: ["แอดมินช่วยตั้งค่าเสร็จแล้ว", "Your shop setup help is done"],
        body: [n ? `แก้ ${n} จุด ดูรายการในแชท` : "ไม่มีจุดที่แก้ ปิดสิทธิ์แล้ว", n ? `${n} changes · see the list in the chat` : "No changes were made"],
        url: "/shop/support",
      })
    );
  return c.json({ ok: true });
});

/** สถานะสิทธิ์ของร้าน (หน้าโหมดช่วยแก้ใช้ทำแถบนับถอยหลัง) */
adminSupport.get("/help/:shopId", async (c) => {
  const shopId = c.req.param("shopId");
  const shop = await c.env.DB.prepare("SELECT id, name FROM shops WHERE id = ?").bind(shopId).first<{ id: string; name: string }>();
  if (!shop) return c.json({ error: "ไม่พบร้าน" }, 404);
  const grant = await currentGrant(c.env, shopId);
  // รายการแก้เฉพาะรอบนี้ (ตั้งแต่ร้านกดอนุญาต)
  const since = grant?.status === "granted" ? (grant.decided_at ?? grant.requested_at) : null;
  const log = since == null ? [] : (await edits(c.env, shopId)).filter((e) => e.created_at >= since);
  return c.json({ shop, grant: grantView(grant), edits: log, now: now() });
});

/** จำนวนร้าน + ลูกค้า ที่ส่งข้อความมาแล้วทีมงานยังไม่อ่าน */
export async function supportUnreadForTeam(env: Env): Promise<number> {
  const [r, customers] = await Promise.all([
    env.DB.prepare(
      `SELECT COUNT(*) AS n FROM support_threads th
       WHERE EXISTS (SELECT 1 FROM support_messages m WHERE m.shop_id = th.shop_id AND m.sender = 'shop' AND m.created_at > th.seen_team)`
    ).first<{ n: number }>(),
    teamUnreadForAdmins(env),
  ]);
  return (r?.n ?? 0) + customers;
}
