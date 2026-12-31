/** ร้านค้า: Token (เติม/สมุดบัญชี), ค่าแพลตฟอร์ม, โฆษณา — mount ที่ /shop */
import { rateLimit } from "../services/ratelimit.ts";
import { Hono, type Context } from "hono";
import { renderSVG } from "uqr";
import type { AppEnv } from "../types.ts";
import { newId, now, requireUser } from "../services/auth.ts";
import { ownShopOf } from "../services/shops.ts";
import { deleteSlip, getSlip, isImageBytes, maxSlipBytes, putSlip, readImageUpload } from "../services/storage.ts";
import { getSettings } from "../services/tokens.ts";
import { activeBanners, adMinDailyBudget, bannerSlotsUsed, bannerStats, bookBanner, BANNER_DAYS, setBannerBudget, stopBanner } from "../services/ads.ts";
import { bkkDay, bkkMonth, monthStart, nextMonth, prevMonth } from "../lib/bkk-time.ts";
import { feeForMonth, isFreeMonth, platformTier } from "../lib/platform-fee.ts";
import { promptPayPayload } from "../lib/promptpay.ts";
import { takeSlip } from "../services/slip-intake.ts";
import { amountMatches } from "../../shared/slip-amount.ts";
import { crossBad, crossCheck, transferTime } from "../../shared/slip-cross.ts";
import { readSlipText } from "../../shared/slip-read.ts";
import { bkkDate, slipCheck, slipDate, slipDateMatches } from "../../shared/slip.ts";
import { askBank, bankDecides } from "../services/slip-bank.ts";
import { recheckLater } from "../services/slip-recheck.ts";
import { claimSlipRef, findSlipOwner, refuseSlipRef, slipRefKeys } from "../services/slip-refs.ts";
import { seal } from "../lib/vault.ts";
import { notifyAdmins } from "../services/admin-alerts.ts";
import { approveTopup, type PlatformFee } from "../services/billing.ts";
import { priceTopup, promoOverused, promosFor } from "../services/token-promos.ts";
import { invitedShops, refCodeOf } from "../services/referral.ts";

const billing = new Hono<AppEnv>();
billing.use("*", requireUser);

const TOPUP_MIN = 50;
const TOPUP_MAX = 20000;
const TOPUP_QR_TTL = 30 * 60;
/** รายการเติมเปลี่ยนไปก่อนระหว่างที่ส่ง (แอดมินตัดสินแล้ว ยกเลิก หรือแนบซ้อนกัน): ตอบ 409 พร้อมข้อความนี้ */
const TOPUP_MOVED = "รายการเติมนี้เปลี่ยนไปแล้ว รีเฟรชดูอีกครั้ง";

async function approvedShop(c: Context<AppEnv>) {
  const s = await ownShopOf(c);
  return s && s.status === "approved" ? s : null;
}

// ---------- ชวนร้านเพื่อนมาเปิด ----------
billing.get("/referral", async (c) => {
  const s = await approvedShop(c);
  if (!s) return c.json({ error: "ร้านต้องได้รับอนุมัติก่อน" }, 403);
  const [code, settings, invited] = await Promise.all([refCodeOf(c.env, s), getSettings(c.env), invitedShops(c.env, s.id)]);
  return c.json({
    code,
    reward: settings.referral_tokens,
    orders: settings.referral_orders,
    invited: invited.map((i) => ({ name: i.name, status: i.status, completed: i.completed, paid: i.referral_paid_at != null })),
  });
});

