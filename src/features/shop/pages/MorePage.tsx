import { Link } from "@/app/router.tsx";
import { LangSwitch } from "@/components/LangSwitch.tsx";
import { PushCard } from "@/components/PushCard.tsx";
import { t } from "@/lib/i18n.ts";

const LINKS = [
  ["/shop/report", "รายงานยอดขาย", "ยอดรายวัน เมนูขายดี"],
  ["/shop/discounts", "โค้ดส่วนลด", "สร้างโค้ดให้ลูกค้ากรอกตอนสั่ง ดูจำนวนที่ใช้"],
  ["/shop/reviews", "รีวิว", "ดาวและความเห็นลูกค้า ตอบกลับได้"],
  ["/shop/refunds", "คืนเงิน", "ออเดอร์ที่ต้องโอนคืนลูกค้า"],
  ["/shop/tokens", "Token และโฆษณา", "เติม Token แบนเนอร์ ดันอันดับ"],
  ["/shop/settings", "ตั้งค่าร้าน วิธีรับ ค่าส่ง", "รูป เวลาเปิด-ปิด พร้อมเพย์ แผนที่ค่าส่ง"],
  ["/shop/support", "ติดต่อซัพพอร์ต", "คุยกับทีมงาน อนุญาตให้ช่วยตั้งค่าร้าน"],
] as const;

/** แท็บ "เพิ่มเติม" บนมือถือ: หน้าอื่น ๆ ของร้าน */
export default function MorePage() {
  return (
    <div className="stack" style={{ gap: 12 }}>
      <h1 style={{ fontSize: 26 }}>{t("เพิ่มเติม")}</h1>
      <nav className="stack" style={{ gap: 8 }} aria-label={t("หน้าอื่นของร้าน")}>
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
      <PushCard purpose={t("แจ้งออเดอร์ใหม่และข้อความจากลูกค้า แม้ปิดหน้าจออยู่")} />
      <div className="row between">
        <span className="small muted">{t("ภาษา")}</span>
        <LangSwitch />
      </div>
    </div>
  );
}
