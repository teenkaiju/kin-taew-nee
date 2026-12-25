/**
 * สมัคร / เข้าสู่ระบบ / ลืมรหัสผ่าน ด้วยอีเมล + รหัสผ่าน — ใช้ร่วมกันทั้งเว็บ (คุกกี้) และแอป (token)
 *
 * สมัคร: กรอกอีเมล รหัสผ่าน ชื่อ → ส่งรหัส 6 หลักทางอีเมล → กรอกรหัสถูก = สร้างบัญชีและเข้าสู่ระบบ
 *   อีเมลที่เคยเข้าด้วย Google/LINE แล้ว (ยังไม่มีรหัสผ่าน) = ยืนยันอีเมลแล้วตั้งรหัสผ่านให้บัญชีเดิม (ไม่สร้างบัญชีซ้ำ)
 * ลืมรหัสผ่าน: ตอบเหมือนกันทุกครั้งไม่ว่าอีเมลมีบัญชีหรือไม่ (ไม่บอกว่าอีเมลไหนสมัครไว้)
 * แอดมินเข้าด้วย Google เท่านั้น: session แบบอีเมลไม่ผ่าน adminSessionOk
 */
import type { Context } from "hono";
import type { AppEnv, User } from "../types.ts";
import { now, upsertUser } from "./auth.ts";
import { hit } from "./ratelimit.ts";
import { codeMail, emailConfigured, sendEmail } from "./email.ts";
import { checkDbPassword, DUMMY_HASH, passwordForDb, randomCode } from "../lib/password.ts";
import { blindIndex } from "../lib/vault.ts";
import { sha256Hex } from "../lib/slip-qr.ts";
import {
  CODE_MAX_ATTEMPTS,
  CODE_TTL_SEC,
  LOGIN_FAILS_MAX,
  LOGIN_FAILS_WINDOW_SEC,
  RESEND_AFTER_SEC,
  codeOk,
  emailOk,
  normalizeEmail,
  passwordProblem,
} from "../../shared/email-auth.ts";

type Purpose = "signup" | "reset";
export type EmailAuthError = { error: string; code: string; status: 400 | 401 | 403 | 409 | 429 | 502 | 503; resend_in?: number };
type Ok<T> = { ok: true } & T;
type Result<T = object> = Ok<T> | (EmailAuthError & { ok?: undefined });

const fail = (status: EmailAuthError["status"], code: string, error: string, extra: Partial<EmailAuthError> = {}): EmailAuthError => ({
  status,
  code,
  error,
  ...extra,
});

/** รหัสมีแค่ล้านแบบ แฮชธรรมดาไล่เดาได้ในพริบตา จึงแฮชด้วยกุญแจ DATA_KEY อีกชั้น */
const codeHash = async (env: AppEnv["Bindings"], email: string, purpose: Purpose, code: string) =>
  blindIndex(env, await sha256Hex(new TextEncoder().encode(`${purpose}|${email}|${code.trim()}`).buffer as ArrayBuffer));

type UserRow = Pick<User, "id" | "suspended_at"> & { password_hash: string | null; deleted_at: number | null };
const findUser = (c: Context<AppEnv>, email: string) =>
  c.env.DB.prepare("SELECT id, suspended_at, password_hash, deleted_at FROM users WHERE email = ? AND deleted_at IS NULL").bind(email).first<UserRow>();

/** ส่ง (หรือส่งใหม่) รหัสยืนยัน · ขอถี่เกิน = บอกว่าอีกกี่วินาที */
async function sendCode(
  c: Context<AppEnv>,
  email: string,
  purpose: Purpose,
  pending: { password_hash?: string; name?: string } = {}
): Promise<Result<{ resend_in: number }>> {
  const t = now();
  const prev = await c.env.DB.prepare("SELECT sent_at FROM email_codes WHERE email = ? AND purpose = ?").bind(email, purpose).first<{ sent_at: number }>();
  if (prev && t - prev.sent_at < RESEND_AFTER_SEC) {
    const wait = RESEND_AFTER_SEC - (t - prev.sent_at);
    return fail(429, "too_soon", `ขอรหัสใหม่ได้อีกครั้งใน ${wait} วินาที`, { resend_in: wait });
  }
  // ต่ออีเมล: ไม่เกิน 5 ฉบับต่อชั่วโมง (กันใช้ระบบเราส่งอีเมลรบกวนคนอื่น)
  if (!(await hit(c.env, `mail:${purpose}:${email}`, 5, 3600))) return fail(429, "too_many", "ขอรหัสบ่อยเกินไป ลองใหม่ในอีก 1 ชั่วโมง");
  const code = randomCode();
  await c.env.DB.prepare(
    `INSERT INTO email_codes (email, purpose, code_hash, password_hash, name, attempts, sent_at, expires_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?)
     ON CONFLICT(email, purpose) DO UPDATE SET code_hash = excluded.code_hash, password_hash = excluded.password_hash, name = excluded.name,
       attempts = 0, sent_at = excluded.sent_at, expires_at = excluded.expires_at`
  )
    .bind(email, purpose, await codeHash(c.env, email, purpose, code), pending.password_hash ?? null, pending.name ?? null, t, t + CODE_TTL_SEC)
    .run();
  if (!(await sendEmail(c.env, codeMail(email, code, purpose, Math.round(CODE_TTL_SEC / 60))))) {
    await c.env.DB.prepare("DELETE FROM email_codes WHERE email = ? AND purpose = ?").bind(email, purpose).run();
    return fail(502, "send_failed", "ส่งอีเมลไม่สำเร็จ ลองใหม่อีกครั้ง หรือเข้าด้วย Google");
  }
  return { ok: true, resend_in: RESEND_AFTER_SEC };
}

