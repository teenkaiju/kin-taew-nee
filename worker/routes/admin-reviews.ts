/** แอดมินดูแลรีวิวของทุกร้าน: ค้นหา ตอบในนามทีมงาน ซ่อน (POST /reviews/:id/hide ใน safety.ts) ลบ และกติกา */
import { Hono } from "hono";
import type { AppEnv, Env } from "../types.ts";
import { now, requireAdmin, requireUser } from "../services/auth.ts";
import { notify } from "../services/notify.ts";
import { AUTO_HIDDEN, REVIEW_RULES, reviewRules, saveReviewRule } from "../services/review-rules.ts";
import { parseReviewTags } from "../../shared/review-tags.ts";
import { maskBadWords } from "../../shared/clean-words.ts";
import { shortName } from "./engage.ts";

const rv = new Hono<AppEnv>();
rv.use("/reviews", requireUser, requireAdmin);
rv.use("/reviews/*", requireUser, requireAdmin);
rv.use("/review-rules", requireUser, requireAdmin);

const PAGE = 30;
const REPORT = "(SELECT c.reason FROM chat_reports c WHERE c.kind = 'review' AND c.order_id = r.order_id AND c.status = 'open' ORDER BY c.created_at LIMIT 1)";
const SHOW: Record<string, string> = {
  all: "r.hidden_at IS NULL",
  reported: `${REPORT} IS NOT NULL AND r.deleted_at IS NULL`,
  low: "r.rating <= 2 AND r.hidden_at IS NULL",
  silent: "r.reply IS NULL AND r.team_reply IS NULL AND r.hidden_at IS NULL",
  hidden: "r.hidden_at IS NOT NULL AND r.deleted_at IS NULL",
};

type Filter = { show?: string; q?: string; shop?: string; before?: number };

export async function listReviews(env: Env, f: Filter) {
  // ใช้ instr ไม่ใช้ LIKE: D1 จำกัดคำค้นของ LIKE ไว้ 50 ไบต์ (ไทยราว 16 ตัว)
  const find = (f.q ?? "").trim().slice(0, 60).toLowerCase();
  const { results } = await env.DB.prepare(
    `SELECT r.order_id AS id, r.shop_id, s.name AS shop_name, u.name, u.nickname, r.rating, r.body, r.tags, r.reply, r.team_reply, r.created_at, r.hidden_at, r.hidden_note, ${REPORT} AS report
     FROM reviews r JOIN shops s ON s.id = r.shop_id JOIN users u ON u.id = r.customer_id
     WHERE s.demo_only = 0 AND ${SHOW[f.show ?? "all"] ?? SHOW.all} AND (?1 = '' OR r.shop_id = ?1) AND r.created_at < ?2
       AND (?3 = '' OR instr(lower(s.name), ?3) > 0 OR instr(lower(r.body), ?3) > 0 OR instr(lower(u.name), ?3) > 0 OR instr(lower(u.nickname), ?3) > 0)
     ORDER BY r.created_at DESC LIMIT ${PAGE + 1}`
  )
    .bind(f.shop ?? "", f.before || 9e9, find)
    .all<Record<string, unknown> & { name: string; nickname: string | null; tags: string | null; created_at: number }>();
  return {
    reviews: results.slice(0, PAGE).map(({ name, nickname, tags, ...r }) => ({ ...r, tags: parseReviewTags(tags), name: nickname?.trim() || shortName(name) })),
    more: results.length > PAGE,
  };
}

export async function reviewSummary(env: Env, t = now()) {
  const w = 7 * 86400;
  return env.DB.prepare(
    `SELECT COUNT(*) AS total, ROUND(AVG(r.rating), 1) AS avg,
       SUM(r.created_at >= ?1) AS week, SUM(r.created_at >= ?2 AND r.created_at < ?1) AS week_before,
       SUM(r.created_at >= ?1 AND (r.reply IS NOT NULL OR r.team_reply IS NOT NULL)) AS answered,
       (SELECT COUNT(DISTINCT c.order_id) FROM chat_reports c JOIN shops z ON z.id = c.shop_id WHERE c.kind = 'review' AND c.status = 'open' AND z.demo_only = 0) AS reported,
       (SELECT COUNT(*) FROM reviews h JOIN shops z ON z.id = h.shop_id WHERE h.hidden_at IS NOT NULL AND h.deleted_at IS NULL AND z.demo_only = 0) AS hidden
     FROM reviews r JOIN shops s ON s.id = r.shop_id WHERE s.demo_only = 0 AND r.hidden_at IS NULL`
  )
    .bind(t - w, t - 2 * w)
    .first<Record<string, number | null>>();
}

