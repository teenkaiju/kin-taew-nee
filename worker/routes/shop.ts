import { Hono } from "hono";
import type { AppEnv, Order, Shop } from "../types.ts";
import { newId, now, requireUser } from "../lib/auth.ts";
import { parseDeliveryConfig } from "../lib/fee.ts";
import { normalizePromptPayId } from "../lib/promptpay.ts";
import { deliverySummary } from "../lib/shops.ts";
import { NEXT_STATUS, orderView, refreshExpiry } from "../lib/orders.ts";

const shop = new Hono<AppEnv>();
shop.use("*", requireUser);

async function myShop(c: any): Promise<Shop | null> {
  return c.env.DB.prepare("SELECT * FROM shops WHERE owner_id = ? ORDER BY created_at LIMIT 1").bind(c.var.user.id).first();
}

function shopView(s: Shop) {
  return { ...s, delivery_config: parseDeliveryConfig(s.delivery_config), delivery_summary: deliverySummary(s.delivery_config) };
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const coord = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

shop.get("/", async (c) => {
  const s = await myShop(c);
  return c.json({ shop: s ? shopView(s) : null });
});

// สมัครร้าน → รอแอดมินอนุมัติ
shop.post("/", async (c) => {
  if (await myShop(c)) return c.json({ error: "บัญชีนี้มีร้านแล้ว" }, 409);
  const b = await c.req.json<Record<string, unknown>>();
  const name = str(b.name, 80);
  const promptpayId = str(b.promptpay_id, 20);
  const promptpayName = str(b.promptpay_name, 80);
  if (!name) return c.json({ error: "กรุณาใส่ชื่อร้าน" }, 400);
  if (!normalizePromptPayId(promptpayId)) return c.json({ error: "เบอร์หรือเลขพร้อมเพย์ไม่ถูกต้อง" }, 400);
  if (!promptpayName) return c.json({ error: "กรุณาใส่ชื่อบัญชีพร้อมเพย์" }, 400);
  const id = newId();
  await c.env.DB.prepare(
    `INSERT INTO shops (id, owner_id, name, description, phone, lat, lng, promptpay_id, promptpay_name, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(id, c.var.user!.id, name, str(b.description, 300), str(b.phone, 20), coord(b.lat), coord(b.lng), promptpayId, promptpayName, now())
    .run();
  return c.json({ id });
});

// แก้ข้อมูลร้าน / เปิดปิด / วิธีรับ / ค่าส่ง
shop.patch("/", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const b = await c.req.json<Record<string, unknown>>();
  const sets: string[] = [];
  const vals: unknown[] = [];
  const set = (col: string, v: unknown) => {
    sets.push(`${col} = ?`);
    vals.push(v);
  };
  if ("name" in b && str(b.name, 80)) set("name", str(b.name, 80));
  if ("description" in b) set("description", str(b.description, 300));
  if ("phone" in b) set("phone", str(b.phone, 20));
  if ("lat" in b || "lng" in b) {
    set("lat", coord(b.lat));
    set("lng", coord(b.lng));
  }
  if ("promptpay_id" in b) {
    if (!normalizePromptPayId(str(b.promptpay_id, 20))) return c.json({ error: "เบอร์หรือเลขพร้อมเพย์ไม่ถูกต้อง" }, 400);
    set("promptpay_id", str(b.promptpay_id, 20));
  }
  if ("promptpay_name" in b && str(b.promptpay_name, 80)) set("promptpay_name", str(b.promptpay_name, 80));
  if ("is_open" in b) {
    if (b.is_open && s.status !== "approved") return c.json({ error: "ร้านยังไม่ได้รับการอนุมัติ" }, 409);
    set("is_open", b.is_open ? 1 : 0);
  }
  for (const k of ["accept_pickup", "accept_delivery", "accept_dinein"]) if (k in b) set(k, b[k] ? 1 : 0);
  if ("prep_minutes" in b) set("prep_minutes", Math.min(120, Math.max(1, Math.round(Number(b.prep_minutes) || 15))));
  if ("delivery_config" in b) set("delivery_config", JSON.stringify(parseDeliveryConfig(JSON.stringify(b.delivery_config))));
  if (!sets.length) return c.json({ shop: shopView(s) });
  await c.env.DB.prepare(`UPDATE shops SET ${sets.join(", ")} WHERE id = ?`).bind(...vals, s.id).run();
  return c.json({ shop: shopView((await myShop(c))!) });
});

// ---------- เมนู ----------
shop.get("/menu", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const [cats, items] = await Promise.all([
    c.env.DB.prepare("SELECT id, name, sort FROM menu_categories WHERE shop_id = ? ORDER BY sort, name").bind(s.id).all(),
    c.env.DB.prepare("SELECT * FROM menu_items WHERE shop_id = ? AND deleted_at IS NULL ORDER BY sort, name").bind(s.id).all(),
  ]);
  return c.json({ categories: cats.results, items: items.results });
});

shop.post("/menu/categories", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const name = str((await c.req.json<Record<string, unknown>>()).name, 40);
  if (!name) return c.json({ error: "กรุณาใส่ชื่อหมวด" }, 400);
  const id = newId();
  await c.env.DB.prepare("INSERT INTO menu_categories (id, shop_id, name, sort) VALUES (?, ?, ?, ?)").bind(id, s.id, name, now()).run();
  return c.json({ id });
});

shop.post("/menu/items", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const b = await c.req.json<Record<string, unknown>>();
  const name = str(b.name, 80);
  const price = Math.round(Number(b.price));
  if (!name) return c.json({ error: "กรุณาใส่ชื่อเมนู" }, 400);
  if (!Number.isInteger(price) || price <= 0) return c.json({ error: "ราคาไม่ถูกต้อง" }, 400);
  const id = newId();
  await c.env.DB.prepare(
    "INSERT INTO menu_items (id, shop_id, category_id, name, description, price, sort) VALUES (?, ?, ?, ?, ?, ?, ?)"
  )
    .bind(id, s.id, str(b.category_id, 40) || null, name, str(b.description, 200), price, now())
    .run();
  return c.json({ id });
});

shop.patch("/menu/items/:id", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const b = await c.req.json<Record<string, unknown>>();
  const sets: string[] = [];
  const vals: unknown[] = [];
  if ("name" in b && str(b.name, 80)) sets.push("name = ?"), vals.push(str(b.name, 80));
  if ("price" in b) {
    const p = Math.round(Number(b.price));
    if (!Number.isInteger(p) || p <= 0) return c.json({ error: "ราคาไม่ถูกต้อง" }, 400);
    sets.push("price = ?"), vals.push(p);
  }
  if ("available" in b) sets.push("available = ?"), vals.push(b.available ? 1 : 0);
  if ("category_id" in b) sets.push("category_id = ?"), vals.push(str(b.category_id, 40) || null);
  if ("deleted" in b && b.deleted) sets.push("deleted_at = ?"), vals.push(now());
  if (!sets.length) return c.json({ ok: true });
  const r = await c.env.DB.prepare(`UPDATE menu_items SET ${sets.join(", ")} WHERE id = ? AND shop_id = ?`)
    .bind(...vals, c.req.param("id"), s.id)
    .run();
  if (!r.meta.changes) return c.json({ error: "ไม่พบเมนู" }, 404);
  return c.json({ ok: true });
});

// ---------- ออเดอร์ของร้าน ----------
shop.get("/orders", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const { results } = await c.env.DB.prepare(
    `SELECT o.*, u.name AS customer_name FROM orders o JOIN users u ON u.id = o.customer_id
     WHERE o.shop_id = ? AND (o.status IN ('slip_review','preparing','ready','delivering','delivered','served')
       OR (o.status IN ('completed','rejected') AND o.updated_at > ?))
     ORDER BY o.created_at`
  )
    .bind(s.id, now() - 6 * 3600)
    .all<Order & { customer_name: string }>();
  const ids = results.map((o) => o.id);
  const items = ids.length
    ? (
        await c.env.DB.prepare(
          `SELECT order_id, name, qty FROM order_items WHERE order_id IN (${ids.map(() => "?").join(",")})`
        )
          .bind(...ids)
          .all<{ order_id: string; name: string; qty: number }>()
      ).results
    : [];
  const today = new Date(Date.now() + 7 * 3600 * 1000);
  today.setUTCHours(0, 0, 0, 0);
  const stats = await c.env.DB.prepare(
    `SELECT
       SUM(CASE WHEN created_at >= ? AND status NOT IN ('cancelled','pending_payment','awaiting_slip') THEN 1 ELSE 0 END) AS today,
       SUM(CASE WHEN status = 'completed' AND created_at >= ? THEN 1 ELSE 0 END) AS month_completed
     FROM orders WHERE shop_id = ?`
  )
    .bind(today.getTime() / 1000 - 7 * 3600, monthStart(), s.id)
    .first<{ today: number; month_completed: number }>();
  return c.json({
    orders: results.map((o) => ({
      ...orderView(o),
      customer_name: o.customer_name,
      items: items.filter((i) => i.order_id === o.id).map(({ name, qty }) => ({ name, qty })),
    })),
    stats: { today: stats?.today ?? 0, month_completed: stats?.month_completed ?? 0 },
  });
});

function monthStart(): number {
  const bkk = new Date(Date.now() + 7 * 3600 * 1000);
  return Date.UTC(bkk.getUTCFullYear(), bkk.getUTCMonth(), 1) / 1000 - 7 * 3600;
}

async function shopOrder(c: any): Promise<{ s: Shop; o: Order } | null> {
  const s = await myShop(c);
  if (!s) return null;
  const o = await c.env.DB.prepare("SELECT * FROM orders WHERE id = ? AND shop_id = ?").bind(c.req.param("id"), s.id).first();
  return o ? { s, o: await refreshExpiry(c.env, o) } : null;
}

shop.post("/orders/:id/confirm-payment", async (c) => {
  const f = await shopOrder(c);
  if (!f) return c.json({ error: "ไม่พบออเดอร์" }, 404);
  if (f.o.status !== "slip_review") return c.json({ error: "ออเดอร์นี้ไม่ได้รอตรวจสลิป" }, 409);
  const t = now();
  await c.env.DB.prepare("UPDATE orders SET status = 'preparing', paid_at = ?, updated_at = ? WHERE id = ?").bind(t, t, f.o.id).run();
  return c.json({ ok: true });
});

shop.post("/orders/:id/advance", async (c) => {
  const f = await shopOrder(c);
  if (!f) return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const next = NEXT_STATUS[f.o.method][f.o.status];
  if (!next) return c.json({ error: "ไปขั้นต่อไปไม่ได้" }, 409);
  await c.env.DB.prepare("UPDATE orders SET status = ?, updated_at = ? WHERE id = ? AND status = ?")
    .bind(next, now(), f.o.id, f.o.status)
    .run();
  return c.json({ ok: true, status: next });
});

shop.post("/orders/:id/reject", async (c) => {
  const f = await shopOrder(c);
  if (!f) return c.json({ error: "ไม่พบออเดอร์" }, 404);
  if (!["slip_review", "preparing"].includes(f.o.status)) return c.json({ error: "ปฏิเสธออเดอร์นี้ไม่ได้แล้ว" }, 409);
  const reason = str(((await c.req.json<Record<string, unknown>>().catch(() => ({}))) as Record<string, unknown>).reason, 120) || "ร้านปฏิเสธออเดอร์";
  const t = now();
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE orders SET status = 'rejected', reject_reason = ?, updated_at = ? WHERE id = ?").bind(reason, t, f.o.id),
    // ลูกค้าโอนมาแล้ว → เปิดเรื่องคืนเงิน (ร้านโอนคืนเอง)
    c.env.DB.prepare(
      "INSERT OR IGNORE INTO refunds (id, order_id, amount, reason, deadline_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).bind(newId(), f.o.id, f.o.total, reason, t + 24 * 3600, t, t),
  ]);
  return c.json({ ok: true });
});

export default shop;
