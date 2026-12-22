import { Link } from "@/app/router.tsx";
import { LangSwitch } from "@/components/LangSwitch.tsx";
import { PushCard } from "@/components/PushCard.tsx";
import { t } from "@/lib/i18n.ts";
import { api } from "@/lib/api.ts";
import { navigate } from "@/app/router.tsx";
import type { ShopRole } from "@/features/shop/ShopApp.tsx";
import { useSession } from "@/app/session.tsx";
import { logoutTo } from "@/features/auth/LoginOptions.tsx";
import { Glyph } from "@/features/shop/icons.tsx";
import { shopAsk } from "@/features/shop/components/ShopAsk.tsx";
import { toast } from "@/lib/motion.tsx";
import { webVersion } from "@/lib/version.ts";

/** หมวดเดียวกับแถบเมนูซ้ายบนคอม เพื่อให้หาเมนูเจอที่เดิมทั้งสองจอ */
const SECTIONS = [
  {
    label: "ลูกค้า",
    icon: "people",
    links: [
      ["/shop/notifications", "แจ้งเตือน", "ออเดอร์ใหม่ รีวิว Token ซัพพอร์ต ย้อนหลัง 7 วัน"],
      ["/shop/refunds", "คืนเงินลูกค้า", "ออเดอร์ที่ต้องโอนคืนลูกค้า"],
      ["/shop/problems", "ลูกค้าแจ้งปัญหา", "ตอบในแชทภายใน 24 ชม. ไม่อย่างนั้นทีมงานรับเรื่อง"],
      ["/shop/reviews", "รีวิว", "ดาวและความเห็นลูกค้า ตอบกลับได้"],
    ],
  },
  {
    label: "เมนูและการขาย",
    icon: "bowl",
    links: [
      ["/shop/promos", "ส่งเสริมการขาย", "ชุดคอมโบ ลดราคาเมนู ซื้อครบลด ซื้อ 1 แถม 1"],
      ["/shop/discounts", "โค้ดส่วนลด", "สร้างโค้ดให้ลูกค้ากรอกตอนสั่ง ดูจำนวนที่ใช้"],
    ],
  },
  {
    label: "ยอดขายและโฆษณา",
    icon: "chart",
    links: [
      ["/shop/report", "รายงานยอดขาย", "ยอดรายวัน เมนูขายดี"],
      ["/shop/payback", "ยอดโอนคืนจากแอป", "ส่วนลดโค้ดของแอปที่เราโอนคืนทุกวัน 11:00"],
      ["/shop/tokens", "Token และโฆษณา", "เติม Token แบนเนอร์ ดันอันดับ"],
    ],
  },
  {
    label: "ร้านของฉัน",
    icon: "sliders",
    links: [
      ["/shop/staff", "พนักงานและรหัสเชิญ", "ชวนพนักงานด้วยรหัสเชิญ กำหนดสิทธิ์"],
      ["/shop/settings", "ตั้งค่าร้าน", "เวลาเปิด-ปิด · ค่าส่ง · แผนที่ · รูป"],
      ["/shop/holidays", "วันหยุดร้าน", "หยุดวันนี้ · ตั้งวันหยุดล่วงหน้า ลูกค้าเห็นก่อน 7 วัน"],
      ["/shop/tables", "พิมพ์ QR โต๊ะ", "ให้ลูกค้าสแกนสั่งจากโต๊ะ"],
    ],
  },
] as const;

