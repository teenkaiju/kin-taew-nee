// ตรวจว่าข้อความไทยทุกอันที่ครอบด้วย t("…") ในหน้าเว็บ มีคำแปลใน src/locales/en.ts
// ใช้: npm run i18n:check  (รวมอยู่ใน npm run check)
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const THAI = /[฀-๿]/;
const files = [];
(function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.tsx?$/.test(f) && !p.includes("locales") && !p.endsWith("i18n.ts")) files.push(p);
  }
})("src");

const { EN } = await import(new URL("../src/locales/en.ts", import.meta.url).href);
const have = new Set(Object.keys(EN));
const missing = new Map();
for (const f of files) {
  const src = readFileSync(f, "utf8");
  for (const m of src.matchAll(/\bt\(\s*("(?:[^"\\]|\\.)*")/g)) {
    const key = JSON.parse(m[1]);
    if (THAI.test(key) && !have.has(key)) missing.set(key, f);
  }
}
if (missing.size) {
  console.error(`ยังไม่มีคำแปลอังกฤษ ${missing.size} ข้อความ (เพิ่มใน src/locales/en.ts):`);
  for (const [k, f] of missing) console.error(`  ${f}: ${JSON.stringify(k)}`);
  process.exit(1);
}
console.log(`i18n ok (${have.size} คำแปล)`);
