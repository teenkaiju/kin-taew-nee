/** เปลี่ยนกุญแจเข้ารหัส DATA_KEY → DATA_KEY_2 (เจ้าของสั่ง 28 ธ.ค. 2569) */
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import { blindIndex, isOldBytes, seal, sealBytes, unseal, unsealBytes } from "../../worker/lib/vault.ts";
import { rekeyState, runRekey } from "../../worker/services/rekey.ts";
import { claimSlipRef, findSlipOwner, slipRefKeys } from "../../worker/services/slip-refs.ts";
import { encryptLegacy } from "../../worker/services/cleanup.ts";

const K1 = Buffer.alloc(32, 1).toString("base64");
const K2 = Buffer.alloc(32, 2).toString("base64");
const T = 1_800_000_000;
const bytes = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;
const text = (b: ArrayBuffer) => new TextDecoder().decode(b);

async function setup() {
  const { d1, raw } = makeD1();
  const files = new Map<string, { data: ArrayBuffer; etag: string; type: string }>();
  let rev = 0;
  const SLIPS = {
    put: async (k: string, data: ArrayBuffer, o?: any) => {
      if (o?.onlyIf && files.get(k)?.etag !== o.onlyIf.etagMatches) return null;
      files.set(k, { data, etag: `e${++rev}`, type: o?.httpMetadata?.contentType });
      return {};
    },
    get: async (k: string) => {
      const f = files.get(k);
      return f ? { arrayBuffer: async () => f.data, etag: f.etag, httpMetadata: { contentType: f.type } } : null;
    },
    list: async ({ startAfter, limit }: { startAfter?: string; limit: number }) => {
      const keys = [...files.keys()].sort().filter((k) => !startAfter || k > startAfter);
      return { objects: keys.slice(0, limit).map((key) => ({ key })), truncated: keys.length > limit };
    },
  };
  const env: any = { DB: d1, SLIPS, DATA_KEY: K1, APP_URL: "https://x" };
  const run = (sql: string, ...a: unknown[]) => raw.prepare(sql).run(...(a as string[]));
  run("INSERT INTO users (id, email, name, role, created_at) VALUES ('u', 'u@x.co', 'u', 'admin', 1)");
  run(
    "INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES ('s', 'u', 'ร้าน', ?, 'x', 'approved', 1)",
    await seal(env, "0812345678")
  );
  for (let i = 0; i < 250; i++)
    run("INSERT INTO support_messages (id, shop_id, sender, body, created_at) VALUES (?, 's', 'shop', ?, 1)", `m${i}`, await seal(env, `ข้อความ ${i}`));
  run("INSERT INTO notifications (id, user_id, kind, title, body, url, created_at) VALUES ('n', 'u', 'chat', 't', ?, '/', 1)", await seal(env, "ลับ"));
  for (let i = 0; i < 25; i++)
    await SLIPS.put(`slips/${String(i).padStart(2, "0")}`, await sealBytes(env, bytes(`รูป ${i} ยาวพอ`)), { httpMetadata: { contentType: "image/jpeg" } });
  await SLIPS.put("images/shop/a.webp", bytes("KTN1 รูปสาธารณะ ไม่ใช่ไฟล์เข้ารหัส"));
  const all = (sql: string) => raw.prepare(sql).all() as any[];
  return { env, raw, files, all, run };
}
const finish = async (env: any) => {
  for (let i = 0; i < 80; i++) if (((await runRekey(env, T)) as any)?.done_at) return i + 1;
  throw new Error("ไม่จบ");
};

test("ใส่กุญแจใหม่: ของเก่าอ่านได้ ของใหม่ใช้กุญแจใหม่ · กุญแจผิดรูปแบบไม่ทำให้เว็บล้ม", async () => {
  const old = await seal({ DATA_KEY: K1 }, "เก่า");
  const both = { DATA_KEY: K1, DATA_KEY_2: K2 };
  assert.equal(await unseal(both, old), "เก่า");
  const fresh = (await seal(both, "ใหม่"))!;
  assert.match(fresh, /^enc2:/);
  assert.equal(await unseal({ DATA_KEY_2: K2 }, fresh), "ใหม่");
  assert.equal(await unseal({ DATA_KEY: K1, DATA_KEY_2: ` ${K2}\n` }, fresh), "ใหม่");
  assert.equal(text(await unsealBytes(both, await sealBytes(both, bytes("ไฟล์ทดสอบยาว ๆ")))), "ไฟล์ทดสอบยาว ๆ");
  for (const bad of ["abc", "ไม่ใช่กุญแจ", K1]) assert.match((await seal({ DATA_KEY: K1, DATA_KEY_2: bad }, "x"))!, /^enc1:/);
});

