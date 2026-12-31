// กันเทสต์ถอยหลัง: คำสั่ง API ที่แก้ข้อมูลทุกคำสั่งต้องมีเทสต์ที่เรียกผ่าน worker.fetch แล้วสำเร็จ และเทสต์ที่ถูกปฏิเสธ อย่างน้อยอย่างละครั้ง
// อ่านผลของ npm test รอบล่าสุด · เขียนเทสต์คำสั่งใหม่: ดูตัวอย่างใน tests/unit/api-*.test.ts และ tests/unit/helpers/app.ts
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { listCommands, TRACE_DIR } from "./routes.ts";

/** คำสั่งที่ตั้งใจให้ไม่มีวันถูกปฏิเสธ ต้องมีเทสต์ที่สำเร็จอย่างเดียว */
const NEVER_REFUSED = ["POST /auth/app/logout"]; // ไม่มีกุญแจก็ตอบสำเร็จ แอปจะได้ออกจากระบบได้เสมอ
/** คำสั่งที่ยังขาดเทสต์ตอนนี้ · ลดได้อย่างเดียว ห้ามเพิ่ม */
const MISSING_NOW = 0;

if (!existsSync(TRACE_DIR)) {
  console.error("ยังไม่มีผลของเทสต์: รัน npm test ก่อน");
  process.exit(1);
}
const commands = listCommands();
const seen = new Map(commands.map((c) => [c.key, { ok: false, no: NEVER_REFUSED.includes(c.key) }]));
for (const f of readdirSync(TRACE_DIR))
  for (const line of readFileSync(new URL(f, TRACE_DIR), "utf8").split("\n")) {
    const [method, path, status] = line.split(" ");
    const hit = path && commands.find((c) => c.method === method && c.re.test(path));
    if (!hit) continue;
    if (Number(status) < 400) seen.get(hit.key).ok = true;
    else if (Number(status) < 500) seen.get(hit.key).no = true;
  }
const missing = commands.filter((c) => !seen.get(c.key).ok || !seen.get(c.key).no);
console.log(`คำสั่ง API ที่แก้ข้อมูล ${commands.length} คำสั่ง · มีเทสต์ครบ ${commands.length - missing.length} · ยังขาด ${missing.length}`);
if (missing.length <= MISSING_NOW) {
  // ไม่ให้งานอื่นที่เพิ่มเทสต์ติดตรงนี้: บอกไว้เฉยๆ
  if (missing.length < MISSING_NOW) console.log(`ขาดน้อยลงแล้ว: แก้ MISSING_NOW ใน scripts/api-tests/check.mjs เป็น ${missing.length} ได้`);
  process.exit(0);
}
console.error("มีคำสั่งที่ยังไม่มีเทสต์ เพิ่มเทสต์ก่อน (ที่มีอยู่เดิมไม่นับ):");
for (const c of missing) console.error(`- ${c.file}: ${c.key} (ขาดเทสต์${!seen.get(c.key).ok ? "ที่สำเร็จ" : "ที่ถูกปฏิเสธ"})`);
process.exit(1);
