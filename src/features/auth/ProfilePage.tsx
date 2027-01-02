/** กรอกข้อมูลครั้งแรก (ชื่อ-นามสกุล ชื่อเล่น ที่ส่งประจำ) · ใช้หน้าเดียวกันแก้ข้อมูลทีหลังที่ /account/profile */
import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api.ts";
import { navigate } from "@/app/router.tsx";
import { useSession, type Me } from "@/app/session.tsx";
import { BackBar, ErrorBox, Loading } from "@/components/ui.tsx";
import { enablePush, disablePush, pushState, type PushState } from "@/lib/push.ts";
import { useWide } from "@/lib/use-wide.ts";
import { AuthAlert, AuthButton, AuthField, AuthFoot, AuthHead, AuthStage, PintoMark } from "./kit/AuthKit.tsx";
import { AuthDone } from "./kit/AuthParts.tsx";
import { toast } from "@/lib/motion.tsx";
import { t } from "@/lib/i18n.ts";
import { useNeedLogin } from "@/lib/need-login.ts";

export default function ProfilePage({ edit = false }: { edit?: boolean }) {
  const { me } = useSession();
  useNeedLogin("/account/profile");
  // รอรู้ก่อนว่าเป็นใครแล้วค่อยเปิดฟอร์ม ไม่งั้นช่องเริ่มจากค่าว่างและกดบันทึกทับของเดิม
  return me?.user ? <ProfileForm key={me.user.id} user={me.user} edit={edit} /> : <Loading />;
}

function ProfileForm({ user: u, edit }: { user: NonNullable<Me["user"]>; edit: boolean }) {
  const { reload } = useSession();
  const [name, setName] = useState(u.name ?? "");
  const [nickname, setNickname] = useState(u.nickname ?? "");
  const [home, setHome] = useState(u.home_note ?? "");
  const [promo, setPromo] = useState(!!u.promo_opt_in);
  /** เบอร์ที่จำไว้ใช้ตอนสั่ง (null = ยังโหลดไม่เสร็จ ไม่ส่งไปทับ) */
  const [phone, setPhone] = useState<string | null>(null);
  const [oldPhone, setOldPhone] = useState("");
  const [push, setPush] = useState<PushState | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const wide = useWide();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    pushState().then(setPush);
    if (edit)
      api<{ phone: string | null }>("/account/phone").then(
        (r) => (setPhone(r.phone ?? ""), setOldPhone(r.phone ?? "")),
        () => {}
      );
  }, [edit]);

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
      if (phone !== null && phone.trim() !== oldPhone)
        await (phone.trim() ? api("/account/phone", { method: "PUT", json: { phone } }) : api("/account/phone", { method: "DELETE" }));
      await api("/account/profile", { method: "POST", json: { name, nickname, home_note: home, promo: edit ? promo : undefined } });
      // ครั้งแรก: ขึ้นหน้า "พร้อมแล้ว" ก่อน แล้วค่อยโหลดบัญชีใหม่ตอนกดไปต่อ (โหลดเลยหน้านี้จะหายไปทันที)
      if (!edit) return setDone(true);
      await reload();
      toast(t("บันทึกแล้ว"));
      navigate("/account", true);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  const missing = t("กรอกชื่อ-นามสกุลและชื่อเล่นก่อนเริ่มสั่ง");
  const pushRow = push && push !== "unsupported" && push !== "unavailable" && (
    <div className={edit ? "card row between" : "ak-toggle"} style={{ gap: 10 }}>
      <span className="stack" style={{ gap: 2 }}>
        <strong>{t("แจ้งเตือนเมื่ออาหารเสร็จ")}</strong>
        <span className="small muted">
          {push === "blocked"
            ? t("มือถือปิดการแจ้งเตือนของเว็บนี้ไว้ เปิดได้ในตั้งค่าของเบราว์เซอร์")
            : push === "needs-install"
              ? t("เพิ่มเว็บนี้ลงหน้าจอโฮมก่อน แล้วเปิดแจ้งเตือนได้")
              : t("มือถือจะถามอนุญาตอีกครั้ง")}
        </span>
      </span>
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
  );

  if (done)
    return (
      <AuthDone
        brand="customer"
        title={t("พร้อมแล้ว {0}", { 0: nickname.trim() })}
        sub={t("วันนี้กินอะไรดี")}
        button={location.pathname === "/" ? t("ไปหน้าแรก") : t("ไปต่อ")}
        busy={busy}
        onGo={() => {
          setBusy(true);
          void reload().finally(() => setBusy(false));
        }}
      />
    );
  if (!edit) {
    const bubble = (
      <span className="ak-bubble" aria-hidden="true">
        {t("ได้แล้วจ้า")}
        <strong>{nickname.trim() || t("ชื่อเล่น")}</strong>
      </span>
    );
    return (
      <AuthStage brand="customer" speech={bubble}>
        <AuthHead title={t("ให้ร้านเรียกว่าอะไรดี")} sub={t("ร้านใช้ชื่อเล่นเรียกตอนรับอาหาร")} />
        <form className="ak-form" onSubmit={submit} noValidate>
          {!wide && (
            <div className="ak-hello">
              <PintoMark brand="customer" height={118} />
              {bubble}
            </div>
          )}
          <AuthField
            label={t("ชื่อเล่น")}
            value={nickname}
            onChange={setNickname}
            autoComplete="nickname"
            maxLength={30}
            error={tried && !nickname.trim() ? t("กรอกชื่อเล่นก่อนไปต่อ") : null}
          />
          <AuthField
            label={t("ชื่อ-นามสกุล")}
            value={name}
            onChange={setName}
            autoComplete="name"
            maxLength={80}
            error={tried && !name.trim() ? t("กรอกชื่อ-นามสกุลก่อนไปต่อ") : null}
          />
          <AuthField label={t("ที่ส่งประจำ")} optional value={home} onChange={setHome} maxLength={120} placeholder={t("เช่น หอพัก ห้อง 305")} />
          {pushRow}
          {error && <AuthAlert>{error}</AuthAlert>}
          <AuthFoot>
            <AuthButton type="submit" busy={busy}>
              {t("เริ่มสั่งอาหาร")}
            </AuthButton>
          </AuthFoot>
        </form>
      </AuthStage>
    );
  }
  return (
    <div className="phone cust-terms cust-profile">
      <BackBar href="/account" title={t("ข้อมูลของฉัน")} />
      <form className="phone-body" onSubmit={submit} noValidate>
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
        {phone !== null && (
          <div className="field">
            <label htmlFor="pf-phone" style={{ font: "inherit", color: "inherit" }}>
              {t("เบอร์มือถือ (ไม่บังคับ)")}
            </label>
            <div className="row" style={{ gap: 8 }}>
              <input
                id="pf-phone"
                className="input"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                maxLength={14}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
              {phone && (
                <button type="button" className="btn" style={{ flex: "none" }} onClick={() => setPhone("")}>
                  {t("ลบเบอร์")}
                </button>
              )}
            </div>
            <span className="small muted">{t("ใส่ให้เองตอนสั่งแบบร้านส่ง · เข้ารหัสก่อนจัดเก็บ")}</span>
          </div>
        )}
        {pushRow}
        <label className="check">
          <input type="checkbox" checked={promo} onChange={(e) => setPromo(e.target.checked)} />
          <span>{t("รับข่าวโปรโมชันของร้านแถวนี้")}</span>
        </label>
        <div className="bottom-bar">
          <button className="btn primary block xl" disabled={busy}>
            {busy ? t("กำลังบันทึก…") : t("บันทึก")}
          </button>
        </div>
      </form>
    </div>
  );
}
