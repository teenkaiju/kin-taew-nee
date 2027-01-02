/** รูปในแชท: รูปเล็ก + ขนาด เก็บและลบคู่กับรูปเต็ม · แอปรุ่นเก่าไม่ส่งรูปเล็กก็ใช้ได้ · รวมแถวรูปที่ส่งมาด้วยกัน */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { sessionHash } from "../../worker/services/auth.ts";
import { fitBox, photoRun } from "../../src/lib/photo-groups.ts";

const SHOP = "https://kin-taew-nee-shop.kintaewnee.workers.dev";
const CUS = "https://kin-taew-nee.kintaewnee.workers.dev";
const site: Record<string, string> = { own: SHOP, cus: CUS, other: CUS };
const jobs: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => jobs.push(p), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
let raw: ReturnType<typeof makeD1>["raw"];
let env: Record<string, unknown>;
let files: Map<string, { data: ArrayBuffer; type: string }>;
const t = Math.floor(Date.now() / 1000);
const webp = (n: number) => new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80, n]);

beforeEach(async () => {
  const db = makeD1();
  raw = db.raw;
  files = new Map();
  const SLIPS = {
    put: async (k: string, data: ArrayBuffer, o: { httpMetadata: { contentType: string } }) => void files.set(k, { data, type: o.httpMetadata.contentType }),
    get: async (k: string) => {
      const f = files.get(k);
      return f ? { arrayBuffer: async () => f.data, httpMetadata: { contentType: f.type } } : null;
    },
    delete: async (k: string | string[]) => [k].flat().forEach((x) => files.delete(x)),
  };
  env = { DB: db.d1, SLIPS, APP_URL: CUS, ADMIN_EMAILS: "", DEV_LOGIN: "false", DATA_KEY: Buffer.alloc(32, 7).toString("base64") };
  for (const u of Object.keys(site)) {
    raw.prepare("INSERT INTO users (id, email, name, role, created_at) VALUES (?, ?, ?, 'customer', ?)").run(u, `${u}@x.co`, u, t);
    raw.prepare("INSERT INTO sessions (id, user_id, expires_at, via) VALUES (?, ?, ?, 'google')").run(await sessionHash(`t-${u}`), u, t + 80 * 86400);
  }
  raw.prepare("INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES ('s','own','s','x','x','approved',?)").run(t);
  raw
    .prepare(
      `INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, delivery_fee, total, qr_payload, qr_expires_at, created_at, updated_at, paid_at)
       VALUES ('o', 'A1', 's', 'cus', 'pickup', 'preparing', 10500, 0, 10500, 'x', ?, ?, ?, ?)`
    )
    .run(t, t - 600, t - 600, t - 600);
});

async function call(who: string, path: string, form?: FormData) {
  const res = await worker.fetch(
    new Request(`${site[who]}/api${path}`, { method: form ? "POST" : "GET", body: form, headers: { Cookie: `ktn_sid=t-${who}`, Origin: site[who] } }) as never,
    env as never,
    ctx
  );
  await Promise.all(jobs.splice(0));
  return res;
}
function photo(withThumb: boolean, extra: Record<string, string> = {}) {
  const f = new FormData();
  f.append("file", new File([webp(1)], "a.webp", { type: "image/webp" }));
  if (withThumb) f.append("thumb", new File([webp(2)], "a-sm.webp", { type: "image/webp" }));
  for (const [k, v] of Object.entries(extra)) f.append(k, v);
  return f;
}
const last = async (path: string) => new Uint8Array(await (await call("cus", path)).arrayBuffer()).at(-1);

test("ห้องออเดอร์: ?s=1 ได้รูปเล็ก ไม่ใส่ได้รูปเต็ม · ขนาดไปกับข้อความ · คนอื่นเปิดไม่ได้", async () => {
  const { id } = (await (await call("own", "/orders/o/messages/photo", photo(true, { w: "1280", h: "591" }))).json()) as { id: string };
  assert.equal(await last(`/orders/o/messages/${id}/photo`), 1);
  assert.equal(await last(`/orders/o/messages/${id}/photo?s=1`), 2);
  const m = ((await (await call("cus", "/orders/o/messages")).json()) as any).messages.find((x: any) => x.id === id);
  assert.deepEqual([m.meta.w, m.meta.h], [1280, 591]);
  assert.equal((await call("other", `/orders/o/messages/${id}/photo?s=1`)).status, 404);
});

test("แอปรุ่นเก่าไม่ส่งรูปเล็ก: ?s=1 ได้รูปเต็มแทน · ขนาดมั่วไม่เก็บ", async () => {
  const { id } = (await (await call("cus", "/orders/o/messages/photo", photo(false, { w: "-1", h: "x" }))).json()) as { id: string };
  assert.equal(await last(`/orders/o/messages/${id}/photo?s=1`), 1);
  const m = ((await (await call("cus", "/orders/o/messages")).json()) as any).messages.find((x: any) => x.id === id);
  assert.equal(m.meta.w, undefined);
});

test("ห้องแอดมินของร้าน: เก็บคู่กัน", async () => {
  const { id } = (await (await call("own", "/shop/support/photo", photo(true))).json()) as { id: string };
  assert.equal([...files.keys()].filter((k) => k.startsWith(`support/s/${id}`)).length, 2);
  assert.equal(new Uint8Array(await (await call("own", `/shop/support/photos/${id}?s=1`)).arrayBuffer()).at(-1), 2);
});

test("รวมแถว: คนเดียวกัน ห่างไม่เกิน 1 นาที · ข้อความหรือคนอื่นคั่น = แถวใหม่", () => {
  const p = (at: number, mine = true, kind = "image") => ({ created_at: 1_000_000 + at, mine, kind });
  const list = [p(0), p(20), p(75), p(200), p(210, false), p(220, false, "text")];
  assert.deepEqual(
    list.map((_, i) => photoRun(list, i)),
    [3, 2, 1, 1, 1, 0]
  );
  assert.equal(photoRun([p(0), undefined, p(1)], 0), 1);
});

test("รูปเดียวย่อโดยไม่ตัดและไม่ขยาย", () => {
  assert.deepEqual(fitBox(1280, 591), { w: 180, h: 83 });
  assert.deepEqual(fitBox(900, 1600), { w: 90, h: 160 });
  assert.deepEqual(fitBox(100, 80), { w: 100, h: 80 });
});
