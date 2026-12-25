/**
 * ล็อกอินของแอปมือถือ: /api/auth/app/* — คู่มือเต็มอยู่ที่ docs/APP-API.md
 * เว็บทั้ง 3 ใช้คุกกี้ตามเดิม ไม่เรียก route พวกนี้ (ยกเว้นดูรายการเครื่อง)
 */
import { Hono, type Context } from "hono";
import type { AppEnv, User } from "../types.ts";
import { requireUser, upsertUser } from "../services/auth.ts";
import { issueAppTokens, grantOfRefresh, listGrants, refreshAppTokens, revokeGrant, type AppVia, type DeviceInfo } from "../services/app-tokens.ts";
import { googleAppAudiences, verifyGoogleIdToken } from "../services/google-id.ts";
import { appleAppAudiences, verifyAppleIdToken } from "../services/apple-id.ts";
import { saveAppleGrant } from "../services/apple-revoke.ts";
import type { AppleIdClaims } from "../lib/jwt.ts";

const appAuth = new Hono<AppEnv>();

type LoginBody = DeviceInfo & { id_token?: unknown; nonce?: unknown };
const readBody = (c: Context<AppEnv>) => c.req.json<LoginBody & { refresh_token?: unknown }>().catch(() => ({}) as LoginBody & { refresh_token?: unknown });

/** ผู้ใช้ผ่านการยืนยันตัวตนแล้ว → ออก token (บัญชีถูกระงับ = ไม่ให้ พร้อมเหตุผล) */
async function finish(c: Context<AppEnv>, user: User, via: AppVia, body: DeviceInfo) {
  if (user.suspended_at) {
    const note = await c.env.DB.prepare("SELECT suspend_note FROM users WHERE id = ?").bind(user.id).first<{ suspend_note: string | null }>();
    return c.json({ error: "บัญชีนี้ถูกระงับ", code: "suspended", suspended: true, reason: note?.suspend_note ?? null }, 403);
  }
  return c.json({ ok: true, ...(await issueAppTokens(c.env, user.id, via, body)) });
}

// ---------- Google (ID token จาก Google Sign-In บน Android/iOS) ----------
appAuth.post("/google", async (c) => {
  if (!googleAppAudiences(c.env).length) return c.json({ error: "ยังไม่ได้ตั้งค่า Google login", code: "not_configured" }, 503);
  const body = await readBody(c);
  if (typeof body.id_token !== "string") return c.json({ error: "ต้องส่ง id_token", code: "bad_request" }, 400);
  const nonce = typeof body.nonce === "string" ? body.nonce : undefined;
  const r = await verifyGoogleIdToken(c.env, body.id_token, nonce);
  if (!r.ok) return c.json({ error: "ยืนยันตัวตนกับ Google ไม่สำเร็จ", code: "invalid_id_token" }, 401);
  const user = await upsertUser(c, r.claims.email, r.claims.name, r.claims.picture);
  return finish(c, user, "google", body);
});

// ---------- LINE (ID token จาก LINE SDK · ใช้ channel เดียวกับเว็บ) ----------
appAuth.post("/line", async (c) => {
  if (!c.env.LINE_CHANNEL_ID) return c.json({ error: "ยังไม่ได้ตั้งค่า LINE login", code: "not_configured" }, 503);
  const body = await readBody(c);
  if (typeof body.id_token !== "string" || body.id_token.length > 4096) return c.json({ error: "ต้องส่ง id_token", code: "bad_request" }, 400);
  const params = new URLSearchParams({ id_token: body.id_token, client_id: c.env.LINE_CHANNEL_ID });
  if (typeof body.nonce === "string") params.set("nonce", body.nonce);
  // ให้ LINE ตรวจลายเซ็น อายุ และ client_id (เหมือนฝั่งเว็บ)
  const res = await fetch("https://api.line.me/oauth2/v2.1/verify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params,
  });
  if (!res.ok) return c.json({ error: "ยืนยันตัวตนกับ LINE ไม่สำเร็จ", code: "invalid_id_token" }, 401);
  const info = (await res.json()) as { sub?: string; name?: string; picture?: string; email?: string };
  if (!info.sub) return c.json({ error: "ยืนยันตัวตนกับ LINE ไม่สำเร็จ", code: "invalid_id_token" }, 401);
  const user = await upsertUser(c, info.email || `${info.sub}@line.invalid`, info.name ?? "", info.picture ?? null);
  return finish(c, user, "line", body);
});

