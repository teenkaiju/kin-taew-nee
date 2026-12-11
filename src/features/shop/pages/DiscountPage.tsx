import { useCallback, useEffect, useState } from "react";
import { api, baht } from "@/lib/api.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { locale, t } from "@/lib/i18n.ts";

type Code = {
  id: string;
  code: string;
  kind: "baht" | "percent";
  value: number;
  min_order: number;
  max_discount: number | null;
  total_limit: number | null;
  per_user_limit: number | null;
  audience: "all" | "new";
  starts_at: number;
  ends_at: number | null;
  show_public: number;
  active: number;
  admin_suspended_at: number | null;
  admin_suspend_reason: string | null;
  used: number;
  description: string;
  expired: boolean;
};
type Data = { codes: Code[]; month: { uses: number; discount_total: number } };

type Form = {
  code: string;
  kind: "baht" | "percent";
  value: string;
  min_order: string;
  max_discount: string;
  total_limit: string;
  per_user: "1" | "2" | "";
  audience: "all" | "new";
  starts: string;
  ends: string;
  show_public: boolean;
};

const today = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
/** วันที่ (เวลาไทย) → วินาที: เริ่ม = 00:00, ถึง = 23:59:59 ของวันนั้น */
const dayStart = (d: string) => Math.floor(Date.parse(`${d}T00:00:00+07:00`) / 1000);
const dayEnd = (d: string) => dayStart(d) + 86400 - 1;
const toDay = (sec: number) => new Date(sec * 1000 + 7 * 3600_000).toISOString().slice(0, 10);
const satang = (v: string) => (v.trim() === "" ? null : Math.round(Number(v) * 100));

const EMPTY: Form = {
  code: "",
  kind: "baht",
  value: "",
  min_order: "",
  max_discount: "",
  total_limit: "",
  per_user: "1",
  audience: "all",
  starts: today(),
  ends: "",
  show_public: true,
};

function formOf(c: Code): Form {
  return {
    code: c.code,
    kind: c.kind,
    value: String(c.kind === "baht" ? c.value / 100 : c.value),
    min_order: c.min_order ? String(c.min_order / 100) : "",
    max_discount: c.max_discount != null ? String(c.max_discount / 100) : "",
    total_limit: c.total_limit != null ? String(c.total_limit) : "",
    per_user: c.per_user_limit === 1 ? "1" : c.per_user_limit === 2 ? "2" : "",
    audience: c.audience,
    starts: toDay(c.starts_at),
    ends: c.ends_at ? toDay(c.ends_at) : "",
    show_public: !!c.show_public,
  };
}

function statusOf(c: Code): [string, "ok" | "warn" | "bad" | ""] {
  if (c.admin_suspended_at) return [t("ถูกระงับ"), "bad"];
  if (!c.active) return [t("ปิดอยู่"), ""];
  if (c.expired) return [t("หมดอายุ"), ""];
  if (c.total_limit != null && c.used >= c.total_limit) return [t("ใช้ครบแล้ว"), "warn"];
  if (c.starts_at > Date.now() / 1000) return [t("ยังไม่ถึงวันเริ่ม"), "warn"];
  return [t("เปิดอยู่"), "ok"];
}

