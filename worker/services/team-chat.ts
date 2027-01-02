import { saidMeta } from "./stickers.ts";
import { names } from "./pick.ts";
import { openChat, openChatRows, openMeta, sealChat } from "../lib/chat-crypt.ts";
import type { Env } from "../types.ts";
import { newId, now } from "./auth.ts";
import { withReplies, type Quote } from "./chat-reply.ts";
import { caseCols, CLOSED_TEXT, closeCase, inboxCase, touchCase } from "./cases.ts";
import { notify } from "./notify.ts";
import { CHAT_SHOW } from "../lib/chat-signal.ts";
import { roomSeen, teamRoom, teamRoomChanged } from "./live-room.ts";

/**
 * แชทลูกค้ากับทีมงาน (ลูกค้า: /api/team-chat · แอดมิน: /api/admin/team-chats)
 * ลูกค้า 1 คนมี 1 ห้อง · คนละชุดกับซัพพอร์ตของร้าน (support_messages)
 */
export const TEAM_CHAT_KEEP_SEC = 90 * 86400;
export const TEAM_CHAT_MAX = 1000;

export type TeamSender = "customer" | "team";
export type TeamMsg = {
  id: string;
  sender: TeamSender;
  author_name: string | null;
  body: string;
  kind: string;
  created_at: number;
  mine: boolean;
  reply?: Quote;
  sticker?: string;
};

export const cleanTeamBody = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, TEAM_CHAT_MAX) : "");
export const teamPreview = (body: string) => (body.length > 80 ? body.slice(0, 79) + "…" : body);

/** ทีมงานยกเลิกข้อความที่ส่งไปแล้วได้ภายใน 24 ชม. */
export const UNSEND_SEC = 86400;
export const UNSENT_TEXT = "ยกเลิกข้อความแล้ว";
/** แจ้งเตือนที่มีตัวอย่างข้อความนั้น: เอาออกจากกล่องด้วย */
export const dropNote = (env: Env, userId: string, kind: "support" | "team_chat", at: number) =>
  env.DB.prepare("DELETE FROM notifications WHERE user_id = ? AND kind = ? AND created_at BETWEEN ? AND ?")
    .bind(userId, kind, at - 3, at + 5)
    .run();

/** ข้อความล่าสุด เก่า → ใหม่ · nameOf = ชื่อที่ฝั่งนี้เห็น (ลูกค้าเห็นแค่ "แอดมิน") */
export async function teamMessages(
  env: Env,
  userId: string,
  { after = 0, side = "customer", nameOf = (n) => n }: { after?: number; side?: TeamSender; nameOf?: (author: string | null) => string | null } = {}
): Promise<TeamMsg[]> {
  type Row = { id: string; sender: TeamSender; author_id: string | null; body: string; kind: string; created_at: number; meta: string | null };
  const cols = "id, sender, author_id, body, kind, created_at, meta";
  const view = async (rows: Row[]) => {
    const who = await names(
      env,
      "users",
      rows.map((m) => m.author_id)
    );
    return Promise.all(
      (await openChatRows(env, rows, "body")).map(async ({ author_id, ...m }) => ({
        ...m,
        meta: await openMeta(env, m.meta),
        author_name: m.sender === "team" ? nameOf(who.get(author_id ?? "") ?? null) : null,
        mine: m.sender === side,
      }))
    );
  };
  const { results } = await env.DB.prepare(
    `SELECT ${cols} FROM team_messages WHERE user_id = ? AND created_at > ? ORDER BY created_at DESC, rowid DESC LIMIT ${CHAT_SHOW}`
  )
    .bind(userId, after)
    .all<Row>();
  const older = (ids: string[]) =>
    env.DB.prepare(`SELECT ${cols} FROM team_messages WHERE user_id = ? AND created_at > ? AND id IN (SELECT value FROM json_each(?))`)
      .bind(userId, after, JSON.stringify(ids))
      .all<Row>()
      .then((r) => view(r.results));
  const list = await withReplies(await view(results.reverse()), (m) => ({ author_name: m.author_name }), older);
  return list.map(({ meta: _meta, ...m }) => m);
}

