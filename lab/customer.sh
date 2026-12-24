sed '/^if \[ "\$PART" = all/,$d' android-native/ci-phone.sh > /tmp/lib.sh
source /tmp/lib.sh
login; tap "ค้นหาร้านหรือเมนู"; tap "ข้าวผัด"; sleep 2; shot d01-search
login --ei ktn.tab 1; shot d02-spin; tap "เขย่าเลย"; sleep 2; shot d03-spin-result
login --ei ktn.tab 3; shot d04-chats; tap "ข้าวมันไก่ป้าแดง"; sleep 2; shot d05-chat
login --ei ktn.tab 4; shot d06-account; tap "ตั้งค่า"; shot d07-settings
login --ei ktn.tab 2; tap "รอจ่ายเงิน"; sleep 3; shot d08-pay; back; tap "ข้าวมันไก่ป้าแดง"; sleep 2; shot d09-track
login --es url /notifications; sleep 2; shot d10-notifications
login --es url /shops/demo-shop-4; tap "ไข่เจียวหมูสับ"; tap "ใส่ตะกร้า"; sleep 1; tap "ดูตะกร้า"; sleep 1; tap "ร้านส่ง"; tap "เลือก"; sleep 6; shot d11-address
adb shell pm clear $PKG > /dev/null; adb shell am start -W -n $PKG/.MainActivity > /dev/null; sleep 9; shot d00-welcome
exit 0
