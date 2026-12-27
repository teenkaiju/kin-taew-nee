#!/usr/bin/env bash
# เปิดหลังบ้านจริง (worker + D1 ในเครื่อง) พร้อมข้อมูลจำลอง ให้แอปร้านค้าใน GitHub Actions ลองใช้
# ใช้หลัง npm ci · ไม่แตะฐานข้อมูลจริง (ทุกคำสั่งเป็น --local) · โหมดทดลองเปิดเฉพาะตัวนี้
set -euo pipefail
cd "$(dirname "$0")/.."
CONFIG=wrangler.ci.jsonc
# ตัด Workers AI (ต้องล็อกอิน Cloudflare) และใช้ฐานเดียว (ข้อมูลจำลองลงฐานหลัก) · ที่เหลือเหมือนของจริง
grep -vE '"(ai|DB_SPLIT)":' wrangler.jsonc > "$CONFIG"
mkdir -p dist/client && cp -R public/. dist/client/
[ -f dist/client/index.html ] || echo ok > dist/client/index.html
export CI=1 WRANGLER_SEND_METRICS=false
npx wrangler d1 migrations apply kin-taew-nee --local -c "$CONFIG" > d1.log 2>&1 || { tail -30 d1.log; exit 1; }
for f in seed-demo seed-demo-photos seed-ci-shop; do
  npx wrangler d1 execute kin-taew-nee --local -c "$CONFIG" --file "scripts/db/$f.sql" >> d1.log 2>&1 || { tail -30 d1.log; exit 1; }
done
nohup npx wrangler dev -c "$CONFIG" --var DEMO_LOGIN:true --port 8787 --ip "${BACKEND_IP:-0.0.0.0}" > backend.log 2>&1 &
for _ in $(seq 1 60); do
  if curl -fsS http://localhost:8787/api/auth/config > /dev/null 2>&1; then echo "backend ready"; break; fi
  sleep 2
done
# เข้าเป็นร้านตัวอย่างได้และมีออเดอร์จำลอง
TOKEN=$(curl -fsS -X POST http://localhost:8787/api/auth/demo -H 'X-Client: app' -H 'Content-Type: application/json' -d '{"as":"shop","email":"shop1","password":"1234"}' | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).access_token') || { tail -40 backend.log; exit 1; }
curl -fsS http://localhost:8787/api/shop/orders -H "Authorization: Bearer $TOKEN" | node -e 'const r=JSON.parse(require("fs").readFileSync(0,"utf8"));console.log("orders",r.orders.length);if(!r.orders.length)process.exit(1)'
