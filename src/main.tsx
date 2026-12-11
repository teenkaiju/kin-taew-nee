import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import "./styles/index.css";
import { SessionProvider } from "@/app/session.tsx";
import { match, usePath } from "@/app/router.tsx";
import { Loading } from "@/components/ui.tsx";
import LoginPage from "@/features/customer/pages/LoginPage.tsx";
import HomePage from "@/features/customer/pages/HomePage.tsx";
import ShopPage from "@/features/customer/pages/ShopPage.tsx";
import CheckoutPage from "@/features/customer/pages/CheckoutPage.tsx";
import PromosPage from "@/features/customer/pages/PromosPage.tsx";
import OrderPage from "@/features/customer/pages/OrderPage.tsx";
import CancelPage from "@/features/customer/pages/CancelPage.tsx";
import NotificationsPage from "@/features/customer/pages/NotificationsPage.tsx";
import MyOrdersPage from "@/features/customer/pages/MyOrdersPage.tsx";
import AccountPage from "@/features/customer/pages/AccountPage.tsx";
import LegalPage from "@/features/customer/pages/LegalPage.tsx";
import { ErrorBoundary } from "@/components/ErrorBoundary.tsx";
import { useLang } from "@/lib/i18n.ts";
import { registerServiceWorker } from "@/lib/push.ts";

registerServiceWorker();

const ShopApp = lazy(() => import("@/features/shop/ShopApp.tsx"));
const AdminApp = lazy(() => import("@/features/admin/AdminApp.tsx"));

function App() {
  const path = usePath();
  useLang(); // เปลี่ยนภาษา = วาดใหม่ทั้งแอป (state ในหน้ายังอยู่)
  return (
    <ErrorBoundary>
      <Routes path={path} />
    </ErrorBoundary>
  );
}

function Routes({ path }: { path: string }) {
  let m;
  if (path === "/privacy") return <LegalPage kind="privacy" />;
  if (path === "/terms") return <LegalPage kind="terms" />;
  if (path === "/login") return <LoginPage />;
  if (path === "/orders") return <MyOrdersPage />;
  if (path === "/account") return <AccountPage />;
  if (path === "/notifications") return <NotificationsPage />;
  if ((m = match("/s/:id/checkout", path))) return <CheckoutPage shopId={m.id} />;
  if ((m = match("/s/:id/promos", path))) return <PromosPage shopId={m.id} />;
  if ((m = match("/s/:id", path))) return <ShopPage shopId={m.id} />;
  if ((m = match("/o/:id/cancel", path))) return <CancelPage orderId={m.id} />;
  if ((m = match("/o/:id", path))) return <OrderPage orderId={m.id} />;
  if (path === "/shop" || path.startsWith("/shop/")) return <ShopApp path={path} />;
  if (path === "/admin" || path.startsWith("/admin/")) return <AdminApp path={path} />;
  return <HomePage />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SessionProvider>
      <Suspense fallback={<Loading />}>
        <App />
      </Suspense>
    </SessionProvider>
  </StrictMode>
);
