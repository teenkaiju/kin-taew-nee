import { Hono, type Context } from "hono";
import type { AppEnv } from "../types.ts";
import { newId, now } from "../services/auth.ts";
import { rateLimit } from "../services/ratelimit.ts";
import { parseConfig, parseSchedule, type BogoConfig, type ComboConfig, type ItemConfig, type PromoKind } from "../../shared/promo.ts";
import { comboable, rowToPromo, shopPromos, type PromoRow } from "../services/promos.ts";
import { parseOptions } from "../lib/menu-options.ts";

// ======================================================================
// ส่งเสริมการขาย (/api/shop/promotions) — เจ้าของร้านเท่านั้น
// พนักงานถูก staffGuard กันไว้แล้ว (ไม่อยู่ในรายการอนุญาต) · โหมดช่วยแก้ของแอดมินก็แก้ไม่ได้ (เกี่ยวกับราคา)
// ======================================================================
export const shopPromotions = new Hono<AppEnv>();

const KINDS: PromoKind[] = ["combo", "item", "spend", "bogo"];
const MAX_PROMOS = 30;
const ownerShop = (c: Context<AppEnv>) => (c.var.staff?.role === "owner" && !c.var.help ? c.var.staff.shopId : null);

/** ตรวจว่าเมนูที่อ้างถึงเป็นของร้านนี้ (และใส่ในชุดได้ สำหรับคอมโบ) */
async function checkItems(c: Context<AppEnv>, shopId: string, kind: PromoKind, config: any): Promise<string | null> {
  const ids =
    kind === "combo"
      ? (config as ComboConfig).items.map((x) => x.id)
      : kind === "item"
        ? (config as ItemConfig).item_ids
        : kind === "bogo"
          ? [(config as BogoConfig).item_id]
          : [];
  if (!ids.length) return null;
  const { results } = await c.env.DB.prepare(
    `SELECT id, name, options FROM menu_items WHERE shop_id = ? AND deleted_at IS NULL AND id IN (${ids.map(() => "?").join(",")})`
  )
    .bind(shopId, ...ids)
    .all<{ id: string; name: string; options: string | null }>();
  if (results.length !== new Set(ids).size) return "มีเมนูที่ไม่มีในร้านแล้ว เลือกใหม่อีกครั้ง";
  if (kind === "combo") {
    const bad = results.find((m) => !comboable({ options: parseOptions(m.options) }));
    if (bad) return `${bad.name} มีตัวเลือกที่ลูกค้าต้องเลือก ใส่ในชุดคอมโบไม่ได้`;
  }
  return null;
}

function readBody(b: any) {
  const kind = KINDS.includes(b?.kind) ? (b.kind as PromoKind) : null;
  if (!kind) return { error: "เลือกประเภทโปร" } as const;
  const name = typeof b.name === "string" ? b.name.trim().slice(0, 60) : "";
  if (!name) return { error: "ตั้งชื่อโปร" } as const;
  const cfg = parseConfig(kind, b.config);
  if ("error" in cfg) return cfg;
  const schedule = parseSchedule(b.schedule ?? null);
  if (schedule === "invalid") return { error: "เลือกวันอย่างน้อย 1 วัน และเวลาเริ่มต้องก่อนเวลาจบ" } as const;
  const t = now();
  const starts_at = Number.isInteger(b.starts_at) && b.starts_at > 0 ? b.starts_at : t;
  const ends_at = b.ends_at == null || b.ends_at === "" ? null : Number(b.ends_at);
  if (ends_at != null && (!Number.isInteger(ends_at) || ends_at <= starts_at)) return { error: "วันจบต้องหลังวันเริ่ม" } as const;
  return { kind, name, config: cfg.config, schedule, starts_at, ends_at, active: b.active === false ? 0 : 1 } as const;
}

shopPromotions.get("/promotions", async (c) => {
  const shopId = ownerShop(c);
  if (!shopId) return c.json({ error: "ส่วนนี้เจ้าของร้านเท่านั้น" }, 403);
  const promos = await shopPromos(c.env, shopId);
  // ออเดอร์ที่ได้ส่วนลดจากโปรใน 30 วัน (รวมทุกโปร)
  const month = await c.env.DB.prepare(
    `SELECT COUNT(*) AS orders, COALESCE(SUM(promo_discount), 0) AS saving FROM orders
     WHERE shop_id = ? AND promo_discount > 0 AND paid_at >= ? AND status NOT IN ('rejected','cancelled')`
  )
    .bind(shopId, now() - 30 * 86400)
    .first<{ orders: number; saving: number }>();
  return c.json({ promotions: promos, month: { orders: month?.orders ?? 0, saving: month?.saving ?? 0 }, max: MAX_PROMOS });
});

