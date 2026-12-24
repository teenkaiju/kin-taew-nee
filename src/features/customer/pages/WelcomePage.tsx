/** หน้าต้อนรับครั้งแรก (ยังไม่ล็อกอิน และยังไม่เคยเห็นหน้านี้) = หน้าเข้าสู่ระบบพร้อมแอนิเมชันเปิดแอป */
import { lazy } from "react";

const LoginPage = lazy(() => import("./LoginPage.tsx"));
const SEEN = "ktn.welcome";

/** เคยเห็นหน้าต้อนรับแล้วหรือยัง */
export function welcomeSeen(): boolean {
  try {
    return localStorage.getItem(SEEN) === "1";
  } catch {
    return true;
  }
}

function markSeen() {
  try {
    localStorage.setItem(SEEN, "1");
  } catch {}
}

export default function WelcomePage({ onDone }: { onDone: () => void }) {
  return (
    <LoginPage
      onBrowse={() => {
        markSeen();
        onDone();
      }}
    />
  );
}
