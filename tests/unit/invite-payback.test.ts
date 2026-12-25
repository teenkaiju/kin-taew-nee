import { test } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import { applyPlatformCode, inviteCodeOf, onPlatformOrderCompleted, saveInviteSettings } from "../../worker/services/invite.ts";
import { dueOrders, recordPayback, shopPaybackView, todayCutoff } from "../../worker/services/payback.ts";
import { problemChatState, problemKeepsChatSql, runProblemEscalation } from "../../worker/services/problems.ts";
import { bkkMidnight, cleanInviteSettings, inviteLive, parseInviteSettings } from "../../shared/invite.ts";
import { cleanDiet, dietNote } from "../../shared/diet.ts";
import { notifyCategory, parseNotifyPrefs } from "../../shared/notify-prefs.ts";
import type { Env } from "../../worker/types.ts";

const T = 1_800_000_000; // เวลาทดสอบ

function setup() {
  const { d1, raw } = makeD1();
  for (const u of ["owner", "inviter", "friend", "other", "admin"])
    raw.prepare("INSERT INTO users (id, email, created_at, role) VALUES (?, ?, 0, ?)").run(u, `${u}@example.com`, u === "admin" ? "admin" : "customer");
  raw
    .prepare("INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES ('s1', 'owner', 'ร้าน', 'x', 'x', 'approved', 0)")
    .run();
  const env = { DB: d1 } as unknown as Env;
  let n = 0;
  const order = (customer: string, extra: Record<string, unknown> = {}) => {
    const id = `o${++n}`;
    raw
      .prepare(
        "INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, total, qr_payload, qr_expires_at, created_at, updated_at) VALUES (?, ?, 's1', ?, 'pickup', 'preparing', 5000, 5000, 'x', 0, ?, ?)"
      )
      .run(id, `A${n}`, customer, T - 3600, T - 3600);
    for (const [k, v] of Object.entries(extra)) raw.prepare(`UPDATE orders SET ${k} = ? WHERE id = ?`).run(v as never, id);
    return id;
  };
  return { env, raw, order };
}

async function enable(env: Env, patch: Record<string, number> = {}) {
  await saveInviteSettings(env, { enabled: 1, friend_amount: 2000, reward_amount: 1500, ...patch });
}

test("ชวนเพื่อน: ปิดไว้เป็นค่าเริ่มต้น · ยอด 0 = ยังไม่เปิด", () => {
  const s = parseInviteSettings({});
  assert.equal(s.enabled, false);
  assert.equal(inviteLive(s, 0), false);
  assert.equal(inviteLive({ ...s, enabled: true }, 0), false, "เปิดสวิตช์แต่ยังไม่ตั้งยอด");
  assert.equal(inviteLive({ ...s, enabled: true, friend_amount: 2000, monthly_budget: 3000 }, 1500), false, "งบเดือนนี้ไม่พอ");
  assert.deepEqual(cleanInviteSettings({ friend_amount: -1 }), { error: "ใส่ตัวเลขตั้งแต่ 0 ขึ้นไป" });
});

test("ชวนเพื่อน: เพื่อนใหม่ใช้รหัสได้ครั้งเดียว · ใช้ของตัวเองไม่ได้ · ปิดอยู่ใช้ไม่ได้", async () => {
  const { env, order } = setup();
  const code = (await inviteCodeOf(env, { id: "inviter" }))!;
  assert.match(code, /^[A-Z2-9]{6}$/);
  assert.equal(await inviteCodeOf(env, { id: "inviter", invite_code: code }), code);
  assert.deepEqual(await applyPlatformCode(env, code, "friend", 5000, T), { error: "ตอนนี้ยังไม่เปิดใช้รหัสชวนเพื่อน" });
  await enable(env);
  assert.deepEqual(await applyPlatformCode(env, code, "inviter", 5000, T), { error: "ใช้รหัสชวนของตัวเองไม่ได้" });
  assert.deepEqual(await applyPlatformCode(env, code, "friend", 5000, T), { amount: 2000, code, codeId: null, invitedBy: "inviter" });
  assert.equal(await applyPlatformCode(env, "NOPE99", "friend", 5000, T), null, "ไม่ใช่โค้ดแพลตฟอร์ม");
  order("friend", { invited_by: "inviter", platform_discount: 2000, discount_code: code });
  assert.deepEqual(await applyPlatformCode(env, code, "friend", 5000, T), { error: "บัญชีนี้ใช้รหัสชวนเพื่อนไปแล้ว" });
  order("other", { paid_at: T - 7200 });
  assert.deepEqual(await applyPlatformCode(env, code, "other", 5000, T), { error: "รหัสชวนเพื่อนใช้ได้กับออเดอร์แรกเท่านั้น" });
});

