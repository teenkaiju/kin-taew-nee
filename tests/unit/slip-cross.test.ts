import { test } from "node:test";
import assert from "node:assert/strict";
import { crossBad, parseSlipText, payeeMark, printedDate, refMark, timeMark } from "../../shared/slip-cross.ts";

test("parseSlipText: ช่องที่ไม่มีหรือไม่ใช่ข้อความ = null", () => {
  const r = parseSlipText('```json\n{"amount": 50, "ref": "0163601", "to": null, "date": "26 ธ.ค. 69", "time": "null"}\n```');
  assert.deepEqual(r, { ref: "0163601", to: null, date: "26 ธ.ค. 69", time: null });
  assert.equal(parseSlipText(undefined).ref, null);
});

test("refMark: อ่านผิดเล็กน้อยยังตรง · ธนาคารที่พิมพ์คนละเลขไม่ถือว่าผิด", () => {
  const kbank = { bankCode: "004", transRef: "016360123456APP01234" };
  assert.equal(refMark("016360123456APP01234", kbank), "match");
  assert.equal(refMark("0163 6012 3456 APPO1234", kbank), "match");
  assert.equal(refMark("016360999888BPP77777", kbank), "mismatch");
  assert.equal(refMark("12345", kbank), null);
  assert.equal(refMark("ABCDEF9999999999", { bankCode: "002", transRef: "2026122612345678" }), null);
});

test("payeeMark: คำนำหน้า ชื่อย่อ ชื่อที่ถูกปิด และคนละภาษา", () => {
  assert.equal(payeeMark("นาย สมชาย ใ***", "สมชาย ใจดี"), "match");
  assert.equal(payeeMark("น.ส. สมหญิง จ", "นางสาวสมหญิง ใจดี"), "match");
  assert.equal(payeeMark("MR. SOMCHAI J", "Somchai Jaidee"), "match");
  assert.equal(payeeMark("สมช** ใจ**", "สมชาย ใจดี"), "match");
  assert.equal(payeeMark("SOMCHAI J", "สมชาย ใจดี"), null);
  assert.equal(payeeMark("xxx-x-x1234-x", "สมชาย ใจดี"), null);
  assert.equal(payeeMark("***", "สมชาย ใจดี"), null);
  assert.equal(payeeMark("นาย วิชัย มั่งมี", "สมชาย ใจดี"), "mismatch");
  assert.equal(payeeMark("นาย วิชัย มั่งมี", "ข้าวมันไก่ป้าแดง", "ข้าวมันไก่ป้าแดง"), null);
  assert.equal(payeeMark(null, "สมชาย"), null);
});

test("printedDate: พ.ศ. ค.ศ. ชื่อเดือนไทย อังกฤษ", () => {
  for (const s of ["26 ธ.ค. 69", "26 ธ.ค. 2569", "26 ธันวาคม 2569", "26/12/2569", "26/12/2026", "26 Dec 2026", "26 Dec 26", "2026-12-26"])
    assert.equal(printedDate(s), "2026-12-26", s);
  assert.equal(printedDate("31 ก.พ. 69"), null);
  assert.equal(printedDate("เมื่อวาน"), null);
});

test("timeMark: ก่อนสั่งหรือหลังแนบ = ไม่ตรง", () => {
  const ordered = Date.parse("2026-12-26T12:00:00+07:00") / 1000;
  const sent = ordered + 300;
  assert.equal(timeMark({ date: "26 ธ.ค. 69", time: "12:03 น." }, ordered, sent), "match");
  assert.equal(timeMark({ date: "26 Dec 2026", time: "12:03 PM" }, ordered, sent), "match");
  assert.equal(timeMark({ date: "26 ธ.ค. 69", time: "09:15" }, ordered, sent), "mismatch");
  assert.equal(timeMark({ date: "25 ธ.ค. 69", time: "12:03" }, ordered, sent), "mismatch");
  assert.equal(timeMark({ date: "26 ธ.ค. 69", time: null }, ordered, sent), "match");
  assert.equal(timeMark({ date: null, time: "12:03" }, ordered, sent), null);
  assert.equal(crossBad({ ref: null, payee: null, time: "mismatch" }), true);
  assert.equal(crossBad({ ref: "match", payee: null, time: null }), false);
});
