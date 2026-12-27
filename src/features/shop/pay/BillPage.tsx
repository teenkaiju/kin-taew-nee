/** บิลค่าบริการ เปิดจากลิงก์ในอีเมลหรือจากเว็บร้าน · ไม่ต้องล็อกอิน เห็นและจ่ายได้เฉพาะบิลนี้ */
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { uploadSlip } from "@/lib/image.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox, LoadError, Loading } from "@/components/ui.tsx";
import { t } from "@/lib/i18n.ts";
import BillDoc from "./BillDoc.tsx";
import { dateText, dayText, monthText, n, payBy, PayDone, PayFrame, QrPay, timeText } from "./kit.tsx";

export type Bill = {
  shop: string;
  month: string;
  orders: number;
  fee: number;
  tier: number;
  status: "unpaid" | "paid" | "overdue" | "waived";
  no: string | null;
  receipt_no: string | null;
  created_at: number;
  due_at: number;
  paid_at: number | null;
  slip_status: "pending" | "approved" | "rejected" | null;
  note: string | null;
};
export type BillData = {
  bill: Bill;
  payable: boolean;
  receiver_name: string;
  tiers: { max: number | null; fee: number }[];
  issuer: { name: string; address: string; tax_id: string };
};

/** ชื่อขั้น: "ไม่เกิน 400" · "401 ถึง 1,200" · "มากกว่า 8,000" */
export function tierName(tiers: BillData["tiers"], i: number): string {
  const max = tiers[i]?.max;
  if (i === 0) return t("ไม่เกิน {0}", { 0: n(max ?? 0) });
  const from = tiers[i - 1].max ?? 0;
  return max == null ? t("มากกว่า {0}", { 0: n(from) }) : t("{0} ถึง {1}", { 0: n(from + 1), 1: n(max) });
}

export default function BillPage({ token, doc }: { token: string; doc: boolean }) {
  const [data, setData] = useState<BillData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    setError(null);
    return api<BillData>(`/bills/${token}`)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [token]);
  useEffect(() => void load(), [load]);

  if (!data) return <main className="pay-wait">{error ? <LoadError message={error} onRetry={load} /> : <Loading />}</main>;
  const b = data.bill;
  const path = `/shop/bill/${token}`;
  if (doc) return <BillDoc data={data} back={path} />;

  async function send(f: File) {
    setError(null);
    try {
      await uploadSlip(`/bills/${token}/slip`, f);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  const open = b.status === "unpaid" || b.status === "overdue";
  const late = b.status === "overdue";
  const waiting = open && b.slip_status === "pending";
  const tier = b.tier > 0 ? tierName(data.tiers, b.tier - 1) : t("เดือนแรก");
  return (
    <PayFrame
      tone={b.status === "paid" ? "green" : late && !waiting ? "red" : "brown"}
      who={b.shop}
      site={t("กินแถวนี้ จ่ายค่าบริการ")}
      label={t("ค่าบริการ {0}", { 0: monthText(b.month) })}
      big={n(b.fee)}
      unit={t("บาท")}
      under={
        b.status === "paid"
          ? t("จ่ายแล้ว ขอบคุณ")
          : !open
            ? t("บิลนี้ไม่ต้องจ่าย")
            : late
              ? t("ครบกำหนดเมื่อ {0}", { 0: payBy(b.due_at) })
              : t("จ่ายภายใน {0}", { 0: payBy(b.due_at) })
      }
      factsTitle={t("คิดจากอะไร")}
      facts={[[t("ออเดอร์สำเร็จ"), n(b.orders)], [t("ขั้นค่าบริการ"), tier], ...(b.no ? ([[t("เลขที่บิล"), b.no]] as [string, string][]) : [])]}
    >
      {b.status === "paid" ? (
        <>
          <PayDone title={t("จ่ายแล้ว {0} บาท", { 0: n(b.fee) })}>
            {b.paid_at && <p className="pay-soft">{t("ได้รับ {0} เวลา {1} น.", { 0: dateText(b.paid_at), 1: timeText(b.paid_at) })}</p>}
          </PayDone>
          <Link href={`${path}/doc`} className="pay-btn">
            {data.issuer.name ? t("ดูใบเสร็จ") : t("ดูหลักฐานการชำระเงิน")}
          </Link>
        </>
      ) : !open ? (
        <h1>{t("บิลนี้ไม่ต้องจ่าย")}</h1>
      ) : waiting ? (
        <>
          <h1>{t("ได้รับสลิปแล้ว รอทีมงานตรวจ")}</h1>
          <div className="pay-note wait" role="status">
            <strong>{t("ไม่ต้องโอนซ้ำ")}</strong>
            <span>{late ? t("ร้านจะเปิดรับออเดอร์ได้เมื่อสลิปผ่าน") : t("ระหว่างรอ ร้านไม่ถูกปิดเพราะบิลนี้")}</span>
          </div>
          <p>{t("ตรวจเสร็จแล้วแจ้งในแอปร้าน ปิดหน้านี้ได้เลย")}</p>
        </>
      ) : (
        <>
          {late && (
            <div className="pay-note bad" role="status">
              <strong>{t("ร้านปิดรับออเดอร์ชั่วคราว")}</strong>
              <span>{t("จ่ายแล้วเปิดรับออเดอร์ได้ทันทีที่สลิปผ่าน")}</span>
            </div>
          )}
          {b.note && (
            <div className="pay-note bad">
              <strong>{t("สลิปก่อนหน้าไม่ผ่าน")}</strong>
              <span>{b.note}</span>
            </div>
          )}
          {data.payable ? (
            <>
              <h1>{t("สแกนด้วยแอปธนาคาร")}</h1>
              <ErrorBox message={error} />
              <QrPay src={`/api/bills/${token}/qr.svg`} amount={b.fee} receiver={data.receiver_name} file={`kintaewnee-bill-${b.month}`} onSlip={send} />
            </>
          ) : (
            <p>{t("ยังเปิดรับชำระไม่ได้ ทีมงานจะแจ้งอีกครั้ง ร้านยังใช้งานได้ตามปกติ")}</p>
          )}
          <Link href={`${path}/doc`} className="pay-link">
            {t("ดูใบแจ้งค่าบริการ")}
          </Link>
          <p className="pay-only pay-soft">
            {t("ขายสำเร็จ {0} ออเดอร์ อยู่ในขั้น {1} ออเดอร์", { 0: n(b.orders), 1: tier })} · {t("ออกบิล {0}", { 0: dayText(b.created_at) })}
          </p>
        </>
      )}
    </PayFrame>
  );
}
