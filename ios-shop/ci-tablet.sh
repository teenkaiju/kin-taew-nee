#!/usr/bin/env bash
# เปิดทุกหน้าบน iPad ในเครื่องจำลอง ทั้งแนวตั้งและแนวนอน (KinTaewNeeShopUITests/TabletTests.swift) · ภาพลง shots/tablet
set -uo pipefail
OUT="$PWD/shots/tablet"
mkdir -p "$OUT"
# ออเดอร์หลายใบพร้อมกัน (เทสต์ iPhone ก่อนหน้านี้กดออเดอร์เดิมไปแล้ว)
for n in 1 2 3; do
  CI=1 WRANGLER_SEND_METRICS=false npx wrangler d1 execute kin-taew-nee --local -c wrangler.ci.jsonc --file scripts/db/seed-ci-tablet.sql > seed-tablet.log 2>&1 && break
  tail -20 seed-tablet.log
  [ "$n" -lt 3 ] || exit 1
  sleep 5
done
# SIM_ID = เครื่องจำลองที่ scripts/mac-test.sh สร้างไว้
DEVICE=${SIM_ID:-}
[ -n "$DEVICE" ] || DEVICE=$(xcrun simctl list devices available -j | python3 -c "
import json,sys
d=json.load(sys.stdin)['devices']
pads=[x for k in sorted(d, reverse=True) if 'iOS' in k for x in d[k] if x['name'].startswith('iPad')]
print(next((x for x in pads if '11-inch' in x['name']), pads[0])['udid'])")
[ -n "${SIM_ID:-}" ] || xcrun simctl shutdown all 2> /dev/null
xcrun simctl boot "$DEVICE" && xcrun simctl bootstatus "$DEVICE" -b > /dev/null
TEST_RUNNER_SHOTS="$OUT" xcodebuild -project ios-shop/KinTaewNeeShop.xcodeproj -scheme KinTaewNeeShop -destination "id=$DEVICE" \
  -derivedDataPath ios-shop/build CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY=- -only-testing:KinTaewNeeShopUITests/TabletTests test-without-building > tablet.log 2>&1
CODE=$?
grep -E "error:|^Test Case.*(passed|failed)" tablet.log | sort -u | head -60
[ $CODE = 0 ] || tail -20 tablet.log
exit $CODE
