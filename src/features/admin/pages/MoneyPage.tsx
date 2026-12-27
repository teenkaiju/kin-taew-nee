/** เงิน › ภาพรวม (แคนวาส AD-Money): เงินเข้าแพลตฟอร์ม 6 เดือน และเรื่องเงินที่ต้องทำ · ไม่มียอดขายของร้าน */
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { PageHead } from "../components/AdminLayout.tsx";
import { ask } from "../components/Ask.tsx";

type M = { month: string; fees: number; tokens: number };
type Data = {
  month: string;
  months: M[];
  discount: number;
  gift_tokens: number;
  due: { bills: number; bills_baht: number; bill_slips: number; slips: number };
};
const n = (v: number) => v.toLocaleString(locale());
const name = (m: string, o: Intl.DateTimeFormatOptions = { month: "short" }) =>
  new Date(`${m}-15T12:00:00Z`).toLocaleDateString(locale(), { ...o, timeZone: "UTC" });
export async function remindBills(done: () => void, fail: (m: string) => void) {
  if (!(await ask({ title: t("เตือนร้านที่ยังไม่จ่าย?"), body: t("ร้านได้ข้อความในแชทและแจ้งเตือน ส่งได้วันละครั้ง"), ok: t("ส่งเตือน") }))) return;
  try {
    const r = await api<{ n: number }>("/admin/bills/remind", { method: "POST" });
    toast(t("เตือนแล้ว {0} บิล", { 0: r.n }));
    done();
  } catch (e: any) {
    fail(e.message);
  }
}

export default function MoneyPage({ payback }: { payback: number }) {
  const [d, setD] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    api<Data>("/admin/money")
      .then(setD)
      .catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);
  if (!d) return error ? <ErrorBox message={error} /> : <Loading kind="chart" />;
  const total = (m: M) => m.fees + m.tokens;
  const cur = d.months[d.months.length - 1];
  const prev = d.months[d.months.length - 2];
  const max = Math.max(1, ...d.months.map(total));
  function csv() {
    const rows = [["เดือน", "ค่าบริการ (บาท)", "เติม Token (บาท)", "รวม (บาท)"], ...d!.months.map((m) => [m.month, m.fees, m.tokens, total(m)])];
    const url = URL.createObjectURL(new Blob(["\ufeff" + rows.map((r) => r.join(",")).join("\r\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `kintaewnee-money-${d!.month}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const todo: { key: string; main: string; sub?: string; act: any }[] = [];
  if (d.due.bills)
    todo.push({
      key: "bills",
      main: t("{0} บิลยังไม่จ่าย", { 0: d.due.bills }),
      sub: t("รวม {0} บาท", { 0: n(d.due.bills_baht) }),
      act: (
        <button className="btn" onClick={() => remindBills(load, setError)}>
          {t("ส่งเตือน")}
        </button>
      ),
    });
  if (d.due.bill_slips)
    todo.push({
      key: "bs",
      main: t("สลิปค่าบริการรอตรวจ {0} ใบ", { 0: d.due.bill_slips }),
      act: (
        <Link className="btn" href="/admin/billing">
          {t("ดูสลิป")}
        </Link>
      ),
    });
  if (d.due.slips)
    todo.push({
      key: "ts",
      main: t("สลิปเติม Token รอตรวจ {0} ใบ", { 0: d.due.slips }),
      act: (
        <Link className="btn" href="/admin/topups">
          {t("ดูสลิป")}
        </Link>
      ),
    });
  if (payback)
    todo.push({
      key: "pb",
      main: t("โอนคืนส่วนลดให้ {0} ร้าน", { 0: payback }),
      sub: t("รอบ 11:00 น."),
      act: (
        <Link className="btn" href="/admin/payback">
          {t("ไปโอนคืน")}
        </Link>
      ),
    });
  return (
    <>
      <PageHead title={t("ภาพรวมเงิน")} />
      <ErrorBox message={error} />
      <div className="adm-make">
        <section className="adm-sheet" aria-labelledby="in-h">
          <div className="adm-card-head" style={{ alignItems: "flex-start" }}>
            <div>
              <h2 id="in-h" className="adm-muted" style={{ fontWeight: 400, fontSize: 16 }}>
                {t("รับเดือนนี้")}
              </h2>
              <strong className="adm-huge">{t("{0} บาท", { 0: n(total(cur)) })}</strong>
              <div className={total(cur) >= total(prev) ? "adm-good" : "adm-muted"}>{t("เดือนก่อน {0} บาท", { 0: n(total(prev)) })}</div>
            </div>
            <ul className="adm-legend">
              <li>
                <i style={{ background: "#9a3412" }} /> {t("ค่าบริการ")}
              </li>
              <li>
                <i style={{ background: "#d97745" }} /> {t("เติม Token")}
              </li>
            </ul>
          </div>
          <div className="adm-stack" aria-hidden="true">
            {d.months.map((m) => (
              <div
                key={m.month}
                title={`${name(m.month, { month: "long", year: "numeric" })}: ${t("ค่าบริการ")} ${n(m.fees)} · ${t("เติม Token")} ${n(m.tokens)}`}
              >
                <b>{n(total(m))}</b>
                {m.tokens > 0 && <i style={{ "--v": m.tokens / max, background: "#d97745" } as CSSProperties} />}
                {m.fees > 0 && <i style={{ "--v": m.fees / max, background: "#9a3412" } as CSSProperties} />}
                <span>{name(m.month)}</span>
              </div>
            ))}
          </div>
          <div className="sr-only">
            <table>
              <caption>{t("เงินเข้า 6 เดือน")}</caption>
              <tbody>
                {d.months.map((m) => (
                  <tr key={m.month}>
                    <th scope="row">{name(m.month, { month: "long", year: "numeric" })}</th>
                    <td>{t("ค่าบริการ {0} บาท เติม Token {1} บาท", { 0: n(m.fees), 1: n(m.tokens) })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="adm-section" aria-labelledby="flow-h">
          <h2 id="flow-h">{t("เงินเข้าและออก {0}", { 0: name(d.month) })}</h2>
          <dl className="adm-dl">
            {(
              [
                [t("ค่าบริการที่จ่ายแล้ว"), t("{0} บาท", { 0: n(cur.fees) })],
                [t("เติม Token"), t("{0} บาท", { 0: n(cur.tokens) })],
                [t("ส่วนลดจากโค้ดแจกลูกค้า"), t("{0} บาท", { 0: d.discount ? `−${n(d.discount)}` : 0 })],
                [t("Token ที่แถมให้ร้าน"), t("{0} Token", { 0: n(d.gift_tokens) })],
              ] as const
            ).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
            <div>
              <dt>{t("เหลือหลังหักส่วนลด")}</dt>
              <dd style={{ fontSize: 20, fontWeight: 700 }}>{t("{0} บาท", { 0: n(total(cur) - d.discount) })}</dd>
            </div>
          </dl>
          <button type="button" className="btn" style={{ alignSelf: "flex-start" }} onClick={csv}>
            {t("ส่งออก CSV")}
          </button>
        </section>
      </div>
      <section className="adm-section" aria-labelledby="todo-h">
        <h2 id="todo-h">{t("ต้องทำ")}</h2>
        {!todo.length ? (
          <div className="empty">{t("ไม่มีเรื่องเงินค้าง")}</div>
        ) : (
          <ul className="adm-rows">
            {todo.map((x) => (
              <li key={x.key}>
                <span>
                  <strong>{x.main}</strong>
                  {x.sub && <span className="adm-muted">{x.sub}</span>}
                </span>
                {x.act}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
