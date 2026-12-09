import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { SessionProvider } from "./lib/session.tsx";
import { match, usePath } from "./lib/router.tsx";
import { Loading } from "./lib/ui.tsx";
import Login from "./customer/Login.tsx";
import Home from "./customer/Home.tsx";
import ShopPage from "./customer/ShopPage.tsx";
import Checkout from "./customer/Checkout.tsx";
import OrderPage from "./customer/OrderPage.tsx";
import MyOrders from "./customer/MyOrders.tsx";
import Account from "./customer/Account.tsx";

const ShopApp = lazy(() => import("./shop/ShopApp.tsx"));
const AdminApp = lazy(() => import("./admin/AdminApp.tsx"));

function App() {
  const path = usePath();
  let m;
  if (path === "/login") return <Login />;
  if (path === "/orders") return <MyOrders />;
  if (path === "/account") return <Account />;
  if ((m = match("/s/:id/checkout", path))) return <Checkout shopId={m.id} />;
  if ((m = match("/s/:id", path))) return <ShopPage shopId={m.id} />;
  if ((m = match("/o/:id", path))) return <OrderPage orderId={m.id} />;
  if (path === "/shop" || path.startsWith("/shop/")) return <ShopApp path={path} />;
  if (path === "/admin" || path.startsWith("/admin/")) return <AdminApp path={path} />;
  return <Home />;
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
