/** กล่องแจ้งเตือนของร้าน (/api/shop/inbox): สิ่งที่ต้องทำ · รายการแยกหมวด · สวิตช์เด้งรายหมวด */
import { Hono } from "hono";
import type { AppEnv } from "../types.ts";
import { inboxSql } from "../../shared/inbox.ts";
import { SHOP_INBOX_DAYS, SHOP_NOTE_CATEGORIES, STAFF_NOTE_CATEGORIES, noteThread, parseShopPrefs, shopNoteCategory } from "../../shared/shop-notes.ts";
import { openChatRows } from "../lib/chat-crypt.ts";
import { now } from "../services/auth.ts";

export const shopInbox = new Hono<AppEnv>();

type Row = {
  id: string;
  kind: string;
  title: string;
  body: string;
  title_en: string;
  body_en: string;
  url: string;
  created_at: number;
  read_at: number | null;
};

shopInbox.get("/inbox", async (c) => {
  const ctx = c.var.staff;
  if (!ctx || c.var.help) return c.json({ error: "ไม่มีสิทธิ์" }, 403);
  const en = c.req.query("lang") === "en";
  const owner = ctx.role === "owner";
  const t = now();
  const [{ results: sealed }, todo] = await Promise.all([
    c.env.DB.prepare(
      `SELECT id, kind, title, body, title_en, body_en, url, created_at, read_at FROM notifications
       WHERE user_id = ? AND created_at > ?${inboxSql("shop")} ORDER BY created_at DESC LIMIT 100`
    )
      .bind(c.var.user!.id, t - SHOP_INBOX_DAYS * 86400)
      .all<Row>(),
    ctx.role === "delivery"
      ? null
      : c.env.DB.prepare(
          `SELECT (SELECT COUNT(*) FROM orders WHERE shop_id = ?1 AND status = 'slip_review') AS orders,
             (SELECT COUNT(*) FROM refunds r JOIN orders o ON o.id = r.order_id WHERE o.shop_id = ?1 AND r.status = 'awaiting_transfer') AS refunds,
             (SELECT COUNT(*) FROM order_problems WHERE shop_id = ?1 AND status = 'open' AND shop_replied_at IS NULL) AS problems,
             (SELECT fee_overdue FROM shops WHERE id = ?1) AS fee`
        )
          .bind(ctx.shopId)
          .first<{ orders: number; refunds: number; problems: number; fee: number | null }>(),
  ]);
  const allowed = ctx.role === "owner" ? null : STAFF_NOTE_CATEGORIES[ctx.role];
  const rows = (await openChatRows(c.env, sealed, "body", "body_en")).filter((r) => !allowed || allowed.includes(shopNoteCategory(r.kind)));
  const say = (th: string, eng: string) => (en ? eng : th);
  const duties = [
    todo?.orders
      ? { kind: "orders", title: say(`ออเดอร์รอรับ ${todo.orders}`, `${todo.orders} orders to accept`), action: say("ไปรับ", "Open"), url: "/shop" }
      : null,
    owner && todo?.refunds
      ? { kind: "refunds", title: say(`ต้องโอนเงินคืน ${todo.refunds}`, `${todo.refunds} refunds to send`), action: say("โอนคืน", "Refund"), url: "/shop/refunds" }
      : null,
    owner && todo?.problems
      ? {
          kind: "problems",
          title: say(`ลูกค้ารอคำตอบ ${todo.problems}`, `${todo.problems} problems to answer`),
          action: say("ตอบ", "Reply"),
          url: "/shop/problems",
        }
      : null,
    owner && todo?.fee ? { kind: "fee", title: say("ค่าบริการเลยกำหนด", "Service fee overdue"), action: say("ดูยอด", "View"), url: "/shop/tokens" } : null,
  ].filter((x) => x !== null);
  return c.json({
    todo: duties,
    notes: rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      category: shopNoteCategory(r.kind),
      thread: noteThread(r),
      title: en && r.title_en ? r.title_en : r.title,
      body: en && r.body_en ? r.body_en : r.body,
      // หน้าคืนเงินเป็นของเจ้าของ พนักงานกดแล้วไปหน้าออเดอร์
      url: !owner && r.url === "/shop/refunds" ? "/shop" : r.url,
      created_at: r.created_at,
      read: r.read_at != null,
    })),
    categories: allowed ?? SHOP_NOTE_CATEGORIES,
    prefs: parseShopPrefs(c.var.user!.notify_prefs),
    days: SHOP_INBOX_DAYS,
  });
});

shopInbox.put("/inbox/prefs", async (c) => {
  if (!c.var.staff || c.var.help) return c.json({ error: "ไม่มีสิทธิ์" }, 403);
  const b = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>);
  const prefs = parseShopPrefs(c.var.user!.notify_prefs);
  for (const k of SHOP_NOTE_CATEGORIES) if (k !== "order" && typeof b[k] === "boolean") prefs[k] = b[k] as boolean;
  // เก็บรวมกับสวิตช์ฝั่งลูกค้า แก้เฉพาะช่อง shop
  await c.env.DB.prepare(
    "UPDATE users SET notify_prefs = json_set(CASE WHEN json_valid(notify_prefs) THEN notify_prefs ELSE '{}' END, '$.shop', json(?)) WHERE id = ?"
  )
    .bind(JSON.stringify(prefs), c.var.user!.id)
    .run();
  return c.json({ prefs });
});
