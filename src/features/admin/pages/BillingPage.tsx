import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { t, locale } from "@/lib/i18n.ts";
import { reducedMotion, toast } from "@/lib/motion.tsx";
import { Note, PageHead } from "../components/AdminLayout.tsx";
import { ask } from "../components/Ask.tsx";
import { giftText, SignupCard } from "@/features/shop/components/SignupCard.tsx";
import { slipCheckLine, toneColor, type StoredSlipCheck } from "@/lib/slip-check.ts";

type Settings = {
  topup_promptpay_id: string;
  topup_promptpay_name: string;
  issuer_name: string;
  issuer_address: string;
  issuer_tax_id: string;
  ad_order_price: number;
  banner_price: number;
  banner_slots: number;
  /** เดือนแรกที่คิด "YYYY-MM" · ว่าง = ปิดอยู่ */
  billing_from: string;
  fee_grace_days: number;
  free_months: number;
  referral_tokens: number;
  referral_orders: number;
};
type Data = {
  month: string;
  settings: Settings;
  topups: {
    id: string;
    amount: number;
    status: "pending" | "approved";
    shop_name: string;
    shop_id: string;
    slip_uploaded_at: number;
    check: StoredSlipCheck;
  }[];
  fees: {
    id: string;
    shop_name: string;
    month: string;
    completed_orders: number;
    tier: number;
    fee: number;
    status: string;
    due_at: number;
    free?: number;
    slip_status?: "pending" | "approved" | "rejected" | null;
    has_slip?: boolean;
    pay_url?: string | null;
    reversible?: boolean;
  }[];
  banners: { id: string; shop_name: string; image_url: string; price: number; ends_at: number }[];
  pending_banners: { id: string }[];
  banner_slots: { used: number; total: number };
  search_ads_active: number;
};

