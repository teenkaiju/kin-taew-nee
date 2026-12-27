// สร้างโครงสร้างของฐานเสริมจาก migrations/ ของฐานหลัก (ตัด REFERENCES เพราะตารางแม่อยู่คนละฐาน)
// ใช้: node --experimental-strip-types scripts/side-schema.mjs → migrations-side/<ฐาน>/0001_init.sql
// ฐานเสริมขึ้นจริงแล้ว ห้ามเขียนทับ 0001: เพิ่มไฟล์ใหม่ทั้งใน migrations/ และ migrations-side/ (มีเทสต์เทียบคอลัมน์)
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { SIDE_TABLES } from "../worker/services/db-split.ts";

const db = new DatabaseSync(":memory:");
for (const f of readdirSync("migrations").sort()) db.exec(readFileSync(`migrations/${f}`, "utf8"));
for (const [side, tables] of Object.entries(SIDE_TABLES)) {
  const out = tables.flatMap((t) =>
    db
      .prepare("SELECT sql FROM sqlite_master WHERE tbl_name = ? AND sql IS NOT NULL ORDER BY type DESC, name")
      .all(t)
      .map((r) => `${r.sql.replace(/\s+REFERENCES \w+\(\w+\)( ON DELETE CASCADE)?/g, "")};`)
  );
  mkdirSync(`migrations-side/${side}`, { recursive: true });
  writeFileSync(`migrations-side/${side}/0001_init.sql`, `-- สร้างจาก scripts/side-schema.mjs · ตารางเดียวกับฐานหลัก\n${out.join("\n\n")}\n`);
}
