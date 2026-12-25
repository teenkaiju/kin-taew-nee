import { useCallback, useEffect, useState } from "react";
import { api, baht } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { Glyph } from "@/features/shop/icons.tsx";
import { DealStats, DealTabs } from "@/features/shop/components/Deals.tsx";
import { PintoEmpty, Sheet, Switch } from "@/features/shop/components/Sheet.tsx";
import { codeRisk, runningOut } from "@shared/deal-checks.ts";
import { describeDiscount } from "@shared/discount.ts";
import { toast } from "@/lib/motion.tsx";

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
export default function DiscountPage({ shopId }: { shopId: string }) {
  const [data, setData] = useState<Data | null>(() => last("/shop/discount-codes"));
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);

  const load = useCallback(
    () =>
      fetchRecent<Data>("/shop/discount-codes")
        .then(setData)
        .catch((e) => setError(e.message)),
    []
  );
  useEffect(() => {
    load();
  }, [load]);

  /** copy = เอาเงื่อนไขเดิมไปตั้งเป็นโค้ดใหม่ (ชื่อต้องไม่ซ้ำ) */
  function open(c: Code | null, copy = false) {
    setError(null);
    setViewing(null);
    setForm(c ? (copy ? { ...formOf(c), code: "", starts: today(), ends: "" } : formOf(c)) : { ...EMPTY, starts: today() });
    setEditing(c && !copy ? c.id : "new");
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
      toast(t("บันทึกโค้ดแล้ว"));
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

  const seen = data.codes.find((c) => c.id === viewing) ?? null;
  const terms = (c: Code) =>
    [
      c.audience === "new" ? t("ลูกค้าใหม่ของร้าน") : t("ทุกคน"),
      c.ends_at ? t("ถึง {0}", { 0: day(c.ends_at) }) : t("ไม่มีวันหมด"),
      !c.show_public ? t("ไม่แสดงในหน้าร้าน") : "",
    ].filter(Boolean);
  // ค่าที่จะบันทึก ใช้เขียนประโยคสรุปและเตือน
  const rule = {
    kind: form.kind,
    value: form.kind === "baht" ? (satang(form.value) ?? 0) : Number(form.value) || 0,
    min_order: satang(form.min_order) ?? 0,
    max_discount: form.kind === "percent" ? satang(form.max_discount) : null,
  };
  const risk = codeRisk(rule);

  return (
    <div className="sa-page wide">
      <div className="sa-title">
        <h1>{t("โปรและโค้ดส่วนลด")}</h1>
        <button className="sa-cap ink" onClick={() => open(null)} aria-haspopup="dialog">
          {t("+ สร้างโค้ดใหม่")}
        </button>
      </div>
      <DealTabs at="codes" />
      <DealStats
        rows={[
          { label: t("โค้ดที่เปิดอยู่"), value: String(live) },
          { label: t("ใช้เดือนนี้"), value: t("{n} ครั้ง", { n: data.month.uses }) },
          {
            label: t("ส่วนลดเดือนนี้"),
            value: baht(data.month.discount_total),
            info: (
              <>
                <p>{t("ส่วนลดออกจากเงินของร้านเอง ลูกค้าโอนยอดหลังหักส่วนลดแล้ว")}</p>
                <p>{t("ใช้ได้ 1 โค้ดต่อออเดอร์ ลดจากค่าอาหาร (ไม่รวมค่าส่ง) ปิดโค้ดแล้ว ออเดอร์ที่ใช้ไปแล้วไม่เปลี่ยน")}</p>
              </>
            ),
          },
        ]}
      />
      {editing === null && <ErrorBox message={error} />}
      {data.codes.length === 0 ? (
        <div className="empty">{t('ยังไม่มีโค้ดส่วนลด กด "สร้างโค้ดใหม่" เพื่อเริ่ม')}</div>
      ) : (
        <ul className="sa-deals">
          {data.codes.map((c) => {
            const [label, tone] = statusOf(c);
            const soon = tone === "ok" ? runningOut(c, Date.now() / 1000) : null;
            return (
              <li key={c.id}>
                <div className="top">
                  <button type="button" className="txt" onClick={() => setViewing(c.id)} aria-haspopup="dialog" aria-label={t("ดูโค้ด {0}", { 0: c.code })}>
                    <strong className="code">{c.code}</strong>
                    <span className={`badge ${tone}`}>{label}</span>
                    {soon && <span className="badge warn">{"left" in soon ? t("เหลือ {0} สิทธิ์", { 0: soon.left }) : t("หมดใน {0} วัน", { 0: soon.days })}</span>}
                    <Glyph name="chev-r" size={16} />
                  </button>
                  {!c.admin_suspended_at && <Switch on={!!c.active} label={t("เปิดใช้โค้ด {0}", { 0: c.code })} onChange={() => toggle(c)} />}
                </div>
                <p>{c.description}</p>
                <p className="small muted">
                  {[t("ใช้ไป {0}", { 0: c.total_limit != null ? `${c.used} / ${c.total_limit}` : String(c.used) }), ...terms(c)].join(" · ")}
                </p>
                {c.admin_suspended_at && <div className="notice suspended">{t("ทีมกินแถวนี้ระงับโค้ดนี้: {0}", { 0: c.admin_suspend_reason ?? "" })}</div>}
              </li>
            );
          })}
        </ul>
      )}
      {seen && (
        <CodeDetail c={seen} shopId={shopId} terms={terms(seen)} onEdit={() => open(seen)} onCopy={() => open(seen, true)} onClose={() => setViewing(null)} />
      )}
      {editing !== null && (
        <Sheet title={editing === "new" ? t("สร้างโค้ดใหม่") : t("แก้โค้ด {0}", { 0: form.code })} wide onClose={() => !busy && setEditing(null)}>
          <form
            className="stack"
            style={{ gap: 16 }}
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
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
            {rule.value > 0 && (
              <div className="sa-sum">
                <strong>{form.code || t("โค้ดนี้")}</strong>
                <span>{describeDiscount(rule)}</span>
                <span>
                  {[
                    form.audience === "new" ? t("ลูกค้าใหม่ของร้าน") : t("ทุกคน"),
                    form.per_user ? t("คนละ {0} ครั้ง", { 0: form.per_user }) : t("ใช้ซ้ำได้ไม่จำกัด"),
                    form.total_limit ? t("รวม {0} สิทธิ์", { 0: form.total_limit }) : "",
                    form.ends ? t("ถึง {0}", { 0: day(dayEnd(form.ends)) }) : t("ไม่มีวันหมด"),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </div>
            )}
            {risk && (
              <div className="notice warn">
                {risk === "free" ? t("ออเดอร์เล็กอาจเหลือ 0 บาท ตั้งซื้อขั้นต่ำให้มากกว่าส่วนลด") : t("ลดเกินครึ่งราคา ส่วนลดออกจากเงินของร้าน ตรวจตัวเลขอีกครั้งก่อนบันทึก")}
              </div>
            )}
            <ErrorBox message={error} />
            <button className="sv2-btn primary sa-block" type="submit" disabled={busy || !form.code || !form.value}>
              {busy ? t("กำลังบันทึก…") : t("บันทึกโค้ด")}
            </button>
          </form>
        </Sheet>
      )}
    </div>
  );
}

type Stats = {
  days: { d: string; uses: number }[];
  total: { uses: number; discount: number; sales: number };
  orders: { code: string; total: number; discount: number; paid_at: number }[];
};

/** รายละเอียดโค้ด: ผลลัพธ์ กราฟ 30 วัน เงื่อนไข ออเดอร์ที่ใช้ · คัดลอก แชร์ ทำสำเนา */
function CodeDetail({
  c,
  shopId,
  terms,
  onEdit,
  onCopy,
  onClose,
}: {
  c: Code;
  shopId: string;
  terms: string[];
  onEdit: () => void;
  onCopy: () => void;
  onClose: () => void;
}) {
  const [data, setData] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<Stats>(`/shop/discount-codes/${c.id}/stats`).then(setData, (e) => setError(e.message));
  }, [c.id]);
  const copy = async (text: string, said: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(said);
    } catch {
      toast(text);
    }
  };
  const message = t("ใช้โค้ด {0} {1} ที่กินแถวนี้", { 0: c.code, 1: c.description });
  async function share() {
    // เว็บร้านอยู่คนละที่อยู่กับเว็บลูกค้า
    const url = `${location.origin.replace("-shop.", ".")}/s/${shopId}`;
    if (!navigator.share) return copy(`${message} ${url}`, t("คัดลอกข้อความแล้ว"));
    try {
      await navigator.share({ text: message, url });
    } catch {}
  }
  const most = Math.max(1, ...(data?.days.map((x) => x.uses) ?? []));
  const label = (d: string) => new Date(`${d}T00:00:00+07:00`).toLocaleDateString(locale(), { day: "numeric", month: "short" });
  return (
    <Sheet title={c.code} sub={c.description} wide onClose={onClose}>
      <div className="stack" style={{ gap: 16 }}>
        <div className="sa-deal-acts">
          <button type="button" className="sv2-btn" onClick={() => copy(c.code, t("คัดลอกโค้ดแล้ว"))}>
            {t("คัดลอก")}
          </button>
          <button type="button" className="sv2-btn" onClick={share}>
            {t("แชร์")}
          </button>
          <button type="button" className="sv2-btn" onClick={onCopy}>
            {t("ทำสำเนา")}
          </button>
          {!c.admin_suspended_at && (
            <button type="button" className="sv2-btn" onClick={onEdit}>
              {t("แก้ไข")}
            </button>
          )}
        </div>
        <p className="muted" style={{ margin: 0 }}>
          {[
            ...terms,
            c.per_user_limit ? t("คนละ {0} ครั้ง", { 0: c.per_user_limit }) : t("ใช้ซ้ำได้ไม่จำกัด"),
            c.total_limit != null ? t("รวม {0} สิทธิ์", { 0: c.total_limit }) : t("ไม่จำกัดสิทธิ์"),
          ].join(" · ")}
        </p>
        <ErrorBox message={error} />
        {!data ? (
          !error && <Loading />
        ) : (
          <>
            <DealStats
              rows={[
                { label: t("ใช้แล้ว"), value: t("{n} ครั้ง", { n: data.total.uses }) },
                { label: t("ยอดขาย"), value: baht(data.total.sales) },
                { label: t("ส่วนลด"), value: baht(data.total.discount) },
              ]}
            />
            {data.total.uses === 0 ? (
              <PintoEmpty title={t("ยังไม่มีคนใช้โค้ดนี้")} sub={t("แชร์โค้ดให้ลูกค้าได้จากปุ่มด้านบน")} />
            ) : (
              <div className="stack" style={{ gap: 6 }}>
                <strong>{t("การใช้ 30 วันล่าสุด")}</strong>
                <div className="sa-bars" role="img" aria-label={t("ใช้ {0} ครั้งใน 30 วัน", { 0: data.days.reduce((s, x) => s + x.uses, 0) })}>
                  {data.days.map((x) => (
                    <i
                      key={x.d}
                      className={x.uses ? "on" : ""}
                      style={{ height: `${Math.max(4, (x.uses / most) * 100)}%` }}
                      title={`${label(x.d)} · ${x.uses}`}
                    />
                  ))}
                </div>
                <div className="row between small muted">
                  <span>{label(data.days[0].d)}</span>
                  <span>{t("วันนี้")}</span>
                </div>
              </div>
            )}
            {data.orders.length > 0 && (
              <div className="stack" style={{ gap: 4 }}>
                <strong>{t("ออเดอร์ที่ใช้โค้ดนี้")}</strong>
                <ul className="sa-uses">
                  {data.orders.map((o) => (
                    <li key={o.code + o.paid_at}>
                      <span>#{o.code}</span>
                      <span className="muted">{day(o.paid_at)}</span>
                      <span className="muted">-{baht(o.discount)}</span>
                      <b>{baht(o.total)}</b>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}
const day = (sec: number) => new Date(sec * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short" });
