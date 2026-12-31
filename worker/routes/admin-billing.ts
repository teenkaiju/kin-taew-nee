import { forgetPayees, learnPayee, PLATFORM, slipStats } from "../services/slip-memory.ts";
import { notify } from "../services/notify.ts";
/** แอดมิน: สลิปเติม Token, ค่าแพลตฟอร์ม, ช่องแบนเนอร์, ราคาโฆษณา, บัญชีรับเงิน — mount ที่ /admin */
import { Hono } from "hono";
import type { AppEnv, Env } from "../types.ts";
import { now, requireAdmin, requireUser } from "../services/auth.ts";
import { getSlip } from "../services/storage.ts";
import { cleanShopCode, listShopCodes } from "../services/shop-codes.ts";
import { credit, debit, getSettings, isNumericSetting, saveSettings } from "../services/tokens.ts";
import {
  addFreeMonths,
  approveTopup,
  BILL_REVERSE_DAYS,
  billUrl,
  ensureFeesForMonth,
  payBill,
  type PlatformFee,
  refreshOverdue,
  rejectBillSlip,
  reverseAutoTopup,
  runDailyBilling,
  tellBills,
  TOPUP_REVERSE_DAYS,
  setBilling,
  tellBillingStart,
} from "../services/billing.ts";
import { approveBanner, BANNER_DAYS, bannerSlotsUsed, rejectBanner } from "../services/ads.ts";
import { scheduleOf } from "../lib/banner-slots.ts";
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
      `SELECT t.id, t.amount + t.bonus AS amount, COALESCE(t.pay, t.amount) AS pay, p.name AS promo, t.status, t.check_result, t.created_at, t.slip_uploaded_at, s.name AS shop_name, s.id AS shop_id
       FROM token_topups t JOIN shops s ON s.id = t.shop_id LEFT JOIN token_promos p ON p.id = t.promo_id
       WHERE t.status = 'pending' OR (t.status = 'approved' AND t.decided_at > ? AND t.check_result LIKE '%"auto_passed":true%')
       ORDER BY t.status = 'approved', CASE WHEN t.status = 'pending' THEN t.slip_uploaded_at ELSE -t.slip_uploaded_at END`
    )
      .bind(t - TOPUP_REVERSE_DAYS * 86400)
      .all(),
    c.env.DB.prepare(
      `SELECT f.*, s.name AS shop_name FROM platform_fees f JOIN shops s ON s.id = f.shop_id
       WHERE f.month = ? OR f.status IN ('unpaid','overdue') ORDER BY COALESCE(f.slip_status, '') != 'pending', f.status IN ('paid', 'waived'), f.month DESC, s.name`
    )
      .bind(month)
      .all<PlatformFee & { shop_name: string }>(),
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
    slip_bank: (await c.env.DB.prepare(
      "SELECT COUNT(*) AS shops, COALESCE(SUM(CASE WHEN slip_bank_month = ? THEN slip_bank_used ELSE 0 END), 0) AS used FROM shops WHERE slip_bank = 1"
    )
      .bind(month)
      .first()) ?? { shops: 0, used: 0 },
    topups: topups.results.map((r: any) => ({ ...r, check: r.check_result ? JSON.parse(r.check_result) : null, check_result: undefined })),
    fees: fees.results.map(({ slip_key, pay_token, check_result, ...f }) => ({
      ...f,
      has_slip: Boolean(slip_key),
      check: check_result ? JSON.parse(check_result) : null,
      pay_url: pay_token && (f.status === "unpaid" || f.status === "overdue") ? billUrl(pay_token) : null,
      reversible: f.status === "paid" && (f.paid_at ?? 0) > t - BILL_REVERSE_DAYS * 86400 && !!check_result?.includes('"auto_passed":true'),
    })),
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
  if ("issuer_name" in b)
    patch.issuer_name = String(b.issuer_name ?? "")
      .trim()
      .slice(0, 120);
  if ("issuer_address" in b)
    patch.issuer_address = String(b.issuer_address ?? "")
      .trim()
      .slice(0, 300);
  if ("issuer_tax_id" in b) {
    const id = String(b.issuer_tax_id ?? "").replace(/\D/g, "");
    if (id && id.length !== 13) return c.json({ error: "เลขประจำตัวผู้เสียภาษีต้องมี 13 หลัก" }, 400);
    patch.issuer_tax_id = id;
  }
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
      free_months: [0, 24],
      search_min_daily_budget: [1, 10000],
      referral_tokens: [0, 10000],
      referral_orders: [1, 1000],
      slip_bank_cap: [0, 10000],
    };
    if (!Number.isInteger(n) || n < limits[k][0] || n > limits[k][1]) return c.json({ error: `${k} ต้องอยู่ระหว่าง ${limits[k][0]}–${limits[k][1]}` }, 400);
    patch[k] = n;
  }
  await saveSettings(c.env, patch);
  if ("topup_promptpay_id" in patch || "topup_promptpay_name" in patch) await forgetPayees(c.env, PLATFORM);
  return c.json({ settings: await getSettings(c.env) });
});

