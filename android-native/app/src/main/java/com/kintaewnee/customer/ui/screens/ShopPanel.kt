package com.kintaewnee.customer.ui.screens

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsBottomHeight
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.outlined.AccessTime
import androidx.compose.material.icons.outlined.Navigation
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.Hours
import com.kintaewnee.customer.api.Review
import com.kintaewnee.customer.api.ReviewsResponse
import com.kintaewnee.customer.api.ShopDetail
import com.kintaewnee.customer.ui.components.*
import com.kintaewnee.customer.ui.nowSec
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.bold
import com.kintaewnee.customer.ui.theme.semibold
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import java.util.Locale

// รีวิวและรายละเอียดร้านบนมือถือ: กดดาว = แผ่นรีวิว · ลากขึ้นสุดหรือกด "รายละเอียด" = หน้ารายละเอียดร้าน

/** แผ่นรีวิวพักห่างจากบนสุดเท่านี้ */
const val REVIEW_REST = 0.15f
private const val FEW = 6

/** รีวิวที่โหลดแล้วและตัวกรอง ใช้ร่วมกันระหว่างแผ่นกับหน้ารายละเอียด จึงไม่หายตอนขยาย */
@Stable
class ShopReviews(private val shopId: String, val count: Int, val rating: Double?) {
    var all by mutableStateOf<List<Review>?>(if (count > 0) null else emptyList())
        private set
    var error by mutableStateOf<String?>(null)
        private set

    suspend fun load() {
        if (count <= 0) return
        error = null
        try { all = Api.get<ReviewsResponse>("/shops/$shopId/reviews").reviews } catch (e: CancellationException) { throw e } catch (e: Exception) { if (all == null) error = e.message ?: "โหลดรีวิวไม่ได้" }
    }

    /** เซิร์ฟเวอร์ส่งมาแค่ชุดล่าสุด: นับดาวและป้ายได้ต่อเมื่อได้มาครบทุกรีวิว */
    val whole: Boolean get() = (all?.size ?: 0) >= count
    fun shown(tag: String?) = all.orEmpty().filter { tag == null || tag in it.tags.orEmpty() }
}

@Composable
fun BoxScope.ShopPanel(rise: Rise, d: ShopDetail, reviews: ShopReviews, canBlock: Boolean, onShare: () -> Unit, onBlock: () -> Unit) = RiseLayer(rise, if (rise.rest > 0f) "รีวิว" else "รายละเอียดร้าน") {
    val scope = rememberCoroutineScope()
    var tag by rememberSaveable { mutableStateOf<String?>(null) }
    val full = rise.rest == 0f
    val page by animateFloatAsState(if (full) 1f else 0f, tween(180), label = "page")
    // ขยายจากแผ่นรีวิว = เริ่มที่ช่วงรีวิว · กดรายละเอียด = เริ่มบนสุด
    val fromReviews = remember { !full }
    val place = d.shop.lat != null && d.shop.lng != null
    val list = rememberLazyListState(if (fromReviews) (if (place) 2 else 1) else 0)
    LaunchedEffect(reviews) { if (reviews.all == null) reviews.load() }
    val shown = reviews.shown(tag)
    val retry: () -> Unit = { scope.launch { reviews.load() } }
    if (page < 1f) Column(Modifier.fillMaxSize().clip(RoundedCornerShape(topStart = 26.dp, topEnd = 26.dp)).background(K.colors.surface)) {
        Column(Modifier.fillMaxWidth().riseHandle(rise)) {
            Grip()
            Row(Modifier.padding(start = 16.dp, end = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("รีวิว", style = KType.title2, color = K.colors.ink, modifier = Modifier.weight(1f).semantics { heading() })
                IconRound(Icons.Filled.Close, "ปิด", { rise.hide() }, size = 48.dp, glyph = 20.dp, bg = K.colors.fill)
            }
        }
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 6.dp, bottom = 120.dp)) {
            item(key = "sum") { ReviewSum(reviews, tag, { tag = it }, retry) }
            items(shown, key = { it.id ?: "${it.createdAt}${it.name}" }) { ReviewRow(it) }
            item(key = "end") { ReviewEnd(reviews) }
        }
    }
    if (page > 0f) ShopDetailsPage(d, reviews, tag, { tag = it }, list, retry, canBlock, { rise.hide() }, onShare, onBlock, Modifier.graphicsLayer { alpha = page })
}

