/**
 * สิทธิ์ของทุกคำสั่งที่แก้ข้อมูล: ไล่จากรายการจริงใน worker/ คำสั่งใหม่จึงโดนตรวจเอง
 * เพิ่มคำสั่งที่ตั้งใจให้คนไม่ได้เข้าสู่ระบบเรียกได้ → ใส่ใน PUBLIC พร้อมเหตุผล
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeApp, type Who } from "./helpers/app.ts";
import { listCommands } from "../../scripts/api-tests/routes.ts";

/** ไม่ต้องเข้าสู่ระบบ */
const PUBLIC = [
  /^POST \/auth\//, // เข้าสู่ระบบ สมัคร ลืมรหัสผ่าน ออกจากระบบ
  /^POST \/funnel$/, // สถิติแบบไม่ระบุตัวตน
  /^POST \/home\/seen$/, // คนเห็น/คนกดหน้าต่างและชุดการ์ด มีเพดานต่อชั่วโมง
  /^POST \/places(\/near)?$/, // ค้นหาที่ส่งก่อนเข้าสู่ระบบ
  /^POST \/ads\//, // นับการเห็นและกดโฆษณา
  /^POST \/quote$/, // คิดราคาตะกร้า
  /^POST \/bills\/:token\/slip$/, // จ่ายบิลจากลิงก์ (ลิงก์คือกุญแจ)
];
const real = (path: string) => path.replace(/:\w+\{([^|}]+)[^}]*\}/g, "$1").replace(/:\w+/g, "none");
const commands = listCommands();

test("ไม่ได้เข้าสู่ระบบ: คำสั่งที่แก้ข้อมูลเรียกไม่ได้ นอกจากที่ตั้งใจเปิด", async () => {
  const a = await makeApp();
  for (const c of commands.filter((x) => !PUBLIC.some((p) => p.test(x.key)))) {
    const r = await a.call("guest", c.method, real(c.path), {}, { "CF-Connecting-IP": `10.1.${c.key.length}.${commands.indexOf(c)}` });
    assert.ok([401, 403].includes(r.status), `${c.key} ได้ ${r.status}`);
  }
});

test("คำสั่งแอดมิน: ลูกค้า ร้าน และพนักงานเรียกไม่ได้สักคำสั่ง", async () => {
  const a = await makeApp();
  const admin = commands.filter((c) => c.path.startsWith("/admin/"));
  assert.ok(admin.length > 60);
  for (const who of ["customer", "owner", "front"] satisfies Who[])
    for (const c of admin) assert.equal((await a.call(who, c.method, real(c.path), {})).status, 403, `${who} ${c.key}`);
  assert.equal(a.one("SELECT COUNT(*) AS n FROM admin_audit").n, 0);
});

const NO_SHOP_OK = [
  "POST /shop/code-check", // ตรวจโค้ดตอนกำลังสมัครเปิดร้าน
  "PUT /shop/signup-code", // เหมือนกัน
  "DELETE /shop/blocked/:id", // ไม่มีร้าน = ไม่มีอะไรให้ลบ ตอบสำเร็จเฉยๆ
];
test("คำสั่งของร้าน: คนที่ไม่มีร้านเรียกไม่ได้ และพนักงานส่งไม่ได้แก้เมนู ออเดอร์ หรือเงิน", async () => {
  const a = await makeApp();
  const shop = commands.filter((c) => c.path.startsWith("/shop/"));
  assert.ok(shop.length > 60);
  for (const c of shop) {
    if (NO_SHOP_OK.includes(c.key)) continue;
    const none = await a.call("customer", c.method, real(c.path), {});
    assert.ok([403, 404].includes(none.status), `ลูกค้า ${c.key} ได้ ${none.status}`);
  }
  for (const c of shop.filter((x) =>
    /^\/shop\/(menu|ingredients|tokens|ads|promotions|discount-codes|staff|image|payshop-qr|walkins|refunds|busy|reviews)/.test(x.path)
  )) {
    const r = await a.call("rider", c.method, real(c.path), {});
    assert.ok([403, 404].includes(r.status), `คนส่ง ${c.key} ได้ ${r.status}`);
  }
});
