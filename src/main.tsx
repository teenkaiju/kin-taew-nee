import { StrictMode, Suspense, lazy, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import "./styles/index.css";
import { SessionProvider } from "@/app/session.tsx";
import { match, navKind, otherSiteUrl, usePath } from "@/app/router.tsx";
import { DemoHandoff } from "@/features/auth/LoginOptions.tsx";
import { Toaster } from "@/lib/motion.tsx";
import { SystemBanner } from "@/components/SystemBanner.tsx";
import { Loading } from "@/components/ui.tsx";
import LoginPage from "@/features/customer/pages/LoginPage.tsx";
import HomePage from "@/features/customer/pages/HomePage.tsx";
import ShopPage from "@/features/customer/pages/ShopPage.tsx";
import CheckoutPage from "@/features/customer/pages/CheckoutPage.tsx";
import PromosPage from "@/features/customer/pages/PromosPage.tsx";
import OrderPage from "@/features/customer/pages/OrderPage.tsx";
import CancelPage from "@/features/customer/pages/CancelPage.tsx";
import NotificationsPage from "@/features/customer/pages/NotificationsPage.tsx";
import ReceiptPage from "@/features/customer/pages/ReceiptPage.tsx";
import PaymentsPage from "@/features/customer/pages/PaymentsPage.tsx";
import DeleteAccountPage from "@/features/customer/pages/DeleteAccountPage.tsx";
import MyOrdersPage from "@/features/customer/pages/MyOrdersPage.tsx";
import AccountPage from "@/features/customer/pages/AccountPage.tsx";
import LegalPage from "@/features/customer/pages/LegalPage.tsx";
import SpinPage from "@/features/customer/pages/SpinPage.tsx";
import ChatsPage from "@/features/customer/pages/ChatsPage.tsx";
import { installTapHaptics } from "@/lib/haptics.ts";
import ContinuePage from "@/features/auth/ContinuePage.tsx";
import TermsPage from "@/features/auth/TermsPage.tsx";
import ProfilePage from "@/features/auth/ProfilePage.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBoundary } from "@/components/ErrorBoundary.tsx";
import { useLang } from "@/lib/i18n.ts";
import { registerServiceWorker } from "@/lib/push.ts";

registerServiceWorker();

const ShopApp = lazy(() => import("@/features/shop/ShopApp.tsx"));
const AdminApp = lazy(() => import("@/features/admin/AdminApp.tsx"));

/** แท็บล่างของแอปลูกค้า: สลับกันเองใช้จางอย่างเดียว */
const TABS = ["/", "/spin", "/orders", "/chats", "/account"];

function App() {
  const path = usePath();
  useLang(); // เปลี่ยนภาษา = วาดใหม่ทั้งแอป (state ในหน้ายังอยู่)
  const prev = useRef(path);
  useEffect(() => {
    prev.current = path;
  }, [path]);
  // อนิเมชันเปลี่ยนหน้าเฉพาะแอปลูกค้า (ร้าน/แอดมินเป็นหน้าคอม ไม่เลื่อนทั้งหน้า · หน้าล็อกอินไม่ใส่)
  const customer = !path.startsWith("/shop") && !path.startsWith("/admin") && !path.startsWith("/login") && !prev.current.startsWith("/login");
  const from = prev.current;
  const anim =
    !customer || from === path
      ? ""
      : TABS.includes(path) && TABS.includes(from)
        ? "page-tab"
        : navKind() === "back"
          ? "page-back"
          : navKind() === "push"
            ? "page-push"
            : "page-tab";
  return (
    <ErrorBoundary>
      {!path.startsWith("/admin") && <SystemBanner />}
      {customer ? (
        <div key={path} className={`page cust ${anim}`}>
          <Routes path={path} />
        </div>
      ) : (
        <Routes path={path} />
      )}
      <Toaster />
      <DemoHandoff />
    </ErrorBoundary>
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
  if (path === "/shop" || path.startsWith("/shop/")) return needs.shop_terms ? <TermsPage kind="shop" /> : null;
  if (needs.terms) return <TermsPage kind="customer" mode={needs.terms} />;
  if (needs.profile) return <ProfilePage />;
  return null;
}

function Routes({ path }: { path: string }) {
  const gate = Gate({ path });
  if (gate) return gate;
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
  if (path === "/notifications") return <NotificationsPage />;
  if (path === "/chats") return <ChatsPage />;
  if (path === "/spin") return <SpinPage />;
  if ((m = match("/s/:id/checkout", path))) return <CheckoutPage shopId={m.id} />;
  if ((m = match("/s/:id/promos", path))) return <PromosPage shopId={m.id} />;
  if ((m = match("/s/:id", path))) return <ShopPage shopId={m.id} />;
  if ((m = match("/o/:id/cancel", path))) return <CancelPage orderId={m.id} />;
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
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SessionProvider>
      <Suspense fallback={<Loading />}>
        <App />
      </Suspense>
    </SessionProvider>
  </StrictMode>
);
