/** หน้าเข้าสู่ระบบของลูกค้า: Google / LINE · ดูร้านก่อน · เข้าใช้แบบทดลอง · ยินดีต้อนรับกลับ · บัญชีถูกระงับ */
import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { navigate, Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { Loading } from "@/components/ui.tsx";
import { DemoCard, DevLoginForm, ProviderButton, ProviderButtons, logoutTo, useAuthConfig } from "@/features/auth/LoginOptions.tsx";
import { clearLastLogin, getLastLogin } from "@/lib/last-login.ts";
import { getLang, setLang, t } from "@/lib/i18n.ts";
import { useWide } from "@/lib/use-wide.ts";
import { Pinto } from "@/features/customer/phone/kit.tsx";
import { Icon, PageHead } from "@/features/customer/components/kit.tsx";

const ADMIN_CONTACT = "teenkaiju21@gmail.com";

/** สลับภาษา ไทย/EN มุมขวาบน (ตามดีไซน์หน้าเข้าสู่ระบบ) */
export function LangSeg() {
  const lang = getLang();
  return (
    <div className="welcome-lang">
      <div className="lang-seg" role="group" aria-label={t("ภาษา")}>
        <button aria-pressed={lang === "th"} onClick={() => setLang("th")}>
          ไทย
        </button>
        <button aria-pressed={lang === "en"} onClick={() => setLang("en")}>
          EN
        </button>
      </div>
    </div>
  );
}

/** ข้อความตาม ?error= (cancelled = แจ้งเฉย ๆ สีเทา · ที่เหลือเป็นข้อผิดพลาด) */
const ERRORS: Record<string, [title: string, body: string]> = {
  cancelled: ["ยกเลิกการเข้าสู่ระบบ", "คุณกดยกเลิกที่หน้าเข้าสู่ระบบ ยังไม่ได้เข้าสู่ระบบ ลองใหม่ได้เลย"],
  state: ["หน้านี้หมดเวลา", "เริ่มเข้าสู่ระบบใหม่อีกครั้ง"],
  token: ["เข้าสู่ระบบไม่สำเร็จ", "เชื่อมต่อ Google ไม่สำเร็จ ลองใหม่อีกครั้ง หรือใช้ LINE แทน"],
  userinfo: ["เข้าสู่ระบบไม่สำเร็จ", "เชื่อมต่อ Google ไม่สำเร็จ ลองใหม่อีกครั้ง หรือใช้ LINE แทน"],
  email: ["เข้าสู่ระบบไม่สำเร็จ", "บัญชี Google นี้ยังไม่ยืนยันอีเมล ยืนยันใน Google ก่อน หรือใช้บัญชีอื่น"],
  line_token: ["เข้าสู่ระบบไม่สำเร็จ", "เชื่อมต่อ LINE ไม่สำเร็จ ลองใหม่อีกครั้ง หรือใช้ Google แทน"],
};

/** onBrowse = เปิดเป็นหน้าต้อนรับครั้งแรก (WelcomePage) · กด "ดูร้านก่อน" แล้วไปหน้าแรกเลย */
export default function LoginPage({ onBrowse }: { onBrowse?: () => void }) {
  const { me } = useSession();
  const wide = useWide();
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

  const initial = (welcomeBack?.nick ?? "").trim().slice(0, 1).toUpperCase();
  return (
    <div className="phone login-page cust-login">
      {!welcomeBack && <LangSeg />}
      <div className="login-center">
        {wide ? (
          <img
            src="/icons/logo-256.png"
            alt={t("ไอคอนกินแถวนี้")}
            className={`login-logo${welcomeBack || err ? " sm" : ""}`}
            width={welcomeBack || err ? 80 : 104}
            height={welcomeBack || err ? 80 : 104}
          />
        ) : (
          <Pinto height={welcomeBack || err ? 120 : 220} />
        )}
        {welcomeBack ? (
          <>
            <h1 className="login-title plain">{t("ยินดีต้อนรับกลับ")}</h1>
            <span className="login-lead">{t("ไม่ได้ใช้งานนานจึงออกจากระบบให้ เข้าต่อได้ในแตะเดียว")}</span>
          </>
        ) : (
          <>
            <h1 className={`login-title${err ? " sm" : ""}`}>{t("กินแถวนี้")}</h1>
            {!err && (
              <p className="login-lead">
                {wide ? (
                  <>
                    {t("สั่งอาหารร้านหลัง มจพ")}
                    <br />
                    {t("รับเอง ให้ร้านส่ง หรือกินที่ร้าน")}
                  </>
                ) : (
                  t("ข้าวหลังมอ สั่งก่อน ไปถึงได้เลย")
                )}
              </p>
            )}
          </>
        )}
      </div>

      <div className="login-actions">
        {!online && (
          <div className="kit-note bad" role="alert">
            <Icon name="alert" />
            <span>{t("ไม่มีอินเทอร์เน็ต ต่อเน็ตแล้วกดลองใหม่")}</span>
          </div>
        )}
        {err && (
          <div className={`kit-note ${errorKey === "cancelled" ? "grey-strong" : "bad"}`} role={errorKey === "cancelled" ? "status" : "alert"}>
            <Icon name={errorKey === "cancelled" ? "info" : "alert"} />
            <span className="kit-note-text">
              <strong>{t(err[0])}</strong>
              <span>{t(err[1])}</span>
            </span>
          </div>
        )}
        {welcomeBack ? (
          <>
            <div className="line-card row" style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: "12px 14px" }}>
              <span className="login-avatar" aria-hidden="true">
                {initial}
              </span>
              <span className="stack" style={{ gap: 0, textAlign: "left" }}>
                <strong style={{ fontSize: 15 }}>{welcomeBack.nick}</strong>
                <span className="muted" style={{ fontSize: 13 }}>
                  {t("ครั้งก่อนเข้าด้วย {0}", { 0: welcomeBack.via === "google" ? "Google" : "LINE" })}
                </span>
              </span>
            </div>
            <ProviderButton via={welcomeBack.via} next={next} />
            <button
              className="btn block xl text-brand"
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
            {!err && (
              <button className="btn block xl text-brand" onClick={onBrowse ?? (() => navigate("/"))}>
                {t("ดูร้านก่อน ยังไม่ต้องเข้าสู่ระบบ")}
              </button>
            )}
          </>
        )}

        {cfg.demo && !welcomeBack && <DemoCard primary={!anyProvider} />}
        {!anyProvider && !cfg.demo && !cfg.dev && <p className="muted small">{t("ยังไม่ได้ตั้งค่าการเข้าสู่ระบบ")}</p>}

        {!welcomeBack && (
          <p className="login-fine">
            {t("ครั้งแรกที่เข้าใช้ จะให้อ่านและกดยอมรับ")} <Link href="/terms">{t("ข้อกำหนดการใช้งาน")}</Link> {t("และ")}{" "}
            <Link href="/privacy">{t("นโยบายความเป็นส่วนตัว")}</Link>
          </p>
        )}
        <DevLoginForm cfg={cfg} />
      </div>
      {!welcomeBack && (
        <div className="login-foot">
          <Link href="/shop">{t("เป็นเจ้าของร้านหรือพนักงานร้าน? เข้าที่นี่")}</Link>
        </div>
      )}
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
  const mail = `mailto:${ADMIN_CONTACT}?subject=${encodeURIComponent(t("บัญชีถูกระงับ"))}&body=${encodeURIComponent(info?.email ?? "")}`;
  return (
    <div className="phone cust-login">
      <PageHead href="/login" title={t("บัญชีถูกระงับ")} />
      <div className="phone-body" style={{ gap: 16, padding: "8px 20px 16px" }}>
        <span className="state-icon bad big" aria-hidden="true">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="9" />
            <path d="M5.6 5.6l12.8 12.8" />
          </svg>
        </span>
        <div className="stack" style={{ gap: 6 }}>
          <strong style={{ fontSize: 20 }}>{t("ตอนนี้ยังสั่งอาหารด้วยบัญชีนี้ไม่ได้")}</strong>
          <span style={{ fontSize: 14, color: "var(--ink-2)", lineHeight: 1.6 }}>
            {info?.email ? t("ผู้ดูแลระงับบัญชี {0} ไว้ชั่วคราว", { 0: info.email }) : t("ผู้ดูแลระงับบัญชีนี้ไว้ชั่วคราว")}
          </span>
        </div>
        {info?.reason && (
          <div className="line-card" style={{ gap: 4, padding: 14 }}>
            <span className="muted" style={{ fontSize: 12 }}>
              {t("เหตุผลจากผู้ดูแล")}
            </span>
            <span style={{ fontSize: 15, lineHeight: 1.55 }}>{info.reason}</span>
          </div>
        )}
        <span style={{ fontSize: 14, color: "var(--ink-2)", lineHeight: 1.6 }}>{t("ถ้าคิดว่าเป็นความผิดพลาด ส่งอีเมลหาผู้ดูแลได้ ทุกข้อความมีคนอ่าน")}</span>
      </div>
      <div className="bottom-bar" style={{ padding: "12px 20px 22px" }}>
        <a className="btn primary block xl" href={mail}>
          {t("ส่งอีเมลหาผู้ดูแล")}
        </a>
        <button className="btn block xl text-muted" onClick={() => logoutTo(reload, "/login")}>
          {t("ออกจากระบบ")}
        </button>
        <button className="btn block text-brand" onClick={() => navigate("/")}>
          {t("ดูร้านโดยไม่เข้าสู่ระบบ")}
        </button>
      </div>
    </div>
  );
}
