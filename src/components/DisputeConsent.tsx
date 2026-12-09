import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";

/** ข้อพิพาทเรื่องเงิน: ให้เจ้าของสลิปกดยินยอมให้แอดมินดูสลิปเฉพาะเรื่องนี้ */
export function DisputeConsent({ orderId }: { orderId: string }) {
  const [d, setD] = useState<{ kind: string; slip_shared: boolean; can_share: boolean } | null>(null);
  const load = useCallback(
    () =>
      api(`/orders/${orderId}/dispute`)
        .then((r: any) => setD(r.dispute))
        .catch(() => {}),
    [orderId]
  );
  useEffect(() => {
    load();
  }, [load]);
  if (!d) return null;
  return (
    <div className="card stack" style={{ background: "var(--warn-bg)", border: 0 }}>
      <strong style={{ color: "var(--warn)" }}>{d.kind === "payment_not_received" ? t("ร้านแจ้งว่าไม่ได้รับเงิน") : t("ลูกค้าแจ้งว่ายังไม่ได้เงินคืน")}</strong>
      <span className="small">{t("แอดมินกำลังตรวจเรื่องนี้ แอดมินมองไม่เห็นข้อมูลเงินของคุณ เว้นแต่คุณยินยอมให้ดูสลิปของออเดอร์นี้เท่านั้น")}</span>
      {d.slip_shared ? (
        <span className="small" style={{ color: "var(--ok)" }}>
          {t("✓ ยินยอมให้แอดมินดูสลิปแล้ว (หมดสิทธิ์ดูเมื่อปิดเรื่อง)")}
        </span>
      ) : d.can_share ? (
        <button
          className="btn"
          onClick={() => confirm(t("ให้แอดมินดูสลิปของออเดอร์นี้เพื่อตัดสินเรื่องนี้?")) && api(`/orders/${orderId}/dispute/share-slip`, { method: "POST" }).then(load)}
        >
          {t("ยินยอมให้แอดมินดูสลิป")}
        </button>
      ) : null}
    </div>
  );
}