// ---------- ภาพรวม ----------
billing.get("/tokens", async (c) => {
  const s = await approvedShop(c);
  if (!s) return c.json({ error: "ร้านต้องได้รับอนุมัติก่อน" }, 403);
  const t = now();
  const month = bkkMonth(t);
  const settings = await getSettings(c.env);
  const [ledger, monthRow, fees, ad, today, topups, myBanner, rejected, slotsUsed] = await Promise.all([
    c.env.DB.prepare("SELECT delta, kind, note, created_at FROM token_ledger WHERE shop_id = ? ORDER BY created_at DESC LIMIT 50").bind(s.id).all(),
    c.env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE shop_id = ? AND status = 'completed' AND created_at >= ? AND created_at < ?")
      .bind(s.id, monthStart(month), monthStart(nextMonth(month)))
      .first<{ n: number }>(),
    c.env.DB.prepare(
      "SELECT id, month, fee, tier, status, due_at, paid_at, completed_orders, free, slip_status, admin_note FROM platform_fees WHERE shop_id = ? ORDER BY month DESC LIMIT 6"
    )
      .bind(s.id)
      .all(),
    c.env.DB.prepare("SELECT active, daily_budget FROM ad_search WHERE shop_id = ?").bind(s.id).first<{ active: number; daily_budget: number }>(),
    c.env.DB.prepare(
      `SELECT (SELECT COUNT(*) FROM ad_clicks WHERE shop_id = ?1 AND day = ?2) AS clicks,
         (SELECT COUNT(*) FROM ad_orders WHERE shop_id = ?1 AND day = ?2 AND cost > 0) AS orders,
         (SELECT COALESCE(SUM(cost), 0) FROM ad_orders WHERE shop_id = ?1 AND day = ?2) AS spent`
    )
      .bind(s.id, bkkDay(t))
      .first<{ clicks: number; orders: number; spent: number }>(),
    c.env.DB.prepare(
      "SELECT id, amount, COALESCE(pay, amount) AS pay, bonus, status, admin_note, created_at FROM token_topups WHERE shop_id = ? ORDER BY created_at DESC LIMIT 10"
    )
      .bind(s.id)
      .all(),
    c.env.DB.prepare(
      "SELECT id, starts_at, ends_at, review, billing, daily_budget FROM ad_banners WHERE shop_id = ? AND status = 'active' AND (review = 'pending' OR ends_at > ?) ORDER BY created_at DESC LIMIT 1"
    )
      .bind(s.id, t)
      .first(),
    // แบนเนอร์ที่ไม่ผ่านการตรวจใน 7 วันล่าสุด — ให้ร้านเห็นเหตุผล
    c.env.DB.prepare(
      "SELECT id, review_note, price, reviewed_at FROM ad_banners WHERE shop_id = ? AND review = 'rejected' AND reviewed_at > ? ORDER BY reviewed_at DESC LIMIT 1"
    )
      .bind(s.id, t - 7 * 86400)
      .first(),
    bannerSlotsUsed(c.env),
  ]);
  const completed = monthRow?.n ?? 0;
  const firstMonth = (s.approved_at ?? 0) >= monthStart(month);
  const tier = platformTier(completed);
  // เปิดคิดเงินแล้วแต่ยังไม่ถึงเดือนที่เริ่ม = ฟรีถึงเดือนก่อนเริ่ม · ปิดอยู่ = ฟรีไม่มีกำหนด (free_until ว่าง)
  const from = settings.billing_from;
  const until = !from ? null : [s.free_until ?? "", prevMonth(from)].sort()[1];
  const free = !from || isFreeMonth(month, until);
  return c.json({
    balance: s.token_balance,
    fee_overdue: !!s.fee_overdue,
    ledger: ledger.results,
    platform: {
      month,
      completed,
      first_month: firstMonth,
      // ค่าบริการเป็นบาท ไม่หักจาก Token
      unit: "baht",
      free,
      free_until: until,
      billing_on: !!from,
      estimate: free ? { tier: 0, fee: 0 } : feeForMonth(completed, firstMonth),
      ...tier,
      history: fees.results,
    },
    topup: {
      available: !!settings.topup_promptpay_id,
      receiver_name: settings.topup_promptpay_name,
      min: TOPUP_MIN,
      max: TOPUP_MAX,
      recent: topups.results,
    },
    ads: {
      order_price: settings.ad_order_price,
      search: {
        active: !!ad?.active,
        daily_budget: ad?.daily_budget ?? Math.max(20, adMinDailyBudget(settings)),
        min_daily_budget: adMinDailyBudget(settings),
        today_clicks: today?.clicks ?? 0,
        today_orders: today?.orders ?? 0,
        today_spent: today?.spent ?? 0,
      },
      banner: {
        price: settings.banner_price,
        days: BANNER_DAYS,
        view_tokens: settings.banner_view_tokens,
        view_count: settings.banner_view_count,
        min_daily_budget: settings.banner_min_daily_budget,
        slots: settings.banner_slots,
        used: slotsUsed,
        mine: myBanner ? { ...myBanner, stats: myBanner.review === "approved" ? await bannerStats(c.env, String(myBanner.id)) : null } : null,
        rejected: rejected ?? null,
      },
    },
  });
});

