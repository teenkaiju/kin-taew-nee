// วัดการค้นหาสถานที่กับรายชื่อจริง: node --experimental-strip-types scripts/place-search-eval.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { placeKey, rankPlaces } from "../shared/place-search.ts";
import { flat, meters } from "../worker/services/campus-places.ts";
const db = new DatabaseSync(":memory:");
for (const f of ["0001_init.sql", "0002_all_places.sql"]) db.exec(readFileSync(`migrations-side/places/${f}`, "utf8"));
db.exec(readFileSync("migrations/0063_place_candidates.sql", "utf8").match(/INSERT INTO place_candidates[\s\S]*$/)[0]);
const rows = db
  .prepare("SELECT * FROM place_candidates")
  .all()
  .map((r) => ({ ...r, aliases: r.aliases.split("\n").filter(Boolean) }));
const U = { lat: 13.8196, lng: 100.5145 };
/** [คำค้น, ผลที่ควรเจอใน 3 อันดับแรก] */
export const CASES = [
  ["ตึก 81", /ตึก 81/],
  ["ตึก81", /ตึก 81/],
  ["อาคาร 81", /ตึก 81/],
  ["building 81", /ตึก 81/],
  ["หน้าตึก 81", /ตึก 81/],
  ["ตึก ๘๑", /ตึก 81/],
  ["81", /81/],
  ["ตึก 44", /ตึก 44/],
  ["สวนพุด", /สวนพุด/],
  ["หอสวนพุด", /สวนพุด/],
  ["หอพักสวนพุธ", /สวนพุด/],
  ["lso;gr6m", null],
  ["The Curve", /Curve/i],
  ["เดอะเคิฟ", /Curve/i],
  ["หอ curve", /Curve/i],
  ["เซเว่น", /7.?eleven|เซเว่น/i],
  ["7-11", /7.?eleven|เซเว่น/i],
  ["7eleven", /7.?eleven|เซเว่น/i],
  ["seven eleven", /7.?eleven|เซเว่น/i],
  ["เซเวน", /7.?eleven|เซเว่น/i],
  ["หอสมุด", /หอสมุด|library/i],
  ["library", /หอสมุด|library/i],
  ["ห้องสมุด มจพ", /หอสมุด|library/i],
  ["ไปรษณี", /ไปรษณีย์/],
  ["โรงอาหาร", /โรงอาหาร/],
  ["คาเฟ่อเมซอน", /amazon/i],
  ["amazon", /amazon/i],
  ["อเมซ่อน", /amazon/i],
  ["สุนทรี แมนชั่น", /สุนทรีย์/],
  ["หอสุนทรีย์", /สุนทรีย์/],
  ["พีเค เพลส", /พีเค/],
  ["pk place", /พีเค/],
  ["เจริญผล", /เจริญผล/],
  ["ธนภัทร", /ธนภัทร/],
  ["หอพักธนพัฒน์", /ธนภัทร|ธนพัฒน์/],
  ["ยูไลฟ์", /U Life/i],
  ["u life", /U Life/i],
  ["วัดมัชฌัน", /มัชฌันติการาม/],
  ["วัดมัชชันติการาม", /มัชฌันติการาม/],
  ["วงสว่าง 11", /วงศ์สว่าง ?11/],
  ["ซ.วงศ์สว่าง 11", /วงศ์สว่าง ?11/],
  ["big c", /big ?c|บิ๊กซี/i],
  ["บิกซี", /big ?c|บิ๊กซี/i],
  ["รุ่งนภา", /รุ่งนภา/],
  ["รุ้งนภา แมนชั่น", /รุ่งนภา/],
  ["พิบูลวรรณ", /พิบูลย์วรรณ/],
  ["สมวงศ์เพลส", /สมวงษ์/],
  ["เกศรา อพาร์ตเมนต์", /เกศรา/],
  ["ร่มไทรอพาร์ทเม้น", /ร่มไทร/],
  ["อินเตอร์ แมนชัน", /อินเตอร์แมนชั่น/],
  ["หอพักนักศึกษา มจพ", /หอพักนักศึกษา/],
  ["สนามกีฬา", /สนาม/],
  ["ศาลยีราฟ", /ยีราฟ/],
  ["พยาบาล มจพ", /พยาบาล/],
  ["88888", null],
  ["ฟหกดฟหกด", null],
].filter((c) => c[0] !== "lso;gr6m");
CASES.push(["l;ord6f", null], ["sv", null]);
const TH = "l;o";
void TH;
const old = (q) => {
  const f = flat(q),
    words = q.split(/\s+/).map(flat).filter(Boolean);
  return rows
    .map((r) => {
      let s = 0;
      for (const x of [r.name, ...r.aliases].map(flat)) {
        if (x === f) s = 4;
        else if (x.startsWith(f)) s = Math.max(s, 3);
        else if (x.includes(f)) s = Math.max(s, 2);
        else if (!s && words.length > 1 && words.every((w) => x.includes(w))) s = 1;
      }
      return { r, s, far: meters(U, r) };
    })
    .filter((x) => x.s)
    .sort((a, b) => Number(b.s === 4) - Number(a.s === 4) || Number(a.r.kind === "spot") - Number(b.r.kind === "spot") || b.s - a.s || a.far - b.far)
    .slice(0, 3)
    .map((x) => x.r.name);
};
let t = performance.now();
const list = rows.map((r) => ({ item: r, keys: [r.name, ...r.aliases].map(placeKey), km: meters(U, r) / 1000, home: r.kind !== "spot" }));
console.log(rows.length, "ที่ · เตรียมชื่อ", (performance.now() - t).toFixed(1), "ms");
let a = 0,
  b = 0,
  slow = 0;
const bad = [];
for (const [q, want] of CASES) {
  t = performance.now();
  const now = rankPlaces(q, list, 3).map((r) => r.item.name);
  slow = Math.max(slow, performance.now() - t);
  const ok = (l) => (want ? l.some((n) => want.test(n)) : true),
    was = old(q);
  a += ok(was);
  b += ok(now);
  if (!ok(now) || process.argv[2] === "-v") bad.push([q, "เดิม", was.join(" / "), "ใหม่", now.join(" / ")].join(" | "));
}
console.log(`เดิมเจอ ${a}/${CASES.length} · ใหม่เจอ ${b}/${CASES.length} · ช้าสุด ${slow.toFixed(1)} ms`);
console.log(bad.join("\n"));