// ---------------- หน้ารายละเอียด ----------------

@Composable
private fun ShopDetailsPage(
    d: ShopDetail, reviews: ShopReviews, tag: String?, onTag: (String?) -> Unit, list: LazyListState, retry: () -> Unit, canBlock: Boolean,
    onBack: () -> Unit, onShare: () -> Unit, onBlock: () -> Unit, modifier: Modifier,
) {
    val c = K.colors
    val shop = d.shop
    val shown = reviews.shown(tag)
    Column(modifier.fillMaxSize().background(c.bgSoft)) {
        PhoneBar("รายละเอียดร้าน", onBack) { IconRound(Icons.Outlined.Share, "แชร์ร้าน", onShare, glyph = 20.dp, bg = Color.Transparent) }
        BoxWithConstraints(Modifier.weight(1f)) {
            val room = maxHeight
            LazyColumn(Modifier.fillMaxSize(), list, PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp)) {
                item(key = "about") { Sheet18(Modifier.padding(top = 8.dp), spacing = 14.dp) { About(shop) } }
                if (shop.lat != null && shop.lng != null) item(key = "place") { Sheet18(Modifier.padding(top = 12.dp), spacing = 12.dp) { Where(shop) } }
                reviewCard(reviews, shown, tag, onTag, retry, room)
                if (canBlock) item(key = "block") { TextLink("บล็อกร้านนี้", onBlock, Modifier.fillMaxWidth().padding(top = 8.dp).heightIn(min = 48.dp), color = c.muted) }
                item(key = "nav") { Spacer(Modifier.windowInsetsBottomHeight(WindowInsets.navigationBars)) }
            }
        }
    }
}

/** การ์ดรีวิว · ชุดแรกอยู่ในแถวเดียวกันและสูงอย่างน้อยเต็มจอ เพื่อให้ช่วงรีวิวขึ้นมาอยู่บนสุดได้แม้มีรีวิวไม่กี่อัน */
private fun LazyListScope.reviewCard(reviews: ShopReviews, shown: List<Review>, tag: String?, onTag: (String?) -> Unit, retry: () -> Unit, room: Dp) {
    val rest = shown.drop(FEW)
    item(key = "reviews") {
        Box(if (rest.isEmpty()) Modifier.heightIn(min = room) else Modifier) {
            val foot = if (rest.isEmpty()) 18.dp else 0.dp
            Column(Modifier.padding(top = 12.dp).fillMaxWidth().clip(RoundedCornerShape(18.dp, 18.dp, foot, foot)).background(K.colors.surface).padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = if (rest.isEmpty()) 4.dp else 0.dp)) {
                Text("รีวิว", style = KType.title3.bold(), color = K.colors.ink, modifier = Modifier.padding(bottom = 10.dp).semantics { heading() })
                ReviewSum(reviews, tag, onTag, retry)
                shown.take(FEW).forEach { androidx.compose.runtime.key(it.id) { ReviewRow(it) } }
                if (rest.isEmpty()) ReviewEnd(reviews)
            }
        }
    }
    items(rest, key = { it.id ?: "${it.createdAt}${it.name}" }) { Box(Modifier.background(K.colors.surface).padding(horizontal = 16.dp)) { ReviewRow(it) } }
    if (rest.isNotEmpty()) item(key = "reviews-end") { Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(bottomStart = 18.dp, bottomEnd = 18.dp)).background(K.colors.surface).padding(start = 16.dp, end = 16.dp, bottom = 4.dp)) { ReviewEnd(reviews) } }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun About(shop: ShopDetail.Shop) {
    val c = K.colors
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
        Thumb(shop.imageUrl, 72.dp, radius = 16.dp)
        Column(Modifier.weight(1f)) {
            Text(shop.name, style = KType.title3.bold().copy(fontSize = 20.sp, lineHeight = 28.sp), color = c.ink, modifier = Modifier.semantics { heading() })
            if (shop.description.isNotEmpty()) Text(shop.description, style = KType.subheadline, color = c.muted)
            ScoreLine(shop)
        }
    }
    shop.hours?.let { h ->
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            FlowRow(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(Icons.Outlined.AccessTime, null, Modifier.size(20.dp), tint = c.ink)
                    Text("เวลาเปิดร้าน", style = KType.headline, color = c.ink)
                }
                Text(openUntil(shop), style = KType.subheadline.semibold(), color = if (shop.isOpen) c.ok else c.bad)
            }
            if (h.auto) {
                val today = bkkClock(nowSec()).first
                hoursGroups(h).forEach { (days, slots) ->
                    val now = today in days
                    Fact(dayNames(days), slots.ifEmpty { "หยุด" }, if (slots.isEmpty()) c.muted else c.ink, if (slots.isEmpty()) c.muted else c.ink, now)
                }
            }
        }
        RowLine(inset = 0.dp)
    }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        val ways = listOfNotNull("รับที่ร้าน".takeIf { shop.methods.pickup }, "ร้านส่ง".takeIf { shop.methods.delivery }, "กินที่ร้าน".takeIf { shop.methods.dinein })
        if (ways.isNotEmpty()) Fact("รับอาหาร", ways.joinToString(" · "))
        val fee = shop.delivery?.takeIf { shop.methods.delivery }
        if (fee != null && fee.fees.isNotEmpty()) {
            Fact("ค่าส่ง", fee.fees)
            fee.offers.forEach { (what, how) -> Fact(what, how.trim()) }
        }
    }
}

