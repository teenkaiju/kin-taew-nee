import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { useShopPolling } from "@/features/shop/live.ts";
import { t } from "@/lib/i18n.ts";
import { ROLE_LABEL } from "./JoinPage.tsx";

type StaffRow = {
  id: string;
  user_id: string;
  role: "front" | "delivery";
  created_at: number;
  name: string;
  email: string | null;
  active_jobs: number;
  on_duty: number;
};
type Invite = { code: string; role: "front" | "delivery"; created_at: number; expires_at: number };
type Data = { owner: { name: string }; staff: StaffRow[]; invites: Invite[]; invite_hours: number };

const CAN: Record<string, string> = { owner: "ทุกอย่าง", front: "ออเดอร์ · เมนูหมด · แชท", delivery: "เฉพาะออเดอร์ที่มอบให้" };

const PERMS: [string, string, string, string][] = [
  ["ดูและอัปเดตออเดอร์", "✓", "✓", "เฉพาะที่มอบให้"],
  ["กดเมนูหมด / ตอบแชท", "✓", "✓", "—"],
  ["แผนที่ และปุ่มส่งถึงแล้ว", "✓", "—", "✓"],
  ["เบอร์ลูกค้า (ออเดอร์ร้านส่ง)", "✓", "✓", "ตอนกำลังส่ง"],
  ["เงิน พร้อมเพย์ Token รายงาน", "✓", "—", "—"],
  ["แก้เมนู ราคา ตั้งค่าร้าน", "✓", "—", "—"],
];

function expiresIn(sec: number) {
  const left = Math.max(0, sec - Date.now() / 1000);
  const h = Math.floor(left / 3600);
  return h >= 1 ? t("หมดอายุใน {0} ชม.", { 0: h }) : t("หมดอายุใน {0} นาที", { 0: Math.ceil(left / 60) });
}

/** ออนไลน์ = เปิดรับงานเองจากแอป */
function Online({ on, rider }: { on: boolean; rider?: boolean }) {
  return (
    <span className={`sa-online${on ? " on" : ""}`}>
      <span className="sa-live" aria-hidden="true" />
      {on ? t("ออนไลน์") : rider ? t("ปิดรับงาน") : t("เลิกงานแล้ว")}
    </span>
  );
}

