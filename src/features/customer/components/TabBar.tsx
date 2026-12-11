import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { t } from "@/lib/i18n.ts";

const ICONS = {
  home: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
  spin: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4",
  orders: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  notify: "M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21a2 2 0 0 0 4 0",
  account: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c0-4 4-6 8-6s8 2 8 6",
};
export type CustomerTab = keyof typeof ICONS;

/** แท็บล่างของแอปลูกค้า 5 แท็บ (ดีไซน์ใหม่) · active ว่าง = ไม่ไฮไลต์แท็บไหน */
export function TabBar({ active }: { active?: CustomerTab }) {
  const { me } = useSession();
  const login = (to: string) => (me?.user ? to : `/login?next=${encodeURIComponent(to)}`);
  const unread = me?.user ? (me.unread ?? 0) : 0;
  const tab = (key: CustomerTab, href: string, label: string, badge = 0) => (
    <Link href={href} className={active === key ? "active" : ""} aria-current={active === key ? "page" : undefined}>
      <span className="tab-ic">
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d={ICONS[key]} />
        </svg>
        {badge > 0 && (
          <span className="tab-badge" aria-hidden="true">
            {badge > 9 ? "9+" : badge}
          </span>
        )}
      </span>
      {label}
      {badge > 0 && <span className="sr-only">{t("ยังไม่อ่าน {0}", { 0: badge })}</span>}
    </Link>
  );
  return (
    <nav className="tabbar cust-tabbar" aria-label={t("เมนูหลัก")}>
      {tab("home", "/", t("หน้าแรก"))}
      {tab("spin", "/spin", t("วงล้อ"))}
      {tab("orders", login("/orders"), t("ออเดอร์"))}
      {tab("notify", login("/notifications"), t("แจ้งเตือน"), unread)}
      {tab("account", login("/account"), t("บัญชี"))}
    </nav>
  );
}
