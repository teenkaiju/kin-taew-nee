import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox } from "@/components/ui.tsx";
import { t } from "@/lib/i18n.ts";

type Use = { available: boolean; on: boolean; used: number; cap: number };

/** ตรวจสลิปลูกค้ากับธนาคาร: บันทึกทันทีที่กด (แยกจากปุ่ม "บันทึก" ของหน้าตั้งค่า) · เปิดใช้ไม่ได้ = ไม่แสดงการ์ด */
export function SlipBankSettings() {
  const [use, setUse] = useState<Use | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Use>("/shop/slip-bank")
      .then(setUse)
      .catch(() => {});
  }, []);

  async function flip(on: boolean) {
    setBusy(true);
    setError(null);
    try {
      setUse(await api<Use>("/shop/slip-bank", { method: "POST", json: { on } }));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (!use || (!use.available && !use.on)) return null;
  return (
    <section className="card stack">
      <h2>{t("ตรวจสลิปกับธนาคาร")}</h2>
      <label className="check">
        <input type="checkbox" checked={use.on} disabled={busy} onChange={(e) => flip(e.target.checked)} />
        <span className="stack" style={{ gap: 0 }}>
          <span>{t("ตรวจสลิปลูกค้ากับธนาคาร")}</span>
          <span className="small muted">{t("รู้ยอดจริง บัญชีที่เงินเข้า และเวลาโอน จับรูปแต่งยอดได้")}</span>
        </span>
      </label>
      {use.on && (
        <span className="small muted" role="status">
          {use.available
            ? use.used >= use.cap
              ? t("เดือนนี้ตรวจครบ {0} ใบแล้ว ใช้ระบบตรวจของเราแทนจนถึงสิ้นเดือน", { 0: use.cap })
              : t("เดือนนี้ตรวจแล้ว {0} จาก {1} ใบ", { 0: use.used, 1: use.cap })
            : t("ตอนนี้ตรวจกับธนาคารไม่ได้ ใช้ระบบตรวจของเราแทน")}
        </span>
      )}
      <span className="small muted">{t("ตอนนี้ร้านไม่ต้องจ่ายค่าตรวจ · ชื่อบัญชีพร้อมเพย์ต้องเป็นชื่อ-นามสกุลตรงกับธนาคาร")}</span>
      <ErrorBox message={error} />
      <div className="notice">{t("ส่งเฉพาะข้อความใน QR ของสลิปให้ SlipXPay ไม่ส่งรูป · ร้านยังกดรับออเดอร์เองทุกครั้ง")}</div>
    </section>
  );
}
