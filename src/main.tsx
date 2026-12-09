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
import OrderPage from "@/features/customer/pages/OrderPage.tsx";
import MyOrdersPage from "@/features/customer/pages/MyOrdersPage.tsx";
import AccountPage from "@/features/customer/pages/AccountPage.tsx";

const ShopApp = lazy(() => import("@/features/shop/ShopApp.tsx"));
const AdminApp = lazy(() => import("@/features/admin/AdminApp.tsx"));

function App() {
  const path = usePath();
  let m;
  if (path === "/login") return <LoginPage />;
  if (path === "/orders") return <MyOrdersPage />;
  if (path === "/account") return <AccountPage />;
  if ((m = match("/s/:id/checkout", path))) return <CheckoutPage shopId={m.id} />;
  if ((m = match("/s/:id", path))) return <ShopPage shopId={m.id} />;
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
