import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { resetGoogleKeyCache } from "../../worker/services/google-id.ts";
import { b64urlEncode, checkGoogleClaims, verifyRs256, type Jwk } from "../../worker/lib/jwt.ts";
import { REFRESH_GRACE_SEC } from "../../worker/services/app-tokens.ts";

const ORIGIN = "https://kin-taew-nee.kintaewnee.workers.dev";
const WEB_CLIENT = "web-client.apps.googleusercontent.com";
const IOS_CLIENT = "ios-client.apps.googleusercontent.com";
let env: Record<string, unknown>;
let raw: ReturnType<typeof makeD1>["raw"];
let ipN = 0;
let ip = "";

beforeEach(() => {
  const db = makeD1();
  raw = db.raw;
  ip = `10.0.0.${++ipN}`;
  env = {
    DB: db.d1,
    APP_URL: ORIGIN,
    ADMIN_EMAILS: "boss@example.com",
    DEV_LOGIN: "true",
    DEMO_LOGIN: "true",
    QR_TTL_MIN: "15",
    ROAD_FACTOR: "1.3",
    GOOGLE_CLIENT_ID: WEB_CLIENT,
    GOOGLE_CLIENT_SECRET: "x",
    GOOGLE_APP_CLIENT_IDS: IOS_CLIENT,
    ASSETS: { fetch: async () => new Response("asset") },
  };
});

const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;

