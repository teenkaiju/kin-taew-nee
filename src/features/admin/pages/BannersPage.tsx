import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { reducedMotion, toast } from "@/lib/motion.tsx";
import { PageHead } from "../components/AdminLayout.tsx";
import { AdStats } from "./AdPage.tsx";
import { ask } from "../components/Ask.tsx";
import { dayMonth, whenTH } from "../lib/format.ts";

type Settings = {
  ad_order_price: number;
  banner_price: number;
  banner_slots: number;
  search_min_daily_budget: number;
  banner_view_tokens: number;
  banner_view_count: number;
  banner_min_daily_budget: number;
};
type Billing = "flat" | "per_view";
type Active = { id: string; shop_name: string; image_url: string; price: number; ends_at: number; billing: Billing; daily_budget: number; cost_today: number };
type Pending = { id: string; shop_name: string; image_url: string; price: number; created_at: number; billing: Billing; daily_budget: number };
type Cell = { slot: number; state: "live" | "pending" | "free"; shop_name?: string; until?: number };
type Schedule = {
  weeks: { start_day: string; end_day: string; cells: Cell[] }[];
  can_approve_now: boolean;
  next_free_at: number | null;
};
type Data = {
  settings: Settings;
  banners: Active[];
  pending_banners: Pending[];
  banner_slots: { used: number; total: number };
  banner_schedule: Schedule;
};

const REJECT_REASONS = ["ภาพไม่ชัดหรือตัวหนังสืออ่านยาก", "เนื้อหาไม่เหมาะสม", "ไม่เกี่ยวกับร้านหรืออาหาร"];

/** "15–21 ธ.ค." หรือ "29 ธ.ค.–4 ม.ค." จากวัน "YYYY-MM-DD" (ตามภาษาที่เลือก) */
function weekLabel(startDay: string, endDay: string) {
  const parts = (day: string) => {
    const [y, m, d] = day.split("-").map(Number);
    return { d, m, mon: new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(locale(), { month: "short", timeZone: "UTC" }) };
  };
  const a = parts(startDay);
  const b = parts(endDay);
  return a.m === b.m ? `${a.d}–${b.d} ${b.mon}` : `${a.d} ${a.mon}–${b.d} ${b.mon}`;
}

/**
 * แบนเนอร์โฆษณา (แคนวาส Admin-Banners): ช่องแบนเนอร์ · ตรวจแบนเนอร์ที่รอ · ราคาและจำนวนช่อง
 * ตารางช่องเป็นมุมมองสัปดาห์นี้/สัปดาห์หน้าของกฎเดิม (แบนเนอร์ 7 วันเริ่มนับตอนกดผ่าน) ไม่ได้จองเป็นรายสัปดาห์
 */