test("ชวนเพื่อน: ออเดอร์เพื่อนสำเร็จ → ผู้ชวนได้โค้ดรางวัลครั้งเดียว ใช้ได้เฉพาะตัวเอง ทุกร้าน", async () => {
  const { env, raw, order } = setup();
  await enable(env);
  const id = order("friend", { invited_by: "inviter", platform_discount: 2000, paid_at: T - 3000 });
  const o = { id, code: "A1", customer_id: "friend", invited_by: "inviter" };
  const reward = await onPlatformOrderCompleted(env, o, T);
  assert.ok(reward);
  assert.equal(await onPlatformOrderCompleted(env, o, T), null, "ไม่ออกซ้ำ");
  assert.deepEqual(await applyPlatformCode(env, reward, "friend", 5000, T), { error: "โค้ดนี้เป็นของบัญชีอื่น" });
  const ok = await applyPlatformCode(env, reward, "inviter", 5000, T);
  assert.ok(ok && "amount" in ok && ok.amount === 1500 && ok.invitedBy === null);
  // ใช้แล้ว (ออเดอร์ที่นับ) → ใช้ซ้ำไม่ได้
  const pc = raw.prepare("SELECT id FROM platform_codes WHERE code = ?").get(reward) as { id: string };
  order("inviter", { platform_code_id: pc.id, platform_discount: 1500 });
  assert.deepEqual(await applyPlatformCode(env, reward, "inviter", 5000, T), { error: "ใช้โค้ดนี้ไปแล้ว" });
  assert.deepEqual(await applyPlatformCode(env, reward, "inviter", 5000, T + 31 * 86400), { error: "โค้ดนี้หมดอายุแล้ว" });
});

test("โอนคืนร้าน: นับเฉพาะออเดอร์ที่ร้านยืนยันเงินแล้ว ก่อนเที่ยงคืน · บันทึกแล้วไม่นับซ้ำ", async () => {
  const { env, raw, order } = setup();
  const cutoff = todayCutoff(T);
  order("friend", { platform_discount: 2000, paid_at: cutoff - 100, created_at: cutoff - 200 });
  order("other", { platform_discount: 1500, paid_at: null, created_at: cutoff - 200 }); // ยังไม่ยืนยันเงิน
  order("other", { platform_discount: 1000, paid_at: cutoff - 100, created_at: cutoff - 200, status: "rejected" });
  order("other", { platform_discount: 500, paid_at: cutoff + 10, created_at: cutoff + 5 }); // ของวันนี้ รอรอบพรุ่งนี้
  order("other", { discount: 900, paid_at: cutoff - 100, created_at: cutoff - 200 }); // โค้ดร้านเอง ไม่โอนคืน
  assert.equal((await dueOrders(env, cutoff)).length, 1);
  const view = await shopPaybackView(env, "s1", T);
  assert.equal(view.due_amount, 2000);
  assert.equal(view.today_amount, cutoff + 5 < T ? 500 : 0);
  assert.deepEqual(await recordPayback(env, "s1", "REF1234", "admin", T), {
    id: (raw.prepare("SELECT id FROM paybacks").get() as { id: string }).id,
    amount: 2000,
    order_count: 1,
    cutoff_at: cutoff,
  });
  assert.deepEqual(await recordPayback(env, "s1", "REF1234", "admin", T), { error: "ร้านนี้ไม่มียอดค้างโอนคืน" });
});

