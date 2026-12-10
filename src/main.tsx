import { StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "./styles/index.css";
import { SessionProvider } from "@/app/session.tsx";
import { usePath } from "@/app/router.tsx";
import { Loading } from "@/components/ui.tsx";
import LoginPage from "@/features/customer/pages/LoginPage.tsx";
import AccountPage from "@/features/customer/pages/AccountPage.tsx";
import LegalPage from "@/features/customer/pages/LegalPage.tsx";
import { ErrorBoundary } from "@/components/ErrorBoundary.tsx";
import { useLang } from "@/lib/i18n.ts";
import { registerServiceWorker } from "@/lib/push.ts";
// @ts-ignore
import KinTaewNeeEcosystem from "./KinTaewNeeEcosystem.jsx";

registerServiceWorker();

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
  // เก็บหน้า Login, บัญชีผู้ใช้ และข้อกำหนดเดิมไว้ครบถ้วน
  if (path === "/privacy") return <LegalPage kind="privacy" />;
  if (path === "/terms") return <LegalPage kind="terms" />;
  if (path === "/login") return <LoginPage />;
  if (path === "/account") return <AccountPage />;

  // หน้าแรก (/) แสดงระบบใหม่ กินแถวนี้ ครบทั้ง 4 บทบาท
  return <KinTaewNeeEcosystem />;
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
