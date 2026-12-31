import { takeSlip } from "../services/slip-intake.ts";
import { claimSlipRef, findSlipOwner, refuseSlipRef, slipRefKeys } from "../services/slip-refs.ts";
import { recheckOrder } from "../services/slip-recheck.ts";
import { forgetPayees, learnPayee } from "../services/slip-memory.ts";
import type { BankCheck } from "../../shared/slip-bank.ts";
import { askBankForShop, shopBankUse } from "../services/slip-bank.ts";
import { orderChats } from "../services/pick.ts";
import { reviewRules } from "../services/review-rules.ts";
import { categoryIdeas } from "../../shared/category-names.ts";
import { groupsOf, pickedGroups } from "../../shared/dishes.ts";
import { maskBadWords } from "../../shared/clean-words.ts";
import { INGREDIENT_NAMES, sameKey, suggestIngredients } from "../../shared/ingredient-names.ts";
import { Hono, type Context } from "hono";
import type { AppEnv, Env, Order, Shop } from "../types.ts";
import { newId, now, requireUser } from "../services/auth.ts";
import { parseDeliveryConfig } from "../lib/delivery-fee.ts";
import { normalizePromptPayId } from "../lib/promptpay.ts";
import { SHOP_TERMS_VERSION } from "../../shared/terms.ts";
import { deliverySummary, imageUrl, ownShopOf } from "../services/shops.ts";
import { NEXT_STATUS, ORDER_MOVED, countCleanOrder, orderStillIn, refreshExpiry, statusIn, unpaidCaseSql } from "../services/orders.ts";
import { DONE_MAX, RECENT_SEC, chatOnlyViews, doneSince, loadShopOrders, shopChatIds, shopOrderViews, todayReport } from "../services/shop-day.ts";
import { logPayoutChange, payoutHistory, samePayout } from "../services/payout.ts";
import { shopAskUnread, shopAsks } from "../services/ask.ts";
import { extrasPaid, refundDue } from "../services/refund-due.ts";
import { chargeAdOrder } from "../services/ads.ts";
import { REFUND_MOVED, refreshRefund, refundForShop, type Refund } from "../services/refunds.ts";
import { platformTier } from "../lib/platform-fee.ts";
import { deleteImage, deleteSlip, isImageBytes, maxSlipBytes, putSlip, readImageUpload as readImage, thumbKeyFor } from "../services/storage.ts";
import { sha256Hex } from "../lib/slip-qr.ts";
import { seal } from "../lib/vault.ts";
import { findReferrer } from "../services/referral.ts";
import { getSettings } from "../services/tokens.ts";
import { cleanShopCode, findShopCode } from "../services/shop-codes.ts";
import { rateLimit } from "../services/ratelimit.ts";
import { CUISINES, cleanIds, cleanOptions, isCuisine, parseIds } from "../lib/menu-options.ts";
import { outIngredients, stockItem } from "../services/stock.ts";
import { PAUSED_UNTIL, currentSlot, dayCloseAt, isShopOpen, nextOpenAt, openState, parseHours } from "../../shared/hours.ts";
import { onPlatformOrderCompleted } from "../services/invite.ts";
import { shopPaybackView } from "../services/payback.ts";
import { PROBLEM_CATEGORIES } from "../../shared/problems.ts";
import { INBOX_DAYS, inboxScope, notify, refundSentNote, statusNote } from "../services/notify.ts";
import { openRoom, shopRoom } from "../services/live-room.ts";
import { disputeNote, notifyAdmins } from "../services/admin-alerts.ts";
import { shortName } from "./engage.ts";
import { QUICK_MAX, SHOP_QUICK_DEFAULT, shopQuickReplies } from "../lib/chat-extras.ts";
import { bkkDay } from "../lib/bkk-time.ts";
import { QUEUE_LAST, bumpQueue, notifyNearQueue } from "../services/queue.ts";
import { syncLive } from "../services/live.ts";
import { COUNTED_USE, type DiscountCode } from "../services/discounts.ts";
import { describeDiscount, normalizeCode } from "../../shared/discount.ts";
import { getSlip } from "../services/storage.ts";
import { payshopMethods } from "../services/shops.ts";
import { takeShopRow } from "../services/shop-context.ts";
import { helpGuard, helpShop } from "../services/help.ts";
import { supportUnreadForShop } from "./support.ts";
import { dutyOf } from "../services/duty.ts";
import { hideShopMoney, isStaffOnly, jobGoneNote, staffGuard, staffShop } from "../services/staff.ts";
import { busyUpdate } from "../../shared/busy.ts";
import { cleanClosures, keepExtras, parseClosures } from "../../shared/closures.ts";
import { holdState } from "../../shared/shop-hold.ts";
import { parseReviewTags } from "../../shared/review-tags.ts";

const shop = new Hono<AppEnv>();
shop.use("*", requireUser);
// แอดมินในโหมดช่วยแก้ร้าน (ร้านอนุญาตแล้ว) — ตรวจสิทธิ์และบันทึกทุกการแก้ใน services/help.ts
shop.use("*", helpGuard);
// เจ้าของ / พนักงานหน้าร้าน-ครัว / พนักงานส่ง — ตรวจสิทธิ์ตามบทบาทใน services/staff.ts
shop.use("*", staffGuard);

async function myShop(c: Context<AppEnv>): Promise<Shop | null> {
  if (c.var.help) return helpShop(c.env, c.var.help);
  if (!isStaffOnly(c)) return ownShopOf(c);
  const row = takeShopRow(c, "staff");
  return row ? hideShopMoney(row) : staffShop(c.env, c.var.staff!.shopId);
}

function shopView(s: Shop) {
  return {
    ...s,
    is_open: isShopOpen(s, now()) ? 1 : 0,
    /** open / paused (ปิดชั่วคราว ต้องกดเปิดเอง) / closed */
    open_state: openState(s, now()),
    /** ร้านจะเปิดเองเมื่อไร (โหมดอัตโนมัติ) */
    opens_at: nextOpenAt(s, now()),
    manual_open: s.is_open,
    hours: parseHours(s.hours ?? null),
    rating: s.rating_count ? Math.round(((s.rating_sum ?? 0) / s.rating_count) * 10) / 10 : null,
    image_url: imageUrl(s.image_key),
    delivery_config: parseDeliveryConfig(s.delivery_config),
    delivery_summary: deliverySummary(s.delivery_config),
    payshop_qr_key: undefined,
    slip_bank: undefined,
    slip_bank_month: undefined,
    slip_bank_used: undefined,
    slip_bank_good: undefined,
    payshop_has_qr: Boolean(s.payshop_qr_key),
    payshop_live: Boolean(payshopMethods(s)),
    closures: parseClosures(s.closures ?? null),
    food_groups: pickedGroups(s.food_groups),
    /** ปิดรับออเดอร์เพราะค้างค่าบริการ (พนักงานก็ต้องรู้ว่าร้านปิดเพราะอะไร) */
    bill_closed: Boolean(s.fee_overdue),
    hold: holdState(s, now()) ? { kind: holdState(s, now()), until: s.admin_hold_until ?? null, reason: s.admin_hold_reason ?? "" } : null,
  };
}

/** โหมดช่วยแก้: ตัดข้อมูลเงิน/Token/บัญชีเจ้าของออกจากข้อมูลร้านที่ส่งให้แอดมิน */
const HELP_HIDDEN = [
  "promptpay_id",
  "promptpay_name",
  "token_balance",
  "fee_overdue",
  "free_until",
  "free_notice",
  "owner_id",
  "payshop_qr_key",
  "false_reports",
] as const;
function viewFor(c: Context<AppEnv>, s: Shop) {
  const v: Record<string, unknown> = shopView(s);
  if (c.var.help || isStaffOnly(c)) for (const k of HELP_HIDDEN) delete v[k];
  return v;
}

/** ราคาและยอดขายที่เพิ่มใหม่: เจ้าของร้านเท่านั้น (พนักงานและโหมดช่วยแก้ไม่ได้) */
const seesMoney = (c: Context<AppEnv>) => !c.var.help && !isStaffOnly(c);

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const coord = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

shop.get("/", async (c) => {
  const s = await myShop(c);
  // พนักงาน: กำลังเปิดรับงานอยู่ไหม (เจ้าของ = null)
  const on_duty = s && isStaffOnly(c) ? await dutyOf(c.env, s.id, c.var.user!.id) : null;
  return c.json({ shop: s ? viewFor(c, s) : null, role: s ? (c.var.help ? "help" : (c.var.staff?.role ?? "owner")) : null, on_duty });
});

/** ตรวจโค้ดตอนสมัครก่อนส่ง: { ref_code } → { kind: "free", months, tokens, title } หรือ { kind: "invite" } */
shop.post("/code-check", rateLimit("shop-code", 20, 600), async (c) => {
  const { ref_code } = await c.req.json<{ ref_code?: unknown }>().catch(() => ({}) as { ref_code?: unknown });
  const free = await findShopCode(c.env, ref_code);
  if (free) return "error" in free ? c.json({ error: free.error }, 400) : c.json({ kind: "free", months: free.months, tokens: free.tokens, title: free.title });
  const ref = await findReferrer(c.env, ref_code, c.var.user!.id);
  if (!ref || "error" in ref) return c.json({ error: "ไม่พบโค้ดนี้ ลองตรวจอีกครั้ง หรือเว้นว่างไว้" }, 400);
  return c.json({ kind: "invite" });
});

/** โค้ดของร้านที่ยังรออนุมัติ: ดูที่ใช้อยู่ และใส่หรือเปลี่ยนได้จนกว่าจะอนุมัติ (ลืมใส่ตอนสมัคร) */
async function signupCode(c: Context<AppEnv>, s: { signup_code?: string | null; referred_by?: string | null }) {
  if (s.signup_code) {
    const k = await c.env.DB.prepare("SELECT months, tokens, title FROM shop_codes WHERE code = ?")
      .bind(s.signup_code)
      .first<{ months: number; tokens: number; title: string }>();
    return k ? { kind: "free", code: s.signup_code, ...k } : null;
  }
  return s.referred_by ? { kind: "invite" } : null;
}

/** สิ่งที่ร้านใหม่ทุกร้านได้ (การ์ดหน้าแรกของการสมัคร) */
shop.get("/signup-offer", async (c) => c.json({ free_months: (await getSettings(c.env)).free_months }));

shop.get("/signup-code", async (c) => {
  const s = await ownShopOf(c);
  if (!s || s.status === "approved") return c.json({ error: "ไม่พบใบสมัครที่รออนุมัติ" }, 404);
  return c.json({ code: await signupCode(c, s) });
});

shop.put("/signup-code", rateLimit("shop-code", 20, 600), async (c) => {
  const s = await ownShopOf(c);
  if (!s || !["pending", "changes_requested"].includes(s.status)) return c.json({ error: "ใส่โค้ดได้เฉพาะก่อนร้านได้รับอนุมัติ" }, 409);
  if (c.var.user!.is_demo) return c.json({ error: "บัญชีทดลองใช้โค้ดไม่ได้" }, 403);
  const { ref_code } = await c.req.json<{ ref_code?: unknown }>().catch(() => ({}) as { ref_code?: unknown });
  // โค้ดเดิมของร้านนี้เอง: นับว่าใช้อยู่แล้ว ไม่ต้องตรวจจำนวนร้านซ้ำ
  if (s.signup_code && cleanShopCode(ref_code) === s.signup_code) return c.json({ code: await signupCode(c, s) });
  const free = await findShopCode(c.env, ref_code);
  if (free && "error" in free) return c.json({ error: free.error }, 400);
  const ref = free ? null : await findReferrer(c.env, ref_code, c.var.user!.id);
  if (!free && (!ref || "error" in ref)) return c.json({ error: "ไม่พบโค้ดนี้ ลองตรวจอีกครั้ง" }, 400);
  const next = { signup_code: free?.code ?? null, referred_by: ref && "id" in ref ? ref.id : null };
  // เช็กสถานะซ้ำตอนเขียน: แอดมินอนุมัติพร้อมกันพอดี = ไม่เปลี่ยน
  const r = await c.env.DB.prepare("UPDATE shops SET signup_code = ?, referred_by = ? WHERE id = ? AND status IN ('pending', 'changes_requested')")
    .bind(next.signup_code, next.referred_by, s.id)
    .run();
  if (!r.meta.changes) return c.json({ error: "ใส่โค้ดได้เฉพาะก่อนร้านได้รับอนุมัติ" }, 409);
  return c.json({ code: await signupCode(c, next) });
});

