/** หน้าเข้าสู่ระบบของลูกค้า: Google / LINE · ดูร้านก่อน · เข้าใช้แบบทดลอง · ยินดีต้อนรับกลับ · บัญชีถูกระงับ */
import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { navigate, Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { LangSwitch } from "@/components/LangSwitch.tsx";
import { Loading } from "@/components/ui.tsx";
import { DemoCard, DevLoginForm, ProviderButton, ProviderButtons, logoutTo, useAuthConfig } from "@/features/auth/LoginOptions.tsx";
import { clearLastLogin, getLastLogin } from "@/lib/last-login.ts";
import { t } from "@/lib/i18n.ts";

/** ข้อความตาม ?error= (cancelled = แจ้งเฉย ๆ สีเทา · ที่เหลือเป็นข้อผิดพลาด) */
const ERRORS: Record<string, [title: string, body: string]> = {
  cancelled: ["ยกเลิกการเข้าสู่ระบบ", "คุณกดยกเลิกที่หน้าเข้าสู่ระบบ ยังไม่ได้เข้าสู่ระบบ ลองใหม่ได้เลย"],
  state: ["หน้านี้หมดเวลา", "เริ่มเข้าสู่ระบบใหม่อีกครั้ง"],
  token: ["เข้าสู่ระบบไม่สำเร็จ", "เชื่อมต่อ Google ไม่สำเร็จ ลองใหม่อีกครั้ง หรือใช้ LINE แทน"],
  userinfo: ["เข้าสู่ระบบไม่สำเร็จ", "เชื่อมต่อ Google ไม่สำเร็จ ลองใหม่อีกครั้ง หรือใช้ LINE แทน"],
  email: ["เข้าสู่ระบบไม่สำเร็จ", "บัญชี Google นี้ยังไม่ยืนยันอีเมล ยืนยันใน Google ก่อน หรือใช้บัญชีอื่น"],
  line_token: ["เข้าสู่ระบบไม่สำเร็จ", "เชื่อมต่อ LINE ไม่สำเร็จ ลองใหม่อีกครั้ง หรือใช้ Google แทน"],
};

export default function LoginPage() {
  const { me } = useSession();
  const cfg = useAuthConfig();
  const params = new URLSearchParams(location.search);
  const next = params.get("next") || "/";
  const errorKey = params.get("error") ?? "";
  const [last, setLast] = useState(getLastLogin);
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    if (me?.user) navigate(next, true);
  }, [me, next]);
  useEffect(() => {
    const on = () => setOnline(navigator.onLine);
    addEventListener("online", on);
    addEventListener("offline", on);
    return () => {
      removeEventListener("online", on);
      removeEventListener("offline", on);
    };
  }, []);

  if (errorKey === "suspended") return <SuspendedView />;
  if (!cfg) return <Loading />;

  const err = ERRORS[errorKey];
  const anyProvider = cfg.google || cfg.line;
  // session หมดอายุ: เข้าต่อได้ในแตะเดียวด้วยช่องทางเดิม
  const welcomeBack = last && !err && cfg[last.via] ? last : null;

  return (
    <div className="phone login-page">
      <div className="phone-body" style={{ gap: 20 }}>
        <div style={{ alignSelf: "flex-end" }}>
          <LangSwitch />
        </div>
        {welcomeBack ? (
          <div className="login-hero">
            <h1>{t("ยินดีต้อนรับกลับ")}</h1>
            <p className="muted">{t("ไม่ได้ใช้งานนานจึงออกจากระบบให้ เข้าต่อได้ในแตะเดียว")}</p>
            <div className="card stack" style={{ gap: 2, alignItems: "center", width: "100%" }}>
              <strong>{welcomeBack.nick}</strong>
              <span className="small muted">{t("ครั้งก่อนเข้าด้วย {0}", { 0: welcomeBack.via === "google" ? "Google" : "LINE" })}</span>
            </div>
          </div>
        ) : (
          <div className="login-hero">
            <img src="/icons/logo-256.png" alt="" width={72} height={72} style={{ borderRadius: 20 }} />
            <h1 className="brand-word">{t("กินแถวนี้")}</h1>
            <p className="muted">
              {t("สั่งอาหารร้านหลัง มจพ")}
              <br />
              {t("รับเอง ให้ร้านส่ง หรือกินที่ร้าน")}
            </p>
          </div>
        )}

        {!online && (
          <div className="error" role="alert">
            {t("ไม่มีอินเทอร์เน็ต ต่อเน็ตแล้วกดลองใหม่")}
          </div>
        )}
        {err && (
          <div className={errorKey === "cancelled" ? "notice grey" : "error"} role={errorKey === "cancelled" ? "status" : "alert"}>
            <strong>{t(err[0])}</strong>
            <br />
            {t(err[1])}
          </div>
        )}

        <div className="stack">
          {welcomeBack ? (
            <>
              <ProviderButton via={welcomeBack.via} next={next} />
              <button
                className="btn block"
                onClick={() => {
                  clearLastLogin();
                  setLast(null);
                }}
              >
                {t("ใช้บัญชีอื่น")}
              </button>
            </>
          ) : (
            <>
              <ProviderButtons cfg={cfg} next={next} />
              <button className="btn block" onClick={() => navigate("/")}>
                {t("ดูร้านก่อน ยังไม่ต้องเข้าสู่ระบบ")}
              </button>
            </>
          )}
        </div>

        {cfg.demo && !welcomeBack && <DemoCard primary={!anyProvider} />}
        {!anyProvider && !cfg.demo && !cfg.dev && <p className="muted small">{t("ยังไม่ได้ตั้งค่าการเข้าสู่ระบบ")}</p>}

        <p className="small muted" style={{ textAlign: "center", margin: 0 }}>
          {t("ครั้งแรกที่เข้าใช้ จะให้อ่านและกดยอมรับ")} <Link href="/terms">{t("ข้อกำหนดการใช้งาน")}</Link> {t("และ")}{" "}
          <Link href="/privacy">{t("นโยบายความเป็นส่วนตัว")}</Link>
        </p>
        <Link href="/shop" className="small" style={{ textAlign: "center", padding: 10 }}>
          {t("เป็นเจ้าของร้านหรือพนักงานร้าน? เข้าที่นี่")}
        </Link>
        <DevLoginForm cfg={cfg} />
      </div>
    </div>
  );
}

