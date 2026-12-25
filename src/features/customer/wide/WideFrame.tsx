import { Suspense, useEffect, type ReactNode } from "react";
import { navigate } from "@/app/router.tsx";
import { last } from "@/lib/recent.ts";
import { Loading } from "@/components/ui.tsx";
import { t } from "@/lib/i18n.ts";
import type { CustomerTab } from "@/features/customer/components/TabBar.tsx";
import { MainBar } from "./MainBar.tsx";

/** หน้าไหนอยู่แท็บไหน (ไว้ไฮไลต์แถบบน) */
const tabOf = (path: string): CustomerTab | undefined => {
  if (path === "/" || path.startsWith("/s/")) return "home";
  if (path === "/spin") return "spin";
  if (path === "/orders" || path.startsWith("/o/")) return "orders";
  if (path === "/chats" || path.startsWith("/chat/")) return "chats";
  if (path.startsWith("/account")) return "account";
  return undefined;
};

/** แท็บที่จอกว้างแบ่งสองช่อง: รายการค้างไว้ซ้าย หน้าย่อยอยู่ขวา (ออเดอร์มีหน้าของตัวเอง: WideOrders) */
export const splitTab = (path: string) => {
  const tab = tabOf(path);
  return tab === "chats" || tab === "account" ? tab : null;
};

/**
 * โครงจอกว้างของแอปลูกค้า: แถบบน + หน้า
 * bar = ไม่แสดงแถบบน (หน้าร้านและหน้าจ่ายเงินมีหัวของตัวเอง) · fixed = เต็มจอพอดี แต่ละช่องเลื่อนเอง
 * list = รายการของช่องซ้าย · empty = ยังไม่ได้เลือกหน้าย่อย
 */
export function WideFrame({
  path,
  bar = true,
  fixed = false,
  list,
  empty,
  latest,
  children,
}: {
  path: string;
  bar?: boolean;
  fixed?: boolean;
  list?: ReactNode;
  empty?: boolean;
  /** เปิดห้องแชทล่าสุดให้เลยเมื่อรายการโหลดเสร็จ */
  latest?: boolean;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!latest) return;
    const open = () => {
      const room = last<{ chats: { order_id: string }[] }>("/chats")?.chats[0];
      if (room) navigate(`/chat/${room.order_id}`, true);
      return !!room;
    };
    if (open()) return;
    const timer = setInterval(() => open() && clearInterval(timer), 300);
    const stop = setTimeout(() => clearInterval(timer), 10_000);
    return () => (clearInterval(timer), clearTimeout(stop));
  }, [latest]);
  return (
    <div className={`wide-frame cust${fixed || list ? " fixed" : ""}`}>
      {bar && <MainBar path={path} active={tabOf(path)} />}
      {list ? (
        <div className="w-split">
          {/* แถวที่เปิดอยู่ในช่องขวามีสีพื้น */}
          <style>{`.w-list :is(.kc-row, .acct-row):is([href="${CSS.escape(path)}"], :has(a[href="${CSS.escape(path)}"])) { background: var(--brand-tint); }`}</style>
          <div className="w-panel w-list">
            <Suspense fallback={<Loading />}>{list}</Suspense>
          </div>
          <div className="w-panel w-detail">
            {empty ? <p className="w-empty">{t("เลือกแชทจากรายการด้านซ้าย")}</p> : <Suspense fallback={<Loading />}>{children}</Suspense>}
          </div>
        </div>
      ) : (
        <div className="wide-main">
          <Suspense fallback={<Loading />}>{children}</Suspense>
        </div>
      )}
    </div>
  );
}
