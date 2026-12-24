mkdir -p shots
adb install -r android-native/app/build/outputs/apk/debug/*.apk; adb install -r android-shop-native/app/build/outputs/apk/debug/*.apk
go() { adb shell am force-stop com.kintaewnee.$1; adb shell am start -W -n com.kintaewnee.$1/.MainActivity --es v $2 >/dev/null; sleep $4; adb exec-out screencap -p > shots/$3-$1-$2.png; }
adb shell wm size 1080x2340; adb shell wm density 420
for a in customer shop; do for v in login error; do go $a $v big390 3; done; done
adb shell wm size reset; adb shell wm density reset
for a in customer shop; do for v in login busy error done signup code; do go $a $v phone 3; done; done
for a in customer shop; do adb shell am force-stop com.kintaewnee.$a; (sleep 1; adb shell am start -n com.kintaewnee.$a/.MainActivity --es v open >/dev/null) & adb shell screenrecord --time-limit 5 /sdcard/$a.mp4; adb pull /sdcard/$a.mp4 shots/open-$a.mp4; done
adb shell cmd uimode night yes; go customer login dark 3; go customer signup dark 3; adb shell cmd uimode night no
adb shell settings put system font_scale 1.5; go customer signup big 3; go shop login big 3; adb shell settings put system font_scale 1.0
adb shell wm size 1600x2560; adb shell wm density 320; for a in customer shop; do go $a login tall 4; go $a signup tall 4; done
adb shell settings put system accelerometer_rotation 0; adb shell settings put system user_rotation 1; sleep 3; for a in customer shop; do go $a login land 4; go $a signup land 4; go $a error land 4; done
adb logcat -d | grep -E "FATAL|AndroidRuntime" | head -20; ls -la shots