/** ผลตรวจสลิปกับธนาคาร 30 วัน เครดิต และลูกค้าที่ส่งสลิปผิดปกติ */
admin.get("/slips", async (c) => c.json(await slipStats(c.env)));

// ---------- สลิปเติม Token ----------
admin.get("/topups/:id/slip", async (c) => {
  const t = await c.env.DB.prepare("SELECT slip_key FROM token_topups WHERE id = ?").bind(c.req.param("id")).first<{ slip_key: string | null }>();
  const obj = t?.slip_key ? await getSlip(c.env, t.slip_key) : null;
  return obj ? c.body(obj.body, 200, { "Content-Type": obj.contentType, "Cache-Control": "private, max-age=300" }) : c.text("not found", 404);
});

admin.post("/topups/:id/approve", async (c) => {
  const id = c.req.param("id");
  const tp = await c.env.DB.prepare("SELECT shop_id, check_result FROM token_topups WHERE id = ?")
    .bind(id)
    .first<{ shop_id: string; check_result: string | null }>();
  const r = await approveTopup(c.env, id, "เติม Token (สลิปผ่าน)");
  if (!r) return c.json({ error: "รายการนี้ไม่ได้รอตรวจแล้ว" }, 409);
  if (tp) c.executionCtx.waitUntil(learnPayee(c.env, PLATFORM, JSON.parse(tp.check_result ?? "null"), tp.shop_id));
  return c.json({ ok: true, fees_paid: 0 });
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
  return c.json({ ok: true });
});

// ---------- โค้ดใช้ฟรีของร้านใหม่ ----------
admin.get("/shop-codes", async (c) => c.json({ codes: await listShopCodes(c.env) }));

