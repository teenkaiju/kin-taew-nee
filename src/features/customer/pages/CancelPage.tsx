/** ลูกค้ายกเลิกออเดอร์เอง: เลือกเหตุผล · ยังไม่จ่าย = ยกเลิกเลย · แนบสลิปแล้วแต่ร้านยังไม่รับ = ร้านโอนคืนเต็ม */
import { useEffect, useState } from "react";
import { api, baht } from "@/lib/api.ts";
import { navigate } from "@/app/router.tsx";
import { BackBar, ErrorBox, Loading } from "@/components/ui.tsx";
import { t } from "@/lib/i18n.ts";

type Data = { order: { id: string; code: string; status: string; total: number; pay_method: string; paid_claimed_at: number | null } };

const REASONS = ["สั่งผิดเมนูหรือผิดร้าน", "รอนานเกินไป", "เปลี่ยนใจแล้ว"];

/** ยกเลิกเองได้ไหม และต้องคืนเงินหรือไม่ */
export function cancelKind(o: Data["order"]): "free" | "refund" | null {
  if ((o.status === "pending_payment" || o.status === "awaiting_slip") && !o.paid_claimed_at) return "free";
  if (o.status === "slip_review" && o.pay_method !== "payshop") return "refund";
  return null;
}

export default function CancelPage({ orderId }: { orderId: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [other, setOther] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Data>(`/orders/${orderId}`)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [orderId]);

  if (!data) return error ? <ErrorBox message={error} /> : <Loading />;
  const o = data.order;
  const kind = cancelKind(o);
  const text = reason === "other" ? other.trim() : reason;

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await api(`/orders/${o.id}/cancel`, { method: "POST", json: { reason: text || undefined } });
      navigate(`/o/${o.id}`);
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <div className="phone">
      <BackBar href={`/o/${o.id}`} title={t("ยกเลิกออเดอร์")} />
      <div className="phone-body">
        <h1 style={{ margin: 0 }}>{t("ยกเลิกออเดอร์ #{0}", { 0: o.code })}</h1>
        {!kind ? (
          <div className="notice">{t("ร้านเริ่มทำแล้ว ยกเลิกเองไม่ได้ ติดต่อร้านในแชท")}</div>
        ) : (
          <>
            <div className="notice" style={kind === "refund" ? undefined : { background: "var(--line-soft)" }}>
              {kind === "refund" ? t("ร้านยังไม่รับออเดอร์นี้ ยกเลิกได้และได้เงินคืนเต็ม {0}", { 0: baht(o.total) }) : t("ยังไม่ได้จ่ายเงิน ยกเลิกได้เลย")}
            </div>
            <fieldset className="stack reason-list" style={{ gap: 8, border: 0, padding: 0, margin: 0 }}>
              <legend style={{ fontWeight: 600, marginBottom: 8 }}>{t("เหตุผลที่ยกเลิก")}</legend>
              {[...REASONS, "other"].map((r) => (
                <label key={r}>
                  <input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} />
                  {r === "other" ? t("อื่นๆ") : t(r)}
                </label>
              ))}
              {reason === "other" && (
                <input
                  className="input"
                  maxLength={120}
                  value={other}
                  onChange={(e) => setOther(e.target.value)}
                  placeholder={t("บอกร้านสั้นๆ")}
                  aria-label={t("เหตุผลอื่น")}
                  autoFocus
                />
              )}
            </fieldset>
            {kind === "refund" && (
              <div className="card stack" style={{ gap: 6 }}>
                <strong>{t("เงินคืน")}</strong>
                <span className="small">{t("ร้านจะโอนคืนตามบัญชีที่คุณกรอกในหน้าถัดไป แล้วแนบสลิปให้คุณดู")}</span>
                <ul className="small muted" style={{ margin: 0, paddingLeft: 18 }}>
                  <li>{t("ก่อนร้านรับออเดอร์: คืนเต็ม")}</li>
                  <li>{t("ร้านปฏิเสธหรือเมนูหมด: คืนเต็ม")}</li>
                  <li>{t("ร้านเริ่มทำแล้ว: ยกเลิกเองไม่ได้ ติดต่อร้านในแชท")}</li>
                </ul>
              </div>
            )}
          </>
        )}
        <ErrorBox message={error} />
      </div>
      <div className="bottom-bar">
        {kind && (
          <button className="btn danger block" disabled={busy || !reason || (reason === "other" && !other.trim())} onClick={submit}>
            {busy ? t("กำลังยกเลิก…") : kind === "refund" ? t("ยกเลิกและขอเงินคืน") : t("ยกเลิกออเดอร์")}
          </button>
        )}
        <button className="btn block" onClick={() => navigate(`/o/${o.id}`)}>
          {t("ไม่ยกเลิก")}
        </button>
      </div>
    </div>
  );
}
