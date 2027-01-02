import { names } from "../services/pick.ts";
import { chatSignal } from "../lib/chat-signal.ts";
import { ADMIN_INBOX, openRoom, teamRoom, teamRoomChanged } from "../services/live-room.ts";
import { Hono, type Context } from "hono";
import { openChatRows, sealChat } from "../lib/chat-crypt.ts";
import type { AppEnv } from "../types.ts";
import { now, requireAdmin, requireUser } from "../services/auth.ts";
import { notify } from "../services/notify.ts";
import { notifyAdmins } from "../services/admin-alerts.ts";
import {
  cleanTeamBody,
  closeTeamCase,
  markTeamSeen,
  postTeamMessage,
  teamMessages,
  teamPreview,
  teamThreads,
  dropNote,
  UNSEND_SEC,
  UNSENT_TEXT,
} from "../services/team-chat.ts";
import { caseState, caseView, clearOwnChat, lastCase, rateCase } from "../services/cases.ts";
import { readReplyTo } from "../services/chat-reply.ts";
import { readSaid } from "../services/stickers.ts";
import { putChatPhoto, sendChatPhoto } from "../services/chat-photo.ts";
import { deleteImage, maxSlipBytes, readImageUpload } from "../services/storage.ts";
import { newId } from "../services/auth.ts";
import { shortName } from "./engage.ts";

const lastAt = (msgs: { created_at: number }[]) => msgs[msgs.length - 1]?.created_at ?? 0;

// ================= ฝั่งลูกค้า: /api/team-chat =================
export const teamChat = new Hono<AppEnv>();

// เปิดห้อง = นับว่าอ่านแล้ว · แถวในรายการแชทมากับ GET /chats (ช่อง team)
teamChat.get("/team-chat", requireUser, async (c) => {
  const uid = c.var.user!.id;
  const th = await c.env.DB.prepare("SELECT seen_team, cleared_customer FROM team_threads WHERE user_id = ?")
    .bind(uid)
    .first<{ seen_team: number; cleared_customer: number }>();
  const [msgs, state] = await Promise.all([
    teamMessages(c.env, uid, { nameOf: () => "แอดมิน", after: th?.cleared_customer }),
    caseState(c.env, "customer", uid),
  ]);
  if (msgs.length) await markTeamSeen(c.env, uid, "customer", lastAt(msgs));
  return c.json({
    messages: msgs,
    ...state,
    peer_seen_at: th?.seen_team ?? 0,
    now: now(),
  });
});

teamChat.post("/team-chat/messages", requireUser, async (c) => {
  const user = c.var.user!;
  const input = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>);
  const said = readSaid(input, cleanTeamBody, "พิมพ์ข้อความก่อนส่ง");
  if ("error" in said) return c.json(said, 400);
  const { body, sticker } = said;
  const reply = await readReplyTo(c.env, { table: "team_messages", col: "user_id", id: user.id }, input.reply_to);
  if ("error" in reply) return c.json(reply, 400);
  const r = await postTeamMessage(c.env, user.id, "customer", user.id, body, now(), {
    topic: input.topic,
    reply_to: reply.id,
    sticker,
    id: c.var.sendId,
    later: (p) => c.executionCtx.waitUntil(p),
  });
  // แจ้งแอดมินเฉพาะข้อความแรกที่ทีมยังไม่ได้อ่าน
  if (r.first && !user.is_demo) {
    const name = shortName(user.name);
    c.executionCtx.waitUntil(
      notifyAdmins(c.env, "support", {
        title: [`${name} (ลูกค้า) ทักทีมงาน`, `${name} (customer) messaged the team`],
        body: [teamPreview(body), teamPreview(body)],
        url: `/admin/support?user=${user.id}`,
      })
    );
  }
  return c.json({ ok: true, id: r.id, created_at: r.at });
});

/** ลูกค้าลบแชทฝั่งตัวเองหลังปิดเคส */
teamChat.delete("/team-chat/chat", requireUser, async (c) => {
  const error = await clearOwnChat(c.env, "customer", c.var.user!.id);
  return error ? c.json({ error }, 409) : c.json({ ok: true });
});

async function photo(c: Context<AppEnv>, userId: string, id: string) {
  const m = await c.env.DB.prepare("SELECT 1 AS ok FROM team_messages WHERE id = ? AND user_id = ? AND kind = 'image'").bind(id, userId).first();
  return m ? sendChatPhoto(c, `team/${userId}/${id}`) : c.text("not found", 404);
}

teamChat.get("/team-chat/ws", requireUser, (c) => openRoom(c, teamRoom(c.var.user!.id), "customer"));

teamChat.get("/team-chat/photos/:id", requireUser, (c) => photo(c, c.var.user!.id, c.req.param("id")));

