/**
 * ตัวช่วยเทสต์ API ทั้งเส้น (ผ่าน worker.fetch จริง): ฐานข้อมูล ที่เก็บรูป และคนทุกบทบาทพร้อมใช้
 *
 *   const a = await makeApp();
 *   const id = a.order({ status: "preparing" });
 *   assert.equal((await a.call("other", "POST", `/orders/${id}/cancel`)).status, 404);
 *
 * ร้าน s1 เป็นของ owner (มี front และ rider เป็นพนักงาน) · ร้าน s2 เป็นของ owner2 (มี front2) · guest = ไม่ได้เข้าสู่ระบบ
 */
import assert from "node:assert/strict";
import { makeD1 } from "./d1.ts";
import { fakeSlipReader } from "./slip-reader.ts";
import worker from "../../../worker/index.ts";
import { crc16, tlv } from "../../../worker/lib/emv.ts";
import { bkkDate } from "../../../shared/slip.ts";

export const ORIGIN = "https://kin-taew-nee.kintaewnee.workers.dev";
export type Who = "customer" | "other" | "owner" | "front" | "rider" | "owner2" | "front2" | "admin" | "guest";
type Json = Record<string, any>;
type Row = Record<string, any>;

const EMAILS: Record<Exclude<Who, "guest">, string> = {
  customer: "customer@example.com",
  other: "other@example.com",
  owner: "owner@example.com",
  front: "front@example.com",
  rider: "rider@example.com",
  owner2: "owner2@example.com",
  front2: "front2@example.com",
  admin: "admin@example.com",
};

/** รูป PNG ปลอม (หัวไฟล์ถูก เนื้อในไม่ซ้ำกันทุกครั้ง) */
let shot = 0;
export const png = (name = "a.png") =>
  new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0, ++shot >> 8, shot & 255])], name, { type: "image/png" });
export function imageForm(file: File = png()) {
  const f = new FormData();
  f.append("file", file);
  return f;
}
/** ข้อความ QR บนสลิป เลขอ้างอิงสมมติแบบ SCB (วันที่นำหน้า) */
export function slipQr(tail: string, at = Math.floor(Date.now() / 1000)) {
  const ref = bkkDate(at).replace(/-/g, "") + tail.padEnd(17, "x").slice(0, 17);
  const body = tlv("00", tlv("00", "000001") + tlv("01", "014") + tlv("02", ref)) + tlv("51", "TH") + "9104";
  return body + crc16(body);
}
export function slipForm(qr: string) {
  const f = imageForm(png("slip.png"));
  f.append("qr", qr);
  return f;
}

