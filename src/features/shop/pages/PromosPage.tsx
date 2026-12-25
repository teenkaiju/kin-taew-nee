import { useCallback, useEffect, useMemo, useState } from "react";
import { api, baht } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { DealStats, DealTabs, Steps } from "@/features/shop/components/Deals.tsx";
import { Sheet, Switch } from "@/features/shop/components/Sheet.tsx";
import { shopAsk } from "@/features/shop/components/ShopAsk.tsx";
import { promoIsDeep, runningOut } from "@shared/deal-checks.ts";
import { toast } from "@/lib/motion.tsx";
import { getLang, locale, t } from "@/lib/i18n.ts";
import { DAY_EN, DAY_TH } from "@shared/hours.ts";
import {
  describePromo,
  itemUnitSaving,
  promoLive,
  scheduleText,
  type BogoConfig,
  type ComboConfig,
  type ItemConfig,
  type Promo,
  type PromoKind,
  type SpendConfig,
} from "@shared/promo.ts";

type MenuItem = { id: string; name: string; price: number; sellable: number; options: { min: number }[] };
type Data = { promotions: (Promo & { created_at: number })[]; month: { orders: number; saving: number }; max: number };

type Form = {
  kind: PromoKind;
  name: string;
  combo: Record<string, number>;
  comboPrice: string;
  itemIds: string[];
  mode: "baht" | "percent" | "free_delivery";
  value: string;
  max: string;
  min: string;
  bogoItem: string;
  timed: boolean;
  days: number[];
  from: string;
  to: string;
  ends: string;
};

const KIND_LABEL: Record<PromoKind, [string, string]> = {
  combo: ["ชุดคอมโบ", "หลายเมนูราคาพิเศษ"],
  item: ["ลดราคาเมนู", "ลดเป็นบาทหรือ %"],
  spend: ["ซื้อครบลด", "ครบ X บาท ลด Y หรือส่งฟรี"],
  bogo: ["ซื้อ 1 แถม 1", "เมนูที่เลือก"],
};

const EMPTY: Form = {
  kind: "combo",
  name: "",
  combo: {},
  comboPrice: "",
  itemIds: [],
  mode: "baht",
  value: "",
  max: "",
  min: "",
  bogoItem: "",
  timed: false,
  days: [1, 2, 3, 4, 5],
  from: "14:00",
  to: "16:00",
  ends: "",
};

const satang = (v: string) => Math.round(Number(v) * 100);
const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
const toHHMM = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const dayEnd = (d: string) => Math.floor(Date.parse(`${d}T23:59:59+07:00`) / 1000);
const toDay = (sec: number) => new Date(sec * 1000 + 7 * 3600_000).toISOString().slice(0, 10);
const today = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

function formOf(p: Promo): Form {
  const f: Form = { ...EMPTY, kind: p.kind, name: p.name, ends: p.ends_at ? toDay(p.ends_at) : "" };
  if (p.schedule) Object.assign(f, { timed: true, days: p.schedule.days, from: toHHMM(p.schedule.from), to: toHHMM(p.schedule.to) });
  if (p.kind === "combo") {
    const c = p.config as ComboConfig;
    f.combo = Object.fromEntries(c.items.map((x) => [x.id, x.qty]));
    f.comboPrice = String(c.price / 100);
  } else if (p.kind === "item") {
    const c = p.config as ItemConfig;
    Object.assign(f, {
      itemIds: c.item_ids,
      mode: c.mode,
      value: String(c.mode === "baht" ? c.value / 100 : c.value),
      max: c.max != null ? String(c.max / 100) : "",
    });
  } else if (p.kind === "spend") {
    const c = p.config as SpendConfig;
    Object.assign(f, {
      min: String(c.min / 100),
      mode: c.mode,
      value: c.mode === "free_delivery" ? "" : String(c.mode === "baht" ? c.value / 100 : c.value),
      max: c.max != null ? String(c.max / 100) : "",
    });
  } else f.bogoItem = (p.config as BogoConfig).item_id;
  return f;
}