/** ซ้ายบอกว่าอะไร ขวาบอกค่า */
@Composable
private fun Fact(a: String, b: String, left: Color = K.colors.muted, right: Color = K.colors.ink, strong: Boolean = false) {
    val style = if (strong) KType.callout.semibold() else KType.callout
    Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}, Arrangement.spacedBy(16.dp)) {
        Text(a, style = style, color = left)
        Text(b, style = style, color = right, textAlign = TextAlign.End, modifier = Modifier.weight(1f))
    }
}

@Composable
private fun ScoreLine(shop: ShopDetail.Shop) {
    val c = K.colors
    Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(4.dp), Alignment.CenterVertically) {
        Icon(Icons.Filled.Star, null, Modifier.size(16.dp), tint = P.star)
        Text(shop.rating?.let(::score) ?: "ใหม่", style = KType.subheadline.bold(), color = c.ink)
        if ((shop.ratingCount ?: 0) > 0) Text("${shop.ratingCount} รีวิว", style = KType.subheadline, color = c.muted)
    }
}

fun score(v: Double): String = String.format(Locale.US, "%.1f", v)

/** "เปิดอยู่ ถึง 16:00" · "ปิดอยู่" */
private fun openUntil(shop: ShopDetail.Shop): String {
    val slot = shop.hours?.takeIf { shop.isOpen && it.auto }?.let { currentSlot(it, nowSec()) }
    return if (!shop.isOpen) "ปิดอยู่" else if (slot != null) "เปิดอยู่ ถึง ${fmtMinute(slot[1] % 1440)}" else "เปิดอยู่"
}

/** วันติดกันที่เวลาเหมือนกันรวมเป็นแถวเดียว จันทร์ → อาทิตย์ */
fun hoursGroups(h: Hours): List<Pair<List<Int>, String>> {
    val out = mutableListOf<Pair<MutableList<Int>, String>>()
    for (d in listOf(1, 2, 3, 4, 5, 6, 0)) {
        val t = slotsText(h.days.getOrNull(d).orEmpty()).replace("–", " – ")
        if (out.lastOrNull()?.second == t) out.last().first += d else out += mutableListOf(d) to t
    }
    return out
}

private fun dayNames(days: List<Int>) = when (days.size) { 7 -> "ทุกวัน"; 1 -> DAY_TH[days[0]]; else -> "${DAY_TH[days.first()]} – ${DAY_TH[days.last()]}" }

