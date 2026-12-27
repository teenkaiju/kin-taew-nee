/** บิลค่าบริการ เปิดจากลิงก์ในอีเมลหรือปุ่มในเว็บร้าน · ไม่ต้องล็อกอิน เห็นและจ่ายได้เฉพาะบิลนี้ */
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api.ts";
import { uploadSlip } from "@/lib/image.ts";
import { ErrorBox, LoadError, Loading } from "@/components/ui.tsx";
import { locale, t } from "@/lib/i18n.ts";

type Bill = {
  shop: string;
  month: string;
  orders: number;
  fee: number;
  status: "unpaid" | "paid" | "overdue" | "waived";
  due_at: number;
  paid_at: number | null;
  slip_status: "pending" | "approved" | "rejected" | null;
  note: string | null;
};
type Data = { bill: Bill; payable: boolean; receiver_name: string };

const n = (v: number) => v.toLocaleString(locale());
const day = (sec: number) => new Date(sec * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short", timeZone: "Asia/Bangkok" });
const monthName = (m: string) => new Date(`${m}-15T00:00:00`).toLocaleDateString(locale(), { month: "long", year: "numeric" });

export default function BillPage({ token }: { token: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const load = useCallback(() => {
    setError(null);
    api<Data>(`/bills/${token}`)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [token]);
  useEffect(load, [load]);

  async function send(f: File) {
    setBusy(true);
    setError(null);
    try {
      await uploadSlip(`/bills/${token}/slip`, f);
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
      if (file.current) file.current.value = "";
    }
  }

  if (!data)
    return (
      <main className="bill">
        <div className="bill-body">{error ? <LoadError message={error} onRetry={load} /> : <Loading />}</div>
      </main>
    );
  const b = data.bill;
  const open = b.status === "unpaid" || b.status === "overdue";
  const checking = open && b.slip_status === "pending";
  return (
    <main className="bill">
      <header className="bill-head">
        <span>{b.shop}</span>
        <h1>{t("ค่าบริการ {0}", { 0: monthName(b.month) })}</h1>
        <strong>{t("{0} บาท", { 0: n(b.fee) })}</strong>
        <span>{t("ขายสำเร็จ {0} ออเดอร์", { 0: n(b.orders) })}</span>
      </header>
      <div className="bill-body">
        {!open ? (
          <div className="bill-state ok" role="status">
            <h2>{b.status === "paid" ? t("จ่ายแล้ว") : t("บิลนี้ไม่ต้องจ่าย")}</h2>
            {b.paid_at && <span>{t("ได้รับเมื่อ {0} ขอบคุณครับ", { 0: day(b.paid_at) })}</span>}
          </div>
        ) : checking ? (
          <div className="bill-state" role="status">
            <h2>{t("ได้รับสลิปแล้ว รอทีมงานตรวจ")}</h2>
            <span>{t("ไม่ต้องโอนซ้ำ ระหว่างรอร้านไม่ถูกซ่อน")}</span>
          </div>
        ) : (
          <>
            {b.status === "overdue" && <p className="bill-warn">{t("เลยกำหนดแล้ว จ่ายแล้วร้านกลับมาเปิดรับออเดอร์ทันที")}</p>}
            {b.note && <p className="bill-warn">{t("สลิปก่อนหน้าไม่ผ่าน: {0}", { 0: b.note })}</p>}
            {data.payable ? (
              <>
                <h2>{t("สแกนด้วยแอปธนาคาร")}</h2>
                <img className="bill-qr" src={`/api/bills/${token}/qr.svg`} alt={t("QR พร้อมเพย์ {0} บาท", { 0: b.fee })} width={240} height={240} />
                <p>
                  {t("ชื่อผู้รับต้องเป็น")} <strong>{data.receiver_name}</strong>
                </p>
                <p className="bill-hint">{b.status === "overdue" ? t("ครบกำหนดไปแล้วเมื่อ {0}", { 0: day(b.due_at) }) : t("จ่ายได้ถึง {0}", { 0: day(b.due_at) })}</p>
                <input ref={file} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && send(e.target.files[0])} />
                <button type="button" className="bill-go" disabled={busy} onClick={() => file.current?.click()}>
                  {busy ? t("กำลังส่งสลิป…") : t("โอนแล้ว แนบสลิป")}
                </button>
              </>
            ) : (
              <p>{t("ยังเปิดรับชำระไม่ได้ ทีมงานจะแจ้งอีกครั้ง ร้านยังใช้งานได้ตามปกติ")}</p>
            )}
          </>
        )}
        <ErrorBox message={error} />
      </div>
    </main>
  );
}