/** โค้ดส่วนลดของร้าน: ร้านสร้างเอง ส่วนลดออกจากเงินของร้าน ใช้ได้ 1 โค้ดต่อออเดอร์ */
export default function DiscountPage() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () =>
      api<Data>("/shop/discount-codes")
        .then(setData)
        .catch((e) => setError(e.message)),
    []
  );
  useEffect(() => {
    load();
  }, [load]);

  function open(c: Code | null) {
    setError(null);
    setForm(c ? formOf(c) : { ...EMPTY, starts: today() });
    setEditing(c ? c.id : "new");
  }

  async function save() {
    setBusy(true);
    setError(null);
    const body = {
      code: form.code,
      kind: form.kind,
      value: form.kind === "baht" ? satang(form.value) : Number(form.value),
      min_order: satang(form.min_order) ?? 0,
      max_discount: form.kind === "percent" ? satang(form.max_discount) : null,
      total_limit: form.total_limit.trim() ? Number(form.total_limit) : null,
      per_user_limit: form.per_user ? Number(form.per_user) : null,
      audience: form.audience,
      starts_at: dayStart(form.starts || today()),
      ends_at: form.ends ? dayEnd(form.ends) : null,
      show_public: form.show_public,
    };
    try {
      if (editing === "new") await api("/shop/discount-codes", { method: "POST", json: body });
      else await api(`/shop/discount-codes/${editing}`, { method: "PATCH", json: body });
      setEditing(null);
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggle(c: Code) {
    try {
      await api(`/shop/discount-codes/${c.id}`, { method: "PATCH", json: { active: !c.active } });
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  if (!data) return error ? <ErrorBox message={error} /> : <Loading />;
  const live = data.codes.filter((c) => statusOf(c)[1] === "ok").length;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm({ ...form, [k]: v });

  return (
    <div className="stack" style={{ gap: 16, maxWidth: 760 }}>
      <div className="row between wrap">
        <h1 style={{ fontSize: 26 }}>{t("โค้ดส่วนลด")}</h1>
        {editing === null && (
          <button className="btn primary" onClick={() => open(null)}>
            {t("+ สร้างโค้ดใหม่")}
          </button>
        )}
      </div>
      <div className="stat-row">
        <div className="stat">
          <div className="small muted">{t("โค้ดที่เปิดอยู่")}</div>
          <div className="v">{live}</div>
        </div>
        <div className="stat">
          <div className="small muted">{t("ใช้เดือนนี้")}</div>
          <div className="v">{t("{n} ครั้ง", { n: data.month.uses })}</div>
        </div>
        <div className="stat">
          <div className="small muted">{t("ส่วนลดที่ให้ไปเดือนนี้")}</div>
          <div className="v price">{baht(data.month.discount_total)}</div>
          <div className="small muted">{t("ออกจากเงินของร้านเอง")}</div>
        </div>
      </div>
      <div className="notice">{t("ใช้ได้ 1 โค้ดต่อออเดอร์ ลดจากค่าอาหาร (ไม่รวมค่าส่ง) ปิดโค้ดแล้ว ออเดอร์ที่ใช้ไปแล้วไม่เปลี่ยน")}</div>
      <ErrorBox message={error} />

      {editing !== null && (
        <form
          className="card stack"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <h2>{editing === "new" ? t("สร้างโค้ดใหม่") : t("แก้โค้ด {0}", { 0: form.code })}</h2>
          <label className="field">
            {t("ชื่อโค้ด")}
            <input
              className="input"
              value={form.code}
              disabled={editing !== "new"}
              onChange={(e) => set("code", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
              placeholder={t("เช่น KMUTNB10")}
              maxLength={16}
              autoCapitalize="characters"
              required
            />
            <span className="small muted">{t("ตัวอักษรภาษาอังกฤษและตัวเลข 3–16 ตัว")}</span>
          </label>
          <div className="stack" style={{ gap: 4 }}>
            <span className="small muted">{t("ลดเป็น")}</span>
            <div className="seg-tabs" role="radiogroup" aria-label={t("ลดเป็น")}>
              <button
                type="button"
                role="radio"
                aria-checked={form.kind === "baht"}
                className={form.kind === "baht" ? "on" : ""}
                onClick={() => set("kind", "baht")}
              >
                {t("บาท")}
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={form.kind === "percent"}
                className={form.kind === "percent" ? "on" : ""}
                onClick={() => set("kind", "percent")}
              >
                %
              </button>
            </div>
          </div>
          <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
            <label className="field">
              {form.kind === "baht" ? t("ลด (บาท)") : t("ลด (%)")}
              <input className="input" inputMode="decimal" value={form.value} onChange={(e) => set("value", e.target.value)} required />
            </label>
            <label className="field">
              {t("ซื้อขั้นต่ำ (บาท)")}
              <input className="input" inputMode="decimal" value={form.min_order} onChange={(e) => set("min_order", e.target.value)} placeholder="0" />
            </label>
            {form.kind === "percent" && (
              <label className="field">
                {t("ลดสูงสุด (บาท)")}
                <input
                  className="input"
                  inputMode="decimal"
                  value={form.max_discount}
                  onChange={(e) => set("max_discount", e.target.value)}
                  placeholder={t("ไม่จำกัด")}
                />
              </label>
            )}
            <label className="field">
              {t("จำนวนสิทธิ์ทั้งหมด")}
              <input
                className="input"
                inputMode="numeric"
                value={form.total_limit}
                onChange={(e) => set("total_limit", e.target.value)}
                placeholder={t("ไม่จำกัด")}
              />
            </label>
          </div>
          <div className="stack" style={{ gap: 4 }}>
            <span className="small muted">{t("1 คนใช้ได้")}</span>
            <div className="seg-tabs" role="radiogroup" aria-label={t("1 คนใช้ได้")}>
              {(
                [
                  ["1", t("1 ครั้ง")],
                  ["2", t("2 ครั้ง")],
                  ["", t("ไม่จำกัด")],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={form.per_user === v}
                  className={form.per_user === v ? "on" : ""}
                  onClick={() => set("per_user", v)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="stack" style={{ gap: 4 }}>
            <span className="small muted">{t("ใครใช้ได้")}</span>
            <div className="seg-tabs" role="radiogroup" aria-label={t("ใครใช้ได้")}>
              <button
                type="button"
                role="radio"
                aria-checked={form.audience === "all"}
                className={form.audience === "all" ? "on" : ""}
                onClick={() => set("audience", "all")}
              >
                {t("ทุกคน")}
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={form.audience === "new"}
                className={form.audience === "new" ? "on" : ""}
                onClick={() => set("audience", "new")}
              >
                {t("ลูกค้าใหม่ของร้าน")}
              </button>
            </div>
          </div>
          <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
            <label className="field">
              {t("เริ่ม")}
              <input className="input" type="date" value={form.starts} onChange={(e) => set("starts", e.target.value)} />
            </label>
            <label className="field">
              {t("ถึงวันที่ (ว่าง = ไม่มีวันหมด)")}
              <input className="input" type="date" value={form.ends} min={form.starts} onChange={(e) => set("ends", e.target.value)} />
            </label>
          </div>
          <label className="check">
            <input type="checkbox" checked={form.show_public} onChange={(e) => set("show_public", e.target.checked)} />
            <span>{t("แสดงโค้ดในหน้าร้าน ให้ลูกค้าเห็นและกดใช้ได้")}</span>
          </label>
          <div className="row wrap">
            <button className="btn primary spacer" type="submit" disabled={busy || !form.code || !form.value}>
              {busy ? t("กำลังบันทึก…") : t("บันทึกโค้ด")}
            </button>
            <button className="btn" type="button" onClick={() => setEditing(null)} disabled={busy}>
              {t("ยกเลิก")}
            </button>
          </div>
        </form>
      )}

      {data.codes.length === 0 && editing === null && <div className="empty">{t('ยังไม่มีโค้ดส่วนลด กด "สร้างโค้ดใหม่" เพื่อเริ่ม')}</div>}
      {data.codes.map((c) => {
        const [label, tone] = statusOf(c);
        return (
          <div key={c.id} className="card stack" style={{ gap: 6 }}>
            <div className="row between wrap" style={{ gap: 8 }}>
              <strong style={{ fontSize: 18, letterSpacing: 0.5 }}>{c.code}</strong>
              <span className={`badge ${tone}`}>{label}</span>
            </div>
            <span>{c.description}</span>
            <span className="small muted">
              {t("ใช้ไป {0}", { 0: c.total_limit != null ? `${c.used} / ${c.total_limit}` : String(c.used) })}
              {" · "}
              {c.ends_at ? t("ถึง {0}", { 0: new Date(c.ends_at * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short" }) }) : t("ไม่มีวันหมด")}
              {c.audience === "new" ? ` · ${t("ลูกค้าใหม่ของร้าน")}` : ""}
              {!c.show_public ? ` · ${t("ไม่แสดงในหน้าร้าน")}` : ""}
            </span>
            {c.admin_suspended_at ? (
              <div className="notice">{t("ทีมกินแถวนี้ระงับโค้ดนี้: {0}", { 0: c.admin_suspend_reason ?? "" })}</div>
            ) : (
              <div className="row wrap">
                <button className="btn sm" onClick={() => toggle(c)}>
                  {c.active ? t("ปิดโค้ด") : t("เปิดโค้ด")}
                </button>
                <button className="btn sm" onClick={() => open(c)}>
                  {t("แก้ไข")}
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
