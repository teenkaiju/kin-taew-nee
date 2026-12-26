/** ร้านทั้งหมดหลังอนุมัติ: ค้นหา · กรองตามสถานะ · ซ่อนจากหน้าแรก / ระงับร้าน / ปลด (แจ้งร้านพร้อมเหตุผล + ลงบันทึกการกระทำ) */
import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { toast } from "@/lib/motion.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { ask } from "../components/Ask.tsx";
import { Note, PageHead } from "../components/AdminLayout.tsx";
import { dayMonth } from "../lib/format.ts";

type Hold = { kind: "hidden" | "suspended"; until: number | null; reason: string; at: number | null };
type Row = {
  id: string;
  name: string;
  phone: string | null;
  cuisine: string | null;
  owner_email: string | null;
  is_open: boolean;
  approved_at: number | null;
  fee_overdue: boolean;
  free_until: string | null;
  hold: Hold | null;
  orders_30d: number;
  cancels_30d: number;
  disputes_30d: number;
};
const monthYear = (m: string) => new Date(`${m}-15T00:00:00`).toLocaleDateString(locale(), { month: "short", year: "2-digit" });
type Filter = "all" | "open" | "hidden" | "suspended";

export default function AllShopsPage() {
  const [shops, setShops] = useState<Row[] | null>(null);
  const [demo, setDemo] = useState(false);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    api<{ shops: Row[]; demo?: boolean }>("/admin/shops/all")
      .then((r) => {
        setShops(r.shops);
        setDemo(Boolean(r.demo));
      })
      .catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  async function giveFree(s: Row) {
    const ok = await ask({
      title: t("ให้ {0} ใช้ฟรีเพิ่ม 1 เดือน?", { 0: s.name }),
      body: t("ต่อจากช่วงฟรีเดิม หรือเริ่มเดือนนี้ถ้าหมดไปแล้ว บิลที่ออกไปแล้วไม่เปลี่ยน"),
      ok: t("ให้ฟรีเพิ่ม"),
    });
    if (!ok) return;
    try {
      const r = await api<{ free_until: string }>(`/admin/shops/${s.id}/free-months`, { method: "POST", json: { months: 1 } });
      toast(t("{0} ใช้ฟรีถึงสิ้นเดือน {1}", { 0: s.name, 1: monthYear(r.free_until) }));
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  const counts = useMemo(() => {
    const s = shops ?? [];
    return {
      all: s.length,
      open: s.filter((x) => x.is_open && x.hold?.kind !== "suspended").length,
      hidden: s.filter((x) => x.hold?.kind === "hidden").length,
      suspended: s.filter((x) => x.hold?.kind === "suspended").length,
    };
  }, [shops]);

  const shown = (shops ?? []).filter((s) => {
    if (filter === "open" && !(s.is_open && s.hold?.kind !== "suspended")) return false;
    if (filter === "hidden" && s.hold?.kind !== "hidden") return false;
    if (filter === "suspended" && s.hold?.kind !== "suspended") return false;
    const k = q.trim().toLowerCase();
    return !k || [s.name, s.phone ?? "", s.owner_email ?? ""].some((v) => v.toLowerCase().includes(k));
  });

  const FILTERS: [Filter, string][] = [
    ["all", t("ทั้งหมด {0}", { 0: counts.all })],
    ["open", t("เปิดอยู่ {0}", { 0: counts.open })],
    ["hidden", t("ซ่อนชั่วคราว {0}", { 0: counts.hidden })],
    ["suspended", t("ระงับ {0}", { 0: counts.suspended })],
  ];

  return (
    <div className="stack" style={{ gap: 16, maxWidth: 820 }}>
      <PageHead title={t("ร้านทั้งหมด")} />
      <Note tone="grey" icon="lock">
        {t("เห็นจำนวนออเดอร์ ยกเลิก และเรื่องร้องเรียนใน 30 วัน ไม่เห็นยอดขาย · ซ่อน/ระงับแจ้งร้านพร้อมเหตุผล และลงบันทึกการกระทำ")}
      </Note>
      <label className="sr-only" htmlFor="shop-q">
        {t("ค้นหาร้าน")}
      </label>
      <input id="shop-q" className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("ค้นหาชื่อร้าน เบอร์ หรืออีเมลเจ้าของ")} />
      <div className="row wrap" style={{ gap: 6 }} role="group" aria-label={t("กรองร้าน")}>
        {FILTERS.map(([k, label]) => (
          <button key={k} type="button" className={`chip${filter === k ? " on" : ""}`} aria-pressed={filter === k} onClick={() => setFilter(k)}>
            {label}
          </button>
        ))}
      </div>
      <ErrorBox message={error} />
      {!shops ? (
        <Loading />
      ) : shown.length === 0 ? (
        <div className="empty">{t("ไม่พบร้าน")}</div>
      ) : (
        <div className="stack" style={{ gap: 8 }}>
          {shown.map((s) => (
            <section key={s.id} className="adm-card">
              <div className="adm-card-head">
                <span className="stack" style={{ gap: 2, minWidth: 0 }}>
                  <strong>{s.name}</strong>
                  <span className="small muted">
                    {[s.cuisine, s.phone, s.owner_email].filter(Boolean).join(" · ")}
                    {s.approved_at ? ` · ${t("อนุมัติ {0}", { 0: dayMonth(s.approved_at) })}` : ""}
                  </span>
                </span>
                <HoldTag s={s} />
              </div>
              <div className="small">
                {t("30 วัน: ออเดอร์ {0} · ร้านยกเลิก {1} · ร้องเรียน {2}", { 0: s.orders_30d, 1: s.cancels_30d, 2: s.disputes_30d })}
                {s.fee_overdue && <span className="adm-tag warn"> {t("ค้างค่าบริการ")}</span>}
              </div>
              {s.free_until && s.free_until >= new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 7) && (
                <div className="small muted">{t("ใช้ฟรีถึงสิ้นเดือน {0}", { 0: monthYear(s.free_until) })}</div>
              )}
              {s.hold && (
                <div className="small" style={{ color: s.hold.kind === "suspended" ? "var(--bad)" : "var(--warn)" }}>
                  {s.hold.reason}
                  {" · "}
                  {s.hold.until ? t("ถึง {0}", { 0: dayMonth(s.hold.until) }) : t("จนกว่าจะปลด")}
                </div>
              )}
              <div className="row wrap" style={{ gap: 8 }}>
                <button type="button" className="btn sm" aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? null : s.id)}>
                  {t("จัดการร้านนี้")}
                </button>
                <Link className="btn sm" href={`/admin/support?shop=${s.id}`}>
                  {t("ทักร้าน")}
                </Link>
                {!demo && (
                  <button type="button" className="btn sm" onClick={() => giveFree(s)}>
                    {t("ให้ฟรีเพิ่ม 1 เดือน")}
                  </button>
                )}
              </div>
              {open === s.id && (
                <HoldForm
                  shop={s}
                  demo={demo}
                  onDone={() => {
                    setOpen(null);
                    load();
                  }}
                />
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function HoldTag({ s }: { s: Row }) {
  if (s.hold?.kind === "suspended") return <span className="adm-tag bad">{t("ระงับ")}</span>;
  if (s.hold?.kind === "hidden") return <span className="adm-tag warn">{t("ซ่อนชั่วคราว")}</span>;
  return s.is_open ? <span className="adm-tag ok">{t("เปิดอยู่")}</span> : <span className="adm-tag">{t("ปิดอยู่")}</span>;
}

function HoldForm({ shop, demo, onDone }: { shop: Row; demo: boolean; onDone: () => void }) {
  const [kind, setKind] = useState<"hidden" | "suspended">(shop.hold?.kind ?? "hidden");
  const [days, setDays] = useState<string>("7");
  const [reason, setReason] = useState(shop.hold?.reason ?? "");
  const [busy, setBusy] = useState(false);

  async function send(body: Record<string, unknown>, msg: string) {
    setBusy(true);
    try {
      await api(`/admin/shops/${shop.id}/hold`, { method: "POST", json: body });
      toast(msg);
      onDone();
    } catch (e: any) {
      toast(e.message);
    } finally {
      setBusy(false);
    }
  }

  const name = `hold-${shop.id}`;
  return (
    <form
      className="stack hold-form"
      style={{ gap: 10 }}
      onSubmit={(e) => {
        e.preventDefault();
        send(
          { kind, days: days === "0" ? null : Number(days), reason },
          kind === "suspended" ? t("ระงับร้านแล้ว แจ้งร้านพร้อมเหตุผลแล้ว") : t("ซ่อนร้านแล้ว แจ้งร้านพร้อมเหตุผลแล้ว")
        );
      }}
    >
      <fieldset className="stack" style={{ gap: 6, border: 0, padding: 0, margin: 0 }}>
        <legend className="small" style={{ fontWeight: 600, paddingBottom: 4 }}>
          {t("ทำอะไรกับร้านนี้")}
        </legend>
        <label className="row" style={{ gap: 8, alignItems: "flex-start" }}>
          <input type="radio" name={name} checked={kind === "hidden"} onChange={() => setKind("hidden")} />
          <span className="stack" style={{ gap: 0 }}>
            <span>{t("ซ่อนจากหน้าแรกชั่วคราว")}</span>
            <span className="small muted">{t("ไม่ขึ้นหน้าแรก ค้นหา และโฆษณา · ลูกค้าที่มีลิงก์ร้านยังสั่งได้")}</span>
          </span>
        </label>
        <label className="row" style={{ gap: 8, alignItems: "flex-start" }}>
          <input type="radio" name={name} checked={kind === "suspended"} onChange={() => setKind("suspended")} />
          <span className="stack" style={{ gap: 0 }}>
            <span>{t("ระงับร้าน")}</span>
            <span className="small muted">{t("ร้านหายจากแอป รับออเดอร์ใหม่ไม่ได้ · ออเดอร์ที่ค้างต้องทำให้จบหรือคืนเงิน")}</span>
          </span>
        </label>
      </fieldset>
      <label className="stack" style={{ gap: 4 }}>
        <span className="small" style={{ fontWeight: 600 }}>
          {t("นานแค่ไหน")}
        </span>
        <select className="input" value={days} onChange={(e) => setDays(e.target.value)}>
          <option value="1">{t("1 วัน")}</option>
          <option value="7">{t("7 วัน")}</option>
          <option value="30">{t("30 วัน")}</option>
          <option value="0">{t("จนกว่าจะปลด")}</option>
        </select>
      </label>
      <label className="stack" style={{ gap: 4 }}>
        <span className="small" style={{ fontWeight: 600 }}>
          {t("เหตุผล (ร้านเห็น)")}
        </span>
        <textarea className="input" rows={2} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} required minLength={5} />
      </label>
      <div className="row wrap" style={{ gap: 8 }}>
        <button className={`btn ${kind === "suspended" ? "danger" : "primary"}`} disabled={busy || demo}>
          {kind === "suspended" ? t("ระงับร้าน") : t("ซ่อนร้าน")}
        </button>
        {shop.hold && (
          <button type="button" className="btn" disabled={busy || demo} onClick={() => send({ kind: null }, t("ปลดแล้ว ร้านกลับมาตามปกติ"))}>
            {t("ปลดการซ่อน/ระงับ")}
          </button>
        )}
      </div>
      {demo && <span className="small muted">{t("แอดมินทดลองดูได้อย่างเดียว")}</span>}
    </form>
  );
}
