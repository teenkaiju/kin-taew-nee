#!/usr/bin/env bash
# ใช้หลังทดสอบกดปุ่มจริงในแอปร้านค้า (CI): ถามหลังบ้านในเครื่องว่าสิ่งที่กดในแอปถูกบันทึกจริง
# before = จำค่าเริ่มต้น · after = เทียบผล · rush = หลังกดรับพร้อมกันหลายใบ (ci-phone.sh)
set -euo pipefail
API=http://localhost:8787/api
TOKEN=$(curl -fsS -X POST $API/auth/demo -H 'X-Client: app' -H 'Content-Type: application/json' -d '{"as":"shop","email":"shop1","password":"1234"}' | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).access_token')
get() { curl -fsS "$API$1" -H "Authorization: Bearer $TOKEN" > "/tmp/ci-$2.json"; }
get /shop/orders orders; get /shop/menu menu; get /orders/ci-o2/messages chat
node - "$1" <<'JS'
const fs = require("fs");
const r = (n) => JSON.parse(fs.readFileSync(`/tmp/ci-${n}.json`, "utf8"));
if (process.argv[2] === "rush") {
  // รับพร้อมกัน 2 ใบ (A111 A112) แล้วรับ A113 จากหน้าตรวจสลิป ต้องเข้าครัวครบ
  const at = (c) => r("orders").orders.find((o) => o.code === c)?.status;
  const got = { A111: at("A111"), A112: at("A112"), A113: at("A113") };
  console.log("RUSH", JSON.stringify(got));
  const ok = got.A111 === "preparing" && got.A112 === "preparing" && got.A113 === "preparing";
  if (!ok) console.log("::error::รับพร้อมกันแล้วสถานะในหลังบ้านไม่ตรง");
  process.exit(ok ? 0 : 1);
}
const now = {
  a101: r("orders").orders.find((o) => o.code === "A101")?.status,
  walkins: (r("orders").walkins ?? []).length,
  offMenu: r("menu").items.filter((i) => !i.available).length,
  sent: r("chat").messages.some((m) => m.sender === "shop" && m.body === "Flow test"),
  extra: r("chat").extras?.find((x) => x.id === "ci-x1")?.status,
};
if (process.argv[2] === "before") {
  fs.writeFileSync("/tmp/ci-before.json", JSON.stringify(now));
  console.log("FLOW before", JSON.stringify(now));
  process.exit(0);
}
const was = JSON.parse(fs.readFileSync("/tmp/ci-before.json", "utf8"));
const checks = {
  "ยืนยันเงินเข้าแล้วกดทำเสร็จ #A101": now.a101 === "ready",
  "ส่งข้อความในแชท": now.sent,
  "รับคำขอเพิ่มเมนู": now.extra === "accepted",
  "กดเมนูหมด": now.offMenu === was.offMenu + 1,
  "ออกคิวหน้าร้าน": now.walkins === was.walkins + 1,
};
console.log("FLOW after", JSON.stringify(now));
let bad = 0;
for (const [k, ok] of Object.entries(checks)) {
  console.log(`FLOW ${ok ? "ok" : "::error::ไม่ผ่าน"} ${k}`);
  if (!ok) bad = 1;
}
process.exit(bad);
JS
