import { Link, navigate } from "@/app/router.tsx";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api.ts";
import { getLocation } from "@/lib/location.ts";
import { ErrorBox, PinIcon } from "@/components/ui.tsx";
import { t } from "@/lib/i18n.ts";
import { CUISINES } from "@shared/menu.ts";
import { BackIcon } from "@/features/shop/icons.tsx";

const STEPS = ["1. ข้อมูลร้าน", "2. รับเงิน", "3. ตำแหน่ง"] as const;

/** สมัครเปิดร้าน 3 ขั้น (Shop-Signup): ข้อมูลร้าน → รับเงิน → ตำแหน่ง แล้วส่งให้ทีมงานตรวจ */
export default function RegisterPage({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  const [f, setF] = useState({
    name: "",
    description: "",
    phone: "",
    promptpay_id: "",
    promptpay_name: "",
    cuisine: "",
    // รหัสชวนจากร้านเพื่อน: เปิดจากลิงก์ชวน (?ref=) แล้วเติมให้
    ref_code: new URLSearchParams(location.search).get("ref") ?? "",
  });
  const [methods, setMethods] = useState({ accept_pickup: true, accept_delivery: false, accept_dinein: false });
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const bind = (k: keyof typeof f) => ({ value: f[k], onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }) });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (step < STEPS.length - 1) {
      setStep(step + 1);
      return;
    }
    setBusy(true);
    try {
      const { cuisine, ...rest } = f;
      await api("/shop", { method: "POST", json: { ...rest, ...(pin ?? {}) } });
      // ประเภทอาหาร + วิธีรับ ตั้งต่อทันทีหลังสร้างร้าน (แก้ได้อีกในตั้งค่าร้าน)
      await api("/shop", { method: "PATCH", json: { cuisine: cuisine || null, ...methods } }).catch(() => null);
      onDone();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const back = () => (step > 0 ? setStep(step - 1) : history.length > 1 ? history.back() : navigate("/shop"));
  const methodRows: [keyof typeof methods, string][] = [
    ["accept_pickup", t("รับที่ร้าน (ลูกค้าบอกรหัสรับ)")],
    ["accept_delivery", t("ร้านส่งเอง (ตั้งค่าส่งตามระยะทีหลัง)")],
    ["accept_dinein", t("กินที่ร้าน (สแกน QR ที่โต๊ะ)")],
  ];

  return (
    <div className="phone shop-signup">
      <div className="shop-m-head">
        <button type="button" className="icon-btn shop-back" aria-label={t("ย้อนกลับ")} onClick={back}>
          <BackIcon />
        </button>
        <h1>{t("สมัครเปิดร้าน")}</h1>
      </div>
      <ol className="shop-stepbar" aria-label={t("ขั้นตอนสมัคร")}>
        {STEPS.map((s, i) => (
          <li key={s} className={i <= step ? "on" : ""} aria-current={i === step ? "step" : undefined}>
            <span className="bar" />
            <span className="lbl">{t(s)}</span>
          </li>
        ))}
      </ol>
      <form className="shop-join-form" onSubmit={submit}>
        <div className="shop-join-body shop-form">
          <ErrorBox message={error} />
          {step === 0 && (
            <>
              <label className="field">
                {t("ชื่อร้าน")}
                <input className="input" required placeholder={t("เช่น ข้าวมันไก่ป้าแดง")} {...bind("name")} />
              </label>
              <label className="field">
                {t("เบอร์โทรร้าน")}
                <input className="input" type="tel" placeholder="08x-xxx-xxxx" {...bind("phone")} />
                <span className="hint">{t("ลูกค้าเห็นเบอร์นี้เมื่อสั่งให้ร้านส่ง")}</span>
              </label>
              <label className="field">
                {t("ประเภทอาหารหลัก")}
                <select className="input" {...bind("cuisine")}>
                  <option value="">{t("เลือก")}</option>
                  {CUISINES.map((c) => (
                    <option key={c} value={c}>
                      {t(c)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                {t("ขายอะไร (สั้น ๆ)")}
                <input className="input" placeholder={t("เช่น ข้าวมันไก่ ต้ม ทอด")} {...bind("description")} />
              </label>
              <fieldset className="shop-checks">
                <legend>{t("วิธีรับที่ร้านเปิด")}</legend>
                {methodRows.map(([k, label]) => (
                  <label key={k}>
                    <input type="checkbox" checked={methods[k]} onChange={(e) => setMethods({ ...methods, [k]: e.target.checked })} />
                    {label}
                  </label>
                ))}
              </fieldset>
            </>
          )}
          {step === 1 && (
            <>
              <p className="muted" style={{ margin: 0 }}>
                {t("ลูกค้าจะโอนเงินเข้าพร้อมเพย์ของร้านโดยตรง แอดมินจะตรวจข้อมูลก่อนร้านขึ้นในแอป")}
              </p>
              <label className="field">
                {t("พร้อมเพย์รับเงิน (เบอร์โทรหรือเลขบัตร)")}
                <input className="input" required inputMode="numeric" {...bind("promptpay_id")} />
              </label>
              <label className="field">
                {t("ชื่อบัญชีพร้อมเพย์")}
                <input className="input" required {...bind("promptpay_name")} />
              </label>
            </>
          )}
          {step === 2 && (
            <>
              <button
                type="button"
                className="btn"
                style={{ justifyContent: "flex-start" }}
                onClick={() =>
                  getLocation()
                    .then(setPin)
                    .catch((e) => setError(e.message))
                }
              >
                <PinIcon />
                {pin ? t("บันทึกตำแหน่งร้านแล้ว") : t("ใช้ตำแหน่งปัจจุบันเป็นตำแหน่งร้าน (ใช้คิดค่าส่ง)")}
              </button>
              <span className="small muted">{t("ใส่รูปหน้าร้าน ปักหมุดละเอียด และเวลาเปิด-ปิด ได้ในตั้งค่าร้านระหว่างรอตรวจ")}</span>
              <label className="field">
                {t("รหัสชวนจากร้านเพื่อน (ถ้ามี)")}
                <input className="input" autoCapitalize="characters" maxLength={8} placeholder={t("เช่น K7M2QX")} {...bind("ref_code")} />
                <span className="hint">{t("ร้านที่ชวนคุณจะได้ Token เมื่อร้านคุณขายได้ตามเงื่อนไข")}</span>
              </label>
            </>
          )}
        </div>
        <div className="shop-entry-foot">
          <button className="btn primary block shop-big-btn" disabled={busy}>
            {step === 0 ? t("ถัดไป: ตั้งค่ารับเงิน") : step === 1 ? t("ถัดไป: ตำแหน่งร้าน") : busy ? t("กำลังส่ง…") : t("ส่งให้แอดมินตรวจ")}
          </button>
          {step === 0 && (
            <Link href="/shop/join" className="small" style={{ textAlign: "center" }}>
              {t("เป็นพนักงานร้าน? เข้าร่วมด้วยรหัสเชิญ")}
            </Link>
          )}
        </div>
      </form>
    </div>
  );
}
