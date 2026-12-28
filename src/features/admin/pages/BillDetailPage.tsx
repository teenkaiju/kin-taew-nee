/** บิลค่าบริการรายใบ (แคนวาส AD-Bill): ยอด สลิป เลื่อนกำหนด ยกเว้น และส่งให้ร้าน */
import { PhotoButton } from "@/components/PhotoViewer.tsx";
import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { platformSlipLine, toneColor, type StoredSlipCheck } from "@/lib/slip-check.ts";
import { Icon } from "../components/AdminLayout.tsx";
import { ask } from "../components/Ask.tsx";
import { askFeePaid, askFeeReject } from "../lib/money-ask.ts";
import { dayMonth, whenTH } from "../lib/format.ts";

type Bill = {
  id: string;
  shop_id: string;
  shop_name: string;
  month: string;
  completed_orders: number;
  fee: number;
  status: string;
  free: number;
  due_at: number;
  paid_at: number | null;
  created_at: number;
  slip_status: string | null;
  slip_at: number | null;
  has_slip: boolean;
  check: StoredSlipCheck | null;
  admin_note: string | null;
  bill_no: string | null;
  pay_url: string | null;
};
type Data = { bill: Bill; past: { id: string; month: string; completed_orders: number; fee: number; status: string; free: number }[]; now: number };
const n = (v: number) => v.toLocaleString(locale());
const mon = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString(locale(), { month: "short", year: "2-digit", timeZone: "UTC" });
export const billState = (b: { status: string; free: number; slip_status?: string | null }): [string, string] =>
  b.free
    ? ["", t("ช่วงใช้ฟรี")]
    : b.status === "paid"
      ? ["ok", t("จ่ายแล้ว")]
      : b.status === "waived"
        ? ["", t("ยกเว้น")]
        : b.slip_status === "pending"
          ? ["warn", t("ตรวจสลิป")]
          : b.status === "overdue"
            ? ["bad", t("เลยกำหนด")]
            : ["warn", t("รอจ่าย")];

