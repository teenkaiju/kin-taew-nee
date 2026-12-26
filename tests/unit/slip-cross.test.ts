import { test } from "node:test";
import assert from "node:assert/strict";
import { crossBad, crossCheck, parseSlipText, payeeMark, printedDate, refMark, transferTime } from "../../shared/slip-cross.ts";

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

const at = (s: string) => Date.parse(`2026-12-26T${s}+07:00`) / 1000;

test("transferTime: ต้องโอนใน 10 นาทีหลังสั่ง", () => {
  const o = { orderedAt: at("12:00:50"), payBy: at("12:10:50"), sentAt: at("12:40:00") };
  const state = (time: string | null, date: string | null = "26 ธ.ค. 69") => transferTime({ date, time }, o).state;
  assert.equal(state("12:03 น."), "ok");
  assert.equal(state("12:03 PM", "26 Dec 2026"), "ok");
  assert.equal(state("12:00"), "ok", "สลิปปัดวินาทีทิ้ง ต้องไม่ถือว่าโอนก่อนสั่ง");
  assert.equal(state("12:11"), "ok", "กดโอนวินาทีท้าย นาฬิกาธนาคารเลยไปไม่ถึงนาที");
  assert.equal(state("12:12"), "late");
  assert.equal(state("12:25"), "late");
  assert.equal(state("09:15"), "wrong", "โอนก่อนสั่ง");
  assert.equal(state("13:30"), "wrong", "หลังแนบสลิป เป็นไปไม่ได้");
  assert.equal(state("12:03", "25 ธ.ค. 69"), "wrong");
  assert.equal(state(null), "unread");
  assert.equal(state(null, "25 ธ.ค. 69"), "wrong");
  assert.equal(state("12:03", null), "unread");
  assert.equal(transferTime({ date: "26 ธ.ค. 69", time: "12:25" }, o).at, at("12:25:00"));
});

test("transferTime: ขอ QR ใหม่ นับอายุ QR ล่าสุด · สั่งก่อนเที่ยงคืนโอนหลังเที่ยงคืนได้", () => {
  assert.equal(transferTime({ date: "26 ธ.ค. 69", time: "12:25" }, { orderedAt: at("12:00:00"), payBy: at("12:30:00"), sentAt: at("12:26:00") }).state, "ok");
  const late = at("23:55:00");
  assert.equal(transferTime({ date: "27 ธ.ค. 69", time: "00:02" }, { orderedAt: late, payBy: late + 600, sentAt: late + 900 }).state, "ok");
});

test("crossCheck: ช้าหรือผิดเวลา = ไม่ตรง · อ่านไม่ได้ = ไม่เตือนว่าขัดกัน", () => {
  const time = (state: "ok" | "late" | "wrong" | "unread") =>
    crossCheck(
      { ref: null, to: null, date: null, time: null },
      { qr: { bankCode: "014", transRef: "x" }, payee: "ก", shopName: "ข", transfer: { state, at: null, by: 0 } }
    ).time;
  assert.deepEqual([time("ok"), time("late"), time("wrong"), time("unread")], ["match", "mismatch", "mismatch", null]);
  assert.equal(crossBad({ ref: null, payee: null, time: "mismatch" }), true);
  assert.equal(crossBad({ ref: "match", payee: null, time: null }), false);
});
