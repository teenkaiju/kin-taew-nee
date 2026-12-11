import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api.ts";
import { navigate, Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { LangSwitch } from "@/components/LangSwitch.tsx";
import { t, translated } from "@/lib/i18n.ts";

const ERRORS: Record<string, string> = translated({
  state: "เข้าสู่ระบบไม่สำเร็จ ลองใหม่อีกครั้ง",
  token: "เชื่อมต่อ Google ไม่สำเร็จ",
  userinfo: "อ่านข้อมูลบัญชี Google ไม่ได้",
  email: "บัญชี Google นี้ยังไม่ยืนยันอีเมล",
  line_token: "เชื่อมต่อ LINE ไม่สำเร็จ",
  suspended: "บัญชีนี้ถูกระงับ ติดต่อผู้ดูแล",
});

export default function LoginPage() {
  const { me, reload } = useSession();
  const params = new URLSearchParams(location.search);
  const next = params.get("next") || "/";
  const [cfg, setCfg] = useState<{ google: boolean; line?: boolean; dev: boolean; dev_code?: boolean } | null>(null);
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(ERRORS[params.get("error") ?? ""] ?? null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api("/auth/config")
      .then(setCfg)
      .catch(() => setCfg({ google: false, dev: false }));
  }, []);
  useEffect(() => {
    if (me?.user) navigate(next, true);
  }, [me, next]);

  async function devLogin(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/auth/dev", { method: "POST", json: { email, name, code } });
      await reload();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="phone" style={{ padding: 24, gap: 24 }}>
      <div style={{ alignSelf: "flex-end" }}>
        <LangSwitch />
      </div>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, textAlign: "center" }}>
        <div style={{ width: 72, height: 72, borderRadius: 20, background: "var(--brand)", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" aria-hidden="true">
            <path d="M4 11h16a8 8 0 0 1-16 0z" />
            <path d="M8 7c0-1.5 1-2 1-3.5M12 7c0-1.5 1-2 1-3.5M16 7c0-1.5 1-2 1-3.5" />
          </svg>
        </div>
        <h1 style={{ fontSize: 30, color: "var(--brand)" }}>{t("กินแถวนี้")}</h1>
        <p style={{ margin: 0, color: "var(--ink-2)" }}>
          {t("สั่งอาหารร้านหลัง มจพ")}
          <br />

          {t("รับเอง ให้ร้านส่ง หรือกินที่ร้าน")}
        </p>
      </div>
      <ErrorBox message={error} />
      <div className="stack">
        {cfg?.google && (
          <a className="btn block" href={`/api/auth/google?next=${encodeURIComponent(next)}`}>
            {t("ดำเนินการต่อด้วย Google")}
          </a>
        )}
        {cfg?.line && (
          <a
            className="btn block"
            href={`/api/auth/line?next=${encodeURIComponent(next)}`}
            style={{ background: "#06C755", color: "#fff", borderColor: "#06C755" }}
          >
            {t("ดำเนินการต่อด้วย LINE")}
          </a>
        )}
        {cfg && !cfg.google && !cfg.line && !cfg.dev && <p className="muted small">{t("ยังไม่ได้ตั้งค่าการเข้าสู่ระบบ")}</p>}
        {cfg?.dev && (
          <form className="card stack" onSubmit={devLogin}>
            <span className="small muted">{t("เข้าสู่ระบบแบบทดสอบ (ปิดได้ก่อนเปิดใช้งานจริง)")}</span>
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
            <button className="btn primary" disabled={busy}>
              {busy ? t("กำลังเข้าสู่ระบบ…") : t("เข้าสู่ระบบ")}
            </button>
          </form>
        )}
      </div>
      <p className="small muted" style={{ textAlign: "center", margin: 0 }}>
        {t("เข้าสู่ระบบแปลว่ายอมรับ")} <Link href="/terms">{t("ข้อตกลงการใช้งาน")}</Link> {t("และ")} <Link href="/privacy">{t("นโยบายความเป็นส่วนตัว")}</Link>
      </p>
      <Link href="/shop" className="small" style={{ textAlign: "center", padding: 10 }}>
        {t("เป็นเจ้าของร้าน? สมัครขายกับเรา")}
      </Link>
    </div>
  );
}
