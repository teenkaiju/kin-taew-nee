import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { checkDbPassword, hashPassword, verifyPassword } from "../../worker/lib/password.ts";
import { encryptLegacy } from "../../worker/services/cleanup.ts";
import { parseFrom } from "../../worker/services/email.ts";
import { emailOk, passwordProblem } from "../../shared/email-auth.ts";

const ORIGIN = "https://kin-taew-nee.kintaewnee.workers.dev";
const ADMIN_ORIGIN = "https://kin-taew-nee-admin.kintaewnee.workers.dev";
let env: Record<string, unknown>;
let raw: ReturnType<typeof makeD1>["raw"];
let ipN = 0;
let ip = "";
const sent: { to: string; subject: string; text: string }[] = [];
let mailOk = true;

const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  if (url === "https://api.brevo.com/v3/smtp/email") {
    const b = JSON.parse(String(init?.body));
    sent.push({ to: b.to[0].email, subject: b.subject, text: b.textContent });
    return new Response(mailOk ? '{"messageId":"x"}' : "{}", { status: mailOk ? 201 : 401 });
  }
  return realFetch(input, init);
}) as typeof fetch;
after(() => {
  globalThis.fetch = realFetch;
});

beforeEach(() => {
  const db = makeD1();
  raw = db.raw;
  ip = `10.1.0.${++ipN}`;
  sent.length = 0;
  mailOk = true;
  env = {
    DB: db.d1,
    APP_URL: ORIGIN,
    ADMIN_EMAILS: "boss@example.com",
    DEV_LOGIN: "false",
    DEMO_LOGIN: "false",
    GOOGLE_CLIENT_ID: "web.apps.googleusercontent.com",
    GOOGLE_CLIENT_SECRET: "x",
    EMAIL_PROVIDER: "brevo",
    EMAIL_API_KEY: "test-key",
    EMAIL_FROM: "กินแถวนี้ <noreply@example.com>",
    DATA_KEY: Buffer.alloc(32, 7).toString("base64"),
    ASSETS: { fetch: async () => new Response("asset") },
  };
});

const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;

async function call(method: string, path: string, opts: { body?: unknown; cookie?: string; app?: boolean; origin?: string } = {}) {
  const origin = opts.origin ?? ORIGIN;
  const headers: Record<string, string> = { "Content-Type": "application/json", "CF-Connecting-IP": ip };
  if (opts.cookie) headers.Cookie = opts.cookie;
  if (opts.app) headers["X-Client"] = "app";
  else headers.Origin = origin;
  const res = await worker.fetch(
    new Request(origin + path, { method, headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) }) as never,
    env as never,
    ctx
  );
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, json, headers: res.headers };
}
const lastCode = () => /(\d{6})/.exec(sent.at(-1)?.text ?? "")?.[1] ?? "";
/** คุกกี้ session ตัวสุดท้ายที่ตั้งค่า (ก่อนหน้าอาจเป็นคำสั่งลบคุกกี้เดิม) */
const cookieOf = (r: { headers: Headers }) =>
  r.headers
    .getSetCookie()
    .map((v) => v.split(";")[0])
    .filter((v) => /^ktn_sid=./.test(v))
    .at(-1) ?? "";
const age = (sec: number) => raw.prepare("UPDATE email_codes SET sent_at = sent_at - ?").run(sec);

test("กติกา: อีเมล รหัสผ่าน และผู้ส่ง", async () => {
  assert.ok(emailOk("a@b.co"));
  assert.ok(!emailOk("a@b"));
  assert.ok(!emailOk("x@line.invalid"));
  assert.ok(passwordProblem("short1"));
  assert.ok(passwordProblem("onlyletters"));
  assert.ok(passwordProblem("12345678"));
  assert.equal(passwordProblem("kintaew99"), null);
  assert.deepEqual(parseFrom("กินแถวนี้ <a@b.co>"), { name: "กินแถวนี้", email: "a@b.co" });
  assert.deepEqual(parseFrom("a@b.co"), { name: "กินแถวนี้", email: "a@b.co" });
  assert.equal(parseFrom("nope"), null);
  const h = await hashPassword("kintaew99");
  assert.match(h, /^pbkdf2-sha256\$100000\$/);
  assert.ok(await verifyPassword("kintaew99", h));
  assert.ok(!(await verifyPassword("kintaew98", h)));
  assert.ok(!(await verifyPassword("kintaew99", "garbage")));
});

