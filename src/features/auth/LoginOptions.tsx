/** ปุ่มเข้าสู่ระบบที่ใช้ร่วมกันทุกหน้า: Google / LINE / อีเมล+รหัสผ่าน · เข้าใช้แบบทดลอง · รหัสทดสอบ (ช่วงที่ยังไม่ได้ตั้งค่า Google) */
import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api.ts";
import { navigate, otherSiteUrl } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { clearLastLogin } from "@/lib/last-login.ts";
import { t } from "@/lib/i18n.ts";
import { PASSWORD_MIN, passwordProblem } from "@shared/email-auth.ts";

export type AuthConfig = { google: boolean; line?: boolean; email?: boolean; dev: boolean; dev_code?: boolean; demo?: boolean };

let cached: AuthConfig | null = null;
/** ค่าตั้งการเข้าสู่ระบบจากเซิร์ฟเวอร์ (เปิด Google/LINE/ทดลอง ไว้ไหม) */
export function useAuthConfig(): AuthConfig | null {
  const [cfg, setCfg] = useState<AuthConfig | null>(cached);
  useEffect(() => {
    if (cached) return;
    api<AuthConfig>("/auth/config")
      .then((c) => setCfg((cached = c)))
      .catch(() => setCfg({ google: false, dev: false }));
  }, []);
  return cfg;
}

const GOOGLE_ICON = (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.7z" />
    <path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9h-4v3.1A12 12 0 0 0 12 24z" />
    <path fill="#FBBC05" d="M5.4 14.4a7.2 7.2 0 0 1 0-4.7V6.6h-4a12 12 0 0 0 0 10.8l4-3z" />
    <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.4 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8z" />
  </svg>
);

/** ไปหน้า Google/LINE (ปุ่มเปลี่ยนเป็น "กำลังไป..." ระหว่างรอหน้าโหลด) */
export function ProviderButton({ via, next, label }: { via: "google" | "line"; next: string; label?: string }) {
  const [going, setGoing] = useState(false);
  const href = `/api/auth/${via}?next=${encodeURIComponent(next)}`;
  const name = via === "google" ? "Google" : "LINE";
  return (
    <a
      className={`btn block login-btn ${via}`}
      href={href}
      aria-busy={going}
      onClick={() => {
        if (!navigator.onLine) return;
        setGoing(true);
      }}
    >
      {via === "google" ? (
        GOOGLE_ICON
      ) : (
        <span className="line-mark" aria-hidden="true">
          LINE
        </span>
      )}
      {going ? t("กำลังไปที่ {0}…", { 0: name }) : (label ?? t("ดำเนินการต่อด้วย {0}", { 0: name }))}
    </a>
  );
}

export function ProviderButtons({ cfg, next }: { cfg: AuthConfig; next: string }) {
  return (
    <>
      {cfg.google && <ProviderButton via="google" next={next} />}
      {cfg.line && <ProviderButton via="line" next={next} />}
      {cfg.email && <EmailAuth next={next} startOpen={!cfg.google && !cfg.line} />}
    </>
  );
}

type DemoAs = "customer" | "shop" | "admin";

