import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { makeD1 } from "./helpers/d1.ts";
import { makeApp } from "./helpers/app.ts";
import { photoBackup, runPhotoBackup, type PhotoBackup } from "../../worker/services/photo-backup.ts";
import { deleteImage, deletePrefix, deleteSlip } from "../../worker/services/storage.ts";
import type { Env } from "../../worker/types.ts";

/** R2 ปลอมที่เรียงชื่อ แบ่งหน้า และให้ etag จากเนื้อไฟล์เหมือนของจริง */
function r2(page = 1000) {
  const store = new Map<string, Uint8Array>();
  const bucket = {
    store,
    add: (key: string, text = key) => void store.set(key, new TextEncoder().encode(text)),
    async put(key: string, data: ArrayBuffer) {
      store.set(key, new Uint8Array(data));
    },
    async get(key: string) {
      const v = store.get(key);
      return v ? { size: v.length, httpMetadata: {}, arrayBuffer: async () => v.slice().buffer } : null;
    },
    head: async (key: string) => (store.has(key) ? {} : null),
    async delete(keys: string | string[]) {
      for (const k of [keys].flat()) store.delete(k);
    },
    async list({ prefix = "", limit = 1000, startAfter, cursor }: { prefix?: string; limit?: number; startAfter?: string; cursor?: string }) {
      const from = cursor ?? startAfter ?? "";
      const all = [...store.keys()].filter((k) => k.startsWith(prefix) && k > from).sort();
      const cut = all.slice(0, Math.min(limit, page));
      const objects = cut.map((key) => ({ key, size: store.get(key)!.length, etag: createHash("md5").update(store.get(key)!).digest("hex") }));
      return cut.length < all.length ? { objects, truncated: true, cursor: cut.at(-1) } : { objects, truncated: false };
    },
  };
  return bucket;
}
// 12 ธ.ค. 04:00 เวลาไทย
const T = Date.parse("2026-12-11T21:00:00Z") / 1000;
const DAY = 86400;

function setup(page?: number) {
  const { d1, raw } = makeD1();
  raw.prepare("INSERT INTO users (id, email, role, created_at) VALUES ('adm', 'adm@example.com', 'admin', 1)").run();
  const [photos, copies] = [r2(page), r2(page)];
  const env = { DB: d1, SLIPS: photos, BACKUPS: copies } as unknown as Env;
  const night = async (t: number) => {
    let s: PhotoBackup | null = null;
    for (let i = 0; i < 40; i++) {
      s = (await runPhotoBackup(env, t + i * 300)) ?? s;
      if (s?.done_at) return s;
    }
    throw new Error(`ไม่เสร็จ ${JSON.stringify(s)}`);
  };
  const alerts = () => (raw.prepare("SELECT title FROM notifications ORDER BY title").all() as { title: string }[]).map((x) => x.title);
  const same = () =>
    assert.deepEqual([...copies.store.keys()].filter((k) => k.startsWith("photos/")).sort(), [...photos.store.keys()].map((k) => `photos/${k}`).sort());
  return { env, photos, copies, night, alerts, same };
}

test("สำเนาครบทุกรูปหลังตี 3 คืนถัดไปคัดลอกเฉพาะรูปใหม่และรูปที่เปลี่ยน", async () => {
  const { env, photos, copies, night, alerts, same } = setup(7);
  for (let i = 0; i < 95; i++) photos.add(`${["images/menu", "slips", "chat/o1"][i % 3]}/${String(i).padStart(3, "0")}`);
  copies.add("2026-12-12/manifest.json");
  assert.equal(await runPhotoBackup(env, T - 2 * 3600), null);
  const a = await night(T);
  assert.deepEqual([a.total, a.copied, a.missing], [95, 95, 0]);
  same();
  assert.equal(await runPhotoBackup(env, T + 4 * 3600), null);

  photos.add("slips/001", "เข้ารหัสใหม่");
  photos.add("slips/new");
  const b = await night(T + DAY);
  assert.deepEqual([b.total, b.copied], [96, 2]);
  assert.deepEqual(copies.store.get("photos/slips/001"), photos.store.get("slips/001"));
  same();
  assert.ok(copies.store.has("2026-12-12/manifest.json"));
  assert.deepEqual(alerts(), []);
});

