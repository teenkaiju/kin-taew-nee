import { DutySwitch, type Duty } from "../components/DutySwitch.tsx";
import { Link } from "@/app/router.tsx";
import { LangSwitch } from "@/components/LangSwitch.tsx";
import { PushCard } from "@/components/PushCard.tsx";
import { t } from "@/lib/i18n.ts";
import { api, baht } from "@/lib/api.ts";
import { useWide } from "@/lib/use-wide.ts";
import { playSound, unlockShopSound } from "@/lib/sound.ts";
import type { Today } from "@/features/shop/ShopLayout.tsx";
import { navigate } from "@/app/router.tsx";
import type { ShopRole } from "@/features/shop/ShopApp.tsx";
import { useSession } from "@/app/session.tsx";
import { logoutTo } from "@/features/auth/LoginOptions.tsx";
import { Glyph } from "@/features/shop/icons.tsx";
import { SheetRow } from "@/features/shop/components/Sheet.tsx";
import { shopAsk } from "@/features/shop/components/ShopAsk.tsx";
import { toast } from "@/lib/motion.tsx";
import { webVersion } from "@/lib/version.ts";

/** กลุ่มและลำดับเดียวกับแอป (ios-shop PhoneMore / WideMore) */
const GROUPS: { label: string; links: [href: string, icon: string, label: string][] }[] = [
  {
    label: "การขาย",
    links: [
      ["/shop/report", "chart", "รายงานยอดขาย"],
      ["/shop/promos", "tag", "ส่งเสริมการขาย"],
      ["/shop/discounts", "slip", "โค้ดส่วนลด"],
      ["/shop/tokens", "coin", "Token และโฆษณา"],
      ["/shop/payback", "bank", "ยอดโอนคืนจากแอป"],
    ],
  },
  {
    label: "ร้าน",
    links: [
      ["/shop/reviews", "star", "รีวิว"],
      ["/shop/staff", "people", "พนักงานและรหัสเชิญ"],
      ["/shop/settings", "sliders", "ตั้งค่าร้าน"],
      ["/shop/holidays", "cal", "วันหยุดร้าน"],
      ["/shop/tables", "qr", "พิมพ์ QR โต๊ะ"],
      ["/shop/poster", "photo", "โปสเตอร์และ QR ร้าน"],
      ["/shop/ready", "sound", "เช็กก่อนเปิดร้าน"],
      ["/shop/practice", "orders", "ซ้อมรับออเดอร์"],
    ],
  },
  {
    label: "ลูกค้าและทีมงาน",
    links: [
      ["/shop/refunds", "back", "คืนเงินลูกค้า"],
      ["/shop/problems", "warn", "ลูกค้าแจ้งปัญหา"],
      ["/shop/blocked", "lock", "ลูกค้าที่บล็อก"],
      ["/shop/support", "help", "ติดต่อทีมงาน"],
    ],
  },
];

/** รายการหน้าอื่นของร้าน: มือถือ = ทั้งหน้า · จอกว้าง = ช่องซ้ายค้างไว้ (compact) */
export function MoreList({ path, badges = {}, today, compact }: { path?: string; badges?: Record<string, number>; today?: Today | null; compact?: boolean }) {
  const due = badges["/shop/refunds"] ?? 0;
  const row = (href: string, icon: string, label: string) => {
    // /shop/more ในช่องซ้าย = หน้าบัญชี ไม่มีอะไรค้างของตัวเอง (เลขบนแท็บเพิ่มเติมคือผลรวมของแถวอื่น)
    const n = href === "/shop/more" ? 0 : (badges[href] ?? 0);
    const value = n ? t("{0} ใหม่", { 0: n }) : href === "/shop/report" && today?.sales != null ? baht(today.sales) : null;
    return (
      <Link key={href} href={href} className={`sa-row${path === href ? " on" : ""}`} aria-current={path === href ? "page" : undefined}>
        {!compact && <Glyph name={icon} />}
        <span className="txt">
          <span className="lbl">{t(label)}</span>
        </span>
        {value ? <span className={`val${n ? " hot" : ""}`}>{value}</span> : !compact && <Glyph name="chev-r" size={16} className="sa-chev" />}
      </Link>
    );
  };
  return (
    <nav className={`sa-more${compact ? " compact" : ""}`} aria-label={t("เพิ่มเติม")}>
      {due > 0 && (
        <Link href="/shop/refunds" className="sa-duty">
          <Glyph name="back" />
          <span className="txt">
            <strong>{t("ต้องโอนเงินคืน {0} รายการ", { 0: due })}</strong>
            <span>{t("ภายใน 24 ชม. หลังลูกค้าส่งบัญชี")}</span>
          </span>
          <Glyph name="chev-r" size={16} />
        </Link>
      )}
      {GROUPS.map((g) => (
        <section key={g.label} aria-label={t(g.label)}>
          <h2>{t(g.label)}</h2>
          <div className="sa-group">{g.links.map(([h, i, l]) => row(h, i, l))}</div>
        </section>
      ))}
      {compact && <div className="sa-group">{row("/shop/more", "people", "บัญชี เสียง และภาษา")}</div>}
    </nav>
  );
}