/** ตรวจรหัส 6 หลัก · ผิดเกิน 5 ครั้งหรือหมดอายุ = ต้องขอรหัสใหม่ · ถูก = ลบทิ้ง (ใช้ได้ครั้งเดียว) */
async function takeCode(
  c: Context<AppEnv>,
  email: string,
  purpose: Purpose,
  code: unknown
): Promise<Result<{ password_hash: string | null; name: string | null }>> {
  if (!codeOk(code)) return fail(400, "bad_code", "กรอกรหัส 6 หลักจากอีเมล");
  const row = await c.env.DB.prepare("SELECT code_hash, password_hash, name, attempts, expires_at FROM email_codes WHERE email = ? AND purpose = ?")
    .bind(email, purpose)
    .first<{ code_hash: string; password_hash: string | null; name: string | null; attempts: number; expires_at: number }>();
  if (!row || row.expires_at < now()) return fail(400, "code_expired", "รหัสหมดอายุแล้ว กดขอรหัสใหม่");
  if (row.attempts >= CODE_MAX_ATTEMPTS) return fail(429, "code_locked", "กรอกรหัสผิดหลายครั้งเกินไป กดขอรหัสใหม่");
  if ((await codeHash(c.env, email, purpose, code)) !== row.code_hash) {
    await c.env.DB.prepare("UPDATE email_codes SET attempts = attempts + 1 WHERE email = ? AND purpose = ?").bind(email, purpose).run();
    const left = CODE_MAX_ATTEMPTS - row.attempts - 1;
    return fail(400, "wrong_code", left > 0 ? `รหัสไม่ถูกต้อง เหลืออีก ${left} ครั้ง` : "กรอกรหัสผิดหลายครั้งเกินไป กดขอรหัสใหม่");
  }
  await c.env.DB.prepare("DELETE FROM email_codes WHERE email = ? AND purpose = ?").bind(email, purpose).run();
  return { ok: true, password_hash: row.password_hash, name: row.name };
}

const notConfigured = () => fail(503, "not_configured", "ยังไม่ได้เปิดการสมัครด้วยอีเมล ใช้ Google ไปก่อน");

/** ขั้น 1 ของการสมัคร: เก็บรหัสผ่าน (แฮช) + ชื่อไว้รอ แล้วส่งรหัสไปที่อีเมล */
export async function startSignup(c: Context<AppEnv>, body: { email?: unknown; password?: unknown; name?: unknown }): Promise<Result<{ resend_in: number }>> {
  if (!emailConfigured(c.env)) return notConfigured();
  const email = normalizeEmail(body.email);
  if (!emailOk(email)) return fail(400, "bad_email", "อีเมลไม่ถูกต้อง");
  const problem = passwordProblem(body.password);
  if (problem) return fail(400, "weak_password", problem);
  const name = String(body.name ?? "")
    .trim()
    .slice(0, 80);
  const existing = await findUser(c, email);
  if (existing?.password_hash) return fail(409, "exists", "อีเมลนี้สมัครไว้แล้ว เข้าสู่ระบบ หรือกดลืมรหัสผ่าน");
  return sendCode(c, email, "signup", { password_hash: await passwordForDb(c.env, String(body.password)), name });
}