// สมัครร้าน → รอแอดมินอนุมัติ
shop.post("/", async (c) => {
  if (await myShop(c)) return c.json({ error: "บัญชีนี้มีร้านแล้ว" }, 409);
  if (c.var.user!.shop_terms_version !== SHOP_TERMS_VERSION) return c.json({ error: "กดยอมรับข้อกำหนดสำหรับร้านค้าก่อนเปิดร้าน", needs: "shop_terms" }, 403);
  const b = await c.req.json<Record<string, unknown>>();
  const name = str(b.name, 80);
  const promptpayId = str(b.promptpay_id, 20);
  const promptpayName = str(b.promptpay_name, 80);
  if (!name) return c.json({ error: "กรุณาใส่ชื่อร้าน" }, 400);
  if (!normalizePromptPayId(promptpayId)) return c.json({ error: "เบอร์หรือเลขพร้อมเพย์ไม่ถูกต้อง" }, 400);
  if (!promptpayName) return c.json({ error: "กรุณาใส่ชื่อบัญชีพร้อมเพย์" }, 400);
  // รหัสชวนจากร้านเพื่อน (ไม่บังคับ) — บัญชีทดลองใช้ไม่ได้
  // ช่องเดียวกันรับโค้ดใช้ฟรีได้ด้วย: เก็บไว้กับร้าน มีผลตอนแอดมินอนุมัติ
  const free = c.var.user!.is_demo ? null : await findShopCode(c.env, b.ref_code);
  if (free && "error" in free) return c.json({ error: free.error }, 400);
  const ref = c.var.user!.is_demo || free ? null : await findReferrer(c.env, b.ref_code, c.var.user!.id);
  if (ref && "error" in ref) return c.json({ error: ref.error }, 400);
  const id = newId();
  await c.env.DB.prepare(
    `INSERT INTO shops (id, owner_id, name, description, phone, lat, lng, promptpay_id, promptpay_name, referred_by, signup_code, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      c.var.user!.id,
      name,
      str(b.description, 300),
      str(b.phone, 20),
      coord(b.lat),
      coord(b.lng),
      await seal(c.env, promptpayId),
      promptpayName,
      ref?.id ?? null,
      free?.code ?? null,
      now()
    )
    .run();
  if (!c.var.user!.is_demo)
    c.executionCtx.waitUntil(
      notifyAdmins(c.env, "shop_new", {
        title: [`ร้านใหม่สมัคร: ${name}`, `New shop: ${name}`],
        body: ["รออนุมัติ · แตะเพื่อตรวจ", "Waiting for approval · tap to review"],
        url: "/admin/shops",
      })
    );
  return c.json({ id });
});

// ตั้งค่าแชท: ข้อความด่วน (สูงสุด 8) + ตอบอัตโนมัติเมื่อร้านปิด · เจ้าของร้านเท่านั้น
shop.get("/chat-settings", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  return c.json({ quick: shopQuickReplies(s.chat_quick_replies), auto_reply: s.chat_auto_reply ?? null, defaults: SHOP_QUICK_DEFAULT, max: QUICK_MAX });
});

shop.put("/chat-settings", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const b = await c.req.json<{ quick?: unknown; auto_reply?: unknown }>().catch(() => ({}) as Record<string, unknown>);
  const quick = Array.isArray(b.quick)
    ? [
        ...new Set(
          b.quick
            .filter((x): x is string => typeof x === "string")
            .map((x) => x.trim().slice(0, 60))
            .filter(Boolean)
        ),
      ].slice(0, QUICK_MAX)
    : [];
  if (!quick.length) return c.json({ error: "ใส่ข้อความด่วนอย่างน้อย 1 ข้อความ" }, 400);
  const auto = typeof b.auto_reply === "string" ? b.auto_reply.trim().slice(0, 200) : "";
  await c.env.DB.prepare("UPDATE shops SET chat_quick_replies = ?, chat_auto_reply = ? WHERE id = ?")
    .bind(JSON.stringify(quick), auto || null, s.id)
    .run();
  return c.json({ ok: true, quick, auto_reply: auto || null });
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
  /** คอลัมน์ที่อาจตั้งไปแล้วในคำขอเดียวกัน (SQLite ใช้ค่าขวาสุด แต่เขียนให้ชัด) */
  const setLast = (col: string, v: unknown) => {
    const i = sets.indexOf(`${col} = ?`);
    if (i < 0) set(col, v);
    else vals[i] = v;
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
    set("promptpay_id", await seal(c.env, str(b.promptpay_id, 20)));
  }
  if ("promptpay_name" in b && str(b.promptpay_name, 80)) set("promptpay_name", str(b.promptpay_name, 80));
  if ("hours" in b) {
    const h = parseHours(b.hours);
    if (h.auto && !h.days.some((d) => d.length)) return c.json({ error: "ตั้งเวลาเปิดอย่างน้อย 1 วันก่อนเปิดโหมดอัตโนมัติ" }, 400);
    set("hours", JSON.stringify(h));
    // กดปิดชั่วคราวไว้ = ยังปิดอยู่จนกว่าจะกดเปิดเอง แม้แก้เวลา
    if ((s.closed_until ?? 0) < PAUSED_UNTIL) set("closed_until", 0);
  }
  // แอปรุ่นเก่าส่ง is_open: ปุ่มปิดของรุ่นนั้นคือ "ปิดรับออเดอร์ชั่วคราว"
  const want = "open_state" in b ? b.open_state : "is_open" in b ? (b.is_open ? "open" : "paused") : undefined;
  if (want !== undefined) {
    if (want !== "open" && want !== "paused" && want !== "closed") return c.json({ error: "สถานะร้านไม่ถูกต้อง" }, 400);
    if (want === "open" && s.status !== "approved") return c.json({ error: "ร้านยังไม่ได้รับการอนุมัติ" }, 409);
    if (want === "open" && s.fee_overdue) return c.json({ error: "ร้านปิดชั่วคราวเพราะค้างค่าบริการ เปิดรับได้เมื่อชำระแล้ว" }, 409);
    const h = parseHours("hours" in b ? b.hours : (s.hours ?? null));
    const t = now();
    if (h.auto) {
      // เปิด = ยกเลิกการปิดที่กดไว้ (นอกเวลาก็ยกเลิกได้ ร้านจะเปิดเองตามเวลา) · ปิดร้าน = ถึงหมดวัน
      if (want === "open" && !currentSlot(h, t) && (s.closed_until ?? 0) <= t) return c.json({ error: "ตอนนี้อยู่นอกเวลาเปิดที่ตั้งไว้ ปิดโหมดอัตโนมัติก่อนถ้าจะเปิดเอง" }, 409);
      setLast("closed_until", want === "open" ? 0 : want === "paused" ? PAUSED_UNTIL : dayCloseAt(h, t));
    } else {
      setLast("is_open", want === "open" ? 1 : 0);
      setLast("closed_until", want === "paused" ? PAUSED_UNTIL : 0);
    }
  }
  for (const k of ["accept_pickup", "accept_delivery", "accept_dinein", "payshop_pickup", "payshop_dinein"]) if (k in b) set(k, b[k] ? 1 : 0);
  if ("payshop_enabled" in b) {
    if (b.payshop_enabled && !s.payshop_qr_key) return c.json({ error: "ใส่รูป QR ถุงเงินของร้านก่อนเปิดจ่ายผ่านเป๋าตัง" }, 400);
    set("payshop_enabled", b.payshop_enabled ? 1 : 0);
  }
  // หมวดหน้าแรก: ว่าง = กลับไปจัดให้จากเมนู
  if ("food_groups" in b) {
    const groups = pickedGroups(b.food_groups);
    set("food_groups", groups ? JSON.stringify(groups) : null);
  }
  if ("cuisine" in b) set("cuisine", isCuisine(b.cuisine) ? b.cuisine : null);
  if ("prep_minutes" in b) set("prep_minutes", Math.min(120, Math.max(1, Math.round(Number(b.prep_minutes) || 15))));
  if ("queue_minutes" in b) set("queue_minutes", Math.min(30, Math.max(1, Math.round(Number(b.queue_minutes) || 3))));
  if ("slot_capacity" in b) set("slot_capacity", Math.min(50, Math.max(0, Math.round(Number(b.slot_capacity) || 0))));
  if ("queue_auto" in b) set("queue_auto", b.queue_auto ? 1 : 0);
  if ("delivery_config" in b) set("delivery_config", JSON.stringify(parseDeliveryConfig(JSON.stringify(b.delivery_config))));
  // วันหยุดร้าน: ทิ้งช่วงที่จบแล้ว/ไกลเกิน 1 ปี · ว่าง = ไม่มีวันหยุด
  if ("closures" in b) set("closures", JSON.stringify(cleanClosures(keepExtras(b.closures, parseClosures(s.closures ?? null)), now())));
  if (!sets.length) return c.json({ shop: viewFor(c, s) });
  await c.env.DB.prepare(`UPDATE shops SET ${sets.join(", ")} WHERE id = ?`)
    .bind(...vals, s.id)
    .run();
  const after = (await myShop(c))!;
  // บัญชีรับเงินเปลี่ยน: เก็บประวัติและแจ้งเจ้าของทุกเครื่อง (ครั้งแรกที่ตั้งก็เก็บ)
  const [was, is] = [s, after].map((x) => ({ id: x.promptpay_id ?? "", name: x.promptpay_name ?? "" }));
  if (("promptpay_id" in b || "promptpay_name" in b) && !samePayout(was, is)) {
    await forgetPayees(c.env, s.id);
    await logPayoutChange(c, s, { kind: "promptpay", old_id: was.id, new_id: is.id, old_name: was.name, new_name: is.name });
  }
  return c.json({ shop: viewFor(c, after) });
});

/** ตรวจสลิปลูกค้ากับธนาคาร: สถานะและจำนวนที่ใช้เดือนนี้ (เจ้าของเท่านั้น) */
shop.get("/slip-bank", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  if (!seesMoney(c)) return c.json({ error: "ไม่มีสิทธิ์" }, 403);
  return c.json(await shopBankUse(c.env, s));
});
shop.post("/slip-bank", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  if (!seesMoney(c)) return c.json({ error: "ไม่มีสิทธิ์" }, 403);
  const { on } = await c.req.json<{ on?: unknown }>().catch(() => ({}) as { on?: unknown });
  const use = await shopBankUse(c.env, s);
  if (on === true && !use.available) return c.json({ error: "ตอนนี้ยังเปิดตรวจกับธนาคารไม่ได้" }, 409);
  await c.env.DB.prepare("UPDATE shops SET slip_bank = ? WHERE id = ?")
    .bind(on === true ? 1 : 0, s.id)
    .run();
  return c.json({ ...use, on: on === true });
});

/** ประวัติบัญชีรับเงิน 10 ครั้งล่าสุด (เจ้าของเท่านั้น) */
shop.get("/payout-history", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  if (!seesMoney(c)) return c.json({ error: "ไม่มีสิทธิ์" }, 403);
  return c.json({ changes: await payoutHistory(c.env, s.id) });
});

// โหมดยุ่ง: บวกเวลาทำ 1 ชม. / พักร้านส่ง / กลับปกติ (เจ้าของ + พนักงานหน้าร้าน)
shop.post("/busy", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const u = busyUpdate(await c.req.json().catch(() => null), now());
  if ("error" in u) return c.json(u, 400);
  if ("delivery_pause_until" in u && u.delivery_pause_until && !s.accept_delivery) return c.json({ error: "ร้านไม่ได้เปิดรับวิธีร้านส่ง" }, 409);
  const cols = Object.keys(u);
  await c.env.DB.prepare(`UPDATE shops SET ${cols.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`)
    .bind(...cols.map((k) => u[k as keyof typeof u]), s.id)
    .run();
  return c.json({ shop: viewFor(c, (await myShop(c))!) });
});

/** ตั้งร้านให้ครบ: อะไรทำแล้วบ้าง (หน้าออเดอร์โชว์จนกว่าจะครบ) · auto = หมวดที่ระบบจัดให้จากชื่อเมนู */
shop.get("/setup", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const { results } = await c.env.DB.prepare("SELECT name, image_key FROM menu_items WHERE shop_id = ? AND deleted_at IS NULL").bind(s.id).all<{
    name: string;
    image_key: string | null;
  }>();
  const names = results.map((m) => m.name);
  const photos = results.filter((m) => m.image_key).length;
  return c.json({
    menus: results.length,
    photos,
    auto: groupsOf({ cuisine: s.cuisine }, names),
    steps: {
      cover: Boolean(s.image_key),
      menu: results.length > 0,
      photos: results.length > 0 && photos * 2 >= results.length,
      hours: parseHours(s.hours ?? null).auto,
      groups: groupsOf(s, names).length > 0,
    },
  });
});

// ---------- รูปหน้าร้าน / รูปเมนู ----------

shop.post("/image", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const img = await readImage(c);
  if ("error" in img) return c.json(img, 400);
  const key = `images/shop/${s.id}/${img.hash.slice(0, 24)}.${img.type.split("/")[1]}`;
  await putSlip(c.env, key, img.buf, img.type);
  if (img.thumb) await putSlip(c.env, thumbKeyFor(key, img.thumb.type), img.thumb.buf, img.thumb.type);
  await c.env.DB.prepare("UPDATE shops SET image_key = ? WHERE id = ?").bind(key, s.id).run();
  if (s.image_key && s.image_key !== key) await deleteImage(c.env, s.image_key); // รูปเก่าไม่มีใครใช้แล้ว
  return c.json({ image_url: `/api/img/${key}` });
});

shop.post("/menu/items/:id/image", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const img = await readImage(c);
  if ("error" in img) return c.json(img, 400);
  const key = `images/menu/${s.id}/${img.hash.slice(0, 24)}.${img.type.split("/")[1]}`;
  const old = await c.env.DB.prepare("SELECT image_key FROM menu_items WHERE id = ? AND shop_id = ?")
    .bind(c.req.param("id"), s.id)
    .first<{ image_key: string | null }>();
  if (!old) return c.json({ error: "ไม่พบเมนู" }, 404);
  await putSlip(c.env, key, img.buf, img.type);
  if (img.thumb) await putSlip(c.env, thumbKeyFor(key, img.thumb.type), img.thumb.buf, img.thumb.type);
  await c.env.DB.prepare("UPDATE menu_items SET image_key = ? WHERE id = ? AND shop_id = ?").bind(key, c.req.param("id"), s.id).run();
  await deleteOldMenuImage(c.env, old.image_key, key);
  return c.json({ image_url: `/api/img/${key}` });
});

/** ลบรูปเมนูเก่าเมื่อเปลี่ยนรูป ถ้าไม่มีเมนูอื่นใช้รูปเดียวกันอยู่ */
async function deleteOldMenuImage(env: Env, oldKey: string | null, newKey: string) {
  if (!oldKey || oldKey === newKey) return;
  const used = await env.DB.prepare("SELECT 1 FROM menu_items WHERE image_key = ? LIMIT 1").bind(oldKey).first();
  if (!used) await deleteImage(env, oldKey);
}

// ---------- เมนู ----------
shop.get("/menu", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const [cats, items, ings, out] = await Promise.all([
    c.env.DB.prepare("SELECT id, name, sort FROM menu_categories WHERE shop_id = ? ORDER BY sort, name").bind(s.id).all(),
    c.env.DB.prepare("SELECT * FROM menu_items WHERE shop_id = ? AND deleted_at IS NULL ORDER BY sort, name").bind(s.id).all<any>(),
    c.env.DB.prepare("SELECT id, name, available FROM ingredients WHERE shop_id = ? ORDER BY sort, name").bind(s.id).all(),
    outIngredients(c.env, [s.id]),
  ]);
  return c.json({
    categories: cats.results,
    // available = ร้านกดเปิด/ปิดเอง · sellable = ขายได้จริงหลังคิดวัตถุดิบแล้ว
    items: items.results.map((i: any) => {
      const st = stockItem(i, out);
      return { ...st, available: i.available, sellable: st.available, image_url: imageUrl(i.image_key) };
    }),
    ingredients: ings.results,
    // หมวดที่ร้านยังไม่มี เรียงตามเมนูของร้าน
    category_ideas: categoryIdeas(
      (cats.results as { name: string }[]).map((x) => x.name),
      items.results.map((i: any) => i.name)
    ),
    cuisines: CUISINES,
  });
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

shop.patch("/menu/categories/:id", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const b = await c.req.json<Record<string, unknown>>();
  const id = c.req.param("id");
  if (b.deleted) {
    // เมนูไม่หาย แค่ไม่มีหมวด
    const [, r] = await c.env.DB.batch([
      c.env.DB.prepare("UPDATE menu_items SET category_id = NULL WHERE category_id = ? AND shop_id = ?").bind(id, s.id),
      c.env.DB.prepare("DELETE FROM menu_categories WHERE id = ? AND shop_id = ?").bind(id, s.id),
    ]);
    return r.meta.changes ? c.json({ ok: true }) : c.json({ error: "ไม่พบหมวด" }, 404);
  }
  const name = str(b.name, 40);
  if (!name) return c.json({ error: "กรุณาใส่ชื่อหมวด" }, 400);
  const r = await c.env.DB.prepare("UPDATE menu_categories SET name = ? WHERE id = ? AND shop_id = ?").bind(name, id, s.id).run();
  return r.meta.changes ? c.json({ ok: true }) : c.json({ error: "ไม่พบหมวด" }, 404);
});

const MAX_BULK = 300;
const idList = (v: unknown) => (Array.isArray(v) ? [...new Set(v.map((x) => str(x, 40)).filter(Boolean))].slice(0, MAX_BULK + 1) : []);

/** เรียงลำดับใหม่: ส่ง id ครบตามลำดับที่ต้องการ · items หรือ categories */
shop.put("/menu/order", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const b = await c.req.json<Record<string, unknown>>();
  const table = "categories" in b ? "menu_categories" : "menu_items";
  const ids = idList("categories" in b ? b.categories : b.items);
  if (!ids.length || ids.length > MAX_BULK) return c.json({ error: "ลำดับไม่ถูกต้อง" }, 400);
  await c.env.DB.prepare(
    `UPDATE ${table} SET sort = (SELECT key FROM json_each(?1) WHERE value = ${table}.id) WHERE shop_id = ?2 AND id IN (SELECT value FROM json_each(?1))`
  )
    .bind(JSON.stringify(ids), s.id)
    .run();
  return c.json({ ok: true });
});

/** แก้หลายเมนูพร้อมกัน: available · category_id · price_add (สตางค์ บวกหรือลบ) · deleted (false = เลิกลบ) */
shop.patch("/menu/bulk", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const b = await c.req.json<Record<string, unknown>>();
  const ids = idList(b.ids);
  if (!ids.length) return c.json({ error: "เลือกเมนูก่อน" }, 400);
  if (ids.length > MAX_BULK) return c.json({ error: `แก้ได้ครั้งละไม่เกิน ${MAX_BULK} เมนู` }, 400);
  const sets: string[] = [];
  const vals: unknown[] = [];
  const where = b.deleted === false ? "" : " AND deleted_at IS NULL";
  if ("available" in b) (sets.push("available = ?"), vals.push(b.available ? 1 : 0));
  if ("deleted" in b) (sets.push("deleted_at = ?"), vals.push(b.deleted ? now() : null));
  if ("category_id" in b) {
    const cat = str(b.category_id, 40) || null;
    if (cat && !(await c.env.DB.prepare("SELECT 1 FROM menu_categories WHERE id = ? AND shop_id = ?").bind(cat, s.id).first()))
      return c.json({ error: "ไม่พบหมวด" }, 404);
    (sets.push("category_id = ?"), vals.push(cat));
  }
  const json = JSON.stringify(ids);
  if ("price_add" in b) {
    const add = Number(b.price_add);
    if (!Number.isInteger(add) || !add) return c.json({ error: "ราคาไม่ถูกต้อง" }, 400);
    const low = await c.env.DB.prepare(
      "SELECT name FROM menu_items WHERE shop_id = ? AND deleted_at IS NULL AND price + ? < 0 AND id IN (SELECT value FROM json_each(?)) LIMIT 1"
    )
      .bind(s.id, add, json)
      .first<{ name: string }>();
    if (low) return c.json({ error: `${low.name} ราคาจะติดลบ` }, 400);
    (sets.push("price = price + ?"), vals.push(add));
  }
  if (!sets.length) return c.json({ ok: true, changed: 0 });
  const r = await c.env.DB.prepare(`UPDATE menu_items SET ${sets.join(", ")} WHERE shop_id = ?${where} AND id IN (SELECT value FROM json_each(?))`)
    .bind(...vals, s.id, json)
    .run();
  return c.json({ ok: true, changed: r.meta.changes });
});

/** เปิดขายทุกอย่างที่หมด: เมนูที่ปิดไว้และวัตถุดิบที่หมด */
shop.post("/menu/reopen", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE menu_items SET available = 1 WHERE shop_id = ? AND available = 0 AND deleted_at IS NULL").bind(s.id),
    c.env.DB.prepare("UPDATE ingredients SET available = 1 WHERE shop_id = ? AND available = 0").bind(s.id),
  ]);
  return c.json({ ok: true });
});

/** ราคาเมนูเป็นสตางค์ · 0 = ฟรี (เจ้าของตัดสิน 26 ธ.ค. 2569) · ไม่ได้ใส่มา = ผิด ไม่ใช่ฟรี */
const menuPrice = (v: unknown) => (v == null || v === "" ? NaN : Math.round(Number(v)));

shop.post("/menu/items", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const b = await c.req.json<Record<string, unknown>>();
  const name = str(b.name, 80);
  const price = menuPrice(b.price);
  if (!name) return c.json({ error: "กรุณาใส่ชื่อเมนู" }, 400);
  if (!Number.isInteger(price) || price < 0) return c.json({ error: "ราคาไม่ถูกต้อง" }, 400);
  const options = cleanOptions(b.options);
  if (!options) return c.json({ error: "ตัวเลือกเมนูไม่ถูกต้อง" }, 400);
  const ings = await namedIngredients(c.env, s.id, b.ingredient_names);
  if ("error" in ings) return c.json(ings, 400);
  const id = newId();
  await c.env.DB.prepare(
    "INSERT INTO menu_items (id, shop_id, category_id, name, description, price, sort, options, ingredients, available) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  )
    .bind(
      id,
      s.id,
      str(b.category_id, 40) || null,
      name,
      str(b.description, 200),
      price,
      now(),
      JSON.stringify(options),
      JSON.stringify(ings.ids ?? []),
      b.available === false ? 0 : 1
    )
    .run();
  return c.json({ id });
});

shop.patch("/menu/items/:id", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const b = await c.req.json<Record<string, unknown>>();
  const sets: string[] = [];
  const vals: unknown[] = [];
  if ("name" in b && str(b.name, 80)) (sets.push("name = ?"), vals.push(str(b.name, 80)));
  if ("price" in b) {
    const p = menuPrice(b.price);
    if (!Number.isInteger(p) || p < 0) return c.json({ error: "ราคาไม่ถูกต้อง" }, 400);
    (sets.push("price = ?"), vals.push(p));
  }
  if ("available" in b) (sets.push("available = ?"), vals.push(b.available ? 1 : 0));
  if ("description" in b) (sets.push("description = ?"), vals.push(str(b.description, 200)));
  if ("options" in b) {
    const options = cleanOptions(b.options);
    if (!options) return c.json({ error: "ตัวเลือกเมนูไม่ถูกต้อง" }, 400);
    (sets.push("options = ?"), vals.push(JSON.stringify(options)));
  }
  if ("category_id" in b) (sets.push("category_id = ?"), vals.push(str(b.category_id, 40) || null));
  if ("ingredients" in b) {
    const ids = cleanIds(b.ingredients);
    if (!ids) return c.json({ error: "วัตถุดิบไม่ถูกต้อง" }, 400);
    (sets.push("ingredients = ?"), vals.push(JSON.stringify(ids)));
  }
  if ("ingredient_names" in b) {
    const ings = await namedIngredients(c.env, s.id, b.ingredient_names);
    if ("error" in ings) return c.json(ings, 400);
    (sets.push("ingredients = ?"), vals.push(JSON.stringify(ings.ids ?? [])));
  }
  if ("deleted" in b && b.deleted) (sets.push("deleted_at = ?"), vals.push(now()));
  if (!sets.length) return c.json({ ok: true });
  const r = await c.env.DB.prepare(`UPDATE menu_items SET ${sets.join(", ")} WHERE id = ? AND shop_id = ?`)
    .bind(...vals, c.req.param("id"), s.id)
    .run();
  if (!r.meta.changes) return c.json({ error: "ไม่พบเมนู" }, 404);
  return c.json({ ok: true });
});

// ---------- วัตถุดิบ (หมด = เมนู/ตัวเลือกที่ผูกไว้หมดตาม) ----------
const ingredientId = () => newId().replace(/-/g, "").slice(0, 20);

/** รายชื่อสำเร็จรูปให้แตะเลือก · for = ชื่อเมนู (ขอคำแนะนำ) · have = ชื่อที่ร้านมีแล้ว */
shop.get("/ingredient-names", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const { results } = await c.env.DB.prepare("SELECT name FROM ingredients WHERE shop_id = ?").bind(s.id).all<{ name: string }>();
  const own = new Set(results.map((x) => sameKey(x.name)));
  const suggest = suggestIngredients((c.req.query("for") ?? "").slice(0, 80));
  return c.json({
    groups: INGREDIENT_NAMES.map((g) => ({ ...g, names: g.names.filter((n) => !own.has(sameKey(n.name))) })).filter((g) => g.names.length),
    // ร้านมีของเดียวกันในชื่ออื่นอยู่แล้ว = แนะนำด้วยชื่อที่ร้านใช้
    suggest: suggest.map((n) => results.find((x) => sameKey(x.name) === sameKey(n))?.name ?? n),
  });
});

const MAX_INGREDIENTS = 60;
/** หาวัตถุดิบตามชื่อ ที่ยังไม่มีสร้างให้ (ของเดียวกันคนละชื่อไม่สร้างซ้ำ) · คืน id ตามลำดับชื่อ */
async function ingredientsByName(env: AppEnv["Bindings"], shopId: string, names: string[]): Promise<{ ids: string[]; added: number } | null> {
  const { results } = await env.DB.prepare("SELECT id, name FROM ingredients WHERE shop_id = ? ORDER BY sort").bind(shopId).all<{ id: string; name: string }>();
  // ชื่อตรงตัวมาก่อน (ร้านอาจมี "หมูบด" กับ "หมูสับ" แยกกันไว้ตั้งแต่เดิม)
  const exact = new Map(results.map((x) => [x.name, x.id]));
  const same = new Map<string, string>();
  for (const x of results) if (!same.has(sameKey(x.name))) same.set(sameKey(x.name), x.id);
  const ids: string[] = [];
  const add: D1PreparedStatement[] = [];
  for (const name of names) {
    let id = exact.get(name) ?? same.get(sameKey(name));
    if (!id) {
      id = ingredientId();
      same.set(sameKey(name), id);
      add.push(
        env.DB.prepare("INSERT INTO ingredients (id, shop_id, name, sort, created_at) VALUES (?, ?, ?, ?, ?)").bind(id, shopId, name, now() + add.length, now())
      );
    }
    if (!ids.includes(id)) ids.push(id);
  }
  if (results.length + add.length > MAX_INGREDIENTS) return null;
  if (add.length) await env.DB.batch(add);
  return { ids, added: add.length };
}

/** ชื่อวัตถุดิบที่มากับฟอร์มเมนู (ไม่เกิน 8) · ที่ร้านยังไม่มีสร้างให้ */
async function namedIngredients(env: AppEnv["Bindings"], shopId: string, raw: unknown): Promise<{ ids?: string[] } | { error: string }> {
  if (raw == null) return {};
  if (!Array.isArray(raw)) return { error: "วัตถุดิบไม่ถูกต้อง" };
  const names = [...new Set(raw.map((x) => str(x, 40)).filter(Boolean))];
  if (names.length > 8) return { error: "เมนูหนึ่งเลือกวัตถุดิบได้ไม่เกิน 8 อย่าง" };
  const r = names.length ? await ingredientsByName(env, shopId, names) : { ids: [] };
  return r ? { ids: r.ids } : { error: `วัตถุดิบได้ไม่เกิน ${MAX_INGREDIENTS} รายการ` };
}

/**
 * เพิ่มวัตถุดิบ: name = ทีละอย่าง · names = หลายอย่าง
 * names + set_item = เมนูนี้ใช้ตามรายการนี้พอดี · names + item_ids = เพิ่มเข้าเมนูที่เลือก (เมนูหนึ่งได้ไม่เกิน 8)
 */
shop.post("/ingredients", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const b = await c.req.json<Record<string, unknown>>();
  const many = Array.isArray(b.names);
  const names = [...new Set((many ? (b.names as unknown[]) : [b.name]).map((x) => str(x, 40)).filter(Boolean))].slice(0, MAX_INGREDIENTS + 1);
  const setItem = str(b.set_item, 40);
  if (!names.length && !setItem) return c.json({ error: "กรุณาใส่ชื่อวัตถุดิบ" }, 400);
  if (setItem && names.length > 8) return c.json({ error: "เมนูหนึ่งเลือกวัตถุดิบได้ไม่เกิน 8 อย่าง" }, 400);
  const itemIds = setItem ? [setItem] : Array.isArray(b.item_ids) ? [...new Set(b.item_ids.map((x) => str(x, 40)).filter(Boolean))].slice(0, 300) : [];
  const { results: items } = itemIds.length
    ? await c.env.DB.prepare("SELECT id, ingredients FROM menu_items WHERE shop_id = ? AND deleted_at IS NULL")
        .bind(s.id)
        .all<{ id: string; ingredients: string | null }>()
    : { results: [] };
  const chosen = items.filter((i) => itemIds.includes(i.id));
  if (setItem && !chosen.length) return c.json({ error: "ไม่พบเมนู" }, 404);
  const r = await ingredientsByName(c.env, s.id, names);
  if (!r) return c.json({ error: `วัตถุดิบได้ไม่เกิน ${MAX_INGREDIENTS} รายการ` }, 400);
  const links = chosen.map((i) => {
    const ids = setItem ? r.ids : [...new Set([...parseIds(i.ingredients), ...r.ids])].slice(0, 8);
    return c.env.DB.prepare("UPDATE menu_items SET ingredients = ? WHERE id = ? AND shop_id = ?").bind(JSON.stringify(ids), i.id, s.id);
  });
  if (links.length) await c.env.DB.batch(links);
  return c.json({ id: r.ids[0], ids: r.ids, added: r.added });
});

shop.patch("/ingredients/:id", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const b = await c.req.json<Record<string, unknown>>();
  const id = c.req.param("id");
  if (b.deleted) {
    // ลบแล้ว id ที่ค้างในเมนู/ตัวเลือกถือว่า "มีของ" (ไม่ทำให้เมนูหมด)
    const r = await c.env.DB.prepare("DELETE FROM ingredients WHERE id = ? AND shop_id = ?").bind(id, s.id).run();
    return r.meta.changes ? c.json({ ok: true }) : c.json({ error: "ไม่พบวัตถุดิบ" }, 404);
  }
  const sets: string[] = [];
  const vals: unknown[] = [];
  if ("available" in b) (sets.push("available = ?"), vals.push(b.available ? 1 : 0));
  if ("name" in b && str(b.name, 40)) (sets.push("name = ?"), vals.push(str(b.name, 40)));
  if (!sets.length) return c.json({ ok: true });
  const r = await c.env.DB.prepare(`UPDATE ingredients SET ${sets.join(", ")} WHERE id = ? AND shop_id = ?`)
    .bind(...vals, id, s.id)
    .run();
  return r.meta.changes ? c.json({ ok: true }) : c.json({ error: "ไม่พบวัตถุดิบ" }, 404);
});

// ---------- ออเดอร์ของร้าน ----------
/** ตัวเลขที่เปลี่ยนช้า (ออเดอร์สำเร็จเดือนนี้ → ขั้นค่าแพลตฟอร์ม, คืนเงินค้าง): แคชในหน่วยความจำ 2 นาทีต่อร้าน */
const SLOW_TTL_MS = 120_000;
const slowCache = new Map<string, { until: number; v: { month_completed: number; refunds_pending: number } }>();
async function shopSlowStats(env: AppEnv["Bindings"], shopId: string) {
  const hit = slowCache.get(shopId);
  if (hit && hit.until > Date.now()) return hit.v;
  const row = await env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM orders WHERE shop_id = ?1 AND created_at >= ?2 AND status = 'completed') AS month_completed,
       (SELECT COUNT(*) FROM refunds r JOIN orders o ON o.id = r.order_id WHERE r.status = 'awaiting_transfer' AND o.shop_id = ?1) AS refunds_pending`
  )
    .bind(shopId, monthStart())
    .first<{ month_completed: number; refunds_pending: number }>();
  const v = { month_completed: row?.month_completed ?? 0, refunds_pending: row?.refunds_pending ?? 0 };
  if (slowCache.size > 2000) slowCache.clear();
  slowCache.set(shopId, { until: Date.now() + SLOW_TTL_MS, v });
  return v;
}

shop.get("/orders", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const today = new Date(Date.now() + 7 * 3600 * 1000);
  today.setUTCHours(0, 0, 0, 0);
  const dayStart = today.getTime() / 1000 - 7 * 3600;
  const t = now();
  // 5 ส่วนไม่ขึ้นต่อกัน → ถามพร้อมกัน (หน้าออเดอร์ร้านเรียกซ้ำตลอด)
  const [asks, board, chats, todayRow, slow, { results: walkins }] = await Promise.all([
    c.var.help ? [] : shopAsks(c.env, s.id, t, shortName).catch(() => []), // ฐานแชทล่ม: หน้าออเดอร์ยังต้องเปิดได้
    loadShopOrders(c.env, s.id, "board", t - RECENT_SEC),
    loadShopOrders(c.env, s.id, "chats", t),
    // ยอดวันนี้: อ่านเฉพาะออเดอร์ 2 วันล่าสุด (จ่ายวันนี้ = สร้างไม่เกินเมื่อวาน เพราะ QR หมดอายุในไม่กี่นาที)
    c.env.DB.prepare(
      `SELECT
         SUM(CASE WHEN created_at >= ?1 AND status NOT IN ('cancelled','pending_payment','awaiting_slip') THEN 1 ELSE 0 END) AS today,
         SUM(CASE WHEN paid_at >= ?1 AND status NOT IN ('rejected','cancelled') THEN total ELSE 0 END) AS sales_today
       FROM orders WHERE shop_id = ?2 AND created_at >= ?3`
    )
      .bind(dayStart, s.id, dayStart - 86400)
      .first<{ today: number; sales_today: number }>(),
    isStaffOnly(c) ? null : shopSlowStats(c.env, s.id),
    c.env.DB.prepare(
      `SELECT id, queue_no, dine_in, items, total, note, status, created_at, updated_at FROM walkin_tickets
       WHERE shop_id = ? AND (status IN ('waiting','ready') OR (status = 'done' AND updated_at > ?)) ORDER BY queue_no`
    )
      .bind(s.id, now() - 6 * 3600)
      .all<WalkinRow>(),
  ]);
  const view = { prices: seesMoney(c), courierName: shortName };
  const stats = { today: todayRow?.today ?? 0, sales_today: todayRow?.sales_today ?? 0, month_completed: slow?.month_completed ?? 0 };
  return c.json({
    walkins: walkins.map(walkinView),
    orders: shopOrderViews(board, view),
    // มีแชทแต่ไม่อยู่หน้าออเดอร์ (ยังไม่จ่าย ยกเลิก จบเกิน 6 ชม.) · แยกช่องไว้: แอปร้านรุ่นเก่าไม่รู้จัก จึงไม่เอาไปขึ้นบอร์ด
    chats: chatOnlyViews(chats, view),
    // ลูกค้าทักก่อนสั่ง (GET /shop/asks/:id)
    asks,
    stats: isStaffOnly(c)
      ? // พนักงานไม่เห็นยอดเงิน ค่าแพลตฟอร์ม และเรื่องคืนเงิน
        { today: stats?.today ?? 0, sales_today: null, month_completed: null, platform: null, refunds_pending: 0 }
      : {
          today: stats?.today ?? 0,
          sales_today: stats?.sales_today ?? 0,
          month_completed: stats?.month_completed ?? 0,
          platform: platformTier(stats?.month_completed ?? 0),
          refunds_pending: slow?.refunds_pending ?? 0,
        },
  });
});

// ออเดอร์ที่จบแล้วของวันนี้ทั้งวัน (หน้า "เสร็จ") · แยกจาก /orders ที่โหลดซ้ำทุก 5 วินาที แอปเรียกเฉพาะตอนเปิดหน้านี้
shop.get("/orders/done", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const since = doneSince(now());
  const [done, { results: walkins }] = await Promise.all([
    loadShopOrders(c.env, s.id, "done", since),
    c.env.DB.prepare(
      `SELECT id, queue_no, dine_in, items, total, note, status, created_at, updated_at FROM walkin_tickets
       WHERE shop_id = ? AND status = 'done' AND updated_at > ? ORDER BY updated_at DESC LIMIT ${DONE_MAX}`
    )
      .bind(s.id, since)
      .all<WalkinRow>(),
  ]);
  return c.json({
    since,
    // จบล่าสุดก่อน
    orders: shopOrderViews(done, { prices: seesMoney(c), courierName: shortName }).sort((a, b) => b.updated_at - a.updated_at),
    walkins: walkins.map(walkinView),
  });
});

