import { useCallback, useEffect, useRef, useState } from "react";
import { api, upload } from "@/lib/api.ts";
import { compressImage, uploadSlip } from "@/lib/image.ts";
import { ImageTips, useImageCrop } from "@/components/ImageCrop.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { t, translated, locale } from "@/lib/i18n.ts";
import { inShopApp } from "@/lib/shop-app.ts";

type Ledger = { delta: number; kind: string; note: string; created_at: number };
type Fee = { id: string; month: string; fee: number; tier: number; status: "unpaid" | "paid" | "overdue" | "waived"; due_at: number; paid_at: number | null };
type Topup = { id: string; amount: number; status: string; admin_note: string | null; created_at: number };
type Data = {
  balance: number;
  fee_overdue: boolean;
  ledger: Ledger[];
  platform: {
    month: string;
    completed: number;
    first_month: boolean;
    estimate: { tier: number; fee: number };
    tier: number;
    next_at: number | null;
    next_fee: number | null;
    history: Fee[];
  };
  topup: { available: boolean; receiver_name: string; min: number; max: number; recent: Topup[] };
  ads: {
    order_price: number;
    search: { active: boolean; daily_budget: number; min_daily_budget: number; today_clicks: number; today_orders: number; today_spent: number };
    banner: {
      price: number;
      days: number;
      slots: number;
      used: number;
      view_tokens: number;
      view_count: number;
      min_daily_budget: number;
      mine: {
        id: string;
        starts_at: number;
        ends_at: number;
        review: "pending" | "approved";
        billing: "flat" | "per_view";
        daily_budget: number;
        stats: { views: number; taps: number; cost: number; today_views: number; today_taps: number; today_cost: number } | null;
      } | null;
      rejected: { id: string; review_note: string; price: number; reviewed_at: number } | null;
    };
  };
};

const n = (v: number) => v.toLocaleString(locale());
const when = (sec: number) => {
  const d = new Date(sec * 1000);
  const today = new Date();
  const time = d.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === today.toDateString() ? t("วันนี้ {0}", { 0: time }) : d.toLocaleDateString(locale(), { day: "numeric", month: "short" });
};
const thMonth = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString(locale(), { month: "short" });
const FEE_STATUS: Record<Fee["status"], [string, string]> = translated({
  paid: ["หักแล้ว", "ok"],
  unpaid: ["รอหัก (Token ไม่พอ)", "warn"],
  overdue: ["เลยกำหนด · ร้านถูกซ่อนจากหน้าแรก", "bad"],
  waived: ["ยกเว้น", ""],
});
const TOPUP_STATUS: Record<string, [string, string]> = translated({
  awaiting_slip: ["รอแนบสลิป", "brand"],
  pending: ["รอแอดมินตรวจ", "warn"],
  approved: ["เติมแล้ว", "ok"],
  rejected: ["ไม่ผ่าน", "bad"],
  cancelled: ["ยกเลิก", ""],
});

