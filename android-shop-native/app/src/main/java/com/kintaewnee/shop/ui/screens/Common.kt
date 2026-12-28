package com.kintaewnee.shop.ui.screens

import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.BuildConfig
import com.kintaewnee.shop.Config
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.Route
import com.kintaewnee.shop.ui.components.Ask
import com.kintaewnee.shop.ui.components.AskDialog
import com.kintaewnee.shop.ui.components.Badge
import com.kintaewnee.shop.ui.components.Card
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.LocalListPane
import com.kintaewnee.shop.ui.components.SecondaryButton
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.TextBtn
import com.kintaewnee.shop.ui.components.rememberOpen
import com.kintaewnee.shop.ui.nowSec
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.semibold
import kotlinx.coroutines.delay

/** เวลาปัจจุบัน (วินาที) ที่ขยับเองทุก 15 วินาที ใช้กับตัวจับเวลาบนการ์ด */
@Composable
fun rememberNow(): Long {
    var now by remember { mutableLongStateOf(nowSec()) }
    LaunchedEffect(Unit) {
        while (true) {
            delay(15_000)
            now = nowSec()
        }
    }
    return now
}

/** เปิดลิงก์ โทรออก หรือแผนที่ ด้วยแอปของเครื่อง */
fun Context.openUrl(url: String) {
    val action = if (url.startsWith("tel:")) Intent.ACTION_DIAL else Intent.ACTION_VIEW
    try {
        startActivity(Intent(action, Uri.parse(url)))
    } catch (e: ActivityNotFoundException) {
        Toast.show("เครื่องนี้ไม่มีแอปสำหรับเปิดลิงก์")
    }
}

fun Context.copyText(text: String) {
    (getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("กินแถวนี้", text))
    Toast.show("คัดลอกแล้ว")
}

fun Context.shareText(text: String) =
    startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null))

@Composable
fun TermsLinks() {
    val link = TextLinkStyles(SpanStyle(color = K.colors.brandDark, textDecoration = TextDecoration.Underline))
    androidx.compose.material3.Text(
        buildAnnotatedString {
            append("ครั้งแรกที่เข้าใช้ จะให้อ่านและกดยอมรับ")
            withLink(LinkAnnotation.Url("${Config.CUSTOMER_ORIGIN}/terms", link)) { append("ข้อกำหนดการใช้งาน") }
            append("และ")
            withLink(LinkAnnotation.Url("${Config.CUSTOMER_ORIGIN}/privacy", link)) { append("นโยบายความเป็นส่วนตัว") }
        },
        Modifier.fillMaxWidth(), K.colors.muted, style = KType.caption, textAlign = TextAlign.Center,
    )
}

@Composable
fun RowLabel(icon: ImageVector, title: String, sub: String? = null, badge: Int = 0, selected: Boolean = false, onClick: () -> Unit) {
    val shape = RoundedCornerShape(14.dp)
    Row(
        Modifier.fillMaxWidth().tap(onClick = onClick).clip(shape).background(K.colors.surface)
            .border(if (selected) 2.dp else 1.dp, if (selected) K.colors.brand else K.colors.line, shape).padding(12.dp),
        Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
    ) {
        Box(Modifier.size(40.dp).clip(RoundedCornerShape(11.dp)).background(K.colors.brandTint), Alignment.Center) { Ic(icon, 21.dp, K.colors.brandDark) }
        Column(Modifier.weight(1f)) {
            T(title, KType.body.semibold())
            if (sub != null) Hint(sub)
        }
        Badge(badge)
        Ic(Icons.AutoMirrored.Filled.KeyboardArrowRight)
    }
}

@Composable
fun MoreRow(route: Route, icon: ImageVector, title: String, sub: String? = null, badge: Int = 0) {
    val open = rememberOpen()
    RowLabel(icon, title, sub, badge, LocalListPane.current?.selected == route) { open(route) }
}

/** บัญชีที่ใช้อยู่ + ออกจากระบบ */
@Composable
fun AccountCard() {
    var ask by remember { mutableStateOf<Ask?>(null) }
    val user = App.session.user
    Card {
        T(user?.name.orEmpty(), KType.headline)
        user?.email?.let { Hint(it) }
        TermsLinks()
        SecondaryButton("ออกจากระบบ") {
            ask = Ask("ออกจากระบบ?", "ออเดอร์ใหม่จะไม่เตือนในเครื่องนี้จนกว่าจะเข้าใหม่", "ออกจากระบบ") { launchApp { App.session.logout() } }
        }
        TextBtn("ลบบัญชี", color = K.colors.bad) { App.router.push(Route.DeleteAccount) }
        T("เวอร์ชัน ${BuildConfig.VERSION_NAME}", KType.caption, K.colors.muted)
    }
    AskDialog(ask) { ask = null }
}