/** บัญชีถูกระงับ: อีเมลและเหตุผลจากผู้ดูแล (เซิร์ฟเวอร์ให้อ่านได้ 10 นาทีหลังพยายามเข้า) */
function SuspendedView() {
  const { reload } = useSession();
  const [info, setInfo] = useState<{ email: string | null; reason: string | null } | null>(null);
  useEffect(() => {
    api<{ email: string | null; reason: string | null }>("/auth/suspended")
      .then(setInfo)
      .catch(() => setInfo({ email: null, reason: null }));
  }, []);
  return (
    <div className="phone login-page">
      <div className="phone-body" style={{ gap: 16, justifyContent: "center" }}>
        <div className="login-hero">
          <span className="state-icon bad" aria-hidden="true">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="9" />
              <path d="M5.6 5.6l12.8 12.8" />
            </svg>
          </span>
          <h1>{t("บัญชีถูกระงับ")}</h1>
          <p className="muted">{t("ตอนนี้ยังสั่งอาหารด้วยบัญชีนี้ไม่ได้")}</p>
        </div>
        <div className="card stack" style={{ gap: 6 }}>
          <span>{info?.email ? t("ผู้ดูแลระงับบัญชี {0} ไว้ชั่วคราว", { 0: info.email }) : t("ผู้ดูแลระงับบัญชีนี้ไว้ชั่วคราว")}</span>
          {info?.reason && (
            <div className="notice">
              <strong>{t("เหตุผลจากผู้ดูแล")}</strong>
              <br />
              {info.reason}
            </div>
          )}
        </div>
        <button className="btn block" onClick={() => logoutTo(reload, "/login")}>
          {t("ออกจากระบบ")}
        </button>
        <button className="btn block" onClick={() => navigate("/")}>
          {t("ดูร้านโดยไม่เข้าสู่ระบบ")}
        </button>
      </div>
    </div>
  );
}
