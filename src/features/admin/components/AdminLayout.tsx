import type { ReactNode } from "react";
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { LangSwitch } from "@/components/LangSwitch.tsx";
import { logoutTo } from "@/features/auth/LoginOptions.tsx";
import { t } from "@/lib/i18n.ts";

export type AdminNavItem = readonly [href: string, label: string, count?: number];

/**
 * โครงหน้าแอดมิน (ตามแคนวาส Admin*): แถบซ้าย 220px ชื่อแอป + เมนูตามลำดับในดีไซน์
 * เครื่องมือเสริมที่ไม่มีในดีไซน์ (ค้นหาออเดอร์ การแจ้งเตือน) อยู่ท้ายรายการ แยกด้วยเส้น
 * ท้ายแถบ: สลับภาษา + ออกจากระบบ · จอแคบเมนูเรียงเป็นแถวด้านบน
 */
export function AdminLayout({
  nav,
  tools,
  active,
  children,
}: {
  nav: readonly AdminNavItem[];
  tools: readonly AdminNavItem[];
  active: string;
  children: ReactNode;
}) {
  const { me, reload } = useSession();
  const item = ([href, label, count]: AdminNavItem) => (
    <Link key={href} href={href} className={active === href ? "on" : ""} aria-current={active === href ? "page" : undefined}>
      <span>{label}</span>
      {count ? (
        <span className="adm-count" aria-label={t("{0} รายการ", { 0: count })}>
          {count}
        </span>
      ) : null}
    </Link>
  );
  return (
    <div className="adm">
      <nav className="adm-nav" aria-label={t("เจ้าของเว็บ")}>
        <Link href="/admin" className="adm-brand">
          {t("กินแถวนี้")}
        </Link>
        <span className="adm-sub">{t("เจ้าของเว็บ")}</span>
        {nav.map(item)}
        <span className="adm-sep" role="presentation" />
        {tools.map(item)}
        <div className="adm-lang">
          <span>{t("ภาษา · Language")}</span>
          <LangSwitch />
        </div>
        <button className="adm-logout" onClick={() => logoutTo(reload, "/admin")}>
          {t("ออกจากระบบ")}
        </button>
      </nav>
      <main className="adm-main">
        {me?.user?.is_demo && (
          <div className="adm-note warn" role="status">
            <span>
              {t("แอดมินทดลอง: เห็นเฉพาะข้อมูลชุดทดลอง และดูได้อย่างเดียว")} <Link href="/account">{t("ออกจากโหมดทดลอง")}</Link>
            </span>
          </div>
        )}
        {children}
      </main>
    </div>
  );
}

/** หัวหน้า: h1 26px + ของด้านขวา (ปุ่ม/ข้อความ) */
export function PageHead({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <div className="adm-head">
      <h1>{title}</h1>
      {children}
    </div>
  );
}

/** กล่องข้อความมีไอคอน (เตือน = เหลือง · ล็อก/ข้อมูล = เทา · โล่ = ฟ้า) */
export function Note({
  tone = "info",
  icon = "info",
  children,
}: {
  tone?: "warn" | "info" | "grey";
  icon?: "info" | "warn" | "lock" | "shield";
  children: ReactNode;
}) {
  return (
    <div className={`adm-note ${tone}`}>
      <Icon name={icon} />
      <span>{children}</span>
    </div>
  );
}

const PATHS: Record<string, ReactNode> = {
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7.5h.01" />
    </>
  ),
  warn: (
    <>
      <path d="M12 3l10 18H2z" />
      <path d="M12 10v5M12 18h.01" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  shield: <path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z" />,
  download: <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />,
  ban: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M6 6l12 12" />
    </>
  ),
};

/** ไอคอนเส้นจากแคนวาส (stroke ตามสีตัวอักษร) */
export function Icon({ name, size = 16 }: { name: keyof typeof PATHS | string; size?: number }) {
  return (
    <svg className="adm-ic" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}
