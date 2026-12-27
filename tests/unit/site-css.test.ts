/** ลูกค้าไม่ต้องโหลดสไตล์ของร้านและแอดมิน: ไฟล์หลักห้ามดึงกลับมา และหน้าลูกค้าห้ามพึ่งคลาสในนั้น */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");

test("สไตล์ร้านและแอดมินแยกจากไฟล์หลัก", () => {
  const main = read("src/styles/index.css");
  for (const f of ["design-shop", "shop-app", "pay", "design-admin"]) assert.ok(!main.includes(`./${f}.css`), f);
  assert.ok(read("src/features/shop/ShopApp.tsx").includes("@/styles/shop.css"));
  assert.ok(read("src/features/admin/AdminApp.tsx").includes("@/styles/admin.css"));
  // ใช้ทั้งสองฝั่ง ต้องอยู่ในไฟล์หลัก
  for (const c of ["--sa-ink", ".month-grid", ".review-flag"]) assert.ok(read("src/styles/shared-bits.css").includes(c), c);
});