rv.get("/reviews", async (c) => {
  const f: Filter = { show: c.req.query("show"), q: c.req.query("q"), shop: c.req.query("shop"), before: Number(c.req.query("before")) || undefined };
  const [list, summary, rules] = await Promise.all([listReviews(c.env, f), f.before ? null : reviewSummary(c.env), f.before ? null : reviewRules(c.env)]);
  return c.json({ ...list, summary, rules });
});

const reviewOf = (env: Env, id: string) =>
  env.DB.prepare(
    "SELECT r.order_id, r.shop_id, r.customer_id, r.rating, r.hidden_at, s.name AS shop_name, s.owner_id FROM reviews r JOIN shops s ON s.id = r.shop_id WHERE r.order_id = ? AND r.deleted_at IS NULL"
  )
    .bind(id)
    .first<{ order_id: string; shop_id: string; customer_id: string; rating: number; hidden_at: number | null; shop_name: string; owner_id: string }>();

/** ตอบในนาม "ทีมงานกินแถวนี้" · ว่าง = เอาคำตอบออก */
rv.post("/reviews/:id/reply", async (c) => {
  const b = await c.req.json<{ reply?: unknown }>().catch(() => ({}) as { reply?: unknown });
  const reply = typeof b.reply === "string" ? maskBadWords(b.reply.trim().slice(0, 300)) : "";
  const r = await reviewOf(c.env, c.req.param("id"));
  if (!r) return c.json({ error: "ไม่พบรีวิวนี้" }, 404);
  await c.env.DB.prepare("UPDATE reviews SET team_reply = ? WHERE order_id = ?")
    .bind(reply || null, r.order_id)
    .run();
  c.set("audit", { kind: "review", target_type: "order", target_id: r.order_id, detail: reply ? "ตอบรีวิวในนามทีมงาน" : "ลบคำตอบของทีมงาน" });
  if (reply)
    c.executionCtx.waitUntil(
      notify(c.env, r.customer_id, {
        kind: "review_reply",
        title: ["ทีมงานตอบรีวิวของคุณ", "Our team replied to your review"],
        body: [reply.slice(0, 80), reply.slice(0, 80)],
        url: "/account/reviews",
      })
    );
  return c.json({ ok: true });
});

/** หน้าพิจารณา: รีวิวนี้ ใครแจ้งว่าอะไร และคนเขียนเคยโดนซ่อนหรือลบกี่ครั้ง */
rv.get("/reviews/:id", async (c) => {
  const id = c.req.param("id");
  const [r, reports, past] = await Promise.all([
    c.env.DB.prepare(
      `SELECT r.order_id AS id, r.shop_id, s.name AS shop_name, r.customer_id, u.name, u.nickname, u.suspended_at IS NOT NULL AS suspended, r.rating, r.body, r.tags, r.reply, r.team_reply,
         r.created_at, r.edited_at, r.hidden_at, r.hidden_note, o.code
       FROM reviews r JOIN shops s ON s.id = r.shop_id JOIN users u ON u.id = r.customer_id JOIN orders o ON o.id = r.order_id WHERE r.order_id = ? AND r.deleted_at IS NULL`
    )
      .bind(id)
      .first<Record<string, unknown> & { name: string; nickname: string | null; tags: string | null; hidden_note: string | null }>(),
    c.env.DB.prepare(
      `SELECT c.reason, c.message_id AS part, c.created_at, c.reporter_id = s.owner_id AS by_shop FROM chat_reports c JOIN shops s ON s.id = c.shop_id
       WHERE c.kind = 'review' AND c.order_id = ? AND c.status = 'open' ORDER BY c.created_at LIMIT 20`
    )
      .bind(id)
      .all(),
    c.env.DB.prepare(
      `SELECT COUNT(*) AS reviews, COALESCE(SUM(hidden_at IS NOT NULL OR deleted_at IS NOT NULL), 0) AS removed FROM reviews
       WHERE order_id != ?1 AND customer_id = (SELECT customer_id FROM reviews WHERE order_id = ?1)`
    )
      .bind(id)
      .first<{ reviews: number; removed: number }>(),
  ]);
  if (!r) return c.json({ error: "ไม่พบรีวิวนี้" }, 404);
  const { name, nickname, tags, ...rest } = r;
  return c.json({
    review: { ...rest, name: nickname?.trim() || shortName(name), tags: parseReviewTags(tags), auto_hidden: r.hidden_note === AUTO_HIDDEN },
    reports: reports.results,
    past,
  });
});

