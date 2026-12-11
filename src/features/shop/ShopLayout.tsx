import type { ReactNode } from "react";
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { useNarrow } from "@/lib/use-narrow.ts";
import { LangSwitch } from "@/components/LangSwitch.tsx";
import { logoutTo } from "@/features/auth/LoginOptions.tsx";
import { t } from "@/lib/i18n.ts";

/** [ที่อยู่, ชื่อ] ของแต่ละปุ่มในแถบซ้าย/แถบล่าง */
export type NavItem = readonly [string, string];
type Badges = Record<string, number>;

/** ไอคอนแถบล่างมือถือ (จากแคนวาส Shop-M-*) */
const ICONS: Record<string, ReactNode> = {
  "/shop": (
    <>
      <path d="M5 4h14v16H5z" />
      <path d="M9 8h6M9 12h6M9 16h4" />
    </>
  ),
  "/shop/chat": <path d="M4 5h16v11H9l-5 4z" />,
  "/shop/menu": <path d="M4 7h16M4 12h16M4 17h10" />,
  "/shop/more": (
    <>
      <circle cx="6" cy="12" r="1.5" />
      <circle cx="12" cy="12" r="1.5" />
      <circle cx="18" cy="12" r="1.5" />
    </>
  ),
  "/shop/deliveries": (
    <>
      <path d="M3 7h11v9H3z" />
      <path d="M14 10h4l3 3v3h-7" />
      <circle cx="7" cy="18" r="1.6" />
      <circle cx="17" cy="18" r="1.6" />
    </>
  ),
};

export function InfoIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7.5h.01" />
    </svg>
  );
}

/**
 * โครงแอปร้าน (ตามแคนวาส): คอม = แถบซ้าย (ปุ่มหน้า + ตัวเลขชิดขวา, ติดต่อซัพพอร์ตชิดล่าง, ภาษา, ออกจากระบบ)
 * มือถือ = ชื่อร้านบรรทัดเล็กเหนือหัวข้อหน้า + แถบล่าง 4 ปุ่มมีไอคอน
 */
export function ShopLayout({
  sub,
  nav,
  path,
  children,
  mobileTabs,
  badges,
  support = "/shop/support",
}: {
  sub: string;
  nav: readonly NavItem[];
  path: string;
  children: ReactNode;
  mobileTabs?: readonly NavItem[];
  badges?: Badges;
  /** ปุ่ม "ติดต่อซัพพอร์ต" ชิดล่างแถบซ้าย (null = ไม่แสดง เช่น พนักงาน) */
  support?: string | null;
}) {
  const narrow = useNarrow();
  const { me, reload } = useSession();
  if (me?.user?.is_demo)
    children = (
      <>
        <div className="notice demo-notice">
          {me.shop?.id.startsWith("demo-shop-")
            ? t("ร้านตัวอย่าง (เข้าแบบทดสอบ): รับออเดอร์และเปิดปิดร้านได้ แก้ข้อมูลร้านไม่ได้")
            : t("ร้านทดลอง: ออเดอร์ในโหมดนี้ไม่ใช่ของจริง และไม่ปนกับร้านจริง")}{" "}
          <Link href="/account">{t("ออกจากโหมดทดลอง")}</Link>
        </div>
        {children}
      </>
    );
  const badge = (href: string) => (badges?.[href] ? <span className="unread">{badges[href]}</span> : null);

  if (narrow && mobileTabs) {
    const more = mobileTabs.some(([h]) => h === "/shop/more");
    const inMore = more && !mobileTabs.some(([h]) => h === path);
    return (
      <div className="shop-mobile shop-app">
        <main className="desk-main">
          <div className="shop-m-sub">{sub}</div>
          {children}
        </main>
        <nav className="shop-tabbar" aria-label={t("เมนูร้าน")}>
          {mobileTabs.map(([href, label]) => {
            const on = path === href || (href === "/shop/more" && inMore);
            return (
              <Link key={href} href={href} className={on ? "active" : ""} aria-current={on ? "page" : undefined}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  {ICONS[href] ?? ICONS["/shop/more"]}
                </svg>
                {t(label)}
                {badge(href)}
              </Link>
            );
          })}
        </nav>
      </div>
    );
  }

  return (
    <div className="desk shop-app">
      <nav className="desk-nav shop-nav" aria-label={t("เมนูร้าน")}>
        <Link href="/" className="brand">
          {t("กินแถวนี้")}
        </Link>
        <span className="sub">{sub}</span>
        {nav.map(([href, label]) => (
          <Link key={href} href={href} className={path === href ? "active" : ""} aria-current={path === href ? "page" : undefined}>
            {t(label)}
            {badge(href)}
          </Link>
        ))}
        <div className="shop-nav-foot">
          {support && (
            <Link href={support} className={`shop-nav-support${path === support ? " active" : ""}`} aria-current={path === support ? "page" : undefined}>
              <InfoIcon />
              {t("ติดต่อซัพพอร์ต")}
              {badge(support)}
            </Link>
          )}
          <div className="desk-lang">
            <span>{t("ภาษา · Language")}</span>
            <LangSwitch />
          </div>
          <button className="desk-logout" onClick={() => logoutTo(reload, "/shop")}>
            {t("ออกจากระบบ")}
          </button>
        </div>
      </nav>
      <main className="desk-main">{children}</main>
    </div>
  );
}
