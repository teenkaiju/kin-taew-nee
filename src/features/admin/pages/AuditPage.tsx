import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { dayTime } from "@/components/SupportThread.tsx";
import { t } from "@/lib/i18n.ts";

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

const KIND: Record<string, string> = {
  shop_approve: "อนุมัติร้าน",
  help_edit: "ช่วยแก้ร้าน",
  help_request: "ขอสิทธิ์ช่วยตั้งค่า",
  support: "ตอบซัพพอร์ต",
  user_flag: "ธงลูกค้า",
  dispute: "ตัดสินข้อพิพาท",
  dispute_slip: "ดูสลิปข้อพิพาท",
  tokens: "Token และราคา",
  codes: "โค้ดส่วนลด",
  order_lookup: "ค้นหาออเดอร์",
  admin_roles: "สิทธิ์แอดมิน",
  other: "อื่น ๆ",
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
    <div className="stack" style={{ gap: 12 }}>
      <div className="row between wrap">
        <h1 style={{ fontSize: 26 }}>{t("บันทึกการกระทำ")}</h1>
        <a className="btn" href={`/api/admin/audit?${qs}&format=csv`} download>
          {t("ส่งออก CSV")}
        </a>
      </div>
      <ErrorBox message={error} />
      <div className="row wrap" style={{ gap: 10 }}>
        <label className="field">
          {t("แอดมิน")}
          <select className="input" value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="">{t("ทุกคน")}</option>
            {admins.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {t("ประเภท")}
          <select className="input" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">{t("ทั้งหมด")}</option>
            {Object.entries(KIND).map(([k, label]) => (
              <option key={k} value={k}>
                {t(label)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {t("ช่วงเวลา")}
          <select className="input" value={days} onChange={(e) => setDays(e.target.value)}>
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
        <div style={{ overflowX: "auto" }}>
          <table className="tbl" style={{ minWidth: 720 }}>
            <thead>
              <tr>
                <th>{t("เวลา")}</th>
                <th>{t("แอดมิน")}</th>
                <th>{t("การกระทำ")}</th>
                <th>{t("กับ")}</th>
                <th>{t("รายละเอียด")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{dayTime(r.created_at)}</td>
                  <td>{r.admin_name ?? "–"}</td>
                  <td>{t(KIND[r.kind ?? "other"] ?? KIND.other)}</td>
                  <td>{r.target_name ?? (r.target_id ? r.target_id.slice(0, 8) : "–")}</td>
                  <td className="small">{r.detail ?? <span className="muted">{`${r.method} ${r.path.replace(/^\/api/, "")}`}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="small muted" style={{ margin: 0 }}>
        {t("บันทึกนี้แก้หรือลบไม่ได้ ร้านเห็นเฉพาะบรรทัดที่เกี่ยวกับร้านตัวเองในหน้าซัพพอร์ตของร้าน")}
      </p>
    </div>
  );
}
