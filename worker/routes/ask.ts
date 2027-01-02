/**
 * ลูกค้าทักร้านก่อนสั่ง (docs/PRODUCT-RULES.md หัวข้อแชท)
 * ลูกค้า: GET/POST /shops/:id/ask · DELETE …/messages/:mid (ยกเลิกข้อความ) · POST …/report   รายการมากับ GET /chats ช่อง asks
 * ร้าน:   GET /shop/asks/:id · POST …/messages · DELETE …/messages/:mid · POST …/block (เจ้าของ) · POST …/report   รายการมากับ GET /shop/orders ช่อง asks
 */
import { askRoom, openRoom, shopChanged } from "../services/live-room.ts";
import { Hono, type Context } from "hono";
import type { AppEnv, Shop } from "../types.ts";
import { now, requireUser } from "../services/auth.ts";
import { rateLimit } from "../services/ratelimit.ts";
import { isCustomerBlocked, isShopBlocked } from "../services/blocks.ts";
import { demoOrderError } from "../services/demo.ts";
import { notify } from "../services/notify.ts";
import { notifyAdmins } from "../services/admin-alerts.ts";
import { notifyShopTeam, staffContext } from "../services/staff.ts";
import { postTeamMessage } from "../services/team-chat.ts";
import {
  ASK_KEEP_SEC,
  askMessages,
  askOf,
  clearAsk,
  markAskSeen,
  mayUnsendAsk,
  postAsk,
  shopAsk,
  type AskChat,
  type AskSender,
  type AskViewer,
} from "../services/ask.ts";
import { readReplyTo } from "../services/chat-reply.ts";
import { readSaid } from "../services/stickers.ts";
import { chatSignal } from "../lib/chat-signal.ts";
import { openChat } from "../lib/chat-crypt.ts";
import { dropChatNotes, unsendRow } from "../services/unsend.ts";
import { postSupport } from "./support.ts";
import { shortName } from "./engage.ts";
import { isShopOpen } from "../../shared/hours.ts";

const inputOf = async (c: Context<AppEnv>) => (await c.req.json<Record<string, unknown>>().catch(() => ({}))) as Record<string, unknown>;
const clean = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 500) : "");
const textOf = async (c: Context<AppEnv>, key: "body" | "reason") => clean((await inputOf(c))[key]);
const preview = (b: string) => (b.length > 80 ? `${b.slice(0, 80)}…` : b);
/** 20 ข้อความล่าสุดเป็นหลักฐาน (ผู้แจ้งเป็นคนในห้อง) */
const excerpt = (msgs: { sender: string; body: string }[]) =>
  msgs
    .slice(-20)
    .map((m) => `${m.sender === "shop" ? "ร้าน" : "ลูกค้า"}: ${m.body}`)
    .join("\n");

export const ask = new Hono<AppEnv>();

const shopOf = (c: Context<AppEnv>) =>
  c.env.DB.prepare("SELECT * FROM shops WHERE id = ? AND status = 'approved'")
    .bind(c.req.param("id") ?? "")
    .first<Shop>();

ask.get("/shops/:id/ask/ws", requireUser, async (c) => {
  const s = await shopOf(c);
  return s ? openRoom(c, askRoom(s.id, c.var.user!.id), "customer") : c.json({ error: "ไม่พบร้าน" }, 404);
});

ask.get("/shops/:id/ask", requireUser, async (c) => {
  const s = await shopOf(c);
  if (!s) return c.json({ error: "ไม่พบร้าน" }, 404);
  const uid = c.var.user!.id;
  const t = now();
  const [chat, blocked] = await Promise.all([askOf(c.env, s.id, uid, t), isShopBlocked(c.env, uid, s.id)]);
  const messages = chat ? await askMessages(c.env, chat, "customer", { user: uid, owner: false }) : [];
  if (chat && chat.seen_customer < chat.last_at) {
    await markAskSeen(c.env, chat, "customer");
    c.executionCtx.waitUntil(readNotes(c, `/s/${s.id}/ask`));
  }
  return c.json({
    shop: { id: s.id, name: s.name, open: isShopOpen(s, t) },
    blocked,
    messages: blocked ? messages.filter((m) => m.mine) : messages,
    peer_seen_at: chat?.seen_shop ?? 0,
    keep_days: ASK_KEEP_SEC / 86400,
    now: t,
  });
});

