import { test } from "node:test";
import assert from "node:assert/strict";
import { crc16, tlv } from "../../worker/lib/emv.ts";
import { parseSlipQr } from "../../worker/lib/slip-qr.ts";
import { THAI_BANKS, bkkDate, slipCheck, slipDate, slipDateMatches } from "../../shared/slip.ts";

// เลขอ้างอิงในเทสต์เป็นค่าสมมติตามรูปแบบ ไม่ใช่สลิปจริงของใคร
const slipPayload = (bank: string, ref: string, country = "TH") => {
  const body = tlv("00", tlv("00", "000001") + tlv("01", bank) + tlv("02", ref)) + tlv("51", country) + "9104";
  return body + crc16(body);
};
const trueMoneyPayload = (txn: string, ddmmyyyy: string) => {
  const body = tlv("00", tlv("00", "01") + tlv("01", "01") + tlv("02", "P2P") + tlv("03", txn) + tlv("04", ddmmyyyy)) + tlv("51", "TH") + "9104";
  return body + crc16(body).toLowerCase();
};
/** เวลา unix ของวันเวลาไทย */
const bkk = (iso: string) => Date.parse(iso + "+07:00") / 1000;

test("slip QR parse + CRC check", () => {
  const payload = slipPayload("004", "015123ABC456DEF789");
  assert.deepEqual(parseSlipQr(payload), { bankCode: "004", transRef: "015123ABC456DEF789" });
  assert.equal(parseSlipQr(payload.slice(0, -4) + "0000"), null);
  assert.equal(parseSlipQr("hello"), null);
});

test("อ่านได้ทุกธนาคารในรายการ (รหัส 3 หลัก)", () => {
  for (const code of Object.keys(THAI_BANKS).filter((c) => /^\d{3}$/.test(c))) {
    const ref = `${code}TEST${code}0000123`;
    assert.deepEqual(parseSlipQr(slipPayload(code, ref)), { bankCode: code, transRef: ref }, code);
  }
});

test("รูปแบบเลขอ้างอิงที่พบในธนาคารต่าง ๆ อ่านได้", () => {
  const refs = [
    "0161000000000ABC00001", // กสิกร: 01 + ปี + วันของปี + ...
    "2026010112abcDEFghiJKLmn", // ไทยพาณิชย์: YYYYMMDD + ...
    "2026010112345678900000001", // ตัวเลขล้วน 25 หลัก
    "KTB2601010000000001", // มีตัวอักษรขึ้นต้น
    "AB12-34_56.78/90", // มีเครื่องหมายที่บางธนาคารใช้
  ];
  for (const ref of refs) assert.equal(parseSlipQr(slipPayload("006", ref))?.transRef, ref, ref);
});

test("ไม่ใช่ TH / รหัสธนาคารไม่ใช่ 3 หลัก / เลขอ้างอิงสั้นหรือมีช่องว่าง = ไม่รับ", () => {
  assert.equal(parseSlipQr(slipPayload("004", "015123ABC456DEF789", "US")), null);
  assert.equal(parseSlipQr(slipPayload("04", "015123ABC456DEF789")), null);
  assert.equal(parseSlipQr(slipPayload("KBK", "015123ABC456DEF789")), null);
  assert.equal(parseSlipQr(slipPayload("014", "12345")), null);
  assert.equal(parseSlipQr(slipPayload("014", "12345 67890")), null);
});

test("CRC ตัวพิมพ์เล็ก และ CRC ที่แอปตัดเลข 0 ข้างหน้าทิ้ง ยังอ่านได้", () => {
  let n = 0;
  let body = "";
  let crc = "";
  do {
    body = tlv("00", tlv("00", "000001") + tlv("01", "002") + tlv("02", `2026010100000${String(n++).padStart(6, "0")}`)) + tlv("51", "TH") + "9104";
    crc = crc16(body);
  } while (!crc.startsWith("0"));
  const stripped = body.slice(0, -4) + "91" + String(crc.length - 1).padStart(2, "0") + crc.slice(1);
  assert.equal(parseSlipQr(stripped)?.bankCode, "002");
  assert.equal(parseSlipQr(body + crc.toLowerCase())?.bankCode, "002");
});

test("ทรูมันนี่ วอลเล็ท: อ่านเลขรายการและวันที่", () => {
  const q = parseSlipQr(trueMoneyPayload("50000000000000123456", "10122026"));
  assert.deepEqual(q, { bankCode: "TMW", transRef: "50000000000000123456", date: "2026-12-10" });
  assert.equal(slipCheck(q!, { late: false, date: q!.date! }).bank_name, "ทรูมันนี่ วอลเล็ท");
});

