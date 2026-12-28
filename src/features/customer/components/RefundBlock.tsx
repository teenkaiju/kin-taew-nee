import { PhotoButton } from "@/components/PhotoViewer.tsx";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { api, baht } from "@/lib/api.ts";
import { ErrorBox } from "@/components/ui.tsx";
import { t } from "@/lib/i18n.ts";
import { Link } from "@/app/router.tsx";
import { Icon, Note } from "@/features/customer/components/kit.tsx";
import { useSession } from "@/app/session.tsx";

export type CustomerRefund = {
  id: string;
  amount: number;
  reason: string;
  status: "awaiting_info" | "awaiting_transfer" | "sent" | "done" | "disputed";
  channel: "promptpay" | "bank" | null;
  account_hint: string | null;
  has_slip: boolean;
  bank_check?: "ok" | "account" | null;
  deadline_at: number | null;
};

/** บัญชีรับเงินคืนที่บันทึกไว้ (API ส่งแค่เลขแบบปิดบางส่วน) */
export type SavedRefundAccount = {
  channel: "promptpay" | "bank";
  bank: string | null;
  account_name: string;
  account_hint: string | null;
  updated_at: number;
};

const BANKS = ["กสิกรไทย", "ไทยพาณิชย์", "กรุงเทพ", "กรุงไทย", "กรุงศรี", "ทหารไทยธนชาต", "ออมสิน", "ธ.ก.ส.", "อื่น ๆ"];

function hoursLeft(deadline: number | null) {
  if (!deadline) return null;
  const h = Math.max(0, Math.round((deadline - Date.now() / 1000) / 3600));
  return h;
}

