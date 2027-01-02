#!/usr/bin/env bash
# หน้ามือถือทุกหน้าและทุกแผ่นตามบทบาท + รับหลายออเดอร์พร้อมกัน + เช็กว่าเสียงดังจริง (PhoneTests.swift) · ภาพลง shots/phone
set -uo pipefail
OUT="$PWD/shots/phone"
mkdir -p "$OUT"
export CI=1 WRANGLER_SEND_METRICS=false
# หลังบ้านเปิดฐานเดียวกันอยู่ บางครั้งชนกันแล้ว wrangler ตอบ internal error: ลองใหม่ได้ เพราะทุกไฟล์ลบของเดิมก่อนใส่
sql() {
  for n in 1 2 3; do
    npx wrangler d1 execute kin-taew-nee --local -c wrangler.ci.jsonc "$@" > seed-phone.log 2>&1 && return 0
    echo "ใส่ข้อมูลจำลองไม่ได้ รอบที่ $n"; tail -20 seed-phone.log; sleep 5
  done
  exit 1
}
sql --file scripts/db/seed-ci-tablet.sql
sql --file scripts/db/seed-ci-phone.sql
# การ์ดขอสิทธิ์ช่วยตั้งค่าในแชทแอดมิน (iOS มีก่อน Android จึงใส่เฉพาะที่นี่) · คำขอ ci-h1 มาจาก seed-ci-shop.sql
sql --command "INSERT OR REPLACE INTO support_messages (id, shop_id, sender, body, kind, meta, created_at) VALUES ('ci-u3', 'demo-shop-1', 'system', 'ทีมงานขอสิทธิ์ช่วยตั้งค่าร้าน 1 ชั่วโมง', 'grant', '{\"grant\":\"ci-h1\"}', unixepoch() - 2000)"
# ออเดอร์จากชุดแรกที่ยังรอตรวจ เข้าครัวไปก่อน (ให้จำนวนใบในหน้ารับพร้อมกันแน่นอน)
sql --command "UPDATE orders SET status = 'preparing', paid_at = unixepoch() WHERE code = 'A101' AND status = 'slip_review'"
# รูปในแชทของลูกค้า A104
node scripts/ci-chat-photos.mjs shop1 ci-o4 5 || exit 1
# SIM_ID = เครื่องจำลองที่ scripts/mac-test.sh สร้างไว้
DEVICE=${SIM_ID:-}
[ -n "$DEVICE" ] || DEVICE=$(xcrun simctl list devices available -j | python3 -c "
import json,sys
d=json.load(sys.stdin)['devices']
print(next(x['udid'] for k in sorted(d, reverse=True) if 'iOS' in k for x in d[k] if x['name'].startswith('iPhone')))")
xcrun simctl boot "$DEVICE" 2> /dev/null
xcrun simctl bootstatus "$DEVICE" -b > /dev/null
START=$(date '+%Y-%m-%d %H:%M:%S')
TEST_RUNNER_SHOTS="$OUT" xcodebuild -project ios-shop/KinTaewNeeShop.xcodeproj -scheme KinTaewNeeShop -destination "id=$DEVICE" \
  -derivedDataPath ios-shop/build CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY=- -only-testing:KinTaewNeeShopUITests/PhoneTests test-without-building > phone.log 2>&1
CODE=$?
grep -E "error:|^Test Case.*(passed|failed)" phone.log | sort -u | head -60
[ $CODE = 0 ] || tail -20 phone.log
scripts/ci-shop-verify.sh rush || CODE=1
# เสียง: ออเดอร์ใหม่ต้องดังซ้ำตอนหน้าออเดอร์ใหม่ค้างอยู่ และกดรับแล้วมีเสียงสำเร็จ
xcrun simctl spawn "$DEVICE" log show --start "$START" --style compact --predicate 'eventMessage CONTAINS "CHIME "' 2> /dev/null | grep -oE "CHIME [a-z_]+ [a-z]+" | sort | uniq -c > chime.log
cat chime.log
for s in sound_new_order sound_done; do grep -q "$s playing" chime.log || { echo "::error::ไม่ได้ยินเสียง $s"; CODE=1; }; done
# เลือกสมัครร้าน/เป็นพนักงานก่อนเข้าสู่ระบบ: ใช้บัญชีที่ไม่อยู่ในร้านไหน (เอา shop5 ออกจากร้านชั่วคราว)
sql --command "UPDATE shop_staff SET removed_at = unixepoch() WHERE id = 'ci-st2'"
# รอให้หลังบ้านรับการเข้าสู่ระบบได้ก่อน
for _ in $(seq 1 15); do
  curl -fsS -o /dev/null -X POST http://localhost:8787/api/auth/demo -H 'X-Client: app' -H 'Content-Type: application/json' -d '{"as":"shop","email":"shop5","password":"1234"}' && break
  sleep 2
done
TEST_RUNNER_SHOTS="$OUT" xcodebuild -project ios-shop/KinTaewNeeShop.xcodeproj -scheme KinTaewNeeShop -destination "id=$DEVICE" \
  -derivedDataPath ios-shop/build CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY=- -only-testing:KinTaewNeeShopUITests/EntryTests test-without-building > entry.log 2>&1 || { CODE=1; tail -20 entry.log; }
grep -E "error:|^Test Case.*(passed|failed)" entry.log | sort -u | head -20
sql --command "UPDATE shop_staff SET removed_at = NULL WHERE id = 'ci-st2'"
exit $CODE
