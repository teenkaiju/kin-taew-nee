import { Link } from "@/app/router.tsx";
import { LangSwitch } from "@/components/LangSwitch.tsx";
import { PushCard } from "@/components/PushCard.tsx";
import { t } from "@/lib/i18n.ts";
import { api } from "@/lib/api.ts";
import { navigate } from "@/app/router.tsx";
import type { ShopRole } from "@/features/shop/ShopApp.tsx";
import { useSession } from "@/app/session.tsx";
import { logoutTo } from "@/features/auth/LoginOptions.tsx";

const LINKS = [
  ["/shop/report", "รายงานยอดขาย", "ยอดรายวัน เมนูขายดี"],
  ["/shop/promos", "ส่งเสริมการขาย", "ชุดคอมโบ ลดราคาเมนู ซื้อครบลด ซื้อ 1 แถม 1"],
  ["/shop/discounts", "โค้ดส่วนลด", "สร้างโค้ดให้ลูกค้ากรอกตอนสั่ง ดูจำนวนที่ใช้"],
  ["/shop/reviews", "รีวิว", "ดาวและความเห็นลูกค้า ตอบกลับได้"],
  ["/shop/refunds", "คืนเงิน", "ออเดอร์ที่ต้องโอนคืนลูกค้า"],
  ["/shop/tokens", "Token และโฆษณา", "เติม Token แบนเนอร์ ดันอันดับ"],
  ["/shop/staff", "พนักงาน", "ชวนพนักงานด้วยรหัสเชิญ กำหนดสิทธิ์"],
  ["/shop/settings", "ตั้งค่าร้าน วิธีรับ ค่าส่ง", "รูป เวลาเปิด-ปิด พร้อมเพย์ แผนที่ค่าส่ง"],
  ["/shop/support", "ติดต่อซัพพอร์ต", "คุยกับทีมงาน อนุญาตให้ช่วยตั้งค่าร้าน"],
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
    <div className="stack" style={{ gap: 12 }}>
      <h1 style={{ fontSize: 26 }}>{t("เพิ่มเติม")}</h1>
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
      <nav className="stack" style={{ gap: 8 }} aria-label={t("หน้าอื่นของร้าน")} hidden={staff}>
        {LINKS.map(([href, label, sub]) => (
          <Link key={href} href={href} className="card row between" style={{ color: "var(--ink)", padding: 14 }}>
            <span className="stack" style={{ gap: 2 }}>
              <strong>{t(label)}</strong>
              <span className="small muted">{t(sub)}</span>
            </span>
            <span aria-hidden="true">›</span>
          </Link>
        ))}
      </nav>
      <PushCard purpose={role === "delivery" ? t("แจ้งเมื่อร้านมอบงานส่งใหม่ให้คุณ") : t("แจ้งออเดอร์ใหม่และข้อความจากลูกค้า แม้ปิดหน้าจออยู่")} />
      <div className="row between">
        <span className="small muted">{t("ภาษา")}</span>
        <LangSwitch />
      </div>
      <button className="btn" style={{ alignSelf: "flex-start" }} onClick={() => logoutTo(reload, "/shop")}>
        {t("ออกจากระบบ")}
      </button>
    </div>
  );
}
