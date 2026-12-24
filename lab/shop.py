import sys, time, subprocess, os
sys.path.insert(0, "android-shop-native")
os.makedirs("shots/phone", exist_ok=True)
subprocess.run(["adb", "install", "-r", os.environ["APK"]], check=True)
subprocess.run(["adb", "shell", "wm", "size", "1080x2400"]); subprocess.run(["adb", "shell", "wm", "density", "420"]); time.sleep(3)
src = open("android-shop-native/ci-phone-flow.py", encoding="utf8").read().split("\nfor part in (")[0]
exec(src)
adb("shell", "pm", "clear", PKG)
adb("shell", f"am start -W -n {PKG}/.MainActivity --es ktn.api_base http://10.0.2.2:8787/api"); time.sleep(8)
down("เป็นพนักงานร้าน"); shot("s1-login")
entry()
open_page("orders"); time.sleep(2); shot("s6-orders")
open_page("menu"); time.sleep(2); shot("s7-menu")
