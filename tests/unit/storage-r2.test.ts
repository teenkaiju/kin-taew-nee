import { test } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import { deleteImage, deletePrefix, getSlip, isImageBytes, moveBlobsToR2, putSlip, thumbKeyFor, thumbKeys } from "../../worker/services/storage.ts";
import { Hono } from "hono";
import customerRoutes from "../../worker/routes/customer.ts";
import { sealBytes } from "../../worker/lib/vault.ts";
import { deleteOldFiles } from "../../worker/services/cleanup.ts";
import type { Env } from "../../worker/types.ts";

/** R2 ปลอมในหน่วยความจำ (เฉพาะคำสั่งที่โค้ดใช้) */
function fakeR2() {
  const store = new Map<string, { data: ArrayBuffer; contentType?: string }>();
  const r2 = {
    store,
    async put(key: string, data: ArrayBuffer, o?: { httpMetadata?: { contentType?: string } }) {
      store.set(key, { data, contentType: o?.httpMetadata?.contentType });
    },
    async get(key: string) {
      const v = store.get(key);
      if (!v) return null;
      return { body: v.data, arrayBuffer: async () => v.data, httpMetadata: { contentType: v.contentType } };
    },
    async head(key: string) {
      return store.has(key) ? {} : null;
    },
    async delete(keys: string | string[]) {
      for (const k of Array.isArray(keys) ? keys : [keys]) store.delete(k);
    },
    async list({ prefix }: { prefix: string }) {
      return { objects: [...store.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })), truncated: false };
    },
  };
  return r2;
}

const DATA_KEY = Buffer.alloc(32, 7).toString("base64");
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]).buffer;

test("ตรวจไบต์แรกของรูป: ชนิดต้องตรงกับไฟล์จริง", () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).buffer;
  const webp = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ").buffer;
  assert.ok(isImageBytes(jpeg, "image/jpeg"));
  assert.ok(isImageBytes(png, "image/png"));
  assert.ok(isImageBytes(webp, "image/webp"));
  assert.ok(!isImageBytes(png, "image/jpeg"));
  assert.ok(!isImageBytes(new TextEncoder().encode("<svg>").buffer, "image/png"));
});

test("ย้ายไฟล์จาก D1 ไป R2: สลิปยังเข้ารหัส อ่านกลับได้ แถวใน D1 หาย", async () => {
  const { d1, raw } = makeD1();
  // ไฟล์ที่เก็บใน D1 ก่อนเปิด R2 (สลิปเข้ารหัส รูปสาธารณะไม่เข้ารหัส)
  const add = (key: string, data: ArrayBuffer) =>
    raw.prepare("INSERT INTO slip_blobs (key, content_type, data, created_at) VALUES (?, 'image/jpeg', ?, 0)").run(key, new Uint8Array(data));
  add("slips/o1/a.jpg", await sealBytes({ DATA_KEY }, jpeg));
  add("images/menu/s1/b.jpg", jpeg);
  const r2 = fakeR2();
  const env = { DB: d1, DATA_KEY, SLIPS: r2 } as unknown as Env;
  assert.deepEqual(await moveBlobsToR2(env), { moved: 2, left: 0 });
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM slip_blobs").get() as { n: number }).n, 0);
  assert.notDeepEqual(new Uint8Array(r2.store.get("slips/o1/a.jpg")!.data), new Uint8Array(jpeg)); // สลิปยังเข้ารหัส
  assert.deepEqual(new Uint8Array(r2.store.get("images/menu/s1/b.jpg")!.data), new Uint8Array(jpeg)); // รูปสาธารณะไม่เข้ารหัส
  const got = await getSlip(env, "slips/o1/a.jpg");
  assert.deepEqual(new Uint8Array(got!.body as ArrayBuffer), new Uint8Array(jpeg));
});

test("ลบสลิปที่เก็บครบ 30 วัน เว้นเรื่องที่ยังเปิด และเก็บข้อมูลกันสลิปซ้ำไว้", async () => {
  const { d1, raw } = makeD1();
  const r2 = fakeR2();
  const env = { DB: d1, SLIPS: r2 } as unknown as Env;
  const t = 2_000_000_000;
  const old = t - 31 * 86400;
  raw.prepare("INSERT INTO users (id, email, created_at) VALUES ('u1', 'a@example.com', 0)").run();
  raw
    .prepare("INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES ('s1', 'u1', 'ร้าน', 'x', 'x', 'approved', 0)")
    .run();
  const addOrder = (id: string, status: string, uploaded: number) => {
    raw
      .prepare(
        `INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, total, qr_payload, qr_expires_at, slip_key, slip_uploaded_at, created_at, updated_at)
         VALUES (?, ?, 's1', 'u1', 'pickup', ?, 100, 100, 'q', 0, ?, ?, ?, ?)`
      )
      .run(id, id, status, `slips/${id}/x.jpg`, uploaded, uploaded, uploaded);
    r2.store.set(`slips/${id}/x.jpg`, { data: jpeg });
  };
  addOrder("old", "completed", old);
  addOrder("new", "completed", t - 5 * 86400);
  addOrder("busy", "preparing", old);
  addOrder("disp", "completed", old);
  raw
    .prepare(
      "INSERT INTO disputes (id, kind, order_id, shop_id, customer_id, status, created_at) VALUES ('d1', 'payment_not_received', 'disp', 's1', 'u1', 'open', ?)"
    )
    .run(t);
  raw.prepare("INSERT INTO slip_refs (trans_ref, order_id, image_hash, created_at) VALUES ('r1', 'old', 'h', ?)").run(old);

  const out = await deleteOldFiles(env, t);
  assert.equal(out.orders, 1);
  assert.deepEqual([...r2.store.keys()].sort(), ["slips/busy/x.jpg", "slips/disp/x.jpg", "slips/new/x.jpg"]);
  const keys = raw.prepare("SELECT id, slip_key FROM orders ORDER BY id").all() as { id: string; slip_key: string | null }[];
  assert.equal(keys.find((k) => k.id === "old")!.slip_key, null);
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM slip_refs").get() as { n: number }).n, 1);
  assert.equal((await deleteOldFiles(env, t)).orders, 0); // รอบถัดไปไม่ลบซ้ำ
});

