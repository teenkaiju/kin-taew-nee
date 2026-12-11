import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { t } from "@/lib/i18n.ts";

const ICONS = {
  home: "M3 11l9-7 9 7M5 10v10h14V10",
  orders: "M5 4h14v16H5zM9 8h6M9 12h6M9 16h4",
  account: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6",
};

/** แท็บล่างของแอปลูกค้า · active ว่าง = ไม่ไฮไลต์แท็บไหน (เช่น หน้าแจ้งเตือน) */
export function TabBar({ active }: { active?: "home" | "orders" | "account" }) {
  const { me } = useSession();
  const tab = (key: keyof typeof ICONS, href: string, label: string) => (
    <Link href={href} className={active === key ? "active" : ""} aria-current={active === key ? "page" : undefined}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d={ICONS[key]} />
      </svg>
      {label}
    </Link>
  );
  return (
    <nav className="tabbar cust-tabbar" aria-label={t("เมนูหลัก")}>
      {tab("home", "/", t("หน้าแรก"))}
      {tab("orders", me?.user ? "/orders" : "/login?next=/orders", t("ออเดอร์ของฉัน"))}
      {tab("account", me?.user ? "/account" : "/login?next=/account", t("บัญชี"))}
    </nav>
  );
}
