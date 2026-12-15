import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { t } from "@/lib/i18n.ts";
import { useChatUnread } from "./ChatNotifier.tsx";

const ICONS = {
  home: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
  spin: "M7 4h9a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM17 7l2.6.7a1 1 0 0 1 .7 1.2l-2.6 9.7",
  orders: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  chats: "M4 5h16v11H9l-5 4z",
  account: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c0-4 4-6 8-6s8 2 8 6",
};
export type CustomerTab = keyof typeof ICONS;

/** แท็บล่างของแอปลูกค้า 5 แท็บ เหมือนแอป iOS (หน้าแรก/จับฉลาก/ออเดอร์/แชท/บัญชี) · active ว่าง = ไม่ไฮไลต์แท็บไหน */
export function TabBar({ active }: { active?: CustomerTab }) {
  const { me } = useSession();
  const chatUnread = useChatUnread();
  const login = (to: string) => (me?.user ? to : `/login?next=${encodeURIComponent(to)}`);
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
      {tab("spin", "/spin", t("จับฉลาก"))}
      {tab("orders", login("/orders"), t("ออเดอร์"))}
      {tab("chats", login("/chats"), t("แชท"), me?.user ? chatUnread : 0)}
      {tab("account", login("/account"), t("บัญชี"))}
    </nav>
  );
}
