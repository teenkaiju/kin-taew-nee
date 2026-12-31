// กู้คืนจากไฟล์สำรองใน R2 · ขั้นตอนเต็มดู docs/RUNBOOK.md "สำรองข้อมูล / กู้คืนฐานข้อมูล"
//   npm run db:backup-to-sql -- 2026-12-31            ดึงไฟล์ ลองกู้ในหน่วยความจำ แล้วเขียน SQL แยกฐาน (ยังไม่แตะฐานข้อมูล)
//   npm run db:backup-to-sql -- 2026-12-31 --check    ลองกู้ในหน่วยความจำอย่างเดียว ไม่เขียนไฟล์ (ใช้ซ้อม)
//   npm run db:backup-to-sql -- 2026-12-31 --compare --local|--remote   กู้แล้ว: นับแถวทุกตารางเทียบกับชุดสำรอง (อ่านอย่างเดียว)
// --from-local = อ่านไฟล์สำรองจาก R2 จำลองในเครื่อง · ซ้อมทั้งระบบด้วยข้อมูลจำลอง: npm run db:restore-drill
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { writeFileSync } from "node:fs";
import { manifestKey } from "../shared/backup.ts";
import { countSql, planRestore } from "./restore-plan.ts";

const BUCKET = "kin-taew-nee-backups";
const [day, ...flags] = process.argv.slice(2);
const has = (f) => flags.includes(f);
const KNOWN = ["--check", "--compare", "--local", "--remote", "--from-local"];
if (!/^\d{4}-\d{2}-\d{2}$/.test(day ?? "") || flags.some((f) => !KNOWN.includes(f)) || (has("--compare") && has("--local") === has("--remote"))) {
  console.error("ใส่วันที่ไฟล์สำรอง เช่น npm run db:backup-to-sql -- 2026-12-31 (เพิ่ม --check หรือ --compare --local|--remote ได้)");
  process.exit(1);
}
// ตอนซ้อม (scripts/restore-drill.sh) ใช้ไฟล์ตั้งค่าและโฟลเดอร์แยก
const config = process.env.WRANGLER_CONFIG_FILE ? ["-c", process.env.WRANGLER_CONFIG_FILE, "--persist-to", ".wrangler/drill"] : [];
const run = promisify(execFile);
const wrangler = async (...args) => (await run("npx", ["wrangler", ...args, ...config], { maxBuffer: 256 * 1024 * 1024 })).stdout;
const get = (key) => wrangler("r2", "object", "get", `${BUCKET}/${key}`, has("--from-local") ? "--local" : "--remote", "--pipe");

const started = Date.now();
const manifest = JSON.parse(await get(manifestKey(day)));
// โหลดพร้อมกัน 6 ไฟล์ · คำสั่ง wrangler เปิดตัวช้า ทีละไฟล์จะรอเป็นนาที
const queue = manifest.tables.flatMap((t) => t.parts);
const files = new Map();
await Promise.all(
  Array.from({ length: 6 }, async () => {
    for (let key = queue.shift(); key; key = queue.shift()) files.set(key, JSON.parse(await get(key)));
  })
);
const partsOf = new Map(manifest.tables.map((t) => [t.name, t.parts]));
const { steps, counts, dropped } = planRestore(manifest, (table) => partsOf.get(table).flatMap((key) => files.get(key)));
const total = Object.values(counts).reduce((a, n) => a + n, 0);
console.log(`ลองกู้ชุดวันที่ ${day} ในหน่วยความจำผ่าน: ${Object.keys(counts).length} ตาราง ${total} แถว · migration ตอนสำรอง ${manifest.migration ?? "-"}`);
for (const [t, n] of Object.entries(dropped)) console.log(`  ตัดออก ${n} แถวจาก ${t} (ซ้ำ หรืออ้างถึงแถวที่ไม่มีในชุดสำรอง)`);

if (has("--compare")) {
  const where = has("--remote") ? "--remote" : "--local";
  let bad = 0;
  for (const s of steps) {
    const [{ results }] = JSON.parse(await wrangler("d1", "execute", s.database, where, "--json", "--command", countSql(s.tables)));
    for (const t of s.tables)
      if (results[0][t] !== counts[t]) {
        bad++;
        console.log(`  ไม่ตรง ${s.database} ${t}: ในฐาน ${results[0][t]} ชุดสำรอง ${counts[t]}`);
      }
  }
  console.log(bad ? `ไม่ตรง ${bad} ตาราง (ถ้าเปิดเว็บแล้ว ตารางที่มีคนใช้จะต่างได้)` : "จำนวนแถวตรงทุกตาราง ทุกฐาน");
  process.exitCode = bad ? 1 : 0;
} else if (!has("--check")) {
  const out = steps.map((s, i) => [`restore-${day}-${i + 1}-${s.db}.sql`, s]);
  for (const [file, s] of out) writeFileSync(file, s.sql);
  console.log("เขียนไฟล์แล้ว (มีข้อมูลจริง ห้าม commit ลบทิ้งเมื่อเสร็จ) · รันตามลำดับนี้ ฐานหลักท้ายสุด:");
  for (const [file, s] of out) console.log(`  npx wrangler d1 execute ${s.database} --remote --file ${file}`);
}
console.log(`ใช้เวลา ${Math.round((Date.now() - started) / 1000)} วินาที`);
