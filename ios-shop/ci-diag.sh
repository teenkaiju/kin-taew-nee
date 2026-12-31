#!/usr/bin/env bash
# หน้ามือถือทุกหน้าและทุกแผ่นตามบทบาท + รับหลายออเดอร์พร้อมกัน + เช็กว่าเสียงดังจริง (PhoneTests.swift) · ภาพลง shots/phone
set -uo pipefail
OUT="$PWD/shots/phone"
mkdir -p "$OUT"
export CI=1 WRANGLER_SEND_METRICS=false
sql() { npx wrangler d1 execute kin-taew-nee --local -c wrangler.ci.jsonc "$@" > seed-phone.log 2>&1 || { tail -20 seed-phone.log; exit 1; }; }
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
  -derivedDataPath ios-shop/build CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY=- -only-testing:KinTaewNeeShopUITests/PhoneTests/testDiag test-without-building > phone.log 2>&1
CODE=$?
grep -E "error:|^Test Case.*(passed|failed)" phone.log | sort -u | head -60
[ $CODE = 0 ] || tail -20 phone.log
grep -E "DIAG" phone.log | head -5
exit 0
