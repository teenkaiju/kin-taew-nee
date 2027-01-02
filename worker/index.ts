import { Hono, type Context, type Next } from "hono";
import type { AppEnv } from "./types.ts";
import { loadUser } from "./services/auth.ts";
import { demoGuard } from "./services/demo.ts";
import accountRoutes from "./routes/account.ts";
import { ask, shopAskRoutes } from "./routes/ask.ts";
import accountExtras from "./routes/account-extras.ts";
import { CUSTOMER_TERMS_VERSION, SHOP_TERMS_VERSION, termsNeed } from "../shared/terms.ts";
import authRoutes from "./routes/auth.ts";
import appAuthRoutes from "./routes/app-auth.ts";
import customerRoutes from "./routes/customer.ts";
import placesRoutes from "./routes/places.ts";
import { learnPlaces } from "./services/place-learn.ts";
import shopRoutes from "./routes/shop.ts";
import adminRoutes from "./routes/admin.ts";
import adminDemoRoutes, { isDemoAdmin } from "./routes/admin-demo.ts";
import adminBillingRoutes from "./routes/admin-billing.ts";
import adminCodesRoutes from "./routes/admin-codes.ts";
import adminGrowthRoutes from "./routes/admin-growth.ts";
import { runProblemEscalation } from "./services/problems.ts";
import { notifyPaybackRound } from "./services/payback.ts";
import shopBillingRoutes from "./routes/shop-billing.ts";
import adsRoutes from "./routes/ads.ts";
import engageRoutes from "./routes/engage.ts";
import chatUnsend from "./routes/chat-unsend.ts";
import chatCharge from "./routes/chat-charge.ts";
import orderNotes from "./routes/order-notes.ts";
import chatCardRoutes from "./routes/chat-cards.ts";
import adminAuditRoutes from "./routes/admin-audit.ts";
import adminUsersRoutes from "./routes/admin-users.ts";
import adminOpsRoutes from "./routes/admin-ops.ts";
import adminRolesRoutes from "./routes/admin-roles.ts";
import adminSystemRoutes from "./routes/admin-system.ts";
import adminBroadcastRoutes from "./routes/admin-broadcast.ts";
import adminPostsRoutes from "./routes/admin-posts.ts";
import adminBanksRoutes from "./routes/admin-banks.ts";
import adminInsightRoutes from "./routes/admin-insights.ts";
import adminDetailRoutes from "./routes/admin-details.ts";
import adminReviewRoutes from "./routes/admin-reviews.ts";
import adminHomeRoutes from "./routes/admin-home.ts";
import { isSitePath, siteFetch } from "./site/index.ts";
import { seoFetch } from "./site/seo.ts";
import { runBroadcasts } from "./services/broadcast.ts";
import { runReferrals } from "./services/referral.ts";
import { presence } from "./services/presence.ts";
import { countStep } from "./services/funnel.ts";
import { currentMaintenance, maintenanceGuard } from "./services/maintenance.ts";
import { readAppVersions } from "./services/app-version.ts";
import { adminSupport, closeIdleCases, shopSupport } from "./routes/support.ts";
import { adminTeamChat, teamChat } from "./routes/team-chat.ts";
import { shopInbox } from "./routes/shop-inbox.ts";
import { sweepSteps } from "./services/order-step.ts";
import { shopSteps } from "./routes/shop-steps.ts";
import { shopStaff, staffJoin } from "./routes/staff.ts";
import { shopPromotions } from "./routes/promos.ts";
import { adminChatReports, safety, shopSafety } from "./routes/safety.ts";
import { hideBlockedShops } from "./services/blocks.ts";
import { runDailyCleanup } from "./services/cleanup.ts";
import { rateLimit } from "./services/ratelimit.ts";
import { isShopOpen } from "../shared/hours.ts";
import { now } from "./services/auth.ts";
import homeExtras from "./routes/home-extras.ts";
import adminHomeExtras from "./routes/admin-home-extras.ts";
import { shopPin } from "./services/home-extras.ts";
import { sweepImages } from "./services/stale-images.ts";
import { edgeCache } from "./services/edge-cache.ts";
import { adminAudit, bodyLimit, cors, csrfGuard, securityHeaders } from "./services/security.ts";
import { runDailyBilling } from "./services/billing.ts";
import { errorRef, INBOX_DAYS, inboxScope } from "./services/notify.ts";
import { bkkYmd } from "../shared/closures.ts";
import { bills } from "./routes/bills.ts";
import { widget } from "./routes/widget.ts";
import { sweepLive } from "./services/live.ts";
import { closeDuty } from "./services/duty.ts";
import { remindClosures } from "./services/closure-remind.ts";
import { VERIFY_CLEAR } from "./services/orders.ts";
import { oldPathRedirect } from "../shared/sites.ts";
import type { Env } from "./types.ts";
import { purgeClosedChats } from "./services/retention.ts";
import { warnQuota } from "./services/quota.ts";
import { refreshAutoQueueMinutes, remindStaleSlips } from "./services/queue.ts";
import { moveBlobsToR2 } from "./services/storage.ts";
import { runBackup } from "./services/backup.ts";
import { runPhotoBackup } from "./services/photo-backup.ts";
import { withSplit } from "./services/db-split.ts";
import { moveSideData } from "./services/db-move.ts";
import { runArchive } from "./services/archive.ts";
import { runRekey } from "./services/rekey.ts";
import { changedOrderId, chatSignal } from "./lib/chat-signal.ts";
import { shopChanged } from "./services/live-room.ts";
import { sendOnce } from "./lib/send-once.ts";