/** ส่งข้อความ · คืน first = อีกฝั่งยังไม่มีข้อความค้างอ่านมาก่อน (แจ้งเตือนครั้งเดียวต่อรอบ ไม่แจ้งทุกข้อความที่พิมพ์ติดกัน) */
export async function postTeamMessage(
  env: Env,
  userId: string,
  sender: TeamSender,
  authorId: string | null,
  body: string,
  at: number,
  opt: {
    topic?: unknown;
    closing?: boolean;
    photo?: string;
    id?: string;
    reply_to?: string | null;
    sticker?: string;
    later?: (p: Promise<unknown>) => void;
  } = {}
) {
  const before = await env.DB.prepare("SELECT last_at, last_customer_at, last_team_at, seen_customer, seen_team FROM team_threads WHERE user_id = ?")
    .bind(userId)
    .first<{ last_at: number; last_customer_at: number; last_team_at: number; seen_customer: number; seen_team: number }>();
  // เวลาเก็บเป็นวินาที: ตอบภายในวินาทีเดียวกันต้องไม่ถูกนับว่าอีกฝั่งอ่านแล้ว จึงให้เวลาในห้องเดินหน้าเสมอ
  const t = Math.max(at, (before?.last_at ?? 0) + 1);
  // photo = รหัสข้อความที่เป็นชื่อไฟล์รูปด้วย (team/{ลูกค้า}/{รหัส})
  const id = opt.photo ?? opt.id ?? newId();
  const mine = sender === "customer";
  const extra = saidMeta(opt.sticker, opt.reply_to);
  const [sealed, meta] = await Promise.all([sealChat(env, body), extra ? sealChat(env, JSON.stringify(extra)) : null]);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO team_messages (id, user_id, sender, author_id, body, created_at, kind, meta) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(
      id,
      userId,
      sender,
      authorId,
      sealed,
      t,
      opt.closing ? "system" : opt.photo ? "image" : opt.sticker ? "sticker" : "text",
      meta
    ),
    ...(opt.closing ? [] : touchCase(env, "customer", userId, mine ? "user" : "team", t, opt.topic)),
    // คนส่งถือว่าอ่านถึงตอนนี้แล้ว
    env.DB.prepare(
      mine
        ? `INSERT INTO team_threads (user_id, last_at, last_customer_at, seen_customer) VALUES (?1, ?2, ?2, ?2)
           ON CONFLICT(user_id) DO UPDATE SET last_at = ?2, last_customer_at = ?2, seen_customer = ?2`
        : `INSERT INTO team_threads (user_id, last_at, last_team_at, seen_team) VALUES (?1, ?2, ?2, ?2)
           ON CONFLICT(user_id) DO UPDATE SET last_at = ?2, last_team_at = ?2, seen_team = ?2`
    ).bind(userId, t),
  ]);
  const told = teamRoomChanged(env, teamRoom(userId), opt.closing || opt.photo ? undefined : { id, body, created_at: t, from: sender, ...extra });
  if (opt.later) opt.later(told);
  else await told;
  const waiting = before ? (mine ? before.last_customer_at > before.seen_team : before.last_team_at > before.seen_customer) : false;
  return { id, at: t, first: !waiting };
}

/** ปิดเคสของลูกค้า · by = แอดมินที่กด หรือ 'auto' · ข้อความบอกปิดนับเป็นของทีมงาน (แอปรุ่นเก่าเห็นเป็นข้อความจากแอดมิน) */
export async function closeTeamCase(env: Env, userId: string, by: string): Promise<number | null> {
  const no = await closeCase(env, "customer", userId, by);
  if (no == null) return null;
  const text = CLOSED_TEXT[by === "auto" ? "auto" : "team"];
  await postTeamMessage(env, userId, "team", null, text, now(), { closing: true });
  await notify(
    env,
    userId,
    {
      kind: "team_chat",
      title: [`ปิดเคส #${no} แล้ว`, `Case #${no} is closed`],
      body: ["ให้ดาวทีมงานได้ภายใน 7 วัน · มีเรื่องอีกพิมพ์มาได้เลย", "Rate the help within 7 days · message us any time for something new"],
      url: "/chat/team",
    },
    { push: by !== "auto" }
  );
  return no;
}

/** เปิดอ่านแล้ว: อ่านถึงข้อความล่าสุดที่เห็น · เขียนเฉพาะตอนมีของใหม่ (หน้านี้โหลดซ้ำทุกไม่กี่วินาที) */
export async function markTeamSeen(env: Env, userId: string, who: TeamSender, upTo: number) {
  const [seen, last] = who === "customer" ? ["seen_customer", "last_team_at"] : ["seen_team", "last_customer_at"];
  const r = await env.DB.prepare(`UPDATE team_threads SET ${seen} = ?1 WHERE user_id = ?2 AND ${seen} < ?1 AND ${last} > ${seen}`).bind(upTo, userId).run();
  if (r.meta.changes) await roomSeen(env, teamRoom(userId), who);
}

