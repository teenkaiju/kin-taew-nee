import { useEffect } from "react";
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { t } from "@/lib/i18n.ts";
import { SlideMark } from "@/lib/transitions.tsx";
import { useWide } from "@/lib/use-wide.ts";
import { useActiveCount } from "@/features/customer/phone/orders.ts";
import { useChatUnread } from "./ChatNotifier.tsx";

const ICONS = {
  home: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
  // ปิ่นโต (โลโก้) เหมือนแท็บจับฉลากในแอป iOS
  spin: "M6.5 7.5C6.5 2.6 17.5 2.6 17.5 7.5M6 7.5h12a1.5 1.5 0 0 1 0 3H6a1.5 1.5 0 0 1 0-3zM7.5 10.5h9a2 2 0 0 1 2 2V19a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-6.5a2 2 0 0 1 2-2zM5.5 14h13M5.5 17.5h13",
  orders: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  chats: "M4 5h16v11H9l-5 4z",
  account: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c0-4 4-6 8-6s8 2 8 6",
};
export type CustomerTab = keyof typeof ICONS;
const ORDER = Object.keys(ICONS);
/** แท็บก่อนหน้า: แถบล่างถูกวาดใหม่ทุกหน้า จึงจำไว้ให้ตัวเลือกเลื่อนมาจากแท็บเดิม */
let previous: CustomerTab | null = null;
/** ตัวเลขที่เห็นอยู่แล้ว: เด้งเฉพาะตอนเพิ่ม ไม่เด้งซ้ำตอนเปลี่ยนหน้า */
const shown: Partial<Record<CustomerTab, number>> = {};
const iconOf = (bar: HTMLElement, key: CustomerTab | null | undefined) =>
  (key ? bar.querySelectorAll<HTMLElement>(".tab-ic")[ORDER.indexOf(key)] : null) ?? null;

/** แท็บล่างของแอปลูกค้า 5 แท็บ เหมือนแอป iOS (หน้าแรก/จับฉลาก/ออเดอร์/แชท/บัญชี) · active ว่าง = ไม่ไฮไลต์แท็บไหน */
export function TabBar({ active, rail = false }: { active?: CustomerTab; rail?: boolean }) {
  const { me } = useSession();
  const signedIn = !!me?.user;
  const chats = useChatUnread();
  const ordersNow = useActiveCount();
  const chatUnread = signedIn ? chats : 0;
  const orders = signedIn && !rail ? ordersNow : 0;
  const wide = useWide();
  useEffect(() => {
    if (!wide) previous = active ?? null;
  }, [active, wide]);
  useEffect(() => {
    if (wide === rail) Object.assign(shown, { chats: chatUnread, orders });
  }, [chatUnread, orders, wide, rail]);
  // จอกว้างใช้แถบซ้ายที่อยู่นอกหน้า (WideFrame) แทนแถบล่างของแต่ละหน้า
  if (wide !== rail) return null;
  const login = (to: string) => (me?.user ? to : `/login?next=${encodeURIComponent(to)}`);
  const tab = (key: CustomerTab, href: string, label: string, badge = 0, words = "") => (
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
          <span key={badge} className={`tab-badge${badge > (shown[key] ?? 0) ? " pop" : ""}`} aria-hidden="true">
            {badge > 9 ? "9+" : badge}
          </span>
        )}
      </span>
      {label}
      {badge > 0 && <span className="sr-only">{words}</span>}
    </Link>
  );
  return (
    <nav className={rail ? "cust-rail" : "tabbar cust-tabbar slide"} aria-label={t("เมนูหลัก")}>
      {rail ? (
        <img className="cust-rail-logo" src="/icons/icon-192.png" alt="" width="48" height="48" />
      ) : (
        <SlideMark on={active} pick={(bar) => iconOf(bar, active)} from={(bar) => iconOf(bar, previous)} />
      )}
      {tab("home", "/", t("หน้าแรก"))}
      {tab("spin", "/spin", t("จับฉลาก"))}
      {tab("orders", login("/orders"), t("ออเดอร์"), orders, t("กำลังทำ {0}", { 0: orders }))}
      {tab("chats", login("/chats"), t("แชท"), chatUnread, t("ยังไม่อ่าน {0}", { 0: chatUnread }))}
      {tab("account", login("/account"), t("บัญชี"))}
    </nav>
  );
}
