/** กรอกข้อมูลครั้งแรก (ชื่อ-นามสกุล ชื่อเล่น ที่ส่งประจำ) · ใช้หน้าเดียวกันแก้ข้อมูลทีหลังที่ /account/profile */
import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api.ts";
import { navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { BackBar, ErrorBox, Loading } from "@/components/ui.tsx";
import { enablePush, disablePush, pushState, type PushState } from "@/lib/push.ts";
import { StepBar } from "@/features/customer/components/kit.tsx";
import { toast } from "@/lib/motion.tsx";
import { t } from "@/lib/i18n.ts";

export default function ProfilePage({ edit = false }: { edit?: boolean }) {
  const { me, reload } = useSession();
  const u = me?.user;
  const [name, setName] = useState(u?.nickname ? u.name : (u?.name ?? ""));
  const [nickname, setNickname] = useState(u?.nickname ?? "");
  const [home, setHome] = useState(u?.home_note ?? "");
  const [promo, setPromo] = useState(!!u?.promo_opt_in);
  const [push, setPush] = useState<PushState | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    pushState().then(setPush);
  }, []);
  if (!me) return <Loading />;
  if (!u) {
    navigate("/login?next=/account/profile", true);
    return null;
  }

  async function togglePush() {
    try {
      setPush(push === "on" ? await disablePush() : await enablePush());
    } catch {
      setPush(await pushState());
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!name.trim() || !nickname.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await api("/account/profile", { method: "POST", json: { name, nickname, home_note: home, promo: edit ? promo : undefined } });
      await reload();
      if (edit) {
        toast(t("บันทึกแล้ว"));
        navigate("/account", true);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  const missing = t("กรอกชื่อ-นามสกุลและชื่อเล่นก่อนเริ่มสั่ง");
  const via = u.via === "line" ? "LINE" : u.via === "google" ? "Google" : null;

  return (
    <div className="phone cust-terms cust-profile">
      {edit && <BackBar href="/account" title={t("ข้อมูลของฉัน")} />}
      <form className="phone-body" onSubmit={submit} noValidate>
        {!edit && (
          <div className="stack" style={{ gap: 6 }}>
            <StepBar step={2} of={2} />
            <h1>{t("กรอกข้อมูลของคุณ")}</h1>
            <p className="muted" style={{ margin: 0 }}>
              {t("ทำครั้งเดียว ร้านใช้ชื่อนี้เรียกรับอาหาร เรื่องออเดอร์คุยผ่านแชตในแอป")}
              {via && u.email ? ` · ${t("เข้าด้วย {0} {1}", { 0: via, 1: u.email })}` : ""}
            </p>
          </div>
        )}
        <ErrorBox message={error} />
        <label className="field">
          {t("ชื่อ-นามสกุล")}
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            maxLength={80}
            aria-invalid={tried && !name.trim()}
          />
          {tried && !name.trim() && <span className="field-error">{missing}</span>}
        </label>
        <label className="field">
          {t("ชื่อเล่น")}
          <input
            className="input"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            autoComplete="nickname"
            maxLength={30}
            aria-invalid={tried && !nickname.trim()}
          />
          {tried && !nickname.trim() ? <span className="field-error">{missing}</span> : <span className="small muted">{t("ร้านเรียกชื่อนี้ตอนอาหารเสร็จ")}</span>}
        </label>
        <label className="field">
          {t("ที่ส่งประจำ (ไม่บังคับ)")}
          <input className="input" value={home} onChange={(e) => setHome(e.target.value)} maxLength={120} />
          <span className="small muted">{t("เช่น หอพัก ตึก หรือคณะ ใช้เป็นค่าเริ่มต้นตอนให้ร้านส่ง")}</span>
        </label>
        {push && push !== "unsupported" && push !== "unavailable" && (
          <div className="card row between" style={{ gap: 10 }}>
            <div className="stack" style={{ gap: 2 }}>
              <strong>{t("แจ้งเตือนเมื่ออาหารเสร็จ")}</strong>
              <span className="small muted">
                {push === "blocked"
                  ? t("มือถือปิดการแจ้งเตือนของเว็บนี้ไว้ เปิดได้ในตั้งค่าของเบราว์เซอร์")
                  : push === "needs-install"
                    ? t("เพิ่มเว็บนี้ลงหน้าจอโฮมก่อน แล้วเปิดแจ้งเตือนได้")
                    : t("มือถือจะถามอนุญาตอีกครั้ง")}
              </span>
            </div>
            <button
              type="button"
              className="switch"
              role="switch"
              aria-checked={push === "on"}
              aria-label={t("แจ้งเตือนเมื่ออาหารเสร็จ")}
              disabled={push === "blocked" || push === "needs-install"}
              onClick={togglePush}
            >
              <span className="track">
                <span className="thumb" />
              </span>
            </button>
          </div>
        )}
        {edit && (
          <label className="check">
            <input type="checkbox" checked={promo} onChange={(e) => setPromo(e.target.checked)} />
            <span>{t("รับข่าวโปรโมชันของร้านแถวนี้")}</span>
          </label>
        )}
        <div className="bottom-bar">
          <button className="btn primary block xl" disabled={busy}>
            {busy ? t("กำลังบันทึก…") : edit ? t("บันทึก") : t("บันทึกและเริ่มสั่ง")}
          </button>
          {!edit && (
            <p className="small muted" style={{ margin: 0, textAlign: "center" }}>
              {t("แก้ข้อมูลนี้ได้ทีหลังที่หน้าบัญชี")}
            </p>
          )}
        </div>
      </form>
    </div>
  );
}
