import { openChat, openChatRows, sealChat } from "../lib/chat-crypt.ts";
import { Hono, type Context } from "hono";
import type { AppEnv, Env } from "../types.ts";
import { newId, now, requireAdmin, requireUser } from "../services/auth.ts";
import { ownShopOf } from "../services/shops.ts";
import { HELP_SEC, currentGrant, grantView, type HelpGrant } from "../services/help.ts";
import { notify } from "../services/notify.ts";
import { notifyAdmins } from "../services/admin-alerts.ts";
import { hit } from "../services/ratelimit.ts";
import { shortName } from "./engage.ts";
import { teamUnreadForAdmins } from "../services/team-chat.ts";

/** ข้อความซัพพอร์ตเก็บ 90 วัน (ลบใน cron รายวัน) */
export const SUPPORT_KEEP_SEC = 90 * 86400;

type Msg = { id: string; sender: "shop" | "team" | "system"; author_id: string | null; author_name: string | null; body: string; created_at: number };

async function messages(env: Env, shopId: string) {
  const { results } = await env.DB.prepare(
    `SELECT m.id, m.sender, m.author_id, u.name AS author_name, m.body, m.created_at
     FROM support_messages m LEFT JOIN users u ON u.id = m.author_id
     WHERE m.shop_id = ? ORDER BY m.created_at DESC LIMIT 200`
  )
    .bind(shopId)
    .all<Msg>();
  return (await openChatRows(env, results, "body")).reverse();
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

async function post(env: Env, shopId: string, sender: Msg["sender"], authorId: string | null, body: string) {
  const t = now();
  const sealed = await sealChat(env, body);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO support_messages (id, shop_id, sender, author_id, body, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(
      newId(),
      shopId,
      sender,
      authorId,
      sealed,
      t
    ),
    env.DB.prepare(
      `INSERT INTO support_threads (shop_id, last_at, seen_shop, seen_team) VALUES (?1, ?2, ?3, ?4)
       ON CONFLICT(shop_id) DO UPDATE SET last_at = ?2,
         seen_shop = CASE WHEN ?5 = 'shop' THEN ?2 ELSE seen_shop END,
         seen_team = CASE WHEN ?5 = 'team' THEN ?2 ELSE seen_team END`
    ).bind(shopId, t, sender === "shop" ? t : 0, sender === "team" ? t : 0, sender),
  ]);
}

const cleanBody = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 1000) : "");

async function tooFast(c: Context<AppEnv>) {
  return !(await hit(c.env, `support:${c.var.user!.id}`, 30, 300));
}

// ================= ฝั่งร้าน: /api/shop/support =================
export const shopSupport = new Hono<AppEnv>();
shopSupport.use("*", requireUser);

const ownShop = (c: Context<AppEnv>) => ownShopOf(c);

shopSupport.get("/support", async (c) => {
  const s = await ownShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  if (c.req.query("peek")) {
    // หน้ารวมแชท: ดูแค่ข้อความล่าสุดและจำนวนที่ยังไม่อ่าน ไม่นับว่าอ่านแล้ว
    const last = await c.env.DB.prepare("SELECT body, created_at FROM support_messages WHERE shop_id = ? ORDER BY created_at DESC LIMIT 1")
      .bind(s.id)
      .first<{ body: string; created_at: number }>();
    return c.json({ unread: await supportUnreadForShop(c.env, s.id), last: last && { ...last, body: await openChat(c.env, last.body) } });
  }
  const [msgs, grant, log] = await Promise.all([messages(c.env, s.id), currentGrant(c.env, s.id), edits(c.env, s.id)]);
  await c.env.DB.prepare("UPDATE support_threads SET seen_shop = ? WHERE shop_id = ?").bind(now(), s.id).run();
  return c.json({
    // ร้านเห็นแค่ "แอดมิน" (หลายคนช่วยกันตอบ) ชื่อจริงอยู่เฉพาะฝั่งแอดมิน
    messages: msgs.map((m) => ({ ...m, author_id: null, author_name: m.sender === "team" ? "แอดมิน" : null, mine: m.sender === "shop" })),
    grant: grantView(grant),
    edits: log.map((e) => ({ ...e, admin_name: "แอดมิน" })),
    now: now(),
  });
});