// สายสดของร้าน: ออเดอร์ แชท หรือเมนูเปลี่ยน = ทุกเครื่องของร้านรู้ทันที (docs/CHAT-REALTIME.md)
shop.get("/live/ws", async (c) => (c.var.staff ? openRoom(c, shopRoom(c.var.staff.shopId), "shop") : c.json({ error: "ยังไม่มีร้าน" }, 404)));

// ตัวเลขบนแถบเมนู (ออเดอร์ใหม่รอตรวจสลิป, ข้อความยังไม่อ่าน) — เบากว่าโหลดออเดอร์ทั้งหมด
shop.get("/badges", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const staff = isStaffOnly(c);
  const t = now();
  // 3 อย่างไม่ขึ้นต่อกัน → ถามพร้อมกัน (ร้านเรียกทุก 15 วินาที)
  const [ask_unread, r, support_unread, refunds_pending, alerts] = await Promise.all([
    shopAskUnread(c.env, s.id, t).catch(() => 0),
    // ข้อความยังไม่อ่าน: ชุดเดียวกับรายการในเมนูแชท (orders + chats ของ GET /orders) ตัวเลขกับรายการจึงตรงกันเสมอ
    c.env.DB.prepare(`WITH ids AS (${shopChatIds}) SELECT o.id, o.chat_seen_shop, o.status FROM ids JOIN orders o ON o.id = ids.id`)
      .bind(s.id, t - RECENT_SEC, t)
      .all<{ id: string; chat_seen_shop: number | null; status: string }>()
      .then(async ({ results }) => {
        const chats = await orderChats(
          c.env,
          results.map((o) => ({ id: o.id, seen: o.chat_seen_shop, cleared: 0 })),
          "customer"
        );
        return { new_orders: results.filter((o) => o.status === "slip_review").length, chat_unread: [...chats.values()].reduce((n, x) => n + x.unread, 0) };
      }),
    staff ? 0 : supportUnreadForShop(c.env, s.id).catch(() => 0),
    // ตัวเลขบนเมนู "คืนเงินลูกค้า" (ใช้ค่าที่แคชไว้กับหน้าออเดอร์ ไม่เพิ่มคิวรีทุก 15 วินาที)
    staff ? 0 : shopSlowStats(c.env, s.id).then((x) => x.refunds_pending),
    // แท็บ "แจ้งเตือน": นับแบบเดียวกับ unread ของ /me
    c.env.DB.prepare(`SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND read_at IS NULL AND created_at > ?${inboxScope(c.req.url)}`)
      .bind(c.var.user!.id, t - INBOX_DAYS * 86400)
      .first<{ n: number }>()
      .catch(() => null),
  ]);
  return c.json({
    new_orders: r.new_orders,
    chat_unread: r.chat_unread,
    ask_unread,
    support_unread,
    refunds_pending,
    alerts_unread: alerts?.n ?? 0,
  });
});