const n = (v: number) => v.toLocaleString(locale());
const thMonth = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString(locale(), { month: "short", year: "2-digit" });
const nextMonth = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`;
};

/**
 * หน้าเงินของแอดมิน แยกเป็น 3 หน้าตามเมนูใหม่ (แคนวาส AdminV2) ใช้ข้อมูลชุดเดียวกัน
 * topups = สลิปเติม Token · billing = ค่าแพลตฟอร์มและปรับ Token · settings = บัญชีรับเงินและการผ่อนผัน
 */
export default function BillingPage({ view }: { view: "topups" | "billing" | "settings" }) {
  const [data, setData] = useState<Data | null>(null);
  const [filter, setFilter] = useState<"pending" | "approved" | "all">("pending");
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<Record<string, true>>({});
  const load = useCallback(() => {
    api<Data>("/admin/billing")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  async function act(path: string, json?: unknown, done?: string, leaveId?: string) {
    setError(null);
    try {
      await api(path, { method: "POST", json: json ?? {} });
      // แถวที่ตรวจแล้วเลื่อนออกทางขวา 200ms แล้วขึ้นข้อความยืนยัน
      if (leaveId) {
        setLeaving((m) => ({ ...m, [leaveId]: true }));
        await new Promise((r) => setTimeout(r, reducedMotion() ? 120 : 200));
      }
      if (done) toast(done);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  if (!data) return error ? <ErrorBox message={error} /> : <Loading />;
  const months = new Set(data.fees.map((f) => f.month));
  const multiMonth = months.size > 1 || (months.size === 1 && !months.has(data.month));
  const nowSec = Date.now() / 1000;
  const pending = data.topups.filter((tp) => tp.status === "pending").length;
  const topups = data.topups.filter((tp) => filter === "all" || tp.status === filter);
  if (view === "topups")
    return (
      <>
        <PageHead title={t("สลิปเติม Token")}>
          <span className="adm-aside">{t("ผ่านอัตโนมัติแล้วย้อนได้ภายใน 7 วัน")}</span>
        </PageHead>
        <ErrorBox message={error} />
        <section className="adm-section" aria-labelledby="topups-h">
          <div className="adm-card-head">
            <h2 id="topups-h">{t("สลิปเติม Token")}</h2>
            <div className="adm-chips" role="group" aria-label={t("กรองสลิป")}>
              {(
                [
                  ["pending", t("รอคุณตรวจ"), pending],
                  ["approved", t("ผ่านอัตโนมัติ · ย้อนได้"), data.topups.length - pending],
                  ["all", t("ทั้งหมด"), data.topups.length],
                ] as const
              ).map(([k, label, count]) => (
                <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>
                  {label} <span>{count}</span>
                </button>
              ))}
            </div>
          </div>
          {topups.length === 0 ? (
            <div className="adm-empty">
              <strong>{filter === "pending" ? t("ไม่มีสลิปรอตรวจ") : t("ไม่มีรายการ")}</strong>
              <span>{t("สลิปใหม่จะขึ้นที่นี่ และมีแจ้งเตือนถึงคุณ")}</span>
            </div>
          ) : (
            <div className="adm-tbl-wrap">
              <table className="adm-tbl soft">
                <thead>
                  <tr>
                    <th>{t("ร้าน")}</th>
                    <th>{t("ยอด")}</th>
                    <th>{t("ตรวจอัตโนมัติ")}</th>
                    <th className="r">{t("จัดการ")}</th>
                  </tr>
                </thead>
                <tbody>
                  {topups.map((tp) => {
                    const [label, tone] = slipCheckLine(tp.check);
                    const auto = tp.status === "approved";
                    return (
                      <tr key={tp.id} className={leaving[tp.id] ? "an-out-right" : undefined}>
                        <td>{tp.shop_name}</td>
                        <td>{n(tp.amount)}฿</td>
                        <td>
                          <div style={{ color: toneColor(tone) }}>{auto ? t("ผ่านอัตโนมัติ เติม Token แล้ว") : label}</div>
                          <div className="adm-muted" style={{ fontSize: 12 }}>
                            {auto ? t("เช็กยอดในแอปธนาคาร ถ้าเงินไม่เข้ากดย้อนได้ภายใน 7 วัน") : t("QR ไม่มียอดเงิน เช็กยอดในแอปธนาคารก่อนเพิ่ม Token")}
                          </div>
                        </td>
                        <td className="r">
                          <span className="adm-actions" style={{ justifyContent: "flex-end", gap: 6 }}>
                            <a className="adm-link-btn" href={`/api/admin/topups/${tp.id}/slip`} target="_blank" rel="noreferrer" style={{ fontSize: 13 }}>
                              {t("ดูสลิป")}
                            </a>
                            {auto ? (
                              <button
                                className="btn sm danger"
                                onClick={async () => {
                                  const r = await ask({
                                    title: t("ย้อนการเติม Token ของ {0}?", { 0: tp.shop_name }),
                                    body: t("ระบบจะหัก {0} Token คืนจากร้าน ใช้เมื่อเช็กแอปธนาคารแล้วไม่พบเงินเข้า", { 0: n(tp.amount) }),
                                    reason: { label: t("เหตุผล (ร้านจะเห็น)"), value: t("ตรวจแล้วไม่พบเงินเข้า") },
                                    ok: t("ย้อนการเติม"),
                                    danger: true,
                                  });
                                  if (r) act(`/admin/topups/${tp.id}/reverse`, { note: r.reason }, t("ย้อนการเติมของ {0} แล้ว", { 0: tp.shop_name }), tp.id);
                                }}
                              >
                                {t("เงินไม่เข้า · ย้อน")}
                              </button>
                            ) : (
                              <>
                                <button
                                  className="btn sm danger"
                                  onClick={async () => {
                                    const r = await ask({
                                      title: t("สลิปของ {0} ไม่ผ่าน?", { 0: tp.shop_name }),
                                      body: t("ร้านจะได้รับแจ้งพร้อมเหตุผล และไม่ได้ Token จากสลิปนี้"),
                                      reason: { label: t("เหตุผลที่ไม่ผ่าน (ร้านจะเห็น)"), value: t("ยอดหรือชื่อผู้รับไม่ตรง") },
                                      ok: t("แจ้งว่าไม่ผ่าน"),
                                      danger: true,
                                    });
                                    if (r) act(`/admin/topups/${tp.id}/reject`, { note: r.reason }, t("แจ้งร้าน {0} ว่าสลิปไม่ผ่านแล้ว", { 0: tp.shop_name }), tp.id);
                                  }}
                                >
                                  {t("ไม่ผ่าน")}
                                </button>
                                <button
                                  className="btn sm primary"
                                  onClick={() =>
                                    act(`/admin/topups/${tp.id}/approve`, {}, t("เติม {0} token ให้ {1} แล้ว", { 0: n(tp.amount), 1: tp.shop_name }), tp.id)
                                  }
                                >
                                  {t("เพิ่ม Token")}
                                </button>
                              </>
                            )}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </>
    );
  if (view === "settings")
    return (
      <>
        <PageHead title={t("บัญชีรับเงินและการตั้งค่า")} />
        <ErrorBox message={error} />
        <div className="adm-split wide">
          <PayoutForm settings={data.settings} onSaved={() => (toast(t("บันทึกบัญชีรับเงินแล้ว")), load())} onError={setError} />
          <IssuerForm settings={data.settings} onSaved={() => (toast(t("บันทึกบัญชีรับเงินแล้ว")), load())} onError={setError} />
          <BillingSwitch settings={data.settings} onSaved={load} onError={setError} />
          <GraceForm settings={data.settings} onSaved={() => (toast(t("บันทึกการตั้งค่าแล้ว")), load())} onError={setError} />
          <ShopCodes base={data.settings.free_months} onError={setError} />
          <ReferralForm settings={data.settings} onSaved={() => (toast(t("บันทึกการตั้งค่าแล้ว")), load())} onError={setError} />
        </div>
      </>
    );
  return (
    <>
      <PageHead title={t("ค่าบริการและ Token")}>
        <Link className="btn sm" href="/admin/settings">
          {t("บัญชีรับเงินและการตั้งค่า")}
        </Link>
      </PageHead>
      <ErrorBox message={error} />
      {!data.settings.billing_from && (
        <Note tone="warn" icon="warn">
          {t("ระบบคิดเงินค่าบริการปิดอยู่ ยังไม่มีร้านไหนถูกเก็บเงิน")} <Link href="/admin/settings">{t("เปิดในหน้าการตั้งค่า")}</Link>
        </Note>
      )}
      {data.pending_banners.length > 0 && (
        <Note tone="warn" icon="warn">
          {t("มีแบนเนอร์รอตรวจ {0} อัน", { 0: data.pending_banners.length })} <Link href="/admin/banners">{t("ไปหน้าแบนเนอร์โฆษณา")}</Link>
        </Note>
      )}

      <section className="adm-section" aria-labelledby="fees-h">
        <div className="adm-card-head">
          <h2 id="fees-h">{t("ค่าบริการ {0} (ออกบิลวันที่ 1 {1})", { 0: thMonth(data.month), 1: thMonth(nextMonth(data.month)) })}</h2>
          <span className="adm-actions" style={{ gap: 12 }}>
            <span className="small muted">
              {data.settings.free_months > 0 ? t("ร้านใหม่ฟรี {0} เดือน", { 0: data.settings.free_months }) : t("ร้านใหม่: เดือนแรกคิด 100฿")}
            </span>
            <button className="btn sm" disabled={!data.settings.billing_from} onClick={() => act("/admin/billing/run", {}, t("ออกบิลและแจ้งร้านแล้ว"))}>
              {t("ออกบิลตอนนี้")}
            </button>
          </span>
        </div>
        {data.fees.length === 0 ? (
          <div className="empty">{t("ยังไม่มีบิล")}</div>
        ) : (
          <div className="adm-tbl-wrap">
            <table className="adm-tbl soft">
              <thead>
                <tr>
                  <th>{t("ร้าน")}</th>
                  {multiMonth && <th>{t("เดือน")}</th>}
                  <th>{t("ออเดอร์สำเร็จ")}</th>
                  <th>{t("ขั้น")}</th>
                  <th>{t("ค่าบริการ")}</th>
                  <th>{t("สถานะ")}</th>
                </tr>
              </thead>
              <tbody>
                {data.fees.map((f) => {
                  const daysLeft = Math.max(0, Math.ceil((f.due_at - nowSec) / 86400));
                  const open = f.status === "unpaid" || f.status === "overdue";
                  return (
                    <tr key={f.id}>
                      <td>{f.shop_name}</td>
                      {multiMonth && <td>{thMonth(f.month)}</td>}
                      <td>{n(f.completed_orders)}</td>
                      <td>{f.free ? "–" : f.tier === 0 ? t("เดือนแรก") : f.tier}</td>
                      <td>{f.free ? t("ฟรี") : `${n(f.fee)}฿`}</td>
                      <td>
                        <span className="adm-actions" style={{ gap: 6 }}>
                          {f.status === "paid" && <span className="adm-tag pill ok">{t("จ่ายแล้ว")}</span>}
                          {f.status === "waived" && <span className="adm-tag pill">{f.free ? t("ช่วงใช้ฟรี") : t("ยกเว้น")}</span>}
                          {open && f.slip_status === "pending" && <span className="adm-tag pill warn">{t("แนบสลิปแล้ว รอตรวจ")}</span>}
                          {f.status === "unpaid" && f.slip_status !== "pending" && (
                            <span className="adm-tag pill">{t("รอจ่าย · เหลือ {0} วัน", { 0: daysLeft })}</span>
                          )}
                          {f.status === "overdue" && f.slip_status !== "pending" && <span className="adm-tag pill bad">{t("เลยกำหนด · ร้านปิดชั่วคราว")}</span>}
                          {f.has_slip && (
                            <a className="adm-link-btn" style={{ fontSize: 13 }} href={`/api/admin/fees/${f.id}/slip`} target="_blank" rel="noreferrer">
                              {t("ดูสลิป")}
                            </a>
                          )}
                          {open && (
                            <button
                              className={f.slip_status === "pending" ? "btn sm primary" : "adm-link-btn"}
                              style={{ fontSize: 13 }}
                              onClick={async () => {
                                const r = await ask({
                                  title: t("เงินค่าบริการของ {0} เข้าแล้ว?", { 0: f.shop_name }),
                                  body: t("เช็กในแอปธนาคารว่าได้รับ {0}฿ แล้ว บิลนี้จะเป็นจ่ายแล้ว", { 0: n(f.fee) }),
                                  ok: t("เงินเข้าแล้ว"),
                                });
                                if (r) act(`/admin/fees/${f.id}/paid`, {}, t("บิลของ {0} จ่ายแล้ว", { 0: f.shop_name }));
                              }}
                            >
                              {t("เงินเข้าแล้ว")}
                            </button>
                          )}
                          {((open && f.slip_status === "pending") || f.reversible) && (
                            <button
                              className="adm-link-btn"
                              style={{ fontSize: 13, color: "var(--bad)" }}
                              onClick={async () => {
                                const r = await ask({
                                  title: t("เงินค่าบริการของ {0} ไม่เข้า?", { 0: f.shop_name }),
                                  body: t("บิลจะกลับไปรอจ่าย ร้านได้รับแจ้งพร้อมเหตุผล และมีเวลาจ่ายใหม่อย่างน้อย 2 วัน"),
                                  reason: { label: t("เหตุผล (ร้านจะเห็น)"), value: t("ตรวจแล้วไม่พบเงินเข้า") },
                                  ok: t("เงินไม่เข้า"),
                                  danger: true,
                                });
                                if (r) act(`/admin/fees/${f.id}/reject`, { note: r.reason }, t("แจ้งร้าน {0} แล้ว", { 0: f.shop_name }));
                              }}
                            >
                              {t("เงินไม่เข้า")}
                            </button>
                          )}
                          {f.pay_url && (
                            <button
                              className="adm-link-btn"
                              style={{ fontSize: 13 }}
                              onClick={() =>
                                navigator.clipboard.writeText(f.pay_url!).then(
                                  () => toast(t("คัดลอกลิงก์บิลของ {0} แล้ว", { 0: f.shop_name })),
                                  () => setError(t("คัดลอกไม่ได้ ลองอีกครั้ง"))
                                )
                              }
                            >
                              {t("คัดลอกลิงก์จ่าย")}
                            </button>
                          )}
                          {open && (
                            <button
                              className="adm-link-btn"
                              style={{ fontSize: 13 }}
                              onClick={async () => {
                                const r = await ask({
                                  title: t("ยกเว้นค่าบริการของ {0}?", { 0: f.shop_name }),
                                  body: t("ร้านไม่ต้องจ่ายบิลนี้ {0}฿", { 0: n(f.fee) }),
                                  ok: t("ยกเว้นบิลนี้"),
                                });
                                if (r) act(`/admin/fees/${f.id}/waive`, {}, t("ยกเว้นค่าบริการของ {0} แล้ว", { 0: f.shop_name }));
                              }}
                            >
                              {t("ยกเว้น")}
                            </button>
                          )}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="adm-stats wide" aria-label={t("โฆษณา")}>
        <div className="adm-stat">
          <span className="k">{t("ช่องแบนเนอร์")}</span>
          <span className="v md">{t("{0} / {1} ถูกจอง", { 0: data.banner_slots.used, 1: data.banner_slots.total })}</span>
          <Link href="/admin/banners">{t("จัดการช่อง")}</Link>
        </div>
        <div className="adm-stat">
          <span className="k">{t("ร้านที่เปิดโฆษณาค้นหา")}</span>
          <span className="v md">{t("{n} ร้าน", { n: data.search_ads_active })}</span>
          <Link href="/admin/banners#prices">{t("ตั้งราคาต่อออเดอร์")}</Link>
        </div>
      </section>

      <AdjustForm onDone={(m) => (toast(m), load())} onError={setError} />
    </>
  );
}

/** บัญชีรับเงินเติม Token และค่าโฆษณา (แคนวาส Admin-Token) */
function PayoutForm({ settings, onSaved, onError }: { settings: Settings; onSaved: () => void; onError: (m: string) => void }) {
  const [id, setId] = useState(settings.topup_promptpay_id);
  const [name, setName] = useState(settings.topup_promptpay_name);
  const [busy, setBusy] = useState(false);
  const ready = Boolean(settings.topup_promptpay_id && settings.topup_promptpay_name);
  async function save() {
    setBusy(true);
    try {
      await api("/admin/settings", { method: "PUT", json: { topup_promptpay_id: id, topup_promptpay_name: name } });
      onSaved();
    } catch (e: any) {
      onError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="adm-card" aria-labelledby="payout-h">
      <div className="adm-card-head">
        <h2 id="payout-h">{t("บัญชีรับเงินค่าบริการและ Token")}</h2>
        {ready ? <span className="adm-tag ok">{t("ตั้งแล้ว")}</span> : <span className="adm-tag warn">{t("ยังไม่ได้ตั้ง · ร้านจ่ายบิลและเติม Token ไม่ได้")}</span>}
      </div>
      <div className="adm-facts" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
        <label className="field">
          {t("เลขพร้อมเพย์")}
          <input className="input" inputMode="numeric" value={id} placeholder={t("เบอร์มือถือหรือเลขบัตร")} onChange={(e) => setId(e.target.value)} />
        </label>
        <label className="field">
          {t("ชื่อบัญชีที่ร้านเห็น")}
          <input className="input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        </label>
      </div>
      <div className="adm-actions">
        <button className="btn primary" disabled={busy || (id === settings.topup_promptpay_id && name === settings.topup_promptpay_name)} onClick={save}>
          {t("บันทึก")}
        </button>
        <span className="adm-help">{t("การเปลี่ยนเลขบัญชีถูกบันทึกในบันทึกการกระทำ")}</span>
      </div>
    </section>
  );
}

/** ผู้ออกบิลและใบเสร็จค่าบริการ (ร้านเห็นบนเอกสาร) */
function IssuerForm({ settings, onSaved, onError }: { settings: Settings; onSaved: () => void; onError: (m: string) => void }) {
  const [v, setV] = useState({ issuer_name: settings.issuer_name, issuer_address: settings.issuer_address, issuer_tax_id: settings.issuer_tax_id });
  const [busy, setBusy] = useState(false);
  const same = (Object.keys(v) as (keyof typeof v)[]).every((k) => v[k] === settings[k]);
  async function save() {
    setBusy(true);
    try {
      await api("/admin/settings", { method: "PUT", json: v });
      onSaved();
    } catch (e: any) {
      onError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="adm-card" aria-labelledby="issuer-h">
      <div className="adm-card-head">
        <h2 id="issuer-h">{t("ผู้ออกบิลและใบเสร็จ")}</h2>
        {settings.issuer_name ? (
          <span className="adm-tag ok">{t("ตั้งแล้ว")}</span>
        ) : (
          <span className="adm-tag warn">{t("ยังไม่ได้ตั้ง · เอกสารใช้ชื่อว่าหลักฐานการชำระเงิน")}</span>
        )}
      </div>
      <div className="adm-facts" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
        <label className="field">
          {t("ชื่อบุคคลหรือบริษัท")}
          <input className="input" value={v.issuer_name} maxLength={120} onChange={(e) => setV({ ...v, issuer_name: e.target.value })} />
        </label>
        <label className="field">
          {t("เลขประจำตัวผู้เสียภาษี 13 หลัก")}
          <input className="input" inputMode="numeric" value={v.issuer_tax_id} maxLength={17} onChange={(e) => setV({ ...v, issuer_tax_id: e.target.value })} />
        </label>
        <label className="field">
          {t("ที่อยู่")}
          <textarea className="input" rows={3} value={v.issuer_address} maxLength={300} onChange={(e) => setV({ ...v, issuer_address: e.target.value })} />
        </label>
      </div>
      <div className="adm-actions">
        <button className="btn primary" disabled={busy || same} onClick={save}>
          {t("บันทึก")}
        </button>
        <span className="adm-help">{t("ทุกคนที่มีลิงก์บิลเห็นข้อมูลนี้ ถ้าเป็นบุคคล เลขผู้เสียภาษีคือเลขบัตรประชาชน เว้นว่างได้")}</span>
      </div>
    </section>
  );
}

/** เปิดปิดระบบคิดเงินค่าบริการทั้งระบบ (เจ้าของสั่ง 27 ธ.ค. 2569) */
function BillingSwitch({ settings, onSaved, onError }: { settings: Settings; onSaved: () => void; onError: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  const from = settings.billing_from;
  const next = nextMonth(new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 7));
  async function flip() {
    const ok = await ask(
      from
        ? {
            title: t("ปิดระบบคิดเงิน?"),
            body: t("หยุดออกบิลและหยุดทวงทุกร้าน ร้านที่ถูกปิดเพราะค้างจ่ายกลับมาเปิดได้ เดือนนี้ไม่คิดเงิน และจะไม่คิดย้อนหลัง"),
            ok: t("ปิดระบบคิดเงิน"),
            danger: true,
          }
        : {
            title: t("เปิดระบบคิดเงิน?"),
            body: t("เริ่มคิดเดือน {0} บิลแรกออกวันที่ 1 {1} ร้านที่ยังอยู่ในช่วงใช้ฟรีได้ฟรีจนครบ ร้านที่ไม่มีช่วงฟรีแล้วจะได้รับแจ้งเตือนทันที", {
              0: thMonth(next),
              1: thMonth(nextMonth(next)),
            }),
            ok: t("เปิดระบบคิดเงิน"),
          }
    );
    if (!ok) return;
    setBusy(true);
    try {
      await api("/admin/billing/switch", { method: "POST", json: { on: !from } });
      toast(from ? t("ปิดระบบคิดเงินแล้ว") : t("เปิดระบบคิดเงินแล้ว"));
      onSaved();
    } catch (e: any) {
      onError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="adm-card" aria-labelledby="bsw-h">
      <h2 id="bsw-h">{t("ระบบคิดเงินค่าบริการ")}</h2>
      <strong role="status">{from ? t("เปิดอยู่ คิดตั้งแต่เดือน {0}", { 0: thMonth(from) }) : t("ปิดอยู่ ไม่เก็บเงินร้านไหน")}</strong>
      <div className="adm-actions">
        <button className={`btn ${from ? "danger" : "primary"}`} disabled={busy} onClick={flip}>
          {from ? t("ปิดระบบคิดเงิน") : t("เปิดระบบคิดเงิน")}
        </button>
      </div>
      <span className="adm-help">{t("เฉพาะค่าบริการรายเดือน ไม่เกี่ยวกับโฆษณาและ Token")}</span>
    </section>
  );
}

/** วันผ่อนผันค่าแพลตฟอร์ม (ไม่มีในแคนวาส เก็บไว้เพราะเป็นค่าที่แอดมินตั้งได้อยู่แล้ว) */
function GraceForm({ settings, onSaved, onError }: { settings: Settings; onSaved: () => void; onError: (m: string) => void }) {
  const [days, setDays] = useState(String(settings.fee_grace_days));
  const [free, setFree] = useState(String(settings.free_months));
  async function save() {
    try {
      await api("/admin/settings", { method: "PUT", json: { fee_grace_days: days, free_months: free } });
      onSaved();
    } catch (e: any) {
      onError(e.message);
    }
  }
  return (
    <section className="adm-card" aria-labelledby="grace-h">
      <h2 id="grace-h">{t("ค่าบริการของร้าน")}</h2>
      <div className="adm-actions" style={{ alignItems: "flex-end" }}>
        <label className="field" style={{ width: 200 }}>
          {t("ร้านใหม่ใช้ฟรีกี่เดือน")}
          <input className="input" type="number" inputMode="numeric" min={0} max={24} value={free} onChange={(e) => setFree(e.target.value)} />
        </label>
        <label className="field" style={{ width: 200 }}>
          {t("มีเวลาจ่ายบิลกี่วัน")}
          <input className="input" type="number" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} />
        </label>
        <button className="btn" disabled={days === String(settings.fee_grace_days) && free === String(settings.free_months)} onClick={save}>
          {t("บันทึก")}
        </button>
      </div>
      <span className="adm-help">{t("ช่วงฟรีนับเดือนเต็ม ไม่รวมเดือนที่เปิดร้าน ใส่ 0 คือไม่ฟรี · เปลี่ยนแล้วมีผลกับร้านที่อนุมัติหลังจากนี้")}</span>
    </section>
  );
}

/** ชวนร้านเพื่อนมาเปิด: Token ที่ร้านผู้ชวนได้ และจำนวนออเดอร์สำเร็จของร้านใหม่ก่อนจ่าย */
function ReferralForm({ settings, onSaved, onError }: { settings: Settings; onSaved: () => void; onError: (m: string) => void }) {
  const [tokens, setTokens] = useState(String(settings.referral_tokens));
  const [orders, setOrders] = useState(String(settings.referral_orders));
  const same = tokens === String(settings.referral_tokens) && orders === String(settings.referral_orders);
  async function save() {
    try {
      await api("/admin/settings", { method: "PUT", json: { referral_tokens: tokens, referral_orders: orders } });
      onSaved();
    } catch (e: any) {
      onError(e.message);
    }
  }
  return (
    <section className="adm-card" aria-labelledby="ref-h">
      <h2 id="ref-h">{t("ชวนร้านเพื่อนมาเปิด")}</h2>
      <div className="adm-actions" style={{ alignItems: "flex-end" }}>
        <label className="field" style={{ width: 200 }}>
          {t("Token ที่ร้านผู้ชวนได้")}
          <input className="input" type="number" inputMode="numeric" value={tokens} onChange={(e) => setTokens(e.target.value)} />
        </label>
        <label className="field" style={{ width: 200 }}>
          {t("ออเดอร์สำเร็จของร้านใหม่")}
          <input className="input" type="number" inputMode="numeric" value={orders} onChange={(e) => setOrders(e.target.value)} />
        </label>
        <button className="btn" disabled={same} onClick={save}>
          {t("บันทึก")}
        </button>
      </div>
      <span className="adm-help">{t("จ่ายครั้งเดียวต่อร้านใหม่ เมื่อร้านใหม่ได้รับอนุมัติและขายสำเร็จครบ · ใส่ 0 = ปิดการชวน")}</span>
    </section>
  );
}

function AdjustForm({ onDone, onError }: { onDone: (m: string) => void; onError: (m: string) => void }) {
  const [shops, setShops] = useState<{ id: string; name: string }[]>([]);
  const [shopId, setShopId] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  useEffect(() => {
    api<{ shops: { id: string; name: string }[] }>("/admin/shops?status=approved").then((r) => setShops(r.shops));
  }, []);
  async function save() {
    try {
      await api(`/admin/shops/${shopId}/tokens`, { method: "POST", json: { amount: Number(amount), note } });
      setAmount("");
      setNote("");
      onDone(t("ปรับ Token แล้ว"));
    } catch (e: any) {
      onError(e.message);
    }
  }
  return (
    <section className="adm-card" aria-labelledby="adjust-h">
      <h2 id="adjust-h">{t("ปรับ Token ด้วยมือ")}</h2>
      <span className="adm-help">{t("เช่น ให้เครดิตฟรีร้านใหม่ หรือแก้รายการผิด (ใส่ลบเพื่อหัก) — บันทึกลงสมุดบัญชีร้านเสมอ")}</span>
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
        <label className="field">
          {t("ร้าน")}
          <select className="input" value={shopId} onChange={(e) => setShopId(e.target.value)}>
            <option value="">{t("เลือกร้าน")}</option>
            {shops.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {t("จำนวน (+/−)")}
          <input className="input" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label className="field">
          {t("เหตุผล")}
          <input className="input" value={note} maxLength={100} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>
      <button className="btn" style={{ alignSelf: "flex-start" }} disabled={!shopId || !amount || !note} onClick={save}>
        {t("บันทึก")}
      </button>
    </section>
  );
}

type ShopCode = { code: string; months: number; tokens: number; title: string; max_shops: number; expires_at: number | null; active: number; used: number };

/** โค้ดที่ร้านใหม่ใส่ตอนสมัคร ตั้งของที่ได้เอง เห็นการ์ดตัวอย่างทันที · มีผลตอนอนุมัติร้าน */
function ShopCodes({ base, onError }: { base: number; onError: (m: string | null) => void }) {
  const [codes, setCodes] = useState<ShopCode[] | null>(null);
  const [f, setF] = useState({ code: "", title: "", months: "6", tokens: "0", max_shops: "20", days: "30" });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<{ codes: ShopCode[] }>("/admin/shop-codes")
      .then((r) => setCodes(r.codes))
      .catch(() => setCodes([]));
  }, []);
  async function send(path: string, json: unknown, done: string) {
    setBusy(true);
    onError(null);
    try {
      setCodes((await api<{ codes: ShopCode[] }>(path, { method: "POST", json })).codes);
      toast(done);
      return true;
    } catch (e: any) {
      onError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const field = (k: keyof typeof f, label: string, number = true) => (
    <label className="field" style={{ flex: "1 1 120px" }}>
      {label}
      <input
        className="input"
        inputMode={number ? "numeric" : undefined}
        value={f[k]}
        maxLength={12}
        onChange={(e) => setF({ ...f, [k]: number ? e.target.value.replace(/\D/g, "") : e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") })}
      />
    </label>
  );
  return (
    <section className="adm-card" aria-labelledby="codes-h">
      <h2 id="codes-h">{t("โค้ดสำหรับร้านใหม่")}</h2>
      <div className="adm-codes">
        <div className="adm-actions" style={{ alignItems: "flex-end", flexWrap: "wrap" }}>
          {field("code", t("โค้ด"), false)}
          <label className="field" style={{ flex: "2 1 220px" }}>
            {t("ข้อความบนการ์ด (ไม่บังคับ)")}
            <input
              className="input"
              value={f.title}
              maxLength={40}
              placeholder={t("เช่น ต้อนรับร้านหลังมอ")}
              onChange={(e) => setF({ ...f, title: e.target.value })}
            />
          </label>
          {field("months", t("ฟรีกี่เดือน (0 = ไม่ให้)"))}
          {field("tokens", t("ได้กี่ Token (0 = ไม่ให้)"))}
          {field("max_shops", t("ใช้ได้กี่ร้าน"))}
          {field("days", t("หมดเขตในกี่วัน"))}
          <button
            className="btn primary"
            disabled={busy || f.code.length < 4 || !(Number(f.months) || Number(f.tokens))}
            onClick={async () => {
              if (await send("/admin/shop-codes", f, t("ออกโค้ด {0} แล้ว", { 0: f.code }))) setF({ ...f, code: "", title: "" });
            }}
          >
            {t("ออกโค้ด")}
          </button>
        </div>
        <div className="adm-codes-look">
          <span className="adm-help">{t("การ์ดที่ร้านเห็น")}</span>
          <SignupCard base={base} gift={{ kind: "free", code: f.code || "CODE", months: Number(f.months), tokens: Number(f.tokens), title: f.title.trim() }} />
        </div>
      </div>
      <span className="adm-help">{t("ร้านใส่ตอนสมัคร มีผลเมื่อคุณอนุมัติร้าน เดือนฟรีไม่บวกกับช่วงฟรีปกติ ใช้จำนวนที่มากกว่า ส่วน Token เข้าร้านครั้งเดียว")}</span>
      {codes && codes.length > 0 && (
        <div className="adm-tbl-wrap">
          <table className="adm-tbl soft">
            <thead>
              <tr>
                <th>{t("โค้ด")}</th>
                <th>{t("ได้อะไร")}</th>
                <th>{t("ใช้แล้ว")}</th>
                <th>{t("หมดเขต")}</th>
                <th className="r">{t("สถานะ")}</th>
              </tr>
            </thead>
            <tbody>
              {codes.map((k) => (
                <tr key={k.code}>
                  <td>
                    <strong>{k.code}</strong>
                    {k.title && <div className="adm-help">{k.title}</div>}
                  </td>
                  <td>{giftText({ kind: "free", months: k.months, tokens: k.tokens })}</td>
                  <td>{t("{0} จาก {1} ร้าน", { 0: n(k.used), 1: n(k.max_shops) })}</td>
                  <td>
                    {k.expires_at ? new Date(k.expires_at * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "2-digit" }) : "–"}
                  </td>
                  <td className="r">
                    <button
                      className="adm-link-btn"
                      disabled={busy}
                      onClick={() =>
                        send(
                          `/admin/shop-codes/${k.code}/active`,
                          { active: !k.active },
                          k.active ? t("ปิดโค้ด {0} แล้ว", { 0: k.code }) : t("เปิดโค้ด {0} แล้ว", { 0: k.code })
                        )
                      }
                    >
                      {k.active ? t("ปิดโค้ด") : t("เปิดอีกครั้ง")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