/** ลูกค้าส่งรูปหน้าจอให้ทีมงาน · เก็บแบบเข้ารหัส ลบพร้อมแชท */
teamChat.post("/team-chat/photo", requireUser, async (c) => {
  const user = c.var.user!;
  const up = await readImageUpload(c, Math.min(3 * 1024 * 1024, maxSlipBytes(c.env)));
  if ("error" in up) return c.json({ error: up.error }, 400);
  const id = c.var.sendId ?? newId();
  await putChatPhoto(c.env, `team/${user.id}`, id, up);
  const r = await postTeamMessage(c.env, user.id, "customer", user.id, "ส่งรูป", now(), {
    photo: id,
    topic: c.req.query("topic"),
    later: (p) => c.executionCtx.waitUntil(p),
  });
  if (r.first && !user.is_demo) {
    const name = shortName(user.name);
    c.executionCtx.waitUntil(
      notifyAdmins(c.env, "support", {
        title: [`${name} (ลูกค้า) ทักทีมงาน`, `${name} (customer) messaged the team`],
        body: ["ส่งรูป", "Sent a photo"],
        url: `/admin/support?user=${user.id}`,
      })
    );
  }
  return c.json({ ok: true, id });
});

teamChat.post("/team-chat/cases/:no/rate", requireUser, async (c) => {
  const error = await rateCase(c.env, "customer", c.var.user!.id, Number(c.req.param("no")), await c.req.json<Record<string, unknown>>().catch(() => ({})));
  return error ? c.json({ error }, 400) : c.json({ ok: true });
});

// ================= ฝั่งแอดมิน: /api/admin/team-chats =================
export const adminTeamChat = new Hono<AppEnv>();
adminTeamChat.use("/team-chats", requireUser, requireAdmin);
adminTeamChat.use("/team-chats/*", requireUser, requireAdmin);

adminTeamChat.get("/team-chats", async (c) => c.json({ threads: await teamThreads(c.env), now: now() }));

const customerOf = (env: AppEnv["Bindings"], id: string) =>
  env.DB.prepare("SELECT id, name, suspended_at, deleted_at FROM users WHERE id = ?")
    .bind(id)
    .first<{ id: string; name: string; suspended_at: number | null; deleted_at: number | null }>();

adminTeamChat.get("/team-chats/:userId/ws", (c) => openRoom(c, teamRoom(c.req.param("userId")), "team"));

adminTeamChat.get("/team-chats/:userId", async (c) => {
  const u = await customerOf(c.env, c.req.param("userId"));
  if (!u) return c.json({ error: "ไม่พบผู้ใช้" }, 404);
  const th = await c.env.DB.prepare("SELECT cleared_team, seen_customer FROM team_threads WHERE user_id = ?")
    .bind(u.id)
    .first<{ cleared_team: number; seen_customer: number }>();
  const [msgs, last] = await Promise.all([
    teamMessages(c.env, u.id, { side: "team", nameOf: (n) => shortName(n ?? "แอดมิน"), after: th?.cleared_team }),
    lastCase(c.env, "customer", u.id),
  ]);
  if (msgs.length) await markTeamSeen(c.env, u.id, "team", lastAt(msgs));
  return c.json({
    user: { id: u.id, name: u.name, suspended: u.suspended_at != null },
    messages: msgs,
    peer_seen_at: th?.seen_customer ?? 0,
    case: await caseView(c.env, last),
    now: now(),
  });
});

adminTeamChat.post("/team-chats/:userId/messages", async (c) => {
  const u = await customerOf(c.env, c.req.param("userId"));
  if (!u || u.deleted_at != null) return c.json({ error: "ไม่พบผู้ใช้" }, 404);
  const input = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>);
  const said = readSaid(input, cleanTeamBody, "พิมพ์ข้อความก่อนส่ง");
  if ("error" in said) return c.json(said, 400);
  const { body, sticker } = said;
  const reply = await readReplyTo(c.env, { table: "team_messages", col: "user_id", id: u.id }, input.reply_to);
  if ("error" in reply) return c.json(reply, 400);
  const r = await postTeamMessage(c.env, u.id, "team", c.var.user!.id, body, now(), {
    id: c.var.sendId,
    reply_to: reply.id,
    sticker,
    later: (p) => c.executionCtx.waitUntil(p),
  });
  c.set("audit", { kind: "support", target_type: "user", target_id: u.id, detail: "ตอบลูกค้า" });
  if (r.first)
    c.executionCtx.waitUntil(
      notify(c.env, u.id, {
        kind: "team_chat",
        title: ["ข้อความจากทีมกินแถวนี้", "Message from the Kin Taew Nee team"],
        body: [teamPreview(body), teamPreview(body)],
        url: "/chat/team",
      })
    );
  return c.json({ ok: true, id: r.id, created_at: r.at });
});

