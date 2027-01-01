#!/usr/bin/env bash
# เปิดหน้ามือถือชุดใหม่ (แบบ M-*) ทีละหน้า ถ่ายภาพ และเช็กของสำคัญของแต่ละหน้า (คู่กับ ios/KinTaewNeeUITests/PhoneTests.swift)
# ต่อหลังบ้านในเครื่อง + seed-ci-customer.sql + seed-ci-customer-phone.sql · LOOK=dark ถ่ายโหมดมืด · PART=1..3 แบ่งรันหลายเครื่อง
set -uo pipefail
APK=${APK:-android-native/app/build/outputs/apk/debug/app-debug.apk}
PKG=com.kintaewnee.customer
OUT=shots/phone${LOOK:+-$LOOK}
PART=${PART:-all}
mkdir -p "$OUT"
FAIL=0
adb install -r "$APK" > /dev/null || exit 1
adb logcat -c
# กล่อง "ไม่ตอบสนอง" ของระบบ (เช่น หน้าหลักของเครื่องจำลอง) บังแอปทั้งรอบ · แอปเราค้างเช็กจาก logcat ตอนท้าย
adb shell settings put global hide_error_dialogs 1
adb shell cmd uimode night "$([ "${LOOK:-}" = dark ] && echo yes || echo no)" > /dev/null
# 390x845dp แบบเดียวกับแบบร่าง (เครื่องจำลองรับด้านละไม่เกิน 1920px)
adb shell wm size 886x1920; adb shell wm density 363; sleep 2; adb shell wm size
bad() { echo "::error::$1"; FAIL=1; }
shot() { adb exec-out screencap -p > "$OUT/$1.png"; adb shell pidof $PKG > /dev/null || bad "แอปปิดเองที่ $1"; }
launch() {
  # เครื่องจำลองดับกลางทาง: จบเลย ไม่งั้นรอเครื่องจนครบ 40 นาที
  [ "$(adb get-state 2> /dev/null)" = device ] || { echo "::error::เครื่องจำลองดับ รันงานนี้ใหม่"; exit 1; }
  adb shell am force-stop $PKG
  adb shell am start -W -n $PKG/.MainActivity --es ktn.origin http://10.0.2.2:8787 --ez ktn.skip_welcome true "$@" > /dev/null || bad "เปิดแอปไม่ได้"
  sleep 7
}
login() { launch --es ktn.demo_email 1234 --es ktn.demo_password 1234 "$@"; }
# จอที่ขยับทุกวินาที (นับถอยหลัง) อ่านไม่ได้: คืนหน้าว่าง ไม่ใช้ของเก่า
dump() { adb shell rm -f /sdcard/ui.xml; adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1; adb pull /sdcard/ui.xml ui.xml > /dev/null 2>&1 || echo "<h/>" > ui.xml; }
at() { python3 - "$1" "${2:-first}" <<'PY'
import re, sys, xml.etree.ElementTree as ET
want, which = sys.argv[1], sys.argv[2]
hits = []
for n in ET.parse("ui.xml").iter("node"):
    if n.get("text", "").startswith(want) or n.get("content-desc", "").startswith(want):
        x1, y1, x2, y2 = map(int, re.findall(r"\d+", n.get("bounds")))
        if x2 > x1 and y2 > y1: hits.append(((x1 + x2) // 2, (y1 + y2) // 2))
if hits: print(*(hits[-1] if which == "last" else hits[0]))
PY
}
# แตะสิ่งที่มีข้อความหรือคำอธิบายขึ้นต้นด้วยคำที่ให้ (last = ตัวสุดท้าย)
tap() {
  local p
  for _ in 1 2 3; do
    dump; p=$(at "$1" "${2:-first}")
    [ -n "$p" ] && { adb shell input tap $p; sleep "${3:-2}"; return; }
    sleep 1
  done
  bad "ไม่เจอ \"$1\" · บนจอ: $(texts)"
}
sees() { for _ in 1 2 3 4; do dump; [ -n "$(python3 - "$1" <<'PY'
import sys; print("y" if sys.argv[1] in open("ui.xml", encoding="utf8").read() else "")
PY
)" ] && return; sleep 1; done; bad "ไม่เห็น \"$1\" ที่ $2 · บนจอ: $(texts)"; }
texts() { python3 - <<'PY'
import xml.etree.ElementTree as ET
print(" | ".join(t for n in ET.parse("ui.xml").iter("node") if (t := (n.get("text") or n.get("content-desc") or "").replace("\n", " ")))[:700])
PY
}
# กดค้าง
hold() { local p; dump; p=$(at "$1" "${2:-first}"); [ -n "$p" ] || { bad "ไม่เจอ \"$1\" ให้กดค้าง · บนจอ: $(texts)"; return; }; adb shell input swipe $p $p 900; sleep 1; }
up() { adb shell input swipe 443 1500 443 "${1:-600}" 250; sleep 1; }
back() { adb shell input keyevent BACK; sleep 2; }
# ให้แอปเก็บกวาดหน่วยความจำเดี๋ยวนี้: ตัววาดแผนที่เล็กที่เลิกใช้ต้องถูกคืนก่อนเปิดแผนที่จริง ไม่งั้นเครื่องจำลองดับ
tidy() { adb shell "run-as $PKG kill -10 \$(pidof $PKG)" || echo "tidy ไม่ได้"; sleep 2; adb shell "run-as $PKG kill -10 \$(pidof $PKG)"; sleep 3; }
TABS=(หน้าแรก จับฉลาก ออเดอร์ แชท บัญชี)
tab() { tap "${TABS[$1]}" last 3; }

# อ่านสลิปตัวอย่างในเครื่อง: เซิร์ฟเวอร์ทดสอบไม่มีไฟล์ตัวอ่าน (เว็บจริงใส่ตอน build) จึงวางให้ก่อน
part_slip() {
  mkdir -p dist/client/ocr/7; cp node_modules/@tesseract.js-data/{tha,eng}/4.0.0_best_int/*.traineddata.gz dist/client/ocr/7/ || bad "ไม่มีไฟล์ตัวอ่านสลิป"
  for _ in $(seq 20); do [ "$(curl -s http://localhost:8787/ocr/7/tha.traineddata.gz | wc -c)" -gt 500000 ] && break; sleep 1; done
  launch --ez ktn.slip_read true; for _ in $(seq 10); do dump; grep -q "ใช้เวลา" ui.xml && break; sleep 2; done
  echo "SLIP $(texts)"; shot 08-slip-read
  sees "โอนเงิน" "อ่านไทยบนสลิป"; sees "016360120355APP08417" "อ่านเลขที่รายการบนสลิป"; sees "179.00" "อ่านยอดบนสลิป"
}
part1() {
  part_slip
  node scripts/ci-chat-photos.mjs shop2 ci-p2 4 || bad "ใส่รูปในแชทไม่ได้"
  login; sees "อาหารพร้อมแล้ว" "แถบออเดอร์หน้าแรก"; shot 01-home
  tap "ตัวกรอง"; shot 02-filter; tap "พับตัวกรอง"
  up; shot 03-home-list
  # แถวเมนูขายดีในการ์ดร้าน: แตะแล้วเปิดเมนูนั้นเลย (หลังบ้านรุ่นที่ยังไม่มี top_items ไม่มีแถวนี้)
  local top; top=$(curl -s http://127.0.0.1:8787/api/shops | python3 -c 'import json,sys; print(next((i["name"] for s in json.load(sys.stdin)["shops"] if s["is_open"] for i in s.get("top_items") or []), ""))')
  if [ -n "$top" ]; then
    for _ in 1 2 3 4; do dump; [ -n "$(at "$top")" ] && break; up; done
    tap "$top"; sees "ตะกร้า" "เมนูที่เปิดจากการ์ดร้าน"; shot 03a-home-menu-open; login
  else echo "หลังบ้านยังไม่ส่ง top_items ข้ามแถวเมนูขายดี"; fi
  for _ in 1 2; do adb shell input swipe 443 600 443 1600 300; sleep 1; done
  tap "ค้นหาร้านหรือเมนู"; sees "อีสาน" "หมวดในหน้าค้นหา"; shot 04-search; adb shell input text vulko; sleep 2; sees "ค้นหา “vulko”" "คำแนะนำระหว่างพิมพ์"; shot 05-search-typing
  tap "ล้างคำค้นหา"; tap "ก๋วยเตี๋ยว" first 3; sees "เจอ " "ผลค้นหาเป็นร้าน"; sees "ใกล้สุด" "ตัวกรองในผลค้นหา"; shot 05-search-found
  back
  login; tab 1; shot 10-spin; tap "เขย่าเลย" last; sees "ได้ร้านนี้" "ร้านที่สุ่มได้"; sees "ไม่เอาร้านนี้วันนี้" "ปุ่มข้ามร้าน"; shot 11-spin-result; tap "ตัวกรอง"; shot 12-spin-filter; back
  tab 2; sees "พร้อมรับ" "รายการออเดอร์"; shot 13-orders; tap "ที่ผ่านมา"; sees "ให้คะแนน" "ที่ผ่านมา"; shot 14-past
  tap "ให้คะแนน"; tap "5 ดาว"; tap "อร่อย" last; shot 15-review; tap "ส่งรีวิว"; sleep 1
  tab 3; sees "ก๋วยเตี๋ยวเรือลุงชัย" "รายการแชท"; shot 16-chats; tap "ข้าวมันไก่ป้าแดง"; sees "ราคาเท่าเดิม" "การ์ดเสนอเมนูแทน"; shot 17-room; tap "ตกลงเปลี่ยน" first 4; sees "เปลี่ยนเป็น" "การ์ดเสนอเมนูแทนหลังตอบ"; shot 17a-swap-done; back
  tap "ทีมงานกินแถวนี้"; sees "เปลี่ยนเบอร์โทร" "ห้องทีมงาน"; shot 17b-team; tap "พิมพ์ข้อความถึงทีมงาน"; adb shell input text ok; sleep 1; tap "ส่งข้อความ" first 4; sees 'text="ok"' "ข้อความที่เพิ่งส่งถึงทีมงาน"; shot 17c-team-sent
  # แป้นพิมพ์เปิดอยู่ = กดกลับครั้งแรกแค่ปิดแป้น
  back; dump; [ -n "$(at "พิมพ์ข้อความถึงทีมงาน" first)" ] && back
  sees "คุณ: ok" "แถวทีมงานในรายการแชท"
  # รูปในแชท: แถวเดียวไม่เกิน 3 ช่อง แตะแล้วปัดดูทุกรูป และรูปทั้งหมดในห้อง
  tap "ก๋วยเตี๋ยวเรือลุงชัย"; sees "และอีก 1 รูป" "แถวรูปในแชท"; shot 17f-photos-row; tap "รูปจากก๋วยเตี๋ยวเรือลุงชัย"; sees "จาก 4" "ตัวดูรูป"; shot 17g-photo-open
  adb shell input swipe 700 960 150 960 200; sleep 2; sees "จาก 4" "ตัวดูรูปหลังปัด"; shot 17h-photo-next; tap "ปิด"; tap "ตัวเลือกแชท"; tap "รูปในแชท"; sees "รูปในแชท" "หน้ารวมรูป"; shot 17i-photos-all; tap "ปิด"; back
  # ถามร้านก่อนสั่ง: อยู่ในรายการเดียวกัน ป้าย "ยังไม่สั่ง" · ลบฝั่งเราได้
  sees "ยังไม่ได้สั่ง" "แถวถามก่อนสั่ง"; tap "ยังไม่ได้สั่ง"; sees "ได้เลย เลือกความหวานตอนสั่งได้" "ห้องถามก่อนสั่ง"; shot 17d-ask; tap "ตัวเลือกแชท"; tap "ลบแชท"; sees "ร้านยังเห็นข้อความเดิม" "ถามก่อนลบแชท"; shot 17e-delete; tap "ยกเลิก" last; back
  tab 4; sees "จ่ายไป" "บัญชี"; shot 18-account; tap "ตั้งค่า"; sees "เสียงในแอป" "ตั้งค่า"; shot 19-settings; up 400; shot 20-settings-end; adb shell input swipe 443 600 443 1500 200; sleep 1; tap "การแจ้งเตือน"; sees "ชวนเขย่าปิ่นโตตอนเที่ยง" "หน้าการแจ้งเตือน"; shot 21-notify; back
  # อาหารพร้อมอยู่: รหัสรับขึ้นบนสุดของหน้าแจ้งเตือน
  login --es url /notifications; sees "รอคุณอยู่" "หน้าแจ้งเตือน"; sees "นำทางไปร้าน" "การ์ดอาหารพร้อมในหน้าแจ้งเตือน"; shot 21b-noti-ready; tap "ตั้งค่าแจ้งเตือน"; sees "ชวนเขย่าปิ่นโตตอนเที่ยง" "ตั้งค่าจากหน้าแจ้งเตือน"
  # เครื่องปิดแจ้งเตือนไว้: บอกบนสุดและมีปุ่มเปิด
  adb shell pm revoke $PKG android.permission.POST_NOTIFICATIONS; login --es url /notifications; tap "ตั้งค่าแจ้งเตือน"; sees "ปิดอยู่ในเครื่องนี้" "ตั้งค่าแจ้งเตือนตอนเครื่องปิดไว้"; sees "เปิดแจ้งเตือน" "ปุ่มเปิดแจ้งเตือน"; shot 21c-notify-off
  adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS
  part_charge; part_cards; part_reply; part_stickers
}
part2() {
  login --ei ktn.tab 2; tap "รอจ่ายเงิน"; sees "QR ใช้ได้อีก" "หน้าจ่ายเงิน"; sleep 2; shot 30-pay; back
  tap "พร้อมรับ"; sees "บอกรหัสนี้ที่หน้าร้าน" "หน้าพร้อมรับ"; shot 31-ready; tap "ได้รับแล้ว" first 3; sees "มื้อนี้เป็นไงบ้าง" "ให้คะแนนในหน้าออเดอร์หลังกดได้รับแล้ว"; sees "สั่งเหมือนเดิม" "ปุ่มล่างหลังได้รับแล้ว"; shot 32-received
  tap "4 ดาว"; sees "อร่อยไหม" "แผ่นให้คะแนน"; shot 33-completed; tap "ไว้ทีหลัง"; back
  tap "ข้าวมันไก่ป้าแดง"; sees "ร้านรับออเดอร์" "ขั้นของออเดอร์"; shot 34-track; up; sees "มีปัญหากับออเดอร์นี้" "แถวท้ายหน้าติดตาม"; shot 35-track-end
  login --es url /orders/ci-p4; shot 36-refund
  login --es url /notifications; sees "อาหารพร้อมแล้ว" "แจ้งเตือน"; sees "สลิปผ่านแล้ว" "แจ้งเตือน"; sees "ร้านโอนคืนแล้ว" "แจ้งเตือน"; shot 37-notifications
  part_receipts; part_live; part_widgets
  # ต้องมีแจ้งเตือนสดค้างอยู่ก่อน ไม่งั้นข้อหลังออกจากระบบไม่ได้พิสูจน์อะไร (ออเดอร์พร้อมรับที่ขึ้นไว้ตั้งแต่ part_live)
  login --ei ktn.tab 2; noted "รหัสรับ 4821" "แจ้งเตือนสดก่อนออกจากระบบ"; [ "$(live_on)" -gt 0 ] || bad "ไม่มีแจ้งเตือนสดก่อนออกจากระบบ"
  # แตะแถวก่อน แล้วแตะปุ่มยืนยันในกล่องถาม
  tab 4; tap "ตั้งค่า"; up; up; tap "ออกจากระบบ" last; sees "ออกจากระบบ?" "กล่องถามก่อนออกจากระบบ"; shot 38-logout; tap "ออกจากระบบ" last 5
  sees "เข้าระบบแล้วสั่งอาหาร" "บัญชีหลังออกจากระบบ"; shot 38a-logged-out
  [ "$(live_on)" = 0 ] || bad "ออกจากระบบแล้วแจ้งเตือนสดยังอยู่"
}
part3() {
  # เปิดครั้งแรกตอนต่อหลังบ้านไม่ได้: หน้าส้มต้องออกเอง ไปหน้าที่มีปุ่มลองใหม่
  adb shell pm clear $PKG > /dev/null; launch --es ktn.origin http://10.0.2.2:1; sees "ต่อเน็ตไม่ได้" "หน้าแรกตอนไม่มีเน็ต"; sees "ลองใหม่" "ปุ่มลองใหม่ตอนไม่มีเน็ต"; shot 46-offline
  # หลังบ้านจำรายชื่อหอไว้ 5 นาที ต้องใส่ก่อนมีหน้าไหนถาม
  places_ready
  login --es url /shops/demo-shop-4; tap "ถามร้าน"; sees "วันนี้เปิดถึงกี่โมง" "ห้องถามร้านที่ยังว่าง"; shot 39-ask-empty; back; sees "ทั้งหมด" "หน้าร้าน"; shot 40-shop
  sql "UPDATE menu_items SET options = '[{\"id\":\"g1\",\"name\":\"ขนาด\",\"min\":1,\"max\":1,\"choices\":[{\"id\":\"a\",\"name\":\"จานเล็ก\",\"price\":0},{\"id\":\"b\",\"name\":\"จานใหญ่\",\"price\":1000}]},{\"id\":\"g2\",\"name\":\"เพิ่มเติม\",\"min\":0,\"max\":2,\"choices\":[{\"id\":\"c\",\"name\":\"ไข่ต้ม\",\"price\":1000}]}]' WHERE id = 'demo-i-1-1'"
  # กดดาว = แผ่นรีวิว · ลากขึ้นสุด = หน้ารายละเอียดร้านช่วงรีวิว · กลับ = หน้าร้าน
  login --es url /shops/demo-shop-1; tap "คะแนน "; sees "แจ้งรีวิวนี้" "แผ่นรีวิว"; shot 40a-reviews; adb shell input swipe 443 420 443 120 300; sleep 2; sees "รายละเอียดร้าน" "ลากแผ่นรีวิวขึ้นสุด"; sees "แจ้งรีวิวนี้" "ช่วงรีวิวในหน้ารายละเอียด"; shot 40b-reviews-full
  back; sees "ทั้งหมด" "กลับหน้าร้านจากรีวิว"; tap "รายละเอียด"; sees "เวลาเปิดร้าน" "หน้ารายละเอียดร้าน"; sees "นำทางไปร้าน" "ที่ตั้งร้าน"; sleep 3; shot 40c-details; back; sees "ทั้งหมด" "กลับหน้าร้าน"; tidy
  # หน้าเลือกเมนู: ยังไม่เลือกหัวข้อที่ต้องเลือก ปุ่มบอกว่าขาดอะไร · เลือกครบแล้วราคารวมเปลี่ยน
  tap "เพิ่ม ข้าวมันไก่ต้ม"; sees "เลือกขนาดก่อน" "ปุ่มบอกว่ายังขาดขนาด"; shot 40d-item; tap "เลือกขนาดก่อน"; tap "จานใหญ่"; tap "ไข่ต้ม"; sees "ใส่ตะกร้า" "เลือกครบแล้ว"; shot 40e-item-picked; tap "ใส่ตะกร้า"; sees "ดูตะกร้า" "ใส่ตะกร้าจากหน้าเลือกเมนู"; shot 40f-added
  login --es url /shops/demo-shop-4; up; shot 41-shop-menu
  tap "ไข่เจียวหมูสับ"; shot 42-item; tap "ใส่ตะกร้า"; sleep 1; shot 43-shop-cart
  tap "ดูตะกร้า"; sees "ไปจ่ายเงิน" "ตะกร้า"; sees "รับอาหารแบบไหน" "วิธีรับในตะกร้า"; sleep 1; shot 44-cart; up 800; shot 45-cart-end; tap "โค้ดส่วนลด"; shot 45a-cart-code; adb shell input swipe 443 700 443 1600 150
  # ภาพแผนที่เล็กต้องวาดเสร็จก่อนเปิดแผนที่จริง: สองตัวพร้อมกันทำเครื่องจำลองของ Actions ดับ
  tap "ร้านส่ง"; shot 46-cart-delivery; sleep 8; tidy; tap "ใส่เบอร์"; sleep 5; shot 47-address
  part_places
  adb shell pm clear $PKG > /dev/null
  adb shell am start -W -n $PKG/.MainActivity --es ktn.origin http://10.0.2.2:8787 > /dev/null; sleep 8; sees "เข้าด้วย Google" "หน้าแรกสุด"; shot 50-welcome
  launch --ei ktn.tab 2; shot 51-out-orders; tab 4; shot 52-out-account
  launch; shot 53-out-home
  # ต่อหลังบ้านไม่ได้: บอกเหตุผลและมีปุ่มลองใหม่
  launch --es ktn.origin http://10.0.2.2:1 --es url /shops/demo-shop-4; sees "ต่ออินเทอร์เน็ตไม่ได้" "หน้าเน็ตหลุด"; sees "ลองใหม่" "หน้าเน็ตหลุด"; shot 54-offline
  # ตัวหนังสือใหญ่
  adb shell settings put system font_scale 1.3
  login; shot 60-large-home; tab 2; shot 61-large-orders; tab 4; shot 62-large-account; login --es url /shops/demo-shop-4; shot 63-large-shop
  adb shell settings put system font_scale 1.0
}
sql() { CI=1 WRANGLER_SEND_METRICS=false npx wrangler d1 execute kin-taew-nee --local -c wrangler.ci.jsonc --command "$1" > sql.log 2>&1 || { tail -20 sql.log; bad "แก้ข้อมูลทดสอบไม่ได้"; }; }
shade() { adb shell cmd statusbar expand-notifications; sleep 2; }
unshade() { adb shell cmd statusbar collapse; sleep 1; }
live_on() { adb shell dumpsys notification --noredact | grep -c "NotificationRecord.*$PKG.*tag=live"; }
# ข้อความในแจ้งเตือนของแอป (ใบที่นับถอยหลังทุกวินาทีอ่านจากหน้าจอไม่ได้)
noted() { for _ in 1 2 3 4 5; do adb shell dumpsys notification --noredact > noted.txt; [ "$(grep "$PKG" -A 90 noted.txt | grep -c "$1")" -gt 0 ] && return; sleep 2; done; bad "ไม่มี \"$1\" ใน $2 · ที่มี: $(grep -oE "android.(title|text)=[^(]*\([^)]*" noted.txt | sort -u | head -12 | tr '\n' ' ')"; }
# แจ้งเตือนสด: จ่ายเงินนับถอยหลัง กดกลับมาแนบสลิป QR หมดอายุเปลี่ยนขั้นเองตอนปิดแอป ปัดทิ้งแล้วไม่ขึ้นอีก
part_live() {
  sql "UPDATE orders SET status = 'ready' WHERE id = 'ci-p2'; UPDATE orders SET qr_expires_at = unixepoch() + 100 WHERE id = 'ci-p1'"
  adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS
  login --ei ktn.tab 2; sleep 2; tap "รอจ่ายเงิน" first 3; shade; noted "โอน 100฿" "แจ้งเตือนสดตอนจ่ายเงิน"; noted "รหัสรับ 4821" "แจ้งเตือนสดตอนพร้อมรับ"; noted "แนบสลิป" "ปุ่มของแจ้งเตือนสดตอนจ่ายเงิน"; shot 39a-live; unshade
  # ปุ่ม "แนบสลิป" ในแจ้งเตือนส่งลิงก์นี้มาที่แอป
  adb shell "am start -n $PKG/.MainActivity --activity-single-top --es url '/orders/ci-p1?ask=slip'" > /dev/null; sleep 4; [ "$(adb shell dumpsys activity activities | grep -ci "photopicker")" -gt 0 ] || bad "กดแนบสลิปจากแจ้งเตือนแล้วตัวเลือกรูปไม่เปิด"; shot 39b-live-picker; back
  adb shell input keyevent HOME; sleep 80; shade; sees "จ่ายแล้วแนบสลิปได้เลย" "แจ้งเตือนสดหลัง QR หมดอายุ"; shot 39c-live-expired; unshade
  sql "UPDATE orders SET qr_expires_at = unixepoch() + 3600 WHERE id = 'ci-p1'"
}
# ใบเสร็จ: รันหลังกดได้รับอาหาร A111 แล้ว · A111 มีส่วนเพิ่มในแชทที่จ่ายแล้ว 15฿ ยอดต้องนับรวม
part_receipts() {
  login --ei ktn.tab 4; up 1000; tap "ใบเสร็จ" last 3; sees "จ่ายเดือนนี้" "รายการใบเสร็จ"; sees "115฿" "ยอดในรายการต้องรวมส่วนเพิ่มในแชท"; shot 38a-receipts
  tap "เลือกเดือน"; shot 38b-receipt-months; back
  tap "115฿" last 3; sees "เพิ่มในแชท" "ใบเสร็จ"; sees "ส่วนลดโปรโมชัน" "ใบเสร็จ"; shot 38c-receipt
  tap "บันทึกรูป" first 3; [ "$(adb shell content query --uri content://media/external/images/media --projection _display_name | grep -c receipt-A111)" -gt 0 ] || bad "บันทึกรูปใบเสร็จแล้วไม่มีรูปในเครื่อง"
  adb exec-out content read --uri "content://media/external/images/media/$(adb shell content query --uri content://media/external/images/media --projection _id:_display_name | grep receipt-A111 | tail -1 | sed -E 's/.*_id=([0-9]+).*/\1/')" > "$OUT/38d-receipt-saved.png"
  python3 - "$OUT/38d-receipt-saved.png" <<'PY' || bad "รูปใบเสร็จที่บันทึกเสียหรือขนาดผิด"
import struct, sys
b = open(sys.argv[1], "rb").read()
w, h = struct.unpack(">II", b[16:24]) if b[:4] == b"\x89PNG" else (0, 0)
print("RECEIPT", w, h, len(b)); sys.exit(0 if w == 1200 and h > 900 and len(b) > 20000 else 1)
PY
  tap "แชร์" first 4; [ "$(adb shell dumpsys activity activities | grep -ci "chooser")" -gt 0 ] || bad "กดแชร์ใบเสร็จแล้วแผ่นแชร์ไม่ขึ้น"; shot 38e-receipt-share; back
  login --ei ktn.tab 3; tap "ก๋วยเตี๋ยวเรือลุงชัย"; for _ in 1 2; do adb shell input swipe 443 600 443 1500 200; done; sleep 1; sees "ดูใบเสร็จ" "การ์ดออเดอร์ที่จบแล้วในแชท"; shot 38f-chat-receipt
  tap "ดูใบเสร็จ" first 3; sees "จ่ายเมื่อ" "ใบเสร็จที่เปิดจากแชท"
  login --es url /o/ci-p4/receipt; sees "ร้านยกเลิก" "ใบเสร็จที่คืนเงินแล้ว"; shot 38g-receipt-refunded
  adb shell cmd uimode night yes > /dev/null; adb shell settings put system font_scale 1.3
  login --es url /o/ci-p2/receipt; sees "เพิ่มในแชท" "ใบเสร็จโหมดมืดตัวใหญ่"; shot 38h-receipt-dark
  adb shell settings put system font_scale 1.0; adb shell cmd uimode night "$([ "${LOOK:-}" = dark ] && echo yes || echo no)" > /dev/null
}
widgets_on() { adb shell dumpsys appwidget | sed -n '/^Widgets:/,/^Hosts:/p' | grep -c "$PKG"; }
pin_widget() {
  adb shell am start -n $PKG/.MainActivity --activity-single-top --ez ktn.pin true > /dev/null; sleep 5; shot 39g-widget-pin
  adb logcat -d -s KTN | tail -2; adb shell dumpsys window | grep mCurrentFocus; tap "Add" last 3
  adb shell input keyevent HOME; sleep 8
}
# วิดเจ็ต: ทุกแบบในหน้าเดียวทั้งสองโหมด แล้ววางของจริงบนหน้าจอโฮม
part_widgets() {
  launch --ez ktn.widgets true; sees "สั่งเหมือนเดิม" "หน้ารวมวิดเจ็ต"; shot 39d-widgets; up 300; shot 39e-widgets-end
  adb shell cmd uimode night yes > /dev/null; launch --ez ktn.widgets true; shot 39f-widgets-dark
  adb shell cmd uimode night "$([ "${LOOK:-}" = dark ] && echo yes || echo no)" > /dev/null
  login; pin_widget
  # หน้าหลักของเครื่องจำลองวางวิดเจ็ตช้าได้ และอาจวางไว้หน้าถัดไป: ยังไม่ถูกวางให้กดเพิ่มใหม่ วางแล้วให้รอหรือเลื่อนไปดู
  for _ in 1 2 3; do
    dump; grep -q "รหัสรับ 4821" ui.xml && break
    echo "WIDGET ยังไม่เห็นบนหน้าจอโฮม · วางแล้ว $(widgets_on)"
    if [ "$(widgets_on)" -gt 0 ]; then sleep 6; dump; grep -q "รหัสรับ 4821" ui.xml && break; adb shell input swipe 800 900 80 900 200; sleep 3; else pin_widget; fi
  done
  sees "รหัสรับ 4821" "วิดเจ็ตบนหน้าจอโฮม"; shot 39h-widget-home
}
# การ์ดออเดอร์ขึ้นเองและเปลี่ยนตามสถานะ · ออเดอร์จบแล้วยังแนบสลิปส่วนเพิ่มที่โอนไปแล้วได้
# ร้านขอเก็บเงินเพิ่ม: QR อยู่ในการ์ด บันทึกได้ ไม่จ่ายต้องถามก่อน · ใบที่ร้านเช็กแล้วไม่พบเงิน ดู QR อีกครั้งและแนบสลิปใหม่ได้
part_charge() {
  login --ei ktn.tab 3; tap "ข้าวมันไก่ป้าแดง"; sees "QR พร้อมเพย์ของร้าน ยอด 35฿" "QR ในการ์ด"; shot 22p-charge
  # หมายเหตุอยู่หัวการ์ด อาจเลยขอบบนของห้อง: เลื่อนขึ้นไปดูแล้วกลับลงมา
  adb shell input swipe 443 600 443 1000 400; sleep 1; sees "ค่าส่งเพิ่ม" "หมายเหตุในการ์ดเก็บเงินเพิ่ม"; adb shell input swipe 443 1000 443 500 300; sleep 1; tap "บันทึก QR"; sees "บันทึก QR ลงคลังรูปแล้ว" "บันทึก QR จากการ์ด"
  tap "ไม่จ่าย"; sees "ไม่จ่าย 35฿ ใช่ไหม" "ถามก่อนไม่จ่าย"; shot 22q-charge-ask; tap "ไม่จ่ายรายการนี้" first 4; sees "คุณไม่จ่าย 35฿" "การ์ดหลังไม่จ่าย"
  sees "ยังไม่ผ่าน" "ใบที่ร้านไม่พบเงิน"; tap "ดู QR อีกครั้ง" first 4; sees "QR พร้อมเพย์ของร้าน ยอด 20฿" "ดู QR อีกครั้ง"; shot 22r-charge-again
  sql "UPDATE order_extras SET status = 'paid', updated_at = unixepoch() WHERE id = 'ci-ch1'"
  login --ei ktn.tab 3; tap "ข้าวมันไก่ป้าแดง"; sees "จ่ายเพิ่มแล้ว 20฿" "การ์ดหลังร้านยืนยันเงิน"; shot 22s-charge-paid
}
part_cards() {
  # ห้องเลื่อนไปท้ายสุดเอง การ์ดออเดอร์อยู่บนสุด
  sql "INSERT OR REPLACE INTO order_shop_notes (id, order_id, item_id, body, author_id, created_at) VALUES ('ci-kn1', 'ci-o2', 'ci-l3', 'น้ำจิ้มแยกถุง', 'demo-owner-1', unixepoch() - 1300), ('ci-kn2', 'ci-o2', NULL, 'ขอช้อนส้อม 2 ชุด', 'demo-owner-1', unixepoch() - 1290)"
  login --ei ktn.tab 3; tap "ข้าวมันไก่ป้าแดง"; sees "ขอเพิ่มเมนู" "การ์ดขอเพิ่มเมนู"; for _ in 1 2 3 4; do adb shell input swipe 443 600 443 1500 200; done; sleep 1; sees "ออเดอร์ #A102" "การ์ดออเดอร์ที่ขึ้นเอง"; shot 22-card-order; sees "น้ำจิ้มแยกถุง" "หมายเหตุของร้านในการ์ดออเดอร์"; sees "ขอช้อนส้อม 2 ชุด" "หมายเหตุทั้งออเดอร์ในการ์ด"
  CI=1 WRANGLER_SEND_METRICS=false npx wrangler d1 execute kin-taew-nee --local -c wrangler.ci.jsonc --command "UPDATE order_extras SET status = 'accepted' WHERE id = 'ci-x1'; UPDATE orders SET status = 'completed', updated_at = unixepoch() WHERE id = 'ci-o2'" > cards.log 2>&1 || { tail -20 cards.log; bad "เตรียมคำขอเพิ่มเมนูไม่ได้"; }
  login --ei ktn.tab 3; tap "ข้าวมันไก่ป้าแดง"; sees "โอนไปแล้ว แนบสลิป" "การ์ดแนบสลิปหลังออเดอร์จบ"; shot 22a-card-late; tap "โอนไปแล้ว แนบสลิป"; sees "แนบสลิปเฉพาะที่โอนไปแล้ว" "แผ่นแนบสลิปส่วนเพิ่ม"; shot 22b-late-sheet
}
# กดค้างที่ข้อความ: ตอบกลับมีข้อความเดิมในกรอบ และยกเลิกข้อความของเรา
part_reply() {
  login --ei ktn.tab 3; tap "ข้าวมันไก่ป้าแดง"; tap "พิมพ์ข้อความถึงร้าน"; adb shell input text hello; sleep 1; tap "ส่ง" last 4
  hold "hello" last; sees "คัดลอก" "เมนูของข้อความ"; shot 22e-menu; tap "ตอบกลับ"; sees "ตอบกลับข้อความของคุณ" "แถบกำลังตอบกลับ"; shot 22f-reply
  adb shell input text again; sleep 1; tap "ส่ง" last 4; sees "ตอบกลับ คุณ: hello" "ข้อความเดิมในกรอบ"; shot 22g-replied
  hold "again" last; tap "ยกเลิกข้อความ"; sees "ร้านอาจอ่านไปแล้ว" "ถามก่อนยกเลิกข้อความ"; shot 22h-unsend-ask; tap "ยกเลิกข้อความ" last 4; sees "คุณยกเลิกข้อความแล้ว" "ข้อความที่ยกเลิก"; shot 22i-unsent
}
# ข้อความด่วนตามสถานะ (ออเดอร์จบแล้ว) และสติกเกอร์: แตะแล้วส่ง แผงยังเปิดอยู่ · กดค้างไม่มีคัดลอก · ตอบกลับสติกเกอร์ได้
part_stickers() {
  login --ei ktn.tab 3; tap "ข้าวมันไก่ป้าแดง"; sees 'text="อร่อยมาก"' "ข้อความด่วนตามสถานะ"; shot 22j-quick; tap "สติกเกอร์" last; sees "ใช้ล่าสุด" "แผงสติกเกอร์"; shot 22k-stickers
  tap "สติกเกอร์ ขอบคุณนะ" last 4; sees "ใช้ล่าสุด" "แผงต้องยังเปิดอยู่หลังส่งสติกเกอร์"; tap "ปิดสติกเกอร์"; sees "สติกเกอร์ ขอบคุณนะ" "สติกเกอร์ที่ส่งในห้อง"; shot 22l-sent
  hold "สติกเกอร์ ขอบคุณนะ" last; sees "ยกเลิกข้อความ" "เมนูของสติกเกอร์"; dump; [ -z "$(at "คัดลอก")" ] || bad "เมนูของสติกเกอร์ต้องไม่มีคัดลอก"
  tap "ตอบกลับ"; adb shell input text cute; sleep 1; tap "ส่ง" last 4; sees "ตอบกลับ คุณ: สติกเกอร์ ขอบคุณนะ" "ตอบกลับสติกเกอร์"; shot 22m-replied
  tap "สติกเกอร์" last; tap "ใช้ล่าสุด"; sees "สติกเกอร์ ขอบคุณนะ" "แท็บใช้ล่าสุด"; shot 22n-recent
}
# "สั่งจาก" เป็นชื่อหอ ตั้งชื่อที่นี่ แล้วตอนสั่งร้านเห็นชื่อสถานที่ ไม่เห็นชื่อเรียก
places_ready() {
  # ห่างจากที่อยู่ตัวอย่างที่บันทึกไว้เกิน 100 ม. ไม่งั้นขึ้นชื่อที่อยู่นั้นแทนชื่อหอ
  # ตึกทดสอบอยู่ใต้กลางแผนที่ตอนเปิดราว 50 ม. (จุดที่หมุดไปหยุดหลังลาก) ไม่งั้นได้ "ไปรษณีย์ มจพ." ที่มีในระบบ
  CI=1 WRANGLER_SEND_METRICS=false npx wrangler d1 execute kin-taew-nee --local -c wrangler.ci.jsonc --command "INSERT OR REPLACE INTO places (id, name, lat, lng, created_at) VALUES ('ci-pl1', 'หอทดสอบหลังมอ', 13.8230, 100.5160, 0), ('ci-pl3', 'ตึกทดสอบกลางมอ', 13.8192, 100.5145, 0), ('ci-pl2', 'ตึกทดสอบข้างหอ', 13.8190, 100.5145, 0)" > places.log 2>&1 || { tail -20 places.log; bad "ใส่สถานที่ทดสอบไม่ได้"; }
  # ยังไม่ให้ตำแหน่ง ไม่ได้เข้าสู่ระบบ: ปักเองบนแผนที่ได้ ชื่อขึ้นตอนปล่อยนิ้ว
  launch; tap "สั่งจาก"; sees "ใช้ตำแหน่งของฉัน" "หน้าสั่งจากตอนยังไม่ให้ตำแหน่ง"; shot 47a-place-ask
  tap "เลือกบนแผนที่เอง"; sees "แถวหลัง มจพ." "หน้าสั่งจากตอนเลือกเอง"; sleep 3; adb shell input swipe 443 760 443 690 500; sleep 4; sees "ตึกทดสอบ" "ชื่อตรงหมุดหลังเลื่อนแผนที่"; sees "เข้าสู่ระบบแล้วไม่ต้องปักใหม่" "หน้าสั่งจากตอนยังไม่เข้าสู่ระบบ"; shot 47b-place-pin
  tap "เปลี่ยน"; sees "เลือกชื่อสถานที่" "รายชื่อใกล้หมุด"; shot 47c-place-names; tap "เลือกชื่อนี้"; tap "ใช้ที่นี่" first 3; sees "ตึกทดสอบ" "สั่งจากหลังปักเอง"; shot 47d-place-used
  for p in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION; do adb shell pm grant $PKG android.permission.$p; done
  adb shell cmd location set-location-enabled true; adb emu geo fix 100.5160 13.8230 > /dev/null
}
part_places() {
  # GPS ของเครื่องจำลองใช้เวลากว่าจะได้ตำแหน่งครั้งแรก
  # แอปหาตำแหน่งตอนเปิดครั้งเดียว: ป้อนพิกัดต่อเนื่องไว้เบื้องหลัง และรอบแรกหาไม่ทันให้เปิดแอปใหม่
  while adb emu geo fix 100.5160 13.8230 > /dev/null 2>&1; do sleep 2; done & local gps=$!
  for _ in 1 2 3; do login; for _ in $(seq 10); do dump; [ -n "$(at "หอทดสอบหลังมอ")" ] && break 2; sleep 4; done; done
  kill $gps 2> /dev/null
  sees "หอทดสอบหลังมอ" "สั่งจาก"; shot 48-spot-name
  tap "สั่งจาก"; sees "ตำแหน่งตอนนี้" "รายการที่อยู่ในหน้าสั่งจาก"; shot 48a-place-list
  tap "ค้นหาชื่อสถานที่"; adb shell input text "zzqq"; sleep 4; sees "แล้วปักหมุดเอง" "ค้นหาแล้วไม่เจอ"; shot 48c-place-search; tap "กลับ"
  tap "ปักหมุดที่ใหม่" first 4; sees "หอทดสอบหลังมอ" "ชื่อตรงหมุด"; tap "ตั้งชื่อเรียก"; tap "บ้าน"; shot 48d-place-nick
  tap "ใช้ที่นี่" first 4; sees "บ้าน" "สั่งจากหลังตั้งชื่อ"; shot 48b-named
  login --es url /shops/demo-shop-4; up; tap "ไข่เจียวหมูสับ"; tap "ใส่ตะกร้า"; sleep 1; tap "ดูตะกร้า"; tap "ร้านส่ง"; sleep 10; shot 49-cart-saved; tidy
  tap "ใส่"; sleep 4; sees "ชื่อหอ ตึก หรือสถานที่" "หน้าปักหมุด"; shot 49a-address-saved; adb shell input swipe 443 500 300 420 300; sleep 5; sees "ใกล้หมุด" "ชื่อใกล้หมุดหลังลากแผนที่"; shot 49b-address-near
}
if [ "$PART" = all ]; then part1; part2; part3; else "part$PART"; fi
if adb logcat -d | grep -E "ANR in com.kintaewnee.customer" -A 12; then echo "::error::แอปค้าง (ANR)"; FAIL=1; fi
if [ "$(adb logcat -d | grep -c "FATAL EXCEPTION")" -gt 0 ]; then adb logcat -d | grep -E "FATAL EXCEPTION" -A 25 | head -100; FAIL=1; fi
adb shell wm size reset; adb shell wm density reset
exit $FAIL
