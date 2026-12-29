import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { useShopPolling } from "@/features/shop/live.ts";
import { t } from "@/lib/i18n.ts";
import { useWide } from "@/lib/use-wide.ts";
import { initialOf } from "@/lib/initial.ts";
import { Glyph } from "@/features/shop/icons.tsx";
import { Sheet, SheetRow } from "@/features/shop/components/Sheet.tsx";
import { shopAsk } from "@/features/shop/components/ShopAsk.tsx";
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

/** ป้ายสั้นหลังชื่อ */
const SHORT: Record<StaffRow["role"], string> = { front: "หน้าร้าน", delivery: "คนส่ง" };
/** คำสั้น ๆ ว่าใครทำอะไรได้ (กฎจริงอยู่ที่เซิร์ฟเวอร์) */
const CAN: { role: "front" | "delivery"; icon: string; what: string }[] = [
  { role: "front", icon: "orders", what: "รับออเดอร์ ตอบแชท กดเมนูหมด เห็นเบอร์ลูกค้าที่ให้ร้านส่ง · ไม่เห็นเงิน Token รายงาน และแก้เมนูไม่ได้" },
  { role: "delivery", icon: "bike", what: "เห็นเฉพาะงานที่มอบให้ แชทของงานนั้น แผนที่ และเบอร์ลูกค้าตอนกำลังส่ง · ไม่เห็นเงินของร้าน" },
];

function expiresIn(sec: number) {
  const left = Math.max(0, sec - Date.now() / 1000);
  const h = Math.floor(left / 3600);
  return h >= 1 ? t("หมดอายุใน {0} ชม.", { 0: h }) : t("หมดอายุใน {0} นาที", { 0: Math.ceil(left / 60) });
}

/** บรรทัดใต้ชื่อ: ออนไลน์ (เปิดรับงานเองจากแอป) และงานที่ถืออยู่ */
function Status({ s }: { s: StaffRow }) {
  const rider = s.role === "delivery";
  return (
    <span className={`sa-online${s.on_duty ? " on" : ""}`}>
      <span className="sa-live" aria-hidden="true" />
      {[s.on_duty ? t("ออนไลน์") : rider ? t("ปิดรับงาน") : t("เลิกงานแล้ว"), rider && s.active_jobs > 0 && t("กำลังส่ง {n} งาน", { n: s.active_jobs })]
        .filter(Boolean)
        .join(" · ")}
    </span>
  );
}

