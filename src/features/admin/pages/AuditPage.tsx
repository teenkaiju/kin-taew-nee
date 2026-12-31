import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { dayTime } from "@/components/SupportThread.tsx";
import { t } from "@/lib/i18n.ts";
import { Icon, PageHead } from "../components/AdminLayout.tsx";

type Row = {
  id: string;
  created_at: number;
  admin_name: string | null;
  kind: string | null;
  method: string;
  path: string;
  target_type: string | null;
  target_id: string | null;
  target_name: string | null;
  detail: string | null;
};

export const AUDIT_KIND: Record<string, string> = {
  shop_approve: "อนุมัติร้าน",
  shop_hold: "ซ่อน/ระงับร้าน",
  place: "สถานที่รอบ มจพ.",
  help_edit: "ช่วยแก้ร้าน",
  help_request: "ขอสิทธิ์ช่วยตั้งค่า",
  support: "ตอบซัพพอร์ต",
  user_flag: "ธงลูกค้า",
  dispute: "ตัดสินข้อพิพาท",
  dispute_slip: "ดูสลิปข้อพิพาท",
  tokens: "Token และราคา",
  codes: "โค้ดส่วนลด",
  review: "รีวิว",
  order_lookup: "ค้นหาออเดอร์",
  admin_roles: "สิทธิ์แอดมิน",
  maintenance: "ปิดปรับปรุง",
  app_version: "เวอร์ชันแอป",
  photo_restore: "กู้รูปที่หาย",
  broadcast: "ประกาศถึงผู้ใช้",
  site: "เว็บกลาง",
  invite: "ตั้งค่าชวนเพื่อน",
  payback: "บันทึกโอนคืนร้าน",
  payback_view: "ดูพร้อมเพย์ร้าน (โอนคืน)",
  problem: "ร้านไม่ตอบเกิน 24 ชม.",
  other: "อื่น ๆ",
};
/** สีป้ายตามประเภท (แคนวาส Admin-Audit) */
const TONE: Record<string, string> = {
  shop_approve: "ok",
  help_edit: "info",
  help_request: "info",
  user_flag: "bad",
  dispute: "bad",
  dispute_slip: "warn",
  order_lookup: "warn",
  shop_hold: "bad",
  maintenance: "warn",
  payback_view: "warn",
  problem: "bad",
};
const PERIODS = [
  ["7", "7 วันล่าสุด"],
  ["today", "วันนี้"],
  ["30", "30 วันล่าสุด"],
  ["90", "90 วันล่าสุด"],
] as const;

/** บันทึกการกระทำของแอดมิน: ดูอย่างเดียว แก้หรือลบไม่ได้ · ส่งออก CSV ได้ */
export default function AuditPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [admins, setAdmins] = useState<{ id: string; name: string }[]>([]);
  const [who, setWho] = useState("");
  const [kind, setKind] = useState("");
  const [days, setDays] = useState("7");
  const [error, setError] = useState<string | null>(null);

  const qs = new URLSearchParams({ days, ...(who ? { admin: who } : {}), ...(kind ? { kind } : {}) }).toString();
  const load = useCallback(async () => {
    setRows(null);
    try {
      const r = await api<{ rows: Row[]; admins: { id: string; name: string }[] }>(`/admin/audit?${qs}`);
      setRows(r.rows);
      setAdmins(r.admins);
      setError(null);
    } catch (e: any) {
      setError(e.message);
      setRows([]);
    }
  }, [qs]);
  useEffect(() => {
    load();
  }, [load]);

  return (
    <>
      <PageHead title={t("บันทึกการกระทำ")}>
        <a className="btn" href={`/api/admin/audit?${qs}&format=csv`} download>
          <Icon name="download" size={18} />
          {t("ส่งออก CSV")}
        </a>
      </PageHead>
      <ErrorBox message={error} />
      <div className="adm-filters">
        <label>
          {t("แอดมิน")}
          <select value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="">{t("ทุกคน")}</option>
            {admins.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("ประเภท")}
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">{t("ทั้งหมด")}</option>
            {Object.entries(AUDIT_KIND).map(([k, label]) => (
              <option key={k} value={k}>
                {t(label)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("ช่วงเวลา")}
          <select value={days} onChange={(e) => setDays(e.target.value)}>
            {PERIODS.map(([k, label]) => (
              <option key={k} value={k}>
                {t(label)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!rows ? (
        <Loading />
      ) : rows.length === 0 ? (
        <div className="empty">{t("ไม่มีรายการในช่วงนี้")}</div>
      ) : (
        <div className="adm-tbl-wrap">
          <table className="adm-tbl" style={{ minWidth: 720 }}>
            <thead>
              <tr>
                <th scope="col">{t("เวลา")}</th>
                <th scope="col">{t("แอดมิน")}</th>
                <th scope="col">{t("การกระทำ")}</th>
                <th scope="col">{t("กับ")}</th>
                <th scope="col">{t("รายละเอียด")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const k = r.kind && AUDIT_KIND[r.kind] ? r.kind : "other";
                return (
                  <tr key={r.id}>
                    <td className="nw">{dayTime(r.created_at)}</td>
                    <td className="nw">{r.admin_name ?? "–"}</td>
                    <td>
                      <span className={`adm-tag ${TONE[k] ?? ""}`}>{t(AUDIT_KIND[k])}</span>
                    </td>
                    <td>{r.target_name ?? (r.target_id ? r.target_id.slice(0, 8) : "–")}</td>
                    <td>{r.detail ?? <span className="adm-muted">{`${r.method} ${r.path.replace(/^\/api/, "")}`}</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <span className="adm-help">{t("บันทึกนี้แก้หรือลบไม่ได้ ร้านเห็นเฉพาะบรรทัดที่เกี่ยวกับร้านตัวเองในหน้าซัพพอร์ตของร้าน")}</span>
    </>
  );
}
