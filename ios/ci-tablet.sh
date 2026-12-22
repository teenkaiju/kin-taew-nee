#!/usr/bin/env bash
# เปิดทุกหน้าหลักของแอปลูกค้าในเครื่องจำลอง (KinTaewNeeUITests/TabletTests.swift) · ใช้หลัง build-for-testing และ scripts/ci-shop-backend.sh
# bash ios/ci-tablet.sh iPad  = แนวตั้ง+แนวนอน ลง shots/iPad   ·   bash ios/ci-tablet.sh iPhone = ลง shots/iPhone
set -uo pipefail
KIND=${1:-iPad}
OUT="$PWD/shots/$KIND"
mkdir -p "$OUT"
DEVICE=$(xcrun simctl list devices available -j | python3 -c "
import json,sys
kind=sys.argv[1]
d=json.load(sys.stdin)['devices']
all=[x for k in sorted(d, reverse=True) if 'iOS' in k for x in d[k] if x['name'].startswith(kind)]
print(next((x for x in all if '11-inch' in x['name']), all[0])['udid'])" "$KIND")
xcrun simctl boot "$DEVICE" 2> /dev/null
xcrun simctl bootstatus "$DEVICE" -b > /dev/null
TEST_RUNNER_SHOTS="$OUT" xcodebuild -project ios/KinTaewNee.xcodeproj -scheme KinTaewNee -destination "id=$DEVICE" \
  -derivedDataPath ios/build CODE_SIGNING_ALLOWED=NO -only-testing:KinTaewNeeUITests/TabletTests test-without-building > "$KIND.log" 2>&1
CODE=$?
grep -E "error:|^Test Case.*(passed|failed|skipped)" "$KIND.log" | sort -u | head -60
[ $CODE = 0 ] || tail -20 "$KIND.log"
xcrun simctl shutdown "$DEVICE"
exit $CODE