// ---------- Sign in with Apple (identity token จากแอป iOS) ----------
/**
 * ผูกบัญชีด้วย sub ของ Apple ก่อน (อีเมลอาจไม่มาหลังครั้งแรก) · ยังไม่เคยผูก = ใช้อีเมลที่ Apple ยืนยัน (อาจเป็นอีเมลส่งต่อ)
 * ไม่มีอีเมล = บัญชีใหม่ <sub>@apple.invalid · ชื่อ Apple ส่งให้แอปเฉพาะครั้งแรก แอปส่งมาใน name (ใช้ตอนสร้างบัญชี)
 */
async function appleUser(c: Context<AppEnv>, claims: AppleIdClaims, name: string): Promise<User> {
  const linked = await c.env.DB.prepare("SELECT email FROM users WHERE apple_sub = ? AND deleted_at IS NULL").bind(claims.sub).first<{ email: string }>();
  // upsertUser ด้วยชื่อว่าง = ไม่ทับชื่อเดิม แค่อัปเดตสิทธิ์แอดมินตามอีเมล
  if (linked) return upsertUser(c, linked.email, "", null);
  const user = await upsertUser(c, claims.email ?? `${claims.sub}@apple.invalid`, name, null);
  await c.env.DB.prepare("UPDATE users SET apple_sub = ? WHERE id = ? AND apple_sub IS NULL").bind(claims.sub, user.id).run();
  return user;
}

appAuth.post("/apple", async (c) => {
  if (!appleAppAudiences(c.env).length) return c.json({ error: "ยังไม่ได้ตั้งค่า Sign in with Apple", code: "not_configured" }, 503);
  const body = (await c.req.json<Record<string, unknown>>().catch(() => ({}))) as DeviceInfo & {
    identity_token?: unknown;
    nonce?: unknown;
    name?: unknown;
    authorization_code?: unknown;
  };
  if (typeof body.identity_token !== "string" || typeof body.nonce !== "string" || !body.nonce)
    return c.json({ error: "ต้องส่ง identity_token และ nonce", code: "bad_request" }, 400);
  const r = await verifyAppleIdToken(c.env, body.identity_token, body.nonce);
  if (!r.ok) return c.json({ error: "ยืนยันตัวตนกับ Apple ไม่สำเร็จ", code: "invalid_id_token" }, 401);
  const name =
    typeof body.name === "string"
      ? body.name
          .replace(/[\u0000-\u001f]/g, "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 80)
      : "";
  const user = await appleUser(c, r.claims, name);
  // ไว้ยกเลิกสิทธิ์ตอนลบบัญชี (code ใช้ได้ 5 นาที แอปรุ่นเก่าไม่ส่งมา = ข้าม)
  if (!user.suspended_at) c.executionCtx.waitUntil(saveAppleGrant(c.env, user.id, r.claims.aud, body.authorization_code));
  return finish(c, user, "apple", body);
});

// ---------- ต่ออายุ: refresh token → คู่ใหม่ (refresh token เดิมใช้ไม่ได้อีก) ----------
appAuth.post("/refresh", async (c) => {
  const body = await readBody(c);
  const r = await refreshAppTokens(c.env, body.refresh_token as string);
  if (!r.ok) return c.json({ error: r.error, code: r.code }, r.status);
  return c.json({ ok: true, ...r.pair });
});

// ---------- ออกจากระบบเครื่องนี้: ส่ง refresh token หรือ Bearer ก็ได้ ----------
appAuth.post("/logout", async (c) => {
  const body = await readBody(c);
  const grant = typeof body.refresh_token === "string" ? await grantOfRefresh(c.env, body.refresh_token) : null;
  const id = grant?.id ?? c.var.grantId;
  if (id) await revokeGrant(c.env, id);
  return c.json({ ok: true });
});

// ---------- เครื่องที่เข้าสู่ระบบอยู่ (แอป) · ยกเลิกเครื่องที่หาย/ไม่ใช้ ----------
appAuth.get("/devices", requireUser, async (c) => {
  const rows = await listGrants(c.env, c.var.user!.id);
  return c.json({ devices: rows.map((d) => ({ ...d, current: d.id === c.var.grantId })) });
});

appAuth.delete("/devices/:id", requireUser, async (c) => {
  const ok = await revokeGrant(c.env, c.req.param("id"), c.var.user!.id);
  return ok ? c.json({ ok: true }) : c.json({ error: "ไม่พบเครื่องนี้", code: "not_found" }, 404);
});

export default appAuth;