async function chatChanged(c: Context<AppEnv>, next: Next) {
  await next();
  const id = changedOrderId(c.req.method, c.req.path);
  if (id && c.res.status < 400)
    c.executionCtx.waitUntil(Promise.all([chatSignal(c.env, id, { t: "changed", msg: c.var.sent }), shopOfOrderChanged(c.env, id)]));
}

/** ออเดอร์เปลี่ยน: บอกทุกเครื่องของร้านด้วย หน้าออเดอร์จึงขึ้นทันที ไม่ต้องรอรอบเช็ก */
async function shopOfOrderChanged(env: Env, id: string) {
  if (!env.CHAT) return;
  const o = await env.DB.prepare("SELECT shop_id FROM orders WHERE id = ?")
    .bind(id)
    .first<{ shop_id: string }>()
    .catch(() => null);
  if (o) await shopChanged(env, o.shop_id);
}

/** ร้านแก้อย่างอื่น (เมนู คิวหน้าร้าน เปิดปิดร้าน): เครื่องอื่นของร้านเห็นทันที · แชทแอดมินส่งสัญญาณเองอยู่แล้ว */
async function shopEdited(c: Context<AppEnv>, next: Next) {
  await next();
  if (c.req.method === "GET" || c.res.status >= 400 || changedOrderId(c.req.method, c.req.path) || c.req.path.startsWith("/api/shop/support")) return;
  const id = c.var.staff?.shopId ?? c.var.help?.shopId;
  if (id) c.executionCtx.waitUntil(shopChanged(c.env, id));
}

/** cron ทุก 5 นาที (ต้องตรงกับ wrangler.jsonc) */
const QUEUE_CRON = "*/5 * * * *";

const app = new Hono<AppEnv>().basePath("/api");

app.use("*", securityHeaders);
// เว็บของเราที่อยู่คนละโดเมนย่อย (เผื่อ api.<โดเมน>) — ดู docs/APP-API.md
app.use("*", cors);
// ลูกค้าบล็อกร้าน: ตัดร้านนั้นออกจากรายการที่แคชร่วมกัน (ครอบ edgeCache · ดู services/blocks.ts)
app.use("*", hideBlockedShops);
// แคช API สาธารณะก่อนโหลดผู้ใช้ (คำตอบไม่ขึ้นกับว่าใครเรียก)
app.use("*", edgeCache);
app.use("*", loadUser);
// คนออนไลน์ (หน้าแอดมิน "ผู้ใช้และร้าน")
app.use("*", presence);
// บัญชีทดลองทำได้เฉพาะงานที่ลองได้ (ดู services/demo.ts)
app.use("*", demoGuard);

// กัน CSRF, จำกัดขนาดคำขอ, จำกัดอัตรารวม (กันยิงถล่ม) — ดู docs/SECURITY.md
app.use("*", csrfGuard);
app.use("*", bodyLimit);
// แชทไม่จำกัดจำนวนข้อความและรูป จำกัดแค่ขนาดรูป (PRODUCT-RULES) จึงไม่นับรวมกับคำขออื่น
const CHAT_SEND =
  /^\/api\/(?:shop\/support|team-chat|admin\/support\/[^/]+|admin\/team-chats\/[^/]+|orders\/[^/]+|shop\/asks\/[^/]+)\/(?:messages(?:\/photo)?|photo)$|^\/api\/shops\/[^/]+\/ask$/;