async function call(method: string, path: string, opts: { body?: unknown; bearer?: string; cookie?: string; app?: boolean; origin?: boolean } = {}) {
  const headers: Record<string, string> = { "Content-Type": "application/json", "CF-Connecting-IP": ip };
  if (opts.bearer) headers.Authorization = `Bearer ${opts.bearer}`;
  if (opts.cookie) headers.Cookie = opts.cookie;
  if (opts.app) headers["X-Client"] = "app";
  if (opts.origin) headers.Origin = ORIGIN;
  const res = await worker.fetch(
    new Request(ORIGIN + path, { method, headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) }) as never,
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

const appLogin = (email = "nong@example.com", extra: Record<string, unknown> = {}) =>
  call("POST", "/api/auth/dev", { app: true, body: { email, name: "น้อง", device_name: "Pixel 9", platform: "android", ...extra } });

test("เว็บ (คุกกี้) ยังเหมือนเดิม: ได้คุกกี้ ไม่มี token ในคำตอบ · /me ใช้ได้ · ออกจากระบบแล้วหลุด", async () => {
  const r = await call("POST", "/api/auth/dev", { origin: true, body: { email: "web@example.com" } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { ok: true });
  const cookie = (r.headers.get("Set-Cookie") ?? "").split(";")[0];
  assert.match(cookie, /^ktn_sid=/);
  const me = await call("GET", "/api/me", { cookie });
  assert.equal((me.json.user as { email: string }).email, "web@example.com");
  // POST ด้วยคุกกี้ไม่มี Origin = โดนกัน CSRF ตามเดิม
  assert.equal((await call("POST", "/api/auth/logout", { cookie })).status, 403);
  assert.equal((await call("POST", "/api/auth/logout", { cookie, origin: true })).status, 200);
  assert.equal((await call("GET", "/api/me", { cookie })).json.user, null);
});

test("แอป: เข้าสู่ระบบได้คู่ token ไม่มีคุกกี้ · Bearer ใช้กับ /me และ POST ได้โดยไม่ต้องมี Origin", async () => {
  const r = await appLogin();
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("Set-Cookie"), null);
  const t = r.json as Record<string, string | number>;
  assert.match(String(t.access_token), /^ktn_at_/);
  assert.match(String(t.refresh_token), /^ktn_rt_/);
  assert.equal(t.token, t.access_token);
  assert.equal(t.token_type, "Bearer");
  assert.equal(t.expires_in, 3600);
  assert.equal(t.refresh_expires_in, 3650 * 86400);
  const me = await call("GET", "/api/me", { bearer: String(t.access_token) });
  assert.equal((me.json.user as { email: string; via: string }).email, "nong@example.com");
  assert.equal((me.json.user as { via: string }).via, "dev");
  const dev = await call("GET", "/api/auth/app/devices", { bearer: String(t.access_token) });
  const list = dev.json.devices as { device_name: string; platform: string; current: boolean }[];
  assert.equal(list.length, 1);
  assert.deepEqual([list[0].device_name, list[0].platform, list[0].current], ["Pixel 9", "android", true]);
  // เก็บแค่แฮช
  const stored = raw.prepare("SELECT refresh_hash FROM app_grants").get() as { refresh_hash: string };
  assert.notEqual(stored.refresh_hash, t.refresh_token);
  assert.match(stored.refresh_hash, /^r:[0-9a-f]{64}$/);
});

test("ต่ออายุ: ได้คู่ใหม่ · access เดิมใช้ไม่ได้ · ส่งซ้ำทันที = 409 · ใช้ refresh เก่าทีหลัง = ยกเลิกเครื่อง", async () => {
  const first = (await appLogin()).json as Record<string, string>;
  const r = await call("POST", "/api/auth/app/refresh", { body: { refresh_token: first.refresh_token } });
  assert.equal(r.status, 200);
  const second = r.json as Record<string, string>;
  assert.notEqual(second.refresh_token, first.refresh_token);
  assert.equal(second.grant_id, first.grant_id);
  const old = await call("GET", "/api/auth/app/devices", { bearer: first.access_token });
  assert.equal(old.status, 401);
  assert.equal(old.json.code, "invalid_token");
  assert.match(old.headers.get("WWW-Authenticate") ?? "", /invalid_token/);
  assert.equal((await call("GET", "/api/auth/app/devices", { bearer: second.access_token })).status, 200);

  const dup = await call("POST", "/api/auth/app/refresh", { body: { refresh_token: first.refresh_token } });
  assert.equal(dup.status, 409);
  assert.equal(dup.json.code, "refresh_in_progress");
  assert.equal((await call("GET", "/api/me", { bearer: second.access_token })).json.user !== null, true);

  raw.prepare("UPDATE app_grants SET rotated_at = rotated_at - ?").run(REFRESH_GRACE_SEC + 5);
  const reuse = await call("POST", "/api/auth/app/refresh", { body: { refresh_token: first.refresh_token } });
  assert.equal(reuse.status, 401);
  assert.equal(reuse.json.code, "reused");
  // ยกเลิกทั้งเครื่อง: token ล่าสุดก็ใช้ไม่ได้
  assert.equal((await call("GET", "/api/me", { bearer: second.access_token })).json.user, null);
  assert.equal((await call("POST", "/api/auth/app/refresh", { body: { refresh_token: second.refresh_token } })).json.code, "invalid_grant");
});

test("access token หมดอายุ = 401 invalid_token (ไม่ต่ออายุเองแบบคุกกี้) · refresh แล้วใช้ต่อได้", async () => {
  const t = (await appLogin()).json as Record<string, string>;
  raw.prepare("UPDATE sessions SET expires_at = 1 WHERE grant_id IS NOT NULL").run();
  const r = await call("GET", "/api/auth/app/devices", { bearer: t.access_token });
  assert.equal(r.status, 401);
  assert.equal(r.json.code, "invalid_token");
  const n = await call("POST", "/api/auth/app/refresh", { body: { refresh_token: t.refresh_token } });
  assert.equal(n.status, 200);
  assert.equal((await call("GET", "/api/auth/app/devices", { bearer: String(n.json.access_token) })).status, 200);
});

test("ไม่ได้ส่ง token เลย = 401 login_required", async () => {
  const r = await call("GET", "/api/auth/app/devices");
  assert.equal(r.status, 401);
  assert.equal(r.json.code, "login_required");
});

test("ออกจากระบบ: ด้วย Bearer หรือ refresh token = ยกเลิกเครื่องนั้นทั้งหมด · เครื่องอื่นไม่โดน", async () => {
  const a = (await appLogin()).json as Record<string, string>;
  const b = (await appLogin()).json as Record<string, string>;
  assert.equal((await call("POST", "/api/auth/logout", { bearer: a.access_token })).status, 200);
  assert.equal((await call("POST", "/api/auth/app/refresh", { body: { refresh_token: a.refresh_token } })).status, 401);
  assert.equal((await call("POST", "/api/auth/app/logout", { body: { refresh_token: b.refresh_token } })).status, 200);
  assert.equal((await call("GET", "/api/me", { bearer: b.access_token })).json.user, null);
  assert.equal((raw.prepare("SELECT COUNT(*) n FROM app_grants").get() as { n: number }).n, 0);
});

test("ยกเลิกเครื่องจากรายการ: ของตัวเองได้ · ของคนอื่นไม่ได้", async () => {
  const mine = (await appLogin("a@example.com")).json as Record<string, string>;
  const other = (await appLogin("b@example.com")).json as Record<string, string>;
  assert.equal((await call("DELETE", `/api/auth/app/devices/${other.grant_id}`, { bearer: mine.access_token })).status, 404);
  assert.equal((await call("GET", "/api/me", { bearer: other.access_token })).json.user !== null, true);
  assert.equal((await call("DELETE", `/api/auth/app/devices/${mine.grant_id}`, { bearer: other.access_token })).status, 404);
  const mine2 = (await appLogin("a@example.com")).json as Record<string, string>;
  assert.equal((await call("DELETE", `/api/auth/app/devices/${mine.grant_id}`, { bearer: mine2.access_token })).status, 200);
  assert.equal((await call("POST", "/api/auth/app/refresh", { body: { refresh_token: mine.refresh_token } })).status, 401);
});

test("บัญชีถูกระงับ: ต่ออายุไม่ได้และเครื่องถูกยกเลิก · เข้าสู่ระบบใหม่ได้ 403 พร้อมเหตุผล", async () => {
  const t = (await appLogin()).json as Record<string, string>;
  raw.prepare("UPDATE users SET suspended_at = 1, suspend_note = 'ทดสอบ' WHERE email = 'nong@example.com'").run();
  const r = await call("POST", "/api/auth/app/refresh", { body: { refresh_token: t.refresh_token } });
  assert.equal(r.status, 403);
  assert.equal(r.json.code, "suspended");
  assert.equal((raw.prepare("SELECT COUNT(*) n FROM app_grants").get() as { n: number }).n, 0);
  const again = await appLogin();
  assert.equal(again.status, 403);
  assert.equal(again.json.access_token, undefined);
});

test("บัญชีทดลองจากแอป: ต่ออายุได้ แต่ไม่เกิน 12 ชม. จากตอนเข้า · ออกจากระบบได้", async () => {
  const r = await call("POST", "/api/auth/demo", { app: true, body: { as: "customer" } });
  assert.equal(r.status, 200);
  const t = r.json as Record<string, string | number>;
  assert.ok(Number(t.refresh_expires_in) <= 12 * 3600);
  const n = await call("POST", "/api/auth/app/refresh", { bearer: String(t.access_token), body: { refresh_token: t.refresh_token } });
  assert.equal(n.status, 200);
  assert.ok(Number(n.json.refresh_expires_in) <= 12 * 3600);
  assert.equal((await call("POST", "/api/auth/app/logout", { bearer: String(n.json.access_token), body: {} })).status, 200);
  assert.equal((await call("GET", "/api/me", { bearer: String(n.json.access_token) })).json.user, null);
});

test("ต่ออายุไม่นับรวมโควตาล็อกอิน (30 ครั้ง/10 นาที ต่อ IP)", async () => {
  for (let i = 0; i < 35; i++) {
    const r = await call("POST", "/api/auth/app/refresh", { body: { refresh_token: "ktn_rt_nope" } });
    assert.equal(r.status, 401);
  }
});

// ---------- Google ID token ----------
const keys = await crypto.subtle.generateKey(
  { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
  true,
  ["sign", "verify"]
);
const pubJwk = { ...((await crypto.subtle.exportKey("jwk", keys.publicKey)) as Jwk), kid: "k1", alg: "RS256", use: "sig" };

async function googleToken(claims: Record<string, unknown>, kid = "k1") {
  const enc = (o: unknown) => b64urlEncode(new TextEncoder().encode(JSON.stringify(o)));
  const input = `${enc({ alg: "RS256", kid, typ: "JWT" })}.${enc(claims)}`;
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", keys.privateKey, new TextEncoder().encode(input)));
  return `${input}.${b64urlEncode(sig)}`;
}
const nowSec = () => Math.floor(Date.now() / 1000);
const baseClaims = () => ({
  iss: "https://accounts.google.com",
  aud: IOS_CLIENT,
  sub: "123",
  email: "boss@example.com",
  email_verified: true,
  name: "บอส",
  iat: nowSec(),
  exp: nowSec() + 3600,
});

const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url === "https://www.googleapis.com/oauth2/v3/certs")
    return new Response(JSON.stringify({ keys: [pubJwk] }), { headers: { "Cache-Control": "public, max-age=3600" } });
  return realFetch(input, init);
}) as typeof fetch;
after(() => {
  globalThis.fetch = realFetch;
});