function configOf(f: Form) {
  const pct = f.mode === "percent";
  if (f.kind === "combo") return { items: Object.entries(f.combo).map(([id, qty]) => ({ id, qty })), price: satang(f.comboPrice) };
  if (f.kind === "item")
    return { item_ids: f.itemIds, mode: pct ? "percent" : "baht", value: pct ? Number(f.value) : satang(f.value), max: pct && f.max ? satang(f.max) : null };
  if (f.kind === "spend")
    return {
      min: satang(f.min),
      mode: f.mode,
      value: f.mode === "free_delivery" ? 0 : pct ? Number(f.value) : satang(f.value),
      max: pct && f.max ? satang(f.max) : null,
    };
  return { item_id: f.bogoItem };
}

/** ส่งเสริมการขาย: ชุดคอมโบ ลดราคาเมนู ซื้อครบลด ซื้อ 1 แถม 1 · ส่วนลดออกจากเงินของร้าน */
export default function PromosPage() {
  const [data, setData] = useState<Data | null>(() => last("/shop/promotions"));
  const [menu, setMenu] = useState<MenuItem[]>(() => last<{ items: MenuItem[] }>("/shop/menu")?.items ?? []);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [busy, setBusy] = useState(false);
  /** 1 แบบ · 2 รายละเอียด · 3 ช่วงเวลาและตรวจ */
  const [step, setStep] = useState(1);

  const load = useCallback(
    () =>
      fetchRecent<Data>("/shop/promotions")
        .then(setData)
        .catch((e) => setError(e.message)),
    []
  );
  useEffect(() => {
    load();
    fetchRecent<{ items: MenuItem[] }>("/shop/menu")
      .then((r) => setMenu(r.items))
      .catch(() => setMenu([]));
  }, [load]);

  const byId = useMemo(() => new Map(menu.map((m) => [m.id, m])), [menu]);
  const nameOf = (id: string) => byId.get(id)?.name;

  /** แก้โปรเดิม · copy = เอาค่าเดิมไปสร้างใหม่ (ใช้อีกครั้ง) · kind = เริ่มจากการ์ดแบบที่แตะ */
  function open(p: Promo | null, opts: { copy?: boolean; kind?: PromoKind } = {}) {
    setError(null);
    const f = p ? formOf(p) : { ...EMPTY, kind: opts.kind ?? "combo" };
    setForm(opts.copy ? { ...f, ends: "" } : f);
    setEditing(p && !opts.copy ? p.id : "new");
    setStep(p || opts.kind ? 2 : 1);
  }

  async function save() {
    setBusy(true);
    setError(null);
    const body = {
      kind: form.kind,
      name: form.name,
      config: configOf(form),
      schedule: form.timed ? { days: form.days, from: toMin(form.from), to: toMin(form.to) } : null,
      ends_at: form.ends ? dayEnd(form.ends) : null,
    };
    try {
      if (editing === "new") await api("/shop/promotions", { method: "POST", json: body });
      else await api(`/shop/promotions/${editing}`, { method: "PATCH", json: body });
      setEditing(null);
      toast(t("บันทึกโปรโมชันแล้ว"));
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggle(p: Promo) {
    try {
      await api(`/shop/promotions/${p.id}`, { method: "PATCH", json: { active: !p.active } });
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function remove(p: Promo) {
    if (!(await shopAsk({ title: t("ลบโปร {0}?", { 0: p.name }), body: t("ออเดอร์ที่ใช้ไปแล้วไม่เปลี่ยน"), ok: t("ลบ"), danger: true }))) return;
    try {
      await api(`/shop/promotions/${p.id}/delete`, { method: "POST" });
      if (editing === p.id) setEditing(null);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  if (!data) return error ? <ErrorBox message={error} /> : <Loading />;
  const nowSec = Date.now() / 1000;
  const liveCount = data.promotions.filter((p) => promoLive(p, nowSec)).length;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm({ ...form, [k]: v });
  const comboable = menu.filter((m) => !m.options.some((g) => g.min > 0));

  const describe = (p: Promo) => {
    if (p.kind === "combo") {
      const c = p.config as ComboConfig;
      const normal = c.items.reduce((s, x) => s + (byId.get(x.id)?.price ?? 0) * x.qty, 0);
      const names = c.items.map((x) => (x.qty > 1 ? `${nameOf(x.id) ?? "?"} ×${x.qty}` : (nameOf(x.id) ?? "?"))).join(" + ");
      return normal > c.price ? t("{0} {1} (ปกติ {2})", { 0: names, 1: baht(c.price), 2: baht(normal) }) : `${names} ${baht(c.price)}`;
    }
    return describePromo(p, nameOf);
  };

  const statusOf = (p: Promo): [string, "ok" | "warn" | ""] => {
    if (!p.active) return [t("ปิดอยู่"), ""];
    if (p.ends_at != null && p.ends_at < nowSec) return [t("หมดอายุ"), ""];
    if (promoLive(p, nowSec)) return [t("ใช้อยู่ตอนนี้"), "ok"];
    return [t("นอกช่วงเวลา"), "warn"];
  };

  const draft = { kind: form.kind, config: configOf(form) } as Pick<Promo, "kind" | "config">;
  const until = (sec: number) => new Date(sec * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short" });
  const when = form.timed ? scheduleText({ days: [...form.days].sort((x, y) => x - y), from: toMin(form.from), to: toMin(form.to) }) : t("ทุกวัน");
  const kindCards = (pick: (k: PromoKind) => void, on?: PromoKind) => (
    <div className="promo-kinds">
      {(Object.keys(KIND_LABEL) as PromoKind[]).map((k) => (
        <button key={k} type="button" className={on === k ? "on" : ""} onClick={() => pick(k)}>
          <b>{t(KIND_LABEL[k][0])}</b>
          <span className="small muted">{t(KIND_LABEL[k][1])}</span>
        </button>
      ))}
    </div>
  );
  const full = data.promotions.length >= data.max;

  return (
    <div className="sa-page wide">
      <div className="sa-title">
        <h1>{t("โปรและโค้ดส่วนลด")}</h1>
        {data.promotions.length > 0 && (
          <button className="sa-cap ink" onClick={() => open(null)} disabled={full} aria-haspopup="dialog">
            {t("+ สร้างโปรโมชัน")}
          </button>
        )}
      </div>
      <DealTabs at="promos" />
      <DealStats
        rows={[
          { label: t("ใช้อยู่ตอนนี้"), value: String(liveCount) },
          { label: t("ออเดอร์ 30 วัน"), value: String(data.month.orders) },
          {
            label: t("ส่วนลด 30 วัน"),
            value: baht(data.month.saving),
            info: (
              <>
                <p>{t("ส่วนลดออกจากเงินของร้านเอง ลูกค้าโอนยอดหลังหักส่วนลดแล้ว")}</p>
                <p>{t("โปรคิดอัตโนมัติในตะกร้า 1 เมนูได้ 1 โปร (เอาที่ลดมากกว่า) ซื้อครบลดใช้ได้ 1 โปรต่อออเดอร์ แล้วจึงหักโค้ดส่วนลด")}</p>
              </>
            ),
          },
        ]}
      />
      {editing === null && <ErrorBox message={error} />}
      {data.promotions.length === 0 && (
        <section className="stack" style={{ gap: 10 }}>
          <h2 style={{ fontSize: 17, margin: 0 }}>{t("ยังไม่มีโปร เลือกแบบที่อยากทำ")}</h2>
          {kindCards((kind) => open(null, { kind }))}
        </section>
      )}
      {data.promotions.length > 0 && (
        <ul className="sa-deals">
          {data.promotions.map((p) => {
            const [label, tone] = statusOf(p);
            const over = p.ends_at != null && p.ends_at < nowSec;
            const soon = p.active && !over ? runningOut({ ends_at: p.ends_at }, nowSec) : null;
            return (
              <li key={p.id}>
                <div className="top">
                  <span className="txt">
                    <strong>{p.name}</strong>
                    <span className={`badge ${tone}`}>{label}</span>
                    {soon && "days" in soon && <span className="badge warn">{t("หมดใน {0} วัน", { 0: soon.days })}</span>}
                  </span>
                  {!over && <Switch on={!!p.active} label={t("เปิดใช้ {0}", { 0: p.name })} onChange={() => toggle(p)} />}
                </div>
                <p>{describe(p)}</p>
                <p className="small muted">
                  {p.schedule ? scheduleText(p.schedule) : t("ทุกวัน")}
                  {p.ends_at ? ` · ${t("ถึง {0}", { 0: until(p.ends_at) })}` : ""}
                </p>
                <div className="acts">
                  <button onClick={() => open(p)}>{t("แก้ไข")}</button>
                  <button disabled={full} onClick={() => open(p, { copy: true })}>
                    {over || !p.active ? t("ใช้อีกครั้ง") : t("ทำสำเนา")}
                  </button>
                  <button className="bad" onClick={() => remove(p)} aria-label={t("ลบโปร {0}", { 0: p.name })}>
                    {t("ลบ")}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {data.promotions.length > 0 && <span className="small muted">{t("ชุดที่มีเมนู/วัตถุดิบหมด จะหมดตามอัตโนมัติ")}</span>}
      {editing !== null && (
        <Sheet
          title={editing !== "new" ? t("แก้โปร {0}", { 0: form.name }) : step === 1 ? t("เลือกแบบโปร") : t(KIND_LABEL[form.kind][0])}
          wide
          onClose={() => !busy && setEditing(null)}
        >
          <Steps at={step} of={3} />
          {step === 1 ? (
            kindCards((kind) => {
              setForm({ ...form, kind, mode: kind === "spend" || kind === "item" ? form.mode : "baht" });
              setStep(2);
            }, form.kind)
          ) : (
            <form
              className="stack"
              style={{ gap: 16 }}
              onSubmit={(e) => {
                e.preventDefault();
                if (step === 2) return setStep(3);
                save();
              }}
            >
              {step === 2 && (
                <>
                  <label className="field">
                    {t("ชื่อโปร")}
                    <input
                      className="input"
                      value={form.name}
                      onChange={(e) => set("name", e.target.value)}
                      maxLength={60}
                      placeholder={t("เช่น ชุดอิ่มคุ้ม")}
                      required
                    />
                  </label>

                  {form.kind === "combo" && <ComboFields form={form} setForm={setForm} items={comboable} byId={byId} hidden={menu.length - comboable.length} />}

                  {form.kind === "item" && (
                    <>
                      <fieldset className="stack" style={{ gap: 6, border: 0, padding: 0, margin: 0 }}>
                        <legend className="small muted" style={{ marginBottom: 4 }}>
                          {t("เมนูที่ลดราคา")}
                        </legend>
                        <div className="promo-pick">
                          {menu.map((m) => (
                            <label key={m.id} className="check">
                              <input
                                type="checkbox"
                                checked={form.itemIds.includes(m.id)}
                                onChange={(e) => set("itemIds", e.target.checked ? [...form.itemIds, m.id] : form.itemIds.filter((x) => x !== m.id))}
                              />
                              <span>
                                {m.name} <span className="muted">{baht(m.price)}</span>
                              </span>
                            </label>
                          ))}
                        </div>
                      </fieldset>
                      <AmountFields form={form} set={set} modes={["baht", "percent"]} />
                      {form.value && form.itemIds.length > 0 && (
                        <span className="small" style={{ color: "var(--ok)" }}>
                          {form.itemIds
                            .slice(0, 3)
                            .map((id) => {
                              const m = byId.get(id);
                              if (!m) return "";
                              const cfg = configOf(form) as ItemConfig;
                              return `${m.name} ${baht(m.price - itemUnitSaving(cfg, m.price))}`;
                            })
                            .join(" · ")}
                          {form.itemIds.length > 3 ? " …" : ""}
                        </span>
                      )}
                    </>
                  )}

                  {form.kind === "spend" && (
                    <>
                      <label className="field">
                        {t("ซื้อครบ (บาท)")}
                        <input
                          className="input"
                          inputMode="decimal"
                          value={form.min}
                          onChange={(e) => set("min", e.target.value)}
                          required
                          style={{ maxWidth: 200 }}
                        />
                      </label>
                      <AmountFields form={form} set={set} modes={["baht", "percent", "free_delivery"]} />
                      {form.mode === "free_delivery" && <span className="small muted">{t("ใช้กับออเดอร์ร้านส่งเท่านั้น ค่าส่งเป็น 0")}</span>}
                    </>
                  )}

                  {form.kind === "bogo" && (
                    <label className="field">
                      {t("เมนูที่ซื้อ 1 แถม 1")}
                      <select className="input" value={form.bogoItem} onChange={(e) => set("bogoItem", e.target.value)} required>
                        <option value="">{t("เลือกเมนู")}</option>
                        {menu.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} {baht(m.price)}
                          </option>
                        ))}
                      </select>
                      <span className="small muted">{t("สั่ง 2 ชิ้น จ่าย 1 ชิ้น (แถมราคาตั้งต้น ตัวเลือกเสริมคิดเงินปกติ)")}</span>
                    </label>
                  )}

                  {form.kind === "combo" && <ComboPreview form={form} byId={byId} />}
                </>
              )}
              {step === 3 && (
                <>
                  <div className="stack" style={{ gap: 4 }}>
                    <span className="small muted">{t("ช่วงเวลา")}</span>
                    <div className="seg-tabs" role="radiogroup" aria-label={t("ช่วงเวลา")}>
                      <button type="button" role="radio" aria-checked={!form.timed} className={!form.timed ? "on" : ""} onClick={() => set("timed", false)}>
                        {t("ทุกวัน ตลอดเวลาเปิดร้าน")}
                      </button>
                      <button type="button" role="radio" aria-checked={form.timed} className={form.timed ? "on" : ""} onClick={() => set("timed", true)}>
                        {t("เลือกวันและเวลา")}
                      </button>
                    </div>
                  </div>
                  {form.timed && (
                    <div className="stack" style={{ gap: 8 }}>
                      <div className="row wrap" style={{ gap: 6 }} role="group" aria-label={t("วัน")}>
                        {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                          const on = form.days.includes(d);
                          return (
                            <button
                              key={d}
                              type="button"
                              className={`chip${on ? " on" : ""}`}
                              aria-pressed={on}
                              onClick={() => set("days", on ? form.days.filter((x) => x !== d) : [...form.days, d])}
                            >
                              {(getLang() === "en" ? DAY_EN : DAY_TH)[d]}
                            </button>
                          );
                        })}
                      </div>
                      <div className="row wrap" style={{ gap: 12 }}>
                        <label className="field">
                          {t("ตั้งแต่")}
                          <input className="input" type="time" value={form.from} onChange={(e) => set("from", e.target.value)} />
                        </label>
                        <label className="field">
                          {t("ถึง")}
                          <input className="input" type="time" value={form.to} onChange={(e) => set("to", e.target.value)} />
                        </label>
                      </div>
                    </div>
                  )}
                  <label className="field" style={{ maxWidth: 260 }}>
                    {t("ถึงวันที่ (ว่าง = ไม่มีวันหมด)")}
                    <input className="input" type="date" value={form.ends} min={today()} onChange={(e) => set("ends", e.target.value)} />
                  </label>

                  <div className="sa-sum">
                    <strong>{form.name}</strong>
                    <span>{describe({ ...draft, name: form.name } as Promo)}</span>
                    <span>
                      {when}
                      {form.ends ? ` · ${t("ถึง {0}", { 0: until(dayEnd(form.ends)) })}` : ` · ${t("ไม่มีวันหมด")}`}
                    </span>
                  </div>
                  {promoIsDeep(draft, (id) => byId.get(id)?.price ?? 0) && (
                    <div className="notice warn">{t("ลดเกินครึ่งราคา ส่วนลดออกจากเงินของร้าน ตรวจตัวเลขอีกครั้งก่อนบันทึก")}</div>
                  )}
                </>
              )}
              <ErrorBox message={error} />
              <div className="row" style={{ gap: 8 }}>
                {(step === 3 || editing === "new") && (
                  <button className="sv2-btn" type="button" onClick={() => setStep(step - 1)} disabled={busy}>
                    {t("ย้อนกลับ")}
                  </button>
                )}
                <button className="sv2-btn primary" style={{ flex: 1 }} type="submit" disabled={busy}>
                  {step === 2 ? t("ต่อไป") : busy ? t("กำลังบันทึก…") : t("บันทึกโปรโมชัน")}
                </button>
              </div>
            </form>
          )}
        </Sheet>
      )}
    </div>
  );
}

function AmountFields({ form, set, modes }: { form: Form; set: <K extends keyof Form>(k: K, v: Form[K]) => void; modes: Form["mode"][] }) {
  const label = { baht: t("บาท"), percent: "%", free_delivery: t("ส่งฟรี") };
  const mode = modes.includes(form.mode) ? form.mode : "baht";
  return (
    <>
      <div className="stack" style={{ gap: 4 }}>
        <span className="small muted">{t("ลดเป็น")}</span>
        <div className="seg-tabs" role="radiogroup" aria-label={t("ลดเป็น")}>
          {modes.map((m) => (
            <button key={m} type="button" role="radio" aria-checked={mode === m} className={mode === m ? "on" : ""} onClick={() => set("mode", m)}>
              {label[m]}
            </button>
          ))}
        </div>
      </div>
      {mode !== "free_delivery" && (
        <div className="row wrap" style={{ gap: 12 }}>
          <label className="field">
            {mode === "baht" ? t("ลด (บาท)") : t("ลด (%)")}
            <input className="input" inputMode="decimal" value={form.value} onChange={(e) => set("value", e.target.value)} required style={{ maxWidth: 160 }} />
          </label>
          {mode === "percent" && (
            <label className="field">
              {t("ลดสูงสุด (บาท)")}
              <input
                className="input"
                inputMode="decimal"
                value={form.max}
                onChange={(e) => set("max", e.target.value)}
                placeholder={t("ไม่จำกัด")}
                style={{ maxWidth: 160 }}
              />
            </label>
          )}
        </div>
      )}
    </>
  );
}

function ComboFields({
  form,
  setForm,
  items,
  byId,
  hidden,
}: {
  form: Form;
  setForm: (f: Form) => void;
  items: MenuItem[];
  byId: Map<string, MenuItem>;
  hidden: number;
}) {
  const [pick, setPick] = useState("");
  const chosen = Object.entries(form.combo);
  const normal = chosen.reduce((s, [id, q]) => s + (byId.get(id)?.price ?? 0) * q, 0);
  const price = form.comboPrice ? satang(form.comboPrice) : 0;
  const setQty = (id: string, q: number) => {
    const combo = { ...form.combo };
    if (q <= 0) delete combo[id];
    else combo[id] = Math.min(10, q);
    setForm({ ...form, combo });
  };
  return (
    <>
      <div className="stack" style={{ gap: 6 }}>
        <span className="small muted">{t("เมนูในชุด")}</span>
        {chosen.length > 0 && (
          <div className="row wrap" style={{ gap: 6 }}>
            {chosen.map(([id, q]) => {
              const m = byId.get(id);
              return (
                <span key={id} className="combo-chip">
                  {m?.name ?? "?"} {m ? baht(m.price) : ""}
                  <button type="button" aria-label={t("ลดจำนวน {0}", { 0: m?.name ?? "" })} onClick={() => setQty(id, q - 1)}>
                    −
                  </button>
                  ×{q}
                  <button type="button" aria-label={t("เพิ่มจำนวน {0}", { 0: m?.name ?? "" })} onClick={() => setQty(id, q + 1)}>
                    +
                  </button>
                </span>
              );
            })}
          </div>
        )}
        <div className="row wrap" style={{ gap: 8 }}>
          <select className="input" value={pick} onChange={(e) => setPick(e.target.value)} aria-label={t("เพิ่มเมนูในชุด")} style={{ maxWidth: 280 }}>
            <option value="">{t("เลือกเมนู")}</option>
            {items
              .filter((m) => !form.combo[m.id])
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} {baht(m.price)}
                </option>
              ))}
          </select>
          <button
            type="button"
            className="btn"
            disabled={!pick}
            onClick={() => {
              setQty(pick, 1);
              setPick("");
            }}
          >
            {t("+ เพิ่มเมนู")}
          </button>
        </div>
        {hidden > 0 && <span className="small muted">{t("เมนูที่ลูกค้าต้องเลือกตัวเลือก (เช่น ขนาด) ใส่ในชุดไม่ได้")}</span>}
      </div>
      <div className="row wrap" style={{ gap: 12, alignItems: "flex-end" }}>
        <label className="field">
          {t("ราคาชุด (บาท)")}
          <input
            className="input"
            inputMode="decimal"
            value={form.comboPrice}
            onChange={(e) => setForm({ ...form, comboPrice: e.target.value })}
            required
            style={{ maxWidth: 140 }}
          />
        </label>
        {normal > 0 && price > 0 && (
          <span className="small" style={{ paddingBottom: 12, color: price < normal ? "var(--ok)" : "var(--bad)" }}>
            {price < normal
              ? t("ลูกค้าประหยัด {0} ({1}%)", { 0: baht(normal - price), 1: Math.round(((normal - price) / normal) * 100) })
              : t("ราคาชุดไม่ถูกกว่าซื้อแยก ({0})", { 0: baht(normal) })}
          </span>
        )}
      </div>
    </>
  );
}

function ComboPreview({ form, byId }: { form: Form; byId: Map<string, MenuItem> }) {
  const chosen = Object.entries(form.combo);
  if (!chosen.length || !form.comboPrice) return null;
  const normal = chosen.reduce((s, [id, q]) => s + (byId.get(id)?.price ?? 0) * q, 0);
  return (
    <div className="stack" style={{ gap: 6, borderTop: "1px solid var(--line-soft)", paddingTop: 10 }}>
      <span className="small muted">{t('ลูกค้าจะเห็นแบบนี้ (หมวด "โปรโมชัน" บนสุดของหน้าเมนู)')}</span>
      <div className="row" style={{ gap: 10, border: "1px solid var(--line)", borderRadius: 12, padding: "10px 12px", maxWidth: 360 }}>
        <div className="promo-thumb">{t("โปร")}</div>
        <div className="stack spacer" style={{ gap: 0 }}>
          <strong>{form.name || t("ชื่อโปร")}</strong>
          <span className="small muted">{chosen.map(([id, q]) => (q > 1 ? `${byId.get(id)?.name} ×${q}` : byId.get(id)?.name)).join(" + ")}</span>
          <span>
            <b className="price">{baht(satang(form.comboPrice))}</b> {normal > satang(form.comboPrice) && <s className="small muted">{baht(normal)}</s>}
          </span>
        </div>
      </div>
    </div>
  );
}