test("แจ้งปัญหา: เตือนร้าน 1 ชม./12 ชม. · ร้านเงียบ 24 ชม. → ทีมงาน · ร้านตอบแล้วไม่ส่งต่อ", async () => {
  const { env, raw, order } = setup();
  const a = order("friend");
  const b = order("other");
  raw
    .prepare("INSERT INTO order_problems (id, order_id, customer_id, shop_id, category, body, created_at) VALUES ('p1', ?, 'friend', 's1', 'missing', '', ?)")
    .run(a, T - 2 * 3600);
  raw
    .prepare(
      "INSERT INTO order_problems (id, order_id, customer_id, shop_id, category, body, created_at, shop_replied_at) VALUES ('p2', ?, 'other', 's1', 'wrong', '', ?, ?)"
    )
    .run(b, T - 30 * 3600, T - 29 * 3600);
  assert.deepEqual(await runProblemEscalation(env, T), { reminded: 1, escalated: 0 });
  assert.deepEqual(await runProblemEscalation(env, T), { reminded: 0, escalated: 0 }, "ไม่เตือนซ้ำ");
  assert.deepEqual(await runProblemEscalation(env, T + 11 * 3600), { reminded: 1, escalated: 0 });
  assert.deepEqual(await runProblemEscalation(env, T + 23 * 3600), { reminded: 0, escalated: 1 });
  const st = raw.prepare("SELECT id, status FROM order_problems ORDER BY id").all() as { id: string; status: string }[];
  assert.deepEqual(
    st.map((r) => [r.id, r.status]),
    [
      ["p1", "escalated"],
      ["p2", "open"],
    ]
  );
});

test("ข้อมูลการกิน: เก็บเฉพาะค่าที่ถูกต้อง · ข้อความถึงร้าน", () => {
  const d = cleanDiet({ allergies: ["ถั่วลิสง", "ถั่วลิสง", " กุ้ง "], spice: "mild", diets: ["เจ"], note: "x".repeat(200), bad: 1 });
  assert.deepEqual(d.allergies, ["ถั่วลิสง", "กุ้ง"]);
  assert.equal(d.note.length, 120);
  assert.equal(dietNote({ allergies: ["ถั่วลิสง"], spice: "mild", diets: [], note: "" }), "แพ้: ถั่วลิสง · เผ็ดน้อย");
  assert.equal(dietNote(cleanDiet({})), null);
  assert.equal(cleanDiet({ spice: "lava" }).spice, null);
});

test("ตั้งค่าแจ้งเตือน: ค่าเริ่มต้นเปิดหมด · เรื่องเงินคืนปิดไม่ได้", () => {
  assert.equal(parseNotifyPrefs(null, 0).chat, true);
  assert.equal(parseNotifyPrefs('{"chat":false}', 0).chat, false);
  assert.equal(notifyCategory("order_ready"), "order");
  assert.equal(notifyCategory("chat"), "chat");
  assert.equal(notifyCategory("refund"), null);
  assert.equal(bkkMidnight(T) % 86400, 17 * 3600);
});

test("แจ้งปัญหา: ออเดอร์จบแล้วแต่มีเรื่องเปิดอยู่ แชทยังเปิด · ปิดเรื่องแล้วเก็บแชทต่อ 24 ชม.", async () => {
  const { env, raw, order } = setup();
  const o = order("friend", { status: "completed" });
  assert.deepEqual(await problemChatState(env, o), { open: false, closed_at: null });
  raw
    .prepare(
      "INSERT INTO order_problems (id, order_id, customer_id, shop_id, category, body, status, created_at) VALUES ('p1', ?, 'friend', 's1', 'missing', 'x', 'open', ?)"
    )
    .run(o, T);
  assert.equal((await problemChatState(env, o)).open, true);
  const keep = (t: number) => raw.prepare(`SELECT ${problemKeepsChatSql("orders.id")} AS k FROM orders WHERE id = ?`).get(t - 86400, o) as { k: number };
  assert.equal(keep(T + 10 * 86400).k, 1);
  raw.prepare("UPDATE order_problems SET status = 'closed', closed_at = ? WHERE id = 'p1'").run(T + 3600);
  assert.deepEqual(await problemChatState(env, o), { open: false, closed_at: T + 3600 });
  assert.equal(keep(T + 7200).k, 1);
  assert.equal(keep(T + 3600 + 86401).k, 0);
});