/** เข้าใช้แบบทดลอง: ลูกค้าทดลอง เจ้าของร้านทดลอง หรือแอดมินทดลอง (บัญชีร่วม แยกจากร้านและออเดอร์จริง) */
export function useDemoLogin() {
  const { reload } = useSession();
  const [busy, setBusy] = useState<DemoAs | "form" | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function go(as: DemoAs, next?: string, creds?: { email: string; password: string }) {
    setBusy(creds ? "form" : as);
    setError(null);
    try {
      const r = await api<{ go?: string }>("/auth/demo", { method: "POST", json: creds ? { as, ...creds } : { as } });
      clearLastLogin();
      const to = r?.go ?? next ?? (as === "shop" ? "/shop" : as === "admin" ? "/admin" : "/");
      // บัญชีทดลองอยู่อีกเว็บ (คุกกี้แยกตามเว็บ) → ไปเว็บนั้นแล้วเข้าบัญชีทดลองเดิมให้อัตโนมัติ
      const away = otherSiteUrl(to);
      if (away) return location.assign(`${away}#demo=${as}:${encodeURIComponent(creds?.email.trim() ?? "")}`);
      await reload();
      navigate(to, true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }
  return { go, busy, error };
}

/**
 * มาจากอีกเว็บพร้อม #demo=บทบาท:อีเมล (หลังกดเข้าแบบทดลองที่เว็บโน้น) → เข้าบัญชีทดลองเดิมที่เว็บนี้
 * ไม่ทับคนที่เข้าบัญชีจริงอยู่แล้ว · รหัส 1234 เป็นรหัสทดลองที่เปิดเผยอยู่แล้ว (ปิดด้วย DEMO_LOGIN=false)
 */
export function DemoHandoff() {
  const { me, reload } = useSession();
  useEffect(() => {
    const m = /^#demo=(customer|shop|admin):(.*)$/.exec(location.hash);
    if (!m || !me) return;
    history.replaceState(history.state, "", location.pathname + location.search);
    if (me.user && !me.user.is_demo) return;
    const email = decodeURIComponent(m[2]);
    api("/auth/demo", { method: "POST", json: email ? { as: m[1], email, password: "1234" } : { as: m[1] } })
      .then(() => (clearLastLogin(), reload()))
      .catch(() => {});
  }, [me, reload]);
  return null;
}

export function DemoCard({ focus = "customer", next }: { primary: boolean; focus?: "customer" | "shop"; next?: string }) {
  const demo = useDemoLogin();
  const order: ("customer" | "shop")[] = focus === "shop" ? ["shop", "customer"] : ["customer", "shop"];
  return (
    <section className="card stack demo-card" aria-labelledby="demo-title" style={{ gap: 10 }}>
      <div className="stack" style={{ gap: 2 }}>
        <strong id="demo-title">{t("เข้าใช้แบบทดลอง")}</strong>
        <span className="small muted">{t("ไม่ต้องเข้าสู่ระบบ ใช้บัญชีตัวอย่างร่วมกัน ออเดอร์ในโหมดนี้ไม่ใช่ของจริง และไม่ปนกับร้านจริง")}</span>
      </div>
      <TestLoginForm as={focus} next={focus === "customer" ? next : undefined} />
      <span className="small muted">{t("หรือกดเข้าได้เลย")}</span>
      <ErrorBox message={demo.error} />
      {order.map((as) => (
        <button key={as} className="btn block" disabled={!!demo.busy} onClick={() => demo.go(as, as === "customer" ? next : undefined)}>
          {demo.busy === as ? t("กำลังเข้า…") : as === "customer" ? t("ลองเป็นลูกค้า สั่งจากร้านทดลอง") : t("ลองเป็นร้านค้า รับออเดอร์ทดลอง")}
        </button>
      ))}
    </section>
  );
}

/** ช่วงทดสอบ: อีเมล 1234 รหัสผ่าน 1234 เข้าบัญชีทดลองของหน้านั้น (ปิดพร้อมโหมดทดลอง DEMO_LOGIN=false) */
export function TestLoginForm({ as, next }: { as: DemoAs; next?: string }) {
  const demo = useDemoLogin();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  function submit(e: FormEvent) {
    e.preventDefault();
    demo.go(as, next, { email, password });
  }
  return (
    <form className="stack test-login" onSubmit={submit} style={{ gap: 8 }}>
      <ErrorBox message={demo.error} />
      <label className="field">
        {t("อีเมล")}
        <input className="input" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
      </label>
      <label className="field">
        {t("รหัสผ่าน")}
        <input className="input" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" />
      </label>
      <span className="small muted">{as === "shop" ? t("ช่วงทดสอบ: อีเมล 1234 หรือ shop1–shop5 รหัสผ่าน 1234") : t("ช่วงทดสอบ: อีเมล 1234 รหัสผ่าน 1234")}</span>
      <button className="btn primary block" disabled={!!demo.busy}>
        {demo.busy ? t("กำลังเข้า…") : t("เข้าสู่ระบบ")}
      </button>
    </form>
  );
}

/** เข้าด้วยรหัสทดสอบ (เปิดอยู่ช่วงที่ยังไม่ได้ตั้งค่า Google · ปิดด้วย DEV_LOGIN=false) */
export function DevLoginForm({ cfg, open = false }: { cfg: AuthConfig; open?: boolean }) {
  const { reload } = useSession();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!cfg.dev) return null;
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/auth/dev", { method: "POST", json: { email, name, code } });
      await reload();
    } catch (err: any) {
      if (err.data?.suspended) navigate("/login?error=suspended", true);
      else setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="dev-login" open={open}>
      <summary>{t("มีรหัสทดสอบจากทีมงาน?")}</summary>
      <form className="stack" onSubmit={submit} style={{ marginTop: 10 }}>
        <ErrorBox message={error} />
        <label className="field">
          {t("อีเมล")}
          <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </label>
        <label className="field">
          {t("ชื่อที่แสดง")}
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </label>
        {cfg.dev_code && (
          <label className="field">
            {t("รหัสทดสอบ")}
            <input className="input" required value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" />
          </label>
        )}
        <button className="btn block" disabled={busy}>
          {busy ? t("กำลังเข้าสู่ระบบ…") : t("เข้าสู่ระบบด้วยรหัสทดสอบ")}
        </button>
      </form>
    </details>
  );
}