/** แท็บ "เพิ่มเติม" บนมือถือ: หน้าอื่น ๆ ของร้าน (พนักงานเห็นแค่ร้านที่ทำงาน + ออกจากร้าน) */
export default function MorePage({
  role = "owner",
  shopName,
  onLeft,
  badges = {},
}: {
  role?: ShopRole;
  shopName?: string;
  onLeft?: () => void;
  badges?: Record<string, number>;
}) {
  const staff = role === "front" || role === "delivery";
  const { reload } = useSession();
  async function leave() {
    const ok = await shopAsk({
      title: t("ออกจากร้าน {0}?", { 0: shopName ?? "" }),
      body: t("ต้องขอรหัสเชิญใหม่จากเจ้าของร้านถ้าจะกลับมา"),
      ok: t("ออกจากร้าน"),
      cancel: t("อยู่ต่อ"),
      danger: true,
    });
    if (!ok) return;
    try {
      await api("/staff/leave", { method: "POST", json: {} });
      onLeft?.();
      navigate("/account", true);
    } catch (e: any) {
      toast(e.message);
    }
  }
  return (
    <div className="sv2-more">
      <header className="sv2-head">
        <div className="txt">
          <h1>{t("เพิ่มเติม")}</h1>
          {!staff && <p>{t("หน้าอื่นของร้าน จัดหมวดเหมือนเมนูบนคอม")}</p>}
        </div>
      </header>
      {staff && (
        <section className="sv2-card">
          <div className="sv2-card-body">
            <strong>{shopName}</strong>
            <span className="small muted">
              {t("คุณเป็น{0} · เงิน พร้อมเพย์ Token รายงาน และการแก้เมนูเป็นของเจ้าของร้าน", {
                0: t(role === "front" ? "พนักงานหน้าร้าน/ครัว" : "พนักงานส่ง"),
              })}
            </span>
            <button className="sv2-btn danger" onClick={leave}>
              {t("ออกจากร้าน")}
            </button>
          </div>
        </section>
      )}
      {staff && (
        <Link href="/shop/notifications" className="sv2-more-row">
          <Glyph name="bell" />
          <span className="txt">
            <span className="lbl">{t("แจ้งเตือน")}</span>
            <span className="sub">{t("งานที่ได้รับมอบหมายและเรื่องของร้าน ย้อนหลัง 7 วัน")}</span>
          </span>
          {!!badges["/shop/notifications"] && <span className="sv2-count hot">{badges["/shop/notifications"]}</span>}
          <Glyph name="chev-r" size={18} />
        </Link>
      )}
      {!staff &&
        SECTIONS.map((sec) => (
          <nav key={sec.label} className="sv2-more-sec" aria-label={t(sec.label)}>
            <h2>
              <Glyph name={sec.icon} size={18} />
              {t(sec.label)}
            </h2>
            <div className="sv2-more-list">
              {sec.links.map(([href, label, sub]) => (
                <Link key={href} href={href} className="sv2-more-row">
                  <span className="txt">
                    <span className="lbl">{t(label)}</span>
                    <span className="sub">{t(sub)}</span>
                  </span>
                  {!!badges[href] && <span className="sv2-count hot">{badges[href]}</span>}
                  <Glyph name="chev-r" size={18} />
                </Link>
              ))}
            </div>
          </nav>
        ))}
      {!staff && (
        <Link href="/shop/support" className="sv2-more-row sv2-more-support">
          <Glyph name="help" />
          <span className="txt">
            <span className="lbl">{t("ติดต่อทีมงาน")}</span>
            <span className="sub">{t("ตอบในเวลาทำการ 9:00–21:00")}</span>
          </span>
          {!!badges["/shop/support"] && <span className="sv2-count hot">{badges["/shop/support"]}</span>}
          <Glyph name="chev-r" size={18} />
        </Link>
      )}
      <PushCard purpose={role === "delivery" ? t("แจ้งเมื่อร้านมอบงานส่งใหม่ให้คุณ") : t("แจ้งออเดอร์ใหม่และข้อความจากลูกค้า แม้ปิดหน้าจออยู่")} />
      <section className="sv2-card">
        <div className="sv2-card-body">
          <span className="small muted">{t('ติดตั้งลงหน้าจอโฮม: Android กด "ติดตั้งแอป" · iPhone กดแชร์ → เพิ่มไปยังหน้าจอโฮม')}</span>
          <div className="row between">
            <span className="small muted">{t("ภาษา")}</span>
            <LangSwitch />
          </div>
          <button className="sv2-btn" onClick={() => logoutTo(reload, "/shop")}>
            <Glyph name="logout" size={18} />
            {t("ออกจากระบบ")}
          </button>
          <span className="small muted">{t("เวอร์ชันเว็บ {0}", { 0: webVersion("shop") })}</span>
        </div>
      </section>
    </div>
  );
}
