import { test } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import { RECENT_SEC, doneSince, loadShopOrders, shopOrderViews, todayReport } from "../../worker/services/shop-day.ts";
import {
  TEAM_CHAT_KEEP_SEC,
  cleanTeamBody,
  deleteTeamChatStatements,
  markTeamSeen,
  postTeamMessage,
  teamCleanupStatements,
  teamMessages,
  teamPeek,
  teamThreads,
  teamUnreadForAdmins,
  teamUnreadForCustomer,
} from "../../worker/services/team-chat.ts";
import { staffDenied } from "../../worker/services/staff.ts";
import { refundSentNote, slipPassedNote } from "../../worker/services/notify.ts";
import { auditKind } from "../../worker/services/security.ts";
import { cleanReviewTags, parseReviewTags, reviewTagsValue } from "../../shared/review-tags.ts";
import { notifyCategory } from "../../shared/notify-prefs.ts";
import { bkkMidnight } from "../../shared/invite.ts";
import type { Env } from "../../worker/types.ts";

const NOON = bkkMidnight(1_800_000_000) + 12 * 3600; // เที่ยงวันเวลาไทย

function setup() {
  const { d1, raw } = makeD1();
  for (const u of ["owner", "cust", "cust2", "admin"])
    raw
      .prepare("INSERT INTO users (id, email, name, created_at, role) VALUES (?, ?, ?, 0, ?)")
      .run(u, `${u}@example.com`, u, u === "admin" ? "admin" : "customer");
  for (const s of ["s1", "s2"])
    raw
      .prepare("INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES (?, 'owner', ?, 'x', 'x', 'approved', 0)")
      .run(s, s);
  let n = 0;
  const order = (
    status: string,
    created: number,
    updated = created,
    items: [name: string, price: number, qty: number][] = [["ข้าว", 5000, 1]],
    shop = "s1"
  ) => {
    const id = `o${++n}`;
    const total = items.reduce((a, [, p, q]) => a + p * q, 0);
    raw
      .prepare(
        "INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, total, qr_payload, qr_expires_at, created_at, updated_at) VALUES (?, ?, ?, 'cust', 'pickup', ?, ?, ?, 'x', 0, ?, ?)"
      )
      .run(id, `A${n}`, shop, status, total, total, created, updated);
    items.forEach(([name, price, qty], k) =>
      raw
        .prepare("INSERT INTO order_items (id, order_id, menu_item_id, name, price, qty) VALUES (?, ?, ?, ?, ?, ?)")
        .run(`${id}-${k}`, id, `m-${name}`, name, price, qty)
    );
    return id;
  };
  return { env: { DB: d1 } as unknown as Env, raw, order };
}

test("ออเดอร์ทั้งวัน: เริ่มเที่ยงคืน แต่ร้านที่ขายข้ามคืนยังเห็นย้อนหลัง 6 ชม.", () => {
  assert.equal(doneSince(NOON), NOON - 12 * 3600);
  const oneAm = NOON - 11 * 3600;
  assert.equal(doneSince(oneAm), oneAm - RECENT_SEC);
});

test("ออเดอร์ทั้งวัน: เห็นที่จบตั้งแต่เช้า · หน้าออเดอร์ปกติยังเห็นแค่ 6 ชม. · ไม่ปนร้านอื่นและเมื่อวาน", async () => {
  const { env, order } = setup();
  const early = order("completed", NOON - 9 * 3600, NOON - 8 * 3600);
  const late = order("rejected", NOON - 2 * 3600, NOON - 3600);
  const cooking = order("preparing", NOON - 60);
  order("completed", NOON - 14 * 3600, NOON - 13 * 3600);
  order("completed", NOON - 3600, NOON - 1800, undefined, "s2");
  const done = await loadShopOrders(env, "s1", "done", doneSince(NOON));
  assert.deepEqual(done.orders.map((o) => o.id).sort(), [early, late].sort());
  assert.equal(done.items.length, 2);
  const board = await loadShopOrders(env, "s1", "board", NOON - RECENT_SEC);
  assert.deepEqual(board.orders.map((o) => o.id).sort(), [late, cooking].sort());
});

test("ออเดอร์ทั้งวัน: เกิน 100 ใบยังโหลดได้ (D1 รับค่าได้ 100 ตัวต่อคำสั่ง) และตัดที่ 200 ใบล่าสุด", async () => {
  const { env, order } = setup();
  for (let i = 0; i < 210; i++) order("completed", NOON - 3600, NOON - 3600 + i);
  const done = await loadShopOrders(env, "s1", "done", doneSince(NOON));
  assert.equal(done.orders.length, 200);
  assert.equal(done.items.length, 200);
  assert.equal(Math.min(...done.orders.map((o) => o.updated_at)), NOON - 3600 + 10);
});

