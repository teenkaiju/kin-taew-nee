import { test } from "node:test";
import assert from "node:assert/strict";
import { readSlipText } from "../../shared/slip-read.ts";
import { refMark } from "../../shared/slip-cross.ts";

const kbank = { bankCode: "004", transRef: "016360120355APP08417" };
const base = { payee: "สมชาย ใจดี", shopName: "ข้าวมันไก่ป้าแดง" };
const read = (s: string, qr = kbank) => readSlipText(s, { ...base, qr });

test("แบบไม่มีป้ายผู้รับ (กสิกรไทย): คนที่สองคือผู้รับ ยอดอยู่ใต้ป้าย", () => {
  const r = read(
    "โอนเงินสําเร็จ\n26 ธ.ค. 69 12:03 น.\nน.ส. มะลิ ท\nธ.กสิกรไทย\nxxx-x-x4821-x\nนาย สมชาย ใ***\nพร้อมเพย์\nเลขที่รายการ:\n016360120355APP08417\nจํานวน:\n179.00 บาท\nค่าธรรมเนียม:\n0.00 บาท"
  );
  assert.deepEqual(r, { amount: 17900, text: { ref: "016360120355APP08417", to: "นาย สมชาย ใ***", date: "2026-12-26", time: "12:03" } });
});

test("แบบมีป้าย จาก/ไปยัง (ไทยพาณิชย์) และเลขอ้างอิงขึ้นบรรทัดใหม่", () => {
  const qr = { bankCode: "014", transRef: "2026122612345678AbCdEfGhI" };
  const r = read("โอนเงินสำเร็จ\n26 ธ.ค. 2569 - 12:03\nรหัสอ้างอิง: 20261226123456\n78AbCdEfGhI\nจาก น.ส. มะลิ ทดลอง\nไปยัง\nนาย สมชาย ใจดี\nจำนวนเงิน 1,250.50", qr);
  assert.equal(r.amount, 125050);
  assert.equal(r.text.to, "นาย สมชาย ใจดี");
  assert.equal(refMark(r.text.ref, qr), "match");
  assert.equal(r.text.time, "12:03");
});

test("ค่าธรรมเนียมไม่ใช่ยอด · ไม่มีป้ายยอดใช้ได้เมื่อมีค่าเดียว", () => {
  assert.equal(read("รายการสำเร็จ\n26 ธ.ค. 69, 12.03 น.\n85.00\nค่าธรรมเนียม 5.00").amount, 8500);
  assert.equal(read("จำนวนเงิน\n85.00 THB\nค่าธรรมเนียม\n5.00 THB").amount, 8500);
  assert.equal(read("ค่าธรรมเนียม\n5.00 THB\nจำนวนเงิน\n85.00 THB").amount, 8500);
  assert.equal(read("โอนสำเร็จ\n85.00\nยอดคงเหลือ 1,200.00").amount, null, "สองค่า ไม่มีป้ายชัด = ไม่เดา");
  assert.equal(read("ไม่มีตัวเลขเลย").amount, null);
});

test("เวลาอยู่คนละบรรทัดกับวันที่ มีป้ายกำกับ", () => {
  const r = read("โอนเงินสำเร็จ\nวันที่ทำรายการ 26 ธ.ค. 2569\nจำนวนเงิน 85.00 บาท\nเวลา 12:03 น.");
  assert.deepEqual([r.text.date, r.text.time], ["2026-12-26", "12:03"]);
});

test("อังกฤษ และผู้รับคนอื่น", () => {
  const r = read(
    "Transfer Completed\n26 Dec 2026 12:03 PM\nFrom\nMS. MALI T\nTo\nMR. WICHAI M\nAmount\n179.00 THB\nFee 0.00 THB\nTransaction ID 016360120355APP08417"
  );
  assert.equal(r.amount, 17900);
  assert.equal(r.text.to, "MR. WICHAI M");
  assert.equal(r.text.time, "12:03 PM");
  assert.equal(r.text.ref, "016360120355APP08417");
});

test("วันที่แบบ 2026-12-27 ต้องไม่ถูกหยิบแค่ 26-12-27", () => {
  const r = read("โอนเงินสำเร็จ\n2026-12-27 00:08\nจำนวนเงิน 50.00");
  assert.equal(r.text.date, "2026-12-27");
  assert.equal(r.text.time, "00:08");
});
