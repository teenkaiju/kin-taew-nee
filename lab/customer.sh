sed '/^if \[ "\$PART" = all/,$d' android-native/ci-phone.sh > /tmp/lib.sh
source /tmp/lib.sh
login; sleep 3; shot c1-home
login --es url /shops/demo-shop-4; sleep 3; shot c2-shop
tap "ไข่เจียวหมูสับ"; sleep 2; shot c3-item; tap "ใส่ตะกร้า"; sleep 1; tap "ดูตะกร้า"; sleep 3; shot c4-cart
login --ei ktn.tab 2; sleep 2; shot c5-orders; tap "พร้อมรับ"; sleep 3; shot c6-ready
exit 0