let appN = 0;
export async function makeApp(over: Row = {}) {
  const { d1, raw } = makeD1();
  const ip = `10.77.${++appN >> 8}.${appN & 255}`;
  const files = new Map<string, ArrayBuffer>();
  const pending: Promise<unknown>[] = [];
  const failed: unknown[] = [];
  const ctx = {
    waitUntil: (p: Promise<unknown>) => void pending.push(p.catch((e) => failed.push(e))),
    passThroughOnException() {},
    props: {},
  } as unknown as ExecutionContext;
  const env: Row = {
    DB: d1,
    APP_URL: ORIGIN,
    ADMIN_EMAILS: EMAILS.admin,
    DEV_LOGIN: "true",
    QR_TTL_MIN: "15",
    ROAD_FACTOR: "1.3",
    ASSETS: { fetch: async () => new Response("asset") },
    SLIPS: {
      put: async (k: string, v: ArrayBuffer) => void files.set(k, v),
      get: async (k: string) =>
        files.has(k) ? { body: files.get(k), arrayBuffer: async () => files.get(k), httpMetadata: { contentType: "image/png" } } : null,
      delete: async (k: string | string[]) => void [k].flat().forEach((x) => files.delete(x)),
    },
    SLIP_QR: fakeSlipReader(() => null),
    ...over,
  };
  const token: Partial<Record<Who, string>> = {};
  const id = {} as Record<Exclude<Who, "guest">, string>;

  /** เรียก API เป็นคนนั้น แล้วรองานเบื้องหลังให้จบ (แจ้งเตือน ฯลฯ) · body เป็น object = JSON */
  async function call(who: Who, method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; json: Json }> {
    const form = body instanceof FormData;
    const h: Record<string, string> = { "CF-Connecting-IP": ip, "X-Client": "app", ...headers };
    if (token[who]) h.Authorization = `Bearer ${token[who]}`;
    if (!form) h["Content-Type"] = "application/json";
    const req = new Request(`${ORIGIN}/api${path}`, { method, headers: h, body: form ? body : body === undefined ? undefined : JSON.stringify(body) });
    const res = await worker.fetch(req as never, env as never, ctx);
    const json = (await res.json().catch(() => ({}))) as Json;
    while (pending.length) await Promise.all(pending.splice(0));
    if (failed.length) throw failed.splice(0)[0];
    assert.notEqual(res.status, 500, `${method} ${path} พัง: ${JSON.stringify(json)}`);
    return { status: res.status, json };
  }
  /** เรียกแล้วต้องได้รหัสนี้ คืนคำตอบ */
  async function expect(status: number, who: Who, method: string, path: string, body?: unknown) {
    const r = await call(who, method, path, body);
    assert.equal(r.status, status, `${who} ${method} ${path} ได้ ${r.status} ${JSON.stringify(r.json)}`);
    return r.json;
  }
  /** ทุกคนในรายการต้องถูกปฏิเสธด้วยรหัสนี้ */
  async function refuse(status: number, whos: Who[], method: string, path: string, body?: unknown) {
    for (const w of whos) await expect(status, w, method, path, body instanceof FormData ? imageForm() : body);
  }
  async function login(who: Exclude<Who, "guest">) {
    const r = await call("guest", "POST", "/auth/dev", { email: EMAILS[who], name: `คุณ${who}`, device_name: "test", platform: "ios" });
    token[who] = r.json.access_token as string;
    id[who] = one("SELECT id FROM users WHERE email = ?", EMAILS[who]).id;
  }

  const run = (sql: string, ...args: unknown[]) => raw.prepare(sql).run(...(args as never[]));
  const one = (sql: string, ...args: unknown[]) => raw.prepare(sql).get(...(args as never[])) as Row;
  const all = (sql: string, ...args: unknown[]) =>
    raw
      .prepare(sql)
      .all(...(args as never[]))
      .map((r) => ({ ...r })) as Row[];
  /** เพิ่มแถว: ใส่เฉพาะช่องที่เกี่ยวกับเทสต์ */
  const insert = (table: string, row: Row) => {
    const k = Object.keys(row);
    run(`INSERT INTO ${table} (${k.join(", ")}) VALUES (${k.map(() => "?").join(", ")})`, ...Object.values(row));
    return row.id as string;
  };

  const setting = (key: string, value: string | number) =>
    run("INSERT INTO platform_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", key, String(value));

  const t = Math.floor(Date.now() / 1000);
  for (const w of Object.keys(EMAILS) as Exclude<Who, "guest">[]) await login(w);
  const shop = (sid: string, owner: string, name: string) =>
    insert("shops", {
      id: sid,
      owner_id: owner,
      name,
      phone: "0811111111",
      promptpay_id: "0800000000",
      promptpay_name: "ทดสอบ",
      status: "approved",
      is_open: 1,
      created_at: t - 40 * 86400,
      approved_at: t - 40 * 86400,
      token_balance: 500,
    });
  shop("s1", id.owner, "ร้านหนึ่ง");
  shop("s2", id.owner2, "ร้านสอง");
  const staff = (sid: string, user: string, role: string) => insert("shop_staff", { id: `st-${user}`, shop_id: sid, user_id: user, role, created_at: t });
  staff("s1", id.front, "front");
  staff("s1", id.rider, "delivery");
  staff("s2", id.front2, "front");
  for (const [mid, sid, name, price] of [
    ["m1", "s1", "ข้าวมันไก่", 5000],
    ["m2", "s1", "ข้าวหมูแดง", 5000],
    ["m3", "s1", "ข้าวขาหมู", 6000],
    ["x1", "s2", "ก๋วยเตี๋ยว", 5000],
  ] as const)
    insert("menu_items", { id: mid, shop_id: sid, name, price });

  let orderN = 0;
  /** ออเดอร์ของ customer ที่ร้าน s1 (ข้าวมันไก่ 1 จาน 50 บาท) */
  function order(o: Row = {}) {
    const oid = (o.id as string) ?? `o${++orderN}`;
    insert("orders", {
      id: oid,
      code: oid.toUpperCase(),
      shop_id: "s1",
      customer_id: id.customer,
      method: "pickup",
      status: "preparing",
      subtotal: 5000,
      total: 5000,
      qr_payload: "x",
      qr_expires_at: t + 900,
      created_at: t - 60,
      updated_at: t - 60,
      ...o,
    });
    insert("order_items", { id: `${oid}-i`, order_id: oid, menu_item_id: "m1", name: "ข้าวมันไก่", price: 5000, qty: 1 });
    return oid;
  }
  const balance = (sid = "s1") => one("SELECT token_balance AS n FROM shops WHERE id = ?", sid).n as number;
  const ledger = (sid = "s1") => all("SELECT delta, kind, ref FROM token_ledger WHERE shop_id = ? ORDER BY created_at, rowid", sid);
  const notes = (who: Exclude<Who, "guest">, kind?: string) =>
    all("SELECT kind, title, body, url FROM notifications WHERE user_id = ? ORDER BY created_at, rowid", id[who]).filter((n) => !kind || n.kind === kind);

  return { env, files, t, id, token, call, expect, refuse, login, run, one, all, insert, setting, order, balance, ledger, notes };
}
export type App = Awaited<ReturnType<typeof makeApp>>;
