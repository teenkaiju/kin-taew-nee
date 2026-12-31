/** ใส่รูปในแชทให้แอปที่ทดสอบใน GitHub Actions เห็นของจริง (หลังบ้านจำลองในเครื่องของ Actions เท่านั้น)
 *  node scripts/ci-chat-photos.mjs <บัญชีร้านทดลอง> <รหัสออเดอร์> <จำนวนรูป> */
import { readFileSync } from "node:fs";
const [shop, order, count] = process.argv.slice(2);
const API = "http://localhost:8787/api";
const PHOTOS = [
  ["noodle-wide", 780, 320],
  ["chicken-rice-plate", 780, 360],
  ["somtam-sq", 240, 240],
  ["fried-rice-sq", 240, 240],
  ["noodle-sq", 240, 240],
];
const read = async (r) => (r.ok ? r.json() : Promise.reject(new Error(`${r.status} ${await r.text()}`)));
const { access_token } = await fetch(`${API}/auth/demo`, {
  method: "POST",
  headers: { "X-Client": "app", "Content-Type": "application/json" },
  body: JSON.stringify({ as: "shop", email: shop, password: "1234" }),
}).then(read);
for (const [name, w, h] of PHOTOS.slice(0, Number(count))) {
  const file = new Blob([readFileSync(`public/demo-photos/${name}.jpg`)], { type: "image/jpeg" });
  const form = new FormData();
  form.append("file", file, "photo.jpg");
  form.append("thumb", file, "thumb.jpg");
  form.append("w", String(w));
  form.append("h", String(h));
  await fetch(`${API}/orders/${order}/messages/photo`, {
    method: "POST",
    headers: { "X-Client": "app", Authorization: `Bearer ${access_token}` },
    body: form,
  }).then(read);
}
console.log(`photos ${count} → ${order}`);