export default function BillDetailPage({ id }: { id: string }) {
  const [d, setD] = useState<Data | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = () =>
    api<Data>(`/admin/fees/${id}`)
      .then((r) => (setD(r), setError(null)))
      .catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, [id]);
  const back = (
    <Link href="/admin/billing" className="adm-back">
      <Icon name="back" size={20} /> {t("ค่าบริการ")}
    </Link>
  );
  if (!d)
    return (
      <>
        {back}
        {error ? <ErrorBox message={error} /> : <Loading kind="detail" />}
      </>
    );
  const b = d.bill;
  const open = !b.free && (b.status === "unpaid" || b.status === "overdue");
  const [tone, label] = billState(b);
  async function act(path: string, json: unknown, done: string) {
    setBusy(true);
    try {
      await api(`/admin/fees/${id}/${path}`, { method: "POST", json });
      toast(done);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const [check, checkTone] = b.check ? platformSlipLine(b.check) : [null, "ok" as const];
  return (
    <>
      {back}
      <div className="adm-head">
        <div className="stack" style={{ gap: 4 }}>
          <h1>{t("บิล {0} ของ{1}", { 0: mon(b.month), 1: b.shop_name })}</h1>
          <span className="adm-muted">
            {b.bill_no && `${t("เลขที่ {0}", { 0: b.bill_no })} · `}
            {t("ออกวันที่ {0}", { 0: dayMonth(b.created_at) })}
          </span>
        </div>
        <span className={`adm-tag ${tone}`}>
          {label}
          {b.status === "overdue" && b.slip_status !== "pending" && ` ${t("{0} วัน", { 0: Math.max(1, Math.ceil((d.now - b.due_at) / 86400)) })}`}
        </span>
      </div>
      <ErrorBox message={error} />
      <div className="adm-make">
        <section className="adm-sheet" aria-labelledby="sum-h">
          <h2 id="sum-h" className="adm-muted" style={{ fontWeight: 400, fontSize: 16, marginBottom: -14 }}>
            {open ? t("ยอดที่ต้องจ่าย") : t("ยอดบิล")}
          </h2>
          <strong className="adm-huge">{b.free ? t("ฟรี") : t("{0} บาท", { 0: n(b.fee) })}</strong>
          <dl className="adm-dl">
            <div>
              <dt>{t("ออเดอร์สำเร็จ")}</dt>
              <dd>{t("{0} ออเดอร์", { 0: n(b.completed_orders) })}</dd>
            </div>
            {!b.free && (
              <div>
                <dt>{b.paid_at ? t("จ่ายเมื่อ") : t("จ่ายได้ถึง")}</dt>
                <dd>{b.paid_at ? whenTH(b.paid_at) : dayMonth(b.due_at - 1)}</dd>
              </div>
            )}
            <div>
              <dt>{t("ร้าน")}</dt>
              <dd>
                <Link href={`/admin/shop/${b.shop_id}`}>{b.shop_name}</Link>
              </dd>
            </div>
          </dl>
          {open && (
            <>
              <strong className="lab">{t("ส่งบิลให้ร้าน")}</strong>
              <div className="adm-actions">
                <button className="btn primary" disabled={busy} onClick={() => act("tell", {}, t("ส่งในแชทร้านแล้ว"))}>
                  {t("ส่งในแชทร้าน")}
                </button>
                {b.pay_url && (
                  <button
                    className="btn"
                    onClick={() =>
                      navigator.clipboard.writeText(b.pay_url!).then(
                        () => toast(t("คัดลอกลิงก์แล้ว")),
                        () => setError(t("คัดลอกไม่ได้ ลองอีกครั้ง"))
                      )
                    }
                  >
                    {t("คัดลอกลิงก์จ่ายเงิน")}
                  </button>
                )}
              </div>
              <span className="adm-help">{t("ข้อความในแชทบอกยอดและกำหนด ไม่มีลิงก์จ่าย เพราะขึ้นในแอปร้านด้วย")}</span>
            </>
          )}
        </section>
        <div className="stack" style={{ gap: 12, minWidth: 0 }}>
          {b.has_slip && (
            <section className="adm-section" aria-labelledby="slip-h">
              <h2 id="slip-h">{t("สลิปที่ร้านส่ง")}</h2>
              <div className="adm-slipside">
                <PhotoButton
                  src={`/api/admin/fees/${id}/slip`}
                  alt={t("สลิปของ {0}", { 0: b.shop_name })}
                  title={t("สลิปของ {0}", { 0: b.shop_name })}
                  at={b.slip_at}
                  label={t("ดูสลิปรูปใหญ่")}
                >
                  <img src={`/api/admin/fees/${id}/slip`} alt={t("สลิปของ {0}", { 0: b.shop_name })} />
                </PhotoButton>
                <span>
                  <strong>{t("{0} บาท", { 0: n(b.fee) })}</strong>
                  {b.slip_at && <span className="adm-muted">{t("ส่งเมื่อ {0}", { 0: whenTH(b.slip_at) })}</span>}
                  {check && <span style={{ color: toneColor(checkTone) }}>{check}</span>}
                </span>
              </div>
            </section>
          )}
          {open && (
            <>
              <div className="adm-actions">
                <button
                  className="btn primary"
                  disabled={busy}
                  onClick={async () => (await askFeePaid(b.shop_name, b.fee)) && act("paid", {}, t("บิลของ {0} จ่ายแล้ว", { 0: b.shop_name }))}
                >
                  {t("เงินเข้าแล้ว")}
                </button>
                {b.slip_status === "pending" && (
                  <button
                    className="btn danger"
                    disabled={busy}
                    onClick={async () => {
                      const r = await askFeeReject(b.shop_name);
                      if (r) act("reject", { note: r.reason }, t("แจ้งร้าน {0} แล้ว", { 0: b.shop_name }));
                    }}
                  >
                    {t("ไม่พบเงิน")}
                  </button>
                )}
              </div>
              <button
                className="btn"
                disabled={busy}
                onClick={async () =>
                  (await ask({ title: t("เลื่อนกำหนด 7 วัน?"), body: t("ถ้าร้านถูกปิดรับออเดอร์เพราะบิลนี้ จะเปิดรับได้ทันที"), ok: t("เลื่อนกำหนด") })) &&
                  act("extend", {}, t("เลื่อนกำหนดแล้ว"))
                }
              >
                {t("เลื่อนกำหนด 7 วัน")}
              </button>
              <button
                className="btn"
                disabled={busy}
                onClick={async () =>
                  (await ask({ title: t("ยกเว้นค่าบริการของ {0}?", { 0: b.shop_name }), body: t("ร้านไม่ต้องจ่ายบิลนี้ {0}฿", { 0: n(b.fee) }), ok: t("ยกเว้นบิลนี้") })) &&
                  act("waive", {}, t("ยกเว้นค่าบริการของ {0} แล้ว", { 0: b.shop_name }))
                }
              >
                {t("ยกเว้นบิลเดือนนี้")}
              </button>
            </>
          )}
          {b.pay_url && (
            <a className="btn" href={`${b.pay_url}/doc`} target="_blank" rel="noreferrer">
              {b.status === "paid" ? t("ดูใบเสร็จ") : t("ดูใบแจ้ง")}
            </a>
          )}
        </div>
      </div>
      <section className="adm-section" aria-labelledby="past-h">
        <h2 id="past-h">{t("บิลอื่นของร้านนี้")}</h2>
        {!d.past.length ? (
          <span className="adm-muted">{t("ยังไม่มีบิลอื่น")}</span>
        ) : (
          <div className="adm-tbl-wrap">
            <table className="adm-tbl fit">
              <thead>
                <tr>
                  <th scope="col">{t("เดือน")}</th>
                  <th scope="col">{t("ออเดอร์")}</th>
                  <th scope="col">{t("ยอด")}</th>
                  <th scope="col">{t("สถานะ")}</th>
                </tr>
              </thead>
              <tbody>
                {d.past.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Link className="adm-name" href={`/admin/bill/${p.id}`}>
                        {mon(p.month)}
                      </Link>
                    </td>
                    <td>{n(p.completed_orders)}</td>
                    <td>{p.free ? t("ฟรี") : t("{0} บาท", { 0: n(p.fee) })}</td>
                    <td>
                      <span className={`adm-tag ${billState(p)[0]}`}>{billState(p)[1]}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
