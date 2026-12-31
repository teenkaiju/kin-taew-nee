#!/usr/bin/env bash
# เปิดหน้าหลักทุกหน้าของแอปลูกค้าบนจอขนาดแท็บเล็ต (800×1280dp) ทั้งแนวตั้งและแนวนอน + หน้าต่างแคบ + มือถือ
# ต่อกับหลังบ้านในเครื่อง (scripts/ci-shop-backend.sh) · ปรับจอเครื่องจำลองตัวเดิมด้วย wm size (ให้ด้านละไม่เกิน 1920px จึงใช้ 240dpi)
set -uo pipefail
APK=android-native/app/build/outputs/apk/debug/app-debug.apk
PKG=com.kintaewnee.customer
OUT=shots/tablet
mkdir -p "$OUT"
FAIL=0
adb install -r "$APK" > /dev/null || exit 1
adb logcat -c
# กล่อง "ไม่ตอบสนอง" ของระบบ (เช่น หน้าหลักของเครื่องจำลอง) บังแอปทั้งรอบ · แอปเราค้างเช็กจาก logcat ตอนท้าย
adb shell settings put global hide_error_dialogs 1
adb shell cmd uimode night no > /dev/null
bad() { echo "::error::$1"; FAIL=1; }
size() { adb shell wm size "$1"; adb shell wm density "$2"; sleep 3; }
turn() { if [ "$1" = l ]; then adb shell wm size 1920x1200; else adb shell wm size 1200x1920; fi; sleep 3; }
# ภาพต้องได้ขนาดตามแนวที่ตั้ง (กันกรณีเครื่องจำลองย่อจอให้เอง)
check() {
  local want got
  case "$1" in *-p) want=1200x1920 ;; *-l) want=1920x1200 ;; *) return ;; esac
  got=$(python3 -c "import struct,sys; print('%dx%d' % struct.unpack('>II', open(sys.argv[1],'rb').read(24)[16:24]))" "$OUT/$1.png")
  [ "$got" = "$want" ] || bad "ภาพ $1 ได้ขนาด $got ไม่ใช่ $want"
}
shot() { adb exec-out screencap -p > "$OUT/$1.png"; check "$1"; adb shell pidof $PKG > /dev/null || bad "แอปปิดเองที่ $1"; }
both() { shot "$1-p"; turn l; shot "$1-l"; turn p; }
launch() { # ตัวเลือกเพิ่ม เช่น --ei ktn.tab 2 หรือ --es url /orders/ci-o2
  # เครื่องจำลองดับกลางทาง: จบเลย ไม่งั้นรอเครื่องจนครบ 40 นาที
  [ "$(adb get-state 2> /dev/null)" = device ] || { echo "::error::เครื่องจำลองดับ รันงานนี้ใหม่"; exit 1; }
  adb shell am force-stop $PKG
  adb shell am start -W -n $PKG/.MainActivity --es ktn.origin http://10.0.2.2:8787 --ez ktn.skip_welcome true "$@" > /dev/null || bad "เปิดแอปไม่ได้"
  sleep 8
}
login() { launch --es ktn.demo_email 1234 --es ktn.demo_password 1234 "$@"; }
# แตะสิ่งที่มีข้อความหรือคำอธิบายขึ้นต้นด้วยคำที่ให้ (last = ตัวสุดท้าย)
tap() {
  local at
  for _ in 1 2 3; do
    adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1; adb pull /sdcard/ui.xml ui.xml > /dev/null 2>&1
    at=$(python3 - "$1" "${2:-first}" <<'PY'
import re, sys, xml.etree.ElementTree as ET
want, which = sys.argv[1], sys.argv[2]
hits = []
for n in ET.parse("ui.xml").iter("node"):
    if n.get("text", "").startswith(want) or n.get("content-desc", "").startswith(want):
        x1, y1, x2, y2 = map(int, re.findall(r"\d+", n.get("bounds")))
        if x2 > x1 and y2 > y1: hits.append(((x1 + x2) // 2, (y1 + y2) // 2))
if hits: print(*(hits[-1] if which == "last" else hits[0]))
PY
    )
    [ -n "$at" ] && { adb shell input tap $at; sleep "${3:-3}"; return; }
    sleep 2
  done
  bad "ไม่เจอ \"$1\" บนหน้าจอ"
}

# ต้องเห็นข้อความนี้บนจอ
see() {
  for _ in 1 2 3 4; do
    adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1; adb pull /sdcard/ui.xml ui.xml > /dev/null 2>&1
    grep -qF "$1" ui.xml && return
    sleep 3
  done
  bad "บนจอไม่มี \"$1\" (${2:-})"
}

size 1200x1920 240
launch; both 40-signedout-home
launch --ei ktn.tab 4; both 41-signedout-account
login; both 01-home
login --ei ktn.tab 1; both 02-spin
# ออเดอร์: เปิดมาเจอใบที่พร้อมรับก่อน แล้วสลับไปใบที่กำลังส่งและกำลังทำ
login --ei ktn.tab 2; see "อาหารพร้อมแล้ว" "ใบที่พร้อมรับ"; both 03-orders
tap "#A122"; see "แชทกับร้าน" "ใบที่กำลังส่ง"; both 03-orders-delivering
tap "#A102"; see "ร้านกำลังทำ" "ใบที่กำลังทำ"; both 03-orders-cooking
login --ei ktn.tab 3; both 04-chats
tap "ข้าวมันไก่ป้าแดง"; both 05-chatroom
tap "ทีมงานกินแถวนี้"; see "เปลี่ยนเบอร์โทรในบัญชีตรงไหน" "ห้องทีมงาน"; both 05b-team
login --ei ktn.tab 4; both 06-account
i=1
for row in "ร้านและเมนูโปรด" "ที่อยู่ที่บันทึกไว้" "ข้อมูลการกิน" "ประวัติการจ่าย" "ตั้งค่า"; do
  tap "$row"; both "07-account-$i"; i=$((i + 1))
done
# ร้าน: ใส่ตะกร้าแล้วสั่งจากช่องขวาได้เลย ไปหน้าจ่ายเงินที่มี QR
login --es url /shops/demo-shop-4; both 20-shop
tap "เพิ่ม ไข่เจียวหมูสับ"; tap "เพิ่ม ข้าว"; both 21-options
adb shell input keyevent BACK; sleep 2; both 22-cart
tap "ร้านส่ง"; sleep 4; both 23-cart-delivery
tap "ใส่โค้ดส่วนลด"; shot 24-code-p; adb shell input keyevent BACK; sleep 2
tap "รับที่ร้าน"; sleep 3; tap "ไปจ่ายเงิน" first 8; see "ยอดที่ต้องโอน" "หน้าจ่ายเงิน"; see "แนบสลิป" "ช่องแนบสลิป"; both 25-pay
tap "กลับ"; see "ค้นหาในร้าน" "กลับหน้าร้าน"
login --es url /notifications; both 26-notifications
# แบ่งครึ่งจอ: หน้าต่างกว้าง 400dp ต้องเป็นหน้าแบบมือถือ
size 600x1920 240; login; shot 30-narrow-home; login --ei ktn.tab 2; shot 31-narrow-orders
# มือถือ: หน้าตาเดิม และล็อกแนวตั้ง
size 1080x1920 420
login; shot 50-phone-home; login --ei ktn.tab 2; shot 51-phone-orders; login --ei ktn.tab 4; shot 52-phone-account
login --es url /shops/demo-shop-4; shot 53-phone-shop; adb shell input swipe 540 1500 540 500; sleep 3; tap "เพิ่ม ไข่เจียวหมูสับ"; tap "ดูตะกร้า"; shot 54-phone-checkout
size reset reset
if adb logcat -d | grep -E "ANR in com.kintaewnee.customer" -A 12; then echo "::error::แอปค้าง (ANR)"; FAIL=1; fi
if [ "$(adb logcat -d | grep -c "FATAL EXCEPTION")" -gt 0 ]; then adb logcat -d | grep -E "FATAL EXCEPTION" -A 25 | head -100; FAIL=1; fi
exit $FAIL