test("รูปในแชทเก็บแบบเข้ารหัสใน chat/{orderId}/ อ่านกลับได้ และลบทั้งโฟลเดอร์พร้อมแชท", async () => {
  const { d1 } = makeD1();
  const r2 = fakeR2();
  const env = { DB: d1, DATA_KEY, SLIPS: r2 } as unknown as Env;
  const webp = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 data").buffer;
  await putSlip(env, "chat/o1/m1.webp", webp, "image/webp");
  await putSlip(env, "chat/o1/m2.webp", webp, "image/webp");
  await putSlip(env, "chat/o2/m3.webp", webp, "image/webp");
  assert.notDeepEqual(new Uint8Array(r2.store.get("chat/o1/m1.webp")!.data), new Uint8Array(webp)); // เข้ารหัสแล้ว
  const got = await getSlip(env, "chat/o1/m1.webp");
  assert.equal(got!.contentType, "image/webp");
  assert.deepEqual(new Uint8Array(got!.body as ArrayBuffer), new Uint8Array(webp));
  await deletePrefix(env, "chat/o1/");
  assert.deepEqual([...r2.store.keys()], ["chat/o2/m3.webp"]);
});

test("รูปเล็ก: ชื่อไฟล์ตามรูปเต็ม · ลบรูปเต็มแล้วรูปเล็กหายด้วย", async () => {
  assert.deepEqual(thumbKeys("images/menu/s1/abc.webp"), ["images/menu/s1/abc-sm.webp", "images/menu/s1/abc-sm.jpeg"]);
  assert.equal(thumbKeyFor("images/shop/s1/abc.jpeg", "image/webp"), "images/shop/s1/abc-sm.webp");
  assert.equal(thumbKeyFor("images/shop/s1/abc.png", "image/jpeg"), "images/shop/s1/abc-sm.jpeg");
  const { d1 } = makeD1();
  const r2 = fakeR2();
  const env = { DB: d1, DATA_KEY, SLIPS: r2 } as unknown as Env;
  await putSlip(env, "images/menu/s1/abc.webp", jpeg, "image/webp");
  await putSlip(env, "images/menu/s1/abc-sm.webp", jpeg, "image/webp");
  await putSlip(env, "images/menu/s1/other.webp", jpeg, "image/webp");
  await deleteImage(env, "images/menu/s1/abc.webp");
  assert.deepEqual([...r2.store.keys()], ["images/menu/s1/other.webp"]);
});

test("ขอรูปเล็ก (?s=sm): มีรูปเล็กใช้รูปเล็ก · รูปเก่าไม่มีรูปเล็กใช้รูปเต็มแบบแคชสั้น", async () => {
  const { d1 } = makeD1();
  const r2 = fakeR2();
  const env = { DB: d1, DATA_KEY, SLIPS: r2 } as unknown as Env;
  const small = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 9]).buffer;
  await putSlip(env, "images/shop/s1/new.webp", jpeg, "image/webp");
  await putSlip(env, "images/shop/s1/new-sm.jpeg", small, "image/jpeg");
  await putSlip(env, "images/shop/s1/old.webp", jpeg, "image/webp");
  const app = new Hono().basePath("/api").route("/", customerRoutes);
  const get = (p: string) => app.request(p, {}, env);

  const a = await get("/api/img/images/shop/s1/new.webp?s=sm");
  assert.equal(a.status, 200);
  assert.equal(a.headers.get("Content-Type"), "image/jpeg");
  assert.equal((await a.arrayBuffer()).byteLength, small.byteLength);
  assert.match(a.headers.get("Cache-Control")!, /immutable/);

  const b = await get("/api/img/images/shop/s1/old.webp?s=sm");
  assert.equal(b.status, 200);
  assert.equal((await b.arrayBuffer()).byteLength, jpeg.byteLength);
  assert.equal(b.headers.get("Cache-Control"), "public, max-age=86400");

  const c = await get("/api/img/images/shop/s1/new.webp");
  assert.equal((await c.arrayBuffer()).byteLength, jpeg.byteLength);
});
