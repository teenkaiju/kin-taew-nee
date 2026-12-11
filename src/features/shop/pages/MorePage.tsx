import { Link } from "@/app/router.tsx";
import { LangSwitch } from "@/components/LangSwitch.tsx";
import { PushCard } from "@/components/PushCard.tsx";
import { t } from "@/lib/i18n.ts";
import { api } from "@/lib/api.ts";
import { navigate } from "@/app/router.tsx";
import type { ShopRole } from "@/features/shop/ShopApp.tsx";
import { useSession } from "@/app/session.tsx";
import { logoutTo } from "@/features/auth/LoginOptions.tsx";
import { ChevronIcon, InfoIcon } from "@/features/shop/icons.tsx";

const LINKS = [
  ["/shop/report", "รายงานยอดขาย", "ยอดรายวัน เมนูขายดี"],
  ["/shop/promos", "ส่งเสริมการขาย", "ชุดคอมโบ ลดราคาเมนู ซื้อครบลด ซื้อ 1 แถม 1"],
  ["/shop/discounts", "โค้ดส่วนลด", "สร้างโค้ดให้ลูกค้ากรอกตอนสั่ง ดูจำนวนที่ใช้"],
  ["/shop/reviews", "รีวิว", "ดาวและความเห็นลูกค้า ตอบกลับได้"],
  ["/shop/refunds", "คืนเงิน", "ออเดอร์ที่ต้องโอนคืนลูกค้า"],
  ["/shop/tokens", "Token และโฆษณา", "เติม Token แบนเนอร์ ดันอันดับ"],
  ["/shop/staff", "พนักงาน", "ชวนพนักงานด้วยรหัสเชิญ กำหนดสิทธิ์"],
  ["/shop/settings", "ตั้งค่าร้าน", "เวลาเปิด-ปิด · ค่าส่ง · แผนที่ · รูป"],
] as const;

/** แท็บ "เพิ่มเติม" บนมือถือ: หน้าอื่น ๆ ของร้าน (พนักงานเห็นแค่ร้านที่ทำงาน + ออกจากร้าน) */
export default function MorePage({ role = "owner", shopName, onLeft }: { role?: ShopRole; shopName?: string; onLeft?: () => void }) {
  const staff = role === "front" || role === "delivery";
  const { reload } = useSession();
  async function leave() {
    if (!confirm(t("ออกจากร้าน {0}? ต้องขอรหัสเชิญใหม่ถ้าจะกลับมา", { 0: shopName ?? "" }))) return;
    try {
      await api("/staff/leave", { method: "POST", json: {} });
      onLeft?.();
      navigate("/account", true);
    } catch (e: any) {
      alert(e.message);
    }
  }
  return (
    <div className="stack shop-more" style={{ gap: 12 }}>
      <h1 style={{ fontSize: 22 }}>{t("เพิ่มเติม")}</h1>
      {staff && (
        <section className="card stack" style={{ gap: 6 }}>
          <strong>{shopName}</strong>
          <span className="small muted">
            {t("คุณเป็น{0} · เงิน พร้อมเพย์ Token รายงาน และการแก้เมนูเป็นของเจ้าของร้าน", { 0: t(role === "front" ? "พนักงานหน้าร้าน/ครัว" : "พนักงานส่ง") })}
          </span>
          <button className="btn danger" style={{ alignSelf: "flex-start" }} onClick={leave}>
            {t("ออกจากร้าน")}
          </button>
        </section>
      )}
      <nav className="shop-more-list" aria-label={t("หน้าอื่นของร้าน")} hidden={staff}>
        {LINKS.map(([href, label, sub]) => (
          <Link key={href} href={href} className="shop-more-row">
            <span className="txt">
              <span className="lbl">{t(label)}</span>
              <span className="small muted">{t(sub)}</span>
            </span>
            <ChevronIcon />
          </Link>
        ))}
      </nav>
      <div className="stack" style={{ gap: 10 }}>
        {!staff && (
          <Link href="/shop/support" className="btn shop-more-support">
            <InfoIcon />
            {t("ติดต่อซัพพอร์ต")}
          </Link>
        )}
        <PushCard purpose={role === "delivery" ? t("แจ้งเมื่อร้านมอบงานส่งใหม่ให้คุณ") : t("แจ้งออเดอร์ใหม่และข้อความจากลูกค้า แม้ปิดหน้าจออยู่")} />
        <span className="small muted">{t('ติดตั้งลงหน้าจอโฮม: Android กด "ติดตั้งแอป" · iPhone กดแชร์ → เพิ่มไปยังหน้าจอโฮม')}</span>
        <div className="row between">
          <span className="small muted">{t("ภาษา")}</span>
          <LangSwitch />
        </div>
        <button className="btn" style={{ alignSelf: "flex-start" }} onClick={() => logoutTo(reload, "/shop")}>
          {t("ออกจากระบบ")}
        </button>
      </div>
    </div>
  );
}
