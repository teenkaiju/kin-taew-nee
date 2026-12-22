#!/bin/bash
# เปิดหน้าเดียวต่อครั้ง ถ่ายภาพ (ไม่ใช้ XCUITest)
set +e
export CI=1 WRANGLER_SEND_METRICS=false
for f in seed-ci-tablet seed-ci-phone; do npx wrangler d1 execute kin-taew-nee --local -c wrangler.ci.jsonc --file scripts/db/$f.sql > s.log 2>&1 || { tail -20 s.log; exit 1; }; done
ID=com.kintaewnee.shop; mkdir -p shots/ios
for K in iPhone iPad; do
  D=$(xcrun simctl list devices available -j | python3 -c "import json,sys; d=json.load(sys.stdin)['devices']; print(next(x['udid'] for k in sorted(d, reverse=True) if 'iOS' in k for x in d[k] if x['name'].startswith('$K')))")
  xcrun simctl boot $D; xcrun simctl bootstatus $D -b > /dev/null; xcrun simctl install $D ios-shop/build/Build/Products/Debug-iphonesimulator/KinTaewNeeShop.app
  for P in "warm|orders" "1-chats|chat" "2-room|?chat=ci-u1" "3-cancelled|?chat=ci-u3" "4-orders|orders"; do
    xcrun simctl terminate $D $ID 2> /dev/null
    n=$(grep -c "GET /api/shop/orders" backend.log)
    xcrun simctl launch $D $ID -ktn.apiBase http://localhost:8787/api -ktn.open "${P#*|}" -ktn.demoEmail shop1 -ktn.demoPassword 1234 > /dev/null
    for i in $(seq 30); do [ $(grep -c "GET /api/shop/orders" backend.log) -gt $n ] && break; sleep 2; done; sleep 9
    xcrun simctl io $D screenshot shots/ios/$K-${P%|*}.png 2> /dev/null
  done
  xcrun simctl shutdown $D
done
