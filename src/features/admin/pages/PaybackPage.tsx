import { useCallback, useEffect, useState } from "react";
import { api, baht } from "@/lib/api.ts";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { t } from "@/lib/i18n.ts";
import { Note, PageHead } from "../components/AdminLayout.tsx";
import { ask } from "../components/Ask.tsx";
import { dayMonth, whenTH } from "../lib/format.ts";

type DueOrder = { code: string; amount: number; discount_code: string | null; is_invite: boolean; created_at: number };
type ShopRow = {
  shop_id: string;
  name: string;
  promptpay_id: string;
  promptpay_name: string;
  count: number;
  amount: number;
  orders: DueOrder[];
};
type History = { id: string; shop_id: string; name: string; amount: number; order_count: number; slip_ref: string; paid_at: number; paid_by: string };
type Data = { cutoff_at: number; round_at: number; due_total: number; paid_this_month: number; shops: ShopRow[]; history: History[] };

/**
 * โอนคืนส่วนลดให้ร้าน: ลูกค้าจ่ายร้านตรง ถ้าใช้โค้ดของแอป (ชวนเพื่อน/โค้ดแอดมิน) ร้านได้เงินน้อยลง เราโอนส่วนนี้คืน
 * รอบทุกวัน 11:00 ยอดของเมื่อวาน (ตัดเที่ยงคืน) · พร้อมเพย์ร้านเห็นเฉพาะหน้านี้ และบันทึกทุกครั้งที่เปิด · ดีไซน์ AdminV2-Payback
 */