/** จำนวนข้อความจากทีมงานที่ลูกค้ายังไม่อ่าน · ปกติ (ไม่มีของใหม่) อ่านแถวเดียว */
export async function teamUnreadForCustomer(env: Env, userId: string): Promise<number> {
  const th = await env.DB.prepare("SELECT last_team_at, seen_customer FROM team_threads WHERE user_id = ?")
    .bind(userId)
    .first<{ last_team_at: number; seen_customer: number }>();
  if (!th || th.last_team_at <= th.seen_customer) return 0;
  const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM team_messages WHERE user_id = ? AND created_at > ? AND sender = 'team'")
    .bind(userId, th.seen_customer)
    .first<{ n: number }>();
  return r?.n ?? 0;
}

/** แถว "ทีมงานกินแถวนี้" ในรายการแชทของลูกค้า · ไม่เคยคุย = last null */
export async function teamPeek(env: Env, userId: string) {
  const [unread, th, last] = await Promise.all([
    teamUnreadForCustomer(env, userId),
    env.DB.prepare("SELECT seen_team FROM team_threads WHERE user_id = ?").bind(userId).first<{ seen_team: number }>(),
    env.DB.prepare(
      "SELECT body, sender, created_at FROM team_messages WHERE user_id = ?1 AND created_at > COALESCE((SELECT cleared_customer FROM team_threads WHERE user_id = ?1), 0) ORDER BY created_at DESC, rowid DESC LIMIT 1"
    )
      .bind(userId)
      .first<{ body: string; sender: TeamSender; created_at: number }>(),
  ]);
  return {
    unread,
    last: last
      ? {
          body: teamPreview(await openChat(env, last.body)),
          mine: last.sender === "customer",
          read: last.sender === "customer" && (th?.seen_team ?? 0) >= last.created_at,
          at: last.created_at,
        }
      : null,
  };
}

/** กล่องของแอดมิน: ยังไม่อ่านขึ้นก่อน */
export async function teamThreads(env: Env) {
  const { results } = await env.DB.prepare(
    `SELECT th.user_id, th.last_at, (th.last_customer_at > th.seen_team) AS waiting,
       (SELECT body FROM team_messages m WHERE m.user_id = th.user_id ORDER BY m.created_at DESC, m.rowid DESC LIMIT 1) AS last_body,
       (SELECT sender FROM team_messages m WHERE m.user_id = th.user_id ORDER BY m.created_at DESC, m.rowid DESC LIMIT 1) = 'team' AS last_mine,
       th.seen_customer >= th.last_at AS last_read,
       (SELECT COUNT(*) FROM team_messages m WHERE m.user_id = th.user_id AND m.created_at > th.seen_team AND m.sender = 'customer') AS unread,
       ${caseCols("customer", "th.user_id")}
     FROM team_threads th WHERE th.last_at > th.cleared_team
     ORDER BY waiting DESC, th.last_at DESC LIMIT 200`
  ).all<{
    user_id: string;
    last_at: number;
    waiting: number;
    last_body: string | null;
    last_mine: number;
    last_read: number;
    unread: number;
    case_topic: string | null;
  }>();
  const who = await names(
    env,
    "users",
    results.map((r) => r.user_id)
  );
  return (await openChatRows(env, results, "last_body")).map(({ waiting: _w, last_body, ...r }) => ({
    ...inboxCase("customer", { ...r, user_name: who.get(r.user_id) ?? "" }),
    last_body: last_body ? teamPreview(last_body) : null,
  }));
}

/** จำนวนลูกค้าที่ทักมาแล้วทีมงานยังไม่อ่าน (รวมในตัวเลขบนเมนูซัพพอร์ตของแอดมิน) */
export async function teamUnreadForAdmins(env: Env): Promise<number> {
  const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM team_threads WHERE last_customer_at > seen_team").first<{ n: number }>();
  return r?.n ?? 0;
}

/** ลบข้อความเกิน 90 วัน และห้องที่ไม่เหลือข้อความ (cron รายวัน) */
export const teamCleanupStatements = (env: Pick<Env, "DB">, t: number) => [
  env.DB.prepare("DELETE FROM team_messages WHERE created_at < ?").bind(t - TEAM_CHAT_KEEP_SEC),
  env.DB.prepare("DELETE FROM team_threads WHERE last_at < ?").bind(t - TEAM_CHAT_KEEP_SEC),
];

/** ลบบัญชีลูกค้า: ลบแชททั้งห้อง */
export const deleteTeamChatStatements = (db: D1Database, userId: string) => [
  db.prepare("DELETE FROM team_messages WHERE user_id = ?").bind(userId),
  db.prepare("DELETE FROM team_threads WHERE user_id = ?").bind(userId),
  db.prepare("DELETE FROM support_cases WHERE side = 'customer' AND ref_id = ?").bind(userId),
];
