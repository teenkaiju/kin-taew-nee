import { useCallback, useEffect, useState } from "react";
import { api, baht } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { t } from "@/lib/i18n.ts";
import { Note, PageHead } from "../components/AdminLayout.tsx";
import { ask } from "../components/Ask.tsx";
import { Switch } from "./AlertsPage.tsx";

type Settings = {
  enabled: boolean;
  friend_amount: number;
  reward_amount: number;
  min_order: number;
  reward_days: number;
  max_per_month: number;
  monthly_budget: number;
};
type Data = {
  settings: Settings;
  live: boolean;
  month: { spent: number; friend_orders: number; rewards_issued: number; rewards_used: number; payback_due: number };
};
type Form = Record<Exclude<keyof Settings, "enabled">, string>;

const MONEY = ["friend_amount", "reward_amount", "min_order", "monthly_budget"] as const;
const toForm = (s: Settings): Form => ({
  friend_amount: String(s.friend_amount / 100),
  reward_amount: String(s.reward_amount / 100),
  min_order: String(s.min_order / 100),
  monthly_budget: String(s.monthly_budget / 100),
  reward_days: String(s.reward_days),
  max_per_month: String(s.max_per_month),
});

/** ชวนเพื่อน (ลูกค้าชวนลูกค้า): แพลตฟอร์มออกส่วนลด ร้านได้เต็มราคา · ดีไซน์ AdminV2-Invite */
export default function InvitePage() {
  const [data, setData] = useState<Data | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () =>
      api<Data>("/admin/invite")
        .then((d) => {
          setData(d);
          setForm(toForm(d.settings));
        })
        .catch((e) => setError(e.message)),
    []
  );
  useEffect(() => {
    load();
  }, [load]);

  async function put(patch: Record<string, unknown>, msg: string) {
    setBusy(true);
    setError(null);
    try {
      await api("/admin/invite", { method: "PUT", json: patch });
      setSaved(msg);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggle() {
    if (!data) return;
    const on = !data.settings.enabled;
    const ok = await ask({
      title: on ? t("เปิดชวนเพื่อน?") : t("ปิดชวนเพื่อน?"),
      body: on ? t("ลูกค้าจะเห็นการ์ดชวนเพื่อนในหน้าบัญชี แพลตฟอร์มออกส่วนลดให้ ร้านได้เงินเต็มราคา") : t("การ์ดชวนเพื่อนจะหายทันที โค้ดรางวัลที่แจกไปแล้วยังใช้ได้จนหมดอายุ"),
      ok: on ? t("เปิดชวนเพื่อน") : t("ปิดชวนเพื่อน"),
      danger: !on,
    });
    if (ok) put({ enabled: on }, on ? t("เปิดชวนเพื่อนแล้ว") : t("ปิดชวนเพื่อนแล้ว"));
  }

  function saveForm(keys: readonly (keyof Form)[], msg: string) {
    if (!form) return;
    const patch: Record<string, number> = {};
    for (const k of keys) {
      const n = Number(form[k]);
      if (!form[k].trim() || !Number.isFinite(n) || n < 0) return setError(t("ใส่ตัวเลขตั้งแต่ 0 ขึ้นไป"));
      patch[k] = (MONEY as readonly string[]).includes(k) ? Math.round(n * 100) : Math.floor(n);
    }
    put(patch, msg);
  }

  if (!data || !form)
    return error ? (
      <>
        <PageHead title={t("ชวนเพื่อน")} />
        <ErrorBox message={error} />
      </>
    ) : (
      <Loading />
    );

  const s = data.settings;
  const m = data.month;
  const discountKeys = ["friend_amount", "reward_amount", "min_order", "reward_days", "max_per_month"] as const;
  const discountSame = discountKeys.every((k) => form[k] === toForm(s)[k]);
  const field = (k: keyof Form, label: string, unit: string, help?: string) => (
    <label className="field" style={{ width: 200 }}>
      {label}
      <span className="adm-inline">
        <input
          className="input"
          type="number"
          inputMode="decimal"
          min={0}
          value={form[k]}
          onChange={(e) => setForm({ ...form, [k]: e.target.value })}
          aria-describedby={help ? `${k}-h` : undefined}
        />
        <span className="small muted">{unit}</span>
      </span>
      {help && (
        <span id={`${k}-h`} className="small muted">
          {help}
        </span>
      )}
    </label>
  );

  const state = !s.enabled
    ? { tag: "", label: t("ปิดอยู่"), text: t("ลูกค้าไม่เห็นการ์ดชวนเพื่อน") }
    : data.live
      ? { tag: "ok", label: t("เปิดอยู่"), text: t("ลูกค้าเห็นการ์ดชวนเพื่อนในหน้าบัญชี") }
      : s.friend_amount <= 0
        ? { tag: "warn", label: t("ยังไม่แสดง"), text: t("เปิดแล้วแต่ยังไม่ได้ตั้งส่วนลดเพื่อน การ์ดจะแสดงเมื่อส่วนลดมากกว่า 0") }
        : { tag: "warn", label: t("ถึงงบแล้ว"), text: t("ใช้ครบงบเดือนนี้ การ์ดซ่อนเองจนสิ้นเดือน") };

  return (
    <>
      <PageHead title={t("ชวนเพื่อน")} />
      <p className="adm-help" style={{ marginTop: -8 }}>
        {t("แพลตฟอร์มออกส่วนลดให้ทั้งเพื่อนและคนชวน เปิดปิดได้ทันที")}
      </p>
      <ErrorBox message={error} />
      {saved && (
        <Note tone="info" icon="info">
          {saved}
        </Note>
      )}

      <section className="adm-card" aria-labelledby="inv-state-h">
        <div className="adm-card-head">
          <h2 id="inv-state-h">{t("สถานะชวนเพื่อน")}</h2>
          <span className={`adm-tag ${state.tag}`}>{state.label}</span>
        </div>
        <div className="adm-actions" style={{ justifyContent: "space-between" }}>
          <span className="stack" style={{ gap: 2 }}>
            <strong id="inv-switch-l">{s.enabled ? t("เปิดชวนเพื่อน") : t("ปิดชวนเพื่อน")}</strong>
            <span className="small muted">{state.text}</span>
          </span>
          <Switch on={s.enabled} labelledBy="inv-switch-l" disabled={busy} onToggle={toggle} />
        </div>
        <span className="adm-help">{t("แพลตฟอร์มออกส่วนลด ร้านได้เงินเต็มราคา เราโอนคืนส่วนลดให้ร้านทุกวัน 11:00")}</span>
      </section>

      <section className="adm-card" aria-labelledby="inv-amt-h">
        <h2 id="inv-amt-h">{t("ส่วนลดที่แจก")}</h2>
        <span className="adm-help">{t("ตัวเลขใหม่ใช้กับโค้ดที่แจกหลังบันทึก โค้ดเดิมใช้ตามเดิม")}</span>
        <div className="adm-actions" style={{ alignItems: "flex-start", flexWrap: "wrap" }}>
          {field("friend_amount", t("เพื่อนที่ถูกชวนได้"), "฿", t("ใช้กับออเดอร์แรกเท่านั้น"))}
          {field("reward_amount", t("คนชวนได้"), "฿", t("ได้เมื่อเพื่อนสั่งสำเร็จ 1 ออเดอร์"))}
          {field("min_order", t("ยอดสั่งขั้นต่ำ"), "฿", t("ต่ำกว่านี้ใช้โค้ดไม่ได้"))}
          {field("reward_days", t("โค้ดคนชวนหมดอายุใน"), t("วัน"), t("นับจากวันที่ได้โค้ด"))}
          {field("max_per_month", t("ชวนได้สูงสุด"), t("คน"), t("ต่อคนต่อเดือน"))}
        </div>
        <div className="adm-actions">
          <button className="btn" disabled={discountSame || busy} onClick={() => setForm({ ...form, ...pick(toForm(s), discountKeys) })}>
            {t("ยกเลิกการแก้")}
          </button>
          <button className="btn primary" disabled={discountSame || busy} onClick={() => saveForm(discountKeys, t("บันทึกส่วนลดแล้ว"))}>
            {t("บันทึกส่วนลด")}
          </button>
        </div>
      </section>

      <div className="adm-two">
        <section className="adm-card" aria-labelledby="inv-budget-h">
          <h2 id="inv-budget-h">{t("งบต่อเดือน")}</h2>
          <div className="adm-actions" style={{ alignItems: "flex-end" }}>
            {field("monthly_budget", t("งบสูงสุดเดือนนี้"), "฿")}
            <button
              className="btn"
              disabled={form.monthly_budget === toForm(s).monthly_budget || busy}
              onClick={() => saveForm(["monthly_budget"], t("บันทึกงบแล้ว"))}
            >
              {t("บันทึก")}
            </button>
          </div>
          <span className="adm-help">{t("ถึงงบแล้ว การ์ดชวนเพื่อนจะซ่อนเองจนสิ้นเดือน · ใส่ 0 = ไม่จำกัด")}</span>
          <div className="adm-kv">
            <span>{t("ใช้ไปแล้วเดือนนี้")}</span>
            <strong>{s.monthly_budget > 0 ? `${baht(m.spent)} / ${baht(s.monthly_budget)}` : baht(m.spent)}</strong>
          </div>
        </section>

        <section className="adm-card" aria-labelledby="inv-month-h">
          <h2 id="inv-month-h">{t("เดือนนี้")}</h2>
          <div className="adm-kv">
            <span>{t("เพื่อนที่สั่งออเดอร์แรก")}</span>
            <strong>{t("{n} ออเดอร์", { n: m.friend_orders })}</strong>
          </div>
          <div className="adm-kv">
            <span>{t("โค้ดคนชวนที่แจก")}</span>
            <strong>{t("{n} ใบ", { n: m.rewards_issued })}</strong>
          </div>
          <div className="adm-kv">
            <span>{t("โค้ดคนชวนที่ใช้แล้ว")}</span>
            <strong>{t("{n} ใบ", { n: m.rewards_used })}</strong>
          </div>
          <div className="adm-kv">
            <span>{t("แพลตฟอร์มจ่าย (รวมทั้งสองฝั่ง)")}</span>
            <strong>{baht(m.spent)}</strong>
          </div>
        </section>
      </div>

      <div className="adm-two">
        <section className="adm-card" aria-labelledby="inv-pay-h">
          <h2 id="inv-pay-h">{t("ค้างโอนคืนร้าน")}</h2>
          <span className="adm-help">{t("ลูกค้าจ่ายร้านตรง ร้านจึงรับเงินน้อยลงเท่าส่วนลด ส่วนลดชวนเพื่อนเป็นโค้ดจากเรา เราโอนเงินคืนให้ร้านทุกวันตอน 11:00")}</span>
          <div className="adm-kv">
            <span>{t("ยอดค้างโอน")}</span>
            <strong>{baht(m.payback_due)}</strong>
          </div>
          <Link className="btn sm" href="/admin/payback">
            {t("ไปหน้าโอนคืนส่วนลดให้ร้าน")}
          </Link>
        </section>

        <section className="adm-card" aria-labelledby="inv-fraud-h">
          <h2 id="inv-fraud-h">{t("กันโกง")}</h2>
          <ul className="adm-checks" style={{ margin: 0, paddingLeft: 0, listStyle: "none" }}>
            <li>
              <span className="ok">✓</span> {t("1 บัญชีรับส่วนลดเพื่อนได้ครั้งเดียว และต้องยังไม่เคยสั่ง")}
            </li>
            <li>
              <span className="ok">✓</span> {t("ใช้รหัสของตัวเองไม่ได้")}
            </li>
            <li>
              <span className="ok">✓</span> {t("คนชวนได้โค้ดเมื่อเพื่อนรับของแล้ว ออเดอร์ที่ยกเลิกไม่นับ")}
            </li>
          </ul>
        </section>
      </div>
    </>
  );
}

function pick<T extends object, K extends keyof T>(o: T, keys: readonly K[]): Pick<T, K> {
  const r = {} as Pick<T, K>;
  for (const k of keys) r[k] = o[k];
  return r;
}