test("config: เปิดอีเมลในเว็บลูกค้า/แอป ไม่เปิดในเว็บแอดมิน · ไม่ตั้งผู้ส่ง = ปิด", async () => {
  const c = await call("GET", "/api/auth/config");
  assert.equal(c.json.email, true);
  assert.equal((c.json.app as { email: boolean }).email, true);
  assert.equal((await call("GET", "/api/auth/config", { origin: ADMIN_ORIGIN })).json.email, false);
  env.EMAIL_API_KEY = undefined;
  assert.equal((await call("GET", "/api/auth/config")).json.email, false);
  assert.equal((await call("POST", "/api/auth/email/signup", { body: { email: "a@b.co", password: "kintaew99" } })).status, 503);
});

test("สมัคร → รหัสทางอีเมล → ยืนยัน = เข้าสู่ระบบ (คุกกี้) · เก็บแค่แฮช · เข้าใหม่ด้วยรหัสผ่านได้", async () => {
  const s = await call("POST", "/api/auth/email/signup", { body: { email: " Nong@Example.com ", password: "kintaew99", name: "น้อง" } });
  assert.equal(s.status, 200);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "nong@example.com");
  const code = lastCode();
  assert.match(code, /^\d{6}$/);
  const row = raw.prepare("SELECT code_hash, password_hash FROM email_codes").get() as { code_hash: string; password_hash: string };
  assert.ok(!row.code_hash.includes(code));
  assert.ok(!row.password_hash.includes("kintaew99"));
  // ยังไม่มีบัญชีจนกว่าจะยืนยัน
  assert.equal((raw.prepare("SELECT COUNT(*) n FROM users").get() as { n: number }).n, 0);
  const v = await call("POST", "/api/auth/email/verify", { body: { email: "nong@example.com", code } });
  assert.equal(v.status, 200);
  const me = await call("GET", "/api/me", { cookie: cookieOf(v) });
  const u = me.json.user as { email: string; name: string };
  assert.equal(u.email, "nong@example.com");
  assert.equal(u.name, "น้อง");
  // รหัสใช้ซ้ำไม่ได้
  assert.equal((await call("POST", "/api/auth/email/verify", { body: { email: "nong@example.com", code } })).json.code, "code_expired");
  // เข้าใหม่ด้วยรหัสผ่าน
  const l = await call("POST", "/api/auth/email/login", { body: { email: "NONG@example.com", password: "kintaew99" } });
  assert.equal(l.status, 200);
  assert.equal(((await call("GET", "/api/me", { cookie: cookieOf(l) })).json.user as { email: string }).email, "nong@example.com");
  // สมัครซ้ำ = บอกให้เข้าสู่ระบบ
  assert.equal((await call("POST", "/api/auth/email/signup", { body: { email: "nong@example.com", password: "kintaew99" } })).status, 409);
});

test("แอป: ยืนยัน/เข้าสู่ระบบได้คู่ token ไม่มีคุกกี้", async () => {
  await call("POST", "/api/auth/email/signup", { app: true, body: { email: "app@example.com", password: "kintaew99" } });
  const v = await call("POST", "/api/auth/email/verify", {
    app: true,
    body: { email: "app@example.com", code: lastCode(), device_name: "Pixel", platform: "android" },
  });
  assert.equal(v.status, 200);
  assert.match(String(v.json.access_token), /^ktn_at_/);
  assert.equal(v.headers.get("Set-Cookie"), null);
  const l = await call("POST", "/api/auth/email/login", { app: true, body: { email: "app@example.com", password: "kintaew99" } });
  assert.match(String(l.json.refresh_token), /^ktn_rt_/);
});