test("Google จากแอป: ID token ถูกต้อง = เข้าได้ via google (แอดมินได้สิทธิ์แอดมิน) · aud ผิด/หมดอายุ/ลายเซ็นปลอม = 401", async () => {
  resetGoogleKeyCache();
  const ok = await call("POST", "/api/auth/app/google", { body: { id_token: await googleToken(baseClaims()), platform: "ios" } });
  assert.equal(ok.status, 200);
  const me = await call("GET", "/api/me", { bearer: String(ok.json.access_token) });
  const u = me.json.user as { email: string; via: string; role: string };
  assert.deepEqual([u.email, u.via, u.role], ["boss@example.com", "google", "admin"]);
  // Android ใช้ Client ID ของเว็บเป็น serverClientId
  assert.equal((await call("POST", "/api/auth/app/google", { body: { id_token: await googleToken({ ...baseClaims(), aud: WEB_CLIENT }) } })).status, 200);

  const bad = async (claims: Record<string, unknown>, kid?: string) =>
    (await call("POST", "/api/auth/app/google", { body: { id_token: await googleToken(claims, kid) } })).status;
  assert.equal(await bad({ ...baseClaims(), aud: "someone-else" }), 401);
  assert.equal(await bad({ ...baseClaims(), exp: nowSec() - 3600 }), 401);
  assert.equal(await bad({ ...baseClaims(), iss: "https://evil.example" }), 401);
  assert.equal(await bad({ ...baseClaims(), email_verified: false }), 401);
  assert.equal(await bad(baseClaims(), "unknown-kid"), 401);
  const forged = (await googleToken(baseClaims())).replace(/\.[^.]+$/, ".AAAA");
  assert.equal((await call("POST", "/api/auth/app/google", { body: { id_token: forged } })).status, 401);
  assert.equal((await call("POST", "/api/auth/app/google", { body: {} })).status, 400);
});

