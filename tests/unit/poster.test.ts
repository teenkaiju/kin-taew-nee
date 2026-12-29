import { test } from "node:test";
import assert from "node:assert/strict";
import { wrapWords } from "../../src/lib/poster.ts";
import { problemsOf } from "../../src/features/shop/ready-rules.ts";

/** ทุกตัวอักษรกว้าง 1 */
const wide = (s: string) => Array.from(s).length;

test("โปสเตอร์: ตัดบรรทัดที่เว้นวรรคก่อน ไม่เหลือคำเดียวค้างท้าย", () => {
  assert.deepEqual(wrapWords("สั่งก่อน ไม่ต้องต่อคิว", wide, 40, 2), ["สั่งก่อน ไม่ต้องต่อคิว"]);
  assert.deepEqual(wrapWords("สั่งก่อน ไม่ต้องต่อคิว", wide, 17, 2), ["สั่งก่อน", "ไม่ต้องต่อคิว"]);
  assert.deepEqual(wrapWords("aa bb cc dd", wide, 8, 2), ["aa bb", "cc dd"]);
  assert.equal(wrapWords("aaaa bbbb cccc", wide, 5, 2), null);
  assert.equal(wrapWords("aaaaaaaaaa", wide, 5, 1), null);
});

test("เช็กก่อนเปิดร้าน: นับเฉพาะเรื่องที่ทำให้ออเดอร์เข้าแล้วไม่รู้ และแก้ได้", () => {
  const ok = { sound: true, push: "on", net: 80, screen: true } as const;
  assert.deepEqual(problemsOf(ok), []);
  assert.deepEqual(problemsOf({ ...ok, push: "unsupported", screen: false }), []);
  assert.deepEqual(problemsOf({ ...ok, push: "unavailable" }), []);
  assert.deepEqual(problemsOf({ sound: false, push: "blocked", net: null, screen: true }), ["sound", "push", "net"]);
});
