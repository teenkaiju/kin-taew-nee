import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { t, locale } from "@/lib/i18n.ts";
import { reducedMotion, toast } from "@/lib/motion.tsx";
import { Note, PageHead } from "../components/AdminLayout.tsx";
import { ask } from "../components/Ask.tsx";
import { slipCheckLine, toneColor, type StoredSlipCheck } from "@/lib/slip-check.ts";

type Settings = {
  topup_promptpay_id: string;
  topup_promptpay_name: string;
  ad_order_price: number;
  banner_price: number;
  banner_slots: number;
  fee_grace_days: number;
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
    token_balance: number;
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
          <GraceForm settings={data.settings} onSaved={() => (toast(t("บันทึกการตั้งค่าแล้ว")), load())} onError={setError} />
          <ReferralForm settings={data.settings} onSaved={() => (toast(t("บันทึกการตั้งค่าแล้ว")), load())} onError={setError} />
        </div>
      </>
    );
  return (
    <>
      <PageHead title={t("Token และค่าแพลตฟอร์ม")}>
        <Link className="btn sm" href="/admin/settings">
          {t("บัญชีรับเงินและการตั้งค่า")}
        </Link>
      </PageHead>
      <ErrorBox message={error} />
      {data.pending_banners.length > 0 && (
        <Note tone="warn" icon="warn">
          {t("มีแบนเนอร์รอตรวจ {0} อัน", { 0: data.pending_banners.length })} <Link href="/admin/banners">{t("ไปหน้าแบนเนอร์โฆษณา")}</Link>
        </Note>
      )}

      <section className="adm-section" aria-labelledby="fees-h">
        <div className="adm-card-head">
          <h2 id="fees-h">{t("ค่าแพลตฟอร์ม {0} (หักวันที่ 1 {1})", { 0: thMonth(data.month), 1: thMonth(nextMonth(data.month)) })}</h2>
          <span className="adm-actions" style={{ gap: 12 }}>
            <span className="small muted">{t("ร้านใหม่: เดือนแรกคิด 100฿")}</span>
            <button className="btn sm" onClick={() => act("/admin/billing/run", {}, t("ออกบิลและเก็บค่าแพลตฟอร์มแล้ว"))}>
              {t("ออกบิล / เก็บเงินตอนนี้")}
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
                  <th>{t("ค่าแพลตฟอร์ม")}</th>
                  <th>{t("สถานะ")}</th>
                </tr>
              </thead>
              <tbody>
                {data.fees.map((f) => {
                  const daysLeft = Math.max(0, Math.ceil((f.due_at - nowSec) / 86400));
                  return (
                    <tr key={f.id}>
                      <td>{f.shop_name}</td>
                      {multiMonth && <td>{thMonth(f.month)}</td>}
                      <td>{n(f.completed_orders)}</td>
                      <td>{f.tier === 0 ? t("เดือนแรก") : f.tier}</td>
                      <td>{n(f.fee)}฿</td>
                      <td>
                        <span className="adm-actions" style={{ gap: 6 }}>
                          {f.status === "paid" && <span className="adm-tag pill ok">{t("หักแล้ว")}</span>}
                          {f.status === "waived" && <span className="adm-tag pill">{t("ยกเว้น")}</span>}
                          {f.status === "unpaid" && <span className="adm-tag pill warn">{t("Token ไม่พอ · เหลือ {0} วัน", { 0: daysLeft })}</span>}
                          {f.status === "overdue" && <span className="adm-tag pill bad">{t("เลยกำหนด · ซ่อนจากค้นหา")}</span>}
                          {(f.status === "unpaid" || f.status === "overdue") && (
                            <button
                              className="adm-link-btn"
                              style={{ fontSize: 13 }}
                              onClick={async () => {
                                const r = await ask({
                                  title: t("ยกเว้นค่าแพลตฟอร์ม {0}?", { 0: f.shop_name }),
                                  body: t("บิลนี้ {0}฿ จะไม่ถูกหักจากร้าน", { 0: n(f.fee) }),
                                  ok: t("ยกเว้นบิลนี้"),
                                });
                                if (r) act(`/admin/fees/${f.id}/waive`, {}, t("ยกเว้นค่าแพลตฟอร์ม {0} แล้ว", { 0: f.shop_name }));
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
        <h2 id="payout-h">{t("บัญชีรับเงินเติม Token และค่าโฆษณา")}</h2>
        {ready ? <span className="adm-tag ok">{t("ตั้งแล้ว")}</span> : <span className="adm-tag warn">{t("ยังไม่ได้ตั้ง · ร้านเติม Token ไม่ได้")}</span>}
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

/** วันผ่อนผันค่าแพลตฟอร์ม (ไม่มีในแคนวาส เก็บไว้เพราะเป็นค่าที่แอดมินตั้งได้อยู่แล้ว) */
function GraceForm({ settings, onSaved, onError }: { settings: Settings; onSaved: () => void; onError: (m: string) => void }) {
  const [days, setDays] = useState(String(settings.fee_grace_days));
  async function save() {
    try {
      await api("/admin/settings", { method: "PUT", json: { fee_grace_days: days } });
      onSaved();
    } catch (e: any) {
      onError(e.message);
    }
  }
  return (
    <section className="adm-card" aria-labelledby="grace-h">
      <h2 id="grace-h">{t("ผ่อนผันค่าแพลตฟอร์ม")}</h2>
      <div className="adm-actions" style={{ alignItems: "flex-end" }}>
        <label className="field" style={{ width: 200 }}>
          {t("ผ่อนผันค่าแพลตฟอร์ม (วัน)")}
          <input className="input" type="number" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} />
        </label>
        <button className="btn" disabled={days === String(settings.fee_grace_days)} onClick={save}>
          {t("บันทึก")}
        </button>
      </div>
      <span className="adm-help">{t("ร้านที่ Token ไม่พอมีเวลาเท่านี้ ก่อนถูกซ่อนจากหน้าแรก")}</span>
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