test("รูปที่ระบบลบ สำเนาหายพร้อมกัน ไม่นับเป็นรูปหาย", async () => {
  const { env, photos, copies, night, alerts, same } = setup();
  for (const k of ["images/menu/a.webp", "images/menu/a-sm.webp", "slips/1", "slips/2", "chat/o1/x", "chat/o1/y", "chat/o2/z"]) photos.add(k);
  await night(T);
  await deleteImage(env, "images/menu/a.webp");
  await deleteSlip(env, "slips/1");
  await deletePrefix(env, "chat/o1/");
  assert.deepEqual([...photos.store.keys()].sort(), ["chat/o2/z", "slips/2"]);
  same();
  assert.equal((await night(T + DAY)).missing, 0);
  assert.deepEqual(alerts(), []);

  copies.delete = async () => {
    throw new Error("R2 down");
  };
  await assert.rejects(deleteSlip(env, "slips/2"));
  assert.ok(photos.store.has("slips/2"), "ลบสำเนาไม่ได้ ต้นฉบับต้องยังอยู่ให้ลบซ้ำ");
});

test("ลูกค้าลบรูประหว่างคัดลอก: สำเนาไม่ค้าง", async () => {
  const { env, photos, copies, night } = setup();
  photos.add("slips/1");
  const get = photos.get;
  photos.get = async (k) => {
    const v = await get(k);
    photos.store.delete(k);
    return v;
  };
  await night(T);
  assert.deepEqual([...copies.store.keys()], []);
});

test("รูปหายโดยไม่ได้ลบ: แจ้งแอดมิน กดกู้แล้วได้คืนครบ ไม่ทับรูปที่เปลี่ยนแล้ว", async () => {
  const a = await makeApp({ SLIPS: r2(), BACKUPS: r2() });
  const { SLIPS: photos, BACKUPS: copies } = a.env as unknown as { SLIPS: ReturnType<typeof r2>; BACKUPS: ReturnType<typeof r2> };
  const env = a.env as unknown as Env;
  const night = async (t: number) => {
    for (let i = 0; i < 10; i++) {
      const s = await runPhotoBackup(env, t + i * 300);
      if (s?.done_at) return s;
    }
    throw new Error("ไม่เสร็จ");
  };
  for (const k of ["images/a", "slips/1", "slips/2"]) photos.add(k);
  await night(T);
  await a.refuse(403, ["customer", "owner"], "POST", "/admin/backups/photos/restore");
  await a.expect(409, "admin", "POST", "/admin/backups/photos/restore");

  photos.store.delete("slips/1");
  photos.store.delete("images/a");
  photos.add("slips/2", "ใหม่");
  assert.equal((await night(T + DAY)).missing, 2);
  assert.equal(a.one("SELECT COUNT(*) AS n FROM notifications WHERE title = 'มีรูปหายจากที่เก็บ'").n, 1);
  assert.equal((await a.expect(200, "admin", "GET", "/admin/backups")).photos.missing, 2);

  await a.expect(200, "admin", "POST", "/admin/backups/photos/restore");
  assert.equal((await photoBackup(env))!.restore, true);
  const s = await night(T + 2 * DAY);
  assert.deepEqual([s.restored, s.missing, s.total], [2, 0, 1]);
  assert.equal(new TextDecoder().decode(photos.store.get("slips/1")), "slips/1");
  assert.equal(new TextDecoder().decode(photos.store.get("slips/2")), "ใหม่");
  assert.ok(copies.store.has("photos/slips/1"));
});

test("ที่เก็บล้ม: จดสาเหตุ เตือนครั้งเดียวตอนเช้า แล้วทำต่อจนครบเมื่อกลับมา", async () => {
  const { env, photos, copies, night, alerts, same } = setup();
  photos.add("slips/1");
  const put = copies.put;
  copies.put = async () => {
    throw new Error("R2 down");
  };
  for (let i = 0; i < 60; i++) assert.equal((await runPhotoBackup(env, T + i * 300))!.error, "R2 down");
  assert.deepEqual(alerts(), []);
  for (let i = 60; i < 64; i++) await runPhotoBackup(env, T + i * 300);
  assert.deepEqual(alerts(), ["สำเนารูปไม่สำเร็จ"]);
  copies.put = put;
  assert.equal((await night(T + 64 * 300)).error, null);
  same();
});
