import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("หน้าตาแผนที่: ไฟล์ของเว็บ iOS และ Android ต้องเหมือนกัน", () => {
  const web = fs.readFileSync("public/map-style.json", "utf8");
  const style = JSON.parse(web);
  assert.equal(style.version, 8);
  assert.ok(style.layers.length > 40);
  for (const f of ["ios/customer/KinTaewNee/map-style.json", "android/customer/app/src/main/assets/map-style.json"])
    if (fs.existsSync(f)) assert.equal(fs.readFileSync(f, "utf8"), web, f);
});
