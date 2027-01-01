package com.kintaewnee.shop.store

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.view.View
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.RemoteViews
import android.widget.ScrollView

/** วิดเจ็ตทุกแบบในหน้าเดียวไว้ถ่ายภาพตรวจ (เฉพาะตัวทดสอบ): --ez ktn.widgets true · ข้อมูลเป็นตัวอย่าง */
object WidgetGallery {
    private const val AT = 1_798_283_760L
    private fun board(wait: Int, state: String = "open") = ShopSnap(AT, "board", state, wait, 5, 2)
    private val jobs = ShopSnap(AT, "jobs", out = 2, total = 2, jobs = listOf(ShopSnap.Job("1", "A1", true, "ตึกคณะวิศวะ ชั้น 1", 500.0), ShopSnap.Job("2", "A2", true, "หอพักซอย 7 ชื่อยาวมากจนต้องตัดท้าย", 900.0)))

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
        val w = ShopWidgets
        row(158, w.small(board(3)), w.small(board(0)))
        row(158, w.small(board(0, "paused")), w.small(jobs))
        row(338, w.medium(board(3)))
        row(338, w.medium(jobs))
        row(338, w.medium(ShopSnap(AT, "jobs")))
        row(158, w.small(null), w.small(ShopSnap(AT)))
        return ScrollView(ctx).apply { addView(page) }
    }

    /** ชวนวางวิดเจ็ตบนหน้าจอโฮม (ใช้ทดสอบเท่านั้น) */
    fun pin(ctx: Context) { AppWidgetManager.getInstance(ctx).requestPinAppWidget(ComponentName(ctx, ShopWidget::class.java), null, null) }
}
