/** ปุ่มเข้าสู่ระบบที่ใช้ร่วมกันทุกหน้า: Google / LINE · เข้าใช้แบบทดลอง · รหัสทดสอบ (ช่วงที่ยังไม่ได้ตั้งค่า Google) */
import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api.ts";
import { navigate, otherSiteUrl } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { clearLastLogin } from "@/lib/last-login.ts";
import { t } from "@/lib/i18n.ts";

export type AuthConfig = { google: boolean; line?: boolean; dev: boolean; dev_code?: boolean; demo?: boolean };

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
