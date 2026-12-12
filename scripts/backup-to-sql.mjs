// ดึงไฟล์สำรองของวันที่เลือกจาก R2 แล้วทำเป็นไฟล์ SQL สำหรับกู้คืน (ยังไม่แตะฐานข้อมูล)
// ใช้: npm run db:backup-to-sql -- 2026-12-12   → ได้ไฟล์ restore-2026-12-12.sql · ขั้นตอนเต็มดู docs/RUNBOOK.md
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { manifestKey, restoreSql } from "../shared/backup.ts";

const BUCKET = "kin-taew-nee-backups";
const day = process.argv[2];
if (!/^\d{4}-\d{2}-\d{2}$/.test(day ?? "")) {
  console.error("ใส่วันที่ไฟล์สำรอง เช่น npm run db:backup-to-sql -- 2026-12-12");
  process.exit(1);
}
const get = (key) =>
  execFileSync("npx", ["wrangler", "r2", "object", "get", `${BUCKET}/${key}`, "--remote", "--pipe"], { maxBuffer: 256 * 1024 * 1024 }).toString("utf8");

const manifest = JSON.parse(get(manifestKey(day)));
const sql = restoreSql(manifest, (table) => manifest.tables.find((t) => t.name === table).parts.flatMap((key) => JSON.parse(get(key))));
const out = `restore-${day}.sql`;
writeFileSync(out, sql);
const rows = manifest.tables.reduce((a, t) => a + t.rows, 0);
console.log(`เขียน ${out} แล้ว: ${manifest.tables.length} ตาราง ${rows} แถว · migration ล่าสุดตอนสำรอง ${manifest.migration ?? "-"}`);