/** ผลพิจารณา: keep = แสดงต่อ · hide = ซ่อน (จดเหตุผลได้) · warn = ส่งคำเตือนถึงคนเขียน · ปิดเรื่องที่แจ้งไว้ทุกอันของรีวิวนี้ (ลบใช้ /delete) */
rv.post("/reviews/:id/decide", async (c) => {
  const b = await c.req.json<{ action?: unknown; note?: unknown; warn?: unknown }>().catch(() => ({}) as { action?: unknown; note?: unknown; warn?: unknown });
  if (b.action !== "keep" && b.action !== "hide") return c.json({ error: "เลือกผลพิจารณา" }, 400);
  const hide = b.action === "hide";
  const note = typeof b.note === "string" ? b.note.replace(/\s+/g, " ").trim().slice(0, 200) : "";
  const r = await reviewOf(c.env, c.req.param("id"));
  if (!r) return c.json({ error: "ไม่พบรีวิวนี้" }, 404);
  const t = now();
  const moved = await c.env.DB.prepare(
    `UPDATE reviews SET hidden_at = ?, hidden_note = ? WHERE order_id = ? AND deleted_at IS NULL AND hidden_at IS ${hide ? "NULL" : "NOT NULL"} RETURNING rating`
  )
    .bind(hide ? t : null, hide ? note || "ทีมงานตรวจแล้ว" : null, r.order_id)
    .first<{ rating: number }>();
  const sign = hide ? -1 : 1;
  await c.env.DB.batch([
    // ดาวขยับเฉพาะตอนสถานะเปลี่ยนจริง
    ...(moved
      ? [
          c.env.DB.prepare("UPDATE shops SET rating_sum = MAX(0, rating_sum + ?), rating_count = MAX(0, rating_count + ?) WHERE id = ?").bind(
            sign * moved.rating,
            sign,
            r.shop_id
          ),
        ]
      : hide
        ? [c.env.DB.prepare("UPDATE reviews SET hidden_note = ? WHERE order_id = ?").bind(note || "ทีมงานตรวจแล้ว", r.order_id)]
        : []),
    c.env.DB.prepare(
      "UPDATE chat_reports SET status = 'closed', admin_note = ?, resolved_at = ? WHERE kind = 'review' AND order_id = ? AND status = 'open'"
    ).bind(`${hide ? "ซ่อนรีวิว" : "ไม่ผิดกติกา รีวิวอยู่ต่อ"}${note ? `: ${note}` : ""}`, t, r.order_id),
  ]);
  const warn = hide && b.warn === true;
  c.set("audit", {
    kind: "review",
    target_type: "order",
    target_id: r.order_id,
    detail: `${hide ? "ซ่อนรีวิว" : "ให้รีวิวอยู่ต่อ"}ร้าน ${r.shop_name}${note ? `: ${note}` : ""}${warn ? " และเตือนคนเขียน" : ""}`,
  });
  if (warn)
    c.executionCtx.waitUntil(
      notify(c.env, r.customer_id, {
        kind: "review_removed",
        title: [`รีวิวร้าน ${r.shop_name} ถูกซ่อน`, `Your review of ${r.shop_name} was hidden`],
        body: ["รีวิวมีข้อความที่ไม่เหมาะสม ครั้งต่อไปช่วยใช้คำสุภาพ", "It contains inappropriate content. Please keep reviews polite next time."],
        url: "/account/reviews",
      })
    );
  return c.json({ ok: true });
});