/** ออกจากระบบ แล้วไปหน้าที่กำหนด (ล้าง "ยินดีต้อนรับกลับ" ด้วย เพราะตั้งใจออกเอง) */
export async function logoutTo(reload: () => Promise<void>, to: string) {
  await api("/auth/logout", { method: "POST" }).catch(() => {});
  clearLastLogin();
  await reload();
  navigate(to, true);
}

/** ข้อความผิดจากเซิร์ฟเวอร์ตามรหัส (แปลได้ ไม่ผูกกับประโยคฝั่งเซิร์ฟเวอร์) */
function emailError(err: any): string {
  const code = err?.data?.code as string | undefined;
  const wait = Number(err?.data?.resend_in) || 0;
  switch (code) {
    case "bad_email":
      return t("อีเมลไม่ถูกต้อง");
    case "weak_password":
      return t("รหัสผ่านต้องยาว {0} ตัวขึ้นไป และมีทั้งตัวอักษรและตัวเลข", { 0: PASSWORD_MIN });
    case "exists":
      return t("อีเมลนี้สมัครไว้แล้ว เข้าสู่ระบบ หรือกดลืมรหัสผ่าน");
    case "wrong_password":
      return t("อีเมลหรือรหัสผ่านไม่ถูกต้อง");
    case "locked":
      return t("ใส่รหัสผ่านผิดหลายครั้ง รอ 15 นาที หรือกดลืมรหัสผ่าน");
    case "bad_code":
      return t("กรอกรหัส 6 หลักจากอีเมล");
    case "wrong_code":
      return t("รหัสไม่ถูกต้อง ลองอีกครั้ง");
    case "code_expired":
    case "code_locked":
      return t("รหัสใช้ไม่ได้แล้ว กดขอรหัสใหม่");
    case "too_soon":
      return t("ขอรหัสใหม่ได้อีกครั้งใน {0} วินาที", { 0: wait });
    case "too_many":
      return t("ขอรหัสบ่อยเกินไป ลองใหม่ในอีก 1 ชั่วโมง");
    case "send_failed":
      return t("ส่งอีเมลไม่สำเร็จ ลองใหม่อีกครั้ง หรือเข้าด้วย Google");
    case "not_configured":
      return t("ยังไม่ได้เปิดการสมัครด้วยอีเมล ใช้ Google ไปก่อน");
    case "suspended":
      return t("บัญชีนี้ถูกระงับ");
    default:
      return err?.message ?? t("เกิดข้อผิดพลาด");
  }
}

type EmailStep = "login" | "signup" | "verify" | "forgot" | "reset";

/**
 * สมัคร / เข้าสู่ระบบด้วยอีเมล + รหัสผ่าน (ลูกค้าและร้านค้า · ไม่มีในเว็บแอดมิน)
 * สมัคร: อีเมล รหัสผ่าน ชื่อ → รหัส 6 หลักทางอีเมล → เข้าสู่ระบบ · ลืมรหัสผ่าน: รหัสทางอีเมล → ตั้งรหัสใหม่
 */
