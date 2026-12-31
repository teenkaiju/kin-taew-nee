package com.kintaewnee.customer.store

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.view.View
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.RemoteViews
import android.widget.ScrollView
import com.kintaewnee.customer.api.OrderDetail.Live

/** วิดเจ็ตทุกแบบในหน้าเดียวไว้ถ่ายภาพตรวจ (เฉพาะ debug และ smoke): --ez ktn.widgets true · ข้อมูลเป็นตัวอย่าง */
object WidgetGallery {
    private fun order(live: Live, method: String = "pickup", more: Int = 0) =
        WidgetSnap(order = WidgetSnap.Order("x", "A113", "ข้าวมันไก่ป้าแดง", method, live), more = more)

    fun view(ctx: Context): View {
        val dp = ctx.resources.displayMetrics.density
        val page = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL; setPadding((12 * dp).toInt(), (40 * dp).toInt(), 0, (40 * dp).toInt()); setBackgroundColor(0xFF4A291C.toInt()) }
        fun row(width: Int, vararg v: RemoteViews) = page.addView(LinearLayout(ctx).apply {
            v.forEach {
                val box = FrameLayout(ctx)
                box.addView(it.apply(ctx, box))
                addView(box, LinearLayout.LayoutParams((width * dp).toInt(), (158 * dp).toInt()).apply { setMargins(0, 0, (12 * dp).toInt(), (12 * dp).toInt()) })
            }
        })
        val w = HomeWidgets
        val again = WidgetSnap(again = WidgetSnap.Again("x", "ข้าวมันไก่ป้าแดง", "ข้าวมันไก่ต้ม 2, น้ำเก๊กฮวย 1"))
        val favs = WidgetSnap(favs = listOf(WidgetSnap.Fav("1", "ข้าวมันไก่ป้าแดง", 4), WidgetSnap.Fav("2", "กะเพราครัวแม่ศรี", 0), WidgetSnap.Fav("3", "ก๋วยเตี๋ยวเรือลุงชัย ชื่อยาวมากจนต้องตัด", 12)))
        row(338, w.medium(order(Live("cooking", ahead = 12), more = 1), false))
        row(338, w.medium(order(Live("ready", pin = "4821")), false))
        row(338, w.medium(favs, false))
        row(158, w.small(order(Live("cooking", ahead = 2)), false), w.small(order(Live("ready", pin = "4821")), false))
        row(158, w.small(again, false), w.spin())
        row(158, w.small(order(Live("waiting")), false), w.small(null, false))
        row(158, w.small(order(Live("answer")), false), w.small(WidgetSnap(), false))
        row(338, w.medium(order(Live("out", left = 1_798_284_480), "delivery"), false))
        return ScrollView(ctx).apply { addView(page) }
    }

    /** ชวนวางวิดเจ็ตบนหน้าจอโฮม (ใช้ทดสอบเท่านั้น) */
    fun pin(ctx: Context) { android.util.Log.i("KTN", "pin " + AppWidgetManager.getInstance(ctx).requestPinAppWidget(ComponentName(ctx, OrderWidget::class.java), null, null)) }
}
