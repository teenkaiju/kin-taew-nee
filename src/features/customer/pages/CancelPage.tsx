/** ลูกค้ายกเลิกออเดอร์เอง: เลือกเหตุผล · ยังไม่จ่าย = ยกเลิกเลย · แนบสลิปแล้วแต่ร้านยังไม่รับ = ร้านโอนคืนเต็ม */
import { useEffect, useState } from "react";
import { api, baht } from "@/lib/api.ts";
import { navigate } from "@/app/router.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { Note, PageHead } from "@/features/customer/components/kit.tsx";
import { t } from "@/lib/i18n.ts";
import { useNeedLogin } from "@/lib/need-login.ts";

type Data = { order: { id: string; code: string; status: string; total: number; pay_method: string; paid_claimed_at: number | null } };

const REASONS = ["สั่งผิดเมนูหรือผิดร้าน", "รอนานเกินไป", "เปลี่ยนใจแล้ว"];

/** ยกเลิกเองได้ไหม และต้องคืนเงินหรือไม่ */
export function cancelKind(o: Data["order"]): "free" | "refund" | null {
  if ((o.status === "pending_payment" || o.status === "awaiting_slip") && !o.paid_claimed_at) return "free";
  // ออเดอร์ฟรี: ไม่มีเงินให้คืน
  if (o.status === "slip_review" && o.total === 0) return "free";
  if (o.status === "slip_review" && o.pay_method !== "payshop") return "refund";
  return null;
}

export default function CancelPage({ orderId }: { orderId: string }) {
  useNeedLogin(`/o/${orderId}/cancel`);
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
    <div className="phone order-page">
      <PageHead href={`/o/${o.id}`} title={t("ยกเลิกออเดอร์ #{0}", { 0: o.code })} />
      <div className="phone-body cancel-page">
        {!kind ? (
          <Note tone="warn">{t("ร้านเริ่มทำแล้ว ยกเลิกเองไม่ได้ ติดต่อร้านในแชท")}</Note>
        ) : (
          <>
            <Note tone={kind === "refund" ? "ok" : "grey"}>
              {kind === "refund"
                ? t("ร้านยังไม่รับออเดอร์นี้ ยกเลิกได้และได้เงินคืนเต็ม {0}", { 0: baht(o.total) })
                : o.total === 0
                  ? t("ร้านยังไม่รับออเดอร์นี้ ยกเลิกได้เลย")
                  : t("ยังไม่ได้จ่ายเงิน ยกเลิกได้เลย")}
            </Note>
            <fieldset className="stack" style={{ gap: 8, border: 0, padding: 0, margin: 0 }}>
              <legend className="cancel-legend">{t("เหตุผลที่ยกเลิก")}</legend>
              {[...REASONS, "other"].map((r) => (
                <label key={r} className={`radio-card${reason === r ? " on" : ""}`}>
                  <input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} />
                  <span style={{ fontSize: 15, flex: 1 }}>{r === "other" ? t("อื่นๆ") : t(r)}</span>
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
              <div className="stack" style={{ gap: 8 }}>
                <h2 style={{ margin: "4px 0 0", fontSize: 16 }}>{t("เงินคืน")}</h2>
                <span className="small muted" style={{ lineHeight: 1.55 }}>
                  {t("ร้านจะโอนคืนตามบัญชีที่คุณกรอกในหน้าถัดไป แล้วแนบสลิปให้คุณดู")}
                </span>
                <div className="policy-box">
                  <span>{t("ก่อนร้านรับออเดอร์: คืนเต็ม")}</span>
                  <span>{t("ร้านปฏิเสธหรือเมนูหมด: คืนเต็ม")}</span>
                  <span>{t("ร้านเริ่มทำแล้ว: ยกเลิกเองไม่ได้ ติดต่อร้านในแชท")}</span>
                </div>
              </div>
            )}
          </>
        )}
        <ErrorBox message={error} />
      </div>
      <div className="bottom-bar">
        {kind && (
          <button className="btn danger block lg" disabled={busy || !reason || (reason === "other" && !other.trim())} onClick={submit}>
            {busy ? t("กำลังยกเลิก…") : kind === "refund" ? t("ยกเลิกและขอเงินคืน") : t("ยกเลิกออเดอร์")}
          </button>
        )}
        <button className="btn block text-brand" onClick={() => navigate(`/o/${o.id}`)}>
          {t("ไม่ยกเลิก")}
        </button>
      </div>
    </div>
  );
}
