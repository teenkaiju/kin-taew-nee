/** แอดมินดูแลคนและร้าน: ปัญหาออเดอร์ บัญชีลูกค้า ร้านที่ถูกซ่อน รีวิว สิทธิ์แอดมิน รูปและโน้ตในแชท (สิทธิ์ทุกคำสั่งดู api-permissions) */
import { test } from "node:test";
import assert from "node:assert/strict";
import { imageForm, makeApp, type App } from "./helpers/app.ts";

const count = (a: App, table: string, where = "1", ...args: unknown[]) => a.one(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`, ...args).n as number;

test("เรื่องที่ร้านไม่ตอบ: ทักร้าน บอกลูกค้า ติดธงร้าน ปิดเรื่อง · แต่ละอย่างถึงคนที่ถูกต้อง · ปิดแล้วทำต่อไม่ได้นอกจากบอกลูกค้า", async () => {
  const a = await makeApp();
  a.insert("order_problems", {
    id: "p1",
    order_id: a.order({ status: "completed" }),
    customer_id: a.id.customer,
    shop_id: "s1",
    category: "other",
    body: "ของไม่ครบ",
    status: "escalated",
    created_at: a.t - 90000,
  });
  const row = () => ({ ...a.one("SELECT status, shop_flagged AS flag, closed_by AS who FROM order_problems") });
  const act = (status: number, b: unknown, id = "p1") => a.expect(status, "admin", "POST", `/admin/problems/${id}/action`, b);
  await act(404, { action: "close" }, "none");
  for (const b of [{}, { action: "delete" }, { action: "follow" }, { action: "message_customer", text: " " }]) await act(400, b);
  assert.deepEqual([row(), a.notes("owner"), a.notes("customer")], [{ status: "escalated", flag: 0, who: null }, [], []]);
  await act(200, { action: "follow", text: "ตอบลูกค้าด้วย" });
  assert.deepEqual([row().status, a.notes("owner", "problem_team").length, a.notes("customer").length], ["following", 1, 0]);
  await act(200, { action: "flag_shop" });
  assert.deepEqual([row().flag, a.notes("owner", "problem_flag").length], [1, 1]);
  await act(200, { action: "close", text: "คืนเงินแล้ว" });
  assert.deepEqual(row(), { status: "closed", flag: 1, who: a.id.admin });
  for (const action of ["close", "follow", "flag_shop"]) await act(409, { action, text: "x" });
  assert.equal(a.notes("customer", "problem_team").length, 1);
  await act(200, { action: "message_customer", text: "ขอบคุณ" });
  assert.equal(a.notes("customer", "problem_team").length, 2);
});

test("บัญชีลูกค้า: ระงับแล้วหลุดทุกเครื่องทันที · ยกเลิกระงับยังติดธง · ต้องมีเหตุผล · บัญชีแอดมินทำไม่ได้", async () => {
  const a = await makeApp();
  const u = () => ({ ...a.one("SELECT verify_mode AS flag, suspended_at IS NOT NULL AS stop, suspend_note AS why FROM users WHERE id = ?", a.id.customer) });
  const act = (status: number, b: unknown, id = a.id.customer) => a.expect(status, "admin", "POST", `/admin/users/${id}/action`, b);
  for (const b of [{}, { action: "delete" }, { action: "suspend" }, { action: "flag", note: " " }]) await act(400, b);
  await act(404, { action: "suspend", note: "x" }, a.id.admin);
  await act(404, { action: "flag", note: "x" }, "none");
  await act(409, { action: "unsuspend" });
  await act(409, { action: "ask_evidence" });
  assert.deepEqual(u(), { flag: 0, stop: 0, why: null });
  await act(200, { action: "flag", note: "สลิปแปลก" });
  assert.equal(u().flag, 1);
  await act(200, { action: "clear" });
  assert.deepEqual([u().flag, a.notes("customer", "flag_cleared").length], [0, 1]);
  await a.expect(200, "customer", "GET", "/account/refund-account");
  await act(200, { action: "suspend", note: "สลิปปลอม" });
  assert.deepEqual(u(), { flag: 0, stop: 1, why: "สลิปปลอม" });
  await act(409, { action: "suspend", note: "ซ้ำ" });
  await a.expect(401, "customer", "GET", "/account/refund-account");
  await a.expect(200, "other", "GET", "/account/refund-account");
  await act(200, { action: "unsuspend" });
  assert.deepEqual(u(), { flag: 1, stop: 0, why: null });
});

test("ขอหลักฐาน: ถามเฉพาะลูกค้าที่มีเรื่องเงินไม่เข้าเปิดอยู่", async () => {
  const a = await makeApp();
  const o = a.order({ status: "completed" });
  a.insert("disputes", { id: "d1", kind: "payment_not_received", order_id: o, shop_id: "s1", customer_id: a.id.customer, created_at: a.t });
  await a.expect(200, "admin", "POST", `/admin/users/${a.id.customer}/action`, { action: "ask_evidence" });
  await a.expect(409, "admin", "POST", `/admin/users/${a.id.other}/action`, { action: "ask_evidence" });
  assert.deepEqual([a.notes("customer", "evidence_request").map((n) => n.url), a.notes("other").length], [[`/o/${o}`], 0]);
});

test("ซ่อนหรือระงับร้าน: ต้องมีเหตุผลที่ร้านเห็น · ระงับแล้วสั่งไม่ได้ ซ่อนแล้วยังสั่งได้ · ปลดแล้วกลับปกติ", async () => {
  const a = await makeApp();
  const hold = (status: number, b: unknown, id = "s1") => a.expect(status, "admin", "POST", `/admin/shops/${id}/hold`, b);
  const quote = async () => (await a.call("customer", "POST", "/quote", { shopId: "s1", method: "pickup", items: [{ id: "m1", qty: 1 }] })).status;
  const row = () => ({ ...a.one("SELECT admin_hold AS kind, admin_hold_until AS until, admin_hold_reason AS why FROM shops WHERE id = 's1'") });
  for (const b of [{ kind: "closed", reason: "เหตุผลยาวพอ" }, { kind: "hidden", reason: "สั้น" }, { kind: "suspended" }]) await hold(400, b);
  await hold(404, { kind: "hidden", reason: "เหตุผลยาวพอ" }, "none");
  assert.deepEqual([row(), await quote(), a.notes("owner").length], [{ kind: null, until: null, why: null }, 200, 0]);
  await hold(200, { kind: "hidden", days: 7, reason: "เมนูไม่ตรงรูป" });
  assert.ok(Math.abs(row().until - (a.t + 7 * 86400)) < 5);
  assert.equal(await quote(), 200);
  await hold(200, { kind: "suspended", days: 99, reason: "ไม่ตอบลูกค้า" });
  assert.deepEqual([row(), await quote()], [{ kind: "suspended", until: null, why: "ไม่ตอบลูกค้า" }, 400]);
  await hold(200, { kind: null });
  assert.deepEqual([row(), await quote()], [{ kind: null, until: null, why: null }, 200]);
  assert.deepEqual([a.notes("owner", "shop_hold").length, a.notes("owner2").length], [3, 0]);
});

const review = (a: App, row: Record<string, unknown> = {}) => {
  const oid = a.order({ status: "completed" });
  a.insert("reviews", { order_id: oid, shop_id: "s1", customer_id: a.id.customer, rating: 2, body: "ไม่อร่อย", created_at: a.t - 60, ...row });
  a.insert("chat_reports", { id: `c-${oid}`, order_id: oid, shop_id: "s1", reporter_id: a.id.owner, reason: "คำไม่สุภาพ", created_at: a.t, kind: "review" });
  return oid;
};
const stars = (a: App) => ({ ...a.one("SELECT rating_sum AS s, rating_count AS n FROM shops WHERE id = 's1'") });

test("ตอบรีวิวในนามทีมงาน: ลูกค้าได้แจ้งเตือน · ส่งว่างคือเอาคำตอบออก ไม่แจ้งซ้ำ", async () => {
  const a = await makeApp();
  const oid = review(a);
  const reply = () => a.one("SELECT team_reply AS r FROM reviews WHERE order_id = ?", oid).r;
  await a.expect(404, "admin", "POST", "/admin/reviews/none/reply", { reply: "x" });
  await a.expect(200, "admin", "POST", `/admin/reviews/${oid}/reply`, { reply: " ขอบคุณ " });
  assert.equal(reply(), "ขอบคุณ");
  await a.expect(200, "admin", "POST", `/admin/reviews/${oid}/reply`, {});
  assert.equal(reply(), null);
  assert.equal(a.notes("customer", "review_reply").length, 1);
});

test("ลบรีวิว: ต้องมีเหตุผล · ข้อความหาย ดาวลดครั้งเดียว เรื่องแจ้งปิด · รีวิวที่ซ่อนอยู่ไม่หักดาวซ้ำ", async () => {
  const a = await makeApp();
  a.run("UPDATE shops SET rating_sum = 7, rating_count = 2 WHERE id = 's1'");
  const oid = review(a);
  const del = (status: number, id = oid, note = "มีคำหยาบ") => a.expect(status, "admin", "POST", `/admin/reviews/${id}/delete`, { note });
  await del(400, oid, "x");
  await del(404, "none");
  assert.deepEqual(stars(a), { s: 7, n: 2 });
  await del(200);
  await del(404);
  assert.deepEqual(stars(a), { s: 5, n: 1 });
  assert.equal(a.one("SELECT body FROM reviews WHERE order_id = ?", oid).body, "");
  assert.equal(count(a, "chat_reports", "status = 'open'"), 0);
  await del(200, review(a, { hidden_at: a.t }));
  assert.deepEqual([stars(a), a.notes("customer", "review_removed").length], [{ s: 5, n: 1 }, 2]);
});

test("รีวิวไม่ผิดกติกา: ปิดเรื่องแจ้ง รีวิวและดาวอยู่ครบ · กดซ้ำไม่ได้", async () => {
  const a = await makeApp();
  a.run("UPDATE shops SET rating_sum = 2, rating_count = 1 WHERE id = 's1'");
  const oid = review(a);
  await a.expect(200, "admin", "POST", `/admin/reviews/${oid}/keep`);
  await a.expect(409, "admin", "POST", `/admin/reviews/${oid}/keep`);
  assert.deepEqual([count(a, "chat_reports", "status = 'open'"), a.one("SELECT body FROM reviews").body, stars(a)], [0, "ไม่อร่อย", { s: 2, n: 1 }]);
});

test("กติการีวิว: ปิดให้ร้านตอบแล้วร้านตอบไม่ได้จริง · ชื่อกติกาหรือค่าผิดไม่บันทึก", async () => {
  const a = await makeApp();
  const oid = review(a);
  const put = (status: number, b: unknown) => a.expect(status, "admin", "PUT", "/admin/review-rules", b);
  for (const b of [{}, { key: "none", on: false }, { key: "shop_reply", on: "no" }]) await put(400, b);
  const before = (await a.expect(200, "admin", "GET", "/admin/reviews")).rules;
  assert.equal(before.shop_reply, true);
  assert.deepEqual((await put(200, { key: "shop_reply", on: false })).rules, { ...before, shop_reply: false });
  assert.notEqual((await a.call("owner", "POST", `/shop/reviews/${oid}/reply`, { reply: "ขอบคุณ" })).status, 200);
  await put(200, { key: "shop_reply", on: true });
  await a.expect(200, "owner", "POST", `/shop/reviews/${oid}/reply`, { reply: "ขอบคุณ" });
});

test("สิทธิ์แอดมิน: ให้แล้วเข้าหน้าแอดมินได้ ถอดแล้วเข้าไม่ได้ทันที · เจ้าของเว็บถอดไม่ได้ · ทุกครั้งมีบันทึก", async () => {
  const a = await makeApp();
  const give = (status: number, email: string, who: "admin" | "other" = "admin") => a.expect(status, who, "POST", "/admin/admins", { email });
  const take = (status: number, email: string, who: "admin" | "other" = "admin") => a.expect(status, who, "POST", "/admin/admins/revoke", { email });
  await give(400, "ไม่ใช่อีเมล");
  await take(404, "other@example.com");
  await a.expect(403, "other", "GET", "/admin/admins");
  await give(200, "Other@example.com");
  await give(409, "other@example.com");
  await a.expect(200, "other", "GET", "/admin/admins");
  await take(403, "admin@example.com", "other");
  await take(409, "other@example.com", "other");
  await take(200, "other@example.com");
  await a.expect(403, "other", "GET", "/admin/admins");
  assert.equal(count(a, "admin_grants"), 0);
  assert.equal(count(a, "admin_audit", "kind = 'admin_roles' AND status < 400"), 2);
});

test("แจ้งเตือนของแอดมิน: เก็บแยกคน · ค่าที่ไม่รู้จักไม่บันทึก", async () => {
  const a = await makeApp();
  const { prefs } = await a.expect(200, "admin", "GET", "/admin/alerts");
  const [kind] = Object.keys(prefs.kinds);
  const r = await a.expect(200, "admin", "PUT", "/admin/alerts", { kinds: { [kind]: !prefs.kinds[kind], none: true }, quiet: false });
  assert.deepEqual(r.prefs, { kinds: { ...prefs.kinds, [kind]: !prefs.kinds[kind] }, quiet: false });
  assert.deepEqual((await a.expect(200, "admin", "GET", "/admin/alerts")).prefs, r.prefs);
  assert.deepEqual(
    a.all("SELECT user_id FROM admin_alert_prefs").map((x) => x.user_id),
    [a.id.admin]
  );
});

test("แอดมินส่งรูปให้ร้านและลูกค้า: ถึงห้องที่ถูกต้องและแจ้งเตือน · ไม่ใช่รูปหรือไม่มีห้อง ไม่มีไฟล์ค้าง", async () => {
  const a = await makeApp();
  const bad = () => imageForm(new File(["ไม่ใช่รูป"], "a.png", { type: "image/png" }));
  for (const [room, none, table, who, kind] of [
    ["/admin/support/s1", "/admin/support/none", "support_messages", "owner", "support"],
    [`/admin/team-chats/${a.id.customer}`, "/admin/team-chats/none", "team_messages", "customer", "team_chat"],
  ] as const) {
    const files = a.files.size;
    await a.expect(404, "admin", "POST", `${none}/photo`, imageForm());
    await a.expect(400, "admin", "POST", `${room}/photo`, bad());
    assert.deepEqual([count(a, table), a.files.size], [0, files]);
    await a.expect(200, "admin", "POST", `${room}/photo`, imageForm());
    assert.deepEqual([count(a, table), a.files.size, a.notes(who, kind).length], [1, files + 1, 1]);
  }
  assert.deepEqual([a.notes("owner2").length, a.notes("other").length], [0, 0]);
});

test("ปักหมุดโน้ตทีมงาน: ปักได้เฉพาะโน้ตในห้องนั้น", async () => {
  const a = await makeApp();
  const { notes } = await a.expect(200, "admin", "POST", "/admin/chat-notes/shop/s1", { body: "โทรช่วงบ่าย" });
  const pin = (status: number, room: string, pinned: boolean) => a.expect(status, "admin", "POST", `/admin/chat-notes/${room}/${notes[0].id}/pin`, { pinned });
  await pin(404, "shop/s2", true);
  await pin(404, `customer/${a.id.customer}`, true);
  assert.equal(a.one("SELECT pinned FROM chat_notes").pinned, 0);
  assert.equal((await pin(200, "shop/s1", true)).notes[0].pinned, true);
  assert.equal((await pin(200, "shop/s1", false)).notes[0].pinned, false);
});
