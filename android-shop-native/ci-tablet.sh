#!/usr/bin/env bash
# เปิดทุกหน้าบนจอขนาดแท็บเล็ต (800×1280dp) ทั้งแนวตั้งและแนวนอน แล้วลองหน้าต่างแคบแบบแบ่งครึ่งจอ
# ปรับขนาดจอของเครื่องจำลองตัวเดิมด้วย wm size จึงไม่ต้องเปิดเครื่องใหม่ (เครื่องจำลองให้ด้านละไม่เกิน 1920px จึงใช้ 240dpi)
set -uo pipefail
APK=android-shop-native/app/build/outputs/apk/debug/app-debug.apk
PKG=com.kintaewnee.shop
OUT=shots/tablet
mkdir -p "$OUT"
# ออเดอร์หลายใบพร้อมกัน (เทสต์มือถือก่อนหน้านี้กดออเดอร์เดิมไปแล้ว)
CI=1 WRANGLER_SEND_METRICS=false npx wrangler d1 execute kin-taew-nee --local -c wrangler.ci.jsonc --file scripts/db/seed-ci-tablet.sql > seed-tablet.log 2>&1 || { tail -20 seed-tablet.log; exit 1; }
FAIL=0
adb install -r "$APK" > /dev/null || exit 1
adb shell pm grant com.kintaewnee.shop android.permission.POST_NOTIFICATIONS
adb logcat -c
# กล่อง "ไม่ตอบสนอง" ของระบบ (เช่น หน้าหลักของเครื่องจำลอง) บังแอปทั้งรอบ · แอปเราค้างเช็กจาก logcat ตอนท้าย
adb shell settings put global hide_error_dialogs 1
adb shell cmd uimode night no > /dev/null
size() { adb shell wm size "$1"; adb shell wm density "$2"; sleep 3; }
# สลับแนวด้วยการสลับกว้าง/สูงของจอตอนแอปเปิดอยู่ (แอปได้รับ configuration change แบบเดียวกับหมุนจอ)
turn() { if [ "$1" = 1 ]; then adb shell wm size 1920x1200; else adb shell wm size 1200x1920; fi; sleep 3; }
# ภาพต้องได้ขนาดตามแนวที่ตั้ง (กันกรณีเครื่องจำลองย่อจอให้เอง)
check() {
  local want; case "$1" in *-p) want=1200x1920 ;; *-l) want=1920x1200 ;; *) return ;; esac
  local got; got=$(python3 -c "import struct,sys; print('%dx%d' % struct.unpack('>II', open(sys.argv[1],'rb').read(24)[16:24]))" "$OUT/$1.png")
  [ "$got" = "$want" ] || { echo "::error::ภาพ $1 ได้ขนาด $got ไม่ใช่ $want"; FAIL=1; }
}
shot() { adb exec-out screencap -p > "$OUT/$1.png"; check "$1"; adb shell pidof $PKG > /dev/null || { echo "::error::แอปปิดเองที่ $1"; FAIL=1; }; }
open_page() { # หน้า บัญชี ตัวเลือกเพิ่ม
  adb shell am force-stop $PKG
  adb shell "am start -W -n $PKG/.MainActivity --es ktn.api_base http://10.0.2.2:8787/api --es ktn.open '$1' --es ktn.demo_email '${2:-shop1}' --es ktn.demo_password 1234 ${3:-}" > /dev/null || FAIL=1
  sleep 7
}
both() { # ชื่อไฟล์ หน้า บัญชี ตัวเลือกเพิ่ม
  turn 0; open_page "$2" "${3:-shop1}" "${4:-}"; shot "$1-p"; turn 1; shot "$1-l"
}
size 1200x1920 240
adb shell am force-stop $PKG
adb shell "am start -W -n $PKG/.MainActivity --es ktn.api_base http://10.0.2.2:8787/api" > /dev/null; sleep 8
shot 00-login-p; turn 1; shot 00-login-l
i=1
for page in orders chat "?chat=ci-o2" menu more notifications refunds problems reviews promos discounts report payback tokens staff settings holidays tables support ads; do
  both "$(printf %02d $i)-$(echo "$page" | tr -dc a-z0-9)" "$page"
  i=$((i + 1))
done
both 20-new orders shop1 "--es ktn.new_order 1"
both 21-slip slip=ci-t3
both 30-offline orders shop1 "--es ktn.offline 1"
both 50-front-orders orders shop4
both 51-front-menu menu shop4
both 52-front-account more shop4
both 60-courier orders shop5
both 61-courier-account more shop5
# กดปุ่มจริง (เริ่มแนวนอน)
turn 1; python3 android-shop-native/ci-tablet-flow.py || FAIL=1
# แบ่งครึ่งจอ: หน้าต่างกว้าง 400dp ต้องเป็นหน้าแบบมือถือ
size 600x1920 240; open_page orders; shot 70-narrow
# มือถือตะแคงเตี้ยเกินไป ต้องยังเป็นหน้าแบบมือถือ
size 1920x864 336; open_page orders; shot 71-phone-landscape
size reset reset
adb logcat -d | grep -E "KTN-" | sed 's/^.*KTN-/KTN-/' | sort -u | head -20 > "$OUT/errors.txt"
[ -s "$OUT/errors.txt" ] && { cat "$OUT/errors.txt"; echo "::error::แอปอ่านข้อมูลบางหน้าไม่ได้"; FAIL=1; }
if adb logcat -d | grep -E "ANR in com.kintaewnee.shop" -A 12; then echo "::error::แอปค้าง (ANR)"; FAIL=1; fi
if [ "$(adb logcat -d | grep -c "FATAL EXCEPTION")" -gt 0 ]; then adb logcat -d | grep -E "FATAL EXCEPTION" -A 25 | head -100; FAIL=1; fi
exit $FAIL
