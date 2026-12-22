#!/usr/bin/env bash
# เปิดทุกหน้าบนจอขนาดแท็บเล็ต (800×1280dp) ทั้งแนวตั้งและแนวนอน แล้วลองหน้าต่างแคบแบบแบ่งครึ่งจอ
# ปรับขนาดจอของเครื่องจำลองตัวเดิมด้วย wm size จึงไม่ต้องเปิดเครื่องใหม่
set -uo pipefail
APK=android-shop-native/app/build/outputs/apk/debug/app-debug.apk
PKG=com.kintaewnee.shop
OUT=shots/tablet
mkdir -p "$OUT"
FAIL=0
adb install -r "$APK" > /dev/null || exit 1
adb logcat -c
adb shell cmd uimode night no > /dev/null
adb shell settings put system accelerometer_rotation 0
size() { adb shell wm size "$1"; adb shell wm density "$2"; sleep 3; }
turn() { adb shell settings put system user_rotation "$1"; sleep 3; }
shot() { adb exec-out screencap -p > "$OUT/$1.png"; adb shell pidof $PKG > /dev/null || { echo "::error::แอปปิดเองที่ $1"; FAIL=1; }; }
open_page() { # หน้า บัญชี
  adb shell am force-stop $PKG
  adb shell "am start -W -n $PKG/.MainActivity --es ktn.api_base http://10.0.2.2:8787/api --es ktn.open '$1' --es ktn.demo_email '${2:-shop1}' --es ktn.demo_password 1234" > /dev/null || FAIL=1
  sleep 7
}
both() { # ชื่อไฟล์ หน้า บัญชี
  turn 0; open_page "$2" "${3:-shop1}"; shot "$1-p"; turn 1; shot "$1-l"
}
size 1600x2560 320
turn 0
adb shell am force-stop $PKG
adb shell "am start -W -n $PKG/.MainActivity --es ktn.api_base http://10.0.2.2:8787/api" > /dev/null; sleep 8
shot 00-login-p; turn 1; shot 00-login-l
i=1
for page in orders chat "?chat=ci-o2" menu more notifications refunds problems reviews promos discounts report payback tokens staff settings holidays tables support; do
  both "$(printf %02d $i)-$(echo "$page" | tr -dc a-z0-9)" "$page"
  i=$((i + 1))
done
both 50-front-orders orders shop4
both 60-courier orders shop5
# แบ่งครึ่งจอ: หน้าต่างกว้าง 400dp ต้องเป็นหน้าแบบมือถือ
turn 0; size 800x2560 320; open_page orders; shot 70-narrow
# มือถือตะแคงเตี้ยเกินไป ต้องยังเป็นหน้าแบบมือถือ
size reset reset; turn 1; open_page orders; shot 71-phone-landscape
turn 0
adb logcat -d | grep -E "KTN-" | sed 's/^.*KTN-/KTN-/' | sort -u | head -20 > "$OUT/errors.txt"
[ -s "$OUT/errors.txt" ] && { cat "$OUT/errors.txt"; echo "::error::แอปอ่านข้อมูลบางหน้าไม่ได้"; FAIL=1; }
if [ "$(adb logcat -d | grep -c "FATAL EXCEPTION")" -gt 0 ]; then adb logcat -d | grep -E "FATAL EXCEPTION" -A 25 | head -100; FAIL=1; fi
exit $FAIL
