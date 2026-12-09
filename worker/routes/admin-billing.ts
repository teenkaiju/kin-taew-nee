/** แอดมิน: สลิปเติม Token, ค่าแพลตฟอร์ม, ช่องแบนเนอร์, ราคาโฆษณา, บัญชีรับเงิน — mount ที่ /admin */
import { Hono } from "hono";
import type { AppEnv } from "../types.ts";
import { now, requireAdmin, requireUser } from "../services/auth.ts";
import { getSlip } from "../services/storage.ts";
import { credit, debit, getSettings, isNumericSetting, saveSettings } from "../services/tokens.ts";
import { collectFees, ensureFeesForMonth, runDailyBilling } from "../services/billing.ts";
import { bannerSlotsUsed } from "../services/ads.ts";
import { imageUrl } from "../services/shops.ts";
import { bkkMonth, prevMonth } from "../lib/bkk-time.ts";
import { normalizePromptPayId } from "../lib/promptpay.ts";

const admin = new Hono<AppEnv>();
admin.use("*", requireUser, requireAdmin);

admin.get("/billing", async (c) => {
  const t = now();
  const month = prevMonth(bkkMonth(t));
  const settings = await getSettings(c.env);
  const [topups, fees, banners, searchAds, used] = await Promise.all([
    c.env.DB.prepare(
      `SELECT t.id, t.amount, t.status, t.check_result, t.created_at, t.slip_uploaded_at, s.name AS shop_name, s.id AS shop_id
       FROM token_topups t JOIN shops s ON s.id = t.shop_id WHERE t.status = 'pending' ORDER BY t.slip_uploaded_at`
    ).all(),
    c.env.DB.prepare(
      `SELECT f.*, s.name AS shop_name, s.token_balance FROM platform_fees f JOIN shops s ON s.id = f.shop_id
       WHERE f.month = ? OR f.status IN ('unpaid','overdue') ORDER BY f.status = 'paid', f.month DESC, s.name`
    )
      .bind(month)
      .all(),
    c.env.DB.prepare(
      `SELECT b.id, b.image_key, b.price, b.starts_at, b.ends_at, s.name AS shop_name FROM ad_banners b JOIN shops s ON s.id = b.shop_id
       WHERE b.status = 'active' AND b.ends_at > ? ORDER BY b.ends_at`
    )
      .bind(t)
      .all<{ image_key: string }>(),
    c.env.DB.prepare("SELECT COUNT(*) AS n FROM ad_search WHERE active = 1").first<{ n: number }>(),
    bannerSlotsUsed(c.env),
  ]);
  return c.json({
    month,
    settings,
    topups: topups.results.map((r: any) => ({ ...r, check: r.check_result ? JSON.parse(r.check_result) : null, check_result: undefined })),
    fees: fees.results,
    banners: banners.results.map((b) => ({ ...b, image_url: imageUrl(b.image_key) })),
    banner_slots: { used, total: settings.banner_slots },
    search_ads_active: searchAds?.n ?? 0,
  });
});

admin.put("/settings", async (c) => {
  const b = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>);
  const patch: Record<string, string | number> = {};
  if ("topup_promptpay_id" in b) {
    const raw = String(b.topup_promptpay_id ?? "").trim();
    if (raw && !normalizePromptPayId(raw)) return c.json({ error: "เลขพร้อมเพย์ไม่ถูกต้อง (เบอร์มือถือ / เลขบัตรประชาชน / เลขผู้เสียภาษี)" }, 400);
    patch.topup_promptpay_id = raw.replace(/\D/g, "");
  }
  if ("topup_promptpay_name" in b)
    patch.topup_promptpay_name = String(b.topup_promptpay_name ?? "")
      .trim()
      .slice(0, 80);
  for (const [k, v] of Object.entries(b)) {
    if (!isNumericSetting(k)) continue;
    const n = Math.floor(Number(v));
    const limits: Record<string, [number, number]> = { cpc_price: [1, 100], banner_price: [1, 100000], banner_slots: [0, 20], fee_grace_days: [0, 60] };
    if (!Number.isInteger(n) || n < limits[k][0] || n > limits[k][1]) return c.json({ error: `${k} ต้องอยู่ระหว่าง ${limits[k][0]}–${limits[k][1]}` }, 400);
    patch[k] = n;
  }
  await saveSettings(c.env, patch);
  return c.json({ settings: await getSettings(c.env) });
});

// ---------- สลิปเติม Token ----------
admin.get("/topups/:id/slip", async (c) => {
  const t = await c.env.DB.prepare("SELECT slip_key FROM token_topups WHERE id = ?").bind(c.req.param("id")).first<{ slip_key: string | null }>();
  const obj = t?.slip_key ? await getSlip(c.env, t.slip_key) : null;
  return obj ? c.body(obj.body, 200, { "Content-Type": obj.contentType, "Cache-Control": "private, max-age=300" }) : c.text("not found", 404);
});