@Composable
private fun Where(shop: ShopDetail.Shop) {
    val c = K.colors
    val ctx = LocalContext.current
    val here by AppState.location.location.collectAsState()
    val far = remember(here, shop.lat, shop.lng) { AppState.location.distanceText(shop.lat, shop.lng) }
    Column {
        Text("ที่ตั้งร้าน", style = KType.title3.bold(), color = c.ink, modifier = Modifier.semantics { heading() })
        if (far != null) Text("ห่างจากคุณ $far", style = KType.footnote, color = c.muted)
    }
    PlaceMap(MapPoint.of(shop.lat!!, shop.lng!!), height = 170.dp)
    PillButton("นำทางไปร้าน", { wayTo(ctx, shop.name, shop.lat, shop.lng) }, kind = Kind.Line, height = 48.dp, size = 15, icon = Icons.Outlined.Navigation)
}

// ---------------- รีวิว ----------------

/** คะแนนรวม แถบดาว และตัวกรองตามป้าย · กำลังโหลด / โหลดไม่ได้ก็บอกตรงนี้ */
@Composable
private fun ReviewSum(r: ShopReviews, tag: String?, onTag: (String?) -> Unit, retry: () -> Unit) {
    val c = K.colors
    val all = r.all
    Column(Modifier.fillMaxWidth().padding(bottom = 12.dp), Arrangement.spacedBy(14.dp)) {
        if (r.count > 0) Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(18.dp), Alignment.CenterVertically) {
            Column(Modifier.semantics(mergeDescendants = true) {}, horizontalAlignment = Alignment.CenterHorizontally) {
                Text(r.rating?.let(::score) ?: "ใหม่", style = KType.largeTitle.copy(fontSize = 36.sp, lineHeight = 46.sp), color = c.ink)
                Text("${r.count} รีวิว", style = KType.footnote, color = c.muted)
            }
            if (all != null && r.whole) Column(Modifier.weight(1f), Arrangement.spacedBy(3.dp)) {
                for (n in 5 downTo 1) { val k = all.count { it.rating == n }; Bar(n, k, k.toFloat() / all.size.coerceAtLeast(1)) }
            }
        }
        if (all == null) {
            if (r.error == null) Loading() else Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(r.error!!, style = KType.callout, color = c.muted, textAlign = TextAlign.Center)
                TextLink("ลองใหม่", retry, Modifier.heightIn(min = 48.dp))
            }
        } else if (all.isEmpty()) Text("ยังไม่มีรีวิว", style = KType.callout, color = c.muted)
        else {
            val tags = reviewTagNames.map { (code, name) -> Triple(code, name, all.count { code in it.tags.orEmpty() }) }.filter { it.third > 0 }
            if (tags.isNotEmpty()) Row(Modifier.horizontalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
                NoteChip("ทั้งหมด", tag == null, height = 48.dp) { onTag(null) }
                tags.forEach { (code, name, n) -> NoteChip(if (r.whole) "$name $n" else name, tag == code, height = 48.dp) { onTag(if (tag == code) null else code) } }
            }
        }
    }
}

@Composable
private fun Bar(stars: Int, n: Int, part: Float) {
    val c = K.colors
    Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) { contentDescription = "$stars ดาว $n รีวิว" }, Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        Text("$stars", style = KType.caption, color = c.muted)
        Box(Modifier.weight(1f).height(6.dp).clip(CircleShape).background(P.rule)) { Box(Modifier.fillMaxWidth(part).height(6.dp).background(P.star)) }
        Text("$n", style = KType.caption, color = c.muted, modifier = Modifier.widthIn(min = 10.dp))
    }
}

@Composable
private fun ReviewRow(r: Review) = Column(Modifier.fillMaxWidth()) {
    RowLine(inset = 0.dp)
    Spacer(Modifier.height(12.dp))
    ReviewItem(r)
}

@Composable
private fun ReviewEnd(r: ShopReviews) {
    val n = r.all?.size ?: 0
    if (n > 0 && !r.whole) Text("แสดง $n รีวิวล่าสุด", style = KType.footnote, color = K.colors.muted, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp))
}