/** เจ้าของร้าน: รายชื่อพนักงาน สิทธิ์ของแต่ละบทบาท และรหัสเชิญ */
export default function StaffPage({ delivers = false }: { delivers?: boolean }) {
  const [data, setData] = useState<Data | null>(() => last("/shop/staff"));
  const [error, setError] = useState<string | null>(null);
  const [role, setRole] = useState<"front" | "delivery">("front");
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await fetchRecent<Data>("/shop/staff"));
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  useShopPolling(load, 30000);

  async function run(fn: () => Promise<unknown>) {
    try {
      await fn();
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  const riders = (data?.staff ?? []).filter((s) => s.role === "delivery");
  const invite = data?.invites.find((i) => i.role === role) ?? null;

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setError(t("คัดลอกไม่ได้ จดรหัสไว้แทน"));
    }
  }

  if (!data && !error) return <Loading />;

  return (
    <div className="stack shop-staff" style={{ gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>{t("พนักงาน")}</h1>
      <ErrorBox message={error} />
      <div className="shop-staff-grid">
        <div className="stack" style={{ gap: 16, minWidth: 0 }}>
          {data && (
            <section className="stack" style={{ gap: 8 }}>
              {delivers && riders.length > 0 && !riders.some((s) => s.on_duty) && (
                <div className="sa-alert soft" role="status">
                  {t("ตอนนี้ไม่มีคนส่งออนไลน์ มอบงานให้ใครไม่ได้ ส่งเองหรือพักร้านส่งจากหน้าออเดอร์")}
                </div>
              )}
              <div className="shop-table">
                <table className="tbl staff-tbl">
                  <thead>
                    <tr>
                      <th>{t("ชื่อ")}</th>
                      <th>{t("บทบาท")}</th>
                      <th>{t("ทำอะไรได้")}</th>
                      <th aria-label={t("จัดการ")} />
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        {data.owner.name} {t("(คุณ)")}
                      </td>
                      <td>
                        <span className="shop-role owner">{t(ROLE_LABEL.owner)}</span>
                      </td>
                      <td className="small muted">{t(CAN.owner)}</td>
                      <td>—</td>
                    </tr>
                    {data.staff.map((s) => (
                      <tr key={s.id}>
                        <td>
                          <span className="stack" style={{ gap: 0 }}>
                            <span>{s.name || t("ผู้ใช้")}</span>
                            <Online on={!!s.on_duty} rider={s.role === "delivery"} />
                            {s.email && <span className="small muted">{s.email}</span>}
                          </span>
                        </td>
                        <td>
                          <select
                            className="input"
                            aria-label={t("เปลี่ยนสิทธิ์ของ {0}", { 0: s.name })}
                            value={s.role}
                            onChange={(e) => {
                              const next = e.target.value as "front" | "delivery";
                              if (
                                s.role === "delivery" &&
                                s.active_jobs > 0 &&
                                !confirm(t("{0} มีงานส่งค้างอยู่ {1} งาน เปลี่ยนสิทธิ์แล้วงานจะกลับมาที่ร้าน", { 0: s.name, 1: s.active_jobs }))
                              )
                                return;
                              run(() => api(`/shop/staff/${s.id}`, { method: "PATCH", json: { role: next } }));
                            }}
                          >
                            <option value="front">{t(ROLE_LABEL.front)}</option>
                            <option value="delivery">{t(ROLE_LABEL.delivery)}</option>
                          </select>
                        </td>
                        <td className="small muted">
                          {t(CAN[s.role])}
                          {s.role === "delivery" && s.active_jobs > 0 ? ` · ${t("งานค้าง {0}", { 0: s.active_jobs })}` : ""}
                        </td>
                        <td>
                          <button
                            className="btn sm danger"
                            onClick={() =>
                              confirm(t("เอา {0} ออกจากร้าน?", { 0: s.name })) && run(() => api(`/shop/staff/${s.id}/remove`, { method: "POST", json: {} }))
                            }
                          >
                            {t("เอาออก")}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {data.staff.length === 0 && (
                <p className="small muted" style={{ margin: 0 }}>
                  {t("ยังไม่มีพนักงาน สร้างรหัสเชิญด้านล่างแล้วส่งให้พนักงาน")}
                </p>
              )}
            </section>
          )}

          <section className="stack" style={{ gap: 8 }}>
            <h2 className="shop-h2">{t("สิทธิ์ของแต่ละบทบาท")}</h2>
            <div className="shop-table">
              <table className="tbl perm-tbl">
                <thead>
                  <tr>
                    <th>{t("สิทธิ์")}</th>
                    <th>{t(ROLE_LABEL.owner)}</th>
                    <th>{t(ROLE_LABEL.front)}</th>
                    <th>{t(ROLE_LABEL.delivery)}</th>
                  </tr>
                </thead>
                <tbody>
                  {PERMS.map(([what, ...cells]) => (
                    <tr key={what}>
                      <td>{t(what)}</td>
                      {cells.map((v, i) => (
                        <td key={i}>{v === "✓" || v === "—" ? v : t(v)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
        <section className="shop-panel">
          <h2 style={{ margin: 0 }}>{t("ชวนพนักงานเข้าร้าน")}</h2>
          <div className="seg-tabs" role="tablist" aria-label={t("บทบาท")}>
            {(["front", "delivery"] as const).map((r) => (
              <button key={r} role="tab" aria-selected={role === r} className={role === r ? "on" : ""} onClick={() => setRole(r)}>
                {t(ROLE_LABEL[r])}
              </button>
            ))}
          </div>
          {invite ? (
            <>
              <div className="shop-invite-box">
                <span className="small muted">{t("รหัสเชิญ")}</span>
                <span className="invite-code">{invite.code}</span>
                <span className="small muted">
                  {t("ใช้ได้ครั้งเดียว")} · {expiresIn(invite.expires_at)}
                </span>
              </div>
              <div className="row wrap">
                <button className="btn primary" onClick={() => copy(invite.code)}>
                  {copied ? t("คัดลอกแล้ว") : t("คัดลอกรหัส")}
                </button>
                <button className="btn" onClick={() => run(() => api("/shop/staff/invites", { method: "POST", json: { role } }))}>
                  {t("สร้างรหัสใหม่")}
                </button>
                <button className="btn" onClick={() => run(() => api(`/shop/staff/invites/${invite.code}/revoke`, { method: "POST", json: {} }))}>
                  {t("ยกเลิกรหัส")}
                </button>
              </div>
            </>
          ) : (
            <div className="row wrap">
              <button className="btn primary" onClick={() => run(() => api("/shop/staff/invites", { method: "POST", json: { role } }))}>
                {t("สร้างรหัสเชิญ")}
              </button>
              <span className="small muted">{t("รหัสใช้ได้ครั้งเดียว อายุ {0} ชม.", { 0: data?.invite_hours ?? 48 })}</span>
            </div>
          )}
          <p className="small muted" style={{ margin: 0 }}>
            {t('พนักงานเปิดแอป ไปที่ บัญชี → "เข้าร่วมร้าน (พนักงาน)" แล้วใส่รหัสนี้')}
          </p>
        </section>
      </div>
    </div>
  );
}
