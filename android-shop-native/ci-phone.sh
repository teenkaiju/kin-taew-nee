#!/usr/bin/env bash
# หน้ามือถือทุกหน้าและทุกแผ่นตามบทบาท + รับหลายออเดอร์พร้อมกัน + เช็กว่าเสียงดังจริง (ci-phone-flow.py) · ภาพลง shots/phone
set -uo pipefail
APK=android-shop-native/app/build/outputs/apk/debug/app-debug.apk
PKG=com.kintaewnee.shop
OUT=shots/phone
mkdir -p "$OUT"
export CI=1 WRANGLER_SEND_METRICS=false
sql() { npx wrangler d1 execute kin-taew-nee --local -c wrangler.ci.jsonc "$@" > seed-phone.log 2>&1 || { tail -20 seed-phone.log; exit 1; }; }
sql --file scripts/db/seed-ci-tablet.sql
sql --file scripts/db/seed-ci-phone.sql
# การ์ดขอสิทธิ์ช่วยตั้งค่าในแชทแอดมิน · คำขอ ci-h1 มาจาก seed-ci-shop.sql
sql --command "INSERT OR REPLACE INTO support_messages (id, shop_id, sender, body, kind, meta, created_at) VALUES ('ci-u3', 'demo-shop-1', 'system', 'ทีมงานขอสิทธิ์ช่วยตั้งค่าร้าน 1 ชั่วโมง', 'grant', '{\"grant\":\"ci-h1\"}', unixepoch() - 2000)"
# ออเดอร์จากชุดแรกที่ยังรอตรวจ เข้าครัวไปก่อน (ให้จำนวนใบในหน้ารับพร้อมกันแน่นอน)
sql --command "UPDATE orders SET status = 'preparing', paid_at = unixepoch() WHERE code = 'A101' AND status = 'slip_review'"
FAIL=0
adb install -r "$APK" > /dev/null || exit 1
adb shell pm grant com.kintaewnee.shop android.permission.POST_NOTIFICATIONS
adb logcat -G 8M
adb logcat -c
# กล่อง "ไม่ตอบสนอง" ของระบบ (เช่น หน้าหลักของเครื่องจำลอง) บังแอปทั้งรอบ · แอปเราค้างเช็กจาก logcat ตอนท้าย
adb shell settings put global hide_error_dialogs 1
# จอขนาดมือถือทั่วไป 412×915dp
adb shell wm size 1080x2400; adb shell wm density 420; sleep 3
python3 android-shop-native/ci-phone-flow.py || FAIL=1
[ "$(adb get-state 2> /dev/null)" = device ] || exit 1
scripts/ci-shop-verify.sh rush || FAIL=1
adb shell wm size reset; adb shell wm density reset
# เสียง: ออเดอร์ใหม่ต้องดังซ้ำตอนหน้าออเดอร์ใหม่ค้างอยู่ และกดรับแล้วมีเสียงสำเร็จ
adb logcat -d | grep -oE "CHIME [A-Za-z]+ [a-z]+" | sort | uniq -c | tee "$OUT/chime.txt"
for s in NewOrder Done; do grep -q "$s playing" "$OUT/chime.txt" || { echo "::error::ไม่ได้ยินเสียง $s"; FAIL=1; }; done
adb logcat -d | grep -E "KTN-" | sed 's/^.*KTN-/KTN-/' | sort -u | head -20 > "$OUT/errors.txt"
[ -s "$OUT/errors.txt" ] && { cat "$OUT/errors.txt"; echo "::error::แอปอ่านข้อมูลบางหน้าไม่ได้"; FAIL=1; }
if adb logcat -d | grep -E "ANR in com.kintaewnee.shop" -A 12; then echo "::error::แอปค้าง (ANR)"; FAIL=1; fi
if [ "$(adb logcat -d | grep -c "FATAL EXCEPTION")" -gt 0 ]; then adb logcat -d | grep -E "FATAL EXCEPTION" -A 25 | head -100; FAIL=1; fi
exit $FAIL
