// เช็ก FEATURES.md (แอปลูกค้า) และ FEATURES-SHOP.md (แอปร้านค้า): ทุกแถวต้องมีช่องครบ สถานะถูกแบบ
// และแถวที่ไม่ครบ (❌ ⚠️ —) ต้องมีหมายเหตุบอกเหตุผล
import { readFileSync } from "node:fs";

const files = ["FEATURES.md", "FEATURES-SHOP.md"];
const allowed = new Set(["✅", "⚠️", "❌", "—"]);
const needNote = new Set(["⚠️", "❌", "—"]);
const platforms = ["เว็บ", "iOS", "Android"];

const cells = (line) =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());

let failed = false;
for (const file of files) {
  const lines = readFileSync(new URL(`../${file}`, import.meta.url), "utf8").split("\n");
  const errors = [];
  let header = null;
  let rows = 0;

  lines.forEach((line, i) => {
    const n = i + 1;
    if (!line.trim().startsWith("|")) {
      header = null;
      return;
    }
    const c = cells(line);
    if (!header) {
      header = c;
      for (const p of platforms) {
        if (!header.includes(p)) errors.push(`${file} บรรทัด ${n}: ตารางไม่มีคอลัมน์ ${p}`);
      }
      if (!header.includes("หมายเหตุ")) errors.push(`${file} บรรทัด ${n}: ตารางไม่มีคอลัมน์ หมายเหตุ`);
      return;
    }
    if (c.every((x) => /^:?-+:?$/.test(x))) return;
    rows++;
    if (c.length !== header.length) {
      errors.push(`${file} บรรทัด ${n}: มี ${c.length} ช่อง แต่หัวตารางมี ${header.length}`);
      return;
    }
    const name = c[0] || `(บรรทัด ${n})`;
    const note = c[header.indexOf("หมายเหตุ")];
    for (const p of platforms) {
      const v = c[header.indexOf(p)];
      if (!allowed.has(v)) {
        errors.push(`${file} บรรทัด ${n} "${name}": ${p} ต้องเป็น ✅ ⚠️ ❌ หรือ — (เจอ "${v}")`);
      } else if (needNote.has(v) && !note) {
        errors.push(`${file} บรรทัด ${n} "${name}": ${p} เป็น ${v} ต้องเขียนเหตุผลในช่องหมายเหตุ`);
      }
    }
  });

  if (rows === 0) errors.push(`${file} ไม่มีแถวฟีเจอร์เลย`);
  if (errors.length) {
    failed = true;
    console.error(`${file} ยังไม่ผ่าน:\n` + errors.map((e) => "- " + e).join("\n"));
  } else {
    console.log(`${file} ok (${rows} ฟีเจอร์)`);
  }
}
if (failed) process.exit(1);
