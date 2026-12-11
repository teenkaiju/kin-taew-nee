/** กลับจากหน้า Google/LINE: เปิดบัญชี แล้วพาไปหน้าเดิม (ยังไม่ยอมรับข้อกำหนด/ไม่มีชื่อเล่น หน้านั้นจะขึ้นให้ทำก่อน) */
import { useEffect, useState } from "react";
import { navigate, Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { setLastLogin } from "@/lib/last-login.ts";
import { t } from "@/lib/i18n.ts";

export default function ContinuePage() {
  const { me, reload } = useSession();
  const params = new URLSearchParams(location.search);
  const via = params.get("via") === "line" ? "line" : "google";
  const rawNext = params.get("next") || "/";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") && !rawNext.startsWith("/login") ? rawNext : "/";
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 10000);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!me) return;
    if (!me.user) {
      navigate("/login?error=state", true);
      return;
    }
    setLastLogin({ nick: me.user.nickname || me.user.name || "", via });
    navigate(next, true);
  }, [me, next, via]);

  return (
    <div className="phone login-page">
      <div className="phone-body" style={{ justifyContent: "center", gap: 12, textAlign: "center" }}>
        <span className="spinner" aria-hidden="true" />
        <h1 style={{ fontSize: 22 }}>{t("กำลังเข้าสู่ระบบด้วย {0}", { 0: via === "line" ? "LINE" : "Google" })}</h1>
        <p className="muted" style={{ margin: 0 }} role="status">
          {t("กลับมาจากหน้า {0} แล้ว กำลังเปิดบัญชีของคุณ", { 0: via === "line" ? "LINE" : "Google" })}
        </p>
        {slow && (
          <p className="small">
            {t("ค้างเกิน 10 วินาที?")}{" "}
            <button className="link-btn" onClick={() => reload()}>
              {t("ลองใหม่")}
            </button>{" "}
            · <Link href="/login">{t("กลับหน้าเข้าสู่ระบบ")}</Link>
          </p>
        )}
      </div>
    </div>
  );
}