// ---------- คิวลูกค้าหน้าร้าน (ร้านออกคิวเอง จ่ายที่ร้าน ระบบไม่เกี่ยวกับเงิน) ----------
type WalkinRow = {
  id: string;
  queue_no: number;
  dine_in: number;
  items: string;
  total: number;
  note: string | null;
  status: "waiting" | "ready" | "done" | "cancelled";
  created_at: number;
  updated_at: number;
};

function walkinView(w: WalkinRow) {
  let items: { name: string; qty: number }[] = [];
  try {
    items = JSON.parse(w.items);
  } catch {
    items = [];
  }
  return { ...w, dine_in: Boolean(w.dine_in), items };
}

shop.post("/walkins", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const b = await c.req.json<Record<string, unknown>>();
  const lines = (Array.isArray(b.items) ? b.items : [])
    .map((l: any) => ({ id: String(l?.id ?? ""), qty: Math.round(Number(l?.qty)) }))
    .filter((l) => l.id && Number.isInteger(l.qty) && l.qty > 0 && l.qty <= 50)
    .slice(0, 30);
  if (!lines.length) return c.json({ error: "เลือกเมนูอย่างน้อย 1 รายการ" }, 400);
  const { results: menu } = await c.env.DB.prepare(
    `SELECT id, name, price FROM menu_items WHERE shop_id = ? AND deleted_at IS NULL AND id IN (${lines.map(() => "?").join(",")})`
  )
    .bind(s.id, ...lines.map((l) => l.id))
    .all<{ id: string; name: string; price: number }>();
  const byId = new Map(menu.map((m) => [m.id, m]));
  const items = lines.flatMap((l) => (byId.has(l.id) ? [{ name: byId.get(l.id)!.name, qty: l.qty, price: byId.get(l.id)!.price }] : []));
  if (!items.length) return c.json({ error: "ไม่พบเมนูที่เลือก" }, 400);
  const total = items.reduce((sum, i) => sum + i.price * i.qty, 0);
  const id = newId();
  const t = now();
  await c.env.DB.batch([
    bumpQueue(c.env, s.id, t),
    c.env.DB.prepare(
      `INSERT INTO walkin_tickets (id, shop_id, queue_no, dine_in, items, total, note, status, created_at, updated_at)
       VALUES (?, ?, ${QUEUE_LAST}, ?, ?, ?, ?, 'waiting', ?, ?)`
    ).bind(id, s.id, s.id, bkkDay(t), b.dine_in ? 1 : 0, JSON.stringify(items.map(({ name, qty }) => ({ name, qty }))), total, str(b.note, 100) || null, t, t),
  ]);
  const row = await c.env.DB.prepare("SELECT * FROM walkin_tickets WHERE id = ?").bind(id).first<WalkinRow>();
  return c.json({ walkin: row ? walkinView(row) : null });
});

