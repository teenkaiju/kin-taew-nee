/** หน้าเข้าสู่ระบบของลูกค้า: Google / LINE / อีเมล · ดูร้านก่อน · บัญชีทดลอง · ยินดีต้อนรับกลับ · บัญชีถูกระงับ */
import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { navigate, Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { Loading } from "@/components/ui.tsx";
import { LangSwitch } from "@/components/LangSwitch.tsx";
import { AuthProviders, TryOut, logoutTo, useAuthConfig, useGoing, useLoginProblem, useOpening } from "@/features/auth/LoginOptions.tsx";
import { EmailFlow } from "@/features/auth/EmailFlow.tsx";
import { ShopLogin } from "@/features/auth/ShopEntry.tsx";
import { AuthAlert, AuthButton, AuthNote, AuthStage, Ic } from "@/features/auth/kit/AuthKit.tsx";
import { IC } from "@/features/auth/kit/AuthParts.tsx";
import { clearLastLogin, getLastLogin } from "@/lib/last-login.ts";
import { t } from "@/lib/i18n.ts";
import { useWide } from "@/lib/use-wide.ts";
import { PageHead } from "@/features/customer/components/kit.tsx";
import { siteOfOrigin } from "@shared/sites.ts";

const ADMIN_CONTACT = "teenkaiju21@gmail.com";

/** onBrowse = เปิดเป็นหน้าต้อนรับครั้งแรก (WelcomePage) · กด "ดูร้านก่อน" แล้วไปหน้าแรกเลย */
export default function LoginPage({ onBrowse }: { onBrowse?: () => void }) {
  const { me } = useSession();
  const wide = useWide();
  const cfg = useAuthConfig();
  const params = new URLSearchParams(location.search);
  const want = params.get("next") || "/";
  // กลับจาก Google/LINE แล้วไม่สำเร็จบนเว็บร้านค้า → หน้าเข้าสู่ระบบของร้านค้า
  const shop = siteOfOrigin(location.origin) === "shop" || want.startsWith("/shop");
  const next = shop && !want.startsWith("/shop") ? "/shop" : want;
  const errorKey = params.get("error") ?? "";
  const [last, setLast] = useState(getLastLogin);
  const [email, setEmail] = useState(params.has("email"));
  const [going, setGoing] = useGoing();
  const problem = useLoginProblem(errorKey);
  const opening = useOpening(!!onBrowse);

  useEffect(() => {
    if (me?.user) navigate(next, true);
  }, [me, next]);

  if (errorKey === "suspended") return <SuspendedView />;
  if (!cfg) return <Loading />;
  if (shop) return <ShopLogin next={next} errorKey={errorKey} />;
  if (email && cfg.email) return <EmailFlow brand="customer" next={next} onBack={() => setEmail(false)} />;

  // session หมดอายุ: เข้าต่อได้ในแตะเดียวด้วยช่องทางเดิม
  const back = last && !problem && cfg[last.via] ? last : null;
  const anyProvider = cfg.google || cfg.line;
  const browse = onBrowse ?? (() => navigate("/"));

  return (
    <AuthStage
      brand="customer"
      hero
      mood={going ? "busy" : problem ? (problem.calm ? "still" : "error") : opening ? "open" : "idle"}
      title={back ? t("สวัสดี {0}", { 0: back.nick || t("ผู้ใช้") }) : t("กินแถวนี้")}
      sub={back ? t("ยินดีต้อนรับกลับ เข้าต่อได้ในแตะเดียว") : t("ข้าวหลังมอ สั่งก่อน ไปถึงได้เลย")}
      corner={<LangSwitch short />}
    >
      {wide && <h2 className="ak-h2">{t("เข้าสู่ระบบ")}</h2>}
      {problem && (problem.calm ? <AuthNote>{problem.text}</AuthNote> : <AuthAlert>{problem.text}</AuthAlert>)}
      {back ? (
        <>
          <AuthProviders cfg={{ google: back.via === "google", line: back.via === "line", dev: false }} next={next} going={going} onGo={setGoing} />
          <AuthButton
            kind="text"
            onClick={() => {
              clearLastLogin();
              setLast(null);
            }}
          >
            {t("ใช้บัญชีอื่น")}
          </AuthButton>
        </>
      ) : (
        <>
          <AuthProviders cfg={cfg} next={next} going={going} onGo={setGoing} again={!!problem} />
          {cfg.email && (wide || !anyProvider) && (
            <div className={going ? "ak-dim" : undefined}>
              <AuthButton kind={anyProvider ? "line" : "main"} icon={<Ic d={IC.mail} />} onClick={() => setEmail(true)}>
                {t("ใช้อีเมล")}
              </AuthButton>
            </div>
          )}
          <div className={`ak-duo${going ? " ak-dim" : ""}`}>
            {cfg.email && !wide && anyProvider && (
              <AuthButton kind="text" onClick={() => setEmail(true)}>
                {t("ใช้อีเมล")}
              </AuthButton>
            )}
            <AuthButton kind="text" onClick={browse}>
              {t("ดูร้านก่อน")}
            </AuthButton>
          </div>
        </>
      )}
      <p className="ak-fine">
        {t("ครั้งแรกจะให้อ่าน")} <Link href="/terms">{t("ข้อตกลง")}</Link> {t("และ")} <Link href="/privacy">{t("ความเป็นส่วนตัว")}</Link> {t("ก่อน")}
        <br />
        <Link href="/shop">{t("เป็นเจ้าของร้านหรือพนักงานร้าน? เข้าที่นี่")}</Link>
      </p>
      {!back && <TryOut cfg={cfg} focus="customer" />}
    </AuthStage>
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