admin.post("/topups/:id/approve", async (c) => {
  const id = c.req.param("id");
  const t = await c.env.DB.prepare("SELECT id, shop_id, amount FROM token_topups WHERE id = ? AND status = 'pending'").bind(id).first<{
    id: string;
    shop_id: string;
    amount: number;
  }>();
  if (!t) return c.json({ error: "รายการนี้ไม่ได้รอตรวจแล้ว" }, 409);
  // เปลี่ยนสถานะก่อน แล้วเติม token เฉพาะเมื่อเปลี่ยนสำเร็จ (กันกดอนุมัติซ้ำ)
  const r = await c.env.DB.batch([
    c.env.DB.prepare("UPDATE token_topups SET status = 'approved', decided_at = ? WHERE id = ? AND status = 'pending'").bind(now(), id),
    c.env.DB.prepare("UPDATE shops SET token_balance = token_balance + ? WHERE id = ? AND changes() = 1").bind(t.amount, t.shop_id),
    c.env.DB.prepare(
      "INSERT INTO token_ledger (id, shop_id, delta, kind, note, ref, created_at) SELECT ?, ?, ?, 'topup', 'เติม Token (สลิปผ่าน)', ?, ? WHERE changes() = 1"
    ).bind(crypto.randomUUID(), t.shop_id, t.amount, id, now()),
  ]);
  if (!r[0].meta.changes) return c.json({ error: "รายการนี้ไม่ได้รอตรวจแล้ว" }, 409);
  // มีบิลค้าง → หักทันที
  const fees = await collectFees(c.env, t.shop_id);
  return c.json({ ok: true, fees_paid: fees.paid });
});

admin.post("/topups/:id/reject", async (c) => {
  const b = await c.req.json<{ note?: string }>().catch(() => ({}) as { note?: string });
  const note =
    String(b.note ?? "")
      .trim()
      .slice(0, 200) || "สลิปไม่ถูกต้อง";
  const r = await c.env.DB.prepare("UPDATE token_topups SET status = 'rejected', admin_note = ?, decided_at = ? WHERE id = ? AND status = 'pending'")
    .bind(note, now(), c.req.param("id"))
    .run();
  return r.meta.changes ? c.json({ ok: true }) : c.json({ error: "รายการนี้ไม่ได้รอตรวจแล้ว" }, 409);
});

// ---------- ปรับ Token ด้วยมือ ----------
admin.post("/shops/:id/tokens", async (c) => {
  const b = await c.req.json<{ amount?: number; note?: string }>().catch(() => ({}) as { amount?: number; note?: string });
  const amount = Math.trunc(Number(b.amount));
  const note = String(b.note ?? "")
    .trim()
    .slice(0, 100);
  if (!amount || Math.abs(amount) > 100000 || !note) return c.json({ error: "ระบุจำนวน (บวก/ลบ) และเหตุผล" }, 400);
  const shopId = c.req.param("id");
  if (amount > 0) await credit(c.env, shopId, amount, "admin_adjust", `แอดมิน: ${note}`, null);
  else if (!(await debit(c.env, shopId, -amount, "admin_adjust", `แอดมิน: ${note}`, null))) return c.json({ error: "Token ของร้านไม่พอ" }, 409);
  if (amount > 0) await collectFees(c.env, shopId);
  return c.json({ ok: true });
});

// ---------- ค่าแพลตฟอร์ม ----------
admin.post("/billing/run", async (c) => c.json(await runDailyBilling(c.env)));

admin.post("/billing/generate", async (c) => {
  const month = String((await c.req.json<{ month?: string }>().catch(() => ({}) as { month?: string })).month ?? "");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month >= bkkMonth(now())) return c.json({ error: "ระบุเดือนที่จบไปแล้ว รูปแบบ YYYY-MM" }, 400);
  const created = await ensureFeesForMonth(c.env, month);
  return c.json({ created, ...(await collectFees(c.env)) });
});

admin.post("/fees/:id/waive", async (c) => {
  const r = await c.env.DB.prepare("UPDATE platform_fees SET status = 'waived' WHERE id = ? AND status IN ('unpaid','overdue')").bind(c.req.param("id")).run();
  if (!r.meta.changes) return c.json({ error: "บิลนี้ไม่ได้ค้างอยู่" }, 409);
  await collectFees(c.env); // อัปเดตธงค้างจ่ายของร้าน
  return c.json({ ok: true });
});

// ---------- แบนเนอร์ ----------
admin.post("/banners/:id/cancel", async (c) => {
  const b = await c.req.json<{ refund?: boolean }>().catch(() => ({}) as { refund?: boolean });
  const banner = await c.env.DB.prepare("SELECT * FROM ad_banners WHERE id = ? AND status = 'active'").bind(c.req.param("id")).first<{
    id: string;
    shop_id: string;
    price: number;
    starts_at: number;
    ends_at: number;
  }>();
  if (!banner) return c.json({ error: "ไม่พบแบนเนอร์ที่แสดงอยู่" }, 404);
  await c.env.DB.prepare("UPDATE ad_banners SET status = 'cancelled' WHERE id = ?").bind(banner.id).run();
  // คืน token ตามวันที่เหลือ (ปัดลง)
  const left = Math.max(0, banner.ends_at - now());
  const refund = b.refund ? Math.floor((banner.price * left) / (banner.ends_at - banner.starts_at)) : 0;
  if (refund > 0) await credit(c.env, banner.shop_id, refund, "ad_refund", "คืน Token แบนเนอร์ (ยกเลิกโดยแอดมิน)", banner.id);
  return c.json({ ok: true, refund });
});

export default admin;