export default function RefundBlock({
  orderId,
  shopId,
  refund,
  onChange,
  children,
}: {
  orderId: string;
  shopId?: string;
  refund: CustomerRefund;
  onChange: () => void;
  children?: ReactNode;
}) {
  const [channel, setChannel] = useState<"promptpay" | "bank">("promptpay");
  const [accountNo, setAccountNo] = useState("");
  const [accountName, setAccountName] = useState("");
  const [bank, setBank] = useState(BANKS[0]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [disputeNote, setDisputeNote] = useState("");
  // บันทึกไว้ใช้ครั้งหน้า (ปิดไว้ก่อน) · มีบัญชีที่บันทึกไว้ → เลือกใช้บัญชีนั้นเป็นค่าเริ่มต้น
  const { me } = useSession();
  const canSave = Boolean(me?.user && !me.user.is_demo);
  const [save, setSave] = useState(false);
  const [saved, setSaved] = useState<SavedRefundAccount | null>(null);
  const [useSaved, setUseSaved] = useState(false);
  const needInfo = refund.status === "awaiting_info";

  useEffect(() => {
    if (!needInfo || !canSave) return;
    let alive = true;
    api<{ saved: SavedRefundAccount | null }>("/account/refund-account")
      .then((r) => {
        if (!alive || !r.saved) return;
        setSaved(r.saved);
        setUseSaved(true);
        // เปลี่ยนไปกรอกบัญชีอื่น: เติมช่องทาง ธนาคาร ชื่อบัญชีไว้ให้ (เลขบัญชีกรอกใหม่)
        setChannel(r.saved.channel);
        if (r.saved.bank) setBank(r.saved.bank);
        setAccountName(r.saved.account_name);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [needInfo, canSave]);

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
    const json = useSaved && saved ? { use_saved: true } : { channel, account_no: accountNo, account_name: accountName, bank, save: canSave && save };
    run(() => api(`/orders/${orderId}/refund-info`, { method: "POST", json }));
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
      <>
        <form id={`refund-form-${orderId}`} className="stack refund-form" onSubmit={submit}>
          <div className="refund-hero">
            <span className="ic">
              <Icon name="x" size={30} />
            </span>
            <h2>{refund.reason}</h2>
            <span className="muted">{t("คุณจะได้เงินคืน {0}", { 0: baht(refund.amount) })}</span>
            <span className="small muted">{t("ร้านต้องโอนคืนภายใน 24 ชม. หลังได้ข้อมูล")}</span>
          </div>
          {useSaved && saved ? (
            <>
              <h2 style={{ fontSize: 16 }}>{t("รับเงินคืนทางไหน")}</h2>
              <div className="radio-card on">
                <Icon name="check" size={20} />
                <span className="stack" style={{ gap: 0, flex: 1 }}>
                  <span style={{ fontSize: 15 }}>
                    {saved.channel === "bank" ? `${t("บัญชีธนาคาร")} · ${t(saved.bank ?? "")}` : t("พร้อมเพย์")} {saved.account_hint}
                  </span>
                  <span className="small muted">{saved.account_name}</span>
                  <span className="small muted">{t("บัญชีที่บันทึกไว้")}</span>
                </span>
              </div>
              <button type="button" className="btn text-brand" style={{ alignSelf: "flex-start" }} onClick={() => setUseSaved(false)}>
                {t("ใช้บัญชีอื่น")}
              </button>
            </>
          ) : (
            <>
              <h2 style={{ fontSize: 16 }}>{t("รับเงินคืนทางไหน")}</h2>
              <div role="radiogroup" aria-label={t("ช่องทางรับเงินคืน")} className="stack" style={{ gap: 8 }}>
                {(["promptpay", "bank"] as const).map((ch) => (
                  <label key={ch} className={`radio-card${channel === ch ? " on" : ""}`}>
                    <input type="radio" name="refund-channel" checked={channel === ch} onChange={() => setChannel(ch)} />
                    <span className="stack" style={{ gap: 0, flex: 1 }}>
                      <span style={{ fontSize: 15 }}>{ch === "promptpay" ? t("พร้อมเพย์") : t("บัญชีธนาคาร")}</span>
                      {ch === "promptpay" && <span className="small muted">{t("เบอร์โทรหรือเลขบัตรประชาชน")}</span>}
                    </span>
                  </label>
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
                <input
                  className="input"
                  required
                  inputMode="numeric"
                  placeholder={channel === "promptpay" ? "08x-xxx-xxxx" : undefined}
                  value={accountNo}
                  onChange={(e) => setAccountNo(e.target.value)}
                />
                <span className="small muted">{t("เข้ารหัสไว้ และลบเมื่อได้รับเงินแล้ว")}</span>
              </label>
              <label className="field">
                {t("ชื่อบัญชี")}
                <input className="input" required value={accountName} onChange={(e) => setAccountName(e.target.value)} placeholder={t("ชื่อ-นามสกุล ตามบัญชี")} />
              </label>
              {canSave && (
                <label className="check">
                  <input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} />
                  {saved ? t("บันทึกไว้ใช้ครั้งหน้า (แทนบัญชีเดิม)") : t("บันทึกไว้ใช้ครั้งหน้า")}
                </label>
              )}
              {canSave && save && <span className="small muted">{t("เก็บแบบเข้ารหัสในบัญชีของคุณ ลบได้ที่หน้าบัญชี")}</span>}
              {saved && (
                <button type="button" className="btn text-brand" style={{ alignSelf: "flex-start" }} onClick={() => setUseSaved(true)}>
                  {t("ใช้บัญชีที่บันทึกไว้ {0}", { 0: saved.account_hint ?? "" })}
                </button>
              )}
            </>
          )}
          <Note icon="lock">{t("ร้านเห็นข้อมูลนี้เฉพาะตอนโอนคืนออเดอร์นี้ และระบบลบทิ้งเมื่อปิดเรื่อง")}</Note>
          <ErrorBox message={error} />
        </form>
        {children}
        <div className="bottom-bar">
          <button type="submit" form={`refund-form-${orderId}`} className="btn primary block lg" disabled={busy}>
            {t("ส่งให้ร้านโอนคืน")}
          </button>
          {shopId && (
            <Link href={`/s/${shopId}`} className="btn text-brand">
              {t("เลือกเมนูอื่นจากร้านนี้")}
            </Link>
          )}
        </div>
      </>
    );

  if (refund.status === "awaiting_transfer")
    return (
      <>
        {header}
        <Note icon="clock">
          {t("ส่งข้อมูลแล้ว:")} {refund.channel === "bank" ? t("บัญชีธนาคาร") : t("พร้อมเพย์")} {refund.account_hint} {t("· รอร้านโอนและแนบสลิป")}
        </Note>
        {children}
      </>
    );

  if (refund.status === "sent")
    return (
      <>
        <div className="stack" style={{ gap: 2 }}>
          <span className="muted" style={{ fontSize: 14 }}>
            {t("ร้านแจ้งว่าโอนคืนแล้ว")}
          </span>
          <span style={{ fontSize: 28, fontWeight: 600 }}>{baht(refund.amount)}</span>
          {refund.account_hint && (
            <span className="small muted">{t("เข้า{0} {1}", { 0: refund.channel === "bank" ? t("บัญชีธนาคาร") : t("พร้อมเพย์"), 1: refund.account_hint })}</span>
          )}
        </div>
        {refund.has_slip && (
          <PhotoButton className="refund-slip" src={`/api/orders/${orderId}/refund-slip`} alt={t("สลิปโอนคืนจากร้าน")} title={t("สลิปโอนคืนจากร้าน")}>
            <img src={`/api/orders/${orderId}/refund-slip`} alt={t("สลิปโอนคืนจากร้าน (แตะเพื่อขยาย)")} />
          </PhotoButton>
        )}
        {refund.bank_check === "ok" && <Note icon="check">{t("ธนาคารยืนยันว่าโอนเข้าบัญชีที่คุณให้ไว้แล้ว")}</Note>}
        {refund.bank_check === "account" && <Note icon="x">{t("ธนาคารแจ้งว่าปลายทางไม่ตรงกับบัญชีที่คุณให้ไว้ เช็กเงินเข้าก่อนกดยืนยัน")}</Note>}
        <Note icon="clock">{t("ถ้าไม่กดภายใน 3 วัน ระบบจะถือว่าได้รับแล้ว แล้วลบเลขบัญชีของคุณออกจากระบบ")}</Note>
        <div className="line-card stack" style={{ gap: 10 }}>
          <strong style={{ fontSize: 15 }}>{t("ยังไม่ได้รับเงิน?")}</strong>
          <label className="field">
            {t("เล่าให้ทีมงานฟัง")}
            <textarea
              className="input"
              rows={3}
              maxLength={500}
              placeholder={t("เช่น เช็กแอปธนาคารแล้วไม่มีเงินเข้า")}
              value={disputeNote}
              onChange={(e) => setDisputeNote(e.target.value)}
            />
          </label>
        </div>
        <ErrorBox message={error} />
        {children}
        <div className="bottom-bar">
          <button className="btn primary block lg" disabled={busy} onClick={() => run(() => api(`/orders/${orderId}/refund-received`, { method: "POST" }))}>
            {t("ได้รับเงินคืนแล้ว")}
          </button>
          <button
            className="btn block lg"
            disabled={busy}
            onClick={() =>
              confirm(t("แจ้งแอดมินว่ายังไม่ได้รับเงินคืน?")) &&
              run(() => api(`/orders/${orderId}/refund-not-received`, { method: "POST", json: { note: disputeNote } }))
            }
          >
            {t("ยังไม่ได้รับ ส่งให้ทีมงาน")}
          </button>
        </div>
      </>
    );

  return (
    <>
      {header}
      <div className={`badge ${refund.status === "done" ? "ok" : "warn"}`} style={{ alignSelf: "flex-start" }}>
        {refund.status === "done" ? t("คืนเงินเรียบร้อย") : t("แอดมินกำลังตรวจสอบเรื่องคืนเงิน")}
      </div>
      {children}
    </>
  );
}