test("รหัสผิด 5 ครั้ง = ต้องขอใหม่ · ขอรหัสใหม่ต้องรอ 60 วินาที · ส่งอีเมลไม่ได้ = ไม่ค้างแถว", async () => {
  await call("POST", "/api/auth/email/signup", { body: { email: "x@example.com", password: "kintaew99" } });
  const good = lastCode();
  const bad = good === "000000" ? "111111" : "000000";
  for (let i = 0; i < 5; i++) assert.equal((await call("POST", "/api/auth/email/verify", { body: { email: "x@example.com", code: bad } })).status, 400);
  assert.equal((await call("POST", "/api/auth/email/verify", { body: { email: "x@example.com", code: good } })).json.code, "code_locked");
  const again = await call("POST", "/api/auth/email/signup", { body: { email: "x@example.com", password: "kintaew99" } });
  assert.equal(again.status, 429);
  assert.equal(again.json.code, "too_soon");
  age(61);
  assert.equal((await call("POST", "/api/auth/email/signup", { body: { email: "x@example.com", password: "kintaew99" } })).status, 200);
  mailOk = false;
  age(61);
  assert.equal((await call("POST", "/api/auth/email/signup", { body: { email: "y@example.com", password: "kintaew99" } })).status, 502);
  assert.equal(raw.prepare("SELECT COUNT(*) n FROM email_codes WHERE email = 'y@example.com'").get()!.n, 0);
});

test("บัญชี Google เดิม: สมัครด้วยอีเมลเดียวกัน = ตั้งรหัสผ่านให้บัญชีเดิม ไม่สร้างซ้ำ", async () => {
  raw.prepare("INSERT INTO users (id, email, name, role, created_at) VALUES ('g1', 'g@example.com', 'จีจี้', 'customer', 1)").run();
  await call("POST", "/api/auth/email/signup", { body: { email: "g@example.com", password: "kintaew99", name: "อื่น" } });
  const v = await call("POST", "/api/auth/email/verify", { body: { email: "g@example.com", code: lastCode() } });
  assert.equal(v.status, 200);
  assert.equal((raw.prepare("SELECT COUNT(*) n FROM users").get() as { n: number }).n, 1);
  assert.ok((raw.prepare("SELECT password_hash FROM users WHERE id = 'g1'").get() as { password_hash: string }).password_hash);
});

test("เข้าสู่ระบบผิด: ข้อความเดียวกัน · ผิด 10 ครั้ง = พัก · ลืมรหัสผ่านไม่บอกว่าอีเมลมีบัญชีไหม", async () => {
  await call("POST", "/api/auth/email/signup", { body: { email: "z@example.com", password: "kintaew99" } });
  await call("POST", "/api/auth/email/verify", { body: { email: "z@example.com", code: lastCode() } });
  const wrong = await call("POST", "/api/auth/email/login", { body: { email: "z@example.com", password: "nope12345" } });
  const nobody = await call("POST", "/api/auth/email/login", { body: { email: "nobody@example.com", password: "nope12345" } });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.json.error, nobody.json.error);
  for (let i = 0; i < 9; i++) await call("POST", "/api/auth/email/login", { body: { email: "z@example.com", password: "nope12345" } });
  assert.equal((await call("POST", "/api/auth/email/login", { body: { email: "z@example.com", password: "kintaew99" } })).json.code, "locked");
  // ลืมรหัสผ่าน: อีเมลที่ไม่มีบัญชีก็ตอบ ok แต่ไม่ส่งอีเมล
  sent.length = 0;
  assert.equal((await call("POST", "/api/auth/email/reset", { body: { email: "nobody@example.com" } })).status, 200);
  assert.equal(sent.length, 0);
});

test("ลืมรหัสผ่าน: ตั้งใหม่แล้วเข้าได้ · เครื่องเดิมหลุดหมด", async () => {
  await call("POST", "/api/auth/email/signup", { body: { email: "r@example.com", password: "kintaew99" } });
  const v = await call("POST", "/api/auth/email/verify", { body: { email: "r@example.com", code: lastCode() } });
  const oldCookie = cookieOf(v);
  assert.equal((await call("POST", "/api/auth/email/reset", { body: { email: "r@example.com" } })).status, 200);
  assert.equal(sent.at(-1)?.to, "r@example.com");
  const c = await call("POST", "/api/auth/email/reset/confirm", { body: { email: "r@example.com", code: lastCode(), password: "newpass77" } });
  assert.equal(c.status, 200);
  assert.equal((await call("GET", "/api/me", { cookie: oldCookie })).json.user, null);
  assert.equal((await call("POST", "/api/auth/email/login", { body: { email: "r@example.com", password: "kintaew99" } })).status, 401);
  assert.equal((await call("POST", "/api/auth/email/login", { body: { email: "r@example.com", password: "newpass77" } })).status, 200);
});