test("ราคาต่อรายการ: เจ้าของเห็น · พนักงานไม่มีช่อง price เลย", async () => {
  const { env, order } = setup();
  order("slip_review", NOON, NOON, [
    ["ข้าวมันไก่", 6000, 2],
    ["น้ำ", 1500, 1],
  ]);
  const d = await loadShopOrders(env, "s1", "board", NOON - RECENT_SEC);
  const opts = { courierName: (x: string) => x };
  const own = shopOrderViews(d, { ...opts, prices: true })[0];
  assert.deepEqual(
    own.items.map((i) => [i.name, i.qty, i.price]),
    [
      ["ข้าวมันไก่", 2, 6000],
      ["น้ำ", 1, 1500],
    ]
  );
  assert.equal(
    own.items.reduce((a, i) => a + i.price! * i.qty, 0),
    own.subtotal
  );
  const staff = shopOrderViews(d, { ...opts, prices: false })[0];
  assert.equal(staff.items.length, 2);
  for (const i of staff.items) assert.equal("price" in i, false);
});

test("รายงานวันนี้: รายชั่วโมงเวลาไทย รวมแล้วเท่ายอดวันนี้ · ไม่นับเมื่อวาน ออเดอร์ที่ยังไม่จบ และร้านอื่น", async () => {
  const { env, order } = setup();
  const mid = NOON - 12 * 3600;
  order("completed", mid + 5); // 00 น.
  order("completed", mid + 11 * 3600 + 10, undefined, [["ข้าวมันไก่", 6000, 2]]);
  order("completed", mid + 11 * 3600 + 3000, undefined, [
    ["ข้าวมันไก่", 6000, 1],
    ["น้ำ", 1000, 5],
  ]);
  order("rejected", mid + 3600);
  order("preparing", mid + 11 * 3600);
  order("completed", mid - 5);
  order("rejected", mid - 5);
  order("completed", mid + 3600, undefined, undefined, "s2");
  const r = await todayReport(env, "s1", NOON);
  assert.deepEqual(r.hours_today, [
    { h: 0, orders: 1, revenue: 5000 },
    { h: 11, orders: 2, revenue: 23000 },
  ]);
  assert.deepEqual(r.top_today[0], { name: "น้ำ", qty: 5, revenue: 5000 });
  assert.deepEqual(r.top_today[1], { name: "ข้าวมันไก่", qty: 3, revenue: 18000 });
  assert.equal(r.rejected_today, 1);
});

test("สิทธิ์พนักงาน: หน้าร้านเปิดออเดอร์ที่จบแล้วได้ แต่ไม่เห็นรายงาน · พนักงานส่งไม่เห็นทั้งคู่", () => {
  assert.equal(staffDenied("front", "GET", "/orders/done"), null);
  assert.ok(staffDenied("front", "GET", "/report"));
  assert.ok(staffDenied("delivery", "GET", "/orders/done"));
  assert.ok(staffDenied("delivery", "GET", "/report"));
});

test("ป้ายรีวิว: รับเฉพาะที่รู้จัก ไม่ซ้ำ · แอปรุ่นเก่าไม่ส่ง = null (ไม่ลบป้ายเดิม)", () => {
  assert.deepEqual(cleanReviewTags(["fast", "tasty", "fast", "<b>", 3]), ["tasty", "fast"]);
  assert.deepEqual(cleanReviewTags([]), []);
  assert.equal(cleanReviewTags(undefined), null);
  assert.equal(cleanReviewTags("tasty"), null);
  assert.equal(reviewTagsValue([]), null);
  assert.deepEqual(parseReviewTags(reviewTagsValue(["kind"])), ["kind"]);
  assert.deepEqual(parseReviewTags(null), []);
  assert.deepEqual(parseReviewTags("เสีย"), []);
});