const readNotes = (c: Context<AppEnv>, url: string) =>
  c.env.DB.prepare("UPDATE notifications SET read_at = ? WHERE user_id = ? AND kind = 'chat' AND url = ? AND read_at IS NULL")
    .bind(now(), c.var.user!.id, url)
    .run();

ask.post("/shops/:id/ask", requireUser, async (c) => {
  const s = await shopOf(c);
  if (!s) return c.json({ error: "ไม่พบร้าน" }, 404);
  const user = c.var.user!;
  const demo = demoOrderError(c, s);
  if (demo) return c.json({ error: demo }, 403);
  if (s.owner_id === user.id) return c.json({ error: "นี่คือร้านของคุณเอง" }, 409);
  if (await isCustomerBlocked(c.env, s.id, user.id)) return c.json({ error: "ร้านนี้ไม่รับข้อความจากบัญชีของคุณ", code: "blocked_by_shop" }, 403);
  if (await isShopBlocked(c.env, user.id, s.id)) return c.json({ error: "คุณบล็อกร้านนี้อยู่ ยกเลิกบล็อกก่อนส่งข้อความ", code: "blocked" }, 403);
  const input = await inputOf(c);
  const said = readSaid(input, clean, "พิมพ์ข้อความก่อน");
  if ("error" in said) return c.json(said, 400);
  const { body, sticker } = said;
  const t = now();
  const chat = input.reply_to ? await askOf(c.env, s.id, user.id, t) : null;
  const reply = await readReplyTo(c.env, { table: "ask_messages", col: "chat_id", id: chat?.id ?? "" }, input.reply_to);
  if ("error" in reply) return c.json(reply, 400);
  const r = await postAsk(c.env, s.id, user.id, "customer", body, t, {
    auto: isShopOpen(s, t) ? null : s.chat_auto_reply?.trim(),
    id: c.var.sendId,
    author: user.id,
    reply_to: reply.id,
    sticker,
  });
  const name = user.nickname?.trim() || shortName(user.name);
  if (r.first)
    c.executionCtx.waitUntil(
      notifyShopTeam(c.env, s, {
        kind: "chat",
        title: [`${name} ทักร้าน (ยังไม่สั่ง)`, `${name} asked your shop (no order yet)`],
        body: [preview(body), preview(body)],
        url: `/shop/chat?ask=${r.chat_id}`,
      })
    );
  return c.json({ id: r.id, created_at: r.created_at });
});

/** ยกเลิกข้อความของตัวเองภายใน 15 นาที (services/unsend.ts) · notes = คนที่ได้แจ้งเตือนข้อความนี้ */
async function unsend(c: Context<AppEnv>, chat: AskChat, side: AskSender, me: AskViewer, notes: () => Promise<{ users: string[]; url: string }>) {
  const row = await c.env.DB.prepare("SELECT id, sender, body, kind, author_id, created_at FROM ask_messages WHERE id = ? AND chat_id = ?")
    .bind(c.req.param("mid") ?? "", chat.id)
    .first<{ id: string; sender: AskSender; body: string; kind: string; author_id: string | null; created_at: number }>();
  if (!row) return c.json({ error: "ไม่พบข้อความนี้" }, 404);
  if (row.sender !== side) return c.json({ error: "ยกเลิกได้เฉพาะข้อความที่คุณส่ง" }, 403);
  const r = await unsendRow(c.env, "ask_messages", row, mayUnsendAsk(row, side, me));
  if ("error" in r) return c.json({ error: r.error, code: r.code }, r.status);
  c.executionCtx.waitUntil(
    Promise.all([
      chatSignal(c.env, askRoom(chat.shop_id, chat.customer_id), { t: "changed" }),
      shopChanged(c.env, chat.shop_id),
      Promise.all([notes(), openChat(c.env, row.body)]).then(([n, body]) => dropChatNotes(c.env, n.users, n.url, row.created_at, preview(body))),
    ])
  );
  return c.json({ ok: true });
}

ask.delete("/shops/:id/ask/messages/:mid", requireUser, async (c) => {
  const uid = c.var.user!.id;
  const chat = await askOf(c.env, c.req.param("id"), uid, now());
  if (!chat) return c.json({ error: "ไม่พบแชท" }, 404);
  return unsend(c, chat, "customer", { user: uid, owner: false }, async () => {
    const { results } = await c.env.DB.prepare("SELECT owner_id AS id FROM shops WHERE id = ?1 UNION SELECT user_id FROM shop_staff WHERE shop_id = ?1")
      .bind(chat.shop_id)
      .all<{ id: string }>();
    return { users: results.map((r) => r.id), url: `/shop/chat?ask=${chat.id}` };
  });
});

