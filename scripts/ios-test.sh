#!/usr/bin/env bash
# รันเทสต์ iOS ชุดเดียวแล้วบอกความคืบหน้าทีละข้อ (ใช้จาก ios/ci-tablet.sh และ ios-shop/ci-*.sh หลัง build-for-testing)
# ข้อไหนค้างเกิน 10 นาที (ปกตินานสุดราว 4 นาที) = ไม่ผ่านพร้อมชื่อข้อนั้น แล้วไปข้อถัดไป · เดิมค้างทั้งงานจนหมดเวลาโดยไม่บอกว่าข้อไหน
# scripts/ios-test.sh <ไฟล์ log> <โฟลเดอร์แอป> <ชื่อโปรเจกต์> <รหัสเครื่องจำลอง> <ชุดเทสต์>
set -uo pipefail
LOG=$1 DIR=$2 APP=$3 DEVICE=$4 SUITE=$5
xcodebuild -project "$DIR/$APP.xcodeproj" -scheme "$APP" -destination "id=$DEVICE" -derivedDataPath "$DIR/build" \
  CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY=- -only-testing:"${APP}UITests/$SUITE" \
  -test-timeouts-enabled YES -default-test-execution-time-allowance 600 -maximum-test-execution-time-allowance 600 \
  test-without-building 2>&1 | tee "$LOG" | { grep --line-buffered -E "^Test Case" || true; }
CODE=${PIPESTATUS[0]}
grep -E "error:" "$LOG" | sort -u | head -60
[ "$CODE" = 0 ] || tail -20 "$LOG"
exit "$CODE"