shopPromotions.post("/promotions", rateLimit("promo", 60, 3600), async (c) => {
  const shopId = ownerShop(c);
  if (!shopId) return c.json({ error: "ส่วนนี้เจ้าของร้านเท่านั้น" }, 403);
  const v = readBody(await c.req.json().catch(() => ({})));
  if ("error" in v) return c.json({ error: v.error }, 400);
  const bad = await checkItems(c, shopId, v.kind, v.config);
  if (bad) return c.json({ error: bad }, 400);
  const n = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM promotions WHERE shop_id = ? AND deleted_at IS NULL").bind(shopId).first<{ n: number }>();
  if ((n?.n ?? 0) >= MAX_PROMOS) return c.json({ error: `มีโปรได้ไม่เกิน ${MAX_PROMOS} รายการ ลบโปรเก่าก่อน` }, 409);
  const id = newId();
  const t = now();
  await c.env.DB.prepare(
    `INSERT INTO promotions (id, shop_id, name, kind, config, schedule, active, starts_at, ends_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(id, shopId, v.name, v.kind, JSON.stringify(v.config), v.schedule ? JSON.stringify(v.schedule) : null, v.active, v.starts_at, v.ends_at, t, t)
    .run();
  return c.json({ id });
});

shopPromotions.patch("/promotions/:id", async (c) => {
  const shopId = ownerShop(c);
  if (!shopId) return c.json({ error: "ส่วนนี้เจ้าของร้านเท่านั้น" }, 403);
  const cur = await c.env.DB.prepare("SELECT * FROM promotions WHERE id = ? AND shop_id = ? AND deleted_at IS NULL")
    .bind(c.req.param("id"), shopId)
    .first<PromoRow>();
  if (!cur) return c.json({ error: "ไม่พบโปรนี้" }, 404);
  const b = await c.req.json<any>().catch(() => ({}));
  const t = now();
  // เปิด/ปิดอย่างเดียว
  if (Object.keys(b).length === 1 && "active" in b) {
    await c.env.DB.prepare("UPDATE promotions SET active = ?, updated_at = ? WHERE id = ?")
      .bind(b.active ? 1 : 0, t, cur.id)
      .run();
    return c.json({ ok: true });
  }
  const v = readBody({ ...b, kind: cur.kind, starts_at: b.starts_at ?? cur.starts_at });
  if ("error" in v) return c.json({ error: v.error }, 400);
  const bad = await checkItems(c, shopId, v.kind, v.config);
  if (bad) return c.json({ error: bad }, 400);
  await c.env.DB.prepare("UPDATE promotions SET name = ?, config = ?, schedule = ?, active = ?, starts_at = ?, ends_at = ?, updated_at = ? WHERE id = ?")
    .bind(v.name, JSON.stringify(v.config), v.schedule ? JSON.stringify(v.schedule) : null, v.active, v.starts_at, v.ends_at, t, cur.id)
    .run();
  return c.json({
    ok: true,
    promotion: rowToPromo({ ...cur, ...v, config: JSON.stringify(v.config), schedule: v.schedule ? JSON.stringify(v.schedule) : null, updated_at: t }),
  });
});

// ลบ = ซ่อน (ออเดอร์เก่ายังมีชื่อโปรใน promo_text)
shopPromotions.post("/promotions/:id/delete", async (c) => {
  const shopId = ownerShop(c);
  if (!shopId) return c.json({ error: "ส่วนนี้เจ้าของร้านเท่านั้น" }, 403);
  const r = await c.env.DB.prepare("UPDATE promotions SET deleted_at = ?, active = 0, updated_at = ? WHERE id = ? AND shop_id = ? AND deleted_at IS NULL")
    .bind(now(), now(), c.req.param("id"), shopId)
    .run();
  if (!r.meta.changes) return c.json({ error: "ไม่พบโปรนี้" }, 404);
  return c.json({ ok: true });
});
