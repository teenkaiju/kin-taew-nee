/** ตั้งค่า (ดีไซน์ AcctMore): การแจ้งเตือน · ภาษา · บัญชีที่เชื่อม · ร้านที่บล็อก · เกี่ยวกับ
 * ไฟล์นี้มีชิ้นส่วนที่หน้าบัญชีใช้ร่วมกัน (ไอคอน แถว การ์ด หัวข้อ) เพราะเป็นไฟล์เบา ไม่ดึงหน้าออเดอร์มาด้วย */
import { useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { useSession, type Me } from "@/app/session.tsx";
import { Loading } from "@/components/ui.tsx";
import { LangSwitch } from "@/components/LangSwitch.tsx";
import { PushCard } from "@/components/PushCard.tsx";
import { PageHead } from "@/features/customer/components/kit.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { setSoundEnabled, soundEnabled, unlockSound, customerSound } from "@/lib/sound.ts";
import { t } from "@/lib/i18n.ts";
import { useWide } from "@/lib/use-wide.ts";
import { PhoneSettings } from "@/features/customer/phone/PhoneAccount.tsx";

/** ไอคอนเส้นของหน้าบัญชี (ตามดีไซน์ iOS) */
const ACCT_ICONS = {
  heart: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z",
  pin: "M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11zM14.3 10a2.3 2.3 0 1 1-4.6 0 2.3 2.3 0 0 1 4.6 0z",
  ticket: "M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4zM14.5 7.5v1.5M14.5 11.25v1.5M14.5 15v1.5",
  star: "m12 3.8 2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z",
  bowl: "M3.5 11h17a8.5 8.5 0 0 1-17 0zM8 8c0-1.5 1-2 1-3.5M12 8c0-1.5 1-2 1-3.5M16 8c0-1.5 1-2 1-3.5",
  gift: "M3.5 8h17v4h-17zM5 12v8.5h14V12M12 8v12.5M12 8S10.5 3.5 8 4.5 9 8 12 8zm0 0s1.5-4.5 4-3.5S15 8 12 8z",
  receipt: "M5.5 3h13v18l-2.6-1.8L13.3 21l-2.6-1.8L8.1 21l-2.6-1.8zM9 8h6M9 12h6",
  gear: "M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8",
  warn: "M12 3.5 21 19.5H3zM12 10v4M12 17v.1",
  help: "M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.4M12 16.8v.1",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0",
  sound: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11",
  globe: "M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0zM3.5 12h17M12 3.5c2.3 2.4 3.5 5.2 3.5 8.5s-1.2 6.1-3.5 8.5c-2.3-2.4-3.5-5.2-3.5-8.5s1.2-6.1 3.5-8.5z",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  block: "M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0zM6 6l12 12",
  doc: "M6.5 3h8l3 3v15h-11zM9 11h6M9 15h6",
  shield: "M12 3 19 6v5.5c0 4.5-3 8-7 9.5-4-1.5-7-5-7-9.5V6z",
  store: "M4 9.5 5.5 4h13L20 9.5M4 9.5h16M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M5.5 12v8.5h13V12M10 20.5v-5h4v5",
  team: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.6 2.9-5.5 6.5-5.5s6.5 1.9 6.5 5.5M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.8c2.1.6 3.5 2.3 3.5 5.2",
  key: "M14.5 9.5a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0zM13 12.5l7.5 7.5M17.5 17l2-2",
  wallet: "M4 7h15a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 19 20H5.5A1.5 1.5 0 0 1 4 18.5zM4 7l11-3v3M16 13.5h.1",
  refresh: "M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5",
  chevron: "m9 5 7 7-7 7",
  check: "m5 12.5 4.5 4.5L19 7.5",
};
export type AcctIconName = keyof typeof ACCT_ICONS;

export function AcctIcon({ name, size = 22, className }: { name: AcctIconName; size?: number; className?: string }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === "chevron" ? 2.2 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={ACCT_ICONS[name]} />
    </svg>
  );
}

/** หัวข้อเล็กเหนือการ์ด */
export const AcctSection = ({ id, children }: { id?: string; children: ReactNode }) => (
  <h2 className="acct-sec" id={id}>
    {children}
  </h2>
);

/** แถวในการ์ด: ไอคอน · ชื่อ (+ บรรทัดรอง) · ค่า · ลูกศร · เป็นลิงก์ (href) หรือปุ่ม (onClick) */
export function AcctRow({
  icon,
  label,
  sub,
  value,
  href,
  onClick,
  danger,
}: {
  icon?: AcctIconName;
  label: ReactNode;
  sub?: ReactNode;
  value?: ReactNode;
  href?: string;
  onClick?: () => void;
  danger?: boolean;
}) {
  const inner = (
    <>
      {icon && <AcctIcon name={icon} />}
      <span className="acct-row-text">
        <span>{label}</span>
        {sub && <span className="acct-row-sub">{sub}</span>}
      </span>
      {value != null && value !== "" && <span className="acct-row-val">{value}</span>}
      {!danger && <AcctIcon name="chevron" size={16} className="acct-chev" />}
    </>
  );
  const cls = `acct-row${danger ? " danger" : ""}`;
  if (href)
    return href.startsWith("mailto:") ? (
      <a href={href} className={cls}>
        {inner}
      </a>
    ) : (
      <Link href={href} className={cls}>
        {inner}
      </Link>
    );
  return (
    <button type="button" className={cls} onClick={onClick}>
      {inner}
    </button>
  );
}

