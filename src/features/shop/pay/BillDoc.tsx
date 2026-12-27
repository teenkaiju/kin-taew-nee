/** ใบแจ้งค่าบริการ (ยังไม่จ่าย) หรือใบเสร็จ (จ่ายแล้ว) ขนาด A4 · บันทึกเป็น PDF ผ่านหน้าต่างพิมพ์ของเครื่อง */
import { useEffect } from "react";
import { Link } from "@/app/router.tsx";
import { t } from "@/lib/i18n.ts";
import { dateText, monthText, n, PayMark, timeText } from "./kit.tsx";
import { tierName, type BillData } from "./BillPage.tsx";

export default function BillDoc({ data, back }: { data: BillData; back: string }) {
  const { bill: b, issuer, tiers } = data;
  const paid = b.status === "paid";
  const title = !paid ? t("ใบแจ้งค่าบริการ") : issuer.name ? t("ใบเสร็จรับเงิน") : t("หลักฐานการชำระเงิน");
  // ชื่อไฟล์ PDF มาจากชื่อหน้า
  const file = [title, paid ? b.receipt_no : b.no].filter(Boolean).join(" ");
  useEffect(() => {
    const old = document.title;
    document.title = file;
    return () => void (document.title = old);
  }, [file]);
  return (
    <div className="paydoc-bg">
      <div className="paydoc-bar">
        <Link href={back}>{t("กลับ")}</Link>
        <button type="button" className="pay-btn" onClick={() => window.print()}>
          {t("พิมพ์หรือบันทึก PDF")}
        </button>
      </div>
      <article className="paydoc">
        <header>
          <div>
            <span className="paydoc-brand">
              <PayMark size={54} />
              <strong>กินแถวนี้</strong>
            </span>
            {issuer.name && <span>{issuer.name}</span>}
            {issuer.address && <span className="lines">{issuer.address}</span>}
            {issuer.tax_id && <span>{t("เลขประจำตัวผู้เสียภาษี {0}", { 0: issuer.tax_id })}</span>}
          </div>
          <div className="end">
            <h1>{title}</h1>
            {paid ? b.receipt_no && <span>{t("เลขที่ {0}", { 0: b.receipt_no })}</span> : b.no && <span>{t("เลขที่ {0}", { 0: b.no })}</span>}
            <span>{t("วันที่ {0}", { 0: dateText(paid && b.paid_at ? b.paid_at : b.created_at) })}</span>
            {paid && b.no && <span>{t("อ้างอิงบิล {0}", { 0: b.no })}</span>}
          </div>
        </header>
        <section className="paydoc-to">
          <div>
            <strong>{t("ลูกค้า")}</strong>
            <span>{b.shop}</span>
          </div>
          {paid ? (
            <span className="paydoc-stamp">{t("จ่ายแล้ว")}</span>
          ) : (
            <div className="end">
              <span>{t("จ่ายภายใน")}</span>
              <strong className="mid">{dateText(b.due_at - 1)}</strong>
            </div>
          )}
        </section>
        <table>
          <thead>
            <tr>
              <th scope="col">{t("รายการ")}</th>
              <th scope="col">{t("ออเดอร์สำเร็จ")}</th>
              <th scope="col">{t("จำนวนเงิน (บาท)")}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                {t("ค่าบริการแพลตฟอร์มรายเดือน")}
                <span>
                  {monthText(b.month)} · {b.tier > 0 ? t("ขั้น {0} ออเดอร์", { 0: tierName(tiers, b.tier - 1) }) : t("เดือนแรก")}
                </span>
              </td>
              <td>{n(b.orders)}</td>
              <td>{b.fee.toFixed(2)}</td>
            </tr>
          </tbody>
        </table>
        <div className="paydoc-total">
          <strong>{paid ? t("ยอดที่ได้รับ") : t("ยอดที่ต้องจ่าย")}</strong>
          <strong className="sum">{b.fee.toFixed(2)}</strong>
        </div>
        {paid ? (
          <dl className="paydoc-how">
            <dt>{t("วิธีจ่าย")}</dt>
            <dd>{t("โอนพร้อมเพย์")}</dd>
            {b.paid_at && (
              <>
                <dt>{t("ยืนยันรับเงิน")}</dt>
                <dd>{t("{0} เวลา {1} น.", { 0: dateText(b.paid_at), 1: timeText(b.paid_at) })}</dd>
              </>
            )}
          </dl>
        ) : (
          <section className="paydoc-tiers">
            <strong>{t("ค่าบริการแต่ละขั้น")}</strong>
            <ul>
              {tiers.map((x, i) => (
                <li key={i} className={i === b.tier - 1 ? "on" : ""}>
                  <span>{t("{0} ออเดอร์", { 0: tierName(tiers, i) })}</span>
                  <span>{t("{0} บาท", { 0: n(x.fee) })}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <footer>{t("เอกสารนี้ไม่ใช่ใบกำกับภาษี · ออกโดยระบบ · สอบถามได้ที่แชทแอดมินในเว็บร้านค้า")}</footer>
      </article>
    </div>
  );
}
