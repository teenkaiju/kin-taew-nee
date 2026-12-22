import { Hono, type Context } from "hono";
import { siteOfOrigin } from "../../shared/sites.ts";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import type { AppEnv } from "../types.ts";
import { createSession, destroySession, googleConfigured, isAppClient, suspendedInfo, upsertUser } from "../services/auth.ts";
import { issueAppTokens } from "../services/app-tokens.ts";
import { googleAppAudiences } from "../services/google-id.ts";
import { appleAppAudiences } from "../services/apple-id.ts";
import { DEMO_ADMIN_ID, DEMO_CUSTOMER_ID, DEMO_OWNER_ID, DEMO_TEST_LOGIN, SAMPLE_SHOP_LOGINS, demoEnabled, ensureDemo } from "../services/demo.ts";
import type { User } from "../types.ts";
import { emailConfigured } from "../services/email.ts";
import { finishReset, finishSignup, loginWithPassword, startReset, startSignup, type EmailAuthError } from "../services/email-auth.ts";

const auth = new Hono<AppEnv>();

/** ที่อยู่เว็บสำหรับ callback ของ Google/LINE: เว็บร้าน/แอดมินใช้ที่อยู่ของตัวเอง (คุกกี้แยกตามเว็บ) · อื่น ๆ ใช้ APP_URL */
const appUrl = (c: { env: AppEnv["Bindings"]; req: { url: string } }) => {
  const origin = new URL(c.req.url).origin;
  return (siteOfOrigin(origin) ? origin : c.env.APP_URL || origin).replace(/\/$/, "");
};

auth.get("/config", (c) =>
  c.json({
    google: googleConfigured(c.env),
    line: Boolean(c.env.LINE_CHANNEL_ID && c.env.LINE_CHANNEL_SECRET),
    // สมัคร/เข้าด้วยอีเมล + รหัสผ่าน (ไม่มีในเว็บแอดมิน: แอดมินเข้าด้วย Google เท่านั้น)
    email: emailConfigured(c.env) && siteOfOrigin(new URL(c.req.url).origin) !== "admin",
    dev: c.env.DEV_LOGIN === "true",
    dev_code: Boolean(c.env.DEV_LOGIN_CODE),
    demo: demoEnabled(c.env),
    // ล็อกอินจากแอปมือถือ (ดู docs/APP-API.md)
    app: {
      google: googleAppAudiences(c.env).length > 0,
      line: Boolean(c.env.LINE_CHANNEL_ID),
      apple: appleAppAudiences(c.env).length > 0,
      email: emailConfigured(c.env),
      google_web_client_id: c.env.GOOGLE_CLIENT_ID ?? null,
    },
  })
);

/** หลังเข้าสู่ระบบด้วย Google/LINE: ไปหน้า "กำลังเข้าสู่ระบบ" ที่พาไปกดยอมรับข้อกำหนด/กรอกชื่อ (ถ้ายังไม่ทำ) แล้วกลับหน้าเดิม */
function finishLogin(c: Context<AppEnv>, via: "google" | "line", rawNext: string) {
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";
  return c.redirect(`/login/continue?via=${via}&next=${encodeURIComponent(next)}`);
}

/** บัญชีถูกระงับ: ไม่ให้เข้า แต่เปิด session สั้น ๆ 10 นาทีให้หน้า "บัญชีถูกระงับ" อ่านอีเมลและเหตุผลได้ */
async function suspended(c: Context<AppEnv>, user: User) {
  await createSession(c, user.id, "suspended", 600);
  return c.redirect("/login?error=suspended");
}

/** คนกดยกเลิกที่หน้า Google/LINE (ผู้ให้บริการส่ง error กลับมาแทน code) */
const providerCancelled = (c: Context<AppEnv>) => {
  const e = c.req.query("error");
  return e ? c.redirect(`/login?error=${e === "access_denied" ? "cancelled" : "state"}`) : null;
};