test("Google จากแอป: ยังไม่ได้ตั้ง Client ID = 503 · /auth/config บอกแอปว่าเปิดอะไรบ้าง", async () => {
  env.GOOGLE_CLIENT_ID = undefined;
  env.GOOGLE_APP_CLIENT_IDS = undefined;
  assert.equal((await call("POST", "/api/auth/app/google", { body: { id_token: "x.y.z" } })).status, 503);
  const cfg = await call("GET", "/api/auth/config");
  assert.deepEqual(cfg.json.app, { google: false, line: false, apple: false, email: false, google_web_client_id: null });
});

test("checkGoogleClaims: nonce ต้องตรงเมื่อแอปส่งมา", async () => {
  const p = { ...baseClaims(), nonce: "n1" };
  assert.equal(checkGoogleClaims(p, [IOS_CLIENT], nowSec(), "n1").ok, true);
  assert.equal(checkGoogleClaims(p, [IOS_CLIENT], nowSec(), "n2").ok, false);
  assert.equal(await verifyRs256("not-a-jwt", [pubJwk]), null);
});

async function rawFetch(method: string, path: string, headers: Record<string, string>) {
  return worker.fetch(new Request(ORIGIN + path, { method, headers: { "CF-Connecting-IP": ip, ...headers } }) as never, env as never, ctx);
}

test("CORS: เว็บของเราต่างโดเมนย่อยเรียกได้ · เว็บอื่นไม่ได้ · CSRF ยังกันเว็บอื่น", async () => {
  const SHOP = "https://kin-taew-nee-shop.kintaewnee.workers.dev";
  const pre = await rawFetch("OPTIONS", "/api/me", { Origin: SHOP, "Access-Control-Request-Method": "POST" });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get("Access-Control-Allow-Origin"), SHOP);
  assert.equal(pre.headers.get("Access-Control-Allow-Credentials"), "true");
  const evil = await rawFetch("OPTIONS", "/api/me", { Origin: "https://evil.example", "Access-Control-Request-Method": "POST" });
  assert.equal(evil.status, 403);
  assert.equal(evil.headers.get("Access-Control-Allow-Origin"), null);
  const get = await rawFetch("GET", "/api/me", { Origin: SHOP });
  assert.equal(get.headers.get("Access-Control-Allow-Origin"), SHOP);
  const same = await rawFetch("GET", "/api/me", { Origin: ORIGIN });
  assert.equal(same.headers.get("Access-Control-Allow-Origin"), null);
  // เปลี่ยนข้อมูลด้วยคุกกี้จากเว็บอื่น → ถูกกัน
  const post = await rawFetch("POST", "/api/auth/logout", { Origin: "https://evil.example", Cookie: "ktn_sid=x" });
  assert.equal(post.status, 403);
  const own = await rawFetch("POST", "/api/auth/logout", { Origin: SHOP, Cookie: "ktn_sid=x" });
  assert.notEqual(own.status, 403);
});

test("ร้าน: รายการออเดอร์และตัวนับ (คิวรีแบบใช้ดัชนี) ยังตอบครบ", async () => {
  const login = await call("POST", "/api/auth/demo", { app: true, body: { as: "shop" } });
  assert.equal(login.status, 200);
  const bearer = String(login.json.access_token);
  const orders = await call("GET", "/api/shop/orders", { bearer });
  assert.equal(orders.status, 200, JSON.stringify(orders.json));
  assert.ok(Array.isArray(orders.json.orders));
  const stats = orders.json.stats as Record<string, unknown>;
  for (const k of ["today", "sales_today", "month_completed"]) assert.ok(k in stats, k);
  const badges = await call("GET", "/api/shop/badges", { bearer });
  assert.equal(badges.status, 200, JSON.stringify(badges.json));
});