/** ยกเลิกข้อความของทีมงานภายใน 24 ชม. */
adminTeamChat.delete("/team-chats/:userId/messages/:mid", async (c) => {
  const { userId, mid } = c.req.param();
  const m = await c.env.DB.prepare(
    "SELECT created_at, kind FROM team_messages WHERE id = ? AND user_id = ? AND sender = 'team' AND kind NOT IN ('system', 'unsent')"
  )
    .bind(mid, userId)
    .first<{ created_at: number; kind: string }>();
  if (!m) return c.json({ error: "ไม่พบข้อความนี้" }, 404);
  if (now() - m.created_at > UNSEND_SEC) return c.json({ error: "ยกเลิกได้ภายใน 24 ชั่วโมงหลังส่ง" }, 409);
  await c.env.DB.prepare("UPDATE team_messages SET body = ?, kind = 'unsent', meta = NULL WHERE id = ?")
    .bind(await sealChat(c.env, UNSENT_TEXT), mid)
    .run();
  if (m.kind === "image") c.executionCtx.waitUntil(deleteImage(c.env, `team/${userId}/${mid}`));
  c.executionCtx.waitUntil(dropNote(c.env, userId, "team_chat", m.created_at));
  c.set("audit", { kind: "support", target_type: "user", target_id: userId, detail: "ยกเลิกข้อความ" });
  await teamRoomChanged(c.env, teamRoom(userId));
  return c.json({ ok: true });
});

/** ลบแชทฝั่งทีมงาน (ลูกค้ายังเห็น) · เคสที่เปิดอยู่ปิดให้ก่อน */
adminTeamChat.delete("/team-chats/:userId/chat", async (c) => {
  const userId = c.req.param("userId");
  await closeTeamCase(c.env, userId, c.var.user!.id);
  const r = await c.env.DB.prepare("UPDATE team_threads SET cleared_team = last_at, seen_team = MAX(seen_team, last_at) WHERE user_id = ?").bind(userId).run();
  if (!r.meta.changes) return c.json({ error: "ไม่พบแชทนี้" }, 404);
  c.set("audit", { kind: "support", target_type: "user", target_id: userId, detail: "ลบแชทฝั่งทีมงาน" });
  c.executionCtx.waitUntil(chatSignal(c.env, ADMIN_INBOX, { t: "changed" }));
  return c.json({ ok: true });
});

adminTeamChat.post("/team-chats/:userId/photo", async (c) => {
  const u = await customerOf(c.env, c.req.param("userId"));
  if (!u || u.deleted_at != null) return c.json({ error: "ไม่พบผู้ใช้" }, 404);
  const up = await readImageUpload(c, Math.min(3 * 1024 * 1024, maxSlipBytes(c.env)));
  if ("error" in up) return c.json({ error: up.error }, 400);
  const id = c.var.sendId ?? newId();
  await putChatPhoto(c.env, `team/${u.id}`, id, up);
  // แอปรุ่นที่ยังไม่โชว์รูปเห็นข้อความนี้แทน
  const r = await postTeamMessage(c.env, u.id, "team", c.var.user!.id, "ส่งรูปให้ เปิดดูได้ในแอปเวอร์ชันล่าสุดหรือบนเว็บ", now(), { photo: id });
  c.set("audit", { kind: "support", target_type: "user", target_id: u.id, detail: "ส่งรูปให้ลูกค้า" });
  if (r.first)
    c.executionCtx.waitUntil(
      notify(c.env, u.id, {
        kind: "team_chat",
        title: ["ทีมกินแถวนี้ส่งรูปให้คุณ", "The Kin Taew Nee team sent you a photo"],
        body: ["แตะเพื่อเปิดแชท", "Tap to open the chat"],
        url: "/chat/team",
      })
    );
  return c.json({ ok: true, id });
});

adminTeamChat.get("/team-chats/:userId/photos/:id", (c) => photo(c, c.req.param("userId"), c.req.param("id")));

/** ออเดอร์ล่าสุดของลูกค้า (ปุ่ม "สถานะออเดอร์" ในแชท): รหัส ร้าน สถานะ ไม่มียอดเงิน */
adminTeamChat.get("/team-chats/:userId/orders", async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT o.id, o.code, o.status, o.method, o.queue_no, o.created_at, s.name AS shop_name FROM orders o JOIN shops s ON s.id = o.shop_id WHERE o.customer_id = ? ORDER BY o.created_at DESC LIMIT 8"
  )
    .bind(c.req.param("userId"))
    .all();
  c.set("audit", { kind: "order_lookup", target_type: "user", target_id: c.req.param("userId"), detail: "ดูออเดอร์ล่าสุดจากแชท" });
  return c.json({ orders: results });
});