export default function PaybackPage() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(
    () =>
      api<Data>("/admin/paybacks")
        .then(setData)
        .catch((e) => setError(e.message)),
    []
  );
  useEffect(() => {
    load();
  }, [load]);

  async function record(r: ShopRow) {
    const res = await ask({
      title: t("บันทึกว่าโอนคืน {0} แล้ว?", { 0: r.name }),
      body: t("ยอด {0} จาก {1} ออเดอร์ · ร้านจะได้แจ้งเตือนและเห็นรายการในแอปร้าน", { 0: baht(r.amount), 1: r.count }),
      reason: { label: t("เลขอ้างอิงจากสลิปโอนเงิน"), required: true },
      ok: t("บันทึกการโอน"),
    });
    if (!res) return;
    setError(null);
    try {
      await api("/admin/paybacks", { method: "POST", json: { shop_id: r.shop_id, slip_ref: res.reason } });
      setDone(t("บันทึกการโอนคืน {0} แล้ว", { 0: r.name }));
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  if (!data)
    return error ? (
      <>
        <PageHead title={t("โอนคืนส่วนลดให้ร้าน")} />
        <ErrorBox message={error} />
      </>
    ) : (
      <Loading />
    );

  const now = Date.now() / 1000;
  const roundLabel = `${dayMonth(data.round_at)} 11:00`;
  return (
    <>
      <PageHead title={t("โอนคืนส่วนลดให้ร้าน")} />
      <p className="adm-help" style={{ marginTop: -8 }}>
        {t("ลูกค้าจ่ายร้านตรง ถ้าใช้โค้ดจากกินแถวนี้ ร้านได้เงินน้อยลง เราโอนส่วนนี้คืนให้ร้าน")}
      </p>
      <div className="adm-stats">
        <div className="adm-stat">
          <span className="k">{t("ค้างโอนรอบ 11:00")}</span>
          <strong className="v sm">{baht(data.due_total)}</strong>
          <span className="s">{t("{n} ร้าน", { n: data.shops.length })}</span>
        </div>
        <div className="adm-stat">
          <span className="k">{t("โอนแล้วเดือนนี้")}</span>
          <strong className="v sm">{baht(data.paid_this_month)}</strong>
        </div>
        <div className="adm-stat">
          <span className="k">{t("รอบโอน")}</span>
          <strong className="v sm">{t("ทุกวัน 11:00")}</strong>
          <span className="s">{t("ยอดของเมื่อวาน")}</span>
        </div>
      </div>
      <ErrorBox message={error} />
      {done && (
        <Note tone="info" icon="info">
          {done}
        </Note>
      )}
      <Note tone="grey" icon="lock">
        {t("พร้อมเพย์ร้านเปิดดูได้เฉพาะหน้านี้เพื่อโอนคืน ระบบบันทึกทุกครั้งที่เปิด")}
      </Note>

      <section className="adm-card tight" aria-labelledby="pb-due-h">
        <div className="adm-card-head">
          <h2 id="pb-due-h">{t("รอบโอน {0}", { 0: roundLabel })}</h2>
          {now < data.round_at && <span className="adm-tag info">{t("ยังไม่ถึงรอบ")}</span>}
        </div>
        <span className="adm-help">{t("ยอดจากออเดอร์ก่อนเที่ยงคืน {0} ที่ยังไม่ได้โอน", { 0: dayMonth(data.cutoff_at) })}</span>
        {data.shops.length === 0 ? (
          <div className="empty">{t("ไม่มียอดค้างโอน")}</div>
        ) : (
          <div className="adm-tbl-wrap">
            <table className="adm-tbl" style={{ minWidth: 680 }}>
              <thead>
                <tr>
                  <th scope="col">{t("ร้าน")}</th>
                  <th scope="col" className="r">
                    {t("โค้ดจากเรา")}
                  </th>
                  <th scope="col" className="r">
                    {t("ยอดโอน")}
                  </th>
                  <th scope="col">{t("พร้อมเพย์ร้าน")}</th>
                  <th scope="col">
                    <span className="sr-only">{t("จัดการ")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.shops.map((r) => (
                  <tr key={r.shop_id}>
                    <td>
                      <button className="adm-link-btn" aria-expanded={open === r.shop_id} onClick={() => setOpen(open === r.shop_id ? null : r.shop_id)}>
                        {r.name}
                      </button>
                    </td>
                    <td className="r">{t("{n} ใบ", { n: r.count })}</td>
                    <td className="r nw">
                      <strong>{baht(r.amount)}</strong>
                    </td>
                    <td>
                      {r.promptpay_id ? (
                        <span className="stack" style={{ gap: 0 }}>
                          <span className="nw">{r.promptpay_id}</span>
                          <span className="small muted">{r.promptpay_name}</span>
                        </span>
                      ) : (
                        <span className="adm-tag warn">{t("ร้านยังไม่ตั้งพร้อมเพย์")}</span>
                      )}
                    </td>
                    <td className="r">
                      <button className="btn sm primary" disabled={!r.promptpay_id} onClick={() => record(r)}>
                        {t("บันทึกว่าโอนแล้ว")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <span className="adm-help">{t("นับเฉพาะออเดอร์ที่ร้านยืนยันแล้ว ออเดอร์ที่ยกเลิกไม่นับ")}</span>
      </section>

      {open &&
        data.shops
          .filter((r) => r.shop_id === open)
          .map((r) => (
            <section key={r.shop_id} className="adm-card" aria-labelledby="pb-detail-h">
              <h2 id="pb-detail-h">{t("{0} · {1} ออเดอร์", { 0: r.name, 1: r.count })}</h2>
              <span className="adm-help">{t("ทุกรายการโยงกับออเดอร์ ร้านเห็นรายการเดียวกันในแอปร้าน")}</span>
              <div className="adm-lines">
                {r.orders.map((o) => (
                  <div key={o.code} className="adm-kv">
                    <span>
                      #{o.code} · {o.discount_code ?? "–"} {o.is_invite ? t("ชวนเพื่อน") : t("โค้ดแอดมิน")} · {whenTH(o.created_at)}
                    </span>
                    <strong>{baht(o.amount)}</strong>
                  </div>
                ))}
              </div>
            </section>
          ))}

      <section className="adm-card" aria-labelledby="pb-rule-h">
        <h2 id="pb-rule-h">{t("โค้ดไหนต้องโอนคืน")}</h2>
        <div className="adm-kv">
          <span>{t("เราโอนคืน")}</span>
          <span>{t("โค้ดจากกินแถวนี้: โค้ดชวนเพื่อน และโค้ดที่แอดมินสร้าง")}</span>
        </div>
        <div className="adm-kv">
          <span>{t("ไม่เกี่ยวกับเรา")}</span>
          <span>{t("โค้ดที่ร้านสร้างเองในแอปร้านค้า ร้านออกส่วนลดเอง ไม่มีการโอนคืน")}</span>
        </div>
      </section>

      <section className="adm-card tight" aria-labelledby="pb-hist-h">
        <h2 id="pb-hist-h">{t("ประวัติการโอนคืน")}</h2>
        {data.history.length === 0 ? (
          <div className="empty">{t("ยังไม่มีการโอนคืน")}</div>
        ) : (
          <div className="adm-tbl-wrap">
            <table className="adm-tbl plain" style={{ minWidth: 560 }}>
              <thead>
                <tr>
                  <th scope="col">{t("เวลา")}</th>
                  <th scope="col">{t("ร้าน")}</th>
                  <th scope="col" className="r">
                    {t("ยอด")}
                  </th>
                  <th scope="col">{t("เลขอ้างอิง")}</th>
                  <th scope="col">{t("โดย")}</th>
                </tr>
              </thead>
              <tbody>
                {data.history.map((h) => (
                  <tr key={h.id}>
                    <td className="nw">{whenTH(h.paid_at)}</td>
                    <td>{h.name}</td>
                    <td className="r nw">
                      {baht(h.amount)} <span className="small muted">({t("{n} ใบ", { n: h.order_count })})</span>
                    </td>
                    <td>{h.slip_ref}</td>
                    <td>{h.paid_by}</td>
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
