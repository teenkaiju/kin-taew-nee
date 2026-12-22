#!/usr/bin/env bash
# ใช้ใน GitHub Actions: ติดตั้ง APK ลงอีมูเลเตอร์ เปิดแอป ถ่ายภาพหน้าจอ และตรวจว่าแอปไม่แครช
set -euo pipefail
APK=android/customer/app/build/outputs/apk/debug/app-debug.apk
PKG=com.kintaewnee.customer
mkdir -p shots
adb install -r "$APK"
adb logcat -c
# เปิดครั้งแรก: หน้าต้อนรับ
adb shell am start -W -n "$PKG/.MainActivity"
sleep 10
adb exec-out screencap -p > shots/1-welcome.png
# เปิดใหม่แบบข้ามหน้าต้อนรับ (เฉพาะแอป debug): หน้าแรกพร้อมรายชื่อร้านจาก API จริง
adb shell am force-stop "$PKG"
adb shell am start -W -n "$PKG/.MainActivity" --ez ktn.skip_welcome true
sleep 15
adb exec-out screencap -p > shots/2-home.png
# แท็บอื่น ๆ (แตะแถบล่าง: หาตำแหน่งจากขนาดจอ)
read -r W H < <(adb shell wm size | sed -E 's/.* ([0-9]+)x([0-9]+).*/\1 \2/')
Y=$((H - H / 30))
i=3
for n in 1 2 3 4; do
  X=$((W * (2 * n + 1) / 10))
  adb shell input tap "$X" "$Y"
  sleep 4
  adb exec-out screencap -p > "shots/$i-tab$n.png"
  i=$((i + 1))
done
# แอปยังทำงานอยู่ (ไม่แครช)
if ! adb shell pidof "$PKG" > /dev/null; then
  echo "แอปปิดตัวเอง"
  adb logcat -d | grep -E "AndroidRuntime|FATAL" -A 30 | head -120
  exit 1
fi
adb logcat -d | grep -E "FATAL EXCEPTION" -A 30 | head -80 || true
