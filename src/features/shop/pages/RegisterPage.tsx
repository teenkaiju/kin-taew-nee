import { Link } from "@/app/router.tsx";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api.ts";
import { getLocation } from "@/lib/location.ts";
import { ErrorBox, PinIcon } from "@/components/ui.tsx";
import { t } from "@/lib/i18n.ts";

export default function RegisterPage({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ name: "", description: "", phone: "", promptpay_id: "", promptpay_name: "" });
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const bind = (k: keyof typeof f) => ({ value: f[k], onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }) });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/shop", { method: "POST", json: { ...f, ...(pin ?? {}) } });
      onDone();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="phone" style={{ padding: 20 }}>
      <form className="stack" onSubmit={submit}>
        <h1>{t("สมัครเปิดร้าน")}</h1>
        <p className="muted" style={{ margin: 0 }}>
          {t("ลูกค้าจะโอนเงินเข้าพร้อมเพย์ของร้านโดยตรง แอดมินจะตรวจข้อมูลก่อนร้านขึ้นในแอป")}
        </p>
        <ErrorBox message={error} />
        <label className="field">
          {t("ชื่อร้าน")}
          <input className="input" required {...bind("name")} />
        </label>
        <label className="field">
          {t("ขายอะไร (สั้น ๆ)")}
          <input className="input" placeholder={t("เช่น ข้าวมันไก่ ต้ม ทอด")} {...bind("description")} />
        </label>
        <label className="field">
          {t("เบอร์โทรร้าน")}
          <input className="input" type="tel" {...bind("phone")} />
        </label>
        <label className="field">
          {t("พร้อมเพย์รับเงิน (เบอร์โทรหรือเลขบัตร)")}
          <input className="input" required inputMode="numeric" {...bind("promptpay_id")} />
        </label>
        <label className="field">
          {t("ชื่อบัญชีพร้อมเพย์")}
          <input className="input" required {...bind("promptpay_name")} />
        </label>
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
        <button className="btn primary block" disabled={busy}>
          {busy ? t("กำลังส่ง…") : t("ส่งให้แอดมินตรวจ")}
        </button>
        <Link href="/shop/join" className="small" style={{ textAlign: "center" }}>
          {t("เป็นพนักงานร้าน? เข้าร่วมด้วยรหัสเชิญ")}
        </Link>
      </form>
    </div>
  );
}
