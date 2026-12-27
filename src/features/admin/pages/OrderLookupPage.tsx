import { useState } from "react";
import { api, METHOD_TH, STATUS_TH } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { dayTime } from "@/components/SupportThread.tsx";
import { t } from "@/lib/i18n.ts";
import { span } from "../components/Overview.tsx";
import { Note, PageHead } from "../components/AdminLayout.tsx";

type Found = {
  id: string;
  code: string;
  status: string;
  method: string;
  pay_method: string;
  queue_no: number | null;
  created_at: number;
  slip_uploaded_at: number | null;
  paid_claimed_at: number | null;
  paid_at: number | null;
  updated_at: number;
  pickup_at: number | null;
  reject_reason: string | null;
  cancel_reason: string | null;
  shop_id: string;
  shop_name: string;
  shop_phone: string | null;
  customer_id: string;
  customer_name: string;
  customer_email: string;
  verify_mode: number;
  suspended_at: number | null;
  customer_nth: number;
  refund_status: string | null;
  platform_code: string | null;
  disputes: { id: string; kind: string; status: string; created_at: number }[];
};

const DONE = ["preparing", "ready", "delivering", "delivered", "served", "completed"];
const REFUND: Record<string, string> = {
  awaiting_info: "รอลูกค้าส่งบัญชี",
  awaiting_transfer: "รอร้านโอนคืน",
  sent: "ร้านโอนคืนแล้ว รอลูกค้ายืนยัน",
  disputed: "ลูกค้าแจ้งยังไม่ได้เงินคืน",
  done: "คืนเงินเรียบร้อย",
};

/** ค้นหาออเดอร์ด้วยรหัส: เห็นสถานะ เวลา ร้าน ลูกค้า — ไม่เห็นยอดเงิน รายการอาหาร หรือสลิป · ทุกครั้งที่ค้นเจอถูกบันทึก */
export default function OrderLookupPage() {
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get("code") ?? "");
  const [order, setOrder] = useState<Found | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function find(e?: { preventDefault(): void }) {
    e?.preventDefault();
    const c = code.trim().replace(/^#/, "");
    if (c.length < 4) return setError(t("พิมพ์รหัสออเดอร์อย่างน้อย 4 ตัว เช่น UDKCV"));
    setBusy(true);
    try {
      const r = await api<{ order: Found }>(`/admin/orders/by-code/${encodeURIComponent(c)}`);
      setOrder(r.order);
      setError(null);
    } catch (err: any) {
      setOrder(null);
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const o = order;
  const slipAt = o ? (o.slip_uploaded_at ?? o.paid_claimed_at) : null;
  const waitingSlip = o?.status === "slip_review" && slipAt != null;

  return (
    <div className="stack" style={{ gap: 16, maxWidth: 640 }}>
      <PageHead title={t("ค้นหาออเดอร์")} />
      <Note tone="grey" icon="lock">
        {t("ใช้ตอบลูกค้าหรือร้านที่ติดต่อมา · เห็นสถานะและเวลาเท่านั้น ไม่เห็นยอดเงิน รายการอาหาร หรือสลิป · การค้นหาถูกบันทึกในบันทึกการกระทำ")}
      </Note>
      <form className="row" style={{ gap: 8 }} onSubmit={find}>
        <label className="sr-only" htmlFor="order-code">
          {t("รหัสออเดอร์")}
        </label>
        <input
          id="order-code"
          className="input"
          style={{ flex: 1, minWidth: 0, textTransform: "uppercase", letterSpacing: 1 }}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder={t("รหัสออเดอร์ เช่น #UDKCV")}
          autoComplete="off"
          autoCapitalize="characters"
          inputMode="text"
        />
        <button className="btn primary" disabled={busy}>
          {t("ค้นหา")}
        </button>
      </form>
      <ErrorBox message={error} />
      {o && (
        <section className="adm-card">
          <div className="adm-card-head">
            <strong style={{ fontSize: 18 }}>
              #{o.code}
              {o.queue_no != null && <span className="muted"> · {t("คิว {0}", { 0: String(o.queue_no).padStart(2, "0") })}</span>}
            </strong>
            <span className={`adm-tag lg ${["cancelled", "rejected"].includes(o.status) ? "bad" : o.status === "completed" ? "ok" : "warn"}`}>
              {STATUS_TH[o.status] ?? o.status}
            </span>
          </div>
          <div className="small">
            {o.shop_name} · {METHOD_TH[o.method] ?? o.method} · {t("สั่ง {0}", { 0: dayTime(o.created_at) })}
            {o.shop_phone && <> · {o.shop_phone}</>}
          </div>
          <div className="small">
            {t("ลูกค้า")}: <Link href={`/admin/users?id=${o.customer_id}`}>{o.customer_name}</Link> ({o.customer_email}) ·{" "}
            {t("ออเดอร์ที่ {0} ของลูกค้า", { 0: o.customer_nth })}
            {o.suspended_at ? <span className="adm-tag bad">{t("ถูกระงับ")}</span> : o.verify_mode ? <span className="adm-tag warn">{t("โดนธง")}</span> : null}
          </div>
          {o.platform_code && <div className="small">{t("ใช้โค้ด {0}", { 0: o.platform_code })}</div>}
          <ol className="timeline">
            <li className="done">
              <span>{t("สั่งออเดอร์")}</span>
              <span className="small muted">{dayTime(o.created_at)}</span>
            </li>
            <li className={slipAt ? "done" : ""}>
              <span>{o.pay_method === "payshop" ? t("ลูกค้ากดจ่ายที่ร้าน") : t("แนบสลิป")}</span>
              <span className="small muted">{slipAt ? dayTime(slipAt) : "–"}</span>
            </li>
            <li className={o.paid_at ? "done" : waitingSlip ? "late" : ""}>
              <span>{t("ร้านยืนยันเงินเข้า")}</span>
              <span className="small muted">{o.paid_at ? dayTime(o.paid_at) : waitingSlip ? t("ค้าง {0}", { 0: span(Date.now() / 1000 - slipAt!) }) : "–"}</span>
            </li>
            <li className={DONE.slice(1).includes(o.status) ? "done" : ""}>
              <span>{t("ร้านทำเสร็จ / ส่ง")}</span>
              <span className="small muted">{DONE.slice(1).includes(o.status) ? STATUS_TH[o.status] : "–"}</span>
            </li>
            {["cancelled", "rejected"].includes(o.status) && (
              <li className="late">
                <span>{STATUS_TH[o.status]}</span>
                <span className="small muted">
                  {dayTime(o.updated_at)}
                  {(o.reject_reason || o.cancel_reason) && ` · ${o.reject_reason ?? o.cancel_reason}`}
                </span>
              </li>
            )}
          </ol>
          {o.refund_status && <div className="notice">{t("คืนเงิน: {0}", { 0: t(REFUND[o.refund_status] ?? o.refund_status) })}</div>}
          {o.disputes.length > 0 && (
            <div className="notice">
              {t("มีเรื่องร้องเรียน {0} เรื่อง", { 0: o.disputes.length })} ·{" "}
              <Link href={`/admin/disputes/${o.disputes[o.disputes.length - 1].id}`}>{t("ดูเรื่องร้องเรียน")}</Link>
            </div>
          )}
          <div className="row wrap">
            <Link className="btn primary" href={`/admin/support?user=${o.customer_id}`}>
              {t("ทักลูกค้า")}
            </Link>
            <Link className="btn" href={`/admin/support?shop=${o.shop_id}`}>
              {t("ทักร้าน")}
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
