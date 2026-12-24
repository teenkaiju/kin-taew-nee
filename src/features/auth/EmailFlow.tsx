/** สมัคร / เข้าสู่ระบบด้วยอีเมล + รหัสผ่าน 5 หน้า (ลูกค้าและร้านค้า · ไม่มีในเว็บแอดมิน)
 * สมัคร: อีเมล ชื่อ รหัสผ่าน → รหัส 6 หลักทางอีเมล → เข้าสู่ระบบ · ลืมรหัสผ่าน: รหัสทางอีเมล → ตั้งรหัสใหม่ */
import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api.ts";
import { navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { clearLastLogin } from "@/lib/last-login.ts";
import { t } from "@/lib/i18n.ts";
import { PASSWORD_MIN, passwordProblem } from "@shared/email-auth.ts";
import {
  AuthAlert,
  AuthButton,
  AuthField,
  AuthFoot,
  AuthHead,
  AuthNote,
  AuthStage,
  CodeBoxes,
  Ic,
  PasswordField,
  type AuthBrand,
  type AuthSteps,
} from "./kit/AuthKit.tsx";
import { IC } from "./kit/AuthParts.tsx";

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

type Step = "login" | "signup" | "verify" | "forgot" | "reset";
const BACK: Record<Step, Step | null> = { login: null, signup: "login", verify: "signup", forgot: "login", reset: "forgot" };

export function EmailFlow({ brand, next, onBack }: { brand: AuthBrand; next: string; onBack: () => void }) {
  const { reload } = useSession();
  const [step, setStep] = useState<Step>("login");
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

  const go = (s: Step) => {
    setStep(s);
    setError(null);
    setNotice(null);
    setCode("");
    scrollTo(0, 0);
  };
  const back = () => (BACK[step] ? go(BACK[step]!) : onBack());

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
  const post = <T,>(path: string, json: object) => api<T>(`/auth/email/${path}`, { method: "POST", json });
  const weak = () => (passwordProblem(password) ? t("รหัสผ่านต้องยาว {0} ตัวขึ้นไป และมีทั้งตัวอักษรและตัวเลข", { 0: PASSWORD_MIN }) : null);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if ((step === "signup" || step === "reset") && weak()) return setError(weak());
    run(async () => {
      if (step === "login") {
        await post("login", { email, password });
        return loggedIn();
      }
      if (step === "signup") {
        const r = await post<{ resend_in: number }>("signup", { email, password, name });
        setWait(r.resend_in);
        return go("verify");
      }
      if (step === "verify") {
        await post("verify", { email, code });
        return loggedIn();
      }
      if (step === "forgot") {
        const r = await post<{ resend_in: number }>("reset", { email });
        setWait(r.resend_in);
        setPassword("");
        return go("reset");
      }
      await post("reset/confirm", { email, code, password });
      return loggedIn();
    });
  }
  const resend = () =>
    run(async () => {
      const r = await (step === "verify" ? post<{ resend_in: number }>("signup", { email, password, name }) : post<{ resend_in: number }>("reset", { email }));
      setWait(r.resend_in);
      setNotice(t("ส่งรหัสใหม่แล้ว"));
    });

  const up: AuthSteps["names"] = [t("กรอกอีเมล"), t("ใส่รหัส"), t("ตกลงกัน")];
  const lost: AuthSteps["names"] = [t("กรอกอีเมล"), t("ตั้งรหัสใหม่"), t("เข้าสู่ระบบ")];
  const mail = email.trim();
  const page: Record<Step, { title: string; sub: string; steps?: AuthSteps; button: string; ready: boolean; alt?: [string, Step] }> = {
    login: {
      title: t("เข้าด้วยอีเมล"),
      sub: t("ใช้บัญชีเดียวกันได้ทั้งแอปลูกค้าและร้านค้า"),
      button: t("เข้าสู่ระบบ"),
      ready: !!mail && !!password,
      alt: [t("ยังไม่มีบัญชี? สมัครสมาชิก"), "signup"],
    },
    signup: {
      title: t("สมัครสมาชิก"),
      sub: t("กรอกอีเมล แล้วเราส่งรหัส 6 หลักไปให้"),
      steps: { names: up, now: 1 },
      button: t("รับรหัสทางอีเมล"),
      ready: !!mail && !!password,
      alt: [t("มีบัญชีแล้ว? เข้าสู่ระบบ"), "login"],
    },
    verify: {
      title: t("ใส่รหัส 6 หลัก"),
      sub: t("ส่งไปที่ {0} แล้ว ดูในกล่องจดหมายขยะด้วย", { 0: mail }),
      steps: { names: up, now: 2 },
      button: t("ยืนยันและเข้าสู่ระบบ"),
      ready: code.length === 6,
    },
    forgot: {
      title: t("ลืมรหัสผ่าน"),
      sub: t("ใส่อีเมลที่ใช้สมัคร เราส่งรหัส 6 หลักไปให้"),
      steps: { names: lost, now: 1 },
      button: t("ส่งรหัสไปที่อีเมล"),
      ready: !!mail,
      alt: [t("นึกออกแล้ว กลับไปเข้าสู่ระบบ"), "login"],
    },
    reset: {
      title: t("ตั้งรหัสผ่านใหม่"),
      sub: t("ถ้า {0} มีบัญชีอยู่ เราส่งรหัสไปให้แล้ว", { 0: mail }),
      steps: { names: lost, now: 2 },
      button: t("ตั้งรหัสและเข้าสู่ระบบ"),
      ready: code.length === 6 && !!password,
    },
  };
  const p = page[step];
  const withCode = step === "verify" || step === "reset";

  return (
    <AuthStage key={step} brand={brand} mood={error ? "error" : "idle"} steps={p.steps}>
      <AuthHead title={p.title} sub={p.sub} step={p.steps?.now} onBack={back} />
      <form className="ak-form" onSubmit={submit} noValidate>
        {withCode ? (
          <>
            <CodeBoxes label={t("รหัส 6 หลักจากอีเมล")} value={code} onChange={setCode} autoFocus />
            <input type="email" autoComplete="username" value={mail} readOnly hidden />
          </>
        ) : (
          <AuthField label={t("อีเมล")} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" value={email} onChange={setEmail} />
        )}
        {step === "signup" && <AuthField label={t("ชื่อที่แสดง")} optional value={name} onChange={setName} autoComplete="name" maxLength={80} />}
        {step === "login" && <PasswordField label={t("รหัสผ่าน")} value={password} onChange={setPassword} />}
        {step === "login" && (
          <button type="button" className="ak-link" onClick={() => go("forgot")}>
            {t("ลืมรหัสผ่าน")}
          </button>
        )}
        {(step === "signup" || step === "reset") && (
          <PasswordField rules label={step === "reset" ? t("รหัสผ่านใหม่") : t("ตั้งรหัสผ่าน")} value={password} onChange={setPassword} />
        )}
        {error && <AuthAlert>{error}</AuthAlert>}
        {withCode && (
          <button type="button" className="ak-again" disabled={busy || wait > 0} onClick={resend}>
            {wait > 0 ? t("ขอรหัสใหม่ได้ใน {0} วินาที", { 0: wait }) : t("ขอรหัสใหม่")}
          </button>
        )}
        {notice && !error && (
          <p className="ak-under" role="status">
            {notice}
          </p>
        )}
        {step === "login" && !error && (
          <AuthNote icon={<Ic d={IC.mail} />}>{t("เคยเข้าด้วย Google กดกลับไปใช้ปุ่ม Google ได้เลย หรือกดลืมรหัสผ่านเพื่อตั้งรหัสให้บัญชีเดิม")}</AuthNote>
        )}
        <AuthFoot>
          <AuthButton type="submit" disabled={!p.ready} busy={busy}>
            {p.button}
          </AuthButton>
          {p.alt && (
            <AuthButton kind="text" onClick={() => go(p.alt![1])}>
              {p.alt[0]}
            </AuthButton>
          )}
        </AuthFoot>
      </form>
    </AuthStage>
  );
}
