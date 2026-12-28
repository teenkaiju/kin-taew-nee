// ข้อกำหนด App Store ของแอปลูกค้า: ลบบัญชี · แจ้งแชท + บล็อกร้าน · Sign in with Apple
import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { b64urlEncode, checkAppleClaims, type Jwk } from "../../worker/lib/jwt.ts";
import { resetAppleKeyCache, sha256HexOf } from "../../worker/services/apple-id.ts";
import { CUSTOMER_TERMS_VERSION } from "../../shared/terms.ts";
import { clearClosedShops } from "../../worker/services/shop-close.ts";
import { DELETED_NAME } from "../../worker/services/account-delete.ts";

const ORIGIN = "https://kin-taew-nee.kintaewnee.workers.dev";
const BUNDLE = "com.kintaewnee.customer";
let env: Record<string, unknown>;
let raw: ReturnType<typeof makeD1>["raw"];
let ipN = 0;
let ip = "";

beforeEach(() => {
  const db = makeD1();
  raw = db.raw;
  ip = `10.1.0.${++ipN}`;
  env = {
    DB: db.d1,
    APP_URL: ORIGIN,
    ADMIN_EMAILS: "boss@example.com",
    DEV_LOGIN: "true",
    DEMO_LOGIN: "true",
    QR_TTL_MIN: "15",
    ROAD_FACTOR: "1.3",
    APPLE_APP_CLIENT_IDS: BUNDLE,
    ASSETS: { fetch: async () => new Response("asset") },
  };
});

const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;

async function call(method: string, path: string, opts: { body?: unknown; bearer?: string; cookie?: string; origin?: boolean } = {}) {
  const headers: Record<string, string> = { "Content-Type": "application/json", "CF-Connecting-IP": ip, "X-Client": "app" };
  if (opts.bearer) headers.Authorization = `Bearer ${opts.bearer}`;
  if (opts.cookie) ((headers.Cookie = opts.cookie), delete headers["X-Client"]);
  if (opts.origin) headers.Origin = ORIGIN;
  const res = await worker.fetch(
    new Request(ORIGIN + path, { method, headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) }) as never,
    env as never,
    ctx
  );
  const text = await res.text();
  let json: Record<string, any> = {};
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, json, headers: res.headers };
}

