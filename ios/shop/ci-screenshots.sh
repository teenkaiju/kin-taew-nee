#!/usr/bin/env bash
# เปิดแอปร้านค้าในเครื่องจำลองทีละหน้า ถ่ายภาพ และเช็กว่าอ่านข้อมูลจากหลังบ้านได้ครบ ไม่แครช
set -uo pipefail
APP=ios/shop/build/Build/Products/Debug-iphonesimulator/KinTaewNeeShop.app
ID=com.kintaewnee.shop
DEVICE=$(xcrun simctl list devices available -j | python3 -c "import json,sys; d=json.load(sys.stdin)['devices']; print(next(x['udid'] for k in sorted(d, reverse=True) if 'iOS' in k for x in d[k] if x['name'].startswith('iPhone')))")
xcrun simctl boot "$DEVICE"
xcrun simctl bootstatus "$DEVICE" -b > /dev/null
xcrun simctl install "$DEVICE" "$APP" || exit 1
mkdir -p shots
FAIL=0
open_page() { # ชื่อไฟล์ หน้า วินาทีที่รอ [ตัวเลือกเพิ่ม]
  local name=$1 page=$2 wait=$3; shift 3
  xcrun simctl terminate "$DEVICE" $ID 2> /dev/null
  xcrun simctl launch "$DEVICE" $ID -ktn.apiBase http://localhost:8787/api -ktn.open "$page" "$@" > /dev/null || FAIL=1
  sleep "$wait"
  xcrun simctl io "$DEVICE" screenshot "shots/$name.png" 2> /dev/null
  # ห้ามใช้ grep -q กับ pipefail (คำสั่งซ้ายโดน SIGPIPE แล้วนับเป็นพลาด)
  [ "$(xcrun simctl spawn "$DEVICE" launchctl list | grep -c $ID)" -gt 0 ] || { echo "::error::แอปปิดเองที่หน้า $page"; FAIL=1; }
}
open_page 00-login orders 12
LOGIN=(-ktn.demoEmail shop1 -ktn.demoPassword 1234)
i=1
for page in orders chat "?chat=ci-o2" menu more notifications refunds problems reviews promos discounts report payback tokens staff settings holidays tables support; do
  open_page "$(printf %02d $i)-$(echo "$page" | tr -dc a-z0-9)" "$page" 9 "${LOGIN[@]}"
  i=$((i + 1))
done
# พนักงาน: หน้าร้าน/ครัว (shop4) และพนักงานส่ง (shop5) ดู seed-ci-shop.sql
for page in orders chat menu more; do open_page "50-front-$page" "$page" 9 -ktn.demoEmail shop4 -ktn.demoPassword 1234; done
for page in orders more; do open_page "60-courier-$page" "$page" 9 -ktn.demoEmail shop5 -ktn.demoPassword 1234; done
# แอปร้านมีโหมดสว่างอย่างเดียว: เครื่องเป็นโหมดมืดแล้วหน้าต้องยังสว่าง
xcrun simctl ui "$DEVICE" appearance dark
open_page 40-orders-system-dark orders 9 "${LOGIN[@]}"
xcrun simctl spawn "$DEVICE" log show --last 20m --style compact --predicate 'eventMessage CONTAINS "KTN-"' 2> /dev/null | grep "KTN-" | grep -v "log run noninteractively" | sort -u | head -40 > shots/errors.txt
if [ -s shots/errors.txt ]; then cat shots/errors.txt; echo "::error::แอปอ่านข้อมูลบางหน้าไม่ได้"; FAIL=1; fi
for f in ~/Library/Logs/DiagnosticReports/KinTaewNeeShop*; do
  [ -f "$f" ] && { echo "::error::มีรายงานแครช $f"; head -c 6000 "$f"; FAIL=1; }
done
# พิมพ์ข้อความที่เห็นบนจอทุกหน้าลง log (อ่านด้วย Vision ของ macOS) ไว้ตรวจว่าแต่ละหน้าขึ้นครบโดยไม่ต้องโหลดภาพ
swift ios/shop/ci-ocr.swift shots/*.png || FAIL=1
exit $FAIL