// waiting → ready (เรียกคิว) → done (ลูกค้ารับแล้ว)
shop.post("/walkins/:id/advance", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const w = await c.env.DB.prepare("SELECT status FROM walkin_tickets WHERE id = ? AND shop_id = ?").bind(c.req.param("id"), s.id).first<{ status: string }>();
  if (!w) return c.json({ error: "ไม่พบคิว" }, 404);
  const next = w.status === "waiting" ? "ready" : w.status === "ready" ? "done" : null;
  if (!next) return c.json({ error: "ไปขั้นต่อไปไม่ได้" }, 409);
  const t = now();
  await c.env.DB.prepare(`UPDATE walkin_tickets SET status = ?, updated_at = ?${next === "ready" ? ", ready_at = ?" : ""} WHERE id = ? AND status = ?`)
    .bind(...(next === "ready" ? [next, t, t, c.req.param("id"), w.status] : [next, t, c.req.param("id"), w.status]))
    .run();
  if (next === "ready") {
    c.executionCtx.waitUntil(notifyNearQueue(c.env, s.id, t));
    c.executionCtx.waitUntil(syncLive(c.env, s.id, t));
  }
  return c.json({ ok: true, status: next });
});

shop.post("/walkins/:id/cancel", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const r = await c.env.DB.prepare(
    "UPDATE walkin_tickets SET status = 'cancelled', updated_at = ? WHERE id = ? AND shop_id = ? AND status IN ('waiting','ready')"
  )
    .bind(now(), c.req.param("id"), s.id)
    .run();
  if (r.meta.changes) c.executionCtx.waitUntil(syncLive(c.env, s.id, now()));
  return r.meta.changes ? c.json({ ok: true }) : c.json({ error: "ยกเลิกคิวนี้ไม่ได้" }, 409);
});