test("PromptPay QR สำหรับจ่าย (ไม่ใช่สลิป) ไม่ผ่าน", () => {
  const body =
    tlv("00", "01") +
    tlv("01", "12") +
    tlv("29", tlv("00", "A000000677010111") + tlv("01", "0066812345678")) +
    tlv("53", "764") +
    tlv("54", "120.00") +
    tlv("58", "TH") +
    "6304";
  assert.equal(parseSlipQr(body + crc16(body)), null);
});

test("วันที่โอน: ไทยพาณิชย์ YYYYMMDD", () => {
  const at = bkk("2026-12-10T13:00:00");
  assert.equal(slipDate({ bankCode: "014", transRef: "202612101abcdefghijklmnop" }, at), "2026-12-10");
  assert.equal(slipDate({ bankCode: "014", transRef: "202613401abcdefghijklmnop" }, at), null); // เดือน 13 = ไม่รู้
});

test("วันที่โอน: กสิกรไทย 01 + เลขท้ายปี + วันที่ของปี", () => {
  const at = bkk("2026-12-10T13:00:00");
  assert.equal(slipDate({ bankCode: "004", transRef: "016344000000ABC00001" }, at), "2026-12-10");
  assert.equal(slipDate({ bankCode: "004", transRef: "016001000000ABC00001" }, at), "2026-01-01");
  assert.equal(slipDate({ bankCode: "004", transRef: "015365000000ABC00001" }, at), "2025-12-31");
  // ข้ามปีใหม่: รายการ 31 ธ.ค. 2026 จ่าย 1 ม.ค. 2027
  assert.equal(slipDate({ bankCode: "004", transRef: "017001000000ABC00001" }, bkk("2026-12-31T23:55:00")), "2027-01-01");
  assert.equal(slipDate({ bankCode: "004", transRef: "016400000000ABC00001" }, at), null); // วันที่ 400 = ไม่รู้
  assert.equal(slipDate({ bankCode: "004", transRef: "026344000000ABC00001" }, at), null); // ไม่ขึ้นต้น 01
});

test("วันที่โอน: ธนาคารที่ยังไม่รู้รูปแบบ = null", () => {
  const at = bkk("2026-12-10T13:00:00");
  for (const code of ["002", "006", "011", "025", "030"]) assert.equal(slipDate({ bankCode: code, transRef: "20261210123456789" }, at), null);
});

test("เทียบวันที่: วันเดียวกันผ่าน ข้ามเที่ยงคืนผ่านเฉพาะรายการดึก", () => {
  const day = bkk("2026-12-10T13:00:00");
  assert.ok(slipDateMatches("2026-12-10", day, day + 2 * 3600));
  assert.ok(!slipDateMatches("2026-12-09", day, day + 2 * 3600));
  assert.ok(!slipDateMatches("2026-12-11", day, day + 2 * 3600));
  const late = bkk("2026-12-10T23:30:00");
  assert.ok(slipDateMatches("2026-12-11", late, late + 2 * 3600));
  assert.equal(bkkDate(late), "2026-12-10");
});

test("ผลตรวจ: ธนาคารที่รู้จัก + วันที่ตรง + ทันเวลา = ผ่าน", () => {
  const c = slipCheck({ bankCode: "004", transRef: "015123ABC456DEF789" }, { late: false, date: "2026-12-10" });
  assert.equal(c.verdict, "pass");
  assert.equal(c.bank_name, "กสิกรไทย");
  assert.equal(c.ref_tail, "F789");
  assert.equal(c.slip_date, "2026-12-10");
  assert.deepEqual(c.reasons, []);
});

test("ผลตรวจ: ธนาคารไม่รู้จัก / ไม่มีวันที่ / แนบช้า = เตือน", () => {
  assert.deepEqual(slipCheck({ bankCode: "999", transRef: "ABCDEF123456" }, { late: false, date: "2026-12-10" }).reasons, ["bank_unknown"]);
  assert.deepEqual(slipCheck({ bankCode: "006", transRef: "ABCDEF123456" }, { late: false, date: null }).reasons, ["date_unknown"]);
  const late = slipCheck({ bankCode: "014", transRef: "ABCDEF123456" }, { late: true, date: "2026-12-10" });
  assert.equal(late.verdict, "warn");
  assert.deepEqual(late.reasons, ["late"]);
});