/** แท็บ "เพิ่มเติม" บนมือถือ: หน้าอื่น ๆ ของร้าน (พนักงานเห็นแค่ร้านที่ทำงาน + ออกจากร้าน) */
export default function MorePage({
  role = "owner",
  shopName,
  onLeft,
  badges = {},
  today,
  duty,
}: {
  /** พนักงาน: สวิตช์เปิด/ปิดรับงาน */
  duty?: Duty;
  today?: Today | null;
  role?: ShopRole;
  shopName?: string;
  onLeft?: () => void;
  badges?: Record<string, number>;
}) {
  const staff = role === "front" || role === "delivery";
  const wide = useWide();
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
    <div className="sa-page">
      <h1>{staff ? t("บัญชี") : wide ? t("บัญชี เสียง และภาษา") : t("เพิ่มเติม")}</h1>
      {staff && (
        <section className="sa-card">
          <strong>{shopName}</strong>
          <span className="small muted">
            {t("คุณเป็น{0} · เงิน พร้อมเพย์ Token รายงาน และการแก้เมนูเป็นของเจ้าของร้าน", {
              0: t(role === "front" ? "พนักงานหน้าร้าน/ครัว" : "พนักงานส่ง"),
            })}
          </span>
        </section>
      )}
      {staff && duty && <DutySwitch role={role} duty={duty} />}
      {!staff && !wide && <MoreList badges={badges} today={today} />}
      <PushCard purpose={role === "delivery" ? t("แจ้งเมื่อร้านมอบงานส่งใหม่ให้คุณ") : t("แจ้งออเดอร์ใหม่และข้อความจากลูกค้า แม้ปิดหน้าจออยู่")} />
      <div className="sa-group">
        <SheetRow
          icon="sound"
          label={t("ลองฟังเสียงเตือน")}
          sub={t("เสียงดังเมื่อเปิดหน้านี้ค้างไว้")}
          onClick={() => {
            unlockShopSound();
            setTimeout(() => playSound("shop-new-order"), 150);
          }}
        />
        <div className="sa-row static">
          <Glyph name="chat" />
          <span className="txt">
            <span className="lbl">{t("ภาษา")}</span>
          </span>
          <LangSwitch />
        </div>
        {staff && <SheetRow icon="people" label={t("ออกจากร้าน")} danger onClick={leave} />}
        <SheetRow icon="logout" label={t("ออกจากระบบ")} onClick={() => logoutTo(reload, "/shop")} />
        {role !== "help" && <SheetRow icon="trash" label={t("ลบบัญชี")} danger onClick={() => navigate("/shop/delete")} />}
      </div>
      <span className="small muted">{t('ติดตั้งลงหน้าจอโฮม: Android กด "ติดตั้งแอป" · iPhone กดแชร์ → เพิ่มไปยังหน้าจอโฮม')}</span>
      <span className="small muted">{t("เวอร์ชันเว็บ {0}", { 0: webVersion("shop") })}</span>
    </div>
  );
}
