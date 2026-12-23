import { useCallback, useEffect, useState } from "react";
import { usePolling } from "@/lib/polling.ts";
import { api } from "@/lib/api.ts";
import { apiOnce } from "@/lib/prefetch.ts";
import { useSession } from "@/app/session.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import RegisterPage from "./pages/RegisterPage.tsx";
import OrdersPage from "./pages/OrdersPage.tsx";
import MenuPage from "./pages/MenuPage.tsx";
import SettingsPage from "./pages/SettingsPage.tsx";
import RefundsPage from "./pages/RefundsPage.tsx";
import ProblemsPage from "./pages/ProblemsPage.tsx";
import PaybackPage from "./pages/PaybackPage.tsx";
import TokensPage from "./pages/TokensPage.tsx";
import ReportPage from "./pages/ReportPage.tsx";
import ReviewsPage from "./pages/ReviewsPage.tsx";
import ChatPage from "./pages/ChatPage.tsx";
import MorePage from "./pages/MorePage.tsx";
import ShopNotificationsPage from "./pages/NotificationsPage.tsx";
import ClosuresPage from "./pages/ClosuresPage.tsx";
import DiscountPage from "./pages/DiscountPage.tsx";
import PromosPage from "./pages/PromosPage.tsx";
import SupportPage from "./pages/SupportPage.tsx";
import StaffPage from "./pages/StaffPage.tsx";
import JoinPage from "./pages/JoinPage.tsx";
import PendingPage from "./pages/PendingPage.tsx";
import DeliveriesPage from "./pages/DeliveriesPage.tsx";
import TableQrPage from "./pages/TableQrPage.tsx";
import { SoldOutQuick } from "./components/SoldOutQuick.tsx";
import { ShopLayout, type NavGroup, type NavItem } from "./ShopLayout.tsx";
import { ShopChoose, ShopLogin } from "@/features/auth/ShopEntry.tsx";
import { t } from "@/lib/i18n.ts";
import type { Hours } from "@shared/hours.ts";
import type { Closure } from "@shared/closures.ts";

export type MyShop = {
  cuisine: string | null;
  id: string;
  image_url: string | null;
  name: string;
  description: string;
  phone: string;
  lat: number | null;
  lng: number | null;
  promptpay_id: string;
  promptpay_name: string;
  status: "pending" | "approved" | "changes_requested" | "rejected";
  admin_note: string | null;
  is_open: number;
  accept_pickup: number;
  accept_delivery: number;
  accept_dinein: number;
  prep_minutes: number;
  busy_extra_min?: number;
  busy_until?: number;
  delivery_pause_until?: number;
  queue_minutes?: number;
  slot_capacity?: number;
  queue_auto?: number;
  queue_minutes_auto?: number | null;
  manual_open: number;
  hours: Hours;
  closed_until: number;
  /** วันหยุดที่ตั้งไว้ (shared/closures.ts) */
  closures?: Closure[];
  /** แอดมินซ่อน/ระงับร้านอยู่ */
  hold?: { kind: "hidden" | "suspended"; until: number | null; reason: string } | null;
  created_at?: number;
  rating: number | null;
  rating_count: number;
  delivery_config: {
    min_order: number;
    fee_tiers: { up_to_km: number; fee: number }[];
    rules: ({ type: "free_over"; min_subtotal: number } | { type: "discount_over"; min_subtotal: number; discount: number })[];
  };
  delivery_summary: string;
  payshop_enabled?: number;
  payshop_pickup?: number;
  payshop_dinein?: number;
  payshop_has_qr?: boolean;
};

/** เมนูเจ้าของร้าน: ปุ่มออเดอร์บนสุด + 4 กลุ่ม (แคนวาส ShopV2) */
export const HOME: NavItem = ["/shop", "ออเดอร์", "orders"];
export const OWNER_GROUPS: readonly NavGroup[] = [
  {
    id: "cust",
    label: "ลูกค้า",
    icon: "people",
    items: [
      ["/shop/chat", "แชท"],
      ["/shop/notifications", "แจ้งเตือน"],
      ["/shop/refunds", "คืนเงินลูกค้า"],
      ["/shop/problems", "ลูกค้าแจ้งปัญหา"],
      ["/shop/reviews", "รีวิว"],
    ],
  },
  {
    id: "sell",
    label: "เมนูและการขาย",
    icon: "bowl",
    items: [
      ["/shop/menu", "เมนูและวัตถุดิบ"],
      ["/shop/promos", "ส่งเสริมการขาย"],
      ["/shop/discounts", "โค้ดส่วนลด"],
    ],
  },
  {
    id: "money",
    label: "ยอดขายและโฆษณา",
    icon: "chart",
    items: [
      ["/shop/report", "รายงานยอดขาย"],
      ["/shop/payback", "ยอดโอนคืนจากแอป"],
      ["/shop/tokens", "Token และโฆษณา"],
    ],
  },
  {
    id: "shop",
    label: "ร้านของฉัน",
    icon: "sliders",
    items: [
      ["/shop/staff", "พนักงานและรหัสเชิญ"],
      ["/shop/settings", "ตั้งค่าร้าน"],
      ["/shop/holidays", "วันหยุดร้าน"],
      ["/shop/tables", "พิมพ์ QR โต๊ะ"],
    ],
  },
];