function monthStart(): number {
  const bkk = new Date(Date.now() + 7 * 3600 * 1000);
  return Date.UTC(bkk.getUTCFullYear(), bkk.getUTCMonth(), 1) / 1000 - 7 * 3600;
}

/** แจ้งลูกค้าเมื่อสถานะเปลี่ยน (ทำเบื้องหลัง ไม่ให้ร้านรอ) */
function tellCustomer(c: Context<AppEnv>, o: Order, status: string, reason?: string) {
  const note = statusNote(status, o.code, o.id, reason);
  if (note) c.executionCtx.waitUntil(notify(c.env, o.customer_id, note));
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
  const r = await c.env.DB.prepare("UPDATE orders SET status = 'preparing', paid_at = ?, updated_at = ? WHERE id = ? AND status = 'slip_review'")
    .bind(t, t, f.o.id)
    .run();
  // ลูกค้ายกเลิก หรือคนในร้านกดรับไปก่อนแล้ว
  if (!r.meta.changes) return c.json({ error: ORDER_MOVED }, 409);
  tellCustomer(c, f.o, "preparing");
  c.executionCtx.waitUntil(syncLive(c.env, f.s.id, t));
  // ธนาคารเทียบชื่อผู้รับไม่ได้ แต่ร้านยืนยันว่าเงินเข้า: จำไว้ใช้ครั้งหน้า
  c.executionCtx.waitUntil(learnPayee(c.env, f.s.id, JSON.parse(f.o.slip_check ?? "null"), f.o.customer_id));
  return c.json({ ok: true });
});

/** ตรวจสลิปกับธนาคารอีกครั้ง (ธนาคารยังไม่พบรายการ หรือตอนนั้นระบบธนาคารใช้ไม่ได้) */
shop.post("/orders/:id/recheck-slip", rateLimit("slip-recheck", 20, 600), async (c) => {
  const f = await shopOrder(c);
  if (!f) return c.json({ error: "ไม่พบออเดอร์" }, 404);
  if (f.o.status !== "slip_review") return c.json({ error: "ออเดอร์นี้ไม่ได้รอตรวจสลิป" }, 409);
  const check = JSON.parse(f.o.slip_check ?? "{}");
  const kind = check.rest?.sent && check.rest.state !== "ok" ? "rest" : "order";
  const row = await c.env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(f.o.id).first<Order>();
  const r = await recheckOrder(c.env, row!, kind);
  if (!r.asked) return c.json({ error: "ตอนนี้ตรวจกับธนาคารไม่ได้ เช็กเงินเข้าในแอปธนาคาร" }, 409);
  return c.json({ ok: true, found: r.state === "done" });
});

shop.post("/orders/:id/advance", async (c) => {
  const f = await shopOrder(c);
  if (!f) return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const next = NEXT_STATUS[f.o.method][f.o.status];
  if (!next) return c.json({ error: "ไปขั้นต่อไปไม่ได้" }, 409);
  const t = now();
  // เวลาที่พร้อม (พร้อมรับ/ออกไปส่ง/เสิร์ฟ) ใช้คำนวณนาทีต่อออเดอร์อัตโนมัติ
  const readyNow = ["ready", "delivering", "served"].includes(next);
  const r = await c.env.DB.prepare(
    `UPDATE orders SET status = ?, updated_at = ?${readyNow ? ", ready_at = COALESCE(ready_at, ?)" : ""} WHERE id = ? AND status = ?`
  )
    .bind(...(readyNow ? [next, t, t, f.o.id, f.o.status] : [next, t, f.o.id, f.o.status]))
    .run();
  if (next === "completed" && r.meta.changes) {
    await countCleanOrder(c.env, f.o.customer_id).run();
    // ออเดอร์จากการ์ดโฆษณาสำเร็จ → คิดค่าโฆษณา
    if (f.o.from_ad) await chargeAdOrder(c.env, f.o.id);
    // ชวนเพื่อน: ปิดโค้ดแพลตฟอร์มที่ใช้ + ออกรางวัลให้ผู้ชวน
    if (f.o.invited_by || f.o.platform_code_id) c.executionCtx.waitUntil(onPlatformOrderCompleted(c.env, f.o, t));
  }
  if (r.meta.changes) {
    tellCustomer(c, f.o, next);
    // คิวขยับ → แจ้งลูกค้าที่ใกล้ถึงคิว
    c.executionCtx.waitUntil(notifyNearQueue(c.env, f.s.id, t));
    c.executionCtx.waitUntil(syncLive(c.env, f.s.id, t));
  }
  return c.json({ ok: true, status: next });
});

/** ทีมงานตรวจแล้วว่าเงินเข้าร้าน (orders ที่กำลังแก้) */
const moneyConfirmed = `COALESCE(${unpaidCaseSql("orders.id")}, '') = 'resolved_ok'`;
/** ตั้งธงลูกค้าเฉพาะตอนเรื่องเงินไม่เข้าของออเดอร์นี้ยังเปิดอยู่ ไม่ตั้งซ้ำจากเรื่องที่ทีมงานปิดแล้ว (bind: customer id, order id) */
const FLAG_CUSTOMER = `UPDATE users SET verify_mode = 1, clean_orders_since_flag = 0 WHERE id = ? AND ${unpaidCaseSql("?")} = 'open'`;

/** สลิปผ่านอัตโนมัติ (ระบบรับเงินแทนร้าน) */
function autoPassed(o: Order) {
  try {
    return JSON.parse(o.slip_check ?? "{}").auto_passed === true;
  } catch {
    return false;
  }
}

shop.post("/orders/:id/reject", async (c) => {
  const f = await shopOrder(c);
  if (!f) return c.json({ error: "ไม่พบออเดอร์" }, 404);
  // ยกเลิกได้จนกว่าลูกค้าจะรับ (พร้อมรับแล้วก็ยังยกเลิก+คืนเงินได้ เช่น ของหมดตอนจัด)
  if (!["slip_review", "preparing", "ready"].includes(f.o.status)) return c.json({ error: "ปฏิเสธออเดอร์นี้ไม่ได้แล้ว" }, 409);
  const body = (await c.req.json<Record<string, unknown>>().catch(() => ({}))) as Record<string, unknown>;
  // "ไม่พบเงินเข้า": ตอนรอตรวจสลิป หรือหลังสลิปผ่านอัตโนมัติ (ร้านยังไม่ได้เช็กยอดเอง)
  const notPaid = body.not_paid === true && f.o.total > 0 && (f.o.status === "slip_review" || (f.o.status === "preparing" && autoPassed(f.o)));
  if (notPaid && (await c.env.DB.prepare(`SELECT 1 FROM orders WHERE id = ? AND ${moneyConfirmed}`).bind(f.o.id).first()))
    return c.json({ error: "ทีมงานตรวจแล้วว่าเงินเข้าร้าน ถ้าทำออเดอร์นี้ไม่ได้ ให้เลือกคืนเงินลูกค้า" }, 409);
  const reason = str(body.reason, 120) || (notPaid ? "ร้านตรวจแล้วไม่พบเงินเข้า" : "ร้านปฏิเสธออเดอร์");
  const t = now();
  // เงินออเดอร์ไม่เข้า แต่ส่วนเพิ่มที่ร้านยืนยันว่าเข้าแล้วต้องคืน
  const due = notPaid ? await extrasPaid(c.env, f.o.id, ["paid"]) : await refundDue(c.env, f.o);
  // ทุกคำสั่งในชุดทำเมื่อออเดอร์ยังอยู่สถานะที่อ่านมาเท่านั้น · เปลี่ยนสถานะเป็นคำสั่งสุดท้าย
  // ไม่พบเงินเข้า: ทีมงานต้องยังไม่ได้ตัดสินว่าเงินเข้าด้วย
  const undecided = notPaid ? ` AND NOT ${moneyConfirmed}` : "";
  const still = `EXISTS (SELECT 1 FROM orders WHERE id = ? AND ${statusIn([f.o.status])}${undecided})`;
  const stmts: D1PreparedStatement[] = [];
  // ของหมด: ปิดขายเมนูที่เลือกให้เลย (เฉพาะเมนูของร้านนี้)
  const soldOut = Array.isArray(body.sold_out) ? [...new Set(body.sold_out.filter((x): x is string => typeof x === "string"))].slice(0, 30) : [];
  if (notPaid) {
    // ไม่พบเงินเข้า → ไม่ต้องคืนเงิน แต่เปิดเรื่องให้แอดมินดู และตั้งธงลูกค้า (ถ้าร้านไม่ได้แจ้งผิดบ่อย)
    stmts.push(
      c.env.DB.prepare(
        `INSERT OR IGNORE INTO disputes (id, kind, order_id, shop_id, customer_id, note, created_at) SELECT ?, 'payment_not_received', ?, ?, ?, ?, ? WHERE ${still}`
      ).bind(newId(), f.o.id, f.s.id, f.o.customer_id, reason, t, f.o.id)
    );
    if (((f.s as any).false_reports ?? 0) < 3) stmts.push(c.env.DB.prepare(`${FLAG_CUSTOMER} AND ${still}`).bind(f.o.customer_id, f.o.id, f.o.id));
  }
  if (due > 0) {
    // ลูกค้าโอนมาแล้ว แต่ร้านทำไม่ได้ → เปิดเรื่องคืนเงิน (ร้านโอนคืนเอง เริ่มนับ 24 ชม. เมื่อลูกค้าส่งบัญชี)
    stmts.push(
      c.env.DB.prepare(`INSERT OR IGNORE INTO refunds (id, order_id, amount, reason, created_at, updated_at) SELECT ?, ?, ?, ?, ?, ? WHERE ${still}`).bind(
        newId(),
        f.o.id,
        due,
        reason,
        t,
        t,
        f.o.id
      )
    );
  }
  if (soldOut.length)
    stmts.push(
      c.env.DB.prepare(`UPDATE menu_items SET available = 0 WHERE shop_id = ? AND id IN (${soldOut.map(() => "?").join(",")}) AND ${still}`).bind(
        f.s.id,
        ...soldOut,
        f.o.id
      )
    );
  stmts.push(
    c.env.DB.prepare(`UPDATE orders SET status = 'rejected', reject_reason = ?, updated_at = ? WHERE id = ? AND status = ?${undecided}`).bind(
      reason,
      t,
      f.o.id,
      f.o.status
    )
  );
  const res = await c.env.DB.batch(stmts);
  if (!res.at(-1)!.meta.changes) return c.json({ error: ORDER_MOVED }, 409);
  tellCustomer(c, f.o, "rejected", reason);
  if (f.o.courier_id) c.executionCtx.waitUntil(notify(c.env, f.o.courier_id, jobGoneNote(f.o.code, "cancelled")));
  c.executionCtx.waitUntil(syncLive(c.env, f.s.id, t));
  // แจ้งแอดมินเฉพาะตอนเปิดเรื่องใหม่จริง (INSERT OR IGNORE ไม่เพิ่มแถว = มีเรื่องอยู่แล้ว)
  if (notPaid && (res[0]?.meta?.changes ?? 0) > 0)
    c.executionCtx.waitUntil(notifyAdmins(c.env, "dispute", disputeNote("payment_not_received", f.o.code), { shopId: f.s.id }));
  return c.json({ ok: true });
});

