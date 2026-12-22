import { Suspense, type ReactNode } from "react";
import { Loading } from "@/components/ui.tsx";
import { t } from "@/lib/i18n.ts";
import { TabBar, type CustomerTab } from "@/features/customer/components/TabBar.tsx";

/** หน้าไหนอยู่แท็บไหน (ไว้ไฮไลต์แถบซ้าย) */
const tabOf = (path: string): CustomerTab | undefined => {
  if (path === "/" || path.startsWith("/s/")) return "home";
  if (path === "/spin") return "spin";
  if (path === "/orders" || path.startsWith("/o/")) return "orders";
  if (path === "/chats" || path.startsWith("/chat/")) return "chats";
  if (path.startsWith("/account")) return "account";
  return undefined;
};

/** แท็บที่จอกว้างแบ่งสองช่อง: รายการค้างไว้ซ้าย หน้าย่อยอยู่ขวา (เหมือนแอป iPad / แท็บเล็ต) */
export const splitTab = (path: string) => {
  const tab = tabOf(path);
  return tab === "orders" || tab === "chats" || tab === "account" ? tab : null;
};

/** โครงจอกว้างของแอปลูกค้า: แถบเมนูซ้าย + หน้า · list = รายการของช่องซ้าย · empty = ยังไม่ได้เลือกหน้าย่อย */
export function WideFrame({ path, list, empty, children }: { path: string; list?: ReactNode; empty?: boolean; children: ReactNode }) {
  return (
    <div className="wide-frame">
      <TabBar rail active={tabOf(path)} />
      {list ? (
        <div className="wide-split">
          {/* การ์ดที่เปิดอยู่ในช่องขวามีกรอบ */}
          <style>{`.wide-list :is(.ord-mini, .ord-row, .ord-card, .kc-row):is([href="${CSS.escape(path)}"], :has(a[href="${CSS.escape(path)}"])) { box-shadow: inset 0 0 0 2px var(--brand); } .wide-list .acct-row[href="${CSS.escape(path)}"] { background: var(--brand-tint); }`}</style>
          <div className="wide-list">
            <Suspense fallback={<Loading />}>{list}</Suspense>
          </div>
          <div className="wide-detail">
            {empty ? (
              <p className="wide-empty">{path === "/chats" ? t("เลือกแชทจากรายการด้านซ้าย") : t("เลือกออเดอร์จากรายการด้านซ้าย")}</p>
            ) : (
              <Suspense fallback={<Loading />}>{children}</Suspense>
            )}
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