shopSupport.post("/support/messages", async (c) => {
  const s = await ownShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const body = cleanBody((await c.req.json<Record<string, unknown>>()).body);
  if (!body) return c.json({ error: "พิมพ์ข้อความก่อนส่ง" }, 400);
  if (await tooFast(c)) return c.json({ error: "ส่งถี่เกินไป รอสักครู่" }, 429);
  // แจ้งแอดมินเฉพาะข้อความแรกที่ทีมยังไม่ได้อ่าน (ร้านพิมพ์ต่อกันหลายข้อความ = แจ้งครั้งเดียว)
  const waiting = await c.env.DB.prepare(
    `SELECT 1 AS x FROM support_messages m WHERE m.shop_id = ?1 AND m.sender = 'shop'
       AND m.created_at > COALESCE((SELECT seen_team FROM support_threads WHERE shop_id = ?1), 0) LIMIT 1`
  )
    .bind(s.id)
    .first();
  await post(c.env, s.id, "shop", c.var.user!.id, body);
  if (!waiting)
    c.executionCtx.waitUntil(
      notifyAdmins(
        c.env,
        "support",
        (shop) => ({
          title: [`${shop} ทักซัพพอร์ต`, `${shop} sent a support message`],
          body: [body.slice(0, 80), body.slice(0, 80)],
          url: `/admin/support?shop=${s.id}`,
        }),
        { shopId: s.id }
      )
    );
  return c.json({ ok: true });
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
  await c.env.DB.prepare("UPDATE help_grants SET status = ?, decided_at = ?, expires_at = ? WHERE id = ?")
    .bind(accept ? "granted" : "declined", t, accept ? expires : null, g.id)
    .run();
  await post(c.env, s.id, "system", null, accept ? `ร้านอนุญาตให้ทีมงานช่วยตั้งค่าได้ 1 ชั่วโมง` : "ร้านไม่อนุญาตให้ทีมงานเข้าช่วยตั้งค่า");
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
  await post(c.env, s.id, "system", null, "ร้านยกเลิกสิทธิ์ช่วยตั้งค่าแล้ว");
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
  return (r?.n ?? 0) + (g?.status === "requested" ? 1 : 0);
}

// ================= ฝั่งแอดมิน: /api/admin/support =================
export const adminSupport = new Hono<AppEnv>();
adminSupport.use("*", requireUser, requireAdmin);

adminSupport.get("/support", async (c) => {
  const t = now();
  const { results } = await c.env.DB.prepare(
    `SELECT s.id AS shop_id, s.name AS shop_name, th.last_at,
       (SELECT body FROM support_messages m WHERE m.shop_id = s.id ORDER BY created_at DESC LIMIT 1) AS last_body,
       (SELECT COUNT(*) FROM support_messages m WHERE m.shop_id = s.id AND m.sender = 'shop' AND m.created_at > th.seen_team) AS unread,
       (SELECT status FROM help_grants g WHERE g.shop_id = s.id AND (g.status = 'requested' OR (g.status = 'granted' AND g.expires_at > ?1))
          ORDER BY requested_at DESC LIMIT 1) AS grant_status,
       (SELECT expires_at FROM help_grants g WHERE g.shop_id = s.id AND g.status = 'granted' AND g.expires_at > ?1
          ORDER BY requested_at DESC LIMIT 1) AS grant_expires
     FROM support_threads th JOIN shops s ON s.id = th.shop_id
     ORDER BY unread > 0 DESC, th.last_at DESC LIMIT 100`
  )
    .bind(t)
    .all<{ last_body: string | null }>();
  return c.json({ threads: await openChatRows(c.env, results, "last_body"), now: t });
});

/** ร้านทั้งหมด (สำหรับเริ่มคุยกับร้านที่ยังไม่เคยทัก) */
adminSupport.get("/support/shops", async (c) => {
  const q = `%${(c.req.query("q") ?? "").trim().slice(0, 40)}%`;
  const { results } = await c.env.DB.prepare("SELECT id, name, status FROM shops WHERE name LIKE ? ORDER BY name LIMIT 20").bind(q).all();
  return c.json({ shops: results });
});

adminSupport.get("/support/:shopId", async (c) => {
  const shopId = c.req.param("shopId");
  const shop = await c.env.DB.prepare("SELECT id, name, status FROM shops WHERE id = ?").bind(shopId).first<{ id: string; name: string; status: string }>();
  if (!shop) return c.json({ error: "ไม่พบร้าน" }, 404);
  const [msgs, grant, log] = await Promise.all([messages(c.env, shopId), currentGrant(c.env, shopId), edits(c.env, shopId)]);
  await c.env.DB.prepare("UPDATE support_threads SET seen_team = ? WHERE shop_id = ?").bind(now(), shopId).run();
  return c.json({
    shop,
    messages: msgs.map((m) => ({ ...m, author_name: m.sender === "team" ? shortName(m.author_name ?? "แอดมิน") : null, mine: m.sender === "team" })),
    grant: grantView(grant),
    edits: log,
    now: now(),
  });
});

adminSupport.post("/support/:shopId/messages", async (c) => {
  const shopId = c.req.param("shopId");
  const shop = await c.env.DB.prepare("SELECT id, name, owner_id FROM shops WHERE id = ?").bind(shopId).first<{ id: string; name: string; owner_id: string }>();
  if (!shop) return c.json({ error: "ไม่พบร้าน" }, 404);
  const body = cleanBody((await c.req.json<Record<string, unknown>>()).body);
  if (!body) return c.json({ error: "พิมพ์ข้อความก่อนส่ง" }, 400);
  if (await tooFast(c)) return c.json({ error: "ส่งถี่เกินไป รอสักครู่" }, 429);
  await post(c.env, shopId, "team", c.var.user!.id, body);
  c.set("audit", { kind: "support", target_type: "shop", target_id: shopId, detail: "ตอบร้าน" });
  c.executionCtx.waitUntil(
    notify(c.env, shop.owner_id, {
      kind: "support",
      title: ["ข้อความจากทีมกินแถวนี้", "Message from the Kin Taew Nee team"],
      body: [body.slice(0, 80), body.slice(0, 80)],
      url: "/shop/support",
    })
  );
  return c.json({ ok: true });
});

adminSupport.post("/support/:shopId/grant-request", async (c) => {
  const shopId = c.req.param("shopId");
  const shop = await c.env.DB.prepare("SELECT id, name, owner_id FROM shops WHERE id = ?").bind(shopId).first<{ id: string; name: string; owner_id: string }>();
  if (!shop) return c.json({ error: "ไม่พบร้าน" }, 404);
  const cur = await currentGrant(c.env, shopId);
  if (cur?.status === "requested") return c.json({ error: "ส่งคำขอไปแล้ว รอร้านกดอนุญาต" }, 409);
  if (cur?.status === "granted") return c.json({ error: "ร้านอนุญาตอยู่แล้ว" }, 409);
  const t = now();
  await c.env.DB.prepare("INSERT INTO help_grants (id, shop_id, requested_by, status, requested_at) VALUES (?, ?, ?, 'requested', ?)")
    .bind(newId(), shopId, c.var.user!.id, t)
    .run();
  await post(c.env, shopId, "system", null, "ทีมงานขอสิทธิ์ช่วยตั้งค่าร้าน 1 ชั่วโมง");
  c.set("audit", { kind: "help_request", target_type: "shop", target_id: shopId, detail: "ขอสิทธิ์ช่วยตั้งค่า 1 ชม." });
  c.executionCtx.waitUntil(
    notify(c.env, shop.owner_id, {
      kind: "support",
      title: ["ทีมงานขอเข้าช่วยตั้งค่าร้าน", "The team asks to help set up your shop"],
      body: ["กดอนุญาตหรือไม่อนุญาตได้ในหน้าซัพพอร์ต", "Allow or decline on the support page"],
      url: "/shop/support",
    })
  );
  return c.json({ ok: true, grant: grantView(await currentGrant(c.env, shopId)) });
});

/** ยกเลิกคำขอที่ร้านยังไม่ตอบ หรือออกจากโหมดช่วยแก้ก่อนหมดเวลา */
adminSupport.post("/support/:shopId/grant-end", async (c) => {
  const shopId = c.req.param("shopId");
  const t = now();
  const r = await c.env.DB.prepare(
    `UPDATE help_grants SET status = CASE WHEN status = 'requested' THEN 'cancelled' ELSE status END,
       expires_at = CASE WHEN status = 'granted' THEN ?1 ELSE expires_at END, ended_at = ?1
     WHERE shop_id = ?2 AND (status = 'requested' OR (status = 'granted' AND expires_at > ?1))`
  )
    .bind(t, shopId)
    .run();
  if (!r.meta.changes) return c.json({ error: "ไม่มีคำขอหรือสิทธิ์ที่เปิดอยู่" }, 404);
  await post(c.env, shopId, "system", null, "ทีมงานปิดสิทธิ์ช่วยตั้งค่าแล้ว");
  c.set("audit", { kind: "help_request", target_type: "shop", target_id: shopId, detail: "ปิดสิทธิ์ช่วยตั้งค่า" });
  return c.json({ ok: true });
});

/** สถานะสิทธิ์ของร้าน (หน้าโหมดช่วยแก้ใช้ทำแถบนับถอยหลัง) */
adminSupport.get("/help/:shopId", async (c) => {
  const shopId = c.req.param("shopId");
  const shop = await c.env.DB.prepare("SELECT id, name FROM shops WHERE id = ?").bind(shopId).first<{ id: string; name: string }>();
  if (!shop) return c.json({ error: "ไม่พบร้าน" }, 404);
  return c.json({ shop, grant: grantView(await currentGrant(c.env, shopId)), now: now() });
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