test("แชททีมงาน: ส่ง อ่าน และตัวเลขยังไม่อ่านของสองฝั่ง · แจ้งครั้งเดียวจนกว่าอีกฝั่งจะอ่าน", async () => {
  const { env } = setup();
  assert.deepEqual(await teamPeek(env, "cust"), { unread: 0, last: null });
  assert.equal(await teamUnreadForAdmins(env), 0);

  assert.equal((await postTeamMessage(env, "cust", "customer", "cust", "สลิปไม่ผ่าน", 100)).first, true);
  assert.equal((await postTeamMessage(env, "cust", "customer", "cust", "ช่วยดูหน่อย", 101)).first, false, "ทีมยังไม่อ่าน ไม่แจ้งซ้ำ");
  assert.equal(await teamUnreadForAdmins(env), 1);
  assert.equal((await teamThreads(env))[0].unread, 2);
  assert.equal(await teamUnreadForCustomer(env, "cust"), 0, "ข้อความตัวเองไม่นับ");

  await markTeamSeen(env, "cust", "team", 101);
  assert.equal(await teamUnreadForAdmins(env), 0);
  assert.equal((await postTeamMessage(env, "cust", "team", "admin", "ดูให้แล้วค่ะ", 200)).first, true);
  assert.equal((await postTeamMessage(env, "cust", "team", "admin", "เรียบร้อย", 201)).first, false);
  assert.equal(await teamUnreadForCustomer(env, "cust"), 2);
  assert.deepEqual(await teamPeek(env, "cust"), { unread: 2, last: { body: "เรียบร้อย", mine: false, at: 201 } });
  assert.equal(await teamUnreadForCustomer(env, "cust2"), 0, "คนอื่นไม่เห็น");
  assert.deepEqual(await teamMessages(env, "cust2"), []);

  await markTeamSeen(env, "cust", "customer", 201);
  assert.equal(await teamUnreadForCustomer(env, "cust"), 0);
  assert.equal((await postTeamMessage(env, "cust", "customer", "cust", "ขอบคุณ", 300)).first, true, "ทีมอ่านแล้ว รอบใหม่แจ้งอีกครั้ง");
  assert.deepEqual(
    (await teamMessages(env, "cust")).map((m) => m.body),
    ["สลิปไม่ผ่าน", "ช่วยดูหน่อย", "ดูให้แล้วค่ะ", "เรียบร้อย", "ขอบคุณ"]
  );
});

test("แชททีมงาน: ข้อความวินาทีเดียวกันเรียงตามที่ส่ง", async () => {
  const { env } = setup();
  for (const b of ["1", "2", "3", "4", "5"]) await postTeamMessage(env, "cust", "customer", "cust", b, 100);
  assert.deepEqual(
    (await teamMessages(env, "cust")).map((m) => m.body),
    ["1", "2", "3", "4", "5"]
  );
  assert.equal((await teamPeek(env, "cust")).last?.body, "5");
});

test("แชททีมงาน: ห้องที่รอตอบขึ้นก่อน · เกิน 90 วันลบ · ลบบัญชี = ลบแชททั้งห้อง", async () => {
  const { env, raw } = setup();
  await postTeamMessage(env, "cust", "customer", "cust", "รออยู่", 1000);
  await postTeamMessage(env, "cust2", "customer", "cust2", "เก่า", 500);
  await postTeamMessage(env, "cust2", "team", "admin", "ตอบแล้ว", 2000);
  assert.deepEqual(
    (await teamThreads(env)).map((x) => x.user_id),
    ["cust", "cust2"]
  );
  await env.DB.batch(teamCleanupStatements(env, 1500 + TEAM_CHAT_KEEP_SEC));
  assert.deepEqual(
    (await teamMessages(env, "cust2")).map((m) => m.body),
    ["ตอบแล้ว"]
  );
  assert.deepEqual(
    (await teamThreads(env)).map((x) => x.user_id),
    ["cust2"]
  );
  await env.DB.batch(deleteTeamChatStatements(env.DB, "cust2"));
  assert.equal((raw.prepare("SELECT (SELECT COUNT(*) FROM team_messages) + (SELECT COUNT(*) FROM team_threads) AS n").get() as { n: number }).n, 0);
});

test("แชททีมงาน: ตัดช่องว่างและความยาว · บันทึกแอดมินชี้ไปที่ผู้ใช้", () => {
  assert.equal(cleanTeamBody("  หวัดดี  "), "หวัดดี");
  assert.equal(cleanTeamBody("ก".repeat(2000)).length, 1000);
  assert.equal(cleanTeamBody({}), "");
  assert.deepEqual(auditKind("POST", "/api/admin/team-chats/u1/messages"), { kind: "support", target_type: "user", target_id: "u1" });
  assert.equal(auditKind("GET", "/api/admin/team-chats/u1"), null);
});

test("แจ้งเตือน: สลิปผ่านไม่บอกว่าร้านรับแล้ว · โอนคืนให้ลูกค้ายืนยันเอง และปิดหมวดไม่ได้", () => {
  const slip = slipPassedNote("ป้าแดง", "A101", "o1", 10000);
  assert.equal(slip.title[0], "สลิปผ่านแล้ว 100฿");
  assert.match(slip.body[0], /รอร้านกดรับ/);
  assert.equal(slip.url, "/o/o1");
  const back = refundSentNote("ป้าน้อย", "A9", "o2", 8050);
  assert.equal(back.title[0], "ร้านโอนคืนแล้ว 80.5฿");
  assert.match(back.body[0], /กดยืนยัน/);
  assert.equal(notifyCategory("slip_passed"), "order");
  assert.equal(notifyCategory("refund_sent"), null);
  assert.equal(notifyCategory("team_chat"), "chat");
});
