package com.kintaewnee.customer

import android.content.Intent
import android.graphics.Point
import android.util.Log
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.*
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class MapUiTest {
    private val d = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
    private fun note(s: String) { Log.i("UILAB", s) }
    private fun shot(n: String) { d.executeShellCommand("screencap -p /data/local/tmp/shots/$n.png") }
    private fun find(s: String, ms: Long = 4000) = d.wait(Until.findObject(By.textContains(s)), ms)
    private fun tap(sel: BySelector): Boolean { for (i in 0 until 5) { try { (d.wait(Until.findObject(sel), 3000) ?: return false).click(); return true } catch (e: StaleObjectException) { Thread.sleep(500) } }; return false }
    private fun desc(s: String, ms: Long = 4000) = d.wait(Until.findObject(By.descContains(s)), ms)
    private fun down(max: Int, seen: () -> Boolean) { for (i in 0 until max) { if (seen()) return; d.swipe(d.displayWidth / 2, d.displayHeight * 7 / 10, d.displayWidth / 2, d.displayHeight * 3 / 10, 8); Thread.sleep(400) } }

    @Test fun maps() {
        d.executeShellCommand("mkdir -p /data/local/tmp/shots")
        val ctx = InstrumentationRegistry.getInstrumentation().targetContext
        ctx.startActivity(ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)!!.putExtra("ktn.skip_welcome", true).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TASK or Intent.FLAG_ACTIVITY_NEW_TASK))
        Thread.sleep(9000)
        d.findObject(By.textContains("Allow"))?.let { note("dialog ${it.text}"); d.pressBack(); Thread.sleep(1000) }
        d.findObject(By.text("Close app"))?.let { note("ปิดกล่องของเครื่องจำลอง"); it.click(); Thread.sleep(1500) }; shot("a1-home")
        repeat(4) { d.swipe(d.displayWidth / 2, d.displayHeight * 7 / 10, d.displayWidth / 2, d.displayHeight * 3 / 10, 20); Thread.sleep(700) }
        Thread.sleep(1500); shot("a1b-list")
        val ok = java.util.regex.Pattern.compile("ร้านทดสอบ (1|2|4|5|7|8|10|11|13|14|16|17|19|20|22|23|25|26|28|29|31|32|34|35|37|38|40)")
        // ชื่อร้านในรายการเปลี่ยนโหนดตลอด หาจากข้อความไม่นิ่ง → แตะการ์ดตรง ๆ แล้วดูว่าเข้าร้านไหม
        for (y in listOf(28, 44, 60, 28, 76)) { d.click(d.displayWidth * 45 / 100, d.displayHeight * y / 100); if (d.wait(Until.hasObject(By.text("ร้านส่ง").pkg(ctx.packageName)), 100) == true) Unit; Thread.sleep(2500); if (!d.hasObject(By.text("จับฉลาก"))) { note("เข้าร้านที่ $y%"); break } }
        Thread.sleep(3000); shot("a2-shop")
        down(40) { d.hasObject(By.descContains("แผนที่ตำแหน่งร้าน")) }
        d.swipe(d.displayWidth / 2, d.displayHeight * 6 / 10, d.displayWidth / 2, d.displayHeight * 3 / 10, 40); Thread.sleep(8000); shot("a3-map")
        val m = desc("แผนที่ตำแหน่งร้าน") ?: run { note("no map"); return }
        val r = m.visibleBounds; note("map $r")
        d.swipe(r.centerX() - 100, r.top + 60, r.centerX() - 100, r.top + 360, 30); Thread.sleep(1000)
        val r2 = desc("แผนที่ตำแหน่งร้าน")!!.visibleBounds; note("นิ้วเดียวลาก 300: แผนที่ขยับตามหน้า ${r2.top - r.top}"); shot("a4-one-finger")
        desc("แผนที่ตำแหน่งร้าน")!!.pinchOpen(0.7f, 800); Thread.sleep(4000)
        val r3 = desc("แผนที่ตำแหน่งร้าน")!!.visibleBounds; note("ถ่างสองนิ้ว: หน้าเลื่อน ${r3.top - r2.top}"); shot("a5-pinch")
        d.swipe(arrayOf(Point(r3.centerX() - 200, r3.centerY()), Point(r3.centerX() + 100, r3.centerY())), 20); Thread.sleep(250); shot("a6-hint")
        tap(By.descContains("ไปตำแหน่งของฉัน")); Thread.sleep(14000); shot("a7-me")
        d.swipe(d.displayWidth / 2, d.displayHeight * 3 / 10, d.displayWidth / 2, d.displayHeight * 7 / 10, 20); Thread.sleep(800)
        tap(By.descContains("เพิ่ม เมนู")); Thread.sleep(700); shot("a8-cart"); tap(By.textContains("ดูตะกร้า")); Thread.sleep(3000)
        shot("a9-checkout"); tap(By.textContains("ร้านส่ง")); Thread.sleep(6000); shot("a10-checkout-saved")
        tap(By.textContains("ปักหมุดเอง")); Thread.sleep(6000); shot("a11-pin")
        desc("แผนที่ เลื่อนให้หมุด")?.let { p ->
            val b = p.visibleBounds
            d.swipe(b.centerX(), b.centerY() - 60, b.centerX() - 150, b.centerY() + 150, 30); Thread.sleep(3000)
            note("ลากแผนที่ปักหมุด: หน้าเลื่อน ${desc("แผนที่ เลื่อนให้หมุด")!!.visibleBounds.top - b.top}"); shot("a12-pin-moved")
        } ?: note("no picker")
        val box = By.clazz("android.widget.EditText")
        if (tap(box)) { Thread.sleep(1500); for (i in 0 until 5) { try { d.findObject(box).text = "หอพัก"; break } catch (e: Exception) { Thread.sleep(700) } }
            Thread.sleep(3500); shot("a12a-search"); tap(By.text("หอพักทดสอบ")); Thread.sleep(5000); shot("a12b-picked") } else note("no search")
        for (i in 0 until 4) { if (d.hasObject(By.text("บัญชี"))) break; d.pressBack(); Thread.sleep(1200) }
        if (!d.hasObject(By.text("บัญชี"))) { note("หน้าหลักหาย"); shot("a13-lost"); return }
        tap(By.textContains("บัญชี")); Thread.sleep(2500); shot("a13-account")
        down(5) { d.hasObject(By.textContains("ที่อยู่ที่บันทึก")) }; tap(By.textContains("ที่อยู่ที่บันทึก")); Thread.sleep(8000); shot("a14-addresses")
        tap(By.textContains("แก้ไข")); Thread.sleep(6000); shot("a15-address-form")
    }
}
