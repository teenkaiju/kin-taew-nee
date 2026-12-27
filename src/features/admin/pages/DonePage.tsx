/** วันนี้ › จบแล้ว: เรื่องที่ตัดสินไปใน 30 วัน */
import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { t, translated } from "@/lib/i18n.ts";
import { PageHead } from "../components/AdminLayout.tsx";
import { TASK_LABEL, taskKey, type TaskKind } from "../lib/tasks.ts";
import { whenTH } from "../lib/format.ts";
import { monthYear } from "./AllShopsPage.tsx";

type Done = { kind: TaskKind; id: string; shop: string; note: string | null; result: string; at: number };
const RESULT: Record<string, [string, string]> = {
  resolved_ok: ["ข้อมูลถูกต้อง", "ok"],
  resolved_fake: ["ผิดจริง", "bad"],
  closed_unclear: ["สรุปไม่ได้", ""],
  approved: ["ผ่าน", "ok"],
  rejected: ["ไม่ผ่าน", "bad"],
  closed: ["ปิดเรื่อง", ""],
  paid: ["จ่ายแล้ว", "ok"],
};
const NAME = translated(Object.fromEntries(Object.entries(RESULT).map(([k, v]) => [k, v[0]])));
/** ดูรายละเอียดได้ที่ไหน (แบนเนอร์และสลิปไม่มีหน้าของตัวเอง) */
const href = (d: Done) =>
  d.kind === "refund" || d.kind === "payment"
    ? `/admin/disputes/${d.id}`
    : d.kind === "silent"
      ? `/admin/problems/${d.id}`
      : d.kind === "shop"
        ? `/admin/shop/${d.id}`
        : null;

export default function DonePage() {
  const [rows, setRows] = useState<Done[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<{ done: Done[] }>("/admin/tasks/done")
      .then((r) => setRows(r.done))
      .catch((e) => setError(e.message));
  }, []);
  if (!rows) return error ? <ErrorBox message={error} /> : <Loading />;
  return (
    <>
      <PageHead title={t("จบแล้ว")} />
      {rows.length === 0 ? (
        <div className="empty">{t("ยังไม่มีเรื่องที่จบใน 30 วันนี้")}</div>
      ) : (
        <div className="adm-tbl-wrap">
          <table className="adm-tbl fit">
            <thead>
              <tr>
                <th scope="col">{t("เรื่อง")}</th>
                <th scope="col">{t("ผล")}</th>
                <th scope="col">{t("เมื่อ")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => {
                const to = href(d);
                const [, tone] = RESULT[d.result] ?? ["", ""];
                return (
                  <tr key={taskKey(d)}>
                    <td>
                      {to ? (
                        <Link className="row-btn" href={to}>
                          {TASK_LABEL[d.kind]}
                        </Link>
                      ) : (
                        <strong>{TASK_LABEL[d.kind]}</strong>
                      )}
                      <div className="adm-muted">
                        {d.shop}
                        {d.note ? ` · ${d.kind === "topup" ? `${d.note} Token` : d.kind === "bill" ? monthYear(d.note) : `#${d.note}`}` : ""}
                      </div>
                    </td>
                    <td>
                      <span className={`adm-tag ${tone}`}>{NAME[d.result] ?? d.result}</span>
                    </td>
                    <td className="nw adm-muted">{whenTH(d.at)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <span className="adm-help">
        {t("ย้อนหลัง 30 วัน · ใครทำอะไรดูได้ใน")} <Link href="/admin/audit">{t("ประวัติการทำงาน")}</Link>
      </span>
    </>
  );
}
