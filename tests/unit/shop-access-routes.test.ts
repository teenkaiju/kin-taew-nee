// ทุก route ที่ใช้ร้านหรือออเดอร์จาก c.var ต้องใส่ตัวเช็กสิทธิ์ไว้ก่อน (services/shop-access.ts)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

const DIR = "worker/routes";
/** แต่ละ route: ตั้งแต่ x.get("/…" ถึงก่อนบรรทัดถัดไปที่ไม่ย่อหน้าและไม่ใช่ตัวปิด */
const ROUTE = /^\w+\.(?:get|post|put|patch|delete)\(\s*"([^"]+)".*(?:\n(?:[ \t)}\]].*)?)*/gm;

test("route ที่ใช้ c.var.shop / c.var.order มีตัวเช็กร้านอยู่ก่อน handler", () => {
  let checked = 0;
  for (const f of readdirSync(DIR)) {
    for (const [body, path] of readFileSync(`${DIR}/${f}`, "utf8").matchAll(ROUTE)) {
      const order = /c\.var\.order\b|\border\b[^=\n]*\} = c\.var;/.test(body);
      const shop = /c\.var\.shop\b|\bshop\b[^=\n]*\} = c\.var;/.test(body);
      if (!order && !shop) continue;
      checked++;
      const before = body.slice(0, body.indexOf("=>"));
      assert.match(before, order ? /\bwithOrder\b/ : /\bwith(Shop|Approved|Order)\b/, `${f} ${path}`);
    }
  }
  assert.ok(checked >= 50, `เจอ ${checked} route`);
});