/** ลบแชทฝั่งลูกค้า (ร้านยังเห็นจนครบ 3 วัน) */
ask.delete("/shops/:id/ask", requireUser, async (c) => {
  const chat = await askOf(c.env, c.req.param("id"), c.var.user!.id, now());
  if (!chat) return c.json({ error: "ไม่พบแชท" }, 404);
  await clearAsk(c.env, chat, "customer");
  c.executionCtx.waitUntil(readNotes(c, `/s/${chat.shop_id}/ask`));
  return c.json({ ok: true });
});

/** แจ้งแชทไม่เหมาะสม: ส่งเข้าห้องทีมงานของลูกค้าเอง พร้อมข้อความ 20 รายการล่าสุด */
ask.post("/shops/:id/ask/report", requireUser, rateLimit("report", 10, 3600), async (c) => {
  const user = c.var.user!;
  const s = await shopOf(c);
  const chat = s && (await askOf(c.env, s.id, user.id, now()));
  if (!s || !chat) return c.json({ error: "ไม่พบแชท" }, 404);
  const reason = await textOf(c, "reason");
  if (!reason) return c.json({ error: "บอกเหตุผลที่แจ้งก่อน" }, 400);
  const log = excerpt(await askMessages(c.env, chat, "customer"));
  await postTeamMessage(c.env, user.id, "customer", user.id, `แจ้งแชทกับร้าน ${s.name}\nเหตุผล: ${reason}\n\n${log}`.slice(0, 4000), now());
  c.executionCtx.waitUntil(
    notifyAdmins(
      c.env,
      "dispute",
      { title: ["แจ้งแชทไม่เหมาะสม", "Chat reported"], body: [s.name, s.name], url: `/admin/support?user=${user.id}` },
      { shopId: s.id }
    )
  );
  return c.json({ ok: true });
});

// ================= ฝั่งร้าน (อยู่หลัง staffGuard · คนส่งไม่เห็น · โหมดช่วยแก้ไม่เห็น) =================
export const shopAskRoutes = new Hono<AppEnv>();

async function room(c: Context<AppEnv>) {
  const ctx = c.var.staff ?? (await staffContext(c.env, c.var.user!.id));
  if (!ctx || ctx.role === "delivery" || c.var.help) return null;
  const chat = await shopAsk(c.env, ctx.shopId, c.req.param("id") ?? "", now());
  return chat && { ctx, chat };
}

shopAskRoutes.get("/asks/:id/ws", async (c) => {
  const r = await room(c);
  return r ? openRoom(c, askRoom(r.chat.shop_id, r.chat.customer_id), "shop") : c.json({ error: "ไม่พบแชท" }, 404);
});

shopAskRoutes.get("/asks/:id", async (c) => {
  const r = await room(c);
  if (!r) return c.json({ error: "ไม่พบแชท" }, 404);
  const { chat } = r;
  const [messages, u, blocked, mine] = await Promise.all([
    askMessages(c.env, chat, "shop", { user: c.var.user!.id, owner: r.ctx.role === "owner" }),
    c.env.DB.prepare("SELECT name, nickname FROM users WHERE id = ?").bind(chat.customer_id).first<{ name: string; nickname: string | null }>(),
    isShopBlocked(c.env, chat.customer_id, chat.shop_id),
    isCustomerBlocked(c.env, chat.shop_id, chat.customer_id),
  ]);
  if (chat.seen_shop < chat.last_at) {
    await markAskSeen(c.env, chat, "shop");
    c.executionCtx.waitUntil(readNotes(c, `/shop/chat?ask=${chat.id}`));
  }
  return c.json({
    id: chat.id,
    customer_name: u?.nickname?.trim() || shortName(u?.name ?? "ลูกค้า"),
    // ลูกค้าบล็อกร้าน หรือร้านบล็อกลูกค้า = ส่งไม่ได้
    blocked: blocked || mine,
    messages,
    peer_seen_at: chat.seen_customer,
    keep_days: ASK_KEEP_SEC / 86400,
    now: now(),
  });
});

