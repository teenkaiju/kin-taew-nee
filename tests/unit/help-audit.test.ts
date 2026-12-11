import { test } from "node:test";
import assert from "node:assert/strict";
import { describeEdit } from "../../worker/services/help.ts";
import { auditKind } from "../../worker/services/security.ts";

test("โหมดช่วยแก้: สรุปการแก้เมนูเป็น ก่อน → หลัง", () => {
  const before = { name: "ข้าวมันไก่ทอด", price: 4500, description: "", available: 1, options: "[]", image_key: null, deleted_at: null };
  const after = { ...before, price: 5000 };
  const r = describeEdit("PATCH", "/menu/items/abc", before, after, { price: 5000 });
  assert.equal(r.area, "menu");
  assert.match(r.summary, /ข้าวมันไก่ทอด: ราคา 45฿ → 50฿/);
});

test("โหมดช่วยแก้: แก้เฉพาะตัวเลือก = หมวดตัวเลือก", () => {
  const before = { name: "ข้าวมันไก่", price: 4500, description: "", available: 1, options: "[]", image_key: null, deleted_at: null };
  const opts = JSON.stringify([
    {
      id: "g",
      name: "ขนาด",
      min: 1,
      max: 1,
      choices: [
        { id: "a", name: "ธรรมดา", price: 0 },
        { id: "b", name: "พิเศษ", price: 1000 },
      ],
    },
  ]);
  const r = describeEdit("PATCH", "/menu/items/x", before, { ...before, options: opts }, {});
  assert.equal(r.area, "options");
  assert.match(r.summary, /พิเศษ \+10฿/);
});

test("โหมดช่วยแก้: เวลาเปิด-ปิด แสดงเวลาเดิมและใหม่", () => {
  const h = (open: number) => JSON.stringify({ auto: true, days: [[], [[open, 1200]], [], [], [], [], []] });
  const base = { description: "", lat: 1, lng: 1, delivery_config: "{}", image_key: null };
  const r = describeEdit("PATCH", "/", { ...base, hours: h(600) }, { ...base, hours: h(570) }, { hours: {} });
  assert.equal(r.area, "hours");
  assert.match(r.summary, /จ\. 10:00–20:00 → จ\. 09:30–20:00/);
});

test("บันทึกการกระทำ: แยกประเภทจาก path", () => {
  assert.equal(auditKind("POST", "/api/admin/shops/s1/decision")?.kind, "shop_approve");
  assert.equal(auditKind("GET", "/api/admin/disputes/d1/slip")?.kind, "dispute_slip");
  assert.equal(auditKind("GET", "/api/admin/stats"), null);
  assert.equal(auditKind("GET", "/api/admin/orders/by-code/UDKCV")?.kind, "order_lookup");
  assert.equal(auditKind("GET", "/api/admin/todo"), null);
  assert.equal(auditKind("PUT", "/api/admin/alerts"), null);
  assert.equal(auditKind("PUT", "/api/admin/settings")?.kind, "tokens");
  assert.deepEqual(auditKind("POST", "/api/admin/support/s9/grant-request"), { kind: "support", target_type: "shop", target_id: "s9" });
});