/** หน้าย่อยของบัญชี: พื้นเทา · หัวมีปุ่มย้อนกลับ · แท็บล่างไฮไลต์บัญชี */
export function AcctSubpage({ back, title, children }: { back: string; title: string; children: ReactNode }) {
  return (
    <div className="phone acct-page">
      <PageHead href={back} title={title} />
      <div className="phone-body acct-body">{children}</div>
      <TabBar active="account" />
    </div>
  );
}

/** ต้องเข้าสู่ระบบ: ยังไม่เข้า = ไปหน้าเข้าสู่ระบบแล้วกลับมาที่ path */
export function useSignedIn(path: string): NonNullable<Me["user"]> | null {
  const { me } = useSession();
  useEffect(() => {
    if (me && !me.user) navigate(`/login?next=${path}`, true);
  }, [me, path]);
  return me?.user ?? null;
}

/** ชื่อผู้ให้บริการที่ใช้เข้าสู่ระบบ */
export const providerName = (via: string | null | undefined) => (via === "line" ? "LINE" : via === "apple" ? "Apple" : "Google");

export default function AccountSettingsPage() {
  const wide = useWide();
  const user = useSignedIn("/account/settings");
  if (!user) return <Loading />;
  return wide ? <WideSettings user={user} /> : <PhoneSettings user={user} />;
}

function WideSettings({ user }: { user: NonNullable<Me["user"]> }) {
  const [notifyOn, setNotifyOn] = useState<number | null>(null);
  const [blocked, setBlocked] = useState<number | null>(null);
  const [sound, setSound] = useState(soundEnabled);
  useEffect(() => {
    // นับไม่ได้ = ซ่อนตัวเลขเฉย ๆ
    api<{ prefs: Record<string, boolean> }>("/account/notify-prefs")
      .then((r) => setNotifyOn(Object.values(r.prefs).filter(Boolean).length))
      .catch(() => {});
    api<{ shop_ids: string[] }>("/blocks")
      .then((r) => setBlocked(r.shop_ids.length))
      .catch(() => {});
  }, [user.id]);
  return (
    <AcctSubpage back="/account" title={t("ตั้งค่า")}>
      <section aria-labelledby="set-main">
        <AcctSection id="set-main">{t("การตั้งค่า")}</AcctSection>
        <div className="acct-card">
          <AcctRow icon="bell" label={t("การแจ้งเตือน")} value={notifyOn == null ? null : t("เปิด {0} จาก 6", { 0: notifyOn })} href="/account/notify" />
          <div className="acct-row static">
            <AcctIcon name="globe" />
            <span className="acct-row-text">
              <span>{t("ภาษา")}</span>
              <span className="acct-row-sub" lang="en">
                Language
              </span>
            </span>
            <LangSwitch />
          </div>
          <div className="acct-row static">
            <AcctIcon name="sound" />
            <span className="acct-row-text" id="set-sound">
              <span>{t("เสียงในแอป")}</span>
              <span className="acct-row-sub" id="set-sound-sub">
                {t("อาหารพร้อม ร้านตอบแชท ส่งสลิป และเขย่าปิ่นโต ตอนเปิดหน้าอยู่")}
              </span>
            </span>
            <button
              type="button"
              role="switch"
              className="switch acct-switch"
              aria-checked={sound}
              aria-labelledby="set-sound"
              aria-describedby="set-sound-sub"
              onClick={() => {
                setSoundEnabled(!sound);
                setSound(!sound);
                if (!sound) {
                  unlockSound();
                  setTimeout(() => customerSound("chat"), 150);
                }
              }}
            >
              <span className="track" aria-hidden="true">
                <span className="thumb" />
              </span>
            </button>
          </div>
          {!user.is_demo && <AcctRow icon="link" label={t("บัญชีที่เชื่อมไว้")} value={providerName(user.via)} href="/account/linked" />}
          <AcctRow icon="block" label={t("ร้านที่บล็อกไว้")} value={blocked == null ? null : String(blocked)} href="/account/blocked" />
        </div>
      </section>
      <PushCard purpose={t("แจ้งเมื่ออาหารเสร็จ ร้านตอบแชท หรือมีออเดอร์ใหม่ (ร้านค้า)")} />
      <section aria-labelledby="set-about">
        <AcctSection id="set-about">{t("เกี่ยวกับ")}</AcctSection>
        <div className="acct-card">
          <AcctRow icon="doc" label={t("ข้อกำหนดการใช้งาน")} href="/terms" />
          <AcctRow icon="shield" label={t("นโยบายความเป็นส่วนตัว")} href="/privacy" />
        </div>
      </section>
    </AcctSubpage>
  );
}
