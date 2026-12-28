import { useRef, useState } from "react";
import { baht } from "@/lib/api.ts";
import { uploadSlip } from "@/lib/image.ts";
import { t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { saveImageFile, useSavableImage } from "@/lib/save-image.ts";

export type Rest = { paid: number; due: number; sent?: boolean; done?: boolean };

/** โอนขาด: จ่ายเฉพาะส่วนที่ขาดแล้วแนบสลิปใบที่สอง (ธนาคารยืนยันก้อนแรกแล้วเท่านั้น เซิร์ฟเวอร์จึงส่ง rest มา) */
export function PayRest({ orderId, rest, promptpayName, onDone }: { orderId: string; rest: Rest; promptpayName?: string | null; onDone: () => unknown }) {
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const qr = rest.sent || rest.done ? null : `/api/orders/${orderId}/rest-qr.svg`;
  const { file: png, prepare } = useSavableImage(qr, "qr-rest");
  async function save() {
    try {
      if ((await saveImageFile(png ?? (await prepare()))) === "downloaded") toast(t("บันทึกรูป QR แล้ว เปิดแอปธนาคารแล้วสแกนจากรูปได้เลย"));
    } catch {
      toast(t("บันทึกรูป QR ไม่สำเร็จ แคปหน้าจอแทนได้"));
    }
  }
  async function send(f: File) {
    setBusy(true);
    setError(null);
    try {
      await uploadSlip(`/orders/${orderId}/rest-slip`, f);
      await onDone();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
      if (file.current) file.current.value = "";
    }
  }
  if (rest.done) return null;
  return (
    <section className="pay-rest" aria-label={t("จ่ายส่วนที่ขาด")}>
      <strong>{rest.sent ? t("ส่งสลิปส่วนที่ขาดแล้ว") : t("โอนมา {0} ยังขาดอีก {1}", { 0: baht(rest.paid), 1: baht(rest.due) })}</strong>
      <span>{rest.sent ? t("ร้านกำลังเช็กยอดที่เหลือ ถ้าส่งผิดใบแนบใหม่ได้") : t("สแกนจ่ายเฉพาะส่วนที่ขาด แล้วแนบสลิปใบใหม่")}</span>
      {qr && <img src={qr} alt={t("QR พร้อมเพย์ ยอด {0}", { 0: baht(rest.due) })} width="200" height="200" />}
      {qr && (
        <button type="button" className="btn" onClick={save}>
          {t("บันทึก QR")}
        </button>
      )}
      {!rest.sent && promptpayName && <span>{t("ชื่อในแอปธนาคารต้องเป็น {0} ไม่ตรงอย่าโอน", { 0: promptpayName })}</span>}
      <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => e.target.files?.[0] && send(e.target.files[0])} />
      <button type="button" className="btn primary block" disabled={busy} aria-busy={busy} onClick={() => file.current?.click()}>
        {busy ? t("กำลังส่งสลิป…") : rest.sent ? t("แนบสลิปใหม่") : t("แนบสลิปส่วนที่ขาด")}
      </button>
      {error && (
        <span role="alert" className="err">
          {error}
        </span>
      )}
    </section>
  );
}
