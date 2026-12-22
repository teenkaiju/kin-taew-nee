import { Hono } from "hono";
import type { AppEnv } from "../types.ts";
import { now, requireAdmin, requireUser } from "../services/auth.ts";
import { notify } from "../services/notify.ts";
import { notifyAdmins } from "../services/admin-alerts.ts";
import { rateLimit } from "../services/ratelimit.ts";
import { cleanTeamBody, markTeamSeen, postTeamMessage, teamMessages, teamPeek, teamPreview, teamThreads } from "../services/team-chat.ts";
import { shortName } from "./engage.ts";

const lastAt = (msgs: { created_at: number }[]) => msgs[msgs.length - 1]?.created_at ?? 0;

// ================= ฝั่งลูกค้า: /api/team-chat =================
export const teamChat = new Hono<AppEnv>();

// ?peek=1 = แค่ข้อความล่าสุดกับจำนวนที่ยังไม่อ่าน (รายการแชท) ไม่นับว่าอ่านแล้ว
teamChat.get("/team-chat", requireUser, async (c) => {
  const uid = c.var.user!.id;
  if (c.req.query("peek")) return c.json(await teamPeek(c.env, uid));
  const msgs = await teamMessages(c.env, uid);
  if (msgs.length) await markTeamSeen(c.env, uid, "customer", lastAt(msgs));
  return c.json({
    messages: msgs.map((m) => ({ ...m, author_name: m.sender === "team" ? shortName(m.author_name ?? "ทีมงาน") : null, mine: m.sender === "customer" })),
    now: now(),
  });
});

teamChat.post("/team-chat/messages", requireUser, rateLimit("team-chat", 20, 300), async (c) => {
  const user = c.var.user!;
  const body = cleanTeamBody((await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>)).body);
  if (!body) return c.json({ error: "พิมพ์ข้อความก่อนส่ง" }, 400);
  const t = now();
  const r = await postTeamMessage(c.env, user.id, "customer", user.id, body, t);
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
  return c.json({ ok: true, id: r.id, created_at: t });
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

adminTeamChat.get("/team-chats/:userId", async (c) => {
  const u = await customerOf(c.env, c.req.param("userId"));
  if (!u) return c.json({ error: "ไม่พบผู้ใช้" }, 404);
  const msgs = await teamMessages(c.env, u.id);
  if (msgs.length) await markTeamSeen(c.env, u.id, "team", lastAt(msgs));
  return c.json({
    user: { id: u.id, name: u.name, suspended: u.suspended_at != null },
    messages: msgs.map((m) => ({ ...m, author_name: m.sender === "team" ? shortName(m.author_name ?? "แอดมิน") : null, mine: m.sender === "team" })),
    now: now(),
  });
});

adminTeamChat.post("/team-chats/:userId/messages", async (c) => {
  const u = await customerOf(c.env, c.req.param("userId"));
  if (!u || u.deleted_at != null) return c.json({ error: "ไม่พบผู้ใช้" }, 404);
  const body = cleanTeamBody((await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>)).body);
  if (!body) return c.json({ error: "พิมพ์ข้อความก่อนส่ง" }, 400);
  const r = await postTeamMessage(c.env, u.id, "team", c.var.user!.id, body, now());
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
  return c.json({ ok: true, id: r.id });
});
