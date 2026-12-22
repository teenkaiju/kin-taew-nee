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
        for (t in 0 until 6) {
            val b = d.findObjects(By.text(ok)).firstNotNullOfOrNull { o -> runCatching { o.visibleBounds }.getOrNull()?.takeIf { it.centerY() in d.displayHeight * 2 / 10..d.displayHeight * 8 / 10 } }
            if (b != null) { d.click(b.centerX(), b.centerY()); break }
            note("ลองใหม่"); Thread.sleep(1500)
        }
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
        desc("ไปตำแหน่งของฉัน")?.click(); Thread.sleep(4000); shot("a7-me")
        d.swipe(d.displayWidth / 2, d.displayHeight * 3 / 10, d.displayWidth / 2, d.displayHeight * 7 / 10, 20); Thread.sleep(800)
        desc("เพิ่ม เมนู")!!.click(); Thread.sleep(700); shot("a8-cart"); find("ดูตะกร้า")!!.click(); Thread.sleep(3000)
        shot("a9-checkout"); find("ร้านส่ง")!!.click(); Thread.sleep(6000); shot("a10-checkout-saved")
        find("ปักหมุดเอง")?.click(); Thread.sleep(6000); shot("a11-pin")
        desc("แผนที่ เลื่อนให้หมุด")?.let { p ->
            val b = p.visibleBounds
            d.swipe(b.centerX(), b.centerY() - 60, b.centerX() - 150, b.centerY() + 150, 30); Thread.sleep(3000)
            note("ลากแผนที่ปักหมุด: หน้าเลื่อน ${desc("แผนที่ เลื่อนให้หมุด")!!.visibleBounds.top - b.top}"); shot("a12-pin-moved")
        } ?: note("no picker")
        d.findObject(By.clazz("android.widget.EditText"))?.let { it.click(); it.text = "หอพัก"; Thread.sleep(2500); shot("a12a-search"); find("หอพักทดสอบ")?.click(); Thread.sleep(4000); shot("a12b-picked") } ?: note("no search")
        for (i in 0 until 4) { if (d.hasObject(By.text("บัญชี"))) break; d.pressBack(); Thread.sleep(1200) }
        if (!d.hasObject(By.text("บัญชี"))) { note("หน้าหลักหาย"); shot("a13-lost"); return }
        find("บัญชี")!!.click(); Thread.sleep(2500); shot("a13-account")
        down(5) { d.hasObject(By.textContains("ที่อยู่ที่บันทึก")) }; find("ที่อยู่ที่บันทึก")!!.click(); Thread.sleep(8000); shot("a14-addresses")
        find("แก้ไข")!!.click(); Thread.sleep(6000); shot("a15-address-form")
    }
}
