#!/usr/bin/env bash
# ลองแอปและเว็บเวอร์ชันของ branch ด้วยมือบน Mac ของเราเอง ก่อนรวมโค้ด (ต้องมี Xcode)
#   bash scripts/mac-try.sh [branch]
# เปิดหลังบ้านจำลองในเครื่องพร้อมข้อมูลตัวอย่าง แล้วเปิดแอปลูกค้าและแอปร้านในเครื่องจำลอง iPhone
# ทำทุกอย่างในโฟลเดอร์แยก ~/kin-taew-nee-test · ไม่แตะโค้ดที่ใช้อยู่ ไม่แตะข้อมูลจริง · กด Control+C เพื่อปิด
set -uo pipefail
BRANCH=${1:-main}
ROOT="$HOME/kin-taew-nee-test"
REPO="$ROOT/repo"
LOG="$ROOT/try-logs"
PORT=8787
STARTED=""

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
die() { echo "หยุด: $*" >&2; exit 1; }
cleanup() {
  [ -n "$STARTED" ] || return 0
  pkill -f "wrangler dev -c wrangler.ci.jsonc" 2> /dev/null
  sleep 1
  lsof -tiTCP:$PORT -sTCP:LISTEN 2> /dev/null | xargs kill 2> /dev/null
}
trap cleanup EXIT
trap 'exit 130' INT TERM

[ "$(uname)" = Darwin ] || die "ใช้ได้บน Mac เท่านั้น"
xcodebuild -version > /dev/null 2>&1 || export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
xcodebuild -version || die "เปิด Xcode หนึ่งครั้งแล้วกดยอมรับข้อตกลงก่อน แล้วรันใหม่"
lsof -tiTCP:$PORT -sTCP:LISTEN > /dev/null 2>&1 && die "มีโปรแกรมอื่นใช้พอร์ต $PORT อยู่ ปิดก่อนแล้วรันใหม่"
mkdir -p "$ROOT" "$LOG"

