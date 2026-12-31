#!/usr/bin/env bash
# ทดสอบแอป iOS บน Mac ของเราเอง แทนการรอคิวเครื่อง Mac ของ GitHub (ต้องมี Xcode)
#   bash scripts/mac-test.sh [branch] [shop|customer|all]
# ทำทุกอย่างในโฟลเดอร์แยก ~/kin-taew-nee-test ใช้เครื่องจำลองที่สร้างใหม่ชั่วคราว ไม่แตะโค้ดหรือเครื่องจำลองที่ใช้อยู่
# หลังบ้านเป็นตัวจำลองในเครื่อง ไม่แตะข้อมูลจริง · ผลอยู่ใน ~/kin-taew-nee-test/results
set -uo pipefail
BRANCH=${1:-main}
WHAT=${2:-all}
ROOT="$HOME/kin-taew-nee-test"
REPO="$ROOT/repo"
OUT="$ROOT/results"
PORT=8787
FAILED=0
IPHONE=""
IPAD=""
STARTED=""

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
note() { echo "$*" | tee -a "$OUT/summary.txt"; }
die() { echo "หยุด: $*" >&2; exit 1; }
stop_backend() {
  [ -n "$STARTED" ] || return 0
  pkill -f "wrangler dev -c wrangler.ci.jsonc" 2> /dev/null
  sleep 2
  lsof -tiTCP:$PORT -sTCP:LISTEN 2> /dev/null | xargs kill 2> /dev/null
  STARTED=""
}
cleanup() {
  stop_backend
  for d in $IPHONE $IPAD; do
    xcrun simctl shutdown "$d" 2> /dev/null
    xcrun simctl delete "$d" 2> /dev/null
  done
}
trap cleanup EXIT
trap 'exit 130' INT TERM

case "$WHAT" in shop | customer | all) ;; *) die "ตัวเลือกที่สองต้องเป็น shop, customer หรือ all" ;; esac
[ "$(uname)" = Darwin ] || die "ใช้ได้บน Mac เท่านั้น"
xcodebuild -version > /dev/null 2>&1 || export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
xcodebuild -version || die "เปิด Xcode หนึ่งครั้งแล้วกดยอมรับข้อตกลงก่อน แล้วรันใหม่"
lsof -tiTCP:$PORT -sTCP:LISTEN > /dev/null 2>&1 && die "มีโปรแกรมอื่นใช้พอร์ต $PORT อยู่ (เช่น npm run dev:api) ปิดก่อนแล้วรันใหม่"
# ไม่ให้เครื่องหลับระหว่างทดสอบ
caffeinate -i -w $$ &

mkdir -p "$ROOT" "$OUT"
rm -rf "$OUT/shots" "$OUT/logs"
mkdir -p "$OUT/shots" "$OUT/logs"
: > "$OUT/summary.txt"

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

say "ดึงโค้ด $BRANCH"
[ -d "$REPO/.git" ] || git clone -q https://github.com/teenkaiju/kin-taew-nee.git "$REPO" || die "ดึงโค้ดไม่ได้"
cd "$REPO" || exit 1
git fetch -q origin "$BRANCH" && git checkout -q -f --detach FETCH_HEAD || die "ไม่พบ branch $BRANCH"
rm -rf "$REPO/shots"
note "branch $BRANCH · $(git log -1 --format='%h %s')"
npm ci > "$OUT/logs/npm.log" 2>&1 || { tail -20 "$OUT/logs/npm.log"; die "ติดตั้งแพ็กเกจไม่ได้"; }