const globalLimit = rateLimit("global", 300, 300);
app.use("*", (c, next) => (CHAT_SEND.test(c.req.path) ? next() : globalLimit(c, next)));
// โหมดปิดปรับปรุง: ปิดการสร้างออเดอร์ใหม่ (ดู services/maintenance.ts)
app.use("*", maintenanceGuard);
// ข้อความแชทที่แอปลองส่งซ้ำ: ไม่ขึ้นสองครั้ง (lib/send-once.ts)
app.use("*", sendOnce);
// แชทเรียลไทม์: อะไรก็ตามที่เปลี่ยนออเดอร์ (ข้อความ รูป การ์ด สถานะ) สำเร็จ → บอกห้องแชทให้แอปที่เปิดอยู่โหลดใหม่ทันที
app.use("/orders/*", chatChanged);
app.use("/shop/orders/*", chatChanged);
app.use("/shop/deliveries/*", chatChanged);
app.use("/shop/*", shopEdited);
app.use("/admin/orders/*", chatChanged);

/** สถานะระบบสำหรับทุกเว็บ (แถบแจ้งปิดปรับปรุง) — ไม่ขึ้นกับผู้ใช้ */
app.get("/status", async (c) => {
  // ?app=shop: แถบปักหมุดของแอปร้าน (เจ้าของ พนักงาน และคนส่งเห็นเหมือนกัน)
  const [maintenance, pin] = await Promise.all([
    currentMaintenance(c.env),
    c.req.query("app") === "shop" ? shopPin(c.env, Math.floor(Date.now() / 1000)) : undefined,
  ]);
  return c.json({ maintenance, pin });
});

/** แอปมือถือ: เวอร์ชันขั้นต่ำ + ลิงก์สโตร์ของแต่ละแพลตฟอร์ม (แอปเช็กตอนเปิด · แคช 60 วิใน edgeCache) — ดู shared/app-version.ts */
app.get("/app/version", async (c) => c.json(await readAppVersions(c.env, "customer")));
app.get("/app/version/shop", async (c) => c.json(await readAppVersions(c.env, "shop")));

// สถิติลูกค้าหลุดตรงไหน: นับแบบไม่ระบุตัวตน (ไม่อ่านบัญชี ไม่เก็บ IP) · หน้าเว็บกันซ้ำเครื่องละครั้งต่อวัน
app.use("/funnel", rateLimit("funnel", 30, 3600));
app.post("/funnel", async (c) => {
  const b = await c.req.json<{ step?: unknown }>().catch(() => ({}) as { step?: unknown });
  return (await countStep(c.env, b.step, Math.floor(Date.now() / 1000))) ? c.body(null, 204) : c.json({ error: "ขั้นไม่ถูกต้อง" }, 400);
});

