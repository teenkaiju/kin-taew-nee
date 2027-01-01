#!/usr/bin/env bash
# เปิดแอปร้านค้าในเครื่องจำลองทีละหน้า ถ่ายภาพ และเช็กว่าอ่านข้อมูลจากหลังบ้านได้ครบ ไม่แครช
set -uo pipefail
APK=${APK:-android-shop-native/app/build/outputs/apk/debug/app-debug.apk}
PKG=com.kintaewnee.shop
mkdir -p shots
FAIL=0
adb install -r "$APK" || exit 1
adb logcat -G 8M
adb logcat -c
open_page() { # ชื่อไฟล์ หน้า วินาทีที่รอ [ตัวเลือกเพิ่ม]
  local name=$1 page=$2 wait=$3; shift 3
  adb shell am force-stop $PKG
  adb shell "am start -W -n $PKG/.MainActivity --es ktn.api_base http://10.0.2.2:8787/api --es ktn.open '$page' $*" > /dev/null || FAIL=1
  sleep "$wait"
  adb exec-out screencap -p > "shots/$name.png"
  # พิมพ์ข้อความบนจอลง log ไว้ตรวจว่าแต่ละหน้าขึ้นครบโดยไม่ต้องโหลดภาพ
  if adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1 && adb pull /sdcard/ui.xml "shots/$name.xml" > /dev/null 2>&1; then
    python3 android-shop-native/ci-texts.py "$name" "shots/$name.xml" || FAIL=1
  fi
  adb shell pidof $PKG > /dev/null || { echo "::error::แอปปิดเองที่หน้า $page"; FAIL=1; }
}
open_page 00-login orders 12
LOGIN="--es ktn.demo_email shop1 --es ktn.demo_password 1234"
i=1
for page in orders chat "?chat=ci-o2" menu more notifications refunds problems reviews promos discounts report payback tokens staff settings holidays tables support ads; do
  open_page "$(printf %02d $i)-$(echo "$page" | tr -dc a-z0-9)" "$page" 8 "$LOGIN"
  i=$((i + 1))
done
# เลื่อนดูการ์ดออเดอร์ และเปิดแผ่นสร้างโปร
open_page 30-orders orders 8 "$LOGIN"
adb shell input swipe 500 1600 500 500 250; sleep 2
adb exec-out screencap -p > shots/31-orders-scrolled.png
# กดปุ่มจริง: ยืนยันเงิน ทำเสร็จ แชท เมนูหมด ออกคิว แล้วถามหลังบ้านว่าบันทึกจริง
scripts/ci-shop-verify.sh before || FAIL=1
python3 android-shop-native/ci-flow.py || FAIL=1
[ "$(adb get-state 2> /dev/null)" = device ] || exit 1
scripts/ci-shop-verify.sh after || FAIL=1
# พนักงาน: หน้าร้าน/ครัว (shop4) และพนักงานส่ง (shop5) ดู seed-ci-shop.sql
for page in orders chat menu more; do open_page "50-front-$page" "$page" 8 "--es ktn.demo_email shop4 --es ktn.demo_password 1234"; done
for page in orders more; do open_page "60-courier-$page" "$page" 8 "--es ktn.demo_email shop5 --es ktn.demo_password 1234"; done
# แอปร้านมีโหมดสว่างอย่างเดียว: เครื่องตั้งโหมดมืดก็ต้องยังสว่าง
adb shell cmd uimode night yes
open_page 40-orders-system-dark orders 8 "$LOGIN"
adb shell cmd uimode night no
adb logcat -d | grep -E "KTN-" | sed 's/^.*KTN-/KTN-/' | sort -u | head -40 > shots/errors.txt
if [ -s shots/errors.txt ]; then cat shots/errors.txt; echo "::error::แอปอ่านข้อมูลบางหน้าไม่ได้"; FAIL=1; fi
if [ "$(adb logcat -d | grep -c "FATAL EXCEPTION")" -gt 0 ]; then adb logcat -d | grep -E "FATAL EXCEPTION" -A 25 | head -150; FAIL=1; fi
exit $FAIL
