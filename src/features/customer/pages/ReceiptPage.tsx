/** ใบเสร็จของออเดอร์ (แบบ docs/design/receipt): เงินที่จ่ายจริงรวมส่วนเพิ่มในแชท · บันทึกเป็นรูป · แชร์ */
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { cameFrom, Link } from "@/app/router.tsx";
import { LoadError, Loading } from "@/components/ui.tsx";
import { PageHead } from "@/features/customer/components/kit.tsx";
import { ReceiptActions, ReceiptPaper } from "@/features/customer/receipt/ReceiptPaper.tsx";
import { receiptView, type ReceiptData } from "@/features/customer/receipt/model.ts";
import { t } from "@/lib/i18n.ts";
import { useNeedLogin } from "@/lib/need-login.ts";

/** ใบเสร็จพร้อมปุ่ม (หน้ามือถือ และช่องขวาของจอกว้าง) */
export function ReceiptOf({ orderId, onLoad }: { orderId: string; onLoad?: (paidAt: number) => void }) {
  const [d, setD] = useState<ReceiptData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    let live = true;
    setError(null);
    api<ReceiptData>(`/orders/${orderId}`).then(
      (r) => {
        if (!live) return;
        if (r.receipt_down) return setError("เปิดใบเสร็จเก่ายังไม่ได้ตอนนี้ ลองใหม่อีกครั้ง");
        setD(r);
        if (r.receipt) onLoad?.(r.receipt.paid_at);
      },
      (e) => live && setError(e.message)
    );
    return () => void (live = false);
  }, [orderId]);
  useEffect(() => load(), [load]);

  if (error) return <LoadError message={error} onRetry={load} />;
  if (!d) return <Loading />;
  const { receipt } = d;
  if (!receipt) {
    const over = ["cancelled", "rejected"].includes(d.order.status);
    return (
      <div className="rc-none">
        <p>{over ? t("ออเดอร์นี้ไม่มีใบเสร็จ") : t("ใบเสร็จออกได้หลังร้านยืนยันเงินเข้า")}</p>
        <Link href={`/o/${d.order.id}`} className="btn">
          {t("กลับไปออเดอร์")}
        </Link>
      </div>
    );
  }
  const v = receiptView({ ...d, receipt });
  return (
    <>
      <ReceiptPaper v={v} />
      <ReceiptActions v={v} code={d.order.code} />
    </>
  );
}

export default function ReceiptPage({ orderId }: { orderId: string }) {
  useNeedLogin(`/o/${orderId}/receipt`);
  // กลับไปหน้าที่กดมา: รายการใบเสร็จ แชท หรือออเดอร์
  const [back] = useState(() => cameFrom(/^\/(account\/payments|chat\/|orders$|o\/)/) ?? `/o/${orderId}`);
  return (
    <div className="phone rc-page">
      <PageHead href={back} title={t("ใบเสร็จ")} />
      <div className="phone-body">
        <ReceiptOf orderId={orderId} />
      </div>
    </div>
  );
}