/** บทบาทในร้าน (help = แอดมินในโหมดช่วยแก้) */
export type ShopRole = "owner" | "front" | "delivery" | "help";

/** พนักงานหน้าร้าน/ครัว: ออเดอร์ แชท ของหมด */
const FRONT_ITEMS: readonly NavItem[] = [
  ["/shop/chat", "แชท", "chat"],
  ["/shop/menu", "ของหมด", "bowl"],
];
const FRONT_TABS: readonly NavItem[] = [HOME, ...FRONT_ITEMS, ["/shop/more", "เพิ่มเติม", "dots"]];
/** พนักงานส่ง: เฉพาะงานที่มอบให้ */
const DELIVERY_HOME: NavItem = ["/shop/deliveries", "งานส่งของฉัน", "bike"];
const DELIVERY_TABS: readonly NavItem[] = [DELIVERY_HOME, ["/shop/more", "เพิ่มเติม", "dots"]];

/** แถบล่างบนมือถือ 4 ปุ่ม (หน้าอื่นอยู่ใน "เพิ่มเติม") */
const MOBILE_TABS: readonly NavItem[] = [HOME, ["/shop/chat", "แชท", "chat"], ["/shop/menu", "เมนู", "bowl"], ["/shop/more", "เพิ่มเติม", "dots"]];

type Badges = Record<string, number>;

