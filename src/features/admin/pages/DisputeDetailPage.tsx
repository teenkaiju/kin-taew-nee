import { useCallback, useEffect, useState } from "react";
import { Link } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { timeTH } from "@/lib/api.ts";
import { Note, PageHead } from "../components/AdminLayout.tsx";
import { KIND, OUTCOME, SlipBox, loadDisputes, resolveDispute, type Dispute } from "../components/DisputeParts.tsx";
import { dayMonth, whenTH } from "../lib/format.ts";

/**
 * ข้อพิพาท 1 เรื่อง (แคนวาส Admin-DisputeSlip): เรื่องที่แจ้ง + ลำดับเหตุการณ์ · สลิป (เฉพาะเมื่อเจ้าของสลิปยินยอม) + ปุ่มตัดสิน
 * ไม่มียอดเงิน — แอดมินเห็นแค่สถานะ เวลา และผลตรวจที่ไม่ใช่ข้อมูลเงิน
 */
export default function DisputeDetailPage({ id, onDone }: { id: string; onDone?: () => void }) {
  const [d, setD] = useState<Dispute | null | undefined>(undefined);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const found = (await loadDisputes("open")).find((x) => x.id === id) ?? (await loadDisputes("closed")).find((x) => x.id === id);
      setD(found ?? null);
    } catch (e: any) {
      setError(e.message);
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  if (d === undefined) return error ? <ErrorBox message={error} /> : <Loading />;
  if (d === null)
    return (
      <>
        <PageHead title={t("ไม่พบเรื่องนี้")} />
        <Link href="/admin/disputes">{t("‹ กลับไปเรื่องร้องเรียน")}</Link>
      </>
    );

  const pay = d.kind === "payment_not_received";
  const open = d.status === "open";
  const [outcome, tone] = OUTCOME[d.status];

  async function decide(outcome: "ok" | "fake" | "unclear", ask: string) {
    setBusy(true);
    setError(null);
    try {
      if (await resolveDispute(d!.id, outcome, note, ask)) {
        toast(t("ปิดเรื่อง #{0} แล้ว", { 0: d!.code }));
        if (onDone) onDone();
        else await load();
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  // ลำดับเหตุการณ์จากเวลาที่ระบบเก็บ (ไม่มีข้อมูลเงิน)
  const events: [number, string][] = [];
  if (d.slip_uploaded_at) events.push([d.slip_uploaded_at, d.slip_check && !d.slip_check.qr_read ? t("ลูกค้าแนบสลิป · ระบบอ่าน QR ไม่ได้") : t("ลูกค้าแนบสลิป")]);
  events.push([d.created_at, pay ? t('ร้านกด "ไม่ได้รับเงิน"') : t('ลูกค้ากด "ยังไม่ได้รับเงินคืน"')]);
  if (d.shared_at) events.push([d.shared_at, pay ? t("ลูกค้ายินยอมให้ทีมงานดูสลิป") : t("ร้านยินยอมให้ทีมงานดูสลิปโอนคืน")]);
  if (d.resolved_at) events.push([d.resolved_at, t("ทีมงานตัดสิน: {0}", { 0: outcome })]);
  events.sort((a, b) => a[0] - b[0]);

  const warn =
    pay && d.slip_check ? [!d.slip_check.qr_read && t("อ่าน QR บนสลิปไม่ได้"), d.slip_check.uploaded_after_qr_expiry && t("แนบหลัง QR หมดอายุ")].filter(Boolean) : [];

  return (
    <>
      {!onDone && (
        <Link href={`/admin/disputes?tab=${pay ? "payment" : "refund"}`} className="adm-back">
          {t("‹ กลับไปเรื่องร้องเรียน")}
        </Link>
      )}
      <PageHead title={t("ข้อพิพาท #{0}", { 0: d.code })}>
        <span className={`adm-tag ${tone}`}>{outcome}</span>
      </PageHead>
      <ErrorBox message={error} />
      <div className="adm-split xwide">
        <section className="adm-card" aria-labelledby="case-h">
          <h2 id="case-h">{t("เรื่องที่แจ้ง")}</h2>
          <div className="adm-kv">
            <span>{t("ร้าน")}</span>
            <span>{d.shop_name}</span>
          </div>
          <div className="adm-kv">
            <span>{t("ลูกค้า")}</span>
            <span>{d.customer_name || d.customer_email}</span>
          </div>
          <div className="adm-kv">
            <span>{pay ? t("ร้านแจ้ง") : t("ลูกค้าแจ้ง")}</span>
            <span>
              {KIND[d.kind]} · {whenTH(d.created_at)}
            </span>
          </div>
          {d.note && (
            <div className="adm-kv">
              <span>{t("หมายเหตุ")}</span>
              <span>{d.note}</span>
            </div>
          )}
          <div className="adm-kv">
            <span>{t("ลูกค้าเคยสั่งสำเร็จ")}</span>
            <span>{t("{0} ครั้ง", { 0: d.customer_completed })}</span>
          </div>
          <div className="adm-kv">
            <span>{t('ร้านเคยกด "ไม่ได้รับเงิน"')}</span>
            <span>{t("{0} ครั้ง ผิด {1} ครั้ง", { 0: d.shop_reports, 1: d.false_reports })}</span>
          </div>
          {d.admin_note && (
            <div className="adm-kv">
              <span>{t("บันทึกแอดมิน")}</span>
              <span>{d.admin_note}</span>
            </div>
          )}
          <div className="stack" style={{ borderTop: "1px solid var(--line-soft)", paddingTop: 12, gap: 10 }}>
            <h2>{t("ลำดับเหตุการณ์")}</h2>
            <ol className="adm-timeline">
              {events.map(([at, label], i) => (
                <li key={i}>
                  <time>{dayMonth(at) + " " + timeTH(at)}</time>
                  {label}
                </li>
              ))}
            </ol>
          </div>
        </section>
        <section className="adm-card" aria-labelledby="slip-h">
          <div className="adm-card-head">
            <h2 id="slip-h">{pay ? t("สลิปของลูกค้า") : t("สลิปโอนคืนจากร้าน")}</h2>
            {d.shared_at ? (
              <span className="adm-tag ok">{pay ? t("ลูกค้ายินยอม {0}", { 0: whenTH(d.shared_at) }) : t("ร้านยินยอม {0}", { 0: whenTH(d.shared_at) })}</span>
            ) : (
              <span className="adm-tag">{t("ยังไม่ได้รับความยินยอม")}</span>
            )}
          </div>
          <SlipBox d={d} big />
          {warn.length > 0 && <Note tone="warn">{t("ผลตรวจอัตโนมัติ: {0} ดูรูปและเวลาโอนเองก่อนตัดสิน", { 0: warn.join(" · ") })}</Note>}
          {open && (
            <>
              <label className="field">
                {t("บันทึกของแอดมิน")}
                <input className="input" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
              </label>
              <div className="adm-actions">
                {pay ? (
                  <button className="btn" disabled={busy} onClick={() => decide("ok", t("เงินเข้าจริง: ปลดธงลูกค้า และนับว่าร้านแจ้งผิด?"))}>
                    {t("ล้างธงลูกค้า")}
                  </button>
                ) : (
                  <button className="btn" disabled={busy} onClick={() => decide("ok", t("ร้านโอนคืนจริง: ปิดเรื่องคืนเงิน?"))}>
                    {t("ร้านโอนจริง · ปิดเรื่อง")}
                  </button>
                )}
                <Link href={`/admin/support?shop=${d.shop_id}`} className="btn">
                  {t("ขอข้อมูลจากร้าน")}
                </Link>
                {pay ? (
                  <button className="btn danger" disabled={busy} onClick={() => decide("fake", t("ยืนยันสลิปปลอม: ระงับบัญชีลูกค้าทันที?"))}>
                    {t("ระงับบัญชีลูกค้า")}
                  </button>
                ) : (
                  <button className="btn danger" disabled={busy} onClick={() => decide("fake", t("ร้านยังไม่ได้โอน: ให้ร้านโอนใหม่ภายใน 24 ชม.?"))}>
                    {t("ร้านยังไม่ได้โอน · ให้โอนใหม่")}
                  </button>
                )}
              </div>
            </>
          )}
          <span className="adm-help">{t("ทีมงานเห็นสลิปเฉพาะเมื่อเจ้าของสลิปกดยินยอมและเรื่องยังเปิดอยู่ ทุกการเปิดดูถูกบันทึกในบันทึกการกระทำ")}</span>
        </section>
      </div>
    </>
  );
}
