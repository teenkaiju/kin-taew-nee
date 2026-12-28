/** สลิปเติม Token หรือสลิปค่าบริการ 1 ใบ ในหน้าวันนี้: เห็นรูปและผลตรวจ แล้วกดตัดสินได้เลย */
import { PhotoButton } from "@/components/PhotoViewer.tsx";
import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "./Skeleton.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { platformSlipLine, toneColor } from "@/lib/slip-check.ts";
import { toast } from "@/lib/motion.tsx";
import { askFeePaid, askFeeReject, askTopupReject } from "../lib/money-ask.ts";
import { whenTH } from "../lib/format.ts";
import type { BillingData } from "../pages/BillingPage.tsx";
import { Note, PageHead } from "./AdminLayout.tsx";

const n = (v: number) => v.toLocaleString(locale());

export function MoneyTask({ kind, id, onDone }: { kind: "topup" | "bill"; id: string; onDone: () => void }) {
  const [data, setData] = useState<BillingData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<BillingData>("/admin/billing")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  async function act(path: string, json: unknown, done: string) {
    setBusy(true);
    setError(null);
    try {
      await api(path, { method: "POST", json });
      toast(done);
      onDone();
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  }

  if (!data) return error ? <ErrorBox message={error} /> : <Loading />;
  const topup = kind === "topup" ? data.topups.find((x) => x.id === id && x.status === "pending") : undefined;
  const bill = kind === "bill" ? data.fees.find((x) => x.id === id) : undefined;
  const row = topup ?? bill;
  if (!row) return <div className="empty">{t("เรื่องนี้จัดการไปแล้ว")}</div>;
  const amount = topup ? topup.amount : bill!.fee;
  // บาทที่ต้องเข้าบัญชี (มีส่วนลดเติม Token = น้อยกว่าจำนวน Token)
  const pay = topup ? topup.pay : amount;
  const [label, tone] = topup ? platformSlipLine(topup.check) : [null, "ok" as const];
  const slip = topup ? `/api/admin/topups/${id}/slip` : `/api/admin/fees/${id}/slip`;

  return (
    <>
      <PageHead title={topup ? t("เติม {0} Token", { 0: n(amount) }) : t("ค่าบริการ {0}฿", { 0: n(amount) })} />
      <span className="adm-muted">
        {row.shop_name}
        {topup ? ` · ${t("แนบสลิป {0}", { 0: whenTH(topup.slip_uploaded_at) })}` : ""}
      </span>
      <ErrorBox message={error} />
      <div className="adm-slipview">
        <PhotoButton src={slip} alt={t("สลิปของ {0}", { 0: row.shop_name })} title={t("สลิปของ {0}", { 0: row.shop_name })} label={t("ดูสลิปรูปใหญ่")}>
          <img src={slip} alt={t("สลิปของ {0}", { 0: row.shop_name })} />
        </PhotoButton>
        <div className="stack" style={{ gap: 12, minWidth: 0 }}>
          <div className="adm-kv">
            <span>{t("ยอดที่ต้องได้")}</span>
            <strong>{n(pay)}฿</strong>
          </div>
          {topup?.promo && (
            <div className="adm-kv">
              <span>{t("ส่วนลด")}</span>
              <span>{topup.promo}</span>
            </div>
          )}
          {label && (
            <div className="adm-kv">
              <span>{t("ตรวจอัตโนมัติ")}</span>
              <span style={{ color: toneColor(tone) }}>{label}</span>
            </div>
          )}
          <Note tone="warn" icon="warn">
            {t("เปิดแอปธนาคารดูว่าเงิน {0}฿ เข้าแล้วจริง ก่อนกดยืนยัน", { 0: n(pay) })}
          </Note>
        </div>
      </div>
      <div className="adm-actions">
        <button
          className="btn primary"
          disabled={busy}
          onClick={async () => {
            if (topup) return act(`/admin/topups/${id}/approve`, {}, t("เติม {0} token ให้ {1} แล้ว", { 0: n(amount), 1: row.shop_name }));
            if (await askFeePaid(row.shop_name, amount)) act(`/admin/fees/${id}/paid`, {}, t("บิลของ {0} จ่ายแล้ว", { 0: row.shop_name }));
          }}
        >
          {topup ? t("เงินเข้าแล้ว · เพิ่ม Token") : t("เงินเข้าแล้ว")}
        </button>
        <button
          className="btn danger"
          disabled={busy}
          onClick={async () => {
            const r = topup ? await askTopupReject(row.shop_name) : await askFeeReject(row.shop_name);
            if (!r) return;
            if (topup) act(`/admin/topups/${id}/reject`, { note: r.reason }, t("แจ้งร้าน {0} ว่าสลิปไม่ผ่านแล้ว", { 0: row.shop_name }));
            else act(`/admin/fees/${id}/reject`, { note: r.reason }, t("แจ้งร้าน {0} แล้ว", { 0: row.shop_name }));
          }}
        >
          {t("เงินไม่เข้า")}
        </button>
      </div>
    </>
  );
}
