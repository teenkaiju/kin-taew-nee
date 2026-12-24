import sys, time, subprocess, os
sys.path.insert(0, "android-shop-native")
os.makedirs("shots/phone", exist_ok=True)
subprocess.run(["adb", "install", "-r", os.environ["APK"]], check=True)
subprocess.run(["adb", "shell", "wm", "size", "1080x2400"]); subprocess.run(["adb", "shell", "wm", "density", "420"]); time.sleep(3)
src = open("android-shop-native/ci-phone-flow.py", encoding="utf8").read().split("\nfor part in (")[0]
exec(src)
adb("shell", "pm", "clear", PKG)
adb("shell", f"am start -W -n {PKG}/.MainActivity"); time.sleep(12); shot("e00-real-login"); print("REAL", [n[0] for n in nodes()])
for i, p in enumerate(["chat", "?chat=ci-o2", "more", "notifications", "report", "promos", "discounts", "reviews", "staff", "settings", "tables"]):
    open_page(p); time.sleep(3); shot(f"e{i + 1:02d}-" + "".join(c for c in p if c.isalnum()))
open_page("slip=ci-t3"); time.sleep(3); shot("e12-slip")
open_page("orders", "shop5"); time.sleep(2); shot("e13-courier")