/** { code, months 0–24, tokens 0–10000 (ต้องมีอย่างน้อยหนึ่งอย่าง), title ข้อความบนการ์ด, max_shops, days: 1–365 หรือไม่ใส่ = ไม่มีวันหมดเขต } */
admin.post("/shop-codes", async (c) => {
  const b = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>);
  const code = cleanShopCode(b.code);
  const months = Math.trunc(Number(b.months || 0));
  const tokens = Math.trunc(Number(b.tokens || 0));
  const title = String(b.title ?? "")
    .trim()
    .slice(0, 40);
  const max = Math.trunc(Number(b.max_shops));
  const days = b.days == null || b.days === "" ? null : Math.trunc(Number(b.days));
  if (!code) return c.json({ error: "โค้ดใช้ A–Z และตัวเลข 4–12 ตัว" }, 400);
  if (!(months >= 0 && months <= 24)) return c.json({ error: "ฟรีได้ไม่เกิน 24 เดือน" }, 400);
  if (!(tokens >= 0 && tokens <= 10000)) return c.json({ error: "ให้ได้ไม่เกิน 10,000 Token ต่อร้าน" }, 400);
  if (!months && !tokens) return c.json({ error: "ตั้งเดือนฟรีหรือ Token อย่างน้อยหนึ่งอย่าง" }, 400);
  if (!(max >= 1 && max <= 10000)) return c.json({ error: "ใส่จำนวนร้านที่ใช้ได้" }, 400);
  if (days !== null && !(days >= 1 && days <= 365)) return c.json({ error: "หมดเขตได้ภายใน 1–365 วัน" }, 400);
  // รหัสชวนของร้านใช้ช่องเดียวกัน ห้ามซ้ำ
  if (await c.env.DB.prepare("SELECT 1 FROM shops WHERE ref_code = ?").bind(code).first()) return c.json({ error: "โค้ดนี้ซ้ำกับรหัสชวนของร้าน ใช้ชื่ออื่น" }, 409);
  const t = now();
  const r = await c.env.DB.prepare(
    "INSERT OR IGNORE INTO shop_codes (code, months, tokens, title, max_shops, expires_at, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
  )
    .bind(code, months, tokens, title, max, days === null ? null : t + days * 86400, c.var.user!.id, t)
    .run();
  if (!r.meta.changes) return c.json({ error: "มีโค้ดนี้แล้ว" }, 409);
  c.set("audit", { detail: `ออกโค้ดร้านใหม่ ${code}: ฟรี ${months} เดือน ${tokens} Token ${max} ร้าน` });
  return c.json({ codes: await listShopCodes(c.env) });
});

/** เปิด/ปิดโค้ด: { active } · ร้านที่ใส่ไปแล้วยังได้สิทธิ์ */
admin.post("/shop-codes/:code/active", async (c) => {
  const { active } = await c.req.json<{ active?: boolean }>().catch(() => ({}) as { active?: boolean });
  const r = await c.env.DB.prepare("UPDATE shop_codes SET active = ? WHERE code = ?")
    .bind(active ? 1 : 0, c.req.param("code"))
    .run();
  if (!r.meta.changes) return c.json({ error: "ไม่พบโค้ดนี้" }, 404);
  c.set("audit", { detail: `${active ? "เปิด" : "ปิด"}โค้ดร้านใหม่ ${c.req.param("code")}` });
  return c.json({ codes: await listShopCodes(c.env) });
});

// ---------- ค่าบริการ ----------
admin.post("/billing/run", async (c) => c.json(await runDailyBilling(c.env)));

/** เปิดปิดระบบคิดเงินค่าบริการ: { on } */
admin.post("/billing/switch", async (c) => {
  const { on } = await c.req.json<{ on?: unknown }>().catch(() => ({}) as { on?: unknown });
  if (typeof on !== "boolean") return c.json({ error: "ระบุว่าจะเปิดหรือปิด" }, 400);
  if (await setBilling(c.env, on)) {
    c.set("audit", { detail: on ? "เปิดระบบคิดเงินค่าบริการ" : "ปิดระบบคิดเงินค่าบริการ" });
    if (on) c.executionCtx.waitUntil(tellBillingStart(c.env));
  }
  return c.json({ settings: await getSettings(c.env) });
});

admin.post("/billing/generate", async (c) => {
  const month = String((await c.req.json<{ month?: string }>().catch(() => ({}) as { month?: string })).month ?? "");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month >= bkkMonth(now())) return c.json({ error: "ระบุเดือนที่จบไปแล้ว รูปแบบ YYYY-MM" }, 400);
  const created = await ensureFeesForMonth(c.env, month);
  await refreshOverdue(c.env);
  return c.json({ created, told: await tellBills(c.env) });
});

admin.post("/fees/:id/waive", async (c) => {
  const r = await c.env.DB.prepare("UPDATE platform_fees SET status = 'waived', slip_status = NULL WHERE id = ? AND status IN ('unpaid','overdue')")
    .bind(c.req.param("id"))
    .run();
  if (!r.meta.changes) return c.json({ error: "บิลนี้ไม่ได้ค้างอยู่" }, 409);
  await refreshOverdue(c.env); // อัปเดตธงค้างจ่ายของร้าน
  return c.json({ ok: true });
});