app.get("/me", async (c) => {
  const user = c.var.user;
  if (!user) return c.json({ user: null, shop: null, staff: null });
  const demo = Boolean(user.is_demo);
  // ยอดการเข้าใช้งาน (การ์ดในหน้าแอดมิน) · เขียนครั้งแรกของวัน (เวลาไทย) เท่านั้น
  const today = bkkYmd(now());
  if (!demo && (user.last_seen_at == null || bkkYmd(user.last_seen_at) !== today))
    c.executionCtx.waitUntil(
      c.env.DB.batch([
        c.env.DB.prepare("INSERT OR IGNORE INTO usage_days (day, user_id) VALUES (?, ?)").bind(today, user.id),
        c.env.DB.prepare("UPDATE users SET last_seen_at = ? WHERE id = ?").bind(now(), user.id),
      ]).catch(() => {})
    );
  // ถามฐานข้อมูลรอบเดียว (batch) แทน 3–4 รอบติดกัน · ทุกหน้าเรียก /me ตอนเปิด
  const t = now();
  const [shopRes, staffRes, unreadRes, removedRes] = await c.env.DB.batch([
    c.env.DB.prepare("SELECT id, name, status, is_open, hours, closed_until, closures, fee_overdue FROM shops WHERE owner_id = ? LIMIT 1").bind(user.id),
    // เป็นพนักงานร้านไหนอยู่ (ใช้เมื่อไม่มีร้านของตัวเอง)
    c.env.DB.prepare(
      "SELECT s.id, s.name, st.role FROM shop_staff st JOIN shops s ON s.id = st.shop_id WHERE st.user_id = ? AND st.removed_at IS NULL LIMIT 1"
    ).bind(user.id),
    // นับเฉพาะเรื่องของเว็บนี้ (ลูกค้า/ร้าน/แอดมิน)
    c.env.DB.prepare(`SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND read_at IS NULL AND created_at > ?${inboxScope(c.req.url)}`).bind(
      user.id,
      t - INBOX_DAYS * 86400
    ),
    // ถูกเอาออกจากร้านภายใน 14 วันที่ผ่านมา (ใช้เมื่อไม่มีร้าน/ไม่ได้เป็นพนักงานที่ไหน) → หน้าร้านบอกให้รู้
    c.env.DB.prepare(
      "SELECT s.name, st.removed_at FROM shop_staff st JOIN shops s ON s.id = st.shop_id WHERE st.user_id = ? AND st.removed_by = 'owner' AND st.removed_at > ? ORDER BY st.removed_at DESC LIMIT 1"
    ).bind(user.id, t - 14 * 86400),
  ]);
  const row = (shopRes.results[0] ?? null) as {
    id: string;
    name: string;
    status: string;
    is_open: number;
    hours: string | null;
    closed_until: number;
    closures: string | null;
    fee_overdue: number;
  } | null;
  const shop = row ? { id: row.id, name: row.name, status: row.status, is_open: isShopOpen(row, t) ? 1 : 0 } : null;
  const staff = row ? null : ((staffRes.results[0] ?? null) as { id: string; name: string; role: "front" | "delivery" } | null);
  const unread = (unreadRes.results[0] ?? null) as { n: number } | null;
  const removed = !row && !staff ? ((removedRes.results[0] ?? null) as { name: string; removed_at: number } | null) : null;
  return c.json({
    user: {
      id: user.id,
      email: user.email.endsWith(".invalid") ? "" : user.email,
      name: user.name,
      nickname: user.nickname ?? null,
      home_note: user.home_note ?? null,
      promo_opt_in: Boolean(user.promo_opt_in),
      avatar_url: user.avatar_url,
      role: user.role,
      is_demo: demo,
      via: c.var.via ?? null,
    },
    // ยังต้องทำอะไรก่อนใช้งาน: ยอมรับข้อกำหนดลูกค้า (new/update) · ข้อกำหนดร้าน · กรอกชื่อ-ชื่อเล่น
    needs: demo
      ? { terms: null, shop_terms: false, profile: false }
      : {
          terms: termsNeed(user.terms_version, CUSTOMER_TERMS_VERSION),
          shop_terms: user.shop_terms_version !== SHOP_TERMS_VERSION,
          profile: !(user.nickname ?? "").trim() || !(user.name ?? "").trim(),
        },
    // แอดมินที่เข้าทางอื่นที่ไม่ใช่ Google (ต้องเข้าใหม่ด้วย Google ถึงจะได้สิทธิ์แอดมิน)
    admin_reauth: Boolean(c.var.adminReauth),
    // แอดมินทดลอง (1234/1234): เห็นหน้าแอดมินแต่ข้อมูลชุดทดลองเท่านั้น
    demo_admin: isDemoAdmin(c),
    removed_from: removed ? { name: removed.name, at: removed.removed_at } : null,
    shop,
    staff: staff ?? null,
    // โดนธง: ร้านต้องยืนยันเองก่อนทำ จนสั่งปกติครบ VERIFY_CLEAR ครั้ง
    verify: user.verify_mode ? { clean: user.clean_orders_since_flag ?? 0, need: VERIFY_CLEAR } : null,
    unread: unread?.n ?? 0,
  });
});

// จำกัดอัตรา: ล็อกอิน 30 ครั้ง/10 นาที (หอพักใช้ IP ร่วมกัน), คลิกโฆษณา 60 ครั้ง/ชม.
// ต่ออายุ token ของแอป: ทุกเครื่องทำชั่วโมงละครั้ง จึงแยกโควตา (หอพักใช้ IP ร่วมกัน)
const authLimit = rateLimit("auth", 30, 600);
app.use("/auth/*", (c, next) => (c.req.path === "/api/auth/app/refresh" ? next() : authLimit(c, next)));
app.use("/auth/app/refresh", rateLimit("refresh", 300, 600));
// ส่งอีเมลรหัสยืนยัน (สมัคร/ลืมรหัสผ่าน): ต่อเครื่อง 10 ครั้งต่อชั่วโมง (ต่ออีเมลจำกัดอีกชั้นใน services/email-auth.ts)
app.use("/auth/email/signup", rateLimit("mailsend", 10, 3600));
app.use("/auth/email/reset", rateLimit("mailsend", 10, 3600));
app.use("/ads/card-views", rateLimit("adcard", 120, 3600));
app.use("/ads/click", rateLimit("adclick", 60, 3600));
app.use("/ads/banner-events", rateLimit("adbanner", 120, 3600));

