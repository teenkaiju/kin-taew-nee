(SIGNED_IN=1 node lab/perf/mock.mjs > /dev/null 2>&1 &)
sleep 20
adb shell settings put global hide_error_dialogs 1
adb install -r app/android-native/app/build/outputs/apk/debug/app-debug.apk
adb install -r app/android-native/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
adb shell pm grant com.kintaewnee.customer android.permission.POST_NOTIFICATIONS
adb shell pm grant com.kintaewnee.customer android.permission.ACCESS_FINE_LOCATION; adb shell pm grant com.kintaewnee.customer android.permission.ACCESS_COARSE_LOCATION
(for i in $(seq 1 90); do adb emu geo fix 100.51$((i%9))6 13.8216 >/dev/null 2>&1; sleep 2; done &)
adb logcat -c
timeout 540 adb shell am instrument -w com.kintaewnee.customer.test/androidx.test.runner.AndroidJUnitRunner | head -45
adb logcat -d -s UILAB:I | tail -20
adb logcat -d | grep -iE 'mbgl|maplibre' | cut -c1-260 | sort | uniq -c | sort -rn | head -25
adb logcat -d | grep -E "FATAL EXCEPTION" -A 25 | head -60
adb pull /data/local/tmp/shots shots