admin.get("/fees/:id/slip", async (c) => {
  const f = await c.env.DB.prepare("SELECT slip_key FROM platform_fees WHERE id = ?").bind(c.req.param("id")).first<{ slip_key: string | null }>();
  const obj = f?.slip_key ? await getSlip(c.env, f.slip_key) : null;
  return obj ? c.body(obj.body, 200, { "Content-Type": obj.contentType, "Cache-Control": "private, max-age=300" }) : c.text("not found", 404);
});

/** เงินเข้าแล้ว: ใช้ได้ทั้งบิลที่แนบสลิปรอตรวจ และร้านที่โอนมาแต่ไม่ได้แนบ */
admin.post("/fees/:id/paid", async (c) => {
  const fee = await c.env.DB.prepare("SELECT check_result FROM platform_fees WHERE id = ?").bind(c.req.param("id")).first<{ check_result: string | null }>();
  const shopId = await payBill(c.env, c.req.param("id"));
  if (!shopId) return c.json({ error: "บิลนี้ไม่ได้ค้างอยู่" }, 409);
  c.executionCtx.waitUntil(learnPayee(c.env, PLATFORM, JSON.parse(fee?.check_result ?? "null"), shopId));
  c.set("audit", { target_type: "shop", target_id: shopId, detail: "บิลค่าบริการ: เงินเข้าแล้ว" });
  return c.json({ ok: true });
});

/** สลิปบิลไม่ผ่าน หรือผ่านอัตโนมัติแล้วเงินไม่เข้า → กลับไปรอจ่าย */
admin.post("/fees/:id/reject", async (c) => {
  const b = await c.req.json<{ note?: string }>().catch(() => ({}) as { note?: string });
  const note =
    String(b.note ?? "")
      .trim()
      .slice(0, 200) || "ตรวจแล้วไม่พบเงินเข้า";
  const shopId = await rejectBillSlip(c.env, c.req.param("id"), note);
  if (!shopId) return c.json({ error: "บิลนี้ไม่มีสลิปที่ปฏิเสธได้" }, 409);
  c.set("audit", { target_type: "shop", target_id: shopId, detail: `สลิปค่าบริการไม่ผ่าน: ${note}` });
  const s = await c.env.DB.prepare("SELECT owner_id FROM shops WHERE id = ?").bind(shopId).first<{ owner_id: string }>();
  if (s)
    await notify(c.env, s.owner_id, {
      kind: "bill",
      title: ["สลิปค่าบริการไม่ผ่าน", "Service fee slip not accepted"],
      body: [`เหตุผล: ${note}`, `Reason: ${note}`],
      url: "/shop/tokens",
    });
  return c.json({ ok: true });
});

/** ให้ร้านใช้ฟรีเพิ่ม: { months: 1–12 } */
admin.post("/shops/:id/free-months", async (c) => {
  const n = Math.trunc(Number((await c.req.json<{ months?: number }>().catch(() => ({}) as { months?: number })).months));
  if (!(n >= 1 && n <= 12)) return c.json({ error: "ให้ฟรีได้ครั้งละ 1–12 เดือน" }, 400);
  const id = c.req.param("id");
  const until = await addFreeMonths(c.env, id, n);
  if (!until) return c.json({ error: "ไม่พบร้านที่อนุมัติแล้ว" }, 404);
  c.set("audit", { target_type: "shop", target_id: id, detail: `ให้ใช้ฟรีเพิ่ม ${n} เดือน (ถึง ${until})` });
  return c.json({ ok: true, free_until: until });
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
  const r = await c.env.DB.prepare("UPDATE ad_banners SET status = 'cancelled' WHERE id = ? AND status = 'active' AND review = 'approved'")
    .bind(banner.id)
    .run();
  // กดซ้ำพร้อมกัน = คืน Token ครั้งเดียว
  if (!r.meta.changes) return c.json({ error: "แบนเนอร์นี้ถูกยกเลิกไปแล้ว รีเฟรชดูอีกครั้ง" }, 409);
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
    await notify(c.env, shop.owner_id, {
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
    await notify(c.env, shop.owner_id, {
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