// ---------- Google OAuth ----------
auth.get("/google", (c) => {
  if (!c.env.GOOGLE_CLIENT_ID) return c.text("ยังไม่ได้ตั้งค่า Google login", 503);
  const state = crypto.randomUUID();
  const next = c.req.query("next") || "/";
  setCookie(c, "ktn_oauth", JSON.stringify({ state, next }), {
    httpOnly: true,
    secure: true,
    sameSite: "Lax",
    path: "/api/auth",
    maxAge: 600,
  });
  const params = new URLSearchParams({
    client_id: c.env.GOOGLE_CLIENT_ID,
    redirect_uri: `${appUrl(c)}/api/auth/google/callback`,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  return c.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
});

auth.get("/google/callback", async (c) => {
  const saved = getCookie(c, "ktn_oauth");
  deleteCookie(c, "ktn_oauth", { path: "/api/auth" });
  const cancelled = providerCancelled(c);
  if (cancelled) return cancelled;
  let parsed: { state: string; next: string } | null = null;
  try {
    parsed = saved ? JSON.parse(saved) : null;
  } catch {}
  const code = c.req.query("code");
  if (!parsed || !code || c.req.query("state") !== parsed.state) return c.redirect("/login?error=state");

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: c.env.GOOGLE_CLIENT_ID!,
      client_secret: c.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: `${appUrl(c)}/api/auth/google/callback`,
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) return c.redirect("/login?error=token");
  const token = (await tokenRes.json()) as { access_token: string };
  const infoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${token.access_token}` },
  });
  if (!infoRes.ok) return c.redirect("/login?error=userinfo");
  const info = (await infoRes.json()) as { email?: string; email_verified?: boolean; name?: string; picture?: string };
  if (!info.email || info.email_verified === false) return c.redirect("/login?error=email");

  const user = await upsertUser(c, info.email, info.name ?? "", info.picture ?? null);
  if (user.suspended_at) return suspended(c, user);
  await createSession(c, user.id, "google");
  return finishLogin(c, "google", parsed.next);
});

// ---------- LINE Login (OIDC) ----------
// ต้องตั้ง LINE_CHANNEL_ID + LINE_CHANNEL_SECRET (LINE Developers → LINE Login channel) และ callback = {APP_URL}/api/auth/line/callback
auth.get("/line", (c) => {
  if (!c.env.LINE_CHANNEL_ID || !c.env.LINE_CHANNEL_SECRET) return c.text("ยังไม่ได้ตั้งค่า LINE login", 503);
  const state = crypto.randomUUID();
  const nonce = crypto.randomUUID();
  const next = c.req.query("next") || "/";
  setCookie(c, "ktn_oauth", JSON.stringify({ state, nonce, next }), {
    httpOnly: true,
    secure: true,
    sameSite: "Lax",
    path: "/api/auth",
    maxAge: 600,
  });
  const params = new URLSearchParams({
    response_type: "code",
    client_id: c.env.LINE_CHANNEL_ID,
    redirect_uri: `${appUrl(c)}/api/auth/line/callback`,
    state,
    nonce,
    scope: "openid profile email",
  });
  return c.redirect(`https://access.line.me/oauth2/v2.1/authorize?${params}`);
});

auth.get("/line/callback", async (c) => {
  const saved = getCookie(c, "ktn_oauth");
  deleteCookie(c, "ktn_oauth", { path: "/api/auth" });
  const cancelled = providerCancelled(c);
  if (cancelled) return cancelled;
  let parsed: { state: string; nonce?: string; next: string } | null = null;
  try {
    parsed = saved ? JSON.parse(saved) : null;
  } catch {}
  const code = c.req.query("code");
  if (!parsed || !parsed.nonce || !code || c.req.query("state") !== parsed.state) return c.redirect("/login?error=state");

  const tokenRes = await fetch("https://api.line.me/oauth2/v2.1/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: `${appUrl(c)}/api/auth/line/callback`,
      client_id: c.env.LINE_CHANNEL_ID!,
      client_secret: c.env.LINE_CHANNEL_SECRET!,
    }),
  });
  if (!tokenRes.ok) return c.redirect("/login?error=line_token");
  const token = (await tokenRes.json()) as { id_token?: string };
  if (!token.id_token) return c.redirect("/login?error=line_token");
  // ให้ LINE ตรวจ id_token (ลายเซ็น อายุ client_id nonce) แทนการถอดเอง
  const verifyRes = await fetch("https://api.line.me/oauth2/v2.1/verify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ id_token: token.id_token, client_id: c.env.LINE_CHANNEL_ID!, nonce: parsed.nonce }),
  });
  if (!verifyRes.ok) return c.redirect("/login?error=line_token");
  const info = (await verifyRes.json()) as { sub?: string; name?: string; picture?: string; email?: string };
  if (!info.sub) return c.redirect("/login?error=line_token");
  // บัญชี LINE ที่ไม่ให้สิทธิ์อีเมล ใช้ที่อยู่ภายในที่ส่งเมลไม่ได้ (.invalid) ผูกกับ LINE user id แทน
  const email = info.email || `${info.sub}@line.invalid`;
  const user = await upsertUser(c, email, info.name ?? "", info.picture ?? null);
  if (user.suspended_at) return suspended(c, user);
  await createSession(c, user.id, "line");
  return finishLogin(c, "line", parsed.next);
});

