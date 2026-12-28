/** เงิน › ตรวจสลิป: ผลตรวจกับธนาคาร 30 วัน เครดิตที่เหลือ และลูกค้าที่ส่งสลิปผิดปกติ · ไม่มียอดเงินหรือชื่อร้าน */
import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { Loading } from "../components/Skeleton.tsx";
import { PageHead } from "../components/AdminLayout.tsx";

type Row = { kind: string; result: string; n: number };
type Strike = { id: string; name: string; flagged: number; suspended: number; n: number; last_at: number; kinds: string[] };
type Data = { from: string; on: boolean; credits: number | null; rows: Row[]; strikes: Strike[] };

const KIND: [string, string][] = [
  ["order", "ออเดอร์"],
  ["rest", "ส่วนที่โอนขาด"],
  ["extra", "ส่วนเพิ่มในแชท"],
  ["refund", "ร้านโอนคืนลูกค้า"],
  ["topup", "เติม Token"],
  ["bill", "ค่าบริการ"],
];
const RESULT: [string, string][] = [
  ["ok", "ผ่าน"],
  ["amount", "ยอดไม่ตรง"],
  ["payee", "ผิดบัญชี"],
  ["time", "เวลาไม่ตรง"],
  ["not_found", "ธนาคารไม่พบรายการ"],
  ["unsure", "เทียบบัญชีผู้รับไม่ได้"],
  ["unsupported", "สลิปทรูมันนี่"],
  ["off", "ระบบธนาคารใช้ไม่ได้"],
  ["cap", "ครบจำนวนต่อเดือน"],
];
const STRIKE: Record<string, string> = { edited: "แต่งยอดในรูป", payee: "โอนเข้าบัญชีอื่น", old: "ใช้สลิปเก่า", swapped: "QR ไม่ตรงกับรูป" };
const num = (v: number) => v.toLocaleString(locale());

export default function SlipsPage() {
  const [d, setD] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<Data>("/admin/slips")
      .then(setD)
      .catch((e) => setError(e.message));
  }, []);
  if (!d) return error ? <ErrorBox message={error} /> : <Loading kind="chart" />;
  const sum = (f: (r: Row) => boolean) => d.rows.filter(f).reduce((a, r) => a + r.n, 0);
  const all = sum(() => true);
  const max = Math.max(1, ...RESULT.map(([k]) => sum((r) => r.result === k)));
  const list = RESULT.map(([k, label]) => [k, label, sum((r) => r.result === k)] as const).filter((x) => x[2] > 0);
  const kinds = KIND.map(([k, label]) => [label, sum((r) => r.kind === k), sum((r) => r.kind === k && r.result === "ok")] as const).filter((x) => x[1] > 0);
  return (
    <>
      <PageHead title={t("ตรวจสลิป")} />
      <p className="muted">{t("30 วันล่าสุด · ไม่แสดงยอดเงินหรือชื่อร้าน")}</p>
      <div className="slip-facts">
        <div>
          <span>{t("ตรวจทั้งหมด")}</span>
          <strong>{num(all)}</strong>
        </div>
        <div>
          <span>{t("ผ่าน")}</span>
          <strong>{all ? `${Math.round((sum((r) => r.result === "ok") / all) * 100)}%` : "–"}</strong>
        </div>
        <div>
          <span>{t("เครดิต SlipXPay")}</span>
          <strong>{!d.on ? t("ยังไม่ได้ต่อ") : d.credits == null ? t("ยังไม่ทราบ") : num(d.credits)}</strong>
        </div>
      </div>
      <h2>{t("ผลตรวจ")}</h2>
      {list.length ? (
        <ul className="slip-bars">
          {list.map(([k, label, n]) => (
            <li key={k}>
              <span>{t(label)}</span>
              <i aria-hidden="true" className={k === "ok" ? "ok" : undefined} style={{ width: `${Math.max(2, (n / max) * 100)}%` }} />
              <b>{num(n)}</b>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">{t("ยังไม่มีสลิปที่ตรวจกับธนาคาร")}</p>
      )}
      {kinds.length > 0 && (
        <table className="tbl slip-kinds">
          <thead>
            <tr>
              <th>{t("สลิปของ")}</th>
              <th>{t("ตรวจ")}</th>
              <th>{t("ผ่าน")}</th>
            </tr>
          </thead>
          <tbody>
            {kinds.map(([label, n, ok]) => (
              <tr key={label}>
                <td>{t(label)}</td>
                <td>{num(n)}</td>
                <td>{num(ok)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <h2>{t("ลูกค้าที่ส่งสลิปผิดปกติ")}</h2>
      <p className="muted">{t("ระบบเตือนเมื่อครบ 3 ครั้งใน 30 วัน ไม่ตั้งธงหรือระงับเอง")}</p>
      {d.strikes.length ? (
        <ul className="slip-strikes">
          {d.strikes.map((s) => (
            <li key={s.id}>
              <span>
                <strong>{s.name}</strong>
                <span className="small muted">{s.kinds.map((k) => t(STRIKE[k] ?? k)).join(" · ")}</span>
              </span>
              {s.suspended ? <span className="badge bad">{t("ระงับแล้ว")}</span> : s.flagged ? <span className="badge warn">{t("ติดธง")}</span> : null}
              <b>{t("{0} ครั้ง", { 0: num(s.n) })}</b>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">{t("ไม่มี")}</p>
      )}
      {d.strikes.length > 0 && (
        <Link href="/admin/users" className="btn">
          {t("ไปหน้าลูกค้าเพื่อตั้งธงหรือระงับ")}
        </Link>
      )}
    </>
  );
}