// ---------- บิลค่าบริการ (เว็บร้านค้าเท่านั้น) ----------
/** ลิงก์จ่ายบิลที่ค้างและประวัติบิล · แยกจาก /tokens เพราะแอปมือถือต้องไม่ได้ลิงก์จ่ายเงิน */
billing.get("/bills", async (c) => {
  const s = await approvedShop(c);
  if (!s) return c.json({ error: "ร้านต้องได้รับอนุมัติก่อน" }, 403);
  const { results } = await c.env.DB.prepare(
    `SELECT id, month, completed_orders, fee, status, free, due_at, paid_at, slip_status, admin_note, bill_no, pay_token
     FROM platform_fees WHERE shop_id = ? ORDER BY month DESC LIMIT 36`
  )
    .bind(s.id)
    .all<PlatformFee>();
  const path = (b: PlatformFee) => (b.pay_token ? `/shop/bill/${b.pay_token}` : null);
  return c.json({
    // บิลที่ค้าง เก่าสุดก่อน
    bills: results
      .filter((b) => b.pay_token && (b.status === "unpaid" || b.status === "overdue"))
      .map((b) => ({ id: b.id, month: b.month, path: path(b) }))
      .reverse(),
    history: results.map((b) => ({
      id: b.id,
      month: b.month,
      no: b.bill_no,
      orders: b.completed_orders,
      fee: b.fee,
      status: b.status,
      free: !!b.free,
      due_at: b.due_at,
      paid_at: b.paid_at,
      slip_status: b.slip_status,
      note: b.slip_status === "rejected" ? b.admin_note : null,
      path: path(b),
    })),
  });
});

// ---------- เติม Token ----------
/** ส่วนลดเติม Token ที่ร้านนี้ใช้ได้ (เว็บร้านค้าเท่านั้น) · แยกจาก /tokens เพราะแอปมือถือต้องไม่ได้ข้อความชวนเติม */
billing.get("/token-promos", async (c) => {
  const s = await approvedShop(c);
  if (!s) return c.json({ error: "ร้านต้องได้รับอนุมัติก่อน" }, 403);
  return c.json({ promos: await promosFor(c.env, s.id) });
});

