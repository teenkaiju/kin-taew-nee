import assert from "node:assert/strict";
import { test } from "node:test";
import { orderSlipNote } from "../../worker/lib/order-slip-note.ts";

const order = { code: "A12", total: 125000 };
const clean = {
  auto: false,
  amount_read: 125000,
  amount_match: true,
  transfer: { state: "ok" as const, at: null, ordered: 0 },
  cross: { ref: null, payee: null, time: null },
};
const line = (r: Partial<Parameters<typeof orderSlipNote>[1]>) => orderSlipNote(order, { ...clean, ...r }).body;

test("แจ้งร้าน: ผลตรวจสลิปแต่ละแบบได้ข้อความของตัวเอง", () => {
  assert.equal(line({ auto: true, bank: "ok" })[0], "ธนาคารยืนยันสลิป 1,250฿ กดรับออเดอร์ได้เลย");
  assert.equal(line({ auto: true })[0], "สลิปผ่านอัตโนมัติ 1,250฿ กดรับออเดอร์ได้เลย");
  assert.match(line({ bank: "not_found" })[0], /ธนาคารไม่พบรายการโอน 1,250฿/);
  assert.match(line({ amount_read: 10000, amount_match: false })[0], /ยอดในสลิป 100฿ ไม่ตรงกับ 1,250฿/);
  assert.match(line({ transfer: { state: "far", at: 1798660000, ordered: 1798670000 } })[0], /โอน \d\d:\d\d · สั่ง \d\d:\d\d/);
  assert.match(line({ cross: { ref: "mismatch", payee: null, time: null } })[0], /ข้อมูลในรูปสลิปไม่ตรงกัน/);
  assert.deepEqual(line({}), ["รอตรวจสลิป 1,250฿", "Slip to check · 1,250฿"]);
});

test("แจ้งร้าน: เตือนเรื่องธนาคารไม่พบรายการก่อนเรื่องอื่น", () => {
  assert.match(line({ bank: "not_found", amount_read: 10000, amount_match: false })[0], /ธนาคารไม่พบ/);
});
