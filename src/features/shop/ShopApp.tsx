import "@/styles/shop.css";
import { useCallback, useEffect, useState } from "react";
import { useOnShopLive, useShopPolling, useShopSocket } from "./live.ts";
import { api } from "@/lib/api.ts";
import { apiOnce } from "@/lib/prefetch.ts";
import { useSession } from "@/app/session.tsx";
import { LoadError, Loading } from "@/components/ui.tsx";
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
import AdsPage from "./pages/AdsPage.tsx";
import ClosuresPage from "./pages/ClosuresPage.tsx";
import DiscountPage from "./pages/DiscountPage.tsx";
import PromosPage from "./pages/PromosPage.tsx";
import SupportPage from "./pages/SupportPage.tsx";
import StaffPage from "./pages/StaffPage.tsx";
import JoinPage from "./pages/JoinPage.tsx";
import PendingPage from "./pages/PendingPage.tsx";
import DeliveriesPage from "./pages/DeliveriesPage.tsx";
import CourierChatPage from "./pages/CourierChatPage.tsx";
import { JOBS_PATH, type Job, type Jobs } from "./jobs.ts";
import { fetchRecent } from "@/lib/recent.ts";
import TableQrPage from "./pages/TableQrPage.tsx";
import ReadyPage from "./pages/ReadyPage.tsx";
import PracticePage from "./pages/PracticePage.tsx";
import PosterPage from "./pages/PosterPage.tsx";
import { SoldOutQuick } from "./components/SoldOutQuick.tsx";
import { ShopLayout, type NavItem, type Today } from "./ShopLayout.tsx";
import { ShopChoose, ShopLogin } from "@/features/auth/ShopEntry.tsx";
import { Glyph } from "./icons.tsx";
import { t } from "@/lib/i18n.ts";
import type { Hours, OpenState } from "@shared/hours.ts";
import type { Closure } from "@shared/closures.ts";
import DeletePage from "./pages/DeletePage.tsx";
import BlockedPage from "./pages/BlockedPage.tsx";
import BillPage from "./pay/BillPage.tsx";
import PayApp from "./pay/PayApp.tsx";