shopAskRoutes.post("/asks/:id/messages", async (c) => {
  const r = await room(c);
  if (!r) return c.json({ error: "ไม่พบแชท" }, 404);
  const { chat } = r;
  if (await isShopBlocked(c.env, chat.customer_id, chat.shop_id)) return c.json({ error: "ลูกค้าบล็อกร้านนี้ ส่งข้อความหาลูกค้าไม่ได้", code: "blocked" }, 403);
  if (await isCustomerBlocked(c.env, chat.shop_id, chat.customer_id)) return c.json({ error: "ร้านบล็อกลูกค้าคนนี้อยู่" }, 403);
  const input = await inputOf(c);
  const said = readSaid(input, clean, "พิมพ์ข้อความก่อน");
  if ("error" in said) return c.json(said, 400);
  const { body, sticker } = said;
  const reply = await readReplyTo(c.env, { table: "ask_messages", col: "chat_id", id: chat.id }, input.reply_to);
  if ("error" in reply) return c.json(reply, 400);
  const sent = await postAsk(c.env, chat.shop_id, chat.customer_id, "shop", body, now(), {
    id: c.var.sendId,
    author: c.var.user!.id,
    reply_to: reply.id,
    sticker,
  });
  if (sent.first) {
    const s = await c.env.DB.prepare("SELECT name FROM shops WHERE id = ?").bind(chat.shop_id).first<{ name: string }>();
    c.executionCtx.waitUntil(
      notify(c.env, chat.customer_id, {
        kind: "chat",
        title: [`ข้อความจาก ${s?.name}`, `Message from ${s?.name}`],
        body: [preview(body), preview(body)],
        url: `/s/${chat.shop_id}/ask`,
      })
    );
  }
  return c.json({ id: sent.id, created_at: sent.created_at });
});

shopAskRoutes.delete("/asks/:id/messages/:mid", async (c) => {
  const r = await room(c);
  if (!r) return c.json({ error: "ไม่พบแชท" }, 404);
  const { chat } = r;
  return unsend(c, chat, "shop", { user: c.var.user!.id, owner: r.ctx.role === "owner" }, async () => ({
    users: [chat.customer_id],
    url: `/s/${chat.shop_id}/ask`,
  }));
});

/** ลบแชทฝั่งร้าน (ทั้งทีม · ลูกค้ายังเห็นจนครบ 3 วัน) */
shopAskRoutes.delete("/asks/:id", async (c) => {
  const r = await room(c);
  if (!r) return c.json({ error: "ไม่พบแชท" }, 404);
  await clearAsk(c.env, r.chat, "shop");
  c.executionCtx.waitUntil(readNotes(c, `/shop/chat?ask=${r.chat.id}`));
  return c.json({ ok: true });
});

shopAskRoutes.post("/asks/:id/block", rateLimit("block", 30, 600), async (c) => {
  const r = await room(c);
  if (!r) return c.json({ error: "ไม่พบแชท" }, 404);
  if (r.ctx.role !== "owner") return c.json({ error: "ส่วนนี้เจ้าของร้านเท่านั้น" }, 403);
  await c.env.DB.prepare("INSERT OR IGNORE INTO customer_blocks (shop_id, user_id, created_at) VALUES (?, ?, ?)")
    .bind(r.chat.shop_id, r.chat.customer_id, now())
    .run();
  return c.json({ ok: true });
});

shopAskRoutes.post("/asks/:id/report", rateLimit("report", 10, 3600), async (c) => {
  const r = await room(c);
  if (!r) return c.json({ error: "ไม่พบแชท" }, 404);
  const reason = await textOf(c, "reason");
  if (!reason) return c.json({ error: "บอกเหตุผลที่แจ้งก่อน" }, 400);
  const u = await c.env.DB.prepare("SELECT name FROM users WHERE id = ?").bind(r.chat.customer_id).first<{ name: string }>();
  const log = excerpt(await askMessages(c.env, r.chat, "shop"));
  await postSupport(
    c.env,
    r.chat.shop_id,
    "shop",
    c.var.user!.id,
    `แจ้งลูกค้า ${shortName(u?.name ?? "")} (${r.chat.customer_id})\nเหตุผล: ${reason}\n\n${log}`.slice(0, 4000)
  );
  c.executionCtx.waitUntil(
    notifyAdmins(
      c.env,
      "dispute",
      (name) => ({ title: ["ร้านแจ้งลูกค้า", "A shop reported a customer"], body: [name, name], url: `/admin/support?shop=${r.chat.shop_id}` }),
      {
        shopId: r.chat.shop_id,
      }
    )
  );
  return c.json({ ok: true });
});