export default function TokensPage() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    api<Data>("/shop/tokens")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  if (!data) return error ? <ErrorBox message={error} /> : <Loading />;
  const p = data.platform;
  return (
    <div className="stack shop-tokens" style={{ gap: 20 }}>
      <h1 style={{ fontSize: 26 }}>{t("Token และโฆษณา")}</h1>
      <ErrorBox message={error} />
      {data.fee_overdue && (
        <div className="card" style={{ borderColor: "var(--bad)", color: "var(--bad)" }} role="alert">
          {inShopApp()
            ? t("ค้างค่าแพลตฟอร์มเกินกำหนด ร้านถูกซ่อนจากหน้าแรกชั่วคราว เมื่อมี Token พอ ระบบจะหักและแสดงร้านให้อัตโนมัติ")
            : t("ค้างค่าแพลตฟอร์มเกินกำหนด ร้านถูกซ่อนจากหน้าแรกชั่วคราว — เติม Token แล้วระบบจะหักและแสดงร้านให้อัตโนมัติ")}
        </div>
      )}
      <div className="board shop-token-top">
        <section className="card stack shop-balance">
          <div className="shop-bal-head">
            <span className="small muted">{t("Token คงเหลือ (1 token = 1 บาท)")}</span>
            <div style={{ fontSize: 32, fontWeight: 600 }}>{n(data.balance)}</div>
          </div>
          {/* แอปจาก Play: ห้ามมีทางจ่ายเงินนอก Google Play หรือข้อความชวนไปเติมที่อื่น (กฎ Payments ของ Play) */}
          {!inShopApp() && <Topup data={data} onDone={load} />}
          <span className="small muted">{t("คืนเป็นเงินไม่ได้ · ไม่มีวันหมดอายุ")}</span>
        </section>

        <section className="card stack">
          <span className="small muted">{t("ค่าแพลตฟอร์มเดือนนี้")}</span>
          <div style={{ fontSize: 22, fontWeight: 600 }}>
            {p.first_month ? t("เดือนแรก · {0}฿", { 0: n(p.estimate.fee) }) : t("ขั้น {0} · {1}฿", { 0: p.tier, 1: n(p.estimate.fee) })}
          </div>
          <span className="small">
            {t("ออเดอร์สำเร็จ")} {n(p.completed)}
            {p.next_at ? t(" / {0} ก่อนขึ้นขั้น {1} ({2}฿)", { 0: n(p.next_at - 1), 1: p.tier + 1, 2: n(p.next_fee!) }) : t(" (ขั้นสูงสุด)")}
          </span>
          {!p.first_month && p.next_at && (
            <div style={{ height: 8, borderRadius: 4, background: "#f3f4f6" }} aria-hidden="true">
              <div style={{ height: 8, borderRadius: 4, background: "var(--brand)", width: `${Math.min(100, (p.completed / (p.next_at - 1)) * 100)}%` }} />
            </div>
          )}
          <span className="small muted">{t("หักจาก Token วันที่ 1 ของเดือนถัดไป ถ้า Token ไม่พอมีเวลา 7 วัน")}</span>
          {p.history.length > 0 && (
            <div className="stack" style={{ gap: 4 }}>
              {p.history.map((f) => (
                <div key={f.id} className="row between small">
                  <span>
                    {thMonth(f.month)} · {n(f.fee)}฿
                  </span>
                  <span className={`badge ${FEE_STATUS[f.status][1]}`}>{FEE_STATUS[f.status][0]}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <Referral />

      <section className="card stack shop-ads">
        <h2>{t("โฆษณา")}</h2>
        <div className="shop-ads-grid">
          <SearchAd data={data} onDone={load} onError={setError} />
          <BannerAd data={data} onDone={load} onError={setError} />
        </div>
      </section>

      <section className="stack" style={{ gap: 8 }}>
        <h2 className="shop-h2">{t("ความเคลื่อนไหว Token")}</h2>
        {data.ledger.length === 0 ? (
          <span className="small muted">{t("ยังไม่มีรายการ")}</span>
        ) : (
          <div className="shop-table shop-ledger">
            <table className="tbl">
              <tbody>
                {data.ledger.map((l, i) => (
                  <tr key={i}>
                    <td className="muted" style={{ width: 120 }}>
                      {when(l.created_at)}
                    </td>
                    <td>{l.note}</td>
                    <td style={{ textAlign: "right", fontWeight: 600, color: l.delta > 0 ? "#166534" : "#991b1b" }}>
                      {l.delta > 0 ? "+" : "−"}
                      {n(Math.abs(l.delta))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

type RefData = { code: string | null; reward: number; orders: number; invited: { name: string; status: string; completed: number; paid: boolean }[] };

/** ชวนร้านเพื่อนมาเปิด: รหัสชวนของร้าน + ร้านที่ชวนมาแล้ว (ซ่อนเมื่อแอดมินปิดรางวัล) */
function Referral() {
  const [r, setR] = useState<RefData | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<RefData>("/shop/referral")
      .then(setR)
      .catch(() => setR(null));
  }, []);
  if (!r || !r.code || r.reward <= 0) return null;
  const link = `${location.origin}/shop/register?ref=${r.code}`;

  async function share() {
    setError(null);
    const text = t("มาเปิดร้านบนกินแถวนี้ด้วยกัน ใส่รหัสชวน {0} ตอนสมัคร", { 0: r!.code });
    try {
      if (navigator.share) await navigator.share({ title: t("กินแถวนี้สำหรับร้านค้า"), text, url: link });
      else {
        await navigator.clipboard.writeText(`${text}\n${link}`);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }
    } catch (e: any) {
      if (e?.name !== "AbortError") setError(t("คัดลอกไม่ได้ จดรหัสไว้แทน"));
    }
  }

  return (
    <section className="card stack" aria-labelledby="ref-h">
      <h2 id="ref-h">{t("ชวนร้านเพื่อนมาเปิด")}</h2>
      <span className="small">{t("ได้ {0} Token เมื่อร้านที่ชวนได้รับอนุมัติและขายสำเร็จครบ {1} ออเดอร์", { 0: n(r.reward), 1: n(r.orders) })}</span>
      <ErrorBox message={error} />
      <div className="shop-invite-box">
        <span className="small muted">{t("รหัสชวนของร้าน")}</span>
        <span className="invite-code">{r.code}</span>
        <span className="small muted">{t("ร้านใหม่ใส่รหัสนี้ตอนสมัครเปิดร้าน")}</span>
      </div>
      <div className="row wrap">
        <button className="btn primary" onClick={share}>
          {copied ? t("คัดลอกแล้ว") : t("ส่งลิงก์ชวน")}
        </button>
      </div>
      {r.invited.length > 0 && (
        <div className="stack" style={{ gap: 4 }}>
          {r.invited.map((i, k) => (
            <div key={k} className="row between small">
              <span>{i.name}</span>
              <span className={`badge ${i.paid ? "ok" : i.status === "approved" ? "brand" : "warn"}`}>
                {i.paid
                  ? t("ได้ Token แล้ว")
                  : i.status === "approved"
                    ? t("ขายแล้ว {0}/{1}", { 0: n(Math.min(i.completed, r.orders)), 1: n(r.orders) })
                    : t("รออนุมัติ")}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function Topup({ data, onDone }: { data: Data; onDone: () => void }) {
  const [amount, setAmount] = useState("300");
  const [open, setOpen] = useState<{ id: string; amount: number; expires_at: number } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const waiting = data.topup.recent.find((x) => x.status === "awaiting_slip" || x.status === "pending");

  if (!data.topup.available) return <span className="small muted">{t("ยังเติม Token ไม่ได้ — รอแอดมินเปิดบัญชีรับเงิน")}</span>;

  async function start() {
    setError(null);
    try {
      setOpen(await api("/shop/tokens/topups", { method: "POST", json: { amount: Number(amount) } }));
    } catch (e: any) {
      setError(e.message);
    }
  }
  async function send(file: File) {
    if (!open) return;
    setBusy(t("กำลังส่งสลิป…"));
    setError(null);
    try {
      await uploadSlip(`/shop/tokens/topups/${open.id}/slip`, file);
      setOpen(null);
      onDone();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }

  if (open)
    return (
      <div className="stack" style={{ gap: 8 }}>
        <span style={{ fontWeight: 600 }}>
          {t("โอน")} {n(open.amount)}
          {t("฿ ไปที่")} {data.topup.receiver_name || t("บัญชีแพลตฟอร์ม")}
        </span>
        <img
          src={`/api/shop/tokens/topups/${open.id}/qr.svg`}
          alt={t("QR พร้อมเพย์ {0} บาท", { 0: open.amount })}
          width={200}
          height={200}
          style={{ alignSelf: "center" }}
        />
        <span className="small muted">{t("QR ใช้ได้ 30 นาที · โอนแล้วแนบสลิป แอดมินตรวจแล้วเติมให้")}</span>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && send(e.target.files[0])} />
        <button className="btn primary" disabled={!!busy} onClick={() => fileRef.current?.click()}>
          {busy ?? t("แนบสลิป")}
        </button>
        <button className="btn sm" onClick={() => api(`/shop/tokens/topups/${open.id}/cancel`, { method: "POST" }).then(() => setOpen(null))}>
          {t("ยกเลิก")}
        </button>
        <ErrorBox message={error} />
      </div>
    );

  return (
    <div className="stack" style={{ gap: 8 }}>
      {waiting?.status === "pending" && (
        <span className="badge warn">
          {t("เติม")} {n(waiting.amount)} {t("รอแอดมินตรวจสลิป")}
        </span>
      )}
      <div className="shop-presets">
        {[100, 300, 500, 1000].map((v) => (
          <button key={v} className={amount === String(v) ? "on" : ""} aria-pressed={amount === String(v)} onClick={() => setAmount(String(v))}>
            <strong>{n(v)}</strong>
            <span>{n(v)}฿</span>
          </button>
        ))}
      </div>
      <div className="row" style={{ gap: 8 }}>
        <input
          className="input"
          type="number"
          inputMode="numeric"
          aria-label={t("จำนวน Token")}
          min={data.topup.min}
          max={data.topup.max}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <button className="btn primary" style={{ whiteSpace: "nowrap" }} onClick={start}>
          {t("เติม Token")}
        </button>
      </div>
      {data.topup.recent.some((x) => x.status === "rejected") && (
        <span className="small" style={{ color: "var(--bad)" }}>
          {t("สลิปล่าสุดไม่ผ่าน:")} {data.topup.recent.find((x) => x.status === "rejected")?.admin_note}
        </span>
      )}
      <ErrorBox message={error} />
    </div>
  );
}

function SearchAd({ data, onDone, onError }: { data: Data; onDone: () => void; onError: (m: string) => void }) {
  const s = data.ads.search;
  const [budget, setBudget] = useState(String(s.daily_budget));
  const min = s.min_daily_budget ?? 1;
  const tooLow = Number(budget) < min;
  async function save(active: boolean) {
    if (active && tooLow) return onError(t("งบต่อวันขั้นต่ำ {0} token", { 0: n(min) }));
    try {
      await api("/shop/ads/search", { method: "PUT", json: { active, daily_budget: Number(budget) } });
      onDone();
    } catch (e: any) {
      onError(e.message);
    }
  }
  return (
    <section className="shop-ad">
      <h3>{t("ขึ้นอันดับต้นในหน้าแรกและการค้นหา")}</h3>
      <span className="small muted">
        {t("มีการ์ดโฆษณาแยกด้านบนรายการร้าน (ร้านยังอยู่ตำแหน่งปกติด้วย) · หัก {0} token ต่อออเดอร์ที่ลูกค้าสั่งจากการ์ดโฆษณาแล้วสำเร็จ · ออเดอร์ยกเลิกไม่คิด", {
          0: n(data.ads.order_price),
        })}
      </span>
      <label className="row" style={{ gap: 8 }}>
        {t("งบต่อวันสูงสุด")}
        <input
          className="input sm"
          type="number"
          min={min}
          inputMode="numeric"
          value={budget}
          onChange={(e) => setBudget(e.target.value)}
          aria-invalid={tooLow || undefined}
        />
        token
      </label>
      <span className={`small ${tooLow ? "" : "muted"}`}>{t("งบต่อวันขั้นต่ำ {0} token", { 0: n(min) })}</span>
      <span className="small">
        {t("วันนี้: กดการ์ด {0} ครั้ง · ออเดอร์จากโฆษณา {1} · ใช้ไป {2} token", { 0: n(s.today_clicks), 1: n(s.today_orders), 2: n(s.today_spent) })}
      </span>
      <button className={`btn ${s.active ? "shop-ad-on" : "primary"}`} onClick={() => save(!s.active)}>
        {s.active ? t("กำลังแสดง · กดเพื่อหยุด") : t("เริ่มโฆษณา")}
      </button>
      {s.active && budget !== String(s.daily_budget) && (
        <button className="btn sm" onClick={() => save(true)}>
          {t("บันทึกงบใหม่")}
        </button>
      )}
    </section>
  );
}

function BannerAd({ data, onDone, onError }: { data: Data; onDone: () => void; onError: (m: string) => void }) {
  const b = data.ads.banner;
  const mine = b.mine;
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [budget, setBudget] = useState(String(mine?.daily_budget || b.min_daily_budget));
  const min = b.min_daily_budget;
  const tooLow = !(Number(budget) >= min);
  const lowBalance = data.balance < min;
  const crop = useImageCrop("banner", (f) => book(f));
  const price = t("{0} Token ต่อการแสดง {1} ครั้ง", { 0: n(b.view_tokens), 1: n(b.view_count) });
  async function book(file: File) {
    if (tooLow) return onError(t("งบต่อวันขั้นต่ำ {0} token", { 0: n(min) }));
    if (!confirm(t("ส่งแบนเนอร์ให้แอดมินตรวจ? ผ่านแล้วจะหัก {0} ไม่เกินวันละ {1} Token", { 0: price, 1: n(Number(budget)) }))) return;
    setBusy(true);
    try {
      await upload(`/shop/ads/banner?daily_budget=${Number(budget)}`, await compressImage(file, 1200));
      onDone();
    } catch (e: any) {
      onError(e.message);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }
  async function saveBudget() {
    if (tooLow) return onError(t("งบต่อวันขั้นต่ำ {0} token", { 0: n(min) }));
    try {
      await api("/shop/ads/banner/budget", { method: "PUT", json: { daily_budget: Number(budget) } });
      onDone();
    } catch (e: any) {
      onError(e.message);
    }
  }
  async function stop() {
    if (!confirm(mine?.review === "pending" ? t("ยกเลิกแบนเนอร์ที่รอตรวจ?") : t("หยุดแสดงแบนเนอร์ตอนนี้? ถ้าจะลงอีกต้องส่งรูปให้ตรวจใหม่"))) return;
    try {
      await api("/shop/ads/banner/stop", { method: "POST" });
      onDone();
    } catch (e: any) {
      onError(e.message);
    }
  }
  const budgetField = (
    <>
      <label className="row" style={{ gap: 8 }}>
        {t("งบต่อวันสูงสุด")}
        <input
          className="input sm"
          type="number"
          min={min}
          inputMode="numeric"
          value={budget}
          onChange={(e) => setBudget(e.target.value)}
          aria-invalid={tooLow || undefined}
        />
        token
      </label>
      <span className={`small ${tooLow ? "" : "muted"}`}>{t("งบต่อวันขั้นต่ำ {0} token", { 0: n(min) })}</span>
    </>
  );
  return (
    <section className="shop-ad">
      <h3>{t("แบนเนอร์หน้าแรก")}</h3>
      {mine?.billing === "flat" ? (
        <span className="small muted">
          {t("เหมาจ่าย")} {b.days} {t("วัน ·")} {n(b.price)} token
        </span>
      ) : (
        <span className="small muted">{t("หักตามการแสดงจริง · {0} (1 คนนับครั้งเดียวในครึ่งชั่วโมง)", { 0: price })}</span>
      )}
      {mine?.review === "pending" ? (
        <div className="stack" style={{ gap: 4 }}>
          <span className="badge warn">{t("รอแอดมินตรวจแบนเนอร์")}</span>
          <span className="small muted">
            {mine.billing === "flat"
              ? t("ผ่านแล้วจะขึ้นหน้าแรกและเริ่มนับ {0} วัน ถ้าไม่ผ่าน ร้านได้ Token คืนเต็มจำนวน", { 0: b.days })
              : t("ผ่านแล้วขึ้นหน้าแรกทันที ยังไม่หัก Token จนกว่าแบนเนอร์จะแสดงจริง")}
          </span>
          {mine.billing === "per_view" && (
            <>
              {budgetField}
              {budget !== String(mine.daily_budget) && (
                <button className="btn sm" onClick={saveBudget}>
                  {t("บันทึกงบใหม่")}
                </button>
              )}
              <button className="btn sm" onClick={stop}>
                {t("ยกเลิกแบนเนอร์")}
              </button>
            </>
          )}
        </div>
      ) : mine ? (
        <div className="stack" style={{ gap: 4 }}>
          <span className="badge ok">
            {mine.billing === "flat"
              ? `${t("แบนเนอร์ของร้านแสดงถึง")} ${new Date(mine.ends_at * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short" })}`
              : t("แบนเนอร์ของร้านกำลังแสดง")}
          </span>
          {mine.stats && (
            <span className="small">
              {t("วันนี้: แสดง {0} ครั้ง · กด {1} ครั้ง", { 0: n(mine.stats.today_views), 1: n(mine.stats.today_taps) })}
              {mine.billing === "per_view" && <> · {t("ใช้ไป {0}/{1} Token", { 0: n(mine.stats.today_cost), 1: n(mine.daily_budget) })}</>}
              <br />
              {t("ทั้งแคมเปญ: แสดง {0} ครั้ง · กด {1} ครั้ง", { 0: n(mine.stats.views), 1: n(mine.stats.taps) })}
              {mine.billing === "per_view" && <> · {t("ใช้ไป {0} Token", { 0: n(mine.stats.cost) })}</>}
            </span>
          )}
          {mine.billing === "per_view" && (mine.stats?.today_cost ?? 0) >= mine.daily_budget && (
            <span className="small muted">{t("งบวันนี้ครบแล้ว แบนเนอร์จะกลับมาแสดงพรุ่งนี้")}</span>
          )}
          {mine.billing === "per_view" && data.balance <= 0 && (
            <span className="small">{inShopApp() ? t("Token หมด แบนเนอร์หยุดแสดง") : t("Token หมด แบนเนอร์หยุดแสดงจนกว่าจะเติม Token")}</span>
          )}
          <span className="small muted">{t("แบนเนอร์หลายร้านสลับกันขึ้นเป็นรูปแรกแบบสุ่ม ร้านที่ตั้งงบเท่ากันได้โอกาสเท่ากัน")}</span>
          {mine.billing === "per_view" && (
            <>
              {budgetField}
              {budget !== String(mine.daily_budget) && (
                <button className="btn sm" onClick={saveBudget}>
                  {t("บันทึกงบใหม่")}
                </button>
              )}
              <button className="btn sm" onClick={stop}>
                {t("หยุดแบนเนอร์")}
              </button>
            </>
          )}
        </div>
      ) : (
        <>
          {b.rejected && (
            <div className="notice" role="status">
              {b.rejected.price > 0
                ? t("แบนเนอร์ล่าสุดไม่ผ่านการตรวจ: {0} · คืน {1} Token แล้ว", { 0: b.rejected.review_note, 1: n(b.rejected.price) })
                : t("แบนเนอร์ล่าสุดไม่ผ่านการตรวจ: {0}", { 0: b.rejected.review_note })}
            </div>
          )}
          {budgetField}
          <span className="row small muted" style={{ gap: 6 }}>
            {t("รูปแบนเนอร์ 1200×400 (3:1) ปรับกรอบได้หลังเลือกรูป")} <ImageTips kind="banner" />
          </span>
          {crop.dialog}
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) crop.pick(f);
            }}
          />
          <button className="btn shop-ad-book" disabled={busy || lowBalance || tooLow} onClick={() => fileRef.current?.click()}>
            {busy ? t("กำลังส่ง…") : lowBalance ? t("Token ไม่พอ (ต้องมีอย่างน้อย {0})", { 0: n(min) }) : t("เลือกรูปแล้วส่งแบนเนอร์ให้ตรวจ")}
          </button>
        </>
      )}
    </section>
  );
}
