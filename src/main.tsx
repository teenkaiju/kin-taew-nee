import { notePage } from "@/lib/last-page.ts";
import { StrictMode, Suspense, lazy, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/index.css";
import { SessionProvider } from "@/app/session.tsx";
import { helpWindow, match, navKind, otherSiteUrl, restoreScroll, usePath } from "@/app/router.tsx";
import { DemoHandoff } from "@/features/auth/LoginOptions.tsx";
import { Toaster } from "@/lib/motion.tsx";
import { ChatNotifier } from "@/features/customer/components/ChatNotifier.tsx";
import { WideFrame, splitTab } from "@/features/customer/wide/WideFrame.tsx";
import { useWide } from "@/lib/use-wide.ts";
import { SystemBanner } from "@/components/SystemBanner.tsx";
import { LoadError, Loading } from "@/components/ui.tsx";
import { OFFLINE } from "@/lib/api.ts";
import WelcomePage, { welcomeSeen } from "@/features/customer/pages/WelcomePage.tsx";
import HomePage from "@/features/customer/pages/HomePage.tsx";
import ShopPage from "@/features/customer/pages/ShopPage.tsx";
import DeleteAccountPage from "@/features/customer/pages/DeleteAccountPage.tsx";
import { installTapHaptics } from "@/lib/haptics.ts";
import { installSoundUnlock } from "@/lib/sound.ts";
import { applyZoomLock, installZoomLock } from "@/lib/zoom-lock.ts";
import { useSession } from "@/app/session.tsx";
import { ErrorBoundary } from "@/components/ErrorBoundary.tsx";
import { i18nReady, useLang } from "@/lib/i18n.ts";
import { registerServiceWorker } from "@/lib/push.ts";
import { prefetchSignedIn } from "@/lib/prefetch.ts";
import { siteOfOrigin, siteOfPath } from "@shared/sites.ts";
import { restoreSpot, startRemembering } from "@/lib/resume.ts";

registerServiceWorker();
// ชื่อใน index.html เขียนไว้ให้คนค้นเจอเว็บลูกค้า · เว็บร้านค้าและแอดมินใช้ชื่อของตัวเอง
{
  const site = siteOfOrigin(location.origin) ?? siteOfPath(location.pathname);
  if (site === "shop") document.title = "กินแถวนี้ ร้านค้า";
  else if (site === "admin") document.title = "กินแถวนี้ แอดมิน";
}

/**
 * หน้ารองโหลดแยกไฟล์ (หน้าแรก/หน้าร้านโหลดทันที) → เปิดเว็บครั้งแรกดาวน์โหลดน้อยลง
 * แล้วทยอยโหลดหน้ารองตอนเครื่องว่าง จึงกดไปหน้าอื่นได้ทันทีไม่ต้องรอ
 */
const pages = {
  LoginPage: () => import("@/features/customer/pages/LoginPage.tsx"),
  CheckoutPage: () => import("@/features/customer/pages/CheckoutPage.tsx"),
  PromosPage: () => import("@/features/customer/pages/PromosPage.tsx"),
  ShopInfoPage: () => import("@/features/customer/pages/ShopInfoPage.tsx"),
  OrderPage: () => import("@/features/customer/pages/OrderPage.tsx"),
  CancelPage: () => import("@/features/customer/pages/CancelPage.tsx"),
  NotificationsPage: () => import("@/features/customer/pages/NotificationsPage.tsx"),
  MyOrdersPage: () => import("@/features/customer/pages/MyOrdersPage.tsx"),
  AccountPage: () => import("@/features/customer/pages/AccountPage.tsx"),
  LegalPage: () => import("@/features/customer/pages/LegalPage.tsx"),
  SearchPage: () => import("@/features/customer/pages/SearchPage.tsx"),
  GroupPage: () => import("@/features/customer/pages/GroupPage.tsx"),
  SpinPage: () => import("@/features/customer/pages/SpinPage.tsx"),
  ChatsPage: () => import("@/features/customer/pages/ChatsPage.tsx"),
  ChatRoomPage: () => import("@/features/customer/pages/ChatRoomPage.tsx"),
  TeamChatPage: () => import("@/features/customer/pages/TeamChatPage.tsx"),
  AskPage: () => import("@/features/customer/pages/AskPage.tsx"),
  ContinuePage: () => import("@/features/auth/ContinuePage.tsx"),
  TermsPage: () => import("@/features/auth/TermsPage.tsx"),
  ProfilePage: () => import("@/features/auth/ProfilePage.tsx"),
  AccountSummaryPage: () => import("@/features/customer/pages/AccountSummaryPage.tsx"),
  AccountHistoryPage: () => import("@/features/customer/pages/AccountHistoryPage.tsx"),
  AccountFavoritesPage: () => import("@/features/customer/pages/AccountFavoritesPage.tsx"),
  AccountAddressesPage: () => import("@/features/customer/pages/AccountAddressesPage.tsx"),
  AccountCodesPage: () => import("@/features/customer/pages/AccountCodesPage.tsx"),
  AccountReviewsPage: () => import("@/features/customer/pages/AccountReviewsPage.tsx"),
  AccountDietPage: () => import("@/features/customer/pages/AccountDietPage.tsx"),
  AccountInvitePage: () => import("@/features/customer/pages/AccountInvitePage.tsx"),
  AccountSettingsPage: () => import("@/features/customer/pages/AccountSettingsPage.tsx"),
  AccountNotifyPage: () => import("@/features/customer/pages/AccountNotifyPage.tsx"),
  AccountLinkedPage: () => import("@/features/customer/pages/AccountLinkedPage.tsx"),
  AccountBlockedPage: () => import("@/features/customer/pages/AccountBlockedPage.tsx"),
  ReportPage: () => import("@/features/customer/pages/ReportPage.tsx"),
  ProblemPage: () => import("@/features/customer/pages/ProblemPage.tsx"),
  PaymentsPage: () => import("@/features/customer/pages/PaymentsPage.tsx"),
  ReceiptPage: () => import("@/features/customer/pages/ReceiptPage.tsx"),
};
/** ออเดอร์บนจอกว้าง (รายการ | สถานะ | แชท) โหลดเมื่อใช้ */
const WideOrders = lazy(() => import("@/features/customer/wide/WideOrders.tsx"));
const WideReceipts = lazy(() => import("@/features/customer/wide/WideReceipts.tsx"));
const LoginPage = lazy(pages.LoginPage);
const ReportPage = lazy(pages.ReportPage);
const CheckoutPage = lazy(pages.CheckoutPage);
const PromosPage = lazy(pages.PromosPage);
const ShopInfoPage = lazy(pages.ShopInfoPage);
const OrderPage = lazy(pages.OrderPage);
const CancelPage = lazy(pages.CancelPage);
const NotificationsPage = lazy(pages.NotificationsPage);
const MyOrdersPage = lazy(pages.MyOrdersPage);
const AccountPage = lazy(pages.AccountPage);
const LegalPage = lazy(pages.LegalPage);
const SearchPage = lazy(pages.SearchPage);
const GroupPage = lazy(pages.GroupPage);
const SpinPage = lazy(pages.SpinPage);
const ChatsPage = lazy(pages.ChatsPage);
const ChatRoomPage = lazy(pages.ChatRoomPage);
const TeamChatPage = lazy(pages.TeamChatPage);
const AskPage = lazy(pages.AskPage);
const ContinuePage = lazy(pages.ContinuePage);
const TermsPage = lazy(pages.TermsPage);
const ProfilePage = lazy(pages.ProfilePage);
const AccountSummaryPage = lazy(pages.AccountSummaryPage);
const AccountHistoryPage = lazy(pages.AccountHistoryPage);
const AccountFavoritesPage = lazy(pages.AccountFavoritesPage);
const AccountAddressesPage = lazy(pages.AccountAddressesPage);
const AccountCodesPage = lazy(pages.AccountCodesPage);
const AccountReviewsPage = lazy(pages.AccountReviewsPage);
const AccountDietPage = lazy(pages.AccountDietPage);
const AccountInvitePage = lazy(pages.AccountInvitePage);
const AccountSettingsPage = lazy(pages.AccountSettingsPage);
const AccountNotifyPage = lazy(pages.AccountNotifyPage);
const AccountLinkedPage = lazy(pages.AccountLinkedPage);
const AccountBlockedPage = lazy(pages.AccountBlockedPage);
const ProblemPage = lazy(pages.ProblemPage);
const PaymentsPage = lazy(pages.PaymentsPage);
const ReceiptPage = lazy(pages.ReceiptPage);

/** ทีละหน้าต่อช่วงว่าง 1 ครั้ง: โหลดพร้อมกันทั้งหมดทำให้เลื่อนกระตุกช่วงแรกหลังเปิดเว็บ */
function preloadPages() {
  const queue = Object.values(pages);
  const idle = (window as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
  const next = () => {
    const load = queue.shift();
    if (!load) return;
    void load()
      .catch(() => {})
      .then(soon);
  };
  const soon = () => (idle ? idle(next, { timeout: 4000 }) : setTimeout(next, 200));
  setTimeout(soon, 1500);
}

const loadShopApp = () => import("@/features/shop/ShopApp.tsx");
const ShopApp = lazy(loadShopApp);
const loadAdminApp = () => import("@/features/admin/AdminApp.tsx");
const AdminApp = lazy(loadAdminApp);

/** แท็บล่างของแอปลูกค้า: สลับกันเองใช้จางอย่างเดียว */
const TABS = ["/", "/spin", "/orders", "/chats", "/account"];

function App() {
  const path = usePath();
  useLang(); // เปลี่ยนภาษา = วาดใหม่ทั้งแอป (state ในหน้ายังอยู่)
  const prev = useRef(path);
  useLayoutEffect(() => restoreScroll(), [path]);
  useEffect(() => {
    prev.current = path;
    applyZoomLock(path);
  }, [path]);
  // อนิเมชันเปลี่ยนหน้าเฉพาะแอปลูกค้า (ร้าน/แอดมินเป็นหน้าคอม ไม่เลื่อนทั้งหน้า · หน้าล็อกอินไม่ใส่)
  const customer = !path.startsWith("/shop") && !path.startsWith("/admin") && !path.startsWith("/login");
  const from = prev.current;
  const wide = useWide();
  const { me } = useSession();
  const [welcome, setWelcome] = useState(() => !welcomeSeen());
  const greet = path === "/" && welcome && !!me && !me.user;
  const gated = Gate({ path }) != null || path.startsWith("/login");
  const anim =
    !customer || from === path || from.startsWith("/login")
      ? ""
      : TABS.includes(path) && TABS.includes(from)
        ? "page-tab"
        : navKind() === "back"
          ? "page-back"
          : navKind() === "push"
            ? "page-push"
            : "page-tab";
  const page = (
    <div key={path} className={`page cust ${anim}`}>
      <Routes path={path} />
    </div>
  );
  return (
    <ErrorBoundary>
      {!path.startsWith("/admin") && !helpWindow && <SystemBanner />}
      {greet ? (
        <WelcomePage onDone={() => setWelcome(false)} />
      ) : customer && wide && !gated ? (
        <WidePage path={path} page={page} />
      ) : customer ? (
        page
      ) : (
        <Routes path={path} />
      )}
      <Toaster />
      {customer && <ChatNotifier path={path} />}
      <DemoHandoff />
    </ErrorBoundary>
  );
}

/** จอกว้าง: แถบบน + หน้าหลายช่อง · หน้าร้านรวมตะกร้าไว้ด้วย · ออเดอร์เป็นสามช่อง · แชทกับบัญชีเป็นสองช่อง (รายการซ้ายไม่โหลดใหม่) */
function WidePage({ path, page }: { path: string; page: ReactNode }) {
  const { me, offline } = useSession();
  const shop = match("/s/:id", path) ?? match("/s/:id/checkout", path);
  if (shop)
    return (
      <WideFrame path={path} bar={false} fixed>
        <ShopPage key={shop.id} shopId={shop.id} />
      </WideFrame>
    );
  const order = match("/o/:id", path);
  if (order || path === "/orders") {
    if (!me) return <WideFrame path={path}>{offline ? page : <Loading />}</WideFrame>;
    if (me.user)
      return (
        <Suspense fallback={<Loading />}>
          <WideOrders path={path} orderId={order?.id} />
        </Suspense>
      );
  }
  const receipt = match("/o/:id/receipt", path);
  if (me?.user && (receipt || path === "/account/payments"))
    return (
      <Suspense fallback={<Loading />}>
        <WideReceipts path={path} orderId={receipt?.id} />
      </Suspense>
    );
  const tab = me?.user ? splitTab(path) : null;
  if (!tab) return <WideFrame path={path}>{page}</WideFrame>;
  const list = tab === "chats" ? <ChatsPage /> : <AccountPage />;
  if (path === "/account")
    return (
      <WideFrame path="/account/history" list={list}>
        <AccountHistoryPage />
      </WideFrame>
    );
  return (
    <WideFrame path={path} list={list} empty={path === "/chats"} latest={path === "/chats"}>
      {page}
    </WideFrame>
  );
}

/**
 * เข้าสู่ระบบแล้วแต่ยังต้องทำก่อนใช้งาน: หน้าร้าน = ยอมรับข้อกำหนดร้านค้า ·
 * หน้าลูกค้า = ยอมรับข้อกำหนด (ครั้งแรก/ฉบับใหม่) แล้วกรอกชื่อ-ชื่อเล่น · ยังไม่เข้าสู่ระบบดูร้านได้ตามปกติ
 */
function Gate({ path }: { path: string }) {
  const { me } = useSession();
  const needs = me?.user ? me.needs : undefined;
  if (!needs) return null;
  if (path === "/privacy" || path === "/terms" || path.startsWith("/login") || path.startsWith("/admin")) return null;
  // บิลจากลิงก์: ใครก็เปิดได้ ล็อกอินบัญชีไหนอยู่ก็ไม่เกี่ยว
  if (path.startsWith("/shop/bill/")) return null;
  if (helpWindow) return null;
  if (path === "/shop" || path.startsWith("/shop/")) return needs.shop_terms ? <TermsPage kind="shop" /> : null;
  if (needs.terms) return <TermsPage kind="customer" mode={needs.terms} />;
  if (needs.profile) return <ProfilePage />;
  return null;
}

/** หน้าที่ดูได้โดยไม่ต้องรู้ว่าใครเข้าสู่ระบบ (มีข้อมูลที่จำไว้ หรือบอกเรื่องเน็ตเอง) */
const OPEN_PAGES = /^\/($|s\/|g\/|search|spin|privacy|terms)/;

function Routes({ path }: { path: string }) {
  const { me, offline, reload } = useSession();
  notePage(path);
  const gate = Gate({ path });
  if (gate) return gate;
  if (!me && offline && !OPEN_PAGES.test(path)) return <LoadError message={OFFLINE} onRetry={reload} />;
  let m;
  if (path === "/privacy") return <LegalPage kind="privacy" />;
  if (path === "/terms") return <LegalPage kind="terms" />;
  if (path === "/login/continue") return <ContinuePage />;
  if (path === "/login") return <LoginPage />;
  if (path === "/account/profile") return <ProfilePage edit />;
  if (path === "/orders") return <MyOrdersPage />;
  if (path === "/account") return <AccountPage />;
  if (path === "/account/payments") return <PaymentsPage />;
  if (path === "/account/delete") return <DeleteAccountPage />;
  if (path === "/account/summary") return <AccountSummaryPage />;
  if (path === "/account/history") return <AccountHistoryPage />;
  if (path === "/account/favorites") return <AccountFavoritesPage />;
  if (path === "/account/addresses") return <AccountAddressesPage />;
  if (path === "/account/codes") return <AccountCodesPage />;
  if (path === "/account/reviews") return <AccountReviewsPage />;
  if (path === "/account/diet") return <AccountDietPage />;
  if (path === "/account/invite") return <AccountInvitePage />;
  if (path === "/account/settings") return <AccountSettingsPage />;
  if (path === "/account/notify") return <AccountNotifyPage />;
  if (path === "/account/linked") return <AccountLinkedPage />;
  if (path === "/account/blocked") return <AccountBlockedPage />;
  if (path === "/notifications") return <NotificationsPage />;
  if (path === "/chats") return <ChatsPage />;
  if (path === "/chat/team") return <TeamChatPage />;
  if ((m = match("/chat/:id", path))) return <ChatRoomPage orderId={m.id} />;
  if (path === "/report") return <ReportPage />;
  if (path === "/report/app") return <ReportPage app />;
  if (path === "/search") return <SearchPage />;
  if ((m = match("/g/:id", path))) return <GroupPage key={m.id} id={m.id} />;
  if (path === "/spin") return <SpinPage />;
  if ((m = match("/s/:id/checkout", path))) return <CheckoutPage shopId={m.id} />;
  if ((m = match("/s/:id/ask", path))) return <AskPage shopId={m.id} />;
  if ((m = match("/s/:id/promos", path))) return <PromosPage shopId={m.id} />;
  if ((m = match("/s/:id/info", path))) return <ShopInfoPage shopId={m.id} />;
  if ((m = match("/s/:id", path))) return <ShopPage shopId={m.id} />;
  if ((m = match("/o/:id/cancel", path))) return <CancelPage orderId={m.id} />;
  if ((m = match("/o/:id/problem", path))) return <ProblemPage orderId={m.id} />;
  if ((m = match("/o/:id/receipt", path))) return <ReceiptPage orderId={m.id} />;
  if ((m = match("/o/:id", path))) return <OrderPage orderId={m.id} />;
  if (path === "/shop" || path.startsWith("/shop/")) return <ShopApp path={path} />;
  if (path === "/admin" || path.startsWith("/admin/")) return <AdminApp path={path} />;
  return <HomePage />;
}

// เปิดหน้าที่เป็นของอีกเว็บ (ลูกค้า/ร้านค้า/แอดมินแยกที่อยู่) → ไปเว็บนั้น
const away = otherSiteUrl(location.pathname + location.search + location.hash);
if (away) location.replace(away);

installTapHaptics();
installSoundUnlock();
installZoomLock();
// เปิดแอปกลับมาหลังสลับไปแอปธนาคาร: พากลับหน้าเดิม (หน้าจ่ายเงินเช็กกับเซิร์ฟเวอร์ก่อน) — src/lib/resume.ts
const restored = away ? Promise.resolve() : restoreSpot().catch(() => {});
// หน้าแรกของลูกค้าที่เคยล็อกอิน: โหลดร้านโปร/สั่งอีกครั้งพร้อม /me (ไม่ต้องรอกันทีละอัน)
if (location.pathname === "/" && !away) prefetchSignedIn(["/favorites", "/orders/again"]);
// เว็บร้าน: โหลดโค้ด ข้อมูลร้าน และบอร์ดออเดอร์พร้อม /me (เดิมรอต่อกันทีละอัน /me → /shop → /shop/orders)
if (/^\/shop(\/|$)/.test(location.pathname) && !away) {
  loadShopApp().catch(() => {});
  prefetchSignedIn(location.pathname === "/shop" ? ["/shop", "/shop/orders"] : ["/shop"]);
}
if (/^\/admin(\/|$)/.test(location.pathname) && !away) loadAdminApp().catch(() => {});
// ภาษาอังกฤษ: รอไฟล์คำแปล (โหลดแยก) ก่อนวาด ไม่ให้เห็นภาษาไทยแวบหนึ่ง · รอเลือกหน้าที่จะพากลับก่อนวาด
Promise.all([i18nReady(), restored]).then(() => {
  startRemembering();
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <SessionProvider>
        <Suspense fallback={<Loading />}>
          <App />
        </Suspense>
      </SessionProvider>
    </StrictMode>
  );
});
// หน้าร้านค้า/แอดมินไม่ต้องโหลดหน้ารองของลูกค้า
if (!location.pathname.startsWith("/shop") && !location.pathname.startsWith("/admin")) addEventListener("load", preloadPages, { once: true });