app.route("/auth/app", appAuthRoutes);
app.route("/auth", authRoutes);
app.route("/account", accountRoutes);
app.route("/", accountExtras);
app.route("/", customerRoutes);
app.route("/", placesRoutes);
app.route("/", adsRoutes);
app.route("/", homeExtras);
app.route("/", engageRoutes);
app.route("/", chatUnsend);
app.route("/", orderNotes);
app.route("/", chatCharge);
app.route("/", widget);
app.route("/", chatCardRoutes);
app.route("/", safety);
app.route("/", ask);
app.route("/bills", bills);
app.route("/shop", shopRoutes);
app.route("/shop", shopBillingRoutes);
app.route("/shop", shopSupport);
app.route("/shop", shopSteps);
app.route("/shop", shopStaff);
app.route("/shop", shopInbox);
app.route("/shop", shopSafety);
app.route("/shop", shopAskRoutes);
app.route("/shop", shopPromotions);
app.route("/", staffJoin);
app.route("/", teamChat);
app.use("/admin/*", adminAudit);
// แอดมินทดลองต้องมาก่อน route แอดมินจริง (คนอื่นผ่านไปตามปกติ)
app.route("/admin", adminDemoRoutes);
app.route("/admin", adminRoutes);
app.route("/admin", adminBillingRoutes);
app.route("/admin", adminCodesRoutes);
app.route("/admin", adminGrowthRoutes);
app.route("/admin", adminSupport);
app.route("/admin", adminTeamChat);
app.route("/admin", adminAuditRoutes);
app.route("/admin", adminUsersRoutes);
app.route("/admin", adminOpsRoutes);
app.route("/admin", adminRolesRoutes);
app.route("/admin", adminSystemRoutes);
app.route("/admin", adminBroadcastRoutes);
app.route("/admin", adminPostsRoutes);
app.route("/admin", adminBanksRoutes);
app.route("/admin", adminHomeExtras);
app.route("/admin", adminHomeRoutes);
app.route("/admin", adminInsightRoutes);
app.route("/admin", adminReviewRoutes);
app.route("/admin", adminDetailRoutes);
app.route("/admin", adminChatReports);

