import { useCallback, useEffect, useState, type ReactNode } from "react";
import { usePolling } from "@/lib/polling.ts";
import { useNarrow } from "@/lib/use-narrow.ts";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { LangSwitch } from "@/components/LangSwitch.tsx";
import RegisterPage from "./pages/RegisterPage.tsx";
import OrdersPage from "./pages/OrdersPage.tsx";
import MenuPage from "./pages/MenuPage.tsx";
import SettingsPage from "./pages/SettingsPage.tsx";
import RefundsPage from "./pages/RefundsPage.tsx";
import TokensPage from "./pages/TokensPage.tsx";
import ReportPage from "./pages/ReportPage.tsx";
import ReviewsPage from "./pages/ReviewsPage.tsx";
import ChatPage from "./pages/ChatPage.tsx";
import MorePage from "./pages/MorePage.tsx";
import DiscountPage from "./pages/DiscountPage.tsx";
import PromosPage from "./pages/PromosPage.tsx";
import SupportPage from "./pages/SupportPage.tsx";
import StaffPage from "./pages/StaffPage.tsx";
import JoinPage from "./pages/JoinPage.tsx";
import DeliveriesPage from "./pages/DeliveriesPage.tsx";
import { SoldOutQuick } from "./components/SoldOutQuick.tsx";
import { ShopChoose, ShopLogin } from "@/features/auth/ShopEntry.tsx";
import { logoutTo } from "@/features/auth/LoginOptions.tsx";
import { t } from "@/lib/i18n.ts";
import type { Hours } from "@shared/hours.ts";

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
  queue_minutes?: number;
  slot_capacity?: number;
  queue_auto?: number;
  queue_minutes_auto?: number | null;
  manual_open: number;
  hours: Hours;
  closed_until: number;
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

export const NAV = [
  ["/shop", "ออเดอร์"],
  ["/shop/chat", "แชท"],
  ["/shop/menu", "เมนูและวัตถุดิบ"],
  ["/shop/promos", "ส่งเสริมการขาย"],
  ["/shop/discounts", "โค้ดส่วนลด"],
  ["/shop/report", "รายงานยอดขาย"],
  ["/shop/reviews", "รีวิว"],
  ["/shop/refunds", "คืนเงิน"],
  ["/shop/tokens", "Token และโฆษณา"],
  ["/shop/staff", "พนักงาน"],
  ["/shop/settings", "ตั้งค่าร้าน วิธีรับ ค่าส่ง"],
  ["/shop/support", "ติดต่อซัพพอร์ต"],
] as const;

/** บทบาทในร้าน (help = แอดมินในโหมดช่วยแก้) */
export type ShopRole = "owner" | "front" | "delivery" | "help";

/** พนักงานหน้าร้าน/ครัว: ออเดอร์ แชท ของหมด */
const FRONT_NAV = [
  ["/shop", "ออเดอร์"],
  ["/shop/chat", "แชท"],
  ["/shop/menu", "ของหมด"],
  ["/shop/more", "เพิ่มเติม"],
] as const;
/** พนักงานส่ง: เฉพาะงานที่มอบให้ */
const DELIVERY_NAV = [
  ["/shop/deliveries", "งานส่งของฉัน"],
  ["/shop/more", "เพิ่มเติม"],
] as const;

/** แถบล่างบนมือถือ 4 ปุ่ม (หน้าอื่นอยู่ใน "เพิ่มเติม") */
const MOBILE_TABS = [
  ["/shop", "ออเดอร์"],
  ["/shop/chat", "แชท"],
  ["/shop/menu", "เมนู"],
  ["/shop/more", "เพิ่มเติม"],
] as const;

type Badges = Record<string, number>;