export default function ShopApp({ path }: { path: string }) {
  const { me, reload } = useSession();
  const [shop, setShop] = useState<MyShop | null | undefined>(undefined);
  const [role, setRole] = useState<ShopRole>("owner");
  const [error, setError] = useState<string | null>(null);
  const [badges, setBadges] = useState<Badges>({});

  const approved = shop?.status === "approved";
  const loadBadges = useCallback(async () => {
    try {
      const r = await api<{ new_orders: number; chat_unread: number; support_unread?: number; refunds_pending?: number }>("/shop/badges");
      const sup = r.support_unread ?? 0;
      const ref = r.refunds_pending ?? 0;
      setBadges({ "/shop": r.new_orders, "/shop/chat": r.chat_unread + sup, "/shop/support": sup, "/shop/refunds": ref, "/shop/more": sup + ref });
    } catch {}
  }, []);
  const wantBadges = approved && role !== "delivery";
  useEffect(() => {
    if (wantBadges) loadBadges();
  }, [wantBadges, path, loadBadges]);
  usePolling(loadBadges, 15000, wantBadges);

  const load = useCallback(async () => {
    try {
      const r = await apiOnce<{ shop: MyShop | null; role: ShopRole | null }>("/shop");
      setShop(r.shop);
      setRole(r.role ?? "owner");
    } catch (e: any) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    if (me?.user) load();
  }, [me, load]);

  // แจ้งเตือนที่ยังไม่อ่าน (เซิร์ฟเวอร์นับเฉพาะเรื่องของร้านเมื่อเรียกจากเว็บร้าน)
  const unread = me?.unread ?? 0;
  const allBadges: Badges = { ...badges, "/shop/notifications": unread, "/shop/more": (badges["/shop/more"] ?? 0) + unread };

  if (!me) return <Loading />;
  if (!me.user) return <ShopLogin next={path} />;
  if (error)
    return (
      <div className="desk-main">
        <ErrorBox message={error} />
      </div>
    );
  if (shop === undefined) return <Loading />;
  if (path === "/shop/join") return <JoinPage onJoined={load} />;
  if (shop === null && path !== "/shop/register") return <ShopChoose />;
  if (shop === null)
    return (
      <RegisterPage
        onDone={async () => {
          await load();
          await reload();
        }}
      />
    );

  const leave = async () => {
    await load();
    await reload();
  };
  if (role === "delivery")
    return (
      <ShopLayout shop={shop} role={role} path={path} home={DELIVERY_HOME} mobileTabs={DELIVERY_TABS} support={null}>
        {path === "/shop/more" ? (
          <MorePage role={role} shopName={shop.name} onLeft={leave} badges={allBadges} />
        ) : path === "/shop/notifications" ? (
          <ShopNotificationsPage />
        ) : (
          <DeliveriesPage />
        )}
      </ShopLayout>
    );
  if (role === "front")
    return (
      <ShopLayout
        shop={shop}
        role={role}
        path={path}
        home={HOME}
        items={FRONT_ITEMS}
        mobileTabs={FRONT_TABS}
        badges={allBadges}
        support={null}
        onShopChange={setShop}
      >
        {path === "/shop/chat" ? (
          <ChatPage owner={false} />
        ) : path === "/shop/menu" ? (
          <div className="stack" style={{ gap: 12, maxWidth: 720 }}>
            <h1>{t("ของหมด")}</h1>
            <p className="small muted" style={{ margin: 0 }}>
              {t("กดเมนูหรือวัตถุดิบที่หมด ลูกค้าจะสั่งไม่ได้จนกว่าจะกดเปิดขายอีกครั้ง · แก้เมนูและราคาได้เฉพาะเจ้าของร้าน")}
            </p>
            <SoldOutQuick defaultOpen />
          </div>
        ) : path === "/shop/more" ? (
          <MorePage role={role} shopName={shop.name} onLeft={leave} badges={allBadges} />
        ) : path === "/shop/notifications" ? (
          <ShopNotificationsPage />
        ) : (
          <OrdersPage shop={shop} onShopChange={setShop} role={role} />
        )}
      </ShopLayout>
    );
  if (shop.status !== "approved") {
    const pendingHome: NavItem = ["/shop", "สถานะการสมัคร", "orders"];
    const pendingItems: readonly NavItem[] = [
      ["/shop/menu", "เมนูและวัตถุดิบ", "bowl"],
      ["/shop/settings", "ข้อมูลร้าน", "sliders"],
    ];
    return (
      <ShopLayout shop={shop} role="pending" path={path} home={pendingHome} items={pendingItems} mobileTabs={[pendingHome, ...pendingItems]}>
        {path === "/shop/settings" ? (
          <SettingsPage shop={shop} onSaved={setShop} />
        ) : path === "/shop/support" ? (
          <SupportPage />
        ) : path === "/shop/notifications" ? (
          <ShopNotificationsPage />
        ) : path === "/shop/menu" ? (
          <MenuPage />
        ) : (
          <PendingPage shop={shop} />
        )}
      </ShopLayout>
    );
  }

  return (
    <ShopLayout shop={shop} role={role} path={path} home={HOME} groups={OWNER_GROUPS} mobileTabs={MOBILE_TABS} badges={allBadges} onShopChange={setShop}>
      {path === "/shop/menu" ? (
        <MenuPage />
      ) : path === "/shop/chat" ? (
        <ChatPage owner />
      ) : path === "/shop/more" ? (
        <MorePage role={role} shopName={shop.name} onLeft={leave} badges={allBadges} />
      ) : path === "/shop/notifications" ? (
        <ShopNotificationsPage />
      ) : path === "/shop/refunds" ? (
        <RefundsPage />
      ) : path === "/shop/problems" ? (
        <ProblemsPage />
      ) : path === "/shop/payback" ? (
        <PaybackPage />
      ) : path === "/shop/report" ? (
        <ReportPage />
      ) : path === "/shop/promos" ? (
        <PromosPage />
      ) : path === "/shop/discounts" ? (
        <DiscountPage />
      ) : path === "/shop/reviews" ? (
        <ReviewsPage />
      ) : path === "/shop/tokens" ? (
        <TokensPage />
      ) : path === "/shop/settings" ? (
        <SettingsPage shop={shop} onSaved={setShop} />
      ) : path === "/shop/holidays" ? (
        <ClosuresPage shop={shop} onSaved={setShop} />
      ) : path === "/shop/support" ? (
        <SupportPage />
      ) : path === "/shop/staff" ? (
        <StaffPage />
      ) : path === "/shop/tables" ? (
        <TableQrPage shop={shop} />
      ) : (
        <OrdersPage shop={shop} onShopChange={setShop} role={role} />
      )}
    </ShopLayout>
  );
}