billing.post("/tokens/topups", async (c) => {
  const s = await approvedShop(c);
  if (!s) return c.json({ error: "ร้านต้องได้รับอนุมัติก่อน" }, 403);
  const { topup_promptpay_id } = await getSettings(c.env);
  if (!topup_promptpay_id) return c.json({ error: "ยังเปิดเติม Token ไม่ได้ (แอดมินยังไม่ได้ตั้งบัญชีรับเงิน)" }, 409);
  const b = await c.req.json<{ amount?: number }>().catch(() => ({}) as { amount?: number });
  const amount = Math.floor(Number(b.amount));
  if (!Number.isInteger(amount) || amount < TOPUP_MIN || amount > TOPUP_MAX)
    return c.json({ error: `เติมได้ ${TOPUP_MIN}–${TOPUP_MAX.toLocaleString()} token` }, 400);
  const id = newId();
  const q = await priceTopup(c.env, s.id, amount);
  const payload = promptPayPayload(topup_promptpay_id, q.pay * 100);
  await c.env.DB.prepare("INSERT INTO token_topups (id, shop_id, amount, qr_payload, created_at, pay, bonus, promo_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(id, s.id, amount, payload, now(), q.pay, q.bonus, q.promo_id)
    .run();
  return c.json({ id, amount, pay: q.pay, bonus: q.bonus, promo: q.promo_name, expires_at: now() + TOPUP_QR_TTL });
});

async function myTopup(c: Context<AppEnv>) {
  const s = await approvedShop(c);
  if (!s) return null;
  return c.env.DB.prepare("SELECT * FROM token_topups WHERE id = ? AND shop_id = ?").bind(c.req.param("id"), s.id).first<{
    id: string;
    shop_id: string;
    amount: number;
    pay: number | null;
    qr_payload: string;
    status: string;
    created_at: number;
    slip_key: string | null;
  }>();
}

billing.get("/tokens/topups/:id/qr.svg", async (c) => {
  const t = await myTopup(c);
  if (!t || t.status !== "awaiting_slip") return c.text("not found", 404);
  if (now() > t.created_at + TOPUP_QR_TTL) return c.text("QR หมดอายุ", 410);
  return c.body(renderSVG(t.qr_payload, { ecc: "M", border: 2 }), 200, { "Content-Type": "image/svg+xml", "Cache-Control": "private, no-store" });
});

billing.post("/tokens/topups/:id/slip", rateLimit("slip", 10, 600), async (c) => {
  const t = await myTopup(c);
  if (!t) return c.json({ error: "ไม่พบรายการเติม" }, 404);
  if (!["awaiting_slip", "pending"].includes(t.status)) return c.json({ error: "รายการนี้แนบสลิปไม่ได้แล้ว" }, 409);
  const slip = await takeSlip(c.env, await c.req.formData());
  if ("error" in slip) return c.json({ error: slip.error, ...(slip.code ? { code: slip.code } : {}) }, slip.status);
  const slipQr = slip.qr;
  // วันที่โอน (เฉพาะธนาคารที่ QR บอกวันที่ได้) ต้องตรงกับวันที่สร้างรายการเติม — กันสลิปเก่า
  const date = slipDate(slipQr, t.created_at);
  if (date && !slipDateMatches(date, t.created_at, t.created_at + TOPUP_QR_TTL + 2 * 3600))
    return c.json(
      { error: "วันที่โอนบนสลิปไม่ตรงกับวันที่สร้างรายการเติม ใช้สลิปของการโอนครั้งนี้", code: "slip_date_mismatch", slip_date: date, expected_date: bkkDate(t.created_at) },
      422
    );
  const ref = `topup:${t.id}`;
  const refKeys = await slipRefKeys(c.env, slipQr.transRef, slip.hash);
  const owner = await findSlipOwner(c.env, refKeys);
  if (owner && owner !== ref) return c.json({ error: "สลิปนี้เคยใช้แล้ว" }, 409);
  const at = now();
  if (!(await claimSlipRef(c.env, refKeys, ref, at))) return c.json({ error: "สลิปนี้เคยใช้แล้ว" }, 409);
  const key = `slips/topups/${t.id}/${refKeys.img.replace(/^h:/, "").slice(0, 24)}.${slip.ext}`;
  await putSlip(c.env, key, slip.buf, slip.type);
  const within = at <= t.created_at + TOPUP_QR_TTL + 24 * 3600;
  const { topup_promptpay_id, topup_promptpay_name } = await getSettings(c.env);
  const read = slip.text ? readSlipText(slip.text, { qr: slipQr, payee: topup_promptpay_name, shopName: "" }) : null;
  const text = read?.text ?? { ref: null, to: null, date: null, time: null };
  const due = (t.pay ?? t.amount) * 100;
  const amountOk = amountMatches(read?.amount ?? null, due);
  const transfer = transferTime(text, { orderedAt: t.created_at, sentAt: at });
  const base = slipCheck(slipQr, { late: !within, date });
  const cross = crossCheck(text, { qr: slipQr, image: slip.image, payee: topup_promptpay_name, shopName: "", transfer });
  const odd = crossBad(cross);
  // ธนาคารยืนยันแล้วเชื่อธนาคาร · ถามไม่ได้ใช้เกณฑ์ของเรา (เหมือนออเดอร์): QR ในรูปจริง ธนาคาร วันเวลา ยอด และไม่ซ้ำ ครบทุกข้อ → เติม Token ทันที แอดมินย้อนได้ภายใน 7 วันถ้าเงินไม่เข้า
  // ข้อไหนไม่ตรงหรืออ่านไม่ได้ = แอดมินตรวจ
  const over = await promoOverused(c.env, t.id);
  const own = base.verdict === "pass" && slip.image === "match" && amountOk && !odd && transfer.state === "ok";
  const bank =
    slip.image === "mismatch"
      ? null
      : await askBank(c.env, slipQr, {
          amount: due,
          from: t.created_at,
          until: at,
          promptpay: topup_promptpay_id,
          name: topup_promptpay_name,
          kind: "topup",
        });
  const auto = bankDecides(bank, own) && slip.image !== "mismatch" && !over;
  const check = {
    ...base,
    ...(odd || transfer.state !== "ok" ? { verdict: "warn" as const } : {}),
    cross,
    transfer,
    image_qr: slip.image,
    ...(bank ? { bank } : {}),
    amount_read: read?.amount ?? null,
    amount_expected: due,
    amount_match: read?.amount == null ? null : amountOk,
    ...(over ? { promo_over: true } : {}),
    duplicate: false,
    within_qr_time: within,
    ...(auto ? { auto_passed: true } : {}),
  };
  // ไม่บอกร้านว่าข้อไหนไม่ตรง (คนแต่งสลิปจะรู้ว่าต้องแก้อะไร)
  const { cross: _cross, transfer: _transfer, image_qr: _image, bank: _bank, ...shown } = check as typeof check & { bank?: unknown };
  // บันทึกได้เฉพาะเมื่อรายการยังเหมือนตอนที่อ่านมา (รอสลิปหรือรอตรวจ และยังไม่มีใครแนบใบอื่นแทรก)
  const saved = await c.env.DB.prepare(
    `UPDATE token_topups SET status = 'pending', slip_key = ?, slip_trans_ref = ?, check_result = ?, slip_uploaded_at = ?
     WHERE id = ? AND status IN ('awaiting_slip', 'pending') AND status = ? AND slip_key IS ?`
  )
    .bind(key, await seal(c.env, slipQr.transRef), JSON.stringify(check), at, t.id, t.status, t.slip_key)
    .run();
  if (!saved.meta.changes) {
    // ลบรูปที่เพิ่งเก็บ และถ้ารายการไม่มีสลิปเลย (ร้านยกเลิกไปก่อน) คืนสลิปให้ใช้กับรายการใหม่ได้
    const cur = await c.env.DB.prepare("SELECT slip_key FROM token_topups WHERE id = ?").bind(t.id).first<{ slip_key: string | null }>();
    if (cur?.slip_key !== key) await deleteSlip(c.env, key);
    if (!cur?.slip_key) await refuseSlipRef(c.env, refKeys, ref);
    return c.json({ error: TOPUP_MOVED }, 409);
  }
  if (auto) {
    const r = await approveTopup(c.env, t.id, "เติม Token (สลิปผ่านอัตโนมัติ)");
    // แอดมินตัดสินรายการนี้ไปก่อนแล้ว
    if (!r) return c.json({ error: TOPUP_MOVED }, 409);
    return c.json({ ok: true, check: shown, approved: true, fees_paid: 0 });
  }
  c.executionCtx.waitUntil(recheckLater(c.env, bank, auto, { kind: "topup", id: t.id, key }));
  // แจ้งครั้งแรกที่แนบเท่านั้น (แนบใหม่ซ้ำไม่แจ้งอีก)
  if (t.status === "awaiting_slip")
    c.executionCtx.waitUntil(
      notifyAdmins(
        c.env,
        "topup",
        (shop) => ({
          title: ["สลิปเติม Token รอตรวจ", "Token top-up slip to review"],
          body: [`${shop} · ${t.amount} Token`, `${shop} · ${t.amount} tokens`],
          url: "/admin/topups",
        }),
        { shopId: t.shop_id }
      )
    );
  return c.json({ ok: true, check: shown });
});

billing.get("/tokens/topups/:id/slip", async (c) => {
  const t = await myTopup(c);
  if (!t?.slip_key) return c.text("not found", 404);
  const obj = await getSlip(c.env, t.slip_key);
  return obj ? c.body(obj.body, 200, { "Content-Type": obj.contentType, "Cache-Control": "private, max-age=300" }) : c.text("not found", 404);
});

billing.post("/tokens/topups/:id/cancel", async (c) => {
  const t = await myTopup(c);
  if (!t) return c.json({ error: "ไม่พบรายการเติม" }, 404);
  const r = await c.env.DB.prepare("UPDATE token_topups SET status = 'cancelled', decided_at = ? WHERE id = ? AND status = 'awaiting_slip'")
    .bind(now(), t.id)
    .run();
  // แนบสลิปไปแล้ว = ยกเลิกไม่ได้ · กดยกเลิกซ้ำถือว่ายกเลิกแล้ว
  if (!r.meta.changes && t.status !== "cancelled") return c.json({ error: TOPUP_MOVED }, 409);
  return c.json({ ok: true });
});

// ---------- โฆษณาค้นหา ----------
billing.put("/ads/search", async (c) => {
  const s = await approvedShop(c);
  if (!s) return c.json({ error: "ร้านต้องได้รับอนุมัติก่อน" }, 403);
  const b = await c.req.json<{ active?: boolean; daily_budget?: number }>().catch(() => ({}) as { active?: boolean; daily_budget?: number });
  const minBudget = adMinDailyBudget(await getSettings(c.env));
  const budget = Math.floor(Number(b.daily_budget ?? Math.max(20, minBudget)));
  if (!Number.isInteger(budget) || budget < minBudget || budget > 10000)
    return c.json({ error: `งบต่อวัน ${minBudget.toLocaleString("en-US")}–10,000 token` }, 400);
  await c.env.DB.prepare(
    `INSERT INTO ad_search (shop_id, active, daily_budget, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(shop_id) DO UPDATE SET active = excluded.active, daily_budget = excluded.daily_budget, updated_at = excluded.updated_at`
  )
    .bind(s.id, b.active ? 1 : 0, budget, now())
    .run();
  return c.json({ ok: true });
});

// ---------- แบนเนอร์ ----------
const BANNER_MAX_DAILY_BUDGET = 10000;

billing.post("/ads/banner", async (c) => {
  const s = await approvedShop(c);
  if (!s) return c.json({ error: "ร้านต้องได้รับอนุมัติก่อน" }, 403);
  if (s.fee_overdue) return c.json({ error: "ค้างค่าบริการอยู่ จ่ายบิลก่อนถึงลงแบนเนอร์ได้" }, 409);
  const { banner_min_daily_budget: minBudget } = await getSettings(c.env);
  const budget = Math.floor(Number(c.req.query("daily_budget") ?? minBudget));
  if (!Number.isInteger(budget) || budget < minBudget || budget > BANNER_MAX_DAILY_BUDGET)
    return c.json({ error: `งบต่อวัน ${minBudget.toLocaleString("en-US")}–${BANNER_MAX_DAILY_BUDGET.toLocaleString("en-US")} token` }, 400);
  if (s.token_balance < minBudget) return c.json({ error: `Token ไม่พอ (ต้องมีอย่างน้อย ${minBudget})` }, 409);
  const img = await readImageUpload(c);
  if ("error" in img) return c.json(img, 400);
  const key = `images/banners/${s.id}/${img.hash.slice(0, 24)}.${img.type.split("/")[1]}`;
  await putSlip(c.env, key, img.buf, img.type);
  const booked = await bookBanner(c.env, s.id, key, budget);
  if (!booked) return c.json({ error: "ร้านมีแบนเนอร์ที่รอตรวจหรือยังแสดงอยู่แล้ว" }, 409);
  c.executionCtx.waitUntil(
    notifyAdmins(c.env, "banner", (shop) => ({ title: ["แบนเนอร์รอตรวจ", "Banner to review"], body: [shop, shop], url: "/admin/banners" }), { shopId: s.id })
  );
  return c.json({ ok: true, id: booked.id, review: "pending" });
});

/** เปลี่ยนงบต่อวันของแบนเนอร์ (คิดต่อครั้งที่แสดง) · body: { daily_budget } */
billing.put("/ads/banner/budget", async (c) => {
  const s = await approvedShop(c);
  if (!s) return c.json({ error: "ร้านต้องได้รับอนุมัติก่อน" }, 403);
  const b = await c.req.json<{ daily_budget?: number }>().catch(() => ({}) as { daily_budget?: number });
  const { banner_min_daily_budget: minBudget } = await getSettings(c.env);
  const budget = Math.floor(Number(b.daily_budget));
  if (!Number.isInteger(budget) || budget < minBudget || budget > BANNER_MAX_DAILY_BUDGET)
    return c.json({ error: `งบต่อวัน ${minBudget.toLocaleString("en-US")}–${BANNER_MAX_DAILY_BUDGET.toLocaleString("en-US")} token` }, 400);
  if (!(await setBannerBudget(c.env, s.id, budget))) return c.json({ error: "ไม่มีแบนเนอร์ที่แสดงอยู่" }, 404);
  return c.json({ ok: true });
});

/** หยุดแบนเนอร์ (คิดต่อครั้งที่แสดง): แสดงอยู่ = หยุดทันที · รอตรวจ = ยกเลิก */
billing.post("/ads/banner/stop", async (c) => {
  const s = await approvedShop(c);
  if (!s) return c.json({ error: "ร้านต้องได้รับอนุมัติก่อน" }, 403);
  if (!(await stopBanner(c.env, s.id))) return c.json({ error: "ไม่มีแบนเนอร์ที่หยุดได้" }, 404);
  return c.json({ ok: true });
});

billing.get("/ads/banners/active", async (c) =>
  c.json({ banners: (await activeBanners(c.env)).map((b) => ({ id: b.id, shop_name: b.shop_name, ends_at: b.ends_at })) })
);

export default billing;
