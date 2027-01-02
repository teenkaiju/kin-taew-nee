import { navigate } from "@/app/router.tsx";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api.ts";
import { PinPlace } from "@/features/shop/components/PinPlace.tsx";
import { MapPicker } from "@/components/MapPicker.tsx";
import { t } from "@/lib/i18n.ts";
import { CodeStep, GiftChip, GiftRow } from "@/features/shop/components/SignupCode.tsx";
import type { Gift } from "@/features/shop/components/SignupCard.tsx";
import { CUISINES } from "@shared/menu.ts";
import { AuthAlert, AuthButton, AuthField, AuthFoot, AuthHead, AuthNote, AuthStage, ChoiceTiles, Ic } from "@/features/auth/kit/AuthKit.tsx";
import { AuthSelect, IC, IcBox } from "@/features/auth/kit/AuthParts.tsx";

const METHODS = ["accept_pickup", "accept_delivery", "accept_dinein"] as const;

/** สมัครเปิดร้าน (Shop-Signup): ใส่โค้ด (ข้ามได้) → 3 ขั้น ข้อมูลร้าน → รับเงิน → ตำแหน่ง แล้วส่งให้ทีมงานตรวจ */
export default function RegisterPage({ onDone }: { onDone: () => void }) {
  // -1 = หน้าใส่โค้ดก่อนขั้นที่ 1
  const [step, setStep] = useState(-1);
  const [gift, setGift] = useState<Gift | null>(null);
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
  const bind = (k: keyof typeof f) => ({ value: f[k], onChange: (v: string) => setF({ ...f, [k]: v }) });

  const go = (n: number) => {
    setError(null);
    setStep(n);
    scrollTo(0, 0);
  };
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (step < 2) return go(step + 1);
    setError(null);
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

  const back = () => (step >= 0 ? go(step - 1) : history.length > 1 ? history.back() : navigate("/shop"));
  const now = Math.max(1, step + 1) as 1 | 2 | 3;
  const steps = { names: [t("ข้อมูลร้าน"), t("รับเงิน"), t("ตำแหน่งร้าน")] as [string, string, string], now };
  const title = [t("ร้านของคุณ"), t("เงินเข้าบัญชีไหน"), t("ร้านอยู่ตรงไหน")][step];
  const ready = step === 0 ? !!f.name.trim() : step === 1 ? !!f.promptpay_id.trim() && !!f.promptpay_name.trim() : true;

  if (step < 0)
    return (
      <AuthStage key="code" brand="shop" roomy>
        <AuthHead title={t("มีโค้ดเปิดร้านไหม")} sub={t("ไม่มีก็เปิดร้านได้ ข้ามไปได้เลย")} onBack={back} />
        <CodeStep
          start={f.ref_code}
          onNext={(code, g) => {
            setF({ ...f, ref_code: code });
            setGift(g);
            go(0);
          }}
        />
      </AuthStage>
    );
  return (
    <AuthStage key={step} brand="shop" roomy steps={steps} mood={error ? "error" : "idle"}>
      <AuthHead title={title} sub={t("ขั้นที่ {0} จาก {1}", { 0: now, 1: 3 })} step={now} onBack={back} />
      {gift && step < 2 && <GiftChip gift={gift} />}
      <form className="ak-form" onSubmit={submit}>
        {step === 0 && (
          <>
            <div className="ak-two">
              <AuthField label={t("ชื่อร้าน")} required placeholder={t("เช่น ข้าวมันไก่ป้าแดง")} {...bind("name")} />
              <AuthField label={t("เบอร์โทรร้าน")} type="tel" placeholder="08x-xxx-xxxx" note={t("ลูกค้าเห็นเบอร์นี้เมื่อสั่งให้ร้านส่ง")} {...bind("phone")} />
              <AuthSelect label={t("ประเภทอาหารหลัก")} empty={t("เลือก")} options={CUISINES.map((c) => [c, t(c)])} {...bind("cuisine")} />
              <AuthField label={t("ขายอะไร")} optional placeholder={t("เช่น ข้าวมันไก่ ต้ม ทอด")} {...bind("description")} />
            </div>
            <fieldset className="ak-set">
              <legend>{t("ลูกค้ารับอาหารแบบไหนได้บ้าง")}</legend>
              <ChoiceTiles
                label={t("ลูกค้ารับอาหารแบบไหนได้บ้าง")}
                picked={METHODS.filter((k) => methods[k])}
                onPick={(k) => setMethods({ ...methods, [k]: !methods[k] })}
                items={[
                  { key: "accept_pickup", icon: <Ic d={IC.bag} size={26} />, label: t("รับที่ร้าน") },
                  { key: "accept_delivery", icon: <Ic d={IC.bike} size={26} />, label: t("ร้านส่งเอง") },
                  { key: "accept_dinein", icon: <Ic d={IC.eat} size={26} />, label: t("กินที่ร้าน") },
                ]}
              />
            </fieldset>
          </>
        )}
        {step === 1 && (
          <>
            <div className="ak-two">
              <AuthField label={t("พร้อมเพย์")} required inputMode="numeric" placeholder={t("เบอร์โทรหรือเลขบัตร")} {...bind("promptpay_id")} />
              <AuthField label={t("ชื่อบัญชี")} required placeholder={t("ชื่อตามบัญชีธนาคาร")} {...bind("promptpay_name")} />
            </div>
            <div>
              <p className="ak-seen">{t("ลูกค้าจะเห็นแบบนี้ตอนจ่าย")}</p>
              <div className="ak-pay">
                <IcBox d={IC.qr} size={26} />
                <span>
                  {t("โอนให้")}
                  <strong>{f.promptpay_name.trim() || t("ชื่อบัญชี")}</strong>
                </span>
              </div>
            </div>
            <AuthNote icon={<Ic d={IC.lock} />}>{t("เงินเข้าบัญชีร้านโดยตรง ทีมงานตรวจข้อมูลก่อนร้านขึ้นในแอป")}</AuthNote>
          </>
        )}
        {step === 2 && (
          <>
            <MapPicker value={pin} onChange={setPin} height={300} />
            {pin ? (
              <PinPlace point={pin} />
            ) : (
              <p className="ak-under" role="status">
                {t("ยังไม่ได้ปักหมุด ข้ามไปก่อนได้ แล้วตั้งในตั้งค่าร้านทีหลัง")}
              </p>
            )}
            {gift && <GiftRow gift={gift} note={t("ส่งไปพร้อมใบสมัคร")} onChange={() => go(-1)} />}
          </>
        )}
        {error && <AuthAlert>{error}</AuthAlert>}
        <AuthFoot>
          <AuthButton type="submit" busy={busy} disabled={!ready}>
            {step === 0 ? t("ต่อไป: รับเงิน") : step === 1 ? t("ต่อไป: ตำแหน่งร้าน") : t("ส่งให้ทีมงานตรวจ")}
          </AuthButton>
          {step === 0 && (
            <AuthButton kind="text" onClick={() => navigate("/shop/join")}>
              {t("เป็นพนักงานร้าน? เข้าร่วมด้วยรหัสเชิญ")}
            </AuthButton>
          )}
        </AuthFoot>
      </form>
    </AuthStage>
  );
}