test("เปลี่ยนครบทุกตารางและทุกไฟล์ แล้วลบกุญแจเก่าได้ · รูปสาธารณะไม่ถูกแตะ", async () => {
  const { env, files, all } = await setup();
  assert.equal(await runRekey(env, T), null, "ยังไม่ใส่กุญแจใหม่ = ไม่ทำอะไร");
  const pub = files.get("images/shop/a.webp");
  env.DATA_KEY_2 = K2;
  await finish(env);
  const s = (await rekeyState(env))!;
  assert.deepEqual([s.rows, s.files, s.broken], [252, 25, 0]);
  assert.equal(await runRekey(env, T), null, "จบแล้วไม่ทำซ้ำ");
  const only = { ...env, DATA_KEY: undefined };
  assert.equal(await unseal(only, all("SELECT promptpay_id v FROM shops")[0].v), "0812345678");
  assert.equal(await unseal(only, all("SELECT body v FROM support_messages WHERE id = 'm249'")[0].v), "ข้อความ 249");
  assert.equal(await unseal(only, all("SELECT body v FROM notifications WHERE id = 'n'")[0].v), "ลับ");
  assert.equal(all("SELECT id FROM support_messages WHERE body LIKE 'enc1:%'").length, 0);
  assert.ok([...files].every(([k, f]) => k.startsWith("images/") || !isOldBytes(f.data)));
  assert.equal(text(await unsealBytes(only, files.get("slips/24")!.data)), "รูป 24 ยาวพอ");
  assert.equal(files.get("slips/24")!.type, "image/jpeg");
  assert.equal(files.get("images/shop/a.webp"), pub);
  const note = all("SELECT title, body FROM notifications WHERE kind = 'admin_quota' OR title LIKE 'เปลี่ยนกุญแจ%'");
  assert.match(note[0].body, /อย่าลบ DATA_KEY ก่อน 2027-02-1/);
});

test("ข้อมูลที่กุญแจเก่าเปิดไม่ได้: ไม่เขียนทับ และเตือนว่าอย่าลบกุญแจเก่า", async () => {
  const { env, all, run } = await setup();
  const lost = await seal({ DATA_KEY: Buffer.alloc(32, 9).toString("base64") }, "หาย");
  run("UPDATE support_messages SET body = ? WHERE id = 'm0'", lost);
  // ค่าที่ฝังใน JSON ก็ต้องเปลี่ยน · คำว่า enc1: ที่คนพิมพ์เองไม่ใช่ข้อมูลเข้ารหัส
  run("UPDATE support_messages SET body = ? WHERE id = 'm1'", JSON.stringify({ a: await seal(env, "ฝัง"), b: "enc1: พิมพ์เอง" }));
  env.DATA_KEY_2 = K2;
  const quiet = console.error;
  console.error = () => {};
  await finish(env);
  console.error = quiet;
  assert.equal(all("SELECT body v FROM support_messages WHERE id = 'm0'")[0].v, lost);
  assert.equal((await rekeyState(env))!.broken, 1);
  const j = JSON.parse(all("SELECT body v FROM support_messages WHERE id = 'm1'")[0].v);
  assert.deepEqual([await unseal({ DATA_KEY_2: K2 }, j.a), j.b], ["ฝัง", "enc1: พิมพ์เอง"]);
  assert.match(all("SELECT body FROM notifications WHERE title LIKE 'เปลี่ยนกุญแจ%'")[0].body, /อย่าเพิ่งลบ DATA_KEY/);
});

test("สลิปที่เคยใช้ยังใช้ซ้ำไม่ได้ ทั้งก่อน ระหว่าง และหลังลบกุญแจเก่า", async () => {
  const { env } = await setup();
  assert.ok(await claimSlipRef(env, await slipRefKeys(env, "REF1", "hash1"), "topup:t1", 1));
  env.DATA_KEY_2 = K2;
  assert.equal(await findSlipOwner(env, await slipRefKeys(env, "REF1", "อื่น")), "topup:t1");
  await finish(env);
  const only = { ...env, DATA_KEY: undefined };
  assert.equal(await findSlipOwner(only, await slipRefKeys(only, "REF1", "อื่น")), "topup:t1");
  assert.equal(await findSlipOwner(only, await slipRefKeys(only, null, "hash1")), "topup:t1");
  assert.equal(await findSlipOwner(only, await slipRefKeys(only, "REF2", "hash2")), null);
  assert.ok(await claimSlipRef(only, await slipRefKeys(only, "REF2", "hash2"), "o2", 1));
  assert.equal(await findSlipOwner(only, await slipRefKeys(only, "REF2", "x")), "o2");
  // จองพร้อมกันสองรายการ ได้แค่รายการเดียว · รูปเดิมแต่เลขอื่นก็ไม่ได้ · รายการเดิมจองซ้ำได้
  const same = await slipRefKeys(only, "REF3", "hash3");
  const both = await Promise.all(["o3", "o4"].map((o) => claimSlipRef(only, same, o, 1)));
  assert.equal(both.filter(Boolean).length, 1);
  assert.equal(await claimSlipRef(only, same, both[0] ? "o3" : "o4", 2), true);
  assert.equal(await claimSlipRef(only, await slipRefKeys(only, "REF4", "hash3"), "o5", 1), false);
  assert.notEqual(await blindIndex(only, "a"), await blindIndex({ DATA_KEY: K1 }, "a"));
});

test("กุญแจใหม่ผิดรูปแบบ: เตือนแอดมินวันละครั้ง ไม่แตะข้อมูล", async () => {
  const { env, all } = await setup();
  env.DATA_KEY_2 = "สั้นไป";
  assert.deepEqual(await runRekey(env, T), { bad: true });
  await runRekey(env, T);
  assert.equal(all("SELECT id FROM notifications WHERE title = 'กุญแจใหม่ใช้ไม่ได้'").length, 1);
  assert.equal(all("SELECT id FROM support_messages WHERE body LIKE 'enc1:%'").length, 250);
});

test("งานเข้ารหัสย้อนหลังไม่เข้ารหัสซ้ำของที่ใช้กุญแจใหม่แล้ว", async () => {
  const { env, all } = await setup();
  env.DATA_KEY_2 = K2;
  await finish(env);
  const before = all("SELECT body FROM support_messages");
  await encryptLegacy({ ...env, DATA_KEY: undefined });
  assert.deepEqual(all("SELECT body FROM support_messages"), before);
});