export default function BannersPage({ only, onDone }: { only?: string; onDone?: () => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const load = useCallback(() => {
    api<Data>("/admin/billing")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  async function act(path: string, json: unknown, done: string, leaveId?: string) {
    setError(null);
    try {
      await api(path, { method: "POST", json });
      if (leaveId) {
        setLeaving(leaveId);
        await new Promise((r) => setTimeout(r, reducedMotion() ? 120 : 200));
        setLeaving(null);
      }
      toast(done);
      if (onDone) onDone();
      else load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  if (!data) return error ? <ErrorBox message={error} /> : <Loading />;
  const review = only ? data.pending_banners.find((b) => b.id === only) : data.pending_banners[0];
  const schedule = data.banner_schedule;
  // ตารางช่องใช้กับแบนเนอร์เหมา 7 วันแบบเดิมเท่านั้น — แสดงเมื่อยังมีแบนเนอร์แบบนั้นค้างอยู่
  const legacy = schedule.weeks.some((w) => w.cells.some((c) => c.state !== "free"));

  const reviewCard = review && (
    <ReviewCard
      key={review.id}
      banner={review}
      leaving={leaving === review.id}
      more={only ? 0 : data.pending_banners.length - 1}
      canApprove={review.billing === "per_view" || schedule.can_approve_now}
      nextFreeAt={schedule.next_free_at}
      onApprove={() => act(`/admin/banners/${review.id}/approve`, {}, t("แบนเนอร์ของ {0} ขึ้นหน้าแรกแล้ว", { 0: review.shop_name }), review.id)}
      onReject={(note) =>
        act(
          `/admin/banners/${review.id}/reject`,
          { note },
          review.price > 0
            ? t("ไม่ให้ผ่านแล้ว คืน {0} Token ให้ {1}", { 0: review.price, 1: review.shop_name })
            : t("ไม่ให้ผ่านแล้ว แจ้ง {0} แล้ว", { 0: review.shop_name }),
          review.id
        )
      }
    />
  );
  // ในหน้าวันนี้: เฉพาะแบนเนอร์ที่เลือก
  if (only)
    return (
      <>
        <ErrorBox message={error} />
        {reviewCard ?? <div className="empty">{t("เรื่องนี้จัดการไปแล้ว")}</div>}
      </>
    );

  return (
    <>
      <PageHead title={t("โฆษณา")} />
      <AdStats />
      <ErrorBox message={error} />
      <div className="adm-split wide">
        <div className="stack" style={{ gap: 14, minWidth: 0 }}>
          {legacy && <h2>{t("ช่องแบนเนอร์เหมา 7 วัน (แบบเดิม)")}</h2>}
          {legacy && (
            <div className="adm-slots">
              {schedule.weeks.flatMap((w) =>
                w.cells.map((s) => (
                  <div key={`${w.start_day}-${s.slot}`} className={`adm-slot${s.state === "live" ? " taken" : s.state === "pending" ? " wait" : ""}`}>
                    <span className="k">{t("{0} ช่อง {1}", { 0: weekLabel(w.start_day, w.end_day), 1: s.slot })}</span>
                    <span className="v" title={s.until ? t("{0} · ถึง {1}", { 0: s.shop_name ?? "", 1: dayMonth(s.until) }) : s.shop_name}>
                      {s.state === "live" ? s.shop_name : s.state === "pending" ? t("รอตรวจ") : t("ว่าง")}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
          {reviewCard ?? (
            <section className="adm-card">
              <h2>{t("ตรวจแบนเนอร์")}</h2>
              <span className="adm-text adm-muted">{t("ยังไม่มีแบนเนอร์รอตรวจ")}</span>
            </section>
          )}
          {data.banners.length > 0 && (
            <section className="adm-card" aria-labelledby="live-h">
              <h2 id="live-h">{t("แบนเนอร์ที่ขึ้นอยู่")}</h2>
              {data.banners.map((b) => (
                <div key={b.id} className="stack" style={{ gap: 6 }}>
                  <img className="adm-banner-img" src={b.image_url} alt={t("แบนเนอร์ {0}", { 0: b.shop_name })} />
                  <div className="adm-card-head">
                    <span className="small">
                      {b.billing === "per_view"
                        ? t("{0} · วันนี้ใช้ {1}/{2} Token", { 0: b.shop_name, 1: b.cost_today, 2: b.daily_budget })
                        : t("{0} · ถึง {1}", { 0: b.shop_name, 1: dayMonth(b.ends_at) })}
                    </span>
                    <button
                      className="btn sm danger"
                      onClick={async () => {
                        const r = await ask({
                          title: t("เอาแบนเนอร์ของ {0} ลง?", { 0: b.shop_name }),
                          body: t("แบนเนอร์จะหายจากหน้าแรกทันที"),
                          choice: b.billing === "flat" ? { label: t("คืน Token ตามวันที่เหลือให้ร้านด้วย"), value: true } : undefined,
                          ok: t("เอาลง"),
                          danger: true,
                        });
                        if (!r) return;
                        act(`/admin/banners/${b.id}/cancel`, { refund: r.checked }, t("เอาแบนเนอร์ของ {0} ลงแล้ว", { 0: b.shop_name }));
                      }}
                    >
                      {t("เอาลง")}
                    </button>
                  </div>
                </div>
              ))}
            </section>
          )}
        </div>
        <PriceForm settings={data.settings} onSaved={() => (toast(t("บันทึกราคาแล้ว")), load())} onError={setError} />
      </div>
    </>
  );
}

/** ตรวจแบนเนอร์ 1 อัน: ติ๊กเช็กลิสต์ครบแล้วกดผ่านได้ · ไม่ผ่านต้องเลือกเหตุผล (ร้านได้ Token คืนเต็ม) */
function ReviewCard({
  banner: b,
  leaving,
  more,
  canApprove,
  nextFreeAt,
  onApprove,
  onReject,
}: {
  banner: Pending;
  leaving: boolean;
  more: number;
  canApprove: boolean;
  nextFreeAt: number | null;
  onApprove: () => void;
  onReject: (note: string) => void;
}) {
  const [checks, setChecks] = useState([false, false]);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [other, setOther] = useState("");
  const note = reason === "other" ? other.trim() : reason;
  const tick = (i: number) => setChecks((c) => c.map((v, j) => (j === i ? !v : v)));
  return (
    <section className={`adm-card${leaving ? " an-out-right" : ""}`} aria-labelledby="review-h">
      <div className="adm-card-head">
        <h2 id="review-h">{t("ตรวจแบนเนอร์ · {0}", { 0: b.shop_name })}</h2>
        {more > 0 && <span className="adm-tag warn">{t("รอตรวจอีก {0}", { 0: more })}</span>}
      </div>
      <img className="adm-banner-img" src={b.image_url} alt={t("แบนเนอร์ {0}", { 0: b.shop_name })} />
      <span className="adm-help">{t("ส่งเมื่อ {0} · แบนเนอร์ 3:1 (1200×400)", { 0: whenTH(b.created_at) })}</span>
      <label className="adm-tick">
        <input type="checkbox" checked={checks[0]} onChange={() => tick(0)} />
        {t("มีชื่อร้านบนรูป")}
      </label>
      <label className="adm-tick">
        <input type="checkbox" checked={checks[1]} onChange={() => tick(1)} />
        {t("ไม่มีข้อความเกินจริงหรือรูปที่ไม่ใช่อาหารของร้าน")}
      </label>
      <span className="adm-text adm-muted" style={{ fontSize: 13, lineHeight: 1.55 }}>
        {b.billing === "per_view"
          ? t('ป้าย "โฆษณา" ใส่ให้อัตโนมัติ ร้านตั้งงบวันละ {0} token หักตามการแสดงจริงหลังผ่าน', { 0: b.daily_budget })
          : t('ป้าย "โฆษณา" ใส่ให้อัตโนมัติ ร้านจ่าย {0} token แล้ว คืนเป็น token ถ้าไม่ผ่าน', { 0: b.price })}
      </span>
      {!canApprove && (
        <span className="adm-help">{nextFreeAt ? t("ช่องที่ขึ้นอยู่เต็ม กดผ่านได้ตั้งแต่ {0}", { 0: whenTH(nextFreeAt) }) : t("ยังไม่ได้เปิดช่องแบนเนอร์ ตั้งจำนวนช่องทางขวา")}</span>
      )}
      {!rejecting ? (
        <div className="adm-actions">
          <button className="btn primary" disabled={!checks.every(Boolean) || !canApprove} onClick={onApprove}>
            {canApprove || !nextFreeAt ? t("ผ่าน ขึ้นแบนเนอร์วันนี้") : t("ผ่าน ขึ้นแบนเนอร์ {0}", { 0: dayMonth(nextFreeAt) })}
          </button>
          <button className="btn danger" onClick={() => setRejecting(true)}>
            {b.price > 0 ? t("ไม่ผ่าน คืน token") : t("ไม่ผ่าน")}
          </button>
        </div>
      ) : (
        <div className="stack an-reveal" style={{ gap: 8 }}>
          <label className="field" htmlFor={`reject-${b.id}`}>
            {t("เหตุผลที่ไม่ผ่าน (ร้านจะเห็น)")}
          </label>
          <select id={`reject-${b.id}`} className="input" value={reason} onChange={(e) => setReason(e.target.value)}>
            <option value="">{t("เลือกเหตุผล")}</option>
            {REJECT_REASONS.map((r) => (
              <option key={r} value={r}>
                {t(r)}
              </option>
            ))}
            <option value="other">{t("อื่นๆ")}</option>
          </select>
          {reason === "other" && (
            <input
              className="input"
              maxLength={200}
              value={other}
              onChange={(e) => setOther(e.target.value)}
              placeholder={t("พิมพ์เหตุผล")}
              aria-label={t("พิมพ์เหตุผล")}
            />
          )}
          <div className="adm-actions">
            <button className="btn" onClick={() => (setRejecting(false), setReason(""), setOther(""))}>
              {t("กลับ")}
            </button>
            <button className="btn danger" disabled={!note} onClick={() => onReject(note)}>
              {b.price > 0 ? t("ไม่ให้ผ่านและคืน Token") : t("ไม่ให้ผ่าน")}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/** ราคาและจำนวนช่อง (ค่าที่ระบบรองรับอยู่แล้ว) */
function PriceForm({ settings, onSaved, onError }: { settings: Settings; onSaved: () => void; onError: (m: string) => void }) {
  const [f, setF] = useState({
    banner_view_tokens: String(settings.banner_view_tokens),
    banner_view_count: String(settings.banner_view_count),
    banner_min_daily_budget: String(settings.banner_min_daily_budget),
    banner_price: String(settings.banner_price),
    banner_slots: String(settings.banner_slots),
    ad_order_price: String(settings.ad_order_price),
    search_min_daily_budget: String(settings.search_min_daily_budget),
  });
  const [busy, setBusy] = useState(false);
  const changed = (Object.keys(f) as (keyof typeof f)[]).some((k) => f[k] !== String(settings[k]));
  const field = (k: keyof typeof f, label: string) => (
    <label className="field">
      {label}
      <input className="input" type="number" inputMode="numeric" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </label>
  );
  async function save() {
    setBusy(true);
    try {
      await api("/admin/settings", { method: "PUT", json: f });
      onSaved();
    } catch (e: any) {
      onError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="adm-card" id="prices" aria-labelledby="prices-h">
      <h2 id="prices-h">{t("ราคาและจำนวนช่อง")}</h2>
      {field("banner_view_tokens", t("แบนเนอร์: Token ที่หัก"))}
      {field("banner_view_count", t("แบนเนอร์: ต่อการแสดงกี่ครั้ง"))}
      {field("banner_min_daily_budget", t("แบนเนอร์: งบต่อวันขั้นต่ำ (token)"))}
      {field("banner_price", t("แบนเนอร์เหมา 7 วันแบบเดิม (token)"))}
      {field("banner_slots", t("จำนวนช่องแบนเนอร์เหมาแบบเดิม"))}
      {field("ad_order_price", t("การ์ดโฆษณาในรายการร้าน: ราคาต่อออเดอร์สำเร็จ (token)"))}
      {field("search_min_daily_budget", t("การ์ดโฆษณา: งบต่อวันขั้นต่ำ (token, ระบบใช้อย่างน้อยค่า 2 ออเดอร์)"))}
      <button className="btn primary" style={{ alignSelf: "flex-start" }} disabled={busy || !changed} onClick={save}>
        {t("บันทึกราคา")}
      </button>
      <span className="adm-help">{t("การเปลี่ยนราคาถูกบันทึกในบันทึกการกระทำ")}</span>
    </section>
  );
}