export type MyShop = {
  cuisine: string | null;
  /** หมวดหน้าแรกที่ร้านเลือกเอง · null = จัดจากเมนู */
  food_groups?: string[] | null;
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
  /** open / paused (ต้องกดเปิดเอง) / closed */
  open_state: OpenState;
  /** ร้านจะเปิดเองเมื่อไร */
  opens_at: number | null;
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
  /** ปิดรับออเดอร์เพราะค้างค่าบริการ */
  bill_closed?: boolean;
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

const HOME: NavItem = ["/shop", "ออเดอร์", "orders"];
const ALERTS: NavItem = ["/shop/notifications", "แจ้งเตือน", "bell"];
const MORE: NavItem = ["/shop/more", "เพิ่มเติม", "dots"];

/** บทบาทในร้าน (help = แอดมินในโหมดช่วยแก้) */
export type ShopRole = "owner" | "front" | "delivery" | "help";

/** แท็บหลัก ชุดเดียวกับแอป iOS/Android · หน้าอื่นอยู่ใน "เพิ่มเติม" */
const OWNER_TABS: readonly NavItem[] = [HOME, ["/shop/chat", "แชท", "chat"], ["/shop/menu", "เมนู", "bowl"], ALERTS, MORE];
/** พนักงานหน้าร้าน/ครัว: ออเดอร์ แชท ของหมด */
const FRONT_TABS: readonly NavItem[] = [HOME, ["/shop/chat", "แชท", "chat"], ["/shop/menu", "ของหมด", "bowl"], ALERTS, ["/shop/more", "บัญชี", "people"]];
/** พนักงานส่ง: เฉพาะงานที่มอบให้ */
const DELIVERY_TABS: readonly NavItem[] = [["/shop/deliveries", "งานส่ง", "bike"], ["/shop/chat", "แชท", "chat"], ALERTS, ["/shop/more", "บัญชี", "people"]];
/** แอดมินช่วยตั้งค่า: เห็นแท็บเหมือนร้าน แต่ใช้ได้เฉพาะเมนูและการตั้งค่า */
const HELP_TABS: readonly NavItem[] = [
  ["/shop/menu", "เมนู", "bowl"],
  ["/shop/settings", "ตั้งค่าร้าน", "sliders"],
  ["/shop/orders", "ออเดอร์", "orders"],
  ["/shop/chat", "แชท", "chat"],
];
const PENDING_TABS: readonly NavItem[] = [
  ["/shop", "สถานะการสมัคร", "orders"],
  ["/shop/menu", "เมนู", "bowl"],
  ["/shop/settings", "ข้อมูลร้าน", "sliders"],
];

type Badges = Record<string, number>;

export default function ShopApp({ path }: { path: string }) {
  // บิลจากลิงก์ในอีเมล: ไม่ต้องล็อกอิน
  const bill = /^\/shop\/bill\/([0-9a-f]+)(\/doc)?$/.exec(path);
  return bill ? <BillPage key={bill[1]} token={bill[1]} doc={!!bill[2]} /> : <ShopMain path={path} />;
}

function ShopMain({ path }: { path: string }) {
  const { me, reload } = useSession();
  const [shop, setShop] = useState<MyShop | null | undefined>(undefined);
  const [role, setRole] = useState<ShopRole>("owner");
  const [onDuty, setOnDuty] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [badges, setBadges] = useState<Badges>({});
  const [today, setToday] = useState<Today | null>(null);
  /** แจ้งเตือนที่ยังไม่อ่านล่าสุดจากสายสด · null = ใช้เลขจาก /me */
  const [alerts, setAlerts] = useState<number | null>(null);

  const approved = shop?.status === "approved";
  const loadBadges = useCallback(async () => {
    try {
      const r = await api<{
        new_orders: number;
        chat_unread: number;
        support_unread?: number;
        ask_unread?: number;
        refunds_pending?: number;
        alerts_unread?: number;
      }>("/shop/badges");
      const sup = r.support_unread ?? 0;
      const ref = r.refunds_pending ?? 0;
      if (r.alerts_unread != null) setAlerts(r.alerts_unread);
      setBadges({
        "/shop": r.new_orders,
        "/shop/chat": r.chat_unread + (r.ask_unread ?? 0) + sup,
        "/shop/support": sup,
        "/shop/refunds": ref,
        "/shop/more": sup + ref,
      });
    } catch {}
  }, []);
  useShopSocket(approved && role !== "help");
  const wantBadges = approved && role !== "delivery" && role !== "help";
  useEffect(() => {
    if (wantBadges) loadBadges();
  }, [wantBadges, path, loadBadges]);
  // ร้านต้องรู้ว่ามีออเดอร์ใหม่ แม้เปิดเครื่องทิ้งไว้: ไม่ห่างเกิน 1 นาที
  useShopPolling(loadBadges, 15000, wantBadges, 60_000, 60_000);

  // พนักงานส่ง: ตัวเลขบนแท็บมาจากรายการงานของตัวเอง
  const showJobs = useCallback((jobs: Job[]) => {
    setBadges({
      "/shop/deliveries": jobs.filter((j) => j.status === "preparing" || j.status === "delivering").length,
      "/shop/chat": jobs.reduce((n, j) => n + j.chat_unread, 0),
    });
  }, []);
  const loadJobs = useCallback(async () => {
    try {
      showJobs((await fetchRecent<Jobs>(JOBS_PATH)).jobs);
    } catch {}
  }, [showJobs]);
  const rider = approved && role === "delivery";
  useEffect(() => {
    if (rider) loadJobs();
  }, [rider, loadJobs]);
  // คนส่งไม่มี /shop/badges: เลขแจ้งเตือนมาจาก /me
  useOnShopLive(reload, rider);
  // หน้างานส่งและหน้าแชทโหลดเองอยู่แล้ว
  useShopPolling(loadJobs, 15000, rider && !["/shop", "/shop/deliveries", "/shop/chat"].includes(path));

  const load = useCallback(async () => {
    try {
      const r = await apiOnce<{ shop: MyShop | null; role: ShopRole | null; on_duty?: boolean | null }>("/shop");
      setShop(r.shop);
      setRole(r.role ?? "owner");
      setOnDuty(r.on_duty !== false);
    } catch (e: any) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    if (me?.user) load();
  }, [me, load]);

  // แจ้งเตือนที่ยังไม่อ่าน (เซิร์ฟเวอร์นับเฉพาะเรื่องของร้านเมื่อเรียกจากเว็บร้าน)
  const unread = alerts ?? me?.unread ?? 0;
  // เปิดหน้าแจ้งเตือนแล้ว /me บอกเลขใหม่: ใช้เลขนั้นแทน
  useEffect(() => setAlerts(null), [me]);
  const allBadges: Badges = { ...badges, "/shop/notifications": unread };

  if (!me) return <Loading />;
  if (!me.user) return <ShopLogin next={path} />;
  if (error)
    return (
      <div className="desk-main">
        <LoadError message={error} onRetry={() => (setError(null), load())} />
      </div>
    );
  if (shop === undefined) return <Loading />;
  if (path === "/shop/join") return <JoinPage onJoined={load} />;
  if (shop === null && path === "/shop/delete")
    return (
      <div className="desk-main sa-alone">
        <DeletePage />
      </div>
    );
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
  if (role === "help") {
    const at = path === "/shop" ? "/shop/menu" : path;
    return (
      <ShopLayout shop={shop} role={role} path={at} tabs={HELP_TABS} support={null}>
        {at === "/shop/menu" ? <MenuPage /> : at === "/shop/settings" ? <SettingsPage shop={shop} onSaved={setShop} help /> : <HelpLocked />}
      </ShopLayout>
    );
  }
  const duty = { on: onDuty, set: setOnDuty };
  if (role === "delivery")
    return (
      <ShopLayout
        shop={shop}
        role={role}
        path={path !== "/shop" ? path : new URLSearchParams(location.search).has("chat") ? "/shop/chat" : "/shop/deliveries"}
        tabs={DELIVERY_TABS}
        badges={allBadges}
        support={null}
      >
        {path === "/shop/more" ? (
          <MorePage role={role} duty={duty} shopName={shop.name} onLeft={leave} badges={allBadges} today={today} />
        ) : path === "/shop/delete" ? (
          <DeletePage />
        ) : path === "/shop/notifications" ? (
          <ShopNotificationsPage />
        ) : path === "/shop/chat" || (path === "/shop" && new URLSearchParams(location.search).has("chat")) ? (
          <CourierChatPage onJobs={showJobs} />
        ) : (
          <DeliveriesPage duty={duty} onJobs={showJobs} />
        )}
      </ShopLayout>
    );
  if (role === "front")
    return (
      <ShopLayout shop={shop} role={role} path={path} tabs={FRONT_TABS} today={today} badges={allBadges} support={null} onShopChange={setShop}>
        {path === "/shop/chat" ? (
          <ChatPage owner={false} />
        ) : path === "/shop/menu" ? (
          <SoldOutQuick />
        ) : path === "/shop/delete" ? (
          <DeletePage />
        ) : path === "/shop/more" ? (
          <MorePage role={role} duty={duty} shopName={shop.name} onLeft={leave} badges={allBadges} today={today} />
        ) : path === "/shop/notifications" ? (
          <ShopNotificationsPage />
        ) : (
          <OrdersPage shop={shop} onShopChange={setShop} role={role} onToday={setToday} />
        )}
      </ShopLayout>
    );
  if (shop.status !== "approved") {
    return (
      <ShopLayout shop={shop} role="pending" path={path} tabs={PENDING_TABS}>
        {path === "/shop/settings" ? (
          <SettingsPage shop={shop} onSaved={setShop} />
        ) : path === "/shop/support" ? (
          <SupportPage />
        ) : path === "/shop/delete" ? (
          <DeletePage />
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

  // เว็บจ่ายเงิน (เติม Token และค่าบริการ): หน้าเต็ม ไม่มีเมนูของแอปร้าน
  if (path === "/shop/pay" || path.startsWith("/shop/pay/")) return <PayApp path={path} shopName={shop.name} />;

  return (
    <ShopLayout shop={shop} role={role} path={path} tabs={OWNER_TABS} badges={allBadges} today={today} onShopChange={setShop}>
      {path === "/shop/menu" ? (
        <MenuPage />
      ) : path === "/shop/chat" ? (
        <ChatPage owner />
      ) : path === "/shop/more" ? (
        <MorePage role={role} shopName={shop.name} onLeft={leave} badges={allBadges} today={today} />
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
        <DiscountPage shopId={shop.id} />
      ) : path === "/shop/reviews" ? (
        <ReviewsPage />
      ) : path === "/shop/tokens" ? (
        <TokensPage />
      ) : path === "/shop/ads" ? (
        <AdsPage shop={shop} />
      ) : path === "/shop/settings" ? (
        <SettingsPage shop={shop} onSaved={setShop} />
      ) : path === "/shop/holidays" ? (
        <ClosuresPage shop={shop} onSaved={setShop} />
      ) : path === "/shop/support" ? (
        <SupportPage />
      ) : path === "/shop/staff" ? (
        <StaffPage delivers={!!shop.accept_delivery} />
      ) : path === "/shop/blocked" ? (
        <BlockedPage />
      ) : path === "/shop/delete" ? (
        <DeletePage />
      ) : path === "/shop/tables" ? (
        <TableQrPage shop={shop} />
      ) : path === "/shop/ready" ? (
        <ReadyPage shop={shop} onShopChange={setShop} />
      ) : path === "/shop/practice" ? (
        <PracticePage open={shop.open_state === "open"} />
      ) : path === "/shop/poster" ? (
        <PosterPage shop={shop} />
      ) : (
        <OrdersPage shop={shop} onShopChange={setShop} role={role} onToday={setToday} />
      )}
    </ShopLayout>
  );
}

/** หน้าที่ทีมงานไม่เห็นแม้ร้านให้ช่วยตั้งค่า */
function HelpLocked() {
  return (
    <div className="empty stack" style={{ alignItems: "center", gap: 6 }}>
      <Glyph name="lock" />
      <strong>{t("ส่วนนี้ร้านดูได้คนเดียว")}</strong>
      <span>{t("ทีมงานช่วยได้เฉพาะเมนู รูป เวลาเปิด-ปิด และค่าส่ง ไม่เห็นออเดอร์ แชท และเงินของร้าน")}</span>
    </div>
  );
}
