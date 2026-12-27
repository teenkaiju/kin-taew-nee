/** ระยะเวลาเก็บข้อมูลที่เจ้าของตัดสิน 28 ธ.ค. 2569 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { sessionHash } from "../../worker/services/auth.ts";
import { runDailyCleanup } from "../../worker/services/cleanup.ts";
import { purgeClosedChats } from "../../worker/services/retention.ts";
import { deleteAccount } from "../../worker/services/account-delete.ts";
import { bkkDay } from "../../worker/lib/bkk-time.ts";

const ORIGIN = {
  shop: "https://kin-taew-nee-shop.kintaewnee.workers.dev",
  cus: "https://kin-taew-nee.kintaewnee.workers.dev",
  adm: "https://kin-taew-nee-admin.kintaewnee.workers.dev",
};
const DAY = 86400;
const T = Math.floor(Date.now() / 1000);
const ctx = { waitUntil: (p: Promise<unknown>) => void p.catch(() => {}), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
let raw: ReturnType<typeof makeD1>["raw"];
let env: any;
let files: Set<string>;

const add = (table: string, row: Record<string, unknown>) =>
  raw
    .prepare(
      `INSERT INTO ${table} (${Object.keys(row).join(",")}) VALUES (${Object.keys(row)
        .map(() => "?")
        .join(",")})`
    )
    .run(...(Object.values(row) as string[]));
const n = (sql: string) => Number((raw.prepare(`SELECT COUNT(*) n FROM ${sql}`).get() as { n: number }).n);
const order = (id: string, over: Record<string, unknown> = {}) =>
  add("orders", {
    id,
    code: id,
    shop_id: "s1",
    customer_id: "cus",
    status: "completed",
    method: "pickup",
    total: 5000,
    subtotal: 5000,
    created_at: T,
    updated_at: T,
    qr_payload: "",
    qr_expires_at: T,
    ...over,
  });

beforeEach(async () => {
  const db = makeD1();
  raw = db.raw;
  files = new Set();
  const SLIPS = {
    delete: async (k: string | string[]) => void [k].flat().forEach((x) => files.delete(x)),
    list: async ({ prefix }: { prefix: string }) => ({ objects: [...files].filter((k) => k.startsWith(prefix)).map((key) => ({ key })), truncated: false }),
    get: async () => null,
    put: async (k: string) => void files.add(k),
    head: async () => null,
  };
  env = { DB: db.d1, SLIPS, APP_URL: ORIGIN.cus, ADMIN_EMAILS: "", DEV_LOGIN: "false", DATA_KEY: Buffer.alloc(32, 7).toString("base64") };
  for (const u of ["own", "cus", "adm"]) {
    add("users", { id: u, email: `${u}@x.co`, name: u, role: u === "adm" ? "admin" : "customer", created_at: T });
    add("sessions", { id: await sessionHash(`t-${u}`), user_id: u, expires_at: T + 89 * DAY, via: "google" });
  }
  add("shops", { id: "s1", owner_id: "own", name: "ร้าน", promptpay_id: "x", promptpay_name: "x", status: "approved", created_at: T });
});

async function call(site: keyof typeof ORIGIN, who: string, method: string, path: string, body?: unknown, want = 200) {
  const r = await worker.fetch(
    new Request(`${ORIGIN[site]}/api${path}`, {
      method,
      headers: { Cookie: `ktn_sid=t-${who}`, Origin: ORIGIN[site], "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    }) as never,
    env,
    ctx
  );
  const d = (await r.json()) as any;
  assert.equal(r.status, want, `${method} ${path} ${JSON.stringify(d)}`);
  return d;
}

for (const [side, site, who, mine, admin] of [
  ["shop", "shop", "own", "/shop/support", "/admin/support/s1"],
  ["customer", "cus", "cus", "/team-chat", "/admin/team-chats/cus"],
] as const) {
  const table = side === "shop" ? "support_messages" : "team_messages";

  test(`แชททีมงาน (${side}): ลบเองได้หลังปิดเคส อีกฝั่งยังเห็น ครบ 48 ชม. หายจริง เคสใหม่ไม่โดน`, async () => {
    await call(site, who, "POST", `${mine}/messages`, { body: "ช่วยหน่อย" });
    await call(site, who, "DELETE", `${mine}/chat`, undefined, 409);
    await call("adm", "adm", "POST", `${admin}/close`);
    const d = await call(site, who, "GET", mine);
    assert.equal(d.case.deletes_at, d.case.closed_at + 48 * 3600);
    await call(site, who, "DELETE", `${mine}/chat`);
    assert.equal((await call(site, who, "GET", mine)).messages.length, 0);
    assert.ok((await call("adm", "adm", "GET", admin)).messages.length >= 1, "แอดมินยังเห็น");
    // เคสเดิมปิดมา 49 ชม. แล้วเปิดเคสใหม่วันนี้
    raw.prepare("UPDATE support_cases SET opened_at = opened_at - ?, closed_at = closed_at - ?").run(49 * 3600, 49 * 3600);
    raw.prepare(`UPDATE ${table} SET created_at = created_at - ?`).run(49 * 3600);
    await call(site, who, "POST", `${mine}/messages`, { body: "เรื่องใหม่" });
    assert.ok((await purgeClosedChats(env, T + 60)) >= 2);
    assert.equal(n(table), 1, "เหลือแค่ข้อความของเคสใหม่");
    assert.equal(n("support_cases"), 2, "ประวัติเคสและดาวยังอยู่");
  });

  test(`แชททีมงาน (${side}): ปิดเคสไม่ถึง 48 ชม. ยังไม่ลบ`, async () => {
    await call(site, who, "POST", `${mine}/messages`, { body: "ช่วยหน่อย" });
    await call("adm", "adm", "POST", `${admin}/close`);
    assert.equal(await purgeClosedChats(env, T + 47 * 3600), 0);
  });
}

test("สลิป: อาหาร 60 วัน · Token และบิลที่จ่ายแล้วไม่ลบ · เลขอ้างอิงอาหาร 6 เดือน ของ Token ตลอด", async () => {
  for (const [id, days] of [
    ["a", 59],
    ["b", 61],
    ["c", 200],
  ] as const) {
    order(id, { created_at: T - days * DAY, updated_at: T - days * DAY, slip_uploaded_at: T - days * DAY, slip_key: `slips/${id}`, slip_trans_ref: "r" });
    files.add(`slips/${id}`);
    add("slip_refs", { trans_ref: `ref-${id}`, order_id: id, created_at: T - days * DAY });
  }
  add("slip_refs", { trans_ref: "ref-t", order_id: "topup:t1", created_at: T - 900 * DAY });
  add("slip_refs", { trans_ref: "ref-bill", order_id: "bill:b1", created_at: T - 900 * DAY });
  const cols = (raw.prepare("PRAGMA table_info(token_topups)").all() as { name: string; notnull: number; dflt_value: unknown; type: string }[]).filter(
    (c) => c.notnull && c.dflt_value === null
  );
  for (const [id, status] of [
    ["t1", "approved"],
    ["t2", "rejected"],
  ]) {
    const row: Record<string, unknown> = Object.fromEntries(cols.map((c) => [c.name, c.type === "INTEGER" ? 100 : "x"]));
    add("token_topups", { ...row, id, shop_id: "s1", status, slip_key: `slips/${id}`, created_at: T - 400 * DAY });
    files.add(`slips/${id}`);
  }
  await runDailyCleanup(env);
  assert.deepEqual([...files].sort(), ["slips/a", "slips/t1"]);
  assert.equal(n("slip_refs WHERE order_id IN ('a','b','topup:t1','bill:b1')"), 4);
  assert.equal(n("slip_refs"), 4);
  assert.equal(n("orders WHERE slip_trans_ref IS NOT NULL"), 2);
  assert.equal(n("orders"), 3, "ออเดอร์และยอดเงินไม่ลบ");
});

test("เรื่องร้องเรียน: ข้อความหายหลังปิด 30 วัน เหลือประเภท ผล และวิธีแก้ · เรื่องที่เปิดอยู่ไม่โดน", async () => {
  order("o1");
  order("o2");
  const base = { order_id: "o1", customer_id: "cus", shop_id: "s1", category: "missing", created_at: T - 90 * DAY };
  add("order_problems", { id: "p1", ...base, body: "ขาดน้ำ", status: "closed", closed_at: T - 31 * DAY, admin_note: "คืนเงินแล้ว" });
  add("order_problems", { id: "p2", ...base, body: "ขาดน้ำ", status: "closed", closed_at: T - 29 * DAY });
  add("order_problems", { id: "p3", ...base, body: "ขาดน้ำ", status: "escalated" });
  const d = { kind: "payment_not_received", order_id: "o1", customer_id: "cus", shop_id: "s1", note: "ไม่ได้เงิน", created_at: T - 90 * DAY };
  add("disputes", { id: "d1", ...d, status: "resolved_ok", resolved_at: T - 31 * DAY });
  add("disputes", { id: "d2", ...d, order_id: "o2", status: "open" });
  await runDailyCleanup(env);
  assert.deepEqual(
    raw
      .prepare("SELECT id, body, admin_note FROM order_problems ORDER BY id")
      .all()
      .map((r: any) => [r.id, r.body, r.admin_note]),
    [
      ["p1", "", "คืนเงินแล้ว"],
      ["p2", "ขาดน้ำ", null],
      ["p3", "ขาดน้ำ", null],
    ]
  );
  assert.deepEqual(
    raw
      .prepare("SELECT note FROM disputes ORDER BY id")
      .all()
      .map((r: any) => r.note),
    [null, "ไม่ได้เงิน"]
  );
});

test("สถิติ: ตัวเลขรายวันอยู่ตลอด ข้อมูลรายคนลบตามกำหนด · เข้าใช้และบันทึกแอดมิน 2 ปี · คิวหน้าร้าน 1 ปี", async () => {
  const y = bkkDay(T - DAY);
  for (const [u, h, via] of [
    ["own", 9, "ios"],
    ["cus", 9, "web"],
    ["cus", 10, "web"],
  ])
    add("presence_hours", { day: y, hour: h, user_id: u, via });
  for (const [v, tapped] of [
    ["u:cus", 1],
    ["u:own", 0],
  ])
    add("ad_people", { ad: "s:s1", day: y, viewer: v, hour: 9, via: "web", tapped });
  add("presence_hours", { day: bkkDay(T - 40 * DAY), hour: 1, user_id: "cus", via: "web" });
  for (const d of [729, 732]) add("usage_days", { day: bkkDay(T - d * DAY), user_id: "cus" });
  for (const d of [729, 731]) add("admin_audit", { id: `a${d}`, admin_id: "adm", method: "POST", path: "/", status: 200, created_at: T - d * DAY });
  for (const d of [364, 366]) add("walkin_tickets", { id: `w${d}`, shop_id: "s1", queue_no: 1, created_at: T - d * DAY, updated_at: T - d * DAY });
  await runDailyCleanup(env);
  await runDailyCleanup(env);
  const stat = Object.fromEntries((raw.prepare("SELECT key, n FROM stats_daily WHERE day = ?").all(y) as any[]).map((r) => [r.key, r.n]));
  assert.deepEqual(stat, { online: 2, "online:ios": 1, "online:web": 1, "online_hour:9": 2, "online_hour:10": 1, "ad:s:s1:seen": 2, "ad:s:s1:tapped": 1 });
  assert.equal(n("presence_hours"), 3);
  assert.deepEqual([n("usage_days"), n("admin_audit"), n("walkin_tickets")], [1, 1, 1]);
});

test("ลบบัญชี: รูปสลิปหาย ยกเว้นออเดอร์ที่มีข้อพิพาทค้าง · ยอดออเดอร์เหลือให้ร้านแบบไม่มีชื่อ", async () => {
  for (const id of ["a", "b"]) {
    order(id, { slip_key: `slips/${id}`, slip_trans_ref: "r", slip_uploaded_at: T });
    files.add(`slips/${id}`);
  }
  add("disputes", { id: "d", kind: "payment_not_received", order_id: "b", customer_id: "cus", shop_id: "s1", status: "open", created_at: T });
  await (
    await deleteAccount(env, "cus", T)
  )();
  assert.deepEqual([...files], ["slips/b"]);
  assert.deepEqual(
    raw
      .prepare("SELECT id, slip_key, total FROM orders ORDER BY id")
      .all()
      .map((r: any) => [r.id, r.slip_key, r.total]),
    [
      ["a", null, 5000],
      ["b", "slips/b", 5000],
    ]
  );
  assert.equal((raw.prepare("SELECT name FROM users WHERE id = 'cus'").get() as any).name, "ผู้ใช้ที่ลบบัญชีแล้ว");
});

test("ร้านปิดถาวร: เมนู รูป และพนักงานหาย · บิล ประวัติ Token และออเดอร์อยู่ · ประวัติพร้อมเพย์ 1 ปี", async () => {
  add("menu_items", { id: "m1", shop_id: "s1", name: "ข้าวมันไก่", price: 5000, image_key: "images/menu/s1/a.webp" });
  add("shop_staff", { id: "st", shop_id: "s1", user_id: "cus", role: "front", created_at: T });
  add("token_ledger", { id: "l1", shop_id: "s1", delta: 100, kind: "topup", note: "", created_at: T });
  add("payout_changes", { id: "pc", shop_id: "s1", user_id: "own", kind: "promptpay", created_at: T });
  order("o1");
  for (const k of ["images/menu/s1/a.webp", "images/shop/s1/b.webp", "support/s1/c", "images/menu/s2/z.webp"]) files.add(k);
  const shop = { id: "s1", name: "ร้าน", role: "owner" } as never;
  await (
    await deleteAccount(env, "own", T - 40 * DAY, shop)
  )();
  assert.deepEqual([...files], ["images/menu/s2/z.webp"], "ร้านอื่นไม่โดน");
  assert.equal((raw.prepare("SELECT name FROM menu_items").get() as any).name, "-");
  await runDailyCleanup(env);
  assert.deepEqual([n("shop_staff"), n("orders"), n("payout_changes"), n("token_ledger WHERE id = 'l1'")], [0, 1, 1, 1]);
  raw.prepare("UPDATE shops SET closed_at = ?").run(T - 366 * DAY);
  await runDailyCleanup(env);
  assert.equal(n("payout_changes"), 0);
});