# เครื่องจำลองใหม่ รุ่นเดียวกับที่ Xcode มีให้ · iOS ตัวปกติรุ่นใหม่สุด (ข้ามตัวเฉพาะรุ่นเครื่อง เช่น iOS-27-2-iPhone19-4)
new_sim() {
  local pair
  pair=$(xcrun simctl list devices available -j | python3 -c "
import json,re,sys
kind=sys.argv[1]
d=json.load(sys.stdin)['devices']
ver={k:[int(n) for n in m[1].split('-')] for k in d if (m:=re.search(r'\.iOS-(\d+(?:-\d+)*)\Z', k))}
a=[(x,k) for k in sorted(ver, key=ver.get, reverse=True) for x in d[k] if x['name'].startswith(kind)]
if a:
    x,k=next((p for p in a if '11-inch' in p[0]['name']), a[0])
    print(x['deviceTypeIdentifier'], k)" "$1") || return 2
  [ -n "$pair" ] || return 1
  # shellcheck disable=SC2086
  xcrun simctl create "KTN Test $1" $pair || return 2
}
IPHONE=$(new_sim iPhone) && IPAD=$(new_sim iPad) || {
  [ $? = 1 ] && die "Xcode ยังไม่มีเครื่องจำลอง iOS · เปิด Xcode → Settings → Components แล้วโหลด iOS"
  die "สร้างเครื่องจำลองไม่ได้ · ดูข้อความผิดพลาดด้านบน"
}

build() { # โครงการ scheme โฟลเดอร์
  say "สร้างแอป $2 (ครั้งแรกราว 5–10 นาที)"
  if xcodebuild -project "$1" -scheme "$2" -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' -derivedDataPath "$3/build" \
    ARCHS="$(uname -m)" CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY=- build-for-testing > "$OUT/logs/build-$2.log" 2>&1; then
    note "ผ่าน     สร้างแอป $2"
  else
    note "ไม่ผ่าน   สร้างแอป $2"
    grep -E "error:" "$OUT/logs/build-$2.log" | sort -u | head -40 | tee -a "$OUT/summary.txt"
    FAILED=1
    return 1
  fi
}
backend() { # ฐานข้อมูลจำลองใหม่ทุกครั้ง
  stop_backend
  rm -rf "$REPO/.wrangler/state"
  STARTED=1
  BACKEND_IP=127.0.0.1 scripts/ci-shop-backend.sh > "$OUT/logs/backend.log" 2>&1 || { tail -20 "$OUT/logs/backend.log"; note "ไม่ผ่าน   เปิดหลังบ้านจำลอง"; FAILED=1; return 1; }
}
prepare() { # ชื่อ log คำสั่ง... · ใส่ข้อมูลจำลองไม่ได้ = นับว่าไม่ผ่าน ไม่ข้ามไปเงียบ ๆ
  local log="$OUT/logs/$1.log" name=$1
  shift
  "$@" > "$log" 2>&1 || { tail -20 "$log"; note "ไม่ผ่าน   ใส่ข้อมูลจำลอง $name"; FAILED=1; return 1; }
}
seed() { CI=1 WRANGLER_SEND_METRICS=false prepare "$1" npx wrangler d1 execute kin-taew-nee --local -c wrangler.ci.jsonc --file "scripts/db/$1.sql"; }
# ข้อมูลก่อนเทสต์ iPhone ของแอปลูกค้า ต้องตรงกับขั้น "Open every page on an iPhone" ใน .github/workflows/ios.yml
# รูปในแชท: branch ที่ยังไม่มีรูปในแชทไม่มีไฟล์นี้ จึงข้าม
seed_phone() {
  seed seed-ci-customer-phone || return 1
  [ -f scripts/ci-chat-photos.mjs ] || return 0
  prepare chat-photos node scripts/ci-chat-photos.mjs shop2 ci-p2 4
}
run() { # ชื่อ เครื่อง คำสั่ง...
  local name=$1 sim=$2
  shift 2
  say "กดทดสอบ: $name"
  if SIM_ID="$sim" "$@" 2>&1 | tee "$OUT/logs/last.log"; then note "ผ่าน     $name"; else note "ไม่ผ่าน   $name"; grep -E "error:|::error::" "$OUT/logs/last.log" | head -20 >> "$OUT/summary.txt"; FAILED=1; fi
  xcrun simctl shutdown "$sim" 2> /dev/null
}

if [ "$WHAT" != customer ] && build ios-shop/KinTaewNeeShop.xcodeproj KinTaewNeeShop ios-shop && backend; then
  run "แอปร้าน iPhone" "$IPHONE" bash ios-shop/ci-phone.sh
  run "แอปร้าน iPad" "$IPAD" bash ios-shop/ci-tablet.sh
  mkdir -p "$OUT/shots/shop" && cp -R shots/. "$OUT/shots/shop/" 2> /dev/null
  rm -rf "$REPO/shots"
fi
if [ "$WHAT" != shop ] && build ios/KinTaewNee.xcodeproj KinTaewNee ios && backend && seed seed-ci-customer; then
  xcrun simctl erase "$IPHONE" "$IPAD"
  run "แอปลูกค้า iPad" "$IPAD" bash ios/ci-tablet.sh iPad
  seed_phone && run "แอปลูกค้า iPhone" "$IPHONE" bash ios/ci-tablet.sh iPhone
  mkdir -p "$OUT/shots/customer" && cp -R shots/. "$OUT/shots/customer/" 2> /dev/null
fi
cp ./*.log "$OUT/logs/" 2> /dev/null

say "สรุปผล"
cat "$OUT/summary.txt"
echo "ภาพหน้าจอและ log: $OUT"
open "$OUT"
exit $FAILED
