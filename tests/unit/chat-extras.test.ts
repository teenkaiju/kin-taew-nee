import { test } from "node:test";
import assert from "node:assert/strict";
import { SHOP_QUICK_DEFAULT, shopQuickReplies, statusEvents } from "../../worker/lib/chat-extras.ts";
import { staffDenied } from "../../worker/services/staff.ts";
import type { Order } from "../../worker/types.ts";

test("shopQuickReplies: ว่างหรือพัง = ชุดเริ่มต้น · ตัดเหลือ 8", () => {
  assert.deepEqual(shopQuickReplies(null), SHOP_QUICK_DEFAULT);
  assert.deepEqual(shopQuickReplies("not json"), SHOP_QUICK_DEFAULT);
  assert.deepEqual(shopQuickReplies("[]"), SHOP_QUICK_DEFAULT);
  assert.deepEqual(shopQuickReplies('["ก", " ", 3, "ข"]'), ["ก", "ข"]);
  assert.equal(shopQuickReplies(JSON.stringify(Array.from({ length: 12 }, (_, i) => `ข้อ ${i}`))).length, 8);
});

test("statusEvents: เรียงจากเวลาที่บันทึกในออเดอร์", () => {
  const base = { method: "pickup", status: "preparing", paid_at: 100, ready_at: null, updated_at: 100 } as unknown as Order;
  assert.deepEqual(statusEvents(base), [{ key: "accepted", at: 100, text: "ร้านรับออเดอร์แล้ว เริ่มทำอาหาร" }]);
  const done = { ...base, status: "completed", ready_at: 200, updated_at: 300 } as Order;
  assert.deepEqual(
    statusEvents(done).map((e) => e.text),
    ["ร้านรับออเดอร์แล้ว เริ่มทำอาหาร", "อาหารพร้อมรับแล้ว", "รับอาหารแล้ว ออเดอร์จบ"]
  );
  const ride = { ...base, method: "delivery", status: "delivering", ready_at: 150 } as Order;
  assert.equal(statusEvents(ride)[1].text, "ร้านออกไปส่งแล้ว");
  assert.deepEqual(statusEvents({ ...base, paid_at: null, status: "slip_review" } as Order), []);
});

test("ตั้งค่าแชท: พนักงานแก้ไม่ได้ (เจ้าของร้านเท่านั้น)", () => {
  assert.notEqual(staffDenied("front", "PUT", "/chat-settings"), null);
  assert.notEqual(staffDenied("front", "GET", "/chat-settings"), null);
  assert.equal(staffDenied("owner", "PUT", "/chat-settings"), null);
});
