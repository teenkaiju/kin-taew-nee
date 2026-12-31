#!/usr/bin/env bash
# เปิดทุกหน้าหลักของแอปลูกค้าในเครื่องจำลอง (KinTaewNeeUITests/TabletTests.swift) · ใช้หลัง build-for-testing และ scripts/ci-shop-backend.sh
# iPhone ใช้ PhoneTests.swift · SHOT_SUFFIX ต่อท้ายชื่อภาพ (เช่น -dark หลังตั้ง simctl ui appearance dark)
# bash ios/ci-tablet.sh iPad  = แนวตั้ง+แนวนอน ลง shots/iPad   ·   bash ios/ci-tablet.sh iPhone = ลง shots/iPhone
set -uo pipefail
KIND=${1:-iPad}
OUT="$PWD/shots/$KIND"
mkdir -p "$OUT"
# SIM_ID = เครื่องจำลองที่ scripts/mac-test.sh สร้างไว้
DEVICE=${SIM_ID:-}
[ -n "$DEVICE" ] || DEVICE=$(xcrun simctl list devices available -j | python3 -c "
import json,sys
kind=sys.argv[1]
d=json.load(sys.stdin)['devices']
all=[x for k in sorted(d, reverse=True) if 'iOS' in k for x in d[k] if x['name'].startswith(kind)]
print(next((x for x in all if '11-inch' in x['name']), all[0])['udid'])" "$KIND")
# เครื่องของ GitHub เท่านั้น: ล้างเครื่องจำลอง ไม่ให้การเข้าระบบจากขั้นก่อนหน้าค้างมาถึงข้อที่ทดสอบตอนยังไม่เข้าระบบ
[ "${CI:-}" = true ] && [ "$KIND" = iPhone ] && { xcrun simctl shutdown "$DEVICE" 2> /dev/null; xcrun simctl erase "$DEVICE"; }
xcrun simctl boot "$DEVICE" 2> /dev/null
xcrun simctl bootstatus "$DEVICE" -b > /dev/null
SUITE=TabletTests
[ "$KIND" = iPhone ] && SUITE=PhoneTests
[ -n "${LOOK:-}" ] && xcrun simctl ui "$DEVICE" appearance "$LOOK"
TEST_RUNNER_SHOTS="$OUT" TEST_RUNNER_SHOT_SUFFIX="${SHOT_SUFFIX:-}" xcodebuild -project ios/KinTaewNee.xcodeproj -scheme KinTaewNee -destination "id=$DEVICE" \
  -derivedDataPath ios/build CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY=- -only-testing:KinTaewNeeUITests/$SUITE test-without-building > "$KIND.log" 2>&1
CODE=$?
grep -E "error:|^Test Case.*(passed|failed|skipped)" "$KIND.log" | sort -u | head -60
[ $CODE = 0 ] || tail -20 "$KIND.log"
# ไม่ผ่าน: แจ้งเตือนสดเริ่มหรือไม่เริ่มเพราะอะไร (LiveOrders.trace)
[ $CODE = 0 ] || xcrun simctl spawn "$DEVICE" log show --last 30m --style compact --predicate 'eventMessage CONTAINS "KTN-LIVE"' 2> /dev/null | grep -oE "KTN-LIVE .*" | uniq -c | tail -30
xcrun simctl shutdown "$DEVICE"
exit $CODE
