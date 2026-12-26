import { useState } from "react";
import { api } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";

/** QR หมดอายุและยังไม่ได้โอน: ขอใหม่ในออเดอร์เดิม ราคาเดิม (POST /orders/:id/new-qr) · โอนไปแล้วให้แนบสลิป ไม่ต้องขอใหม่ */
export function NewQr({ orderId, onDone, className = "btn" }: { orderId: string; onDone: () => unknown; className?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function ask() {
    setBusy(true);
    setError(null);
    try {
      await api(`/orders/${orderId}/new-qr`, { method: "POST", json: {} });
      await onDone();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button type="button" className={className} disabled={busy} onClick={ask}>
        {busy ? t("กำลังขอ QR…") : t("ยังไม่ได้โอน ขอ QR ใหม่")}
      </button>
      {error && (
        <span className="small" role="alert" style={{ color: "var(--bad, #991b1b)" }}>
          {error}
        </span>
      )}
    </>
  );
}