/** เจ้าของร้าน: รายชื่อพนักงาน สิทธิ์ของแต่ละบทบาท และรหัสเชิญ */
export default function StaffPage({ delivers = false }: { delivers?: boolean }) {
  const [data, setData] = useState<Data | null>(() => last("/shop/staff"));
  const [error, setError] = useState<string | null>(null);
  const [role, setRole] = useState<"front" | "delivery">("front");
  const [copied, setCopied] = useState(false);
  const wide = useWide();
  /** แผ่นที่เปิดอยู่: เชิญคนใหม่ (มือถือ) หรือจัดการพนักงานคนหนึ่ง */
  const [inviting, setInviting] = useState(false);
  const [managing, setManaging] = useState<string | null>(null);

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

  const who = data?.staff.find((x) => x.id === managing);
  async function changeRole(p: StaffRow, next: StaffRow["role"]) {
    setManaging(null);
    if (next === p.role) return;
    if (p.role === "delivery" && p.active_jobs > 0) {
      const ok = await shopAsk({
        title: t("เปลี่ยนหน้าที่ของ {0}?", { 0: p.name }),
        body: t("{0} มีงานส่งค้างอยู่ {1} งาน เปลี่ยนสิทธิ์แล้วงานจะกลับมาที่ร้าน", { 0: p.name, 1: p.active_jobs }),
        ok: t("เปลี่ยนหน้าที่"),
      });
      if (!ok) return;
    }
    run(() => api(`/shop/staff/${p.id}`, { method: "PATCH", json: { role: next } }));
  }
  async function remove(p: StaffRow) {
    setManaging(null);
    const ok = await shopAsk({
      title: t("เอา {0} ออกจากร้าน?", { 0: p.name }),
      body: t("เข้าหน้าร้านไม่ได้ทันที จะกลับมาต้องใช้รหัสเชิญใหม่"),
      ok: t("เอาออก"),
      danger: true,
    });
    if (ok) run(() => api(`/shop/staff/${p.id}/remove`, { method: "POST", json: {} }));
  }

  if (!data && !error) return <Loading />;

  const invitePanel = (
    <>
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
    </>
  );

  return (
    <div className="stack shop-staff" style={{ gap: 16 }}>
      <div className="sa-title">
        <h1>{t("พนักงาน")}</h1>
        {!wide && (
          <button type="button" className="sv2-btn primary" onClick={() => setInviting(true)} aria-haspopup="dialog">
            <Glyph name="plus" size={18} />
            {t("เชิญ")}
          </button>
        )}
      </div>
      <ErrorBox message={error} />
      <div className="shop-staff-grid">
        <div className="stack" style={{ gap: 16, minWidth: 0 }}>
          {delivers && riders.length > 0 && !riders.some((s) => s.on_duty) && (
            <div className="sa-alert soft" role="status">
              {t("ตอนนี้ไม่มีคนส่งออนไลน์ มอบงานให้ใครไม่ได้ ส่งเองหรือพักร้านส่งจากหน้าออเดอร์")}
            </div>
          )}
          {data && (
            <ul className="sa-group sa-people">
              <li>
                <span className="sa-face" aria-hidden="true">
                  {initialOf(data.owner.name, "?")}
                </span>
                <span className="txt">
                  <strong>
                    {data.owner.name} {t("(คุณ)")}
                  </strong>
                  <span>{t("ทำได้ทุกอย่าง")}</span>
                </span>
                <span className="shop-role owner">{t(ROLE_LABEL.owner)}</span>
              </li>
              {data.staff.map((s) => (
                <li key={s.id}>
                  <span className="sa-face" aria-hidden="true">
                    {initialOf(s.name, "?")}
                  </span>
                  <span className="txt">
                    <strong>{s.name || t("ผู้ใช้")}</strong>
                    <Status s={s} />
                    {s.email && <span className="mail">{s.email}</span>}
                  </span>
                  <span className={`shop-role ${s.role}`}>{t(SHORT[s.role])}</span>
                  <button
                    type="button"
                    className="sa-round"
                    aria-haspopup="dialog"
                    aria-label={t("จัดการ {0}", { 0: s.name })}
                    onClick={() => setManaging(s.id)}
                  >
                    <Glyph name="dots" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {data?.staff.length === 0 && (
            <p className="small muted" style={{ margin: 0 }}>
              {t("ยังไม่มีพนักงาน สร้างรหัสเชิญแล้วส่งให้พนักงาน")}
            </p>
          )}
          <section className="sa-card" aria-labelledby="who-can">
            <h2 id="who-can" className="shop-h2">
              {t("ใครทำอะไรได้")}
            </h2>
            {CAN.map((c) => (
              <div key={c.role} className="sa-can">
                <span className="ic">
                  <Glyph name={c.icon} />
                </span>
                <span className="txt">
                  <strong>{t(ROLE_LABEL[c.role])}</strong>
                  <span>{t(c.what)}</span>
                </span>
              </div>
            ))}
          </section>
        </div>
        {wide && (
          <section className="shop-panel">
            <h2 style={{ margin: 0 }}>{t("ชวนพนักงานเข้าร้าน")}</h2>
            {invitePanel}
          </section>
        )}
      </div>
      {inviting && !wide && (
        <Sheet title={t("ชวนพนักงานเข้าร้าน")} onClose={() => setInviting(false)}>
          <div className="stack" style={{ gap: 14 }}>
            {invitePanel}
          </div>
        </Sheet>
      )}
      {who && (
        <Sheet title={who.name || t("ผู้ใช้")} sub={t(ROLE_LABEL[who.role])} onClose={() => setManaging(null)}>
          {CAN.map((c) => (
            <SheetRow
              key={c.role}
              icon={who.role === c.role ? "check" : c.icon}
              label={who.role === c.role ? t("ตอนนี้: {0}", { 0: t(ROLE_LABEL[c.role]) }) : t("เปลี่ยนเป็น{0}", { 0: t(ROLE_LABEL[c.role]) })}
              disabled={who.role === c.role}
              onClick={() => changeRole(who, c.role)}
            />
          ))}
          <SheetRow icon="logout" danger label={t("เอาออกจากร้าน")} onClick={() => remove(who)} />
        </Sheet>
      )}
    </div>
  );
}