export function EmailAuth({ next, startOpen = false }: { next: string; startOpen?: boolean }) {
  const { reload } = useSession();
  const [open, setOpen] = useState(startOpen);
  const [step, setStep] = useState<EmailStep>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  if (!open)
    return (
      <button type="button" className="btn block login-btn email" onClick={() => setOpen(true)}>
        <span aria-hidden="true">✉</span>
        {t("ใช้อีเมลและรหัสผ่าน")}
      </button>
    );

  const go = (s: EmailStep) => {
    setStep(s);
    setError(null);
    setNotice(null);
    setCode("");
  };

  async function loggedIn() {
    clearLastLogin();
    await reload();
    navigate(`/login/continue?via=email&next=${encodeURIComponent(next)}`, true);
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err: any) {
      if (err?.data?.suspended) return navigate("/login?error=suspended", true);
      if (err?.data?.code === "too_soon") setWait(Number(err.data.resend_in) || 60);
      setError(emailError(err));
    } finally {
      setBusy(false);
    }
  }

  const weak = (p: string) => (passwordProblem(p) ? t("รหัสผ่านต้องยาว {0} ตัวขึ้นไป และมีทั้งตัวอักษรและตัวเลข", { 0: PASSWORD_MIN }) : null);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (step === "login")
      return run(async () => {
        await api("/auth/email/login", { method: "POST", json: { email, password } });
        await loggedIn();
      });
    if (step === "signup") {
      const w = weak(password);
      if (w) return setError(w);
      return run(async () => {
        const r = await api<{ resend_in: number }>("/auth/email/signup", { method: "POST", json: { email, password, name } });
        setWait(r.resend_in);
        go("verify");
        setNotice(t("ส่งรหัส 6 หลักไปที่ {0} แล้ว (ดูในกล่องจดหมายขยะด้วย)", { 0: email.trim() }));
      });
    }
    if (step === "verify")
      return run(async () => {
        await api("/auth/email/verify", { method: "POST", json: { email, code } });
        await loggedIn();
      });
    if (step === "forgot")
      return run(async () => {
        const r = await api<{ resend_in: number }>("/auth/email/reset", { method: "POST", json: { email } });
        setWait(r.resend_in);
        go("reset");
        setPassword("");
        setNotice(t("ถ้า {0} มีบัญชีอยู่ เราส่งรหัส 6 หลักไปให้แล้ว", { 0: email.trim() }));
      });
    const w = weak(password);
    if (w) return setError(w);
    return run(async () => {
      await api("/auth/email/reset/confirm", { method: "POST", json: { email, code, password } });
      await loggedIn();
    });
  }

  function resend() {
    run(async () => {
      const r =
        step === "verify"
          ? await api<{ resend_in: number }>("/auth/email/signup", { method: "POST", json: { email, password, name } })
          : await api<{ resend_in: number }>("/auth/email/reset", { method: "POST", json: { email } });
      setWait(r.resend_in);
      setNotice(t("ส่งรหัสใหม่แล้ว"));
    });
  }

  const title: Record<EmailStep, string> = {
    login: t("เข้าสู่ระบบด้วยอีเมล"),
    signup: t("สมัครสมาชิกด้วยอีเมล"),
    verify: t("ยืนยันอีเมล"),
    forgot: t("ลืมรหัสผ่าน"),
    reset: t("ตั้งรหัสผ่านใหม่"),
  };
  const button: Record<EmailStep, [string, string]> = {
    login: [t("เข้าสู่ระบบ"), t("กำลังเข้าสู่ระบบ…")],
    signup: [t("สมัครและรับรหัสทางอีเมล"), t("กำลังส่งรหัส…")],
    verify: [t("ยืนยันและเข้าสู่ระบบ"), t("กำลังตรวจรหัส…")],
    forgot: [t("ส่งรหัสไปที่อีเมล"), t("กำลังส่งรหัส…")],
    reset: [t("ตั้งรหัสผ่านใหม่และเข้าสู่ระบบ"), t("กำลังบันทึก…")],
  };
  const codeStep = step === "verify" || step === "reset";

  return (
    <form className="stack email-auth" onSubmit={submit} noValidate>
      <strong style={{ fontSize: 16 }}>{title[step]}</strong>
      {notice && (
        <span className="muted" role="status" style={{ fontSize: 14, lineHeight: 1.5 }}>
          {notice}
        </span>
      )}
      <ErrorBox message={error} />
      {!codeStep && (
        <label className="field">
          {t("อีเมล")}
          <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" />
        </label>
      )}
      {step === "signup" && (
        <label className="field">
          {t("ชื่อที่แสดง (ไม่บังคับ)")}
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} />
        </label>
      )}
      {codeStep && (
        <label className="field">
          {t("รหัส 6 หลักจากอีเมล")}
          <input
            className="input"
            required
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]{6}"
          />
        </label>
      )}
      {(step === "login" || step === "signup" || step === "reset") && (
        <label className="field">
          {step === "reset" ? t("รหัสผ่านใหม่") : t("รหัสผ่าน")}
          <input
            className="input"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={step === "login" ? "current-password" : "new-password"}
          />
          {step !== "login" && (
            <span className="muted" style={{ fontSize: 13 }}>
              {t("อย่างน้อย {0} ตัว มีทั้งตัวอักษรและตัวเลข", { 0: PASSWORD_MIN })}
            </span>
          )}
        </label>
      )}
      <button className="btn block primary" disabled={busy}>
        {busy ? button[step][1] : button[step][0]}
      </button>
      {codeStep && (
        <button type="button" className="btn block text-brand" disabled={busy || wait > 0} onClick={resend}>
          {wait > 0 ? t("ขอรหัสใหม่ได้ใน {0} วินาที", { 0: wait }) : t("ขอรหัสใหม่")}
        </button>
      )}
      <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 8, fontSize: 14 }}>
        {step === "login" ? (
          <>
            <button type="button" className="link-btn" onClick={() => go("signup")}>
              {t("ยังไม่มีบัญชี? สมัครสมาชิก")}
            </button>
            <button type="button" className="link-btn" onClick={() => go("forgot")}>
              {t("ลืมรหัสผ่าน")}
            </button>
          </>
        ) : (
          <button type="button" className="link-btn" onClick={() => go("login")}>
            {t("มีบัญชีแล้ว? เข้าสู่ระบบ")}
          </button>
        )}
      </div>
      {step === "login" && (
        <span className="muted" style={{ fontSize: 13, lineHeight: 1.5 }}>
          {t("เคยเข้าด้วย Google? ใช้ปุ่ม Google ได้เลย หรือกดลืมรหัสผ่านเพื่อตั้งรหัสผ่านให้บัญชีเดิม")}
        </span>
      )}
    </form>
  );
}
