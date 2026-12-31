/** ใบเสร็จบนจอกว้าง: รายการซ้าย ใบเสร็จขวา · ยังไม่ได้เลือก = เปิดใบล่าสุดของเดือนให้ */
import { useState } from "react";
import { ReceiptList } from "@/features/customer/pages/PaymentsPage.tsx";
import { ReceiptOf } from "@/features/customer/pages/ReceiptPage.tsx";
import { bkkMonth } from "@/features/customer/receipt/model.ts";
import { t } from "@/lib/i18n.ts";
import { useNeedLogin } from "@/lib/need-login.ts";
import { WideFrame } from "./WideFrame.tsx";

export default function WideReceipts({ path, orderId }: { path: string; orderId?: string }) {
  useNeedLogin(path);
  // เปิดใบเสร็จตรง ๆ (จากออเดอร์หรือแชท): รายการแสดงเดือนของใบนั้น · ผู้ใช้เลือกเดือนเองแล้วไม่เปลี่ยนให้อีก
  const [month, setMonth] = useState<string | null>(null);
  const [ids, setIds] = useState<string[]>([]);
  const shown = orderId ?? ids[0];
  return (
    <WideFrame path="/account/payments" fixed>
      <div className="rc-wide">
        <div className="rc-side">
          <h1>{t("ใบเสร็จ")}</h1>
          <ReceiptList month={month ?? bkkMonth(Date.now() / 1000)} onMonth={setMonth} picked={shown} onRows={setIds} />
        </div>
        <div className="rc-main">{shown && <ReceiptOf key={shown} orderId={shown} onLoad={(at) => setMonth((m) => m ?? bkkMonth(at))} />}</div>
      </div>
    </WideFrame>
  );
}