/** ลบถาวร: ล้างข้อความ ไม่นับดาว ไม่มีใครเห็น · ลูกค้ารีวิวออเดอร์เดิมซ้ำไม่ได้ · ต้องมีเหตุผล (ลูกค้าเห็น) */
rv.post("/reviews/:id/delete", async (c) => {
  const b = await c.req.json<{ note?: unknown }>().catch(() => ({}) as { note?: unknown });
  const note = typeof b.note === "string" ? b.note.replace(/\s+/g, " ").trim().slice(0, 200) : "";
  if (note.length < 3) return c.json({ error: "ใส่เหตุผลที่ลบ ลูกค้าจะเห็นข้อความนี้" }, 400);
  const r = await reviewOf(c.env, c.req.param("id"));
  if (!r) return c.json({ error: "ไม่พบรีวิวนี้" }, 404);
  const t = now();
  const del = await c.env.DB.prepare(
    "UPDATE reviews SET body = '', tags = NULL, reply = NULL, team_reply = NULL, hidden_at = COALESCE(hidden_at, ?1), hidden_note = ?2, deleted_at = ?1 WHERE order_id = ?3 AND deleted_at IS NULL"
  )
    .bind(t, note, r.order_id)
    .run();
  if (!del.meta.changes) return c.json({ error: "ไม่พบรีวิวนี้" }, 404);
  await c.env.DB.batch([
    // ซ่อนอยู่แล้ว = หักดาวไปแล้วตอนซ่อน
    c.env.DB.prepare("UPDATE shops SET rating_sum = MAX(0, rating_sum - ?), rating_count = MAX(0, rating_count - ?) WHERE id = ?").bind(
      r.hidden_at ? 0 : r.rating,
      r.hidden_at ? 0 : 1,
      r.shop_id
    ),
    c.env.DB.prepare(
      "UPDATE chat_reports SET status = 'closed', admin_note = ?, resolved_at = ? WHERE kind = 'review' AND order_id = ? AND status = 'open'"
    ).bind(`ลบรีวิว: ${note}`, t, r.order_id),
  ]);
  c.set("audit", { kind: "review", target_type: "order", target_id: r.order_id, detail: `ลบรีวิวร้าน ${r.shop_name}: ${note}` });
  c.executionCtx.waitUntil(
    notify(c.env, r.customer_id, {
      kind: "review_removed",
      title: [`รีวิวร้าน ${r.shop_name} ถูกลบ`, `Your review of ${r.shop_name} was removed`],
      body: [note, note],
      url: "/account/reviews",
    })
  );
  return c.json({ ok: true });
});

/** คนแจ้งมาแต่รีวิวไม่ผิด: ปิดเรื่องแจ้ง รีวิวอยู่ต่อ */
rv.post("/reviews/:id/keep", async (c) => {
  const id = c.req.param("id");
  const r = await c.env.DB.prepare(
    "UPDATE chat_reports SET status = 'closed', admin_note = 'รีวิวไม่ผิดกติกา', resolved_at = ? WHERE kind = 'review' AND order_id = ? AND status = 'open'"
  )
    .bind(now(), id)
    .run();
  if (!r.meta.changes) return c.json({ error: "เรื่องนี้ปิดไปแล้ว" }, 409);
  c.set("audit", { kind: "review", target_type: "order", target_id: id, detail: "ปิดเรื่องแจ้งรีวิว รีวิวไม่ผิดกติกา" });
  return c.json({ ok: true });
});

rv.put("/review-rules", async (c) => {
  const b = await c.req.json<{ key?: unknown; on?: unknown }>().catch(() => ({}) as { key?: unknown; on?: unknown });
  const key = REVIEW_RULES.find((k) => k === b.key);
  if (!key || typeof b.on !== "boolean") return c.json({ error: "ตั้งค่าไม่ถูกต้อง" }, 400);
  await saveReviewRule(c.env, key, b.on);
  const NAME = { auto_hide: "ซ่อนรีวิวที่มีคำหยาบ", low_alert: "แจ้งร้านเมื่อได้ 1 ถึง 2 ดาว", shop_reply: "ให้ร้านตอบรีวิวเอง", report_alert: "แจ้งแอดมินเมื่อมีคนแจ้งรีวิว" };
  c.set("audit", { kind: "review", detail: `${b.on ? "เปิด" : "ปิด"}: ${NAME[key]}` });
  return c.json({ rules: await reviewRules(c.env) });
});

export default rv;
