/** กลับจากหน้า Google/LINE: เปิดบัญชี แล้วพาไปหน้าเดิม (ยังไม่ยอมรับข้อกำหนด/ไม่มีชื่อเล่น หน้านั้นจะขึ้นให้ทำก่อน) */
import { useEffect, useState } from "react";
import { navigate, Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { setLastLogin } from "@/lib/last-login.ts";
import { t } from "@/lib/i18n.ts";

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
    <div className="phone cust-login">
      <div className="login-center" style={{ gap: 18, padding: "0 32px" }}>
        <img src="/icons/logo-256.png" alt={t("ไอคอนกินแถวนี้")} className="login-logo connecting" width={96} height={96} />
        <span className="spinner" aria-hidden="true" />
        <div className="stack" style={{ gap: 6 }}>
          <strong style={{ fontSize: 18 }}>{t("กำลังเข้าสู่ระบบด้วย {0}", { 0: name })}</strong>
          <span className="muted" style={{ fontSize: 14, lineHeight: 1.6 }} role="status">
            {via === "email" ? t("กำลังเปิดบัญชีของคุณ") : t("กลับมาจากหน้า {0} แล้ว กำลังเปิดบัญชีของคุณ", { 0: name })}
          </span>
        </div>
      </div>
      {slow && (
        <div className="login-actions" style={{ padding: "12px 24px 24px", gap: 8 }}>
          <span className="muted" style={{ fontSize: 13, textAlign: "center" }}>
            {t("ค้างเกิน 10 วินาที?")}
          </span>
          <button className="btn block xl" onClick={() => reload()}>
            {t("ลองใหม่")}
          </button>
          <Link href="/login" className="btn block text-brand">
            {t("กลับหน้าเข้าสู่ระบบ")}
          </Link>
        </div>
      )}
    </div>
  );
}
