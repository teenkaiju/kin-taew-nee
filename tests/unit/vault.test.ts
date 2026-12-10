import { test } from "node:test";
import assert from "node:assert/strict";
import { blindIndex, isSealed, seal, sealBytes, unseal, unsealBytes } from "../../worker/lib/vault.ts";

const env = { DATA_KEY: Buffer.alloc(32, 7).toString("base64") };

test("เข้ารหัส/ถอดรหัสข้อความ และไม่ซ้ำกันทุกครั้ง", async () => {
  const a = await seal(env, "0812345678");
  const b = await seal(env, "0812345678");
  assert.ok(isSealed(a) && a !== b);
  assert.equal(await unseal(env, a), "0812345678");
  assert.equal(await unseal(env, "plain-legacy"), "plain-legacy"); // ข้อมูลเก่ายังอ่านได้
  assert.equal(await seal(env, null), null);
});

test("ไม่มีกุญแจ = เก็บแบบเดิม แต่ถอดข้อมูลที่เข้ารหัสไม่ได้", async () => {
  assert.equal(await seal({}, "x"), "x");
  await assert.rejects(unseal({}, await seal(env, "x")));
});

test("กุญแจผิดถอดไม่ได้", async () => {
  const other = { DATA_KEY: Buffer.alloc(32, 9).toString("base64") };
  await assert.rejects(unseal(other, await seal(env, "secret")));
});

test("ไฟล์: เข้ารหัสแล้วถอดกลับได้ตรงทุกไบต์", async () => {
  const data = new Uint8Array([1, 2, 3, 250, 0, 9]).buffer;
  const sealed = await sealBytes(env, data);
  assert.notDeepEqual(new Uint8Array(sealed), new Uint8Array(data));
  assert.deepEqual(new Uint8Array(await unsealBytes(env, sealed)), new Uint8Array(data));
});

test("blind index คงที่ต่อค่าเดิม และไม่เปิดเผยค่า", async () => {
  const a = await blindIndex(env, "REF123");
  assert.equal(a, await blindIndex(env, "REF123"));
  assert.notEqual(a, await blindIndex(env, "REF124"));
  assert.ok(a.startsWith("h:") && !a.includes("REF"));
});