app.notFound((c) => c.json({ error: "ไม่พบ API" }, 404));
app.onError((err, c) => {
  // รหัสอ้างอิงให้ลูกค้าบอกร้าน/ทีมงาน แล้วค้นใน log ได้
  const ref = errorRef();
  console.error(`[${ref}] ${c.req.method} ${new URL(c.req.url).pathname}`, err);
  return c.json({ error: "ระบบขัดข้อง ลองใหม่อีกครั้ง", ref }, 500);
});

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/") || url.pathname === "/api") return app.fetch(request, withSplit(env), ctx);
    // แยกเว็บ: /shop และ /admin บนเว็บลูกค้า → เว็บร้านค้า/แอดมิน (ลิงก์เก่าและที่บันทึกไว้ยังใช้ได้)
    const to = oldPathRedirect(url);
    if (to) return new Response(null, { status: 302, headers: { Location: to, "Cache-Control": "no-store" } });
    if (isSitePath(url.pathname)) return siteFetch(request, withSplit(env));
    return (await seoFetch(request, env)) ?? env.ASSETS.fetch(request);
  },
  /**
   * cron (ดู wrangler.jsonc)
   * - ทุก 5 นาที: เตือนร้านที่สลิปค้างตรวจ + คำนวณนาทีต่อออเดอร์อัตโนมัติ + ส่งประกาศที่ตั้งเวลา/Push ประกาศที่ค้าง + จ่าย Token ชวนร้าน + สำรองข้อมูล (หลังตี 3)
   * - รายวัน: ออกบิลค่าแพลตฟอร์ม + เก็บเงินบิลค้าง + ลบแชท/แจ้งเตือนเก่า
   */
  async scheduled(event: ScheduledController, rawEnv: Env, ctx: ExecutionContext) {
    const env = withSplit(rawEnv);
    if (event.cron === QUEUE_CRON) {
      const t = Math.floor(Date.now() / 1000);
      ctx.waitUntil(remindStaleSlips(env, t).then((r) => console.log("stale-slips", JSON.stringify(r))));
      // ร้านเลื่อนสถานะไว้แต่นาฬิกา 10 วินาทีหลุด: แจ้งลูกค้าตอนนี้
      ctx.waitUntil(sweepSteps(env).then((n) => n && console.log("order-steps", n)));
      ctx.waitUntil(refreshAutoQueueMinutes(env, t).then((r) => console.log("queue-auto", JSON.stringify(r))));
      // ชั่วโมงละครั้ง (รอบแรกของชั่วโมง): โควตาฟรีใกล้เต็มไหม
      if (t % 3600 < 300) ctx.waitUntil(purgeClosedChats(env, t).then((n) => n && console.log("closed chats", n)));
      if (t % 3600 < 300) ctx.waitUntil(warnQuota(env, t).then((r) => r.warned && console.log("quota", JSON.stringify(r))));
      ctx.waitUntil(runBroadcasts(env, t).then((r) => console.log("broadcasts", JSON.stringify(r))));
      ctx.waitUntil(runReferrals(env, t).then((r) => console.log("referrals", JSON.stringify(r))));
      ctx.waitUntil(moveBlobsToR2(env).then((r) => console.log("move-to-r2", JSON.stringify(r))));
      // ข้อมูลที่ค้างอยู่ผิดฐาน (เพิ่งเปิดหรือปิดฐานเสริม) · ปกติไม่มีอะไรให้ย้าย
      ctx.waitUntil(moveSideData(env).then((r) => Object.keys(r).length && console.log("db-move", JSON.stringify(r))));
      // คืนวันอาทิตย์: รายละเอียดออเดอร์เกิน 90 วันเข้าคลัง
      ctx.waitUntil(runArchive(env, t).then((r) => r && console.log("archive", JSON.stringify(r))));
      // เปลี่ยนกุญแจเข้ารหัส: ทำงานเฉพาะตอนมี DATA_KEY_2 และยังไม่ครบ
      ctx.waitUntil(runRekey(env, t).then((r) => r && console.log("rekey", JSON.stringify(r))));
      ctx.waitUntil(runBackup(env, t).then((r) => console.log("backup", JSON.stringify(r))));
      ctx.waitUntil(runPhotoBackup(env, t).then((r) => r && console.log("photo-backup", JSON.stringify(r))));
      // แจ้งปัญหาออเดอร์: เตือนร้าน 1 ชม./12 ชม. · ร้านเงียบ 24 ชม. → ทีมงาน
      ctx.waitUntil(runProblemEscalation(env, t).then((r) => console.log("problems", JSON.stringify(r))));
      // แจ้งเตือนสดบน iPhone: การ์ดที่รอร้านนาน และส่งซ้ำที่พลาด
      ctx.waitUntil(sweepLive(env, t).then((r) => r && console.log("live", r)));
      // ร้านปิดและส่งหมดแล้ว: ปิดสวิตช์รับงานของพนักงานให้
      ctx.waitUntil(closeDuty(env, t).then((r) => r.off && console.log("duty", JSON.stringify(r))));
      // 18:00 เวลาไทย: เตือนร้านว่าพรุ่งนี้หยุด
      ctx.waitUntil(remindClosures(env, t).then((r) => r && console.log("closures", JSON.stringify(r))));
      // 11:00 เวลาไทย: บอกแอดมินยอดโอนคืนร้านรอบวันนี้ (ใช้ cron 5 นาทีเดิม ไม่เพิ่ม trigger)
      ctx.waitUntil(notifyPaybackRound(env, t).then((r) => r && console.log("payback-round", JSON.stringify(r))));
      return;
    }
    ctx.waitUntil(runDailyBilling(env).then((r) => console.log("billing", JSON.stringify(r))));
    ctx.waitUntil(runDailyCleanup(env).then((r) => console.log("cleanup", JSON.stringify(r))));
    // รูปที่ไม่มีใครใช้ครบ 7 วัน · อ่านไม่ครบ = ไม่ลบอะไรเลย
    ctx.waitUntil(
      sweepImages(env, Math.floor(Date.now() / 1000)).then(
        (r) => console.log("image-sweep", JSON.stringify(r)),
        (e) => console.error("image-sweep", String(e))
      )
    );
    ctx.waitUntil(learnPlaces(env).then((r) => console.log("places", JSON.stringify(r))));
    ctx.waitUntil(closeIdleCases(env).then((n) => n && console.log("cases closed", n)));
  },
} satisfies ExportedHandler<Env>;