// ---------- ร้านแจ้ง "ไม่ได้รับเงิน" (หลังยืนยันสลิปไปแล้ว) ----------
shop.post("/orders/:id/not-paid", async (c) => {
  const f = await shopOrder(c);
  if (!f) return c.json({ error: "ไม่พบออเดอร์" }, 404);
  if (!f.o.paid_at) return c.json({ error: "ออเดอร์นี้ยังไม่ได้ยืนยันเงินเข้า" }, 409);
  if (now() - f.o.paid_at > 7 * 86400) return c.json({ error: "แจ้งได้ภายใน 7 วันหลังยืนยัน" }, 409);
  const note = str(((await c.req.json<Record<string, unknown>>().catch(() => ({}))) as Record<string, unknown>).note, 200);
  const t = now();
  const stmts = [
    c.env.DB.prepare(
      "INSERT OR IGNORE INTO disputes (id, kind, order_id, shop_id, customer_id, note, created_at) VALUES (?, 'payment_not_received', ?, ?, ?, ?, ?)"
    ).bind(newId(), f.o.id, f.s.id, f.o.customer_id, note || null, t),
  ];
  // ร้านที่แจ้งผิดบ่อย (>= 3) ต้องรอแอดมินตรวจก่อน ไม่ตั้งธงลูกค้าทันที
  if ((f.s as any).false_reports < 3) stmts.push(c.env.DB.prepare(FLAG_CUSTOMER).bind(f.o.customer_id, f.o.id));
  // อ่านสถานะเรื่องในชุดเดียวกัน: ทีมงานปิดเรื่องแล้ว (แม้ปิดพอดีตอนกด) = ไม่มีอะไรเปลี่ยน
  stmts.push(c.env.DB.prepare(`SELECT ${unpaidCaseSql("?")} AS status`).bind(f.o.id));
  const res = await c.env.DB.batch<{ status: string }>(stmts);
  if (res.at(-1)!.results[0]?.status !== "open") return c.json({ error: "ทีมงานตรวจเรื่องนี้และปิดแล้ว แจ้งซ้ำไม่ได้ ถ้ายังมีปัญหา ทักทีมงานในแชทได้เลย" }, 409);
  // กดซ้ำ = เรื่องเดิม ไม่แจ้งแอดมินอีก
  if ((res[0]?.meta?.changes ?? 0) > 0)
    c.executionCtx.waitUntil(notifyAdmins(c.env, "dispute", disputeNote("payment_not_received", f.o.code), { shopId: f.s.id }));
  return c.json({ ok: true });
});

// ---------- คืนเงิน (ร้านโอนคืนเอง) ----------
shop.get("/refunds", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const { results } = await c.env.DB.prepare(
    `SELECT r.*, o.code FROM refunds r JOIN orders o ON o.id = r.order_id WHERE o.shop_id = ? ORDER BY r.created_at DESC LIMIT 50`
  )
    .bind(s.id)
    .all<Refund & { code: string }>();
  const out = [];
  for (const r of results) out.push({ ...refundForShop(await refreshRefund(c.env, r)), code: r.code });
  return c.json({ refunds: out });
});

shop.post("/refunds/:id/slip", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const r = await c.env.DB.prepare("SELECT r.*, o.code, o.customer_id FROM refunds r JOIN orders o ON o.id = r.order_id WHERE r.id = ? AND o.shop_id = ?")
    .bind(c.req.param("id"), s.id)
    .first<Refund & { code: string; customer_id: string }>();
  if (!r) return c.json({ error: "ไม่พบเรื่องคืนเงิน" }, 404);
  if (r.status !== "awaiting_transfer") return c.json({ error: "ยังไม่ถึงขั้นโอนคืน" }, 409);
  const form = await c.req.formData();
  if (!(form.get("file") instanceof File)) return c.json({ error: "กรุณาแนบสลิปโอนคืน" }, 400);
  const slip = await takeSlip(c.env, form);
  // อ่าน QR ไม่ออก (รูปเก่า/ครอป) ยังส่งได้เหมือนเดิม ลูกค้าเช็กเงินเอง
  if ("error" in slip && !slip.file) return c.json({ error: slip.error }, slip.status);
  const t = now();
  let check: { bank?: BankCheck } | null = null;
  let refKeys: Awaited<ReturnType<typeof slipRefKeys>> | null = null;
  if (!("error" in slip)) {
    const owner = `refund:${r.id}`;
    refKeys = await slipRefKeys(c.env, slip.qr.transRef, slip.hash);
    const used = await findSlipOwner(c.env, refKeys);
    if ((used && used !== owner) || !(await claimSlipRef(c.env, refKeys, owner, t))) return c.json({ error: "สลิปนี้เคยใช้แล้ว ใช้สลิปที่โอนคืนลูกค้ารายนี้" }, 409);
    const to = await refreshRefund(c.env, r);
    const row = await c.env.DB.prepare("SELECT * FROM shops WHERE id = ?").bind(s.id).first<Shop>();
    const bank =
      row && slip.image !== "mismatch"
        ? await askBankForShop(c.env, row, slip.qr, {
            amount: r.amount,
            from: r.created_at,
            until: t,
            kind: "refund",
            to: { no: to.account_no ?? "", name: to.account_name ?? "" },
          })
        : null;
    // ยอดจากธนาคารแน่นอน: โอนคืนไม่ครบต้องโอนให้ครบก่อน
    if (bank?.amount != null && bank.amount < r.amount)
      return c.json({ error: `สลิปนี้โอนจริง ${bank.amount / 100}฿ แต่ต้องคืน ${r.amount / 100}฿ แนบสลิปที่โอนครบ`, code: "refund_short" }, 422);
    if (bank) check = { bank };
  }
  const file = "error" in slip ? slip.file! : slip;
  const key = `refunds/${r.id}/${file.hash}.${file.ext}`;
  await putSlip(c.env, key, file.buf, file.type);
  const sent = await c.env.DB.prepare(
    "UPDATE refunds SET status = 'sent', slip_key = ?, slip_check = ?, updated_at = ? WHERE id = ? AND status = 'awaiting_transfer'"
  )
    .bind(key, check && JSON.stringify(check), t, r.id)
    .run();
  if (!sent.meta.changes) {
    // ลบรูปที่เพิ่งเก็บ และถ้าเรื่องนี้ไม่มีสลิปเลย คืนสลิปให้ใช้ใหม่ได้
    const cur = await c.env.DB.prepare("SELECT slip_key FROM refunds WHERE id = ?").bind(r.id).first<{ slip_key: string | null }>();
    if (cur?.slip_key !== key) await deleteSlip(c.env, key);
    if (refKeys && !cur?.slip_key) await refuseSlipRef(c.env, refKeys, `refund:${r.id}`);
    return c.json({ error: REFUND_MOVED }, 409);
  }
  c.executionCtx.waitUntil(notify(c.env, r.customer_id, refundSentNote(s.name, r.code, r.order_id, r.amount)));
  return c.json({ ok: true });
});

// ---------- โอนคืนส่วนลดจากโค้ดของแอป (เจ้าของร้านเท่านั้น) ----------
// ลูกค้าใช้รหัสชวนเพื่อน/โค้ดรางวัล → ร้านได้เงินน้อยลงเท่าส่วนลด แอปโอนคืนทุกวัน 11:00 (ออเดอร์ก่อนเที่ยงคืน)
shop.get("/payback", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  return c.json(await shopPaybackView(c.env, s.id));
});

// ---------- เรื่องที่ลูกค้าแจ้งปัญหา (ตอบในแชทภายใน 24 ชม. ไม่อย่างนั้นทีมงานเข้ามาช่วย) ----------
shop.get("/problems", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const { results } = await c.env.DB.prepare(
    `SELECT p.id, p.order_id, o.code, p.category, CASE WHEN p.body = '' THEN 'รายละเอียดถูกลบแล้ว' ELSE p.body END AS body, p.status, p.created_at, p.shop_replied_at, p.escalated_at, p.closed_at
     FROM order_problems p JOIN orders o ON o.id = p.order_id WHERE p.shop_id = ? ORDER BY p.status = 'closed', p.created_at DESC LIMIT 50`
  )
    .bind(s.id)
    .all<{ category: keyof typeof PROBLEM_CATEGORIES }>();
  return c.json({ problems: results.map((p) => ({ ...p, category_text: PROBLEM_CATEGORIES[p.category] ?? p.category })) });
});

// ---------- รีวิวของร้าน ----------
shop.get("/reviews", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const { results } = await c.env.DB.prepare(
    `SELECT r.order_id, r.rating, r.body, r.tags, r.reply, r.team_reply, r.created_at, u.name, o.code FROM reviews r
     JOIN users u ON u.id = r.customer_id JOIN orders o ON o.id = r.order_id
     WHERE r.shop_id = ? AND r.hidden_at IS NULL ORDER BY r.created_at DESC LIMIT 100`
  )
    .bind(s.id)
    .all<{
      order_id: string;
      rating: number;
      body: string;
      tags: string | null;
      reply: string | null;
      team_reply: string | null;
      created_at: number;
      name: string;
      code: string;
    }>();
  return c.json({
    can_reply: (await reviewRules(c.env)).shop_reply,
    rating: s.rating_count ? Math.round(((s.rating_sum ?? 0) / s.rating_count) * 10) / 10 : null,
    rating_count: s.rating_count ?? 0,
    reviews: results.map(({ name, tags, ...r }) => ({ ...r, tags: parseReviewTags(tags), name: shortName(name) })),
  });
});

shop.post("/reviews/:orderId/reply", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const reply = maskBadWords(str(((await c.req.json<Record<string, unknown>>().catch(() => ({}))) as Record<string, unknown>).reply, 300));
  if (!reply) return c.json({ error: "พิมพ์คำตอบก่อน" }, 400);
  if (!(await reviewRules(c.env)).shop_reply) return c.json({ error: "ตอนนี้ปิดการตอบรีวิวชั่วคราว ทักทีมงานได้ในแชทแอดมิน" }, 409);
  const r = await c.env.DB.prepare("UPDATE reviews SET reply = ?, replied_at = ? WHERE order_id = ? AND shop_id = ?")
    .bind(reply, now(), c.req.param("orderId"), s.id)
    .run();
  if (!r.meta.changes) return c.json({ error: "ไม่พบรีวิว" }, 404);
  return c.json({ ok: true });
});

// ---------- รายงานยอดขาย (นับเฉพาะออเดอร์สำเร็จ, เวลาไทย) ----------
shop.get("/report", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const t = now();
  const dayExpr = "strftime('%Y-%m-%d', created_at + 25200, 'unixepoch')";
  const monthExpr = "strftime('%Y-%m', created_at + 25200, 'unixepoch')";
  const since31 = t - 31 * 86400;
  const since12m = t - 366 * 86400;
  const thisMonth = bkkDay(t).slice(0, 7);
  const [today, days, months, top, methods, lost] = await Promise.all([
    todayReport(c.env, s.id, t),
    c.env.DB.prepare(
      `SELECT ${dayExpr} AS d, COUNT(*) AS orders, SUM(total) AS revenue FROM orders
       WHERE shop_id = ? AND status = 'completed' AND created_at >= ? GROUP BY d ORDER BY d`
    )
      .bind(s.id, since31)
      .all<{ d: string; orders: number; revenue: number }>(),
    c.env.DB.prepare(
      `SELECT ${monthExpr} AS m, COUNT(*) AS orders, SUM(total) AS revenue FROM orders
       WHERE shop_id = ? AND status = 'completed' AND created_at >= ? GROUP BY m ORDER BY m`
    )
      .bind(s.id, since12m)
      .all<{ m: string; orders: number; revenue: number }>(),
    c.env.DB.prepare(
      `SELECT i.name, SUM(i.qty) AS qty, SUM(i.qty * i.price) AS revenue FROM order_items i JOIN orders o ON o.id = i.order_id
       WHERE o.shop_id = ? AND o.status = 'completed' AND strftime('%Y-%m', o.created_at + 25200, 'unixepoch') = ?
       GROUP BY i.name ORDER BY qty DESC LIMIT 10`
    )
      .bind(s.id, thisMonth)
      .all<{ name: string; qty: number; revenue: number }>(),
    c.env.DB.prepare(`SELECT method, COUNT(*) AS orders FROM orders WHERE shop_id = ? AND status = 'completed' AND ${monthExpr} = ? GROUP BY method`)
      .bind(s.id, thisMonth)
      .all<{ method: string; orders: number }>(),
    c.env.DB.prepare(`SELECT COUNT(*) AS n FROM orders WHERE shop_id = ? AND status = 'rejected' AND ${monthExpr} = ?`)
      .bind(s.id, thisMonth)
      .first<{ n: number }>(),
  ]);
  return c.json({
    today: bkkDay(t),
    month: thisMonth,
    days: days.results,
    months: months.results,
    top_items: top.results,
    methods: methods.results,
    rejected_this_month: lost?.n ?? 0,
    ...today,
  });
});

