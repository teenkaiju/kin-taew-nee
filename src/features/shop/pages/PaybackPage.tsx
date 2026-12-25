import { useEffect, useState } from "react";
import { api, baht, timeTH } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { locale, t } from "@/lib/i18n.ts";

type Due = { code: string; platform_discount: number; discount_code: string | null; is_invite: boolean; in_next_round: boolean; created_at: number };
type Data = {
  next_round_at: number;
  due_amount: number;
  today_amount: number;
  orders: Due[];
  history: { id: string; amount: number; order_count: number; cutoff_at: number; slip_ref: string; paid_at: number }[];
};
const day = (sec: number) => new Date(sec * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short" });

/** ส่วนลดจากโค้ดของแอป (ชวนเพื่อน/โค้ดแอดมิน) ที่กินแถวนี้โอนคืนให้ร้าน ทุกวัน 11:00 ยอดของเมื่อวาน */
export default function PaybackPage() {
  const [d, setD] = useState<Data | null>(() => last("/shop/payback"));
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetchRecent<Data>("/shop/payback")
      .then(setD)
      .catch((e) => setError(e.message));
  }, []);
  return (
    <div className="stack" style={{ gap: 16, maxWidth: 720 }}>
      <h1 style={{ fontSize: 26 }}>{t("ยอดโอนคืนจากแอป")}</h1>
      <p className="small muted" style={{ margin: 0 }}>
        {t("ลูกค้าใช้โค้ดของกินแถวนี้ (ชวนเพื่อน หรือโค้ดจากแอป) ร้านรับเงินน้อยลงเท่าส่วนลด เราโอนส่วนนี้คืนเข้าพร้อมเพย์ร้านทุกวัน 11:00")}
      </p>
      <ErrorBox message={error} />
      {!d ? (
        !error && <Loading />
      ) : (
        <>
          <section className="card stack">
            <div className="row between wrap">
              <span className="small muted">{t("รอบ {0} 11:00", { 0: day(d.next_round_at) })}</span>
              <strong style={{ fontSize: 22 }}>{baht(d.due_amount)}</strong>
            </div>
            {d.today_amount > 0 && <span className="small muted">{t("ของวันนี้ {0} จะโอนในรอบถัดไป", { 0: baht(d.today_amount) })}</span>}
            {d.orders.length === 0 ? (
              <span className="small muted">{t("ยังไม่มีออเดอร์ที่ใช้โค้ดของแอป")}</span>
            ) : (
              <div className="stack" style={{ gap: 6 }}>
                {d.orders.map((o) => (
                  <div key={o.code} className="row between small">
                    <span>
                      #{o.code} · {o.is_invite ? t("ชวนเพื่อน") : (o.discount_code ?? t("โค้ดจากแอป"))} · {day(o.created_at)} {timeTH(o.created_at)}
                    </span>
                    <strong>{baht(o.platform_discount)}</strong>
                  </div>
                ))}
              </div>
            )}
          </section>
          <span className="small muted">{t("โค้ดที่ร้านสร้างเองไม่อยู่ในยอดนี้ ร้านออกส่วนลดเอง")}</span>
          <h2 className="shop-h2">{t("โอนแล้ว")}</h2>
          {d.history.length === 0 ? (
            <div className="card soft">{t("ยังไม่มีการโอนคืน")}</div>
          ) : (
            <div className="shop-table">
              <table className="tbl" style={{ minWidth: 420 }}>
                <thead>
                  <tr>
                    <th>{t("วันที่โอน")}</th>
                    <th>{t("ยอด")}</th>
                    <th>{t("เลขอ้างอิง")}</th>
                  </tr>
                </thead>
                <tbody>
                  {d.history.map((h) => (
                    <tr key={h.id}>
                      <td>
                        {day(h.paid_at)} {timeTH(h.paid_at)}
                      </td>
                      <td>
                        {baht(h.amount)} <span className="muted">({t("{n} ออเดอร์", { n: h.order_count })})</span>
                      </td>
                      <td className="muted">{h.slip_ref}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
