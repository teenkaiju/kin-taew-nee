#!/usr/bin/env bash
# ซ้อมกู้คืนทั้งระบบในเครื่องด้วยข้อมูลจำลอง ไม่ต่ออินเทอร์เน็ต ไม่แตะของจริง (ทุกคำสั่งเป็น --local)
#   npm run db:restore-drill
# ใส่ข้อมูลจำลอง → cron แยกลง 6 ฐานและสำรอง → ลบทุกฐานทิ้ง → กู้จากไฟล์สำรอง → เทียบทุกตาราง → เปิดเว็บดู → cron รอบถัดไปต้องไม่ทำข้อมูลเพี้ยน
set -euo pipefail
cd "$(dirname "$0")/.."
export CI=1 WRANGLER_SEND_METRICS=false WRANGLER_CONFIG_FILE=wrangler.split.jsonc
STATE=.wrangler/drill
PORT=8790
DBS="notices stats chat archive places"
LOG=drill.log
DEV=""
: > "$LOG"
w() { npx wrangler "$@" -c "$WRANGLER_CONFIG_FILE" --persist-to "$STATE" >> "$LOG" 2>&1 || { tail -30 "$LOG"; exit 1; }; }
ask() { curl -fsS "http://localhost:$PORT$1" "${@:2}"; }
stop() {
  if [ -n "$DEV" ]; then kill "$DEV" 2> /dev/null || true; wait "$DEV" 2> /dev/null || true; fi
  DEV=""
}
trap 'stop; rm -f restore-????-??-??-*.sql' EXIT
start() {
  node_modules/.bin/wrangler dev -c "$WRANGLER_CONFIG_FILE" --persist-to "$STATE" --test-scheduled --var DEMO_LOGIN:true --port $PORT >> "$LOG" 2>&1 &
  DEV=$!
  for _ in $(seq 1 60); do ask /api/auth/config > /dev/null 2>&1 && return; sleep 1; done
  tail -30 "$LOG"
  exit 1
}
cron() { ask "/cdn-cgi/handler/scheduled?cron=*/5+*+*+*+*" > /dev/null; sleep 3; }
migrate() {
  w d1 migrations apply kin-taew-nee --local
  local jobs=() d
  for d in $DBS; do w d1 migrations apply "kin-taew-nee-$d" --local & jobs+=($!); done
  for d in "${jobs[@]}"; do wait "$d"; done
}
summary() {
  local token
  token=$(ask /api/auth/demo -X POST -H 'X-Client: app' -H 'Content-Type: application/json' -d '{"as":"shop","email":"shop1","password":"1234"}' | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).access_token')
  { ask /api/shops; echo; ask /api/shop/orders -H "Authorization: Bearer $token"; } | node -e '
    const [shops, orders] = require("fs").readFileSync(0, "utf8").trim().split("\n").map((x) => JSON.parse(x));
    console.log(`ร้าน ${shops.shops.length} ออเดอร์ของร้านตัวอย่าง ${orders.orders.length} รายการอาหาร ${orders.orders.flatMap((o) => o.items).length}`)'
}

if [ "$(TZ=Asia/Bangkok date +%-H)" -lt 3 ]; then echo "การสำรองเริ่มหลังตี 3 เวลาไทย ลองใหม่หลังจากนั้น"; exit 1; fi
grep -v '"ai":' wrangler.jsonc > "$WRANGLER_CONFIG_FILE"
mkdir -p dist/client && cp -R public/. dist/client/
[ -f dist/client/index.html ] || echo ok > dist/client/index.html
rm -rf "$STATE"

echo "1. ใส่ข้อมูลจำลอง แล้วให้ cron แยกฐานและสำรอง"
migrate
for f in seed-demo seed-demo-photos seed-ci-shop; do w d1 execute kin-taew-nee --local --file "scripts/db/$f.sql"; done
start
DAY=$(TZ=Asia/Bangkok date +%F)
SAVED=""
for _ in $(seq 1 10); do
  cron
  npx wrangler r2 object get "kin-taew-nee-backups/$DAY/manifest.json" --local --pipe -c "$WRANGLER_CONFIG_FILE" --persist-to "$STATE" > /dev/null 2>&1 && SAVED=1 && break
done
[ -n "$SAVED" ] || { echo "cron ไม่ได้สำรอง ดู $LOG"; exit 1; }
BEFORE=$(summary)
stop

echo "2. ลบทุกฐานทิ้ง เหลือแต่ไฟล์สำรอง แล้วสร้างฐานเปล่า"
rm -rf "$STATE/v3/d1"
migrate
# ฐานเสริมมีของเก่าค้างและฐานหลักมีผู้ใช้อื่น: ต้องหายไปหลังกู้
w d1 execute kin-taew-nee-notices --local --command "INSERT INTO notifications (id, user_id, kind, title, body, url, created_at) VALUES ('stale', 'x', 'x', 'x', 'x', '/', 1)"
w d1 execute kin-taew-nee --local --command "INSERT INTO users (id, email, created_at) VALUES ('stale', 'stale@example.com', 1)"

echo "3. กู้คืน"
T0=$(date +%s)
npm run -s db:backup-to-sql -- "$DAY" --from-local
for f in restore-"$DAY"-*.sql; do
  db=${f#restore-"$DAY"-?-}
  db=${db%.sql}
  name=kin-taew-nee-$db
  [ "$db" = main ] && name=kin-taew-nee
  w d1 execute "$name" --local --file "$f"
done
echo "กู้ครบทุกฐานใน $(($(date +%s) - T0)) วินาที"
npm run -s db:backup-to-sql -- "$DAY" --from-local --compare --local

echo "4. เปิดเว็บดู แล้วรัน cron อีกรอบ"
start
AFTER=$(summary)
echo "ก่อน:  $BEFORE"
echo "หลังกู้: $AFTER"
[ "$BEFORE" = "$AFTER" ] || { echo "หน้าเว็บไม่เหมือนเดิม"; exit 1; }
cron
stop
npm run -s db:backup-to-sql -- "$DAY" --from-local --check
echo "ซ้อมผ่าน"