export function DeskLayout({
  title,
  sub,
  nav,
  path,
  children,
  mobileTabs,
  badges,
  lang,
}: {
  title: string;
  sub: string;
  nav: readonly (readonly [string, string])[];
  path: string;
  children: ReactNode;
  mobileTabs?: readonly (readonly [string, string])[];
  badges?: Badges;
  /** ปุ่มสลับภาษาท้ายแถบซ้าย (เว็บแอดมิน) */
  lang?: boolean;
}) {
  const narrow = useNarrow();
  const { me, reload } = useSession();
  if (me?.user?.is_demo)
    children = (
      <>
        <div className="notice demo-notice" style={{ marginBottom: 12 }}>
          {me.demo_admin
            ? t("แอดมินทดลอง: เห็นเฉพาะข้อมูลชุดทดลอง และดูได้อย่างเดียว")
            : me.shop?.id.startsWith("demo-shop-")
              ? t("ร้านตัวอย่าง (เข้าแบบทดสอบ): รับออเดอร์และเปิดปิดร้านได้ แก้ข้อมูลร้านไม่ได้")
              : t("ร้านทดลอง: ออเดอร์ในโหมดนี้ไม่ใช่ของจริง และไม่ปนกับร้านจริง")}{" "}
          <Link href="/account">{t("ออกจากโหมดทดลอง")}</Link>
        </div>
        {children}
      </>
    );
  const badge = (href: string) => (badges?.[href] ? <span className="unread">{badges[href]}</span> : null);
  if (narrow && mobileTabs) {
    const inMore = !mobileTabs.some(([h]) => h === path) && path !== "/shop/more";
    return (
      <div className="shop-mobile">
        <header className="shop-mobile-head">
          <Link href="/" className="brand">
            {t("กินแถวนี้")}
          </Link>
          <span className="sub">{sub}</span>
        </header>
        <main className="desk-main">{children}</main>
        <nav className="tabbar shop-tabbar" aria-label={title}>
          {mobileTabs.map(([href, label]) => {
            const on = path === href || (href === "/shop/more" && inMore);
            return (
              <Link key={href} href={href} className={on ? "active" : ""} aria-current={on ? "page" : undefined}>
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
    <div className="desk">
      <nav className="desk-nav" aria-label={title}>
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
        {lang && (
          <div className="desk-lang">
            <span>{t("ภาษา · Language")}</span>
            <LangSwitch />
          </div>
        )}
        <button className="desk-logout" onClick={() => logoutTo(reload, path.startsWith("/admin") ? "/admin" : "/shop")}>
          {t("ออกจากระบบ")}
        </button>
      </nav>
      <main className="desk-main">{children}</main>
    </div>
  );
}

export default function ShopApp({ path }: { path: string }) {
  const { me, reload } = useSession();
  const [shop, setShop] = useState<MyShop | null | undefined>(undefined);
  const [role, setRole] = useState<ShopRole>("owner");
  const [error, setError] = useState<string | null>(null);
  const [badges, setBadges] = useState<Badges>({});

  const approved = shop?.status === "approved";
  const loadBadges = useCallback(async () => {
    try {
      const r = await api<{ new_orders: number; chat_unread: number; support_unread?: number }>("/shop/badges");
      const sup = r.support_unread ?? 0;
      setBadges({ "/shop": r.new_orders, "/shop/chat": r.chat_unread + sup, "/shop/support": sup, "/shop/more": sup });
    } catch {}
  }, []);
  const wantBadges = approved && role !== "delivery";
  useEffect(() => {
    if (wantBadges) loadBadges();
  }, [wantBadges, path, loadBadges]);
  usePolling(loadBadges, 15000, wantBadges);

  const load = useCallback(async () => {
    try {
      const r = await api<{ shop: MyShop | null; role: ShopRole | null }>("/shop");
      setShop(r.shop);
      setRole(r.role ?? "owner");
    } catch (e: any) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    if (me?.user) load();
  }, [me, load]);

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

  const sub = t("ร้านค้า · {0}", { 0: shop.name });
  const leave = async () => {
    await load();
    await reload();
  };
  if (role === "delivery")
    return (
      <DeskLayout title={t("พนักงานส่ง")} sub={t("{0} · พนักงานส่ง", { 0: shop.name })} nav={DELIVERY_NAV} path={path} mobileTabs={DELIVERY_NAV}>
        {path === "/shop/more" ? <MorePage role={role} shopName={shop.name} onLeft={leave} /> : <DeliveriesPage />}
      </DeskLayout>
    );
  if (role === "front")
    return (
      <DeskLayout title={t("ร้านค้า")} sub={t("{0} · หน้าร้าน/ครัว", { 0: shop.name })} nav={FRONT_NAV} path={path} mobileTabs={FRONT_NAV} badges={badges}>
        {path === "/shop/chat" ? (
          <ChatPage owner={false} />
        ) : path === "/shop/menu" ? (
          <div className="stack" style={{ gap: 12, maxWidth: 720 }}>
            <h1 style={{ fontSize: 26 }}>{t("ของหมด")}</h1>
            <p className="small muted" style={{ margin: 0 }}>
              {t("กดเมนูหรือวัตถุดิบที่หมด ลูกค้าจะสั่งไม่ได้จนกว่าจะกดเปิดขายอีกครั้ง · แก้เมนูและราคาได้เฉพาะเจ้าของร้าน")}
            </p>
            <SoldOutQuick defaultOpen />
          </div>
        ) : path === "/shop/more" ? (
          <MorePage role={role} shopName={shop.name} onLeft={leave} />
        ) : (
          <OrdersPage shop={shop} onShopChange={setShop} role={role} />
        )}
      </DeskLayout>
    );
  if (shop.status !== "approved") {
    return (
      <DeskLayout
        title={t("ร้านค้า")}
        sub={sub}
        nav={[
          ["/shop/settings", t("ข้อมูลร้าน")],
          ["/shop/support", t("ติดต่อซัพพอร์ต")],
        ]}
        path={path}
      >
        {path === "/shop/settings" ? (
          <SettingsPage shop={shop} onSaved={setShop} />
        ) : path === "/shop/support" ? (
          <SupportPage />
        ) : (
          <div className="card stack" style={{ maxWidth: 560 }}>
            <h1>{shop.status === "pending" ? t("รอแอดมินอนุมัติร้าน") : shop.status === "changes_requested" ? t("แอดมินขอให้แก้ไขข้อมูล") : t("ร้านไม่ผ่านการอนุมัติ")}</h1>
            {shop.admin_note && (
              <div className="notice">
                {t("หมายเหตุจากแอดมิน:")} {shop.admin_note}
              </div>
            )}
            <p className="muted" style={{ margin: 0 }}>
              {t("ระหว่างนี้เพิ่มเมนูและตั้งค่าร้านไว้ก่อนได้ พออนุมัติแล้วกดเปิดร้านได้ทันที")}
            </p>
            <div className="row wrap">
              <Link href="/shop/settings" className="btn">
                {t("แก้ข้อมูลร้าน")}
              </Link>
              <Link href="/shop/support" className="btn">
                {t("ติดต่อซัพพอร์ต")}
              </Link>
            </div>
            <MenuPage />
          </div>
        )}
      </DeskLayout>
    );
  }

  return (
    <DeskLayout title={t("ร้านค้า")} sub={sub} nav={NAV} path={path} mobileTabs={MOBILE_TABS} badges={badges}>
      {path === "/shop/menu" ? (
        <MenuPage />
      ) : path === "/shop/chat" ? (
        <ChatPage owner />
      ) : path === "/shop/more" ? (
        <MorePage role={role} shopName={shop.name} onLeft={leave} />
      ) : path === "/shop/refunds" ? (
        <RefundsPage />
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
      ) : path === "/shop/support" ? (
        <SupportPage />
      ) : path === "/shop/staff" ? (
        <StaffPage />
      ) : (
        <OrdersPage shop={shop} onShopChange={setShop} role={role} />
      )}
    </DeskLayout>
  );
}
