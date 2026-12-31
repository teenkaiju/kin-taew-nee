/** แยกฐานข้อมูล 5 ฐาน และคลังออเดอร์เก่า (เจ้าของสั่ง 28 ธ.ค. 2569) */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { d1Of, makeSplitD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { SIDE_BINDINGS, SIDE_TABLES, homeOf, splitD1, withSplit, type SideDb } from "../../worker/services/db-split.ts";
import { moveSideData } from "../../worker/services/db-move.ts";
import { archiveBatch, archiveTime } from "../../worker/services/archive.ts";
import { sessionHash } from "../../worker/services/auth.ts";
import { runBackup } from "../../worker/services/backup.ts";
import { sealChat } from "../../worker/lib/chat-crypt.ts";

const T = Math.floor(Date.now() / 1000);
const DAY = 86400;
const ORIGIN = "https://kin-taew-nee.kintaewnee.workers.dev";
const ctx = { waitUntil: (p: Promise<unknown>) => void p.catch(() => {}), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
const ALL = Object.keys(SIDE_BINDINGS).join(",");
const add = (db: DatabaseSync, table: string, row: Record<string, unknown>) =>
  db
    .prepare(
      `INSERT INTO ${table} (${Object.keys(row).join(",")}) VALUES (${Object.keys(row)
        .map(() => "?")
        .join(",")})`
    )
    .run(...(Object.values(row) as string[]));
const n = (db: DatabaseSync, sql: string) => Number((db.prepare(`SELECT COUNT(*) n FROM ${sql}`).get() as { n: number }).n);

async function setup(split = ALL) {
  const s = makeSplitD1();
  s.main.exec("PRAGMA foreign_keys = ON");
  // รายชื่อตั้งต้นของสถานที่ไม่เกี่ยวกับการนับแถวที่ย้าย
  s.main.exec("DELETE FROM place_candidates");
  s.sides.places.exec("DELETE FROM place_candidates");
  const env: any = {
    DB: s.mainD1,
    ...Object.fromEntries((Object.keys(SIDE_BINDINGS) as SideDb[]).map((k) => [SIDE_BINDINGS[k], s.sideD1[k]])),
    DB_SPLIT: split,
    APP_URL: ORIGIN,
    ADMIN_EMAILS: "",
    DEV_LOGIN: "false",
    DATA_KEY: Buffer.alloc(32, 7).toString("base64"),
  };
  for (const u of ["own", "cus", "adm"]) {
    add(s.main, "users", { id: u, email: `${u}@x.co`, name: u, role: u === "adm" ? "admin" : "customer", created_at: T });
    add(s.main, "sessions", { id: await sessionHash(`t-${u}`), user_id: u, expires_at: T + 89 * DAY, via: "google" });
  }
  add(s.main, "shops", { id: "s1", owner_id: "own", name: "ร้านป้า", promptpay_id: "x", promptpay_name: "x", status: "approved", created_at: T });
  const order = (id: string, over: Record<string, unknown> = {}) =>
    add(s.main, "orders", {
      id,
      code: id,
      shop_id: "s1",
      customer_id: "cus",
      status: "completed",
      method: "pickup",
      total: 13000,
      subtotal: 13000,
      created_at: T,
      updated_at: T,
      paid_at: T,
      qr_payload: "enc1:qr",
      qr_expires_at: T,
      ...over,
    });
  const get = async (path: string, who = "cus") => {
    const r = await worker.fetch(new Request(`${ORIGIN}/api${path}`, { headers: { Cookie: `ktn_sid=t-${who}` } }) as never, env, ctx);
    assert.equal(r.status, 200, `${path} ${await r.clone().text()}`);
    return (await r.json()) as any;
  };
  return { ...s, env, order, get };
}

test("เลือกฐานจากชื่อตาราง · คำสั่งข้ามฐานโยน error แทนที่จะได้ข้อมูลผิด", () => {
  assert.equal(homeOf("SELECT 1 FROM orders"), "main");
  assert.equal(homeOf("INSERT OR IGNORE INTO presence_hours (day) VALUES (?)"), "stats");
  assert.equal(homeOf("UPDATE notifications SET read_at = 1"), "notices");
  assert.equal(homeOf("WITH r AS (SELECT value FROM json_each(?)) SELECT * FROM r JOIN order_messages m ON 1"), "chat");
  assert.equal(homeOf("INSERT INTO orders (id) VALUES (?) ON CONFLICT(id) DO UPDATE SET total = 1"), "main");
  assert.throws(() => homeOf("SELECT 1 FROM orders o JOIN order_messages m ON 1"), /ข้ามฐาน/);
});

test("โครงสร้างฐานเสริมตรงกับฐานหลักทุกคอลัมน์ · ไม่อ้างตารางข้ามฐาน", () => {
  const { main, sides } = makeSplitD1();
  for (const [side, tables] of Object.entries(SIDE_TABLES) as [SideDb, string[]][])
    for (const t of tables) {
      const cols = (db: DatabaseSync) =>
        db
          .prepare(`SELECT name, type, "notnull", dflt_value, pk FROM pragma_table_info('${t}')`)
          .all()
          .map((r) => ({ ...r }));
      assert.deepEqual(cols(sides[side]), cols(main), `${t} ไม่ตรง: เพิ่ม migration ให้ migrations-side/${side} ด้วย`);
      assert.equal((sides[side].prepare(`PRAGMA foreign_key_list('${t}')`).all() as unknown[]).length, 0);
    }
});

test("ทุกคำสั่งในโค้ดที่เขียนเต็มประโยคใช้ตารางฐานเดียว", () => {
  const files = readdirSync("worker", { recursive: true })
    .map(String)
    .filter((f) => f.endsWith(".ts"));
  let seen = 0;
  for (const f of files)
    for (const [, , sql] of readFileSync(`worker/${f}`, "utf8").matchAll(/prepare\(\s*(["`])((?:\\.|(?!\1)[\s\S])*)\1/g)) {
      homeOf(sql.replace(/\$\{[^}]*\}/g, " "));
      seen++;
    }
  assert.ok(seen > 500, `อ่านได้ ${seen} คำสั่ง`);
});

test("ไม่เปิดใช้ = env ตัวเดิม ไม่มีอะไรเปลี่ยน", async () => {
  const { env } = await setup("");
  assert.equal(withSplit(env), env);
  const some = { ...env, DB_SPLIT: "stats, อะไรไม่รู้" };
  assert.notEqual(withSplit(some).DB, some.DB);
});

test("ฐานเสริมล่ม: ออเดอร์ยังบันทึก · อ่านปนกัน = ฐานเสริมได้ค่าว่าง · มีแต่ฐานเสริม = error", async () => {
  const { main, mainD1 } = await setup();
  const down = { prepare: (sql: string) => ({ bind: () => ({ sql }), sql }), batch: async () => Promise.reject(new Error("down")) } as unknown as D1Database;
  const db = splitD1(mainD1, { notices: down });
  const note = db.prepare("DELETE FROM notifications");
  const quiet = console.error;
  console.error = () => {};
  const r = await db.batch([db.prepare("UPDATE shops SET name = 'ใหม่'"), note]);
  const read = await db.batch([db.prepare("SELECT name FROM shops"), db.prepare("SELECT 1 FROM notifications")]);
  console.error = quiet;
  assert.deepEqual([r[0].meta.changes, r[1].meta.changes], [1, 0]);
  assert.deepEqual([read[0].results.length, read[1].results.length], [1, 0]);
  assert.equal((main.prepare("SELECT name FROM shops").get() as any).name, "ใหม่");
  await assert.rejects(db.batch([note]), /down/);
});

test("ย้ายไปฐานเสริมครบทุกแถว รวมกับของที่เขียนใหม่ไปแล้ว ทำซ้ำได้ · ถอยกลับฐานหลักได้ครบ · เลขเคสเดินต่อ", async () => {
  const { main, sides, env, order } = await setup();
  order("o1");
  for (let i = 0; i < 450; i++)
    add(main, "notifications", { id: `n${i}`, user_id: "cus", kind: "chat", title: 'มี "คำพูด"', body: "ก", url: "/", created_at: T });
  for (let i = 0; i < 3; i++) add(main, "order_messages", { id: `m${i}`, order_id: "o1", sender: "shop", body: `ข้อ ${i}`, created_at: T + i });
  add(main, "ask_chats", { id: "a1", shop_id: "s1", customer_id: "cus", created_at: T, last_at: T });
  add(main, "ask_messages", { id: "am", chat_id: "a1", sender: "customer", body: "x", created_at: T });
  add(main, "support_cases", { no: 41, side: "shop", ref_id: "s1", opened_at: T, closed_at: T, stars: 5 });
  add(main, "support_threads", { shop_id: "s1", last_at: T, seen_shop: 77, cleared_shop: 55 });
  // ห้องเดียวกันมีข้อความใหม่เข้าฐานแชทก่อนย้ายเสร็จ
  add(sides.chat, "support_threads", { shop_id: "s1", last_at: T + 9 });
  add(main, "funnel_daily", { day: "2026-12-28", step: "add_cart", n: 4 });
  add(sides.stats, "funnel_daily", { day: "2026-12-28", step: "add_cart", n: 3 });
  const before = Object.fromEntries(
    Object.values(SIDE_TABLES)
      .flat()
      .map((t) => [t, n(main, t)])
  );

  await moveSideData(env);
  await moveSideData(env);
  for (const [side, tables] of Object.entries(SIDE_TABLES) as [SideDb, string[]][])
    for (const t of tables) assert.deepEqual([t, n(main, t), n(sides[side], t)], [t, 0, before[t]]);
  assert.equal((sides.notices.prepare("SELECT title FROM notifications").get() as any).title, 'มี "คำพูด"');
  assert.deepEqual(
    { ...(sides.chat.prepare("SELECT last_at, seen_shop, cleared_shop FROM support_threads").get() as object) },
    { last_at: T + 9, seen_shop: 77, cleared_shop: 55 }
  );
  assert.equal((sides.stats.prepare("SELECT n FROM funnel_daily").get() as any).n, 7);
  add(sides.chat, "support_cases", { side: "shop", ref_id: "s1", opened_at: T });
  assert.equal((sides.chat.prepare("SELECT MAX(no) no FROM support_cases").get() as any).no, 42);

  // ถอย: เอาชื่อออกจาก DB_SPLIT
  await moveSideData({ ...env, DB_SPLIT: "" });
  for (const [side, tables] of Object.entries(SIDE_TABLES) as [SideDb, string[]][])
    for (const t of tables) assert.deepEqual([t, n(sides[side], t), n(main, t)], [t, 0, before[t] + (t === "support_cases" ? 1 : 0)]);
  add(main, "support_cases", { side: "customer", ref_id: "cus", opened_at: T });
  assert.equal((main.prepare("SELECT MAX(no) no FROM support_cases").get() as any).no, 43);
});

test("ปลายทางเขียนไม่ได้: ไม่ลบต้นทางแม้แต่แถวเดียว", async () => {
  const { main, env } = await setup();
  add(main, "notifications", { id: "n1", user_id: "cus", kind: "x", title: "a", body: "b", url: "/", created_at: T });
  const quiet = console.error;
  console.error = () => {};
  const broken = new DatabaseSync(":memory:");
  broken.exec("CREATE TABLE notifications (id TEXT PRIMARY KEY, user_id TEXT CHECK (user_id = 'อื่น'))");
  const r = await moveSideData({ ...env, DB_NOTICES: d1Of(broken) });
  console.error = quiet;
  assert.equal(r.notices_failed, 1);
  assert.equal(n(main, "notifications WHERE kind = 'x'"), 1);
});

test("คลังออเดอร์: ย้ายเฉพาะที่จบเกิน 90 วันและไม่มีเรื่องค้าง · ประวัติ ค้นหา รายละเอียด และสิทธิ์โค้ดเหมือนเดิม", async () => {
  const { main, sides, order, get, env } = await setup();
  const old = { created_at: T - 100 * DAY, updated_at: T - 100 * DAY };
  for (const id of ["a", "dis", "ref", "prob", "due", "slip", "new"]) {
    order(id, id === "new" ? {} : { ...old, platform_discount: id === "due" ? 500 : 0 });
    add(main, "order_items", { id: `${id}1`, order_id: id, menu_item_id: "m1", name: "ข้าวผัดหมู", price: 5000, qty: 2, options_text: "ไข่ดาว", choices: '["x"]' });
    add(main, "order_items", { id: `${id}2`, order_id: id, menu_item_id: "m2", name: "ชาเย็น", price: 3000, qty: 1 });
  }
  const extra = { items: "[]", status: "paid", ...old };
  add(main, "order_shop_notes", { id: "n1", order_id: "a", item_id: "a1", body: "ไม่ใส่หอม", created_at: old.created_at });
  add(main, "order_shop_notes", { id: "n2", order_id: "a", body: "แยกน้ำ", created_at: old.created_at });
  add(main, "order_extras", { id: "e1", order_id: "a", amount: 2000, ...extra });
  add(main, "order_extras", { id: "e2", order_id: "slip", amount: 2000, slip_key: "slips/x", ...extra });
  add(main, "disputes", { id: "d", kind: "payment_not_received", order_id: "dis", customer_id: "cus", shop_id: "s1", status: "open", created_at: T });
  add(main, "refunds", { id: "r", order_id: "ref", amount: 1, reason: "x", status: "awaiting_transfer", deadline_at: T, created_at: T, updated_at: T });
  add(main, "order_problems", { id: "p", order_id: "prob", customer_id: "cus", shop_id: "s1", category: "missing", body: "x", status: "open", created_at: T });
  const [list, one, found] = [await get("/orders"), await get("/orders/a"), await get(`/orders?q=${encodeURIComponent("ชาเย็น")}`)];

  assert.deepEqual(await archiveBatch(withSplit(env), T), { moved: 1, bad: 0 });
  assert.deepEqual(await archiveBatch(withSplit(env), T), { moved: 0, bad: 0 });
  assert.deepEqual(
    [n(main, "order_items WHERE order_id = 'a'"), n(main, "order_extras WHERE order_id = 'a'"), n(sides.archive, "order_archive"), n(main, "order_items")],
    [0, 0, 1, 12]
  );
  assert.equal(n(main, "orders WHERE customer_id = 'cus' AND paid_at IS NOT NULL"), 7, "ออเดอร์ยังนับสิทธิ์และยอดขายได้");
  assert.deepEqual(await get("/orders"), list);
  assert.deepEqual(await get(`/orders?q=${encodeURIComponent("ชาเย็น")}`), found);
  const after = await get("/orders/a");
  assert.deepEqual([after.items, after.extras_total, after.order], [one.items, 2000, one.order]);
  // หมายเหตุที่ร้านใส่จากแชทย้ายไปด้วย
  assert.deepEqual([after.items[0].shop_notes[0].body, after.shop_notes, n(main, "order_shop_notes")], ["ไม่ใส่หอม", [{ id: "n2", body: "แยกน้ำ" }], 0]);
});

test("คลังออเดอร์: ยอดในคลังไม่ตรง = ไม่ลบจากฐานหลัก", async () => {
  const { main, sides, order, env } = await setup();
  order("a", { created_at: T - 100 * DAY, updated_at: T - 100 * DAY });
  add(main, "order_items", { id: "i", order_id: "a", menu_item_id: "m", name: "ข้าว", price: 5000, qty: 2 });
  sides.archive.exec(
    'CREATE TRIGGER spoil AFTER INSERT ON order_archive BEGIN UPDATE order_archive SET detail = \'{"items":[],"extras":[]}\' WHERE order_id = NEW.order_id; END'
  );
  assert.deepEqual(await archiveBatch(withSplit(env), T), { moved: 0, bad: 1 });
  assert.deepEqual([n(main, "order_items"), n(main, "orders WHERE archived_at IS NULL")], [1, 1]);
});

test("ย้ายเข้าคลังเฉพาะคืนวันอาทิตย์ ตี 1 ถึง 6 เวลาไทย ชั่วโมงละครั้ง", () => {
  const at = (s: string) => archiveTime(Date.parse(`${s}+07:00`) / 1000);
  assert.deepEqual(["2027-01-03T01:00", "2027-01-03T06:04", "2027-01-03T02:10", "2027-01-03T00:00", "2027-01-04T02:00"].map(at), [
    true,
    true,
    false,
    false,
    false,
  ]);
});

test("แถบแจ้งข้อความใหม่แสดงข้อความที่ถอดรหัสแล้ว", async () => {
  const { sides, order, get, env } = await setup();
  order("o1", { status: "preparing" });
  add(sides.chat, "order_messages", { id: "m", order_id: "o1", sender: "shop", body: await sealChat(env, "ข้าวเสร็จแล้วนะ"), created_at: T });
  const d = await get("/chats/unread");
  assert.deepEqual([d.chats, d.latest.body, d.latest.shop_name], [1, "ข้าวเสร็จแล้วนะ", "ร้านป้า"]);
});

test("สำรองข้อมูลทุกคืนได้ครบทุกฐานในชุดเดียว", async () => {
  const { sides, env } = await setup();
  add(sides.notices, "notifications", { id: "n1", user_id: "cus", kind: "x", title: "a", body: "b", url: "/", created_at: T });
  add(sides.chat, "chat_notes", { id: "c1", side: "shop", ref_id: "s1", admin_id: "adm", body: "x", created_at: T });
  add(sides.archive, "order_archive", { order_id: "o", shop_id: "s1", month: "2026-01", item_count: 1, amount: 1, detail: "{}", archived_at: T });
  const files = new Map<string, string>();
  env.BACKUPS = {
    put: async (k: string, v: string) => void files.set(k, v),
    head: async () => null,
    list: async () => ({ delimitedPrefixes: [], objects: [], truncated: false }),
    delete: async () => {},
  };
  const night = Date.parse("2027-01-05T04:00:00+07:00") / 1000;
  let r: any = {};
  for (let i = 0; i < 20 && !r.done; i++) r = await runBackup(withSplit(env), night + i * 300);
  assert.equal(r.done, true, JSON.stringify(r));
  const { tables } = JSON.parse(files.get("2027-01-05/manifest.json")!);
  const rows = Object.fromEntries(tables.map((t: any) => [t.name, t.rows]));
  // ทุกตารางของทุกฐานเสริมอยู่ในชุด (รวมฐานแชท)
  for (const t of Object.values(SIDE_TABLES).flat()) assert.ok(t in rows, t);
  assert.deepEqual([rows.notifications, rows.chat_notes, rows.order_archive, rows.users], [1, 1, 1, 3]);
});

test("ฐานเสริมล่มทุกฐาน: ลูกค้ายังเห็นออเดอร์ ร้านยังเห็นหน้าออเดอร์และเมนูบัญชี", async () => {
  const { sides, order, get } = await setup();
  order("o1", { status: "preparing" });
  for (const db of Object.values(sides)) db.close();
  const quiet = console.error;
  console.error = () => {};
  try {
    assert.equal((await get("/me")).unread ?? 0, 0);
    assert.equal((await get("/orders")).orders.length, 1);
    assert.equal((await get("/orders/o1")).order.code, "o1");
    assert.equal((await get("/shop/orders", "own")).orders.length, 1);
    await get("/shops");
    await get("/shop/badges", "own");
  } finally {
    console.error = quiet;
  }
});
