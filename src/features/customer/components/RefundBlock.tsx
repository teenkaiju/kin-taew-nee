import { useState, type FormEvent } from "react";
import { api, baht } from "@/lib/api.ts";
import { ErrorBox } from "@/components/ui.tsx";
import { t } from "@/lib/i18n.ts";

export type CustomerRefund = {
  id: string;
  amount: number;
  reason: string;
  status: "awaiting_info" | "awaiting_transfer" | "sent" | "done" | "disputed";
  channel: "promptpay" | "bank" | null;
  account_hint: string | null;
  has_slip: boolean;
  deadline_at: number | null;
};

const BANKS = ["กสิกรไทย", "ไทยพาณิชย์", "กรุงเทพ", "กรุงไทย", "กรุงศรี", "ทหารไทยธนชาต", "ออมสิน", "ธ.ก.ส.", "อื่น ๆ"];

function hoursLeft(deadline: number | null) {
  if (!deadline) return null;
  const h = Math.max(0, Math.round((deadline - Date.now() / 1000) / 3600));
  return h;
}

export default function RefundBlock({ orderId, refund, onChange }: { orderId: string; refund: CustomerRefund; onChange: () => void }) {
  const [channel, setChannel] = useState<"promptpay" | "bank">("promptpay");
  const [accountNo, setAccountNo] = useState("");
  const [accountName, setAccountName] = useState("");
  const [bank, setBank] = useState(BANKS[0]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      onChange();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    run(() => api(`/orders/${orderId}/refund-info`, { method: "POST", json: { channel, account_no: accountNo, account_name: accountName, bank } }));
  }

  const header = (
    <div className="card stack" style={{ background: "var(--bad-bg)", border: 0, gap: 4 }}>
      <span style={{ color: "var(--bad)" }}>{refund.reason}</span>
      <strong style={{ fontSize: 26, color: "#7f1d1d" }}>
        {t("คืน")} {baht(refund.amount)}
      </strong>
      {refund.status === "awaiting_transfer" && (
        <span className="small" style={{ color: "var(--bad)" }}>
          {t("ร้านต้องโอนคืนภายใน")} {hoursLeft(refund.deadline_at)} {t("ชม.")}
        </span>
      )}
    </div>
  );

  if (refund.status === "awaiting_info")
    return (
      <form className="stack" onSubmit={submit}>
        {header}
        <h2>{t("รับเงินคืนทางไหน")}</h2>
        <div className="row">
          {(["promptpay", "bank"] as const).map((ch) => (
            <button
              key={ch}
              type="button"
              className={`option${channel === ch ? " on" : ""}`}
              style={{ minHeight: 48, justifyContent: "center" }}
              aria-pressed={channel === ch}
              onClick={() => setChannel(ch)}
            >
              {ch === "promptpay" ? t("พร้อมเพย์") : t("บัญชีธนาคาร")}
            </button>
          ))}
        </div>
        {channel === "bank" && (
          <label className="field">
            {t("ธนาคาร")}
            <select className="input" value={bank} onChange={(e) => setBank(e.target.value)}>
              {BANKS.map((b) => (
                <option key={b} value={b}>
                  {t(b)}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="field">
          {channel === "promptpay" ? t("เบอร์โทรหรือเลขบัตรที่ผูกพร้อมเพย์") : t("เลขบัญชี")}
          <input className="input" required inputMode="numeric" value={accountNo} onChange={(e) => setAccountNo(e.target.value)} />
        </label>
        <label className="field">
          {t("ชื่อบัญชี")}
          <input className="input" required value={accountName} onChange={(e) => setAccountName(e.target.value)} placeholder={t("ชื่อ-นามสกุล ตามบัญชี")} />
        </label>
        <div className="card soft small" style={{ color: "var(--ink-2)" }}>
          {t("ร้านเห็นข้อมูลนี้เฉพาะตอนโอนคืนออเดอร์นี้ และระบบลบทิ้งเมื่อปิดเรื่อง")}
        </div>
        <ErrorBox message={error} />
        <button className="btn primary block" disabled={busy}>
          {t("ส่งข้อมูลให้ร้าน")}
        </button>
      </form>
    );

  if (refund.status === "awaiting_transfer")
    return (
      <div className="stack">
        {header}
        <div className="card small">
          {t("ส่งข้อมูลแล้ว:")} {refund.channel === "bank" ? t("บัญชีธนาคาร") : t("พร้อมเพย์")} {refund.account_hint} {t("· รอร้านโอนและแนบสลิป")}
        </div>
      </div>
    );

  if (refund.status === "sent")
    return (
      <div className="stack">
        {header}
        <strong>{t("ร้านโอนคืนแล้ว เช็กในแอปธนาคารของคุณ")}</strong>
        {refund.has_slip && <img className="slip-img" src={`/api/orders/${orderId}/refund-slip`} alt={t("สลิปโอนคืนจากร้าน")} />}
        <ErrorBox message={error} />
        <button className="btn primary block" disabled={busy} onClick={() => run(() => api(`/orders/${orderId}/refund-received`, { method: "POST" }))}>
          {t("ได้รับเงินคืนแล้ว")}
        </button>
        <button
          className="btn danger"
          disabled={busy}
          onClick={() => confirm(t("แจ้งแอดมินว่ายังไม่ได้รับเงินคืน?")) && run(() => api(`/orders/${orderId}/refund-not-received`, { method: "POST" }))}
        >
          {t("ยังไม่ได้รับเงิน")}
        </button>
        <span className="small muted">{t("ถ้าไม่กดภายใน 3 วัน ระบบจะปิดเรื่องให้อัตโนมัติ")}</span>
      </div>
    );

  return (
    <div className="stack">
      {header}
      <div className={`badge ${refund.status === "done" ? "ok" : "warn"}`} style={{ alignSelf: "flex-start" }}>
        {refund.status === "done" ? t("คืนเงินเรียบร้อย") : t("แอดมินกำลังตรวจสอบเรื่องคืนเงิน")}
      </div>
    </div>
  );
}