/** เข้าสู่ระบบแบบแอป (dev) → { id, access, refresh } */
async function login(email: string) {
  const r = await call("POST", "/api/auth/dev", { body: { email, name: "ทดสอบ", platform: "ios" } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  const me = await call("GET", "/api/me", { bearer: r.json.access_token });
  return { id: String(me.json.user.id), access: String(r.json.access_token), refresh: String(r.json.refresh_token) };
}

let seq = 0;
function addShop(ownerId: string, name = "ร้านทดสอบ") {
  const id = `s${++seq}`;
  raw
    .prepare("INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES (?, ?, ?, '0800000000', 'ทดสอบ', 'approved', ?)")
    .run(id, ownerId, name, 1);
  return id;
}
function addOrder(shopId: string, customerId: string, status: string, extra: { phone?: string } = {}) {
  const id = `o${++seq}`;
  const t = Math.floor(Date.now() / 1000);
  raw
    .prepare(
      `INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, total, phone, delivery_note, qr_payload, qr_expires_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'delivery', ?, 5000, 5000, ?, 'หอใน ตึก 3', 'x', ?, ?, ?)`
    )
    .run(id, `C${seq}`, shopId, customerId, status, extra.phone ?? null, t + 900, t, t);
  return id;
}
const count = (sql: string, ...args: (string | number)[]) => Number((raw.prepare(sql).get(...args) as { n: number }).n);

// ---------- ลบบัญชี ----------
test("ลบบัญชี: ล้างข้อมูลส่วนตัว · token/คุกกี้เดิมใช้ไม่ได้ · ออเดอร์อยู่แต่ไม่มีเบอร์ · อีเมลเดิมสมัครใหม่ได้เป็นบัญชีใหม่", async () => {
  const owner = await login("owner@example.com");
  const shop = addShop(owner.id);
  const u = await login("nong@example.com");
  const web = await call("POST", "/api/auth/dev", { origin: true, cookie: "x=1", body: { email: "nong@example.com" } });
  const cookie = (web.headers.get("Set-Cookie") ?? "").split(";")[0];
  assert.match(cookie, /^ktn_sid=/);

  const done = addOrder(shop, u.id, "completed", { phone: "0812345678" });
  const unpaid = addOrder(shop, u.id, "pending_payment");
  raw.prepare("INSERT INTO order_messages (id, order_id, sender, body, created_at) VALUES ('m1', ?, 'customer', 'ฝากไว้หน้าห้อง', 1)").run(done);
  raw.prepare("UPDATE users SET nickname = 'น้อง', home_note = 'หอใน', promo_opt_in = 1, avatar_url = 'https://x/a.png' WHERE id = ?").run(u.id);
  raw.prepare("INSERT INTO favorites (user_id, shop_id, created_at) VALUES (?, ?, 1)").run(u.id, shop);
  raw.prepare("INSERT INTO saved_refund_accounts (user_id, channel, account_no, account_name, updated_at) VALUES (?, 'promptpay', 'x', 'y', 1)").run(u.id);
  raw.prepare("INSERT INTO push_subscriptions (endpoint, user_id, created_at) VALUES ('https://fcm.googleapis.com/x', ?, 1)").run(u.id);
  raw.prepare("INSERT INTO notifications (id, user_id, kind, title, body, url, created_at) VALUES ('n1', ?, 'x', 'ก', 'ข', '/', 1)").run(u.id);
  assert.equal((await call("POST", `/api/shops/${shop}/block`, { bearer: u.access })).status, 200);

  const del = await call("DELETE", "/api/account", { bearer: u.access });
  assert.equal(del.status, 200, JSON.stringify(del.json));
  assert.deepEqual(del.json, { ok: true });

  // token และคุกกี้เดิมใช้ไม่ได้ทั้งหมด
  assert.equal((await call("GET", "/api/me", { bearer: u.access })).json.user, null);
  assert.equal((await call("GET", "/api/account/refund-account", { bearer: u.access })).json.code, "invalid_token");
  const ref = await call("POST", "/api/auth/app/refresh", { body: { refresh_token: u.refresh } });
  assert.equal(ref.status, 401);
  assert.equal(ref.json.code, "invalid_grant");
  assert.equal((await call("GET", "/api/me", { cookie })).json.user, null);

  const row = raw.prepare("SELECT * FROM users WHERE id = ?").get(u.id) as Record<string, unknown>;
  assert.equal(row.name, DELETED_NAME);
  assert.equal(row.nickname, null);
  assert.equal(row.home_note, null);
  assert.equal(row.avatar_url, null);
  assert.equal(row.promo_opt_in, 0);
  assert.ok(row.deleted_at);
  assert.notEqual(row.email, "nong@example.com");
  for (const tbl of ["favorites", "saved_refund_accounts", "push_subscriptions", "notifications", "shop_blocks", "sessions", "app_grants"])
    assert.equal(count(`SELECT COUNT(*) n FROM ${tbl} WHERE user_id = ?`, u.id), 0, tbl);
  // ออเดอร์อยู่ให้ร้าน แต่ไม่มีเบอร์/จุดส่ง · แชทถูกลบ · ออเดอร์ที่ยังไม่จ่ายถูกยกเลิก
  const o = raw.prepare("SELECT phone, delivery_note, status FROM orders WHERE id = ?").get(done) as Record<string, unknown>;
  assert.deepEqual([o.phone, o.delivery_note, o.status], [null, null, "completed"]);
  assert.equal((raw.prepare("SELECT status FROM orders WHERE id = ?").get(unpaid) as { status: string }).status, "cancelled");
  assert.equal(count("SELECT COUNT(*) n FROM order_messages WHERE order_id = ?", done), 0);

  // อีเมลเดิมเข้าใหม่ = บัญชีใหม่ (ไม่ได้ของเก่าคืน)
  const again = await login("nong@example.com");
  assert.notEqual(again.id, u.id);
});

test("ลบบัญชี: ไม่เหลือที่อยู่ เมนูโปรด โค้ด รีวิว ข้อมูลการกิน · ไล่เช็กทุกตารางที่ผูกกับผู้ใช้ (ตารางใหม่ต้องเพิ่มใน account-delete.ts)", async () => {
  const shop = addShop((await login("owner@example.com")).id);
  const u = await login("nong@example.com");
  const other = await login("other@example.com");
  const done = addOrder(shop, u.id, "completed");
  const keep = addOrder(shop, other.id, "completed");
  raw.prepare("INSERT INTO menu_items (id, shop_id, name, price) VALUES ('mi1', ?, 'ข้าว', 4000)").run(shop);
  raw.prepare("INSERT INTO favorite_menus (user_id, menu_item_id, created_at) VALUES (?, 'mi1', 1)").run(u.id);
  raw
    .prepare("INSERT INTO reviews (order_id, shop_id, customer_id, rating, body, created_at) VALUES (?, ?, ?, 2, 'ข้าวแข็ง', 1), (?, ?, ?, 5, 'อร่อย', 1)")
    .run(done, shop, u.id, keep, shop, other.id);
  raw.prepare("UPDATE shops SET rating_sum = 7, rating_count = 2 WHERE id = ?").run(shop);
  raw.prepare("UPDATE orders SET diet_note = 'แพ้ถั่ว' WHERE id = ?").run(done);
  assert.equal(
    (await call("POST", "/api/account/addresses", { bearer: u.access, body: { label: "หอ", note: "ห้อง 305", lat: 13.82, lng: 100.51 } })).status,
    200
  );
  // ชื่อเรียกส่วนตัวแยกจากชื่อสถานที่ · แอปรุ่นเก่าไม่ส่ง place: แก้โน้ตแล้วชื่อสถานที่อยู่ แต่ย้ายหมุดไปไกลแล้วไม่ค้าง
  const spot = () => raw.prepare("SELECT id, label, place FROM saved_addresses").get() as { id: string; label: string; place: string | null };
  assert.equal(spot().place, null);
  const edit = (body: object) => call("PATCH", `/api/account/addresses/${spot().id}`, { bearer: u.access, body });
  await edit({ label: "บ้าน", place: "S9 Residence" });
  await edit({ note: "ห้อง 306" });
  assert.deepEqual([spot().label, spot().place], ["บ้าน", "S9 Residence"]);
  await edit({ lat: 13.83, lng: 100.51 });
  assert.equal(spot().place, null);
  assert.equal((await call("PUT", "/api/account/diet", { bearer: u.access, body: { allergies: ["ถั่ว"] } })).status, 200);
  assert.equal((await call("DELETE", "/api/account", { bearer: u.access })).status, 200);

  // ตารางที่เก็บไว้ได้: ออเดอร์/ข้อพิพาท/เรื่องแจ้งเป็นหลักฐานของร้านและทีมงาน (ชื่อถูกล้างแล้ว) · พนักงานที่ออกแล้ว
  const kept = new Set(["orders", "disputes", "order_problems", "chat_reports", "shop_staff"]);
  const cols = raw
    .prepare(
      "SELECT m.name AS t, p.name AS c FROM sqlite_master m JOIN pragma_table_info(m.name) p WHERE m.type = 'table' AND p.name IN ('user_id', 'customer_id', 'reporter_id', 'owner_user_id')"
    )
    .all() as { t: string; c: string }[];
  assert.ok(cols.length > 15);
  for (const { t, c } of cols) if (!kept.has(t)) assert.equal(count(`SELECT COUNT(*) n FROM ${t} WHERE ${c} = ?`, u.id), 0, `${t}.${c}`);
  const row = raw.prepare("SELECT * FROM users WHERE id = ?").get(u.id) as Record<string, unknown>;
  for (const k of ["diet_json", "notify_prefs", "invite_code", "home_note", "last_seen_at"]) assert.equal(row[k], null, k);
  assert.equal((raw.prepare("SELECT diet_note FROM orders WHERE id = ?").get(done) as { diet_note: null }).diet_note, null);
  // รีวิวของคนอื่นอยู่ครบ คะแนนร้านเหลือเฉพาะของคนอื่น
  assert.deepEqual({ ...(raw.prepare("SELECT rating_sum, rating_count FROM shops WHERE id = ?").get(shop) as object) }, { rating_sum: 5, rating_count: 1 });
  assert.equal(count("SELECT COUNT(*) n FROM reviews"), 1);
});

test("ข่าวโปรโมชัน: ไม่ได้ติ๊กรับ = ปิด · ช่องติ๊กในโปรไฟล์กับสวิตช์ในการแจ้งเตือนเป็นค่าเดียวกัน", async () => {
  const u = await login("nong@example.com");
  const prefs = async () => (await call("GET", "/api/account/notify-prefs", { bearer: u.access })).json.prefs;
  assert.equal((await prefs()).promo, false);
  assert.equal((await prefs()).order, true);
  await call("POST", "/api/account/profile", { bearer: u.access, body: { name: "น้อง ใจดี", nickname: "น้อง", promo: true } });
  assert.equal((await prefs()).promo, true);
  // ปิดหมวดอื่นไม่กระทบโปรโมชัน
  assert.deepEqual((await call("PUT", "/api/account/notify-prefs", { bearer: u.access, body: { chat: false } })).json.prefs.promo, true);
  await call("PUT", "/api/account/notify-prefs", { bearer: u.access, body: { promo: false } });
  assert.equal((await call("GET", "/api/me", { bearer: u.access })).json.user.promo_opt_in, false);
  assert.equal((await prefs()).promo, false);
});

test("ลบบัญชีไม่ได้: เป็นเจ้าของร้าน / พนักงาน / มีออเดอร์ที่ยังไม่จบ / คืนเงินค้าง = 409 · บัญชีทดลอง = 403 · ไม่ล็อกอิน = 401", async () => {
  const owner = await login("owner@example.com");
  const shop = addShop(owner.id);
  const r1 = await call("DELETE", "/api/account", { bearer: owner.access });
  assert.equal(r1.status, 409);
  assert.equal(r1.json.code, "has_shop");

  const staff = await login("staff@example.com");
  raw.prepare("INSERT INTO shop_staff (id, shop_id, user_id, role, created_at) VALUES ('st1', ?, ?, 'front', 1)").run(shop, staff.id);
  assert.equal((await call("DELETE", "/api/account", { bearer: staff.access })).json.code, "is_staff");

  const cust = await login("cust@example.com");
  const o = addOrder(shop, cust.id, "preparing");
  const r3 = await call("DELETE", "/api/account", { bearer: cust.access });
  assert.equal(r3.status, 409);
  assert.equal(r3.json.code, "open_orders");
  raw.prepare("UPDATE orders SET status = 'cancelled' WHERE id = ?").run(o);
  raw
    .prepare("INSERT INTO refunds (id, order_id, amount, reason, status, created_at, updated_at) VALUES ('r1', ?, 5000, 'x', 'awaiting_transfer', 1, 1)")
    .run(o);
  assert.equal((await call("DELETE", "/api/account", { bearer: cust.access })).json.code, "open_refund");
  raw.prepare("UPDATE refunds SET status = 'done' WHERE id = 'r1'").run();
  assert.equal((await call("DELETE", "/api/account", { bearer: cust.access })).status, 200);
  // บัญชีถูกลบแล้วยังอยู่ในฐานข้อมูล (ออเดอร์อ้างถึง) แต่ไม่มีชื่อเดิม
  assert.equal((raw.prepare("SELECT name FROM users WHERE id = ?").get(cust.id) as { name: string }).name, DELETED_NAME);

  const demo = await call("POST", "/api/auth/demo", { body: { as: "customer" } });
  assert.equal((await call("DELETE", "/api/account", { bearer: demo.json.access_token })).status, 403);
  assert.equal((await call("DELETE", "/api/account")).status, 401);
});

test("เจ้าของร้านลบบัญชีเอง: ต้องไม่มีออเดอร์/เงินคืน/เรื่องร้องเรียนค้าง · ร้านปิดถาวร Token หาย พนักงานหลุด · พร้อมเพย์อยู่จนโอนคืนครบ", async () => {
  const owner = await login("owner@example.com");
  const shop = addShop(owner.id, "ร้านจะปิด");
  const staff = await login("staff@example.com");
  const cust = await login("cust@example.com");
  raw.prepare("INSERT INTO shop_staff (id, shop_id, user_id, role, created_at) VALUES ('st1', ?, ?, 'front', 1)").run(shop, staff.id);
  raw.prepare("INSERT INTO menu_items (id, shop_id, name, price) VALUES ('mi1', ?, 'ข้าว', 4000)").run(shop);
  raw.prepare("UPDATE shops SET token_balance = 120, phone = '0812345678', is_open = 1 WHERE id = ?").run(shop);
  const o = addOrder(shop, cust.id, "preparing");
  const check = () => call("GET", "/api/account/delete-check?with_shop=1", { bearer: owner.access });
  const del = () => call("DELETE", "/api/account?with_shop=1", { bearer: owner.access });

  // แอปรุ่นเก่า (ไม่ส่ง with_shop) ยังลบไม่ได้เหมือนเดิม แต่รู้ชื่อร้าน
  const old = await call("GET", "/api/account/delete-check", { bearer: owner.access });
  assert.equal(old.json.block.code, "has_shop");
  assert.deepEqual(old.json.shop, { role: "owner", name: "ร้านจะปิด", tokens: 120, staff: 1, payback: 0 });
  assert.equal((await check()).json.block.code, "shop_orders");
  assert.equal((await del()).status, 409);
  raw.prepare("UPDATE orders SET status = 'completed', paid_at = 5, platform_discount = 2000 WHERE id = ?").run(o);
  raw
    .prepare("INSERT INTO refunds (id, order_id, amount, reason, status, created_at, updated_at) VALUES ('r1', ?, 5000, 'x', 'awaiting_transfer', 1, 1)")
    .run(o);
  assert.equal((await del()).json.code, "shop_refunds");
  raw.prepare("UPDATE refunds SET status = 'done' WHERE id = 'r1'").run();
  assert.equal((await check()).json.ok, true);
  assert.equal((await check()).json.shop.payback, 2000);
  assert.equal((await del()).status, 200);

  const row = () => raw.prepare("SELECT * FROM shops WHERE id = ?").get(shop) as Record<string, unknown>;
  assert.deepEqual([row().status, row().is_open, row().token_balance, row().phone, row().promptpay_id], ["rejected", 0, 0, "", "0800000000"]);
  assert.ok(row().closed_at);
  assert.equal(count("SELECT COALESCE(SUM(delta), 0) n FROM token_ledger WHERE shop_id = ? AND kind = 'closed'", shop), -120);
  assert.equal(count("SELECT COUNT(*) n FROM shop_staff WHERE shop_id = ? AND removed_at IS NULL", shop), 0);
  assert.equal(count("SELECT COUNT(*) n FROM menu_items WHERE shop_id = ? AND deleted_at IS NULL", shop), 0);
  assert.equal((await call("GET", "/api/me", { bearer: staff.access })).json.staff, null);
  assert.equal((await call("GET", `/api/shops/${shop}`)).status, 404);
  // แอดมินเปิดร้านที่ปิดถาวรคืนไม่ได้
  const admin = await login("boss@example.com");
  assert.equal((await call("POST", `/api/admin/shops/${shop}/decision`, { bearer: admin.access, body: { decision: "approve" } })).status, 404);

  // โอนคืนส่วนลดครบแล้ว งานประจำวันจึงลบพร้อมเพย์
  await clearClosedShops(env as never).run();
  assert.equal(row().promptpay_id, "0800000000");
  raw.prepare("UPDATE orders SET payback_id = 'p1' WHERE id = ?").run(o);
  await clearClosedShops(env as never).run();
  assert.equal(row().promptpay_id, "");
  // อีเมลเดิมกลับมาเปิดร้านใหม่ได้
  assert.equal((await call("GET", "/api/me", { bearer: (await login("owner@example.com")).access })).json.shop, null);
});

test("พนักงานลบบัญชี: ออกจากร้านให้เอง งานส่งกลับมาที่ร้าน", async () => {
  const shop = addShop((await login("owner@example.com")).id);
  const rider = await login("rider@example.com");
  const cust = await login("cust@example.com");
  raw.prepare("INSERT INTO shop_staff (id, shop_id, user_id, role, created_at) VALUES ('st1', ?, ?, 'delivery', 1)").run(shop, rider.id);
  const o = addOrder(shop, cust.id, "delivering");
  raw.prepare("UPDATE orders SET courier_id = ? WHERE id = ?").run(rider.id, o);
  assert.equal((await call("GET", "/api/account/delete-check?with_shop=1", { bearer: rider.access })).json.shop.role, "delivery");
  assert.equal((await call("DELETE", "/api/account?with_shop=1", { bearer: rider.access })).status, 200);
  assert.equal(count("SELECT COUNT(*) n FROM shop_staff WHERE user_id = ? AND removed_at IS NULL", rider.id), 0);
  assert.equal((raw.prepare("SELECT courier_id FROM orders WHERE id = ?").get(o) as { courier_id: null }).courier_id, null);
  assert.equal((raw.prepare("SELECT status FROM shops WHERE id = ?").get(shop) as { status: string }).status, "approved");
});

// ---------- บล็อกร้าน + แจ้งแชท ----------
test("บล็อกร้าน: ร้านหายจากรายการ/ค้นหาของลูกค้าคนนี้ · ร้านส่งแชทไม่ได้ · ลูกค้าไม่เห็นข้อความร้าน · ยกเลิกบล็อกแล้วกลับมา", async () => {
  const owner = await login("owner@example.com");
  const shop = addShop(owner.id, "ร้านบล็อก");
  const other = addShop((await login("owner2@example.com")).id, "ร้านอื่น");
  for (const s of [shop, other])
    raw.prepare("INSERT INTO menu_items (id, shop_id, name, price, options, ingredients) VALUES (?, ?, 'ข้าวผัดกุ้ง', 5000, '[]', '[]')").run(`m-${s}`, s);
  const u = await login("nong@example.com");
  const o = addOrder(shop, u.id, "preparing");
  raw.prepare("INSERT INTO order_messages (id, order_id, sender, body, created_at) VALUES ('msg1', ?, 'shop', 'ข้อความร้าน', 1)").run(o);
  raw.prepare("INSERT INTO order_messages (id, order_id, sender, body, created_at) VALUES ('msg2', ?, 'customer', 'ข้อความลูกค้า', 2)").run(o);

  assert.equal((await call("POST", "/api/shops/nope/block", { bearer: u.access })).status, 404);
  assert.equal((await call("POST", `/api/shops/${shop}/block`, { bearer: u.access })).status, 200);
  assert.equal((await call("POST", `/api/shops/${shop}/block`, { bearer: u.access })).status, 200); // ซ้ำได้
  assert.deepEqual((await call("GET", "/api/blocks", { bearer: u.access })).json.shop_ids, [shop]);

  const ids = (r: { json: Record<string, any> }) => (r.json.shops as { id: string }[]).map((s) => s.id).sort();
  const anon = await call("GET", "/api/shops");
  assert.deepEqual(ids(anon), [other, shop].sort());
  const mine = await call("GET", "/api/shops", { bearer: u.access });
  assert.deepEqual(ids(mine), [other]);
  assert.equal(mine.headers.get("Cache-Control"), "private, no-store");
  const search = await call("GET", "/api/search?q=" + encodeURIComponent("ข้าวผัด"), { bearer: u.access });
  assert.deepEqual(
    (search.json.items as { shop_id: string }[]).map((i) => i.shop_id),
    [other]
  );
  assert.deepEqual(
    (search.json.results as { shop_id: string }[]).map((r) => r.shop_id),
    [other]
  );
  // คนอื่นยังเห็นครบ (แคชร่วมกันไม่ถูกกรอง)
  assert.equal((await call("GET", "/api/search?q=" + encodeURIComponent("ข้าวผัด"))).json.items.length, 2);

  const send = await call("POST", `/api/orders/${o}/messages`, { bearer: owner.access, body: { body: "สวัสดี" } });
  assert.equal(send.status, 403);
  assert.equal(send.json.code, "blocked");
  const view = await call("GET", `/api/orders/${o}/messages`, { bearer: u.access });
  assert.equal(view.json.blocked, true);
  assert.deepEqual(
    (view.json.messages as { id: string }[]).map((m) => m.id),
    ["msg2"]
  );
  // ลูกค้ายังส่งหาร้านได้
  assert.equal((await call("POST", `/api/orders/${o}/messages`, { bearer: u.access, body: { body: "ขอบคุณ" } })).status, 200);

  assert.equal((await call("DELETE", `/api/shops/${shop}/block`, { bearer: u.access })).status, 200);
  assert.deepEqual((await call("GET", "/api/blocks", { bearer: u.access })).json.shop_ids, []);
  assert.equal((await call("POST", `/api/orders/${o}/messages`, { bearer: owner.access, body: { body: "สวัสดี" } })).status, 200);
  assert.equal((await call("GET", `/api/orders/${o}/messages`, { bearer: u.access })).json.messages.length, 4);
});

test("แจ้งแชท: ลูกค้าแจ้งข้อความร้าน → แอดมินเห็นพร้อมสำเนาข้อความ → ปิดเรื่องได้ · คนอื่น/ไม่มีเหตุผล แจ้งไม่ได้", async () => {
  // แอดมินเข้าด้วยรหัสทดสอบได้เมื่อยังไม่ได้ตั้ง Google
  const admin = await login("boss@example.com");
  const owner = await login("owner@example.com");
  const shop = addShop(owner.id);
  const u = await login("nong@example.com");
  const o = addOrder(shop, u.id, "completed");
  raw.prepare("INSERT INTO order_messages (id, order_id, sender, body, created_at) VALUES ('bad', ?, 'shop', 'คำหยาบ', 1)").run(o);
  raw.prepare("INSERT INTO order_messages (id, order_id, sender, body, created_at) VALUES ('mine', ?, 'customer', 'อะไรนะ', 2)").run(o);

  assert.equal((await call("POST", `/api/orders/${o}/report`, { bearer: u.access, body: { reason: "  " } })).status, 400);
  assert.equal((await call("POST", `/api/orders/${o}/report`, { bearer: u.access, body: { reason: "หยาบคาย", message_id: "mine" } })).status, 404);
  assert.equal((await call("POST", `/api/orders/${o}/report`, { bearer: owner.access, body: { reason: "x" } })).status, 404);
  const r = await call("POST", `/api/orders/${o}/report`, { bearer: u.access, body: { reason: "หยาบคาย", message_id: "bad" } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(typeof r.json.id, "string");
  // แจ้งข้อความเดิมซ้ำ = เรื่องเดิม
  assert.equal((await call("POST", `/api/orders/${o}/report`, { bearer: u.access, body: { reason: "อีกที", message_id: "bad" } })).json.id, r.json.id);
  // ไม่ระบุข้อความ = เก็บแชทล่าสุดทั้งหมด
  const all = await call("POST", `/api/orders/${o}/report`, { bearer: u.access, body: { reason: "ทั้งแชท" } });
  assert.equal(all.status, 200);

  assert.equal((await call("GET", "/api/admin/chat-reports", { bearer: u.access })).status, 403);
  const list = await call("GET", "/api/admin/chat-reports", { bearer: admin.access });
  assert.equal(list.status, 200, JSON.stringify(list.json));
  const reports = list.json.reports as { id: string; reason: string; excerpt: { body: string; reported: boolean }[] }[];
  assert.equal(reports.length, 2);
  const one = reports.find((x) => x.id === r.json.id)!;
  assert.deepEqual(one.excerpt, [{ id: "bad", sender: "shop", body: "คำหยาบ", created_at: 1, reported: true }]);
  assert.equal(reports.find((x) => x.id === all.json.id)!.excerpt.length, 2);

  // แชทถูกลบทีหลัง (cron) สำเนาในเรื่องยังอยู่
  raw.prepare("DELETE FROM order_messages WHERE order_id = ?").run(o);
  const close = await call("POST", `/api/admin/chat-reports/${r.json.id}/close`, { bearer: admin.access, body: { note: "เตือนร้านแล้ว" } });
  assert.equal(close.status, 200);
  assert.equal((await call("POST", `/api/admin/chat-reports/${r.json.id}/close`, { bearer: admin.access, body: {} })).status, 404);
  const closed = await call("GET", "/api/admin/chat-reports?status=closed", { bearer: admin.access });
  assert.equal(closed.json.reports[0].admin_note, "เตือนร้านแล้ว");
  assert.equal(closed.json.reports[0].excerpt[0].body, "คำหยาบ");
});

// ---------- Sign in with Apple ----------
const keys = await crypto.subtle.generateKey(
  { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
  true,
  ["sign", "verify"]
);
const pubJwk = { ...((await crypto.subtle.exportKey("jwk", keys.publicKey)) as Jwk), kid: "apple1", alg: "RS256", use: "sig" };

async function appleToken(claims: Record<string, unknown>, kid = "apple1") {
  const enc = (o: unknown) => b64urlEncode(new TextEncoder().encode(JSON.stringify(o)));
  const input = `${enc({ alg: "RS256", kid })}.${enc(claims)}`;
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", keys.privateKey, new TextEncoder().encode(input)));
  return `${input}.${b64urlEncode(sig)}`;
}
const nowSec = () => Math.floor(Date.now() / 1000);
const RAW_NONCE = "raw-nonce-123";
const appleClaims = async (extra: Record<string, unknown> = {}) => ({
  iss: "https://appleid.apple.com",
  aud: BUNDLE,
  sub: "001234.abcdef.0001",
  email: "xyz@privaterelay.appleid.com",
  email_verified: "true",
  is_private_email: "true",
  nonce: await sha256HexOf(RAW_NONCE),
  nonce_supported: true,
  iat: nowSec(),
  exp: nowSec() + 600,
  ...extra,
});

const appleCalls: { url: string; form: Record<string, string> }[] = [];
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url === "https://appleid.apple.com/auth/keys") return new Response(JSON.stringify({ keys: [pubJwk] }));
  if (url.startsWith("https://appleid.apple.com/auth/")) {
    appleCalls.push({ url, form: Object.fromEntries(init!.body as URLSearchParams) });
    return new Response(url.endsWith("/token") ? JSON.stringify({ refresh_token: "apple-refresh-1" }) : "", { status: 200 });
  }
  return realFetch(input, init);
}) as typeof fetch;
after(() => {
  globalThis.fetch = realFetch;
});

const appleLogin = async (token: string, extra: Record<string, unknown> = {}) =>
  call("POST", "/api/auth/app/apple", { body: { identity_token: token, nonce: RAW_NONCE, device_name: "iPhone", platform: "ios", ...extra } });

test("Apple: token ถูกต้อง = ได้คู่ token via apple · ครั้งต่อไปไม่มีอีเมลก็ได้บัญชีเดิม (ผูกด้วย sub) · ชื่อจากแอปใช้ตอนสร้าง", async () => {
  resetAppleKeyCache();
  const first = await appleLogin(await appleToken(await appleClaims()), { name: "  สมชาย   ใจดี " });
  assert.equal(first.status, 200, JSON.stringify(first.json));
  assert.match(String(first.json.access_token), /^ktn_at_/);
  assert.match(String(first.json.refresh_token), /^ktn_rt_/);
  const me = await call("GET", "/api/me", { bearer: first.json.access_token });
  assert.equal(me.json.user.via, "apple");
  assert.equal(me.json.user.name, "สมชาย ใจดี");
  assert.equal(me.json.user.email, "xyz@privaterelay.appleid.com");

  const { email: _e, email_verified: _v, ...noEmail } = await appleClaims();
  const second = await appleLogin(await appleToken(noEmail));
  assert.equal(second.status, 200);
  const me2 = await call("GET", "/api/me", { bearer: second.json.access_token });
  assert.equal(me2.json.user.id, me.json.user.id);
  assert.equal(me2.json.user.name, "สมชาย ใจดี");

  // ไม่มีอีเมลตั้งแต่แรก = บัญชีใหม่แบบไม่มีอีเมล (ไม่โชว์อีเมลปลอม)
  const fresh = await appleLogin(await appleToken({ ...noEmail, sub: "009999.zzz.0002" }));
  assert.equal(fresh.status, 200);
  const me3 = await call("GET", "/api/me", { bearer: fresh.json.access_token });
  assert.notEqual(me3.json.user.id, me.json.user.id);
  assert.equal(me3.json.user.email, "");

  // ลบบัญชีแล้ว Apple ID เดิมเข้าได้เป็นบัญชีใหม่
  assert.equal((await call("DELETE", "/api/account", { bearer: second.json.access_token })).status, 200);
  const back = await appleLogin(await appleToken(noEmail));
  assert.equal(back.status, 200);
  assert.notEqual((await call("GET", "/api/me", { bearer: back.json.access_token })).json.user.id, me.json.user.id);
});

test("Apple: nonce ผิด / aud ผิด / iss ผิด / หมดอายุ / ลายเซ็นปลอม = 401 · ไม่ส่ง nonce = 400 · ไม่ได้ตั้งค่า = 503 · /auth/config", async () => {
  resetAppleKeyCache();
  const bad = async (claims: Record<string, unknown>, extra: Record<string, unknown> = {}, kid?: string) =>
    (await appleLogin(await appleToken(claims, kid), extra)).status;
  assert.equal(await bad(await appleClaims(), { nonce: "other-nonce" }), 401);
  assert.equal(await bad(await appleClaims({ nonce: RAW_NONCE })), 401); // ต้องเป็น sha256 ของ nonce ดิบ
  assert.equal(await bad(await appleClaims({ aud: "com.someone.else" })), 401);
  assert.equal(await bad(await appleClaims({ iss: "https://accounts.google.com" })), 401);
  assert.equal(await bad(await appleClaims({ exp: nowSec() - 3600 })), 401);
  assert.equal(await bad(await appleClaims(), {}, "unknown-kid"), 401);
  const forged = (await appleToken(await appleClaims())).replace(/\.[^.]+$/, ".AAAA");
  assert.equal((await appleLogin(forged)).status, 401);
  assert.equal((await call("POST", "/api/auth/app/apple", { body: { identity_token: await appleToken(await appleClaims()) } })).status, 400);

  assert.equal((await call("GET", "/api/auth/config")).json.app.apple, true);
  env.APPLE_APP_CLIENT_IDS = undefined;
  assert.equal((await appleLogin("x.y.z")).status, 503);
  assert.equal((await call("GET", "/api/auth/config")).json.app.apple, false);
});

test("checkAppleClaims: อีเมลที่ยังไม่ยืนยันไม่ใช้ · nonce ตัวพิมพ์ใหญ่ก็ได้", async () => {
  const p = await appleClaims({ email_verified: false });
  const r = checkAppleClaims(p, [BUNDLE], nowSec(), String(p.nonce).toUpperCase());
  assert.equal(r.ok, true);
  assert.equal(r.ok && r.claims.email, null);
});

test("Apple: แอปร้านค้าใช้ Bundle ID ของตัวเอง · มีกุญแจครบ = เก็บสิทธิ์แบบปิดผนึกแล้วยกเลิกตอนลบบัญชี · ไม่มีกุญแจ = ไม่เรียก Apple", async () => {
  resetAppleKeyCache();
  env.APPLE_APP_CLIENT_IDS = `${BUNDLE},com.kintaewnee.shop`;
  const jobs: Promise<unknown>[] = [];
  const keep = ctx.waitUntil;
  ctx.waitUntil = (p: Promise<unknown>) => void jobs.push(p);
  try {
    const token = await appleToken(await appleClaims({ aud: "com.kintaewnee.shop" }));
    assert.equal((await appleLogin(token, { authorization_code: "code-0" })).status, 200);
    await Promise.all(jobs);
    assert.equal(appleCalls.length, 0);

    const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const p8 = Buffer.from(await crypto.subtle.exportKey("pkcs8", pair.privateKey)).toString("base64");
    Object.assign(env, {
      APPLE_TEAM_ID: "TEAM123456",
      APPLE_KEY_ID: "KEY1234567",
      APPLE_KEY_P8: `-----BEGIN PRIVATE KEY-----\n${p8}\n-----END PRIVATE KEY-----`,
      DATA_KEY: Buffer.alloc(32, 7).toString("base64"),
    });
    const r = await appleLogin(token, { authorization_code: "code-1" });
    await Promise.all(jobs);
    assert.equal(appleCalls.length, 1);
    assert.equal(appleCalls[0].form.client_id, "com.kintaewnee.shop");
    assert.equal(appleCalls[0].form.code, "code-1");
    const [h, p, sig] = appleCalls[0].form.client_secret.split(".");
    assert.ok(
      await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pair.publicKey, Buffer.from(sig, "base64url"), new TextEncoder().encode(`${h}.${p}`))
    );
    assert.equal(JSON.parse(Buffer.from(p, "base64url").toString()).sub, "com.kintaewnee.shop");
    const stored = raw.prepare("SELECT apple_refresh, apple_client FROM users WHERE apple_sub IS NOT NULL").get() as Record<string, string>;
    assert.match(stored.apple_refresh, /^enc1:/);
    assert.equal((await call("DELETE", "/api/account", { bearer: r.json.access_token })).status, 200);
    await Promise.all(jobs);
    assert.equal(appleCalls[1].url, "https://appleid.apple.com/auth/revoke");
    assert.equal(appleCalls[1].form.token, "apple-refresh-1");
    assert.equal(count("SELECT COUNT(*) n FROM users WHERE apple_refresh IS NOT NULL"), 0);
  } finally {
    ctx.waitUntil = keep;
  }
});

test("ร้านแจ้งและบล็อกลูกค้า: หน้าร้านแจ้งได้แต่บล็อกไม่ได้ · ถูกบล็อกแล้วสั่งไม่ได้ · ปลดบล็อกได้ · ร้านอื่นยุ่งไม่ได้", async () => {
  const owner = await login("owner@example.com");
  const shop = addShop(owner.id);
  const front = await login("front@example.com");
  const stranger = await login("owner2@example.com");
  addShop(stranger.id);
  raw.prepare("INSERT INTO shop_staff (id, shop_id, user_id, role, created_at) VALUES ('st1', ?, ?, 'front', 1)").run(shop, front.id);
  const cust = await login("cust@example.com");
  raw.prepare("UPDATE users SET nickname = 'ต้น', name = 'ต้น ใจดี' WHERE id = ?").run(cust.id);
  const o = addOrder(shop, cust.id, "preparing");
  raw.prepare("INSERT INTO order_messages (id, order_id, sender, body, created_at) VALUES ('m1', ?, 'customer', 'ด่าร้าน', 1)").run(o);

  const rep = `/api/shop/orders/${o}/report-customer`;
  assert.equal((await call("POST", rep, { bearer: front.access, body: { reason: "" } })).status, 400);
  const r = await call("POST", rep, { bearer: front.access, body: { reason: "ด่าพนักงาน" } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal((await call("POST", rep, { bearer: front.access, body: { reason: "ซ้ำ" } })).json.id, r.json.id);
  assert.equal((await call("POST", rep, { bearer: stranger.access, body: { reason: "x" } })).status, 404);
  assert.equal((await call("POST", rep, { bearer: cust.access, body: { reason: "x" } })).status, 404);
  const admin = await login("boss@example.com");
  const seen = (await call("GET", "/api/admin/chat-reports", { bearer: admin.access })).json.reports[0];
  assert.deepEqual([seen.kind, seen.excerpt[0].body], ["customer", "ด่าร้าน"]);

  assert.equal((await call("POST", `/api/shop/orders/${o}/block-customer`, { bearer: front.access })).status, 403);
  assert.equal((await call("POST", `/api/shop/orders/${o}/block-customer`, { bearer: owner.access })).status, 200);
  const list = (await call("GET", "/api/shop/blocked", { bearer: owner.access })).json.customers;
  assert.deepEqual(
    list.map((x: { name: string }) => x.name),
    ["ต้น"]
  );
  await call("POST", "/api/account/accept-terms", { bearer: cust.access, body: {} });
  raw.prepare("UPDATE users SET terms_version = (SELECT ?) WHERE id = ?").run(CUSTOMER_TERMS_VERSION, cust.id);
  const buy = () => call("POST", "/api/orders", { bearer: cust.access, body: { shopId: shop, method: "pickup", items: [] } });
  assert.equal((await buy()).json.code, "blocked_by_shop");
  assert.equal((await call("DELETE", `/api/shop/blocked/${cust.id}`, { bearer: owner.access })).status, 200);
  assert.notEqual((await buy()).json.code, "blocked_by_shop");
});

test("แจ้งรีวิว → แอดมินซ่อน: หายจากหน้าร้านและไม่นับดาว · แสดงคืนได้ · คำหยาบในรีวิวถูกแทนก่อนเก็บ แชทไม่กรอง", async () => {
  const owner = await login("owner@example.com");
  const shop = addShop(owner.id);
  const cust = await login("cust@example.com");
  const o = addOrder(shop, cust.id, "completed");
  assert.equal((await call("POST", `/api/orders/${o}/review`, { bearer: cust.access, body: { rating: 1, body: "เหี้ยมาก ข้าวแข็ง" } })).status, 200);
  let n = 0; // คำตอบแคชร่วมกันช่วงสั้น ๆ ที่ edge: เปลี่ยนที่อยู่ให้ได้ค่าใหม่
  const rows = async () => (await call("GET", `/api/shops/${shop}/reviews?n=${n++}`)).json.reviews as { id: string; body: string }[];
  // กติกา auto_hide เปิดอยู่: มีคำหยาบ = ซ่อนไว้ก่อน รอแอดมินกดแสดง
  assert.deepEqual(await rows(), []);
  const boss = await login("boss@example.com");
  assert.equal((await call("POST", `/api/admin/reviews/${o}/hide`, { bearer: boss.access, body: { hide: false } })).status, 200);
  assert.deepEqual(
    (await rows()).map((x) => [x.id, x.body]),
    [[o, "***มาก ข้าวแข็ง"]]
  );
  const live = addOrder(shop, cust.id, "preparing");
  assert.equal((await call("POST", `/api/orders/${live}/messages`, { bearer: cust.access, body: { body: "เร็วหน่อยไอ้สัตว์" } })).status, 200);
  assert.equal((raw.prepare("SELECT body FROM order_messages WHERE order_id = ?").get(live) as { body: string }).body, "เร็วหน่อยไอ้สัตว์");

  assert.equal((await call("POST", `/api/reviews/${o}/report`, { body: { reason: "x" } })).status, 401);
  assert.equal((await call("POST", `/api/reviews/${o}/report`, { bearer: owner.access, body: { reason: "ไม่จริง" } })).status, 200);
  const admin = await login("boss@example.com");
  const stars = () => ({ ...(raw.prepare("SELECT rating_sum, rating_count FROM shops WHERE id = ?").get(shop) as object) });
  assert.equal((await call("POST", `/api/admin/reviews/${o}/hide`, { bearer: owner.access })).status, 403);
  assert.equal((await call("POST", `/api/admin/reviews/${o}/hide`, { bearer: admin.access })).status, 200);
  assert.equal((await call("POST", `/api/admin/reviews/${o}/hide`, { bearer: admin.access })).status, 404);
  assert.deepEqual(await rows(), []);
  assert.deepEqual(stars(), { rating_sum: 0, rating_count: 0 });
  const rep = (await call("GET", "/api/admin/chat-reports", { bearer: admin.access })).json.reports[0];
  assert.deepEqual([rep.kind, rep.review_hidden, rep.excerpt[0].reported], ["review", 1, true]);
  // แก้รีวิวที่ซ่อน = ยังซ่อนและดาวร้านไม่ขยับ
  assert.equal((await call("PATCH", `/api/orders/${o}/review`, { bearer: cust.access, body: { rating: 5, body: "ดี" } })).status, 200);
  assert.deepEqual(stars(), { rating_sum: 0, rating_count: 0 });
  assert.equal((await call("POST", `/api/admin/reviews/${o}/hide`, { bearer: admin.access, body: { hide: false } })).status, 200);
  assert.deepEqual(stars(), { rating_sum: 5, rating_count: 1 });
});

test("พิจารณารีวิว: คำหยาบถูกซ่อนรอตัดสิน · แก้รีวิวเป็นคำหยาบก็ซ่อน · ปล่อยไว้ ซ่อนต่อ และเตือนคนเขียนได้ · ปิดเรื่องแล้วหายจากงานที่รอ", async () => {
  const owner = await login("owner@example.com");
  const shop = addShop(owner.id);
  const cust = await login("cust@example.com");
  const admin = await login("boss@example.com");
  const stars = () => ({ ...(raw.prepare("SELECT rating_sum, rating_count FROM shops WHERE id = ?").get(shop) as object) });
  const tasks = async () =>
    ((await call("GET", "/api/admin/tasks", { bearer: admin.access })).json.tasks as { kind: string; id: string }[])
      .filter((x) => x.kind === "review")
      .map((x) => x.id);
  const decide = (id: string, body: object) => call("POST", `/api/admin/reviews/${id}/decide`, { bearer: admin.access, body });

  const a = addOrder(shop, cust.id, "completed");
  await call("POST", `/api/orders/${a}/review`, { bearer: cust.access, body: { rating: 4, body: "ดีมาก" } });
  assert.deepEqual(stars(), { rating_sum: 4, rating_count: 1 });
  assert.equal((await call("PATCH", `/api/orders/${a}/review`, { bearer: cust.access, body: { rating: 1, body: "ค ว ย" } })).status, 200);
  assert.deepEqual(stars(), { rating_sum: 0, rating_count: 0 });
  assert.deepEqual(await tasks(), [a]);
  const seen = (await call("GET", `/api/admin/reviews/${a}`, { bearer: admin.access })).json;
  assert.deepEqual([seen.review.auto_hidden, seen.review.body, seen.reports.length], [true, "***", 0]);
  assert.equal((await decide(a, { action: "nope" })).status, 400);
  assert.equal((await decide(a, { action: "keep" })).status, 200);
  assert.deepEqual([stars(), await tasks()], [{ rating_sum: 1, rating_count: 1 }, []]);

  // ถูกรายงาน → ซ่อนและเตือน
  assert.equal((await call("POST", `/api/reviews/${a}/report`, { bearer: owner.access, body: { reason: "ไม่จริง" } })).status, 200);
  assert.deepEqual(await tasks(), [a]);
  assert.equal((await call("POST", `/api/admin/reviews/${a}/decide`, { bearer: owner.access, body: { action: "hide" } })).status, 403);
  assert.equal((await decide(a, { action: "hide", warn: true })).status, 200);
  assert.deepEqual([stars(), await tasks()], [{ rating_sum: 0, rating_count: 0 }, []]);
  assert.equal((await call("GET", "/api/admin/chat-reports", { bearer: admin.access })).json.reports.length, 0);
  assert.ok(raw.prepare("SELECT 1 FROM notifications WHERE user_id = ? AND kind = 'review_removed'").get(cust.id));
  // ซ่อนซ้ำไม่หักดาวซ้ำ
  assert.equal((await decide(a, { action: "hide" })).status, 200);
  assert.deepEqual(stars(), { rating_sum: 0, rating_count: 0 });
});
