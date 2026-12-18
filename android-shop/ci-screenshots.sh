#!/usr/bin/env bash
# ใช้ใน GitHub Actions: ติดตั้ง APK แอปร้านค้าลงอีมูเลเตอร์ เปิดแอป ถ่ายภาพหน้าจอ (หน้าเปิดแอป + หน้าเว็บร้านที่ยังไม่ล็อกอิน) ตรวจว่าไม่แครช
set -euo pipefail
APK=$(ls android-shop/app/build/outputs/apk/debug/*.apk | head -1)
PKG=com.kintaewnee.shop
mkdir -p shots
adb install -r "$APK"
adb logcat -c
adb shell input keyevent KEYCODE_HOME
sleep 2
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 > /dev/null
sleep 1
adb exec-out screencap -p > shots/1-launch.png
sleep 20
adb exec-out screencap -p > shots/2-open.png
sleep 10
adb exec-out screencap -p > shots/3-open-later.png
adb shell dumpsys activity activities | grep -E "mResumedActivity|topResumedActivity" | head -3 || true
adb logcat -d | grep -E "FATAL EXCEPTION" -A 30 | head -80 || true
