import { test } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import { CONTACT_KEEP_DAYS, clearOrderContactStatement } from "../../worker/services/cleanup.ts";

test("ล้างเบอร์ พิกัด และโน้ตส่ง ของออเดอร์ที่ไม่ขยับเกิน 7 วัน · ออเดอร์ใหม่ยังอยู่ครบ", async () => {
  const { d1, raw } = makeD1();
  const t = 2_000_000_000;
  raw.prepare("INSERT INTO users (id, email, created_at) VALUES ('u1', 'a@example.com', 0)").run();
  raw
    .prepare("INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES ('s1', 'u1', 'ร้าน', 'x', 'x', 'approved', 0)")
    .run();
  const add = (id: string, status: string, updated: number) =>
    raw
      .prepare(
        `INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, total, phone, delivery_lat, delivery_lng, delivery_note, distance_m, qr_payload, qr_expires_at, created_at, updated_at)
         VALUES (?, ?, 's1', 'u1', 'delivery', ?, 100, 100, '0812345678', 13.8, 100.5, 'หอ 3 ห้อง 201', 450, '', 0, ?, ?)`
      )
      .run(id, id, status, updated, updated);
  add("old-done", "completed", t - (CONTACT_KEEP_DAYS + 1) * 86400);
  add("old-stuck", "delivered", t - (CONTACT_KEEP_DAYS + 1) * 86400);
  add("recent", "completed", t - 2 * 86400);

  const r = await clearOrderContactStatement({ DB: d1 }, t).run();
  assert.equal(r.meta.changes, 2);

  const row = (id: string) =>
    raw.prepare("SELECT phone, delivery_lat, delivery_lng, delivery_note, distance_m FROM orders WHERE id = ?").get(id) as Record<string, unknown>;
  assert.deepEqual({ ...row("old-done") }, { phone: null, delivery_lat: null, delivery_lng: null, delivery_note: null, distance_m: 450 });
  assert.equal(row("old-stuck").phone, null);
  assert.equal(row("recent").phone, "0812345678");
  assert.equal(row("recent").delivery_note, "หอ 3 ห้อง 201");

  // รอบถัดไปไม่มีอะไรให้ล้างซ้ำ
  assert.equal((await clearOrderContactStatement({ DB: d1 }, t).run()).meta.changes, 0);
});