// ---------- Dev login (ปิดได้ด้วย DEV_LOGIN=false) ----------
auth.post("/dev", async (c) => {
  if (c.env.DEV_LOGIN !== "true") return c.json({ error: "ปิดการเข้าสู่ระบบแบบทดสอบแล้ว" }, 403);
  type DevBody = { email?: string; name?: string; code?: string; device_name?: string; platform?: string };
  const body = await c.req.json<DevBody>().catch(() => ({}) as DevBody);
  // ตอนเปิดให้คนนอกลอง ตั้ง DEV_LOGIN_CODE ไว้ กันคนอื่นสวมอีเมลใครก็ได้
  if (c.env.DEV_LOGIN_CODE && body.code !== c.env.DEV_LOGIN_CODE) return c.json({ error: "รหัสทดสอบไม่ถูกต้อง" }, 403);
  const email = (body.email ?? "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return c.json({ error: "อีเมลไม่ถูกต้อง" }, 400);
  const user = await upsertUser(c, email, (body.name ?? "").trim() || email.split("@")[0], null);
  if (user.suspended_at) {
    await createSession(c, user.id, "suspended", 600);
    return c.json({ error: "บัญชีนี้ถูกระงับ", suspended: true }, 403);
  }
  // แอปมือถือได้คู่ token กลับไปเก็บเอง (เว็บใช้คุกกี้ ไม่ส่ง token ออกมา)
  if (isAppClient(c)) return c.json({ ok: true, ...(await issueAppTokens(c.env, user.id, "dev", body as Record<string, unknown>)) });
  await createSession(c, user.id, "dev");
  return c.json({ ok: true });
});

// ---------- อีเมล + รหัสผ่าน (services/email-auth.ts) ----------
// เว็บ: ได้คุกกี้ แล้วหน้าเว็บพาไป /login/continue (ยอมรับข้อกำหนด/กรอกชื่อถ้ายังไม่ทำ) · แอป (X-Client: app): ได้คู่ token
// แอดมินเข้าด้วย Google เท่านั้น: เว็บแอดมินเรียก route พวกนี้ไม่ได้
type EmailBody = { email?: unknown; password?: unknown; name?: unknown; code?: unknown; device_name?: unknown; platform?: unknown };
const emailBody = (c: Context<AppEnv>) => c.req.json<EmailBody>().catch(() => ({}) as EmailBody);
const emailFail = (c: Context<AppEnv>, e: EmailAuthError) => c.json({ error: e.error, code: e.code, resend_in: e.resend_in }, e.status);
const onAdminSite = (c: Context<AppEnv>) => siteOfOrigin(new URL(c.req.url).origin) === "admin";

/** ยืนยันตัวตนผ่านแล้ว: บัญชีถูกระงับ = ไม่ให้เข้า · แอปได้ token · เว็บได้คุกกี้ */
async function emailLoggedIn(c: Context<AppEnv>, user: User, body: EmailBody) {
  if (user.suspended_at) {
    if (isAppClient(c)) {
      const note = await c.env.DB.prepare("SELECT suspend_note FROM users WHERE id = ?").bind(user.id).first<{ suspend_note: string | null }>();
      return c.json({ error: "บัญชีนี้ถูกระงับ", code: "suspended", suspended: true, reason: note?.suspend_note ?? null }, 403);
    }
    await createSession(c, user.id, "suspended", 600);
    return c.json({ error: "บัญชีนี้ถูกระงับ", code: "suspended", suspended: true }, 403);
  }
  if (isAppClient(c)) return c.json({ ok: true, ...(await issueAppTokens(c.env, user.id, "email", body as Record<string, unknown>)) });
  await destroySession(c);
  await createSession(c, user.id, "email");
  return c.json({ ok: true });
}

auth.post("/email/signup", async (c) => {
  if (onAdminSite(c)) return c.json({ error: "แอดมินเข้าด้วย Google เท่านั้น", code: "admin_google_only" }, 403);
  const r = await startSignup(c, await emailBody(c));
  return r.ok ? c.json({ ok: true, resend_in: r.resend_in }) : emailFail(c, r);
});

auth.post("/email/verify", async (c) => {
  if (onAdminSite(c)) return c.json({ error: "แอดมินเข้าด้วย Google เท่านั้น", code: "admin_google_only" }, 403);
  const body = await emailBody(c);
  const r = await finishSignup(c, body);
  return r.ok ? emailLoggedIn(c, r.user, body) : emailFail(c, r);
});

auth.post("/email/login", async (c) => {
  if (onAdminSite(c)) return c.json({ error: "แอดมินเข้าด้วย Google เท่านั้น", code: "admin_google_only" }, 403);
  const body = await emailBody(c);
  const r = await loginWithPassword(c, body);
  return r.ok ? emailLoggedIn(c, r.user, body) : emailFail(c, r);
});

auth.post("/email/reset", async (c) => {
  if (onAdminSite(c)) return c.json({ error: "แอดมินเข้าด้วย Google เท่านั้น", code: "admin_google_only" }, 403);
  const r = await startReset(c, await emailBody(c));
  return r.ok ? c.json({ ok: true, resend_in: r.resend_in }) : emailFail(c, r);
});

auth.post("/email/reset/confirm", async (c) => {
  if (onAdminSite(c)) return c.json({ error: "แอดมินเข้าด้วย Google เท่านั้น", code: "admin_google_only" }, 403);
  const body = await emailBody(c);
  const r = await finishReset(c, body);
  return r.ok ? emailLoggedIn(c, r.user, body) : emailFail(c, r);
});

// ---------- เข้าใช้แบบทดลอง (ปิดได้ด้วย DEMO_LOGIN=false) ----------
// ทุกคนใช้บัญชีทดลองร่วมกัน · แยกจากร้านและออเดอร์จริง (ดู services/demo.ts)
auth.post("/demo", async (c) => {
  if (!demoEnabled(c.env)) return c.json({ error: "ปิดการเข้าใช้แบบทดลองแล้ว" }, 403);
  type DemoBody = { as?: string; email?: string; password?: string; device_name?: string; platform?: string };
  const b = await c.req.json<DemoBody>().catch(() => ({}) as DemoBody);
  if (b.as !== "customer" && b.as !== "shop" && b.as !== "admin") return c.json({ error: "เลือกลองเป็นลูกค้า ร้านค้า หรือแอดมิน" }, 400);
  // ฟอร์มทดสอบ (ไม่ใช่ความลับ เปิดได้แค่บัญชีทดลอง · ปิดพร้อมโหมดทดลอง)
  //   อีเมล 1234 รหัส 1234 → บัญชีทดลองของหน้านั้น
  //   อีเมล shop1–shop5 รหัส 1234 → เจ้าของร้านตัวอย่างร้านนั้น
  const BAD = "อีเมลหรือรหัสผ่านไม่ถูกต้อง ช่วงทดสอบใช้อีเมล 1234 หรือ shop1–shop5 รหัส 1234";
  const email = String(b.email ?? "")
    .trim()
    .toLowerCase();
  const withForm = b.email !== undefined || b.password !== undefined;
  const sample = withForm ? SAMPLE_SHOP_LOGINS[email] : undefined;
  if (withForm && (String(b.password) !== DEMO_TEST_LOGIN || (email !== DEMO_TEST_LOGIN && !sample))) return c.json({ error: BAD }, 401);
  let id: string;
  let go: string | undefined;
  if (sample) {
    const ok = await c.env.DB.prepare("SELECT 1 AS ok FROM shops WHERE id = ? AND owner_id = ?").bind(sample.shop, sample.owner).first<{ ok: number }>();
    if (!ok) return c.json({ error: "ไม่พบร้านตัวอย่างนี้ในระบบ" }, 404);
    id = sample.owner;
    go = "/shop";
  } else {
    await ensureDemo(c.env);
    id = b.as === "customer" ? DEMO_CUSTOMER_ID : b.as === "shop" ? DEMO_OWNER_ID : DEMO_ADMIN_ID;
  }
  // ออกจาก session เดิมก่อน (ถ้ามี) ไม่ให้ค้างสองบัญชี
  await destroySession(c);
  if (isAppClient(c)) return c.json({ ok: true, go, ...(await issueAppTokens(c.env, id, "demo", b)) });
  await createSession(c, id, "demo", 12 * 3600);
  return c.json({ ok: true, go });
});

// หน้า "บัญชีถูกระงับ": อีเมลและเหตุผลจากผู้ดูแล (อ่านได้ 10 นาทีหลังพยายามเข้าสู่ระบบ)
auth.get("/suspended", async (c) => {
  const info = await suspendedInfo(c);
  return c.json(info ?? { email: null, reason: null });
});

auth.post("/logout", async (c) => {
  await destroySession(c);
  return c.json({ ok: true });
});

export default auth;