// ---------- โน้ตทีมงาน: แอดมินเห็นกันเอง ร้านและลูกค้าไม่เห็น ----------
adminTeamChat.use("/chat-notes/*", requireUser, requireAdmin);
/** ห้องของร้าน ห้องของลูกค้า หรือเรื่องร้องเรียน (case) */
const NOTE_OF = {
  shop: "SELECT 1 AS ok FROM shops WHERE id = ?1",
  customer: "SELECT 1 AS ok FROM users WHERE id = ?1",
  case: "SELECT 1 AS ok FROM disputes WHERE id = ?1 UNION ALL SELECT 1 FROM chat_reports WHERE id = ?1",
};
const auditNote = (side: string) => (side === "shop" ? "shop" : side === "case" ? "dispute" : "user");
const sideOf = (s: string) => (Object.hasOwn(NOTE_OF, s) ? (s as keyof typeof NOTE_OF) : null);
async function notes(env: AppEnv["Bindings"], side: string, ref: string) {
  const { results } = await env.DB.prepare(
    "SELECT n.id, n.body, n.created_at, n.pinned, n.admin_id FROM chat_notes n WHERE n.side = ? AND n.ref_id = ? ORDER BY n.pinned DESC, n.created_at DESC LIMIT 50"
  )
    .bind(side, ref)
    .all<{ id: string; body: string; created_at: number; pinned: number; admin_id: string }>();
  const who = await names(
    env,
    "users",
    results.map((n) => n.admin_id)
  );
  return (await openChatRows(env, results, "body")).map(({ admin_id, ...n }) => ({ ...n, pinned: !!n.pinned, who: shortName(who.get(admin_id) ?? "แอดมิน") }));
}
adminTeamChat.get("/chat-notes/:side/:id", async (c) => {
  const side = sideOf(c.req.param("side"));
  return side ? c.json({ notes: await notes(c.env, side, c.req.param("id")) }) : c.json({ error: "ไม่พบห้องนี้" }, 404);
});
adminTeamChat.post("/chat-notes/:side/:id", async (c) => {
  const side = sideOf(c.req.param("side"));
  const ref = c.req.param("id");
  if (!side) return c.json({ error: "ไม่พบห้องนี้" }, 404);
  const input = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>);
  const body = cleanTeamBody(input.body);
  if (!body) return c.json({ error: "พิมพ์โน้ตก่อน" }, 400);
  const there = await c.env.DB.prepare(NOTE_OF[side]).bind(ref).first();
  if (!there) return c.json({ error: "ไม่พบห้องนี้" }, 404);
  await c.env.DB.prepare("INSERT INTO chat_notes (id, side, ref_id, admin_id, body, created_at, pinned) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(newId(), side, ref, c.var.user!.id, await sealChat(c.env, body), now(), input.pinned === true ? 1 : 0)
    .run();
  c.set("audit", { kind: "support", target_type: auditNote(side), target_id: ref, detail: "เขียนโน้ตทีมงาน" });
  return c.json({ notes: await notes(c.env, side, ref) });
});

/** ปักหมุด/เอาหมุดออก { pinned } · ทีมงานทุกคนทำได้ */
adminTeamChat.post("/chat-notes/:side/:id/:note/pin", async (c) => {
  const { side, id, note } = c.req.param();
  const pinned = (await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>)).pinned === true;
  const r = await c.env.DB.prepare("UPDATE chat_notes SET pinned = ? WHERE id = ? AND side = ? AND ref_id = ?")
    .bind(pinned ? 1 : 0, note, side, id)
    .run();
  if (!r.meta.changes) return c.json({ error: "ไม่พบโน้ตนี้" }, 404);
  c.set("audit", { kind: "support", target_type: auditNote(side), target_id: id, detail: pinned ? "ปักหมุดโน้ตทีมงาน" : "เอาหมุดโน้ตทีมงานออก" });
  return c.json({ notes: await notes(c.env, side, id) });
});
adminTeamChat.delete("/chat-notes/:side/:id/:note", async (c) => {
  const { side, id, note } = c.req.param();
  const r = await c.env.DB.prepare("DELETE FROM chat_notes WHERE id = ? AND side = ? AND ref_id = ?").bind(note, side, id).run();
  if (!r.meta.changes) return c.json({ error: "ไม่พบโน้ตนี้" }, 404);
  c.set("audit", { kind: "support", target_type: auditNote(side), target_id: id, detail: "ลบโน้ตทีมงาน" });
  return c.json({ notes: await notes(c.env, side, id) });
});

adminTeamChat.post("/team-chats/:userId/close", async (c) => {
  const id = c.req.param("userId");
  const no = await closeTeamCase(c.env, id, c.var.user!.id);
  if (no == null) return c.json({ error: "เคสนี้ปิดไปแล้ว" }, 409);
  c.set("audit", { kind: "support", target_type: "user", target_id: id, detail: `ปิดเคส #${no}` });
  return c.json({ ok: true, no });
});
