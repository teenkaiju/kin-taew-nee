#!/usr/bin/env bash
# วัดเฟรมตอนเลื่อนหน้าแรกในอีมูเลเตอร์ (dumpsys gfxinfo) · ใช้กับ APK แบบ release
set -uo pipefail
APK=$1; OUT=$2; PKG=com.kintaewnee.customer
mkdir -p "$OUT"
adb uninstall "$PKG" >/dev/null 2>&1 || true
adb install -r "$APK"
adb shell settings put system pointer_location 0
adb shell settings put global hide_error_dialogs 1
adb logcat -c
adb shell cmd package compile -m speed-profile -f "$PKG" || true
adb shell am start -W -n "$PKG/.MainActivity" | tee "$OUT/start-cold.txt"; sleep 8
# หน้าต้อนรับ: กด "ดูร้านก่อน" จนกว่าจะเห็นหน้าหลัก
find_xy(){ adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb pull /sdcard/u.xml "$OUT/u.xml" >/dev/null 2>&1; python3 - "$OUT/u.xml" "$1" <<'PY'
import re,sys
try: x=open(sys.argv[1],encoding='utf8').read()
except Exception: x=''
m=re.search(r'text="[^"]*('+sys.argv[2]+r')[^"]*".*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',x)
print((int(m[2])+int(m[4]))//2,(int(m[3])+int(m[5]))//2) if m else print('')
PY
}
for i in 1 2 3 4 5 6 7 8; do
  P=$(find_xy "ดูร้านก่อน"); H1=$(find_xy "วันนี้กินอะไรดี"); echo "try $i welcome=[$P] home=[$H1]"
  [ -n "$H1" ] && [ -z "$P" ] && break
  [ -n "$P" ] && adb shell input tap $P
  sleep 5
done
sleep 4
adb exec-out screencap -p > "$OUT/home.png"
echo "logcat:"; adb logcat -d | grep -E "NetworkOnMain|FATAL|ktn" | head -5
read -r W H < <(adb shell wm size | tail -1 | sed -E 's/.* ([0-9]+)x([0-9]+).*/\1 \2/')
down(){ for i in $(seq 1 "$1"); do adb shell input swipe $((W/2)) $((H*75/100)) $((W/2)) $((H*30/100)) 160; done; }
up(){ for i in $(seq 1 "$1"); do adb shell input swipe $((W/2)) $((H*30/100)) $((W/2)) $((H*75/100)) 160; done; }
stat(){ adb shell dumpsys gfxinfo "$PKG" > "$OUT/gfx-$1.txt"; echo "== $1"; grep -E "Total frames|Janky frames:|50th percentile|90th percentile|95th percentile|99th percentile|Number (Missed|Slow|Frame)" "$OUT/gfx-$1.txt" | head -12; }
# เวลาที่แอปใช้เองต่อเฟรม (เธรดหลัก) ไม่รวมงานวาดของการ์ดจอจำลอง
ui(){ adb shell dumpsys gfxinfo "$PKG" framestats | python3 -c "
import sys
h=None; a=[]
for l in sys.stdin:
    c=l.strip().split(',')
    if c[0]=='Flags': h={n:i for i,n in enumerate(c)}; continue
    if h and len(c)>=len(h)-1 and c[0].isdigit() and c[0]=='0':
        try: a.append((int(c[h['SyncQueued']])-int(c[h['HandleInputStart']]))/1e6)
        except Exception: pass
a.sort(); n=len(a)
print('UIMS', '$1', 'frames',n, *( ['median %.1f p90 %.1f p95 %.1f max %.1f'%(a[n//2],a[int(n*.9)],a[int(n*.95)],a[-1])] if n else []))"; }
for r in 1 2 3 4; do
  adb shell dumpsys gfxinfo "$PKG" reset >/dev/null; down 10; sleep 1; ui "down-$r"; adb shell dumpsys gfxinfo "$PKG" reset >/dev/null; up 10; sleep 1; ui "up-$r"
done
adb shell dumpsys meminfo "$PKG" | grep -E "TOTAL PSS|Graphics|Native Heap" | head -4
# เลื่อนลง เข้าร้าน แล้วกลับ: ตำแหน่งเดิมไหม
curl -s localhost:8123/__reset >/dev/null
down 4; sleep 2; adb exec-out screencap -p > "$OUT/before-open.png"
adb shell input tap $((W/3)) $((H*46/100)); sleep 3; adb exec-out screencap -p > "$OUT/shop.png"
adb shell dumpsys gfxinfo "$PKG" reset >/dev/null; down 6; sleep 1; stat shop-scroll
adb shell input keyevent BACK; sleep 0.15; adb exec-out screencap -p > "$OUT/after-back-0.png"; sleep 2; adb exec-out screencap -p > "$OUT/after-back.png"
# สลับแท็บไปจับฉลากแล้วกลับ
Y=$((H-H/30)); adb shell input tap $((W*3/10)) $Y; sleep 2; adb shell input tap $((W/10)) $Y; sleep 0.15; adb exec-out screencap -p > "$OUT/tab-back-0.png"; sleep 2; adb exec-out screencap -p > "$OUT/tab-back.png"
curl -s localhost:8123/__log | python3 -c "import json,sys;l=json.load(sys.stdin);print('requests api:',[x['p'] for x in l if '/img/' not in x['p']]);print('images full:',sum('/img/' in x['p'] and 's=sm' not in x['p'] for x in l),'small:',sum('s=sm' in x['p'] for x in l))"
for i in 1 2 3; do adb shell am force-stop "$PKG"; sleep 1; adb shell am start -W -n "$PKG/.MainActivity" | grep TotalTime; sleep 3; done