# Node 22 (wrangler ต้องใช้): ไม่มีก็โหลดตัวทางการมาไว้ในโฟลเดอร์ทดสอบ ไม่ติดตั้งลงเครื่อง
if ! node -e 'process.exit(+process.versions.node.split(".")[0] >= 22 ? 0 : 1)' 2> /dev/null; then
  if [ ! -x "$ROOT/node/bin/node" ]; then
    say "โหลด Node.js 22"
    ARCH=$([ "$(uname -m)" = arm64 ] && echo arm64 || echo x64)
    BASE=https://nodejs.org/dist/latest-v22.x
    LINE=$(curl -fsSL $BASE/SHASUMS256.txt | grep "darwin-$ARCH.tar.gz") || die "โหลด Node.js ไม่ได้"
    FILE=${LINE##* }
    curl -fL "$BASE/$FILE" -o "$ROOT/$FILE" || die "โหลด Node.js ไม่ได้"
    (cd "$ROOT" && echo "$LINE" | shasum -a 256 -c -) || die "ไฟล์ Node.js ไม่สมบูรณ์"
    mkdir -p "$ROOT/node" && tar -xzf "$ROOT/$FILE" -C "$ROOT/node" --strip-components 1
  fi
  export PATH="$ROOT/node/bin:$PATH"
fi

say "1/4 ดึงโค้ด $BRANCH"
[ -d "$REPO/.git" ] || git clone -q https://github.com/teenkaiju/kin-taew-nee.git "$REPO" || die "ดึงโค้ดไม่ได้"
cd "$REPO" || exit 1
git fetch -q origin "$BRANCH" && git checkout -q -f --detach FETCH_HEAD || die "ไม่พบ branch $BRANCH"
git log -1 --format='%h %s'
npm ci > "$LOG/npm.log" 2>&1 || { tail -20 "$LOG/npm.log"; die "ติดตั้งแพ็กเกจไม่ได้"; }
npm run build > "$LOG/web.log" 2>&1 || { tail -20 "$LOG/web.log"; die "สร้างเว็บไม่ได้"; }

say "2/4 เปิดหลังบ้านจำลองพร้อมข้อมูลตัวอย่าง"
rm -rf "$REPO/.wrangler/state"
STARTED=1
BACKEND_IP=127.0.0.1 scripts/ci-shop-backend.sh > "$LOG/backend.log" 2>&1 || { tail -20 "$LOG/backend.log"; die "เปิดหลังบ้านจำลองไม่ได้"; }
for f in seed-ci-customer seed-ci-customer-phone seed-ci-home; do
  CI=1 WRANGLER_SEND_METRICS=false npx wrangler d1 execute kin-taew-nee --local -c wrangler.ci.jsonc --file "scripts/db/$f.sql" > "$LOG/$f.log" 2>&1 || { tail -20 "$LOG/$f.log"; die "ใส่ข้อมูลตัวอย่างไม่ได้"; }
done

say "3/4 สร้างแอปสองตัว (ครั้งแรกราว 5–10 นาที)"
build() { # โครงการ scheme โฟลเดอร์
  xcodebuild -project "$1" -scheme "$2" -configuration Debug -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' -derivedDataPath "$3/build" \
    ARCHS="$(uname -m)" CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY=- build > "$LOG/build-$2.log" 2>&1 || { grep -E "error:" "$LOG/build-$2.log" | sort -u | head -20; die "สร้างแอป $2 ไม่ได้"; }
}
build ios/KinTaewNee.xcodeproj KinTaewNee ios
build ios-shop/KinTaewNeeShop.xcodeproj KinTaewNeeShop ios-shop

say "4/4 เปิดเครื่องจำลอง"
# เครื่องจำลองของสคริปต์นี้เอง ใช้ซ้ำได้ ไม่แตะเครื่องเดิม · คนละเครื่องเพื่อดูสองแอปพร้อมกัน
sim() { # ชื่อ
  local id pair
  id=$(xcrun simctl list devices available -j | python3 -c "
import json,sys
print(next((x['udid'] for l in json.load(sys.stdin)['devices'].values() for x in l if x['name']==sys.argv[1]), ''))" "$1")
  if [ -z "$id" ]; then
    pair=$(xcrun simctl list devices available -j | python3 -c "
import json,re,sys
d=json.load(sys.stdin)['devices']
ver={k:[int(n) for n in m[1].split('-')] for k in d if (m:=re.search(r'\.iOS-(\d+(?:-\d+)*)\Z', k))}
print(next((x['deviceTypeIdentifier']+' '+k for k in sorted(ver, key=ver.get, reverse=True) for x in d[k] if x['name'].startswith('iPhone')), ''))")
    [ -n "$pair" ] || return 1
    # shellcheck disable=SC2086
    id=$(xcrun simctl create "$1" $pair) || return 1
  fi
  xcrun simctl boot "$id" 2> /dev/null
  xcrun simctl bootstatus "$id" -b > /dev/null 2>&1
  echo "$id"
}
CUSTOMER=$(sim "KTN ลูกค้า") && SHOP=$(sim "KTN ร้าน") || die "Xcode ยังไม่มีเครื่องจำลอง iPhone · เปิด Xcode → Settings → Components แล้วโหลด iOS"
open -a Simulator
# ลบแอปเก่าก่อน = ล้างข้อมูลในแอปให้ตรงกับหลังบ้านชุดใหม่
xcrun simctl uninstall "$CUSTOMER" com.kintaewnee.customer 2> /dev/null
xcrun simctl uninstall "$SHOP" com.kintaewnee.shop 2> /dev/null
xcrun simctl install "$CUSTOMER" ios/build/Build/Products/Debug-iphonesimulator/KinTaewNee.app || die "ลงแอปลูกค้าไม่ได้"
xcrun simctl install "$SHOP" ios-shop/build/Build/Products/Debug-iphonesimulator/KinTaewNeeShop.app || die "ลงแอปร้านไม่ได้"
customer() { xcrun simctl launch --terminate-running-process "$CUSTOMER" com.kintaewnee.customer -ktn.origin "http://localhost:$PORT" -ktn.welcome YES -ktn.opened YES "$@" > /dev/null; }
shop() { xcrun simctl launch --terminate-running-process "$SHOP" com.kintaewnee.shop -ktn.apiBase "http://localhost:$PORT/api" -ktn.demoEmail shop1 -ktn.demoPassword 1234 > /dev/null; }
customer -ktn.signedOut YES || die "เปิดแอปลูกค้าไม่ได้"
shop || die "เปิดแอปร้านไม่ได้"

say "พร้อมลองแล้ว"
echo "แอปลูกค้า: เปิดแบบยังไม่เข้าสู่ระบบ เพื่อให้เห็นหน้าต่างตอนเปิดแอป"
echo "แอปร้าน: เข้าเป็นร้านตัวอย่างแล้ว"
echo "เว็บลูกค้า: http://localhost:$PORT"
echo "เปิดแอปจากไอคอนเองจะต่อเว็บจริง ให้เปิดจากหน้าต่างนี้แทน:"
while :; do
  printf '\n1 = เปิดแอปลูกค้าแบบเข้าสู่ระบบ   2 = แบบยังไม่เข้า   3 = เปิดแอปร้านใหม่   q = ปิด\n> '
  read -r k || break
  case "$k" in
    1) customer -ktn.demoEmail 1234 -ktn.demoPassword 1234 ;;
    2) customer -ktn.signedOut YES ;;
    3) shop ;;
    q) break ;;
  esac
done
