/** แอดมิน: สลิปเติม Token, ค่าแพลตฟอร์ม, ช่องแบนเนอร์, ราคาโฆษณา, บัญชีรับเงิน — mount ที่ /admin */
import { Hono } from "hono";
import type { AppEnv, Env } from "../types.ts";
import { now, requireAdmin, requireUser } from "../services/auth.ts";
import { getSlip } from "../services/storage.ts";
import { credit, debit, getSettings, isNumericSetting, saveSettings } from "../services/tokens.ts";
import { approveTopup, collectFees, ensureFeesForMonth, reverseAutoTopup, runDailyBilling, TOPUP_REVERSE_DAYS } from "../services/billing.ts";
import { approveBanner, BANNER_DAYS, bannerSlotsUsed, rejectBanner } from "../services/ads.ts";
import { scheduleOf } from "../lib/banner-slots.ts";
import { notifyShopTeam } from "../services/staff.ts";
import { imageUrl } from "../services/shops.ts";
import { bkkDay, bkkMonth, prevMonth } from "../lib/bkk-time.ts";
import { normalizePromptPayId } from "../lib/promptpay.ts";

const admin = new Hono<AppEnv>();
admin.use("*", requireUser, requireAdmin);

admin.get("/billing", async (c) => {
  const t = now();
  const month = prevMonth(bkkMonth(t));
  const settings = await getSettings(c.env);
  const [topups, fees, banners, pendingBanners, searchAds, used] = await Promise.all([
    c.env.DB.prepare(
      `SELECT t.id, t.amount, t.status, t.check_result, t.created_at, t.slip_uploaded_at, s.name AS shop_name, s.id AS shop_id
       FROM token_topups t JOIN shops s ON s.id = t.shop_id
       WHERE t.status = 'pending' OR (t.status = 'approved' AND t.decided_at > ? AND t.check_result LIKE '%"auto_passed":true%')
       ORDER BY t.status = 'approved', CASE WHEN t.status = 'pending' THEN t.slip_uploaded_at ELSE -t.slip_uploaded_at END`
    )
      .bind(t - TOPUP_REVERSE_DAYS * 86400)
      .all(),
    c.env.DB.prepare(
      `SELECT f.*, s.name AS shop_name, s.token_balance FROM platform_fees f JOIN shops s ON s.id = f.shop_id
       WHERE f.month = ? OR f.status IN ('unpaid','overdue') ORDER BY f.status = 'paid', f.month DESC, s.name`
    )
      .bind(month)
      .all(),
    c.env.DB.prepare(
      `SELECT b.id, b.image_key, b.price, b.starts_at, b.ends_at, b.billing, b.daily_budget, s.name AS shop_name,
         COALESCE((SELECT cost FROM ad_banner_stats st WHERE st.banner_id = b.id AND st.day = ?), 0) AS cost_today
       FROM ad_banners b JOIN shops s ON s.id = b.shop_id
       WHERE b.status = 'active' AND b.review = 'approved' AND b.ends_at > ? ORDER BY b.billing, b.ends_at`
    )
      .bind(bkkDay(t), t)
      .all<{ id: string; image_key: string; starts_at: number; ends_at: number; billing: string; shop_name: string }>(),
    c.env.DB.prepare(
      `SELECT b.id, b.image_key, b.price, b.billing, b.daily_budget, b.created_at, s.name AS shop_name FROM ad_banners b JOIN shops s ON s.id = b.shop_id
       WHERE b.status = 'active' AND b.review = 'pending' ORDER BY b.created_at`
    ).all<{ id: string; image_key: string; billing: string; created_at: number; shop_name: string }>(),
    c.env.DB.prepare("SELECT COUNT(*) AS n FROM ad_search WHERE active = 1").first<{ n: number }>(),
    bannerSlotsUsed(c.env),
  ]);
  return c.json({
    month,
    settings,
    topups: topups.results.map((r: any) => ({ ...r, check: r.check_result ? JSON.parse(r.check_result) : null, check_result: undefined })),
    fees: fees.results,
    banners: banners.results.map((b) => ({ ...b, image_url: imageUrl(b.image_key) })),
    pending_banners: pendingBanners.results.map((b) => ({ ...b, image_url: imageUrl(b.image_key) })),
    banner_slots: { used, total: settings.banner_slots },
    // ตารางช่องใช้กับแบบเหมา 7 วันเท่านั้น (แบบคิดต่อครั้งที่แสดงไม่จำกัดช่อง)
    banner_schedule: scheduleOf(
      banners.results.filter((b) => b.billing === "flat"),
      pendingBanners.results.filter((b) => b.billing === "flat"),
      settings.banner_slots,
      t,
      BANNER_DAYS
    ),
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
    const limits: Record<string, [number, number]> = {
      cpc_price: [1, 100],
      ad_order_price: [1, 100],
      banner_price: [1, 100000],
      banner_slots: [0, 20],
      banner_view_tokens: [1, 1000],
      banner_view_count: [1, 100000],
      banner_min_daily_budget: [1, 10000],
      fee_grace_days: [0, 60],
      search_min_daily_budget: [1, 10000],
      referral_tokens: [0, 10000],
      referral_orders: [1, 1000],
    };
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
  const r = await approveTopup(c.env, c.req.param("id"), "เติม Token (สลิปผ่าน)");
  if (!r) return c.json({ error: "รายการนี้ไม่ได้รอตรวจแล้ว" }, 409);
  return c.json({ ok: true, fees_paid: r.fees_paid });
});

// สลิปผ่านอัตโนมัติแต่แอดมินเช็กแล้วเงินไม่เข้า → ย้อน (หัก token คืน) ภายใน 7 วัน
admin.post("/topups/:id/reverse", async (c) => {
  const b = await c.req.json<{ note?: string }>().catch(() => ({}) as { note?: string });
  const note =
    String(b.note ?? "")
      .trim()
      .slice(0, 200) || "ตรวจแล้วไม่พบเงินเข้า";
  const r = await reverseAutoTopup(c.env, c.req.param("id"), note);
  if (!r) return c.json({ error: "ย้อนได้เฉพาะรายการที่ผ่านอัตโนมัติภายใน 7 วัน" }, 409);
  c.set("audit", { target_type: "shop", target_id: r.shop_id, detail: `ย้อนเติม Token ${r.amount}: ${note}` });
  return c.json({ ok: true });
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
  const banner = await c.env.DB.prepare("SELECT * FROM ad_banners WHERE id = ? AND status = 'active' AND review = 'approved'").bind(c.req.param("id")).first<{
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

async function shopOf(env: Env, id: string) {
  return env.DB.prepare("SELECT s.id, s.owner_id FROM shops s JOIN ad_banners b ON b.shop_id = s.id WHERE b.id = ?")
    .bind(id)
    .first<{ id: string; owner_id: string }>();
}

admin.post("/banners/:id/approve", async (c) => {
  const id = c.req.param("id");
  const r = await approveBanner(c.env, id);
  if (r === "not_pending") return c.json({ error: "แบนเนอร์นี้ไม่ได้รอตรวจแล้ว" }, 409);
  if (r === "full") return c.json({ error: "ช่องแบนเนอร์ที่ขึ้นอยู่เต็มแล้ว รอให้มีช่องว่างก่อน หรือเพิ่มจำนวนช่อง" }, 409);
  const shop = await shopOf(c.env, id);
  c.set("audit", { target_type: "shop", target_id: shop?.id, detail: "ผ่านการตรวจแบนเนอร์" });
  const perView = (await c.env.DB.prepare("SELECT billing FROM ad_banners WHERE id = ?").bind(id).first<{ billing: string }>())?.billing === "per_view";
  if (shop)
    await notifyShopTeam(c.env, shop, {
      kind: "banner_review",
      title: ["แบนเนอร์ผ่านการตรวจแล้ว", "Your banner was approved"],
      body: perView
        ? [
            "แบนเนอร์ของร้านขึ้นหน้าแรกแล้ว หัก Token ตามจำนวนครั้งที่แสดง ไม่เกินงบต่อวัน",
            "Your banner is now on the home page. Tokens are charged per display, up to your daily budget",
          ]
        : ["แบนเนอร์ของร้านขึ้นหน้าแรกแล้ว แสดง 7 วันนับจากตอนนี้", "Your banner is now on the home page for 7 days"],
      url: "/shop/tokens",
    });
  return c.json({ ok: true });
});

admin.post("/banners/:id/reject", async (c) => {
  const id = c.req.param("id");
  const b = await c.req.json<{ note?: string }>().catch(() => ({}) as { note?: string });
  const note = (b.note ?? "").trim().slice(0, 200);
  if (!note) return c.json({ error: "ใส่เหตุผลที่ไม่ผ่านให้ร้านทราบ" }, 400);
  const r = await rejectBanner(c.env, id, note);
  if (!r) return c.json({ error: "แบนเนอร์นี้ไม่ได้รอตรวจแล้ว" }, 409);
  const shop = await shopOf(c.env, id);
  c.set("audit", { target_type: "shop", target_id: shop?.id, detail: `ไม่ผ่านการตรวจแบนเนอร์: ${note}` });
  if (shop)
    await notifyShopTeam(c.env, shop, {
      kind: "banner_review",
      title: ["แบนเนอร์ไม่ผ่านการตรวจ", "Your banner was not approved"],
      body: r.refund
        ? [`เหตุผล: ${note} · คืน ${r.refund} Token แล้ว`, `Reason: ${note} · ${r.refund} tokens refunded`]
        : [`เหตุผล: ${note} · ยังไม่มีการหัก Token`, `Reason: ${note} · No tokens were charged`],
      url: "/shop/tokens",
    });
  return c.json({ ok: true, refund: r.refund });
});

export default admin;