test("แอดมิน: เว็บแอดมินใช้อีเมลไม่ได้ · อีเมลแอดมินเข้าด้วยรหัสผ่านได้แค่สิทธิ์ลูกค้า", async () => {
  assert.equal((await call("POST", "/api/auth/email/login", { origin: ADMIN_ORIGIN, body: { email: "boss@example.com", password: "kintaew99" } })).status, 403);
  await call("POST", "/api/auth/email/signup", { body: { email: "boss@example.com", password: "kintaew99" } });
  const v = await call("POST", "/api/auth/email/verify", { body: { email: "boss@example.com", code: lastCode() } });
  const me = await call("GET", "/api/me", { cookie: cookieOf(v) });
  assert.equal((me.json.user as { role: string }).role, "customer");
  assert.equal(me.json.admin_reauth, true);
});

test("ชั้นกุญแจ: ฐานข้อมูลเก็บแฮชที่เข้ารหัสแล้ว · ไม่มีกุญแจหรือกุญแจผิดใช้ตรวจไม่ได้", async () => {
  await call("POST", "/api/auth/email/signup", { body: { email: "k@example.com", password: "kintaew99" } });
  const code = lastCode();
  const wait = raw.prepare("SELECT code_hash, password_hash FROM email_codes").get() as { code_hash: string; password_hash: string };
  assert.match(wait.password_hash, /^enc1:/);
  // แฮชธรรมดาของรหัส 6 หลักไม่ตรงกับที่เก็บ (ไล่เดาจากฐานข้อมูลอย่างเดียวไม่ได้)
  const { createHash } = await import("node:crypto");
  assert.match(wait.code_hash, /^h:/);
  assert.ok(!wait.code_hash.includes(createHash("sha256").update(`signup|k@example.com|${code}`).digest("hex").slice(0, 40)));
  await call("POST", "/api/auth/email/verify", { body: { email: "k@example.com", code } });
  const stored = (raw.prepare("SELECT password_hash v FROM users").get() as { v: string }).v;
  assert.match(stored, /^enc1:/);
  assert.ok(!stored.includes("pbkdf2"));
  assert.ok(await checkDbPassword(env, "kintaew99", stored));
  assert.ok(!(await checkDbPassword(env, "kintaew98", stored)));
  await assert.rejects(checkDbPassword({}, "kintaew99", stored));
  await assert.rejects(checkDbPassword({ DATA_KEY: Buffer.alloc(32, 9).toString("base64") }, "kintaew99", stored));
  // ตั้งรหัสใหม่ผ่านลืมรหัสผ่านก็เข้ารหัสเหมือนกัน
  await call("POST", "/api/auth/email/reset", { body: { email: "k@example.com" } });
  await call("POST", "/api/auth/email/reset/confirm", { body: { email: "k@example.com", code: lastCode(), password: "newpass77" } });
  const next = (raw.prepare("SELECT password_hash v FROM users").get() as { v: string }).v;
  assert.match(next, /^enc1:/);
  assert.notEqual(next, stored);
});

test("แฮชเดิมที่ยังไม่เข้ารหัส: เข้าได้ตามปกติ และงานกลางคืนเข้ารหัสให้", async () => {
  raw
    .prepare("INSERT INTO users (id, email, name, role, created_at, password_hash) VALUES ('o1', 'old@example.com', 'เก่า', 'customer', 1, ?)")
    .run(await hashPassword("kintaew99"));
  const login = () => call("POST", "/api/auth/email/login", { body: { email: "old@example.com", password: "kintaew99" } });
  assert.equal((await login()).status, 200);
  const out = await encryptLegacy(env as never);
  assert.equal((out as Record<string, number>)["users.password_hash"], 1);
  assert.match((raw.prepare("SELECT password_hash v FROM users WHERE id = 'o1'").get() as { v: string }).v, /^enc1:/);
  assert.equal((await login()).status, 200);
  assert.equal(((await encryptLegacy(env as never)) as Record<string, number>)["users.password_hash"], 0);
});