/** ขั้น 2 ของการสมัคร: รหัสถูก → สร้างบัญชี (หรือตั้งรหัสผ่านให้บัญชี Google เดิม) */
export async function finishSignup(c: Context<AppEnv>, body: { email?: unknown; code?: unknown }): Promise<Result<{ user: User }>> {
  const email = normalizeEmail(body.email);
  const r = await takeCode(c, email, "signup", body.code);
  if (!r.ok) return r;
  if (!r.password_hash) return fail(400, "code_expired", "รหัสหมดอายุแล้ว กดขอรหัสใหม่");
  const user = await upsertUser(c, email, r.name || email.split("@")[0], null);
  await c.env.DB.prepare("UPDATE users SET password_hash = ?, password_set_at = ? WHERE id = ?").bind(r.password_hash, now(), user.id).run();
  return { ok: true, user };
}

/** เข้าสู่ระบบ · ผิดเกิน 10 ครั้ง/15 นาทีต่ออีเมล = พัก · ข้อความผิดเหมือนกันทุกกรณี (ไม่บอกว่าอีเมลไหนมีบัญชี) */
export async function loginWithPassword(c: Context<AppEnv>, body: { email?: unknown; password?: unknown }): Promise<Result<{ user: User }>> {
  const email = normalizeEmail(body.email);
  const password = typeof body.password === "string" ? body.password : "";
  if (!emailOk(email) || !password) return fail(400, "bad_request", "กรอกอีเมลและรหัสผ่าน");
  const failKey = `loginfail:${email}`;
  const t = now();
  const fails = await c.env.DB.prepare("SELECT count FROM rate_limits WHERE key = ? AND window_start = ?")
    .bind(failKey, t - (t % LOGIN_FAILS_WINDOW_SEC))
    .first<{ count: number }>();
  if ((fails?.count ?? 0) >= LOGIN_FAILS_MAX) return fail(429, "locked", "ใส่รหัสผ่านผิดหลายครั้ง รอ 15 นาที หรือกดลืมรหัสผ่าน");
  const row = await findUser(c, email);
  const ok = await checkDbPassword(c.env, password, row?.password_hash ?? DUMMY_HASH);
  if (!row || !row.password_hash || !ok) {
    await hit(c.env, failKey, LOGIN_FAILS_MAX, LOGIN_FAILS_WINDOW_SEC);
    return fail(401, "wrong_password", "อีเมลหรือรหัสผ่านไม่ถูกต้อง");
  }
  const user = (await c.env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(row.id).first<User>())!;
  return { ok: true, user };
}

/** ลืมรหัสผ่าน ขั้น 1: ส่งรหัสถ้ามีบัญชี · ตอบ ok เสมอ (ยกเว้นขอถี่เกิน) */
export async function startReset(c: Context<AppEnv>, body: { email?: unknown }): Promise<Result<{ resend_in: number }>> {
  if (!emailConfigured(c.env)) return notConfigured();
  const email = normalizeEmail(body.email);
  if (!emailOk(email)) return fail(400, "bad_email", "อีเมลไม่ถูกต้อง");
  const row = await findUser(c, email);
  if (!row) return { ok: true, resend_in: RESEND_AFTER_SEC };
  const r = await sendCode(c, email, "reset");
  // ส่งไม่สำเร็จก็ตอบเหมือนส่งแล้ว ยกเว้นขอถี่เกิน (ไม่งั้นบอกได้ว่าอีเมลนี้มีบัญชี)
  return r.ok || r.code === "too_soon" || r.code === "too_many" ? r : { ok: true, resend_in: RESEND_AFTER_SEC };
}

/** ลืมรหัสผ่าน ขั้น 2: รหัสถูก → ตั้งรหัสผ่านใหม่ + ออกจากระบบทุกเครื่องเดิม */
export async function finishReset(c: Context<AppEnv>, body: { email?: unknown; code?: unknown; password?: unknown }): Promise<Result<{ user: User }>> {
  const email = normalizeEmail(body.email);
  const problem = passwordProblem(body.password);
  if (problem) return fail(400, "weak_password", problem);
  const r = await takeCode(c, email, "reset", body.code);
  if (!r.ok) return r;
  const row = await findUser(c, email);
  if (!row) return fail(400, "code_expired", "รหัสหมดอายุแล้ว กดขอรหัสใหม่");
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE users SET password_hash = ?, password_set_at = ? WHERE id = ?").bind(
      await passwordForDb(c.env, String(body.password)),
      now(),
      row.id
    ),
    c.env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(row.id),
    c.env.DB.prepare("DELETE FROM app_grants WHERE user_id = ?").bind(row.id),
  ]);
  const user = (await c.env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(row.id).first<User>())!;
  return { ok: true, user };
}
