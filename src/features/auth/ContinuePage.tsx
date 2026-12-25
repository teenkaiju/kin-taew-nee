/** กลับจากหน้า Google/LINE: เปิดบัญชี แล้วพาไปหน้าเดิม (ยังไม่ยอมรับข้อกำหนด/ไม่มีชื่อเล่น หน้านั้นจะขึ้นให้ทำก่อน) */
import { useEffect, useState } from "react";
import { navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { setLastLogin } from "@/lib/last-login.ts";
import { t } from "@/lib/i18n.ts";
import { AuthButton, AuthStage } from "./kit/AuthKit.tsx";

export default function ContinuePage() {
  const { me, reload } = useSession();
  const params = new URLSearchParams(location.search);
  const rawVia = params.get("via");
  const via = rawVia === "line" ? "line" : rawVia === "email" ? "email" : "google";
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
    // "ยินดีต้อนรับกลับ" แตะเดียวมีเฉพาะ Google/LINE (อีเมลต้องกรอกรหัสผ่านอยู่ดี)
    if (via !== "email") setLastLogin({ nick: me.user.nickname || me.user.name || "", via });
    navigate(next, true);
  }, [me, next, via]);

  const name = via === "line" ? "LINE" : via === "email" ? t("อีเมล") : "Google";
  return (
    <AuthStage brand={next.startsWith("/shop") ? "shop" : "customer"} hero mood="busy" title={t("กำลังเข้าสู่ระบบ")} sub={t("กำลังเปิดบัญชีของคุณ")}>
      <AuthButton busy>{t("กำลังเข้าสู่ระบบด้วย {0}", { 0: name })}</AuthButton>
      <span className="sr-only" role="status">
        {t("กำลังเข้าสู่ระบบด้วย {0}", { 0: name })}
      </span>
      {slow && (
        <>
          <p className="ak-under">{t("ค้างเกิน 10 วินาที?")}</p>
          <div className="ak-duo">
            <AuthButton kind="text" onClick={() => reload()}>
              {t("ลองใหม่")}
            </AuthButton>
            <AuthButton kind="text" onClick={() => navigate(next.startsWith("/shop") ? next : "/login", true)}>
              {t("กลับหน้าเข้าสู่ระบบ")}
            </AuthButton>
          </div>
        </>
      )}
    </AuthStage>
  );
}