// ---------- จ่ายตรงกับร้าน: รูป QR ถุงเงิน ----------
// เก็บแบบเดียวกับสลิป (ไม่ใช่รูปสาธารณะ) ลูกค้าเห็นเฉพาะตอนมีออเดอร์ที่เลือกวิธีนี้
shop.post("/payshop-qr", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const img = await readImage(c);
  if ("error" in img) return c.json(img, 400);
  const key = `payshop/${s.id}/${img.hash.slice(0, 24)}.${img.type.split("/")[1]}`;
  await putSlip(c.env, key, img.buf, img.type);
  await c.env.DB.prepare("UPDATE shops SET payshop_qr_key = ? WHERE id = ?").bind(key, s.id).run();
  if (s.payshop_qr_key && s.payshop_qr_key !== key) await deleteSlip(c.env, s.payshop_qr_key);
  if (s.payshop_qr_key !== key) await logPayoutChange(c, s, { kind: "payshop_qr" });
  return c.json({ ok: true });
});

shop.get("/payshop-qr", async (c) => {
  const s = await myShop(c);
  const obj = s?.payshop_qr_key ? await getSlip(c.env, s.payshop_qr_key) : null;
  if (!obj) return c.text("not found", 404);
  return c.body(obj.body, 200, { "Content-Type": obj.contentType, "Cache-Control": "private, no-store" });
});

// ---------- โค้ดส่วนลด (ร้านสร้างเอง ส่วนลดออกจากเงินของร้าน) ----------
type CodeInput = Omit<DiscountCode, "id" | "shop_id" | "created_at" | "updated_at" | "admin_suspended_at" | "admin_suspend_reason">;

/** ตรวจข้อมูลโค้ดจากฟอร์ม (เงินเป็นสตางค์) */
function parseCodeInput(b: Record<string, unknown>, t: number): CodeInput | { error: string } {
  const code = normalizeCode(b.code);
  if (!code) return { error: "ชื่อโค้ดใช้ตัวอักษรภาษาอังกฤษและตัวเลข 3–16 ตัว" };
  const kind = b.kind === "percent" ? "percent" : "baht";
  const int = (v: unknown) => (v == null || v === "" ? null : Math.round(Number(v)));
  const value = int(b.value);
  if (value == null || !Number.isFinite(value) || value <= 0) return { error: "ใส่ส่วนลดมากกว่า 0" };
  if (kind === "percent" && value > 100) return { error: "ส่วนลดเปอร์เซ็นต์ต้องไม่เกิน 100%" };
  if (kind === "baht" && value > 100_000_00) return { error: "ส่วนลดมากเกินไป" };
  const minOrder = Math.max(0, int(b.min_order) ?? 0);
  const maxDiscount = kind === "percent" ? int(b.max_discount) : null;
  if (maxDiscount != null && maxDiscount <= 0) return { error: "ลดสูงสุดต้องมากกว่า 0" };
  const totalLimit = int(b.total_limit);
  if (totalLimit != null && (totalLimit < 1 || totalLimit > 100000)) return { error: "จำนวนสิทธิ์ต้องอยู่ระหว่าง 1–100,000" };
  const perUser = int(b.per_user_limit);
  if (perUser != null && (perUser < 1 || perUser > 100)) return { error: "จำนวนครั้งต่อคนไม่ถูกต้อง" };
  const startsAt = int(b.starts_at) ?? t;
  const endsAt = int(b.ends_at);
  if (endsAt != null && endsAt <= startsAt) return { error: "วันสิ้นสุดต้องหลังวันเริ่ม" };
  return {
    code,
    kind,
    value,
    min_order: minOrder,
    max_discount: maxDiscount,
    total_limit: totalLimit,
    per_user_limit: perUser,
    audience: b.audience === "new" ? "new" : "all",
    starts_at: startsAt,
    ends_at: endsAt,
    show_public: b.show_public === false ? 0 : 1,
    active: b.active === false ? 0 : 1,
  };
}

shop.get("/discount-codes", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const t = now();
  const month = monthStart();
  const { results } = await c.env.DB.prepare(
    `SELECT c.*,
       (SELECT COUNT(*) FROM orders o WHERE o.discount_code_id = c.id AND ${COUNTED_USE}) AS used
     FROM discount_codes c WHERE c.shop_id = ? ORDER BY c.active DESC, c.created_at DESC`
  )
    .bind(t - 30 * 60, s.id)
    .all<DiscountCode & { used: number }>();
  // สรุปเดือนนี้นับเฉพาะออเดอร์ที่ร้านยืนยันรับเงินแล้ว
  const month_stats = await c.env.DB.prepare(
    `SELECT COUNT(*) AS uses, COALESCE(SUM(discount), 0) AS discount_total FROM orders
     WHERE shop_id = ? AND discount_code_id IS NOT NULL AND paid_at >= ? AND status NOT IN ('rejected','cancelled')`
  )
    .bind(s.id, month)
    .first<{ uses: number; discount_total: number }>();
  return c.json({
    codes: results.map((r) => ({ ...r, description: describeDiscount(r), expired: r.ends_at != null && r.ends_at < t })),
    month: { uses: month_stats?.uses ?? 0, discount_total: month_stats?.discount_total ?? 0 },
  });
});

/** ผลของโค้ดหนึ่งตัว: 30 วันล่าสุดรายวัน และออเดอร์ล่าสุดที่ใช้ (ไม่มีชื่อลูกค้า) · นับเฉพาะที่ร้านรับเงินแล้ว */
shop.get("/discount-codes/:id/stats", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const code = await c.env.DB.prepare("SELECT id FROM discount_codes WHERE id = ? AND shop_id = ?").bind(c.req.param("id"), s.id).first<{ id: string }>();
  if (!code) return c.json({ error: "ไม่พบโค้ด" }, 404);
  const paid = "discount_code_id = ? AND paid_at IS NOT NULL AND status NOT IN ('rejected','cancelled')";
  const t = now();
  const [days, total, orders] = await Promise.all([
    c.env.DB.prepare(`SELECT date(paid_at + 25200, 'unixepoch') AS d, COUNT(*) AS uses FROM orders WHERE ${paid} AND paid_at >= ? GROUP BY d`)
      .bind(code.id, t - 30 * 86400)
      .all<{ d: string; uses: number }>(),
    c.env.DB.prepare(`SELECT COUNT(*) AS uses, COALESCE(SUM(discount), 0) AS discount, COALESCE(SUM(total), 0) AS sales FROM orders WHERE ${paid}`)
      .bind(code.id)
      .first<{ uses: number; discount: number; sales: number }>(),
    c.env.DB.prepare(`SELECT code, total, discount, paid_at FROM orders WHERE ${paid} ORDER BY paid_at DESC LIMIT 20`)
      .bind(code.id)
      .all<{ code: string; total: number; discount: number; paid_at: number }>(),
  ]);
  const by = new Map(days.results.map((x) => [x.d, x.uses]));
  return c.json({
    days: Array.from({ length: 30 }, (_, i) => bkkDay(t - (29 - i) * 86400)).map((d) => ({ d, uses: by.get(d) ?? 0 })),
    total: total ?? { uses: 0, discount: 0, sales: 0 },
    orders: orders.results,
  });
});

shop.post("/discount-codes", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const t = now();
  const v = parseCodeInput(await c.req.json<Record<string, unknown>>(), t);
  if ("error" in v) return c.json(v, 400);
  const count = await c.env.DB.prepare("SELECT COUNT(*) n FROM discount_codes WHERE shop_id = ?").bind(s.id).first<{ n: number }>();
  if ((count?.n ?? 0) >= 200) return c.json({ error: "ร้านมีโค้ดครบ 200 โค้ดแล้ว ปิดหรือลบโค้ดเก่าก่อน" }, 409);
  const id = newId();
  try {
    await c.env.DB.prepare(
      `INSERT INTO discount_codes (id, shop_id, code, kind, value, min_order, max_discount, total_limit, per_user_limit, audience,
         starts_at, ends_at, show_public, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        s.id,
        v.code,
        v.kind,
        v.value,
        v.min_order,
        v.max_discount,
        v.total_limit,
        v.per_user_limit,
        v.audience,
        v.starts_at,
        v.ends_at,
        v.show_public,
        v.active,
        t,
        t
      )
      .run();
  } catch (e) {
    if (String(e).includes("UNIQUE")) return c.json({ error: "ร้านมีโค้ดชื่อนี้แล้ว" }, 409);
    throw e;
  }
  return c.json({ id });
});

// แก้โค้ด (ชื่อโค้ดเปลี่ยนไม่ได้) หรือส่งแค่ { active } เพื่อเปิด/ปิด · ออเดอร์ที่ใช้ไปแล้วไม่เปลี่ยน
shop.patch("/discount-codes/:id", async (c) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  const cur = await c.env.DB.prepare("SELECT * FROM discount_codes WHERE id = ? AND shop_id = ?").bind(c.req.param("id"), s.id).first<DiscountCode>();
  if (!cur) return c.json({ error: "ไม่พบโค้ด" }, 404);
  const b = await c.req.json<Record<string, unknown>>();
  const t = now();
  // แอดมินระงับไว้ (ใช้ผิดปกติ) ร้านเปิดเองไม่ได้จนกว่าแอดมินยกเลิก
  if (cur.admin_suspended_at && b.active) return c.json({ error: "โค้ดนี้ถูกระงับโดยทีมกินแถวนี้ ติดต่อซัพพอร์ตถ้าคิดว่าเป็นความผิดพลาด" }, 409);
  if (Object.keys(b).length === 1 && "active" in b) {
    await c.env.DB.prepare("UPDATE discount_codes SET active = ?, updated_at = ? WHERE id = ?")
      .bind(b.active ? 1 : 0, t, cur.id)
      .run();
    return c.json({ ok: true });
  }
  const v = parseCodeInput({ ...cur, show_public: Boolean(cur.show_public), active: Boolean(cur.active), ...b, code: cur.code }, t);
  if ("error" in v) return c.json(v, 400);
  await c.env.DB.prepare(
    `UPDATE discount_codes SET kind = ?, value = ?, min_order = ?, max_discount = ?, total_limit = ?, per_user_limit = ?, audience = ?,
       starts_at = ?, ends_at = ?, show_public = ?, active = ?, updated_at = ? WHERE id = ?`
  )
    .bind(v.kind, v.value, v.min_order, v.max_discount, v.total_limit, v.per_user_limit, v.audience, v.starts_at, v.ends_at, v.show_public, v.active, t, cur.id)
    .run();
  return c.json({ ok: true });
});

export default shop;
