import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { t, locale } from "@/lib/i18n.ts";
import { reducedMotion, toast } from "@/lib/motion.tsx";

type Settings = {
  topup_promptpay_id: string;
  topup_promptpay_name: string;
  cpc_price: number;
  banner_price: number;
  banner_slots: number;
  fee_grace_days: number;
};
type Check = { qr_read: boolean; bank_code: string | null; trans_ref: string | null; duplicate: boolean; within_qr_time: boolean } | null;
type Data = {
  month: string;
  settings: Settings;
  topups: { id: string; amount: number; shop_name: string; shop_id: string; slip_uploaded_at: number; check: Check }[];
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
  pending_banners: PendingBanner[];
  banner_slots: { used: number; total: number };
  search_ads_active: number;
};

const n = (v: number) => v.toLocaleString(locale());
const date = (s: number) => new Date(s * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short" });
const thMonth = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString(locale(), { month: "short", year: "2-digit" });

function checkText(c: Check): [string, string] {
  if (!c) return [t("ยังไม่ได้ตรวจ"), ""];
  if (c.duplicate) return [t("สลิปซ้ำ"), "bad"];
  if (!c.qr_read) return [t("อ่าน QR บนสลิปไม่ได้ · ดูรูปเอง"), "warn"];
  if (!c.within_qr_time) return [t("แนบช้า · ดูเวลาโอน"), "warn"];
  return [t("QR ถูกต้อง ไม่ซ้ำ · เช็กยอดในรูป"), "ok"];
}

export default function BillingPage() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<Record<string, true>>({});
  const load = useCallback(() => {
    api<Data>("/admin/billing")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  async function act(path: string, json?: unknown, done?: string, leaveId?: string) {
    setError(null);
    setMsg(null);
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
  return (
    <div className="stack" style={{ gap: 20 }}>
      <h1 style={{ fontSize: 26 }}>{t("Token และค่าแพลตฟอร์ม")}</h1>
      <ErrorBox message={error} />
      {msg && (
        <div className="badge ok" role="status">
          {msg}
        </div>
      )}

      <section className="card stack">
        <h2>
          {t("สลิปเติม Token รอตรวจ ·")} {data.topups.length}
        </h2>
        {data.topups.length === 0 ? (
          <span className="small muted">{t("ไม่มีรายการรอตรวจ")}</span>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>{t("ร้าน")}</th>
                <th>{t("ยอด")}</th>
                <th>{t("ตรวจอัตโนมัติ")}</th>
                <th>{t("จัดการ")}</th>
              </tr>
            </thead>
            <tbody>
              {data.topups.map((tp) => {
                const [label, tone] = checkText(tp.check);
                return (
                  <tr key={tp.id}>
                    <td>{tp.shop_name}</td>
                    <td style={{ fontWeight: 600 }}>{n(tp.amount)}฿</td>
                    <td>
                      <span className={`badge ${tone}`}>{label}</span>
                    </td>
                    <td className="row wrap" style={{ gap: 6 }}>
                      <a className="btn sm" href={`/api/admin/topups/${tp.id}/slip`} target="_blank" rel="noreferrer">
                        {t("ดูสลิป")}
                      </a>
                      <button
                        className="btn sm primary"
                        onClick={() => act(`/admin/topups/${tp.id}/approve`, {}, t("เติม {0} token ให้ {1} แล้ว", { 0: n(tp.amount), 1: tp.shop_name }))}
                      >
                        {t("เพิ่ม Token")}
                      </button>
                      <button
                        className="btn sm danger"
                        onClick={() => {
                          const note = prompt(t("เหตุผลที่ไม่ผ่าน (ร้านจะเห็น)"), t("ยอดหรือชื่อผู้รับไม่ตรง"));
                          if (note !== null) act(`/admin/topups/${tp.id}/reject`, { note });
                        }}
                      >
                        {t("ไม่ผ่าน")}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <section className="card stack">
        <div className="row between wrap">
          <h2>
            {t("ค่าแพลตฟอร์ม")} {thMonth(data.month)} {t("(หักวันที่ 1 อัตโนมัติ)")}
          </h2>
          <button className="btn sm" onClick={() => act("/admin/billing/run", {}, t("ออกบิลและเก็บค่าแพลตฟอร์มแล้ว"))}>
            {t("ออกบิล / เก็บเงินตอนนี้")}
          </button>
        </div>
        <span className="small muted">
          {t("ร้านใหม่: เดือนแรกคิด 100฿ · Token ไม่พอมีเวลา")} {data.settings.fee_grace_days} {t("วัน แล้วซ่อนร้านจากหน้าแรก")}
        </span>
        {data.fees.length === 0 ? (
          <span className="small muted">{t("ยังไม่มีบิล")}</span>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>{t("ร้าน")}</th>
                <th>{t("เดือน")}</th>
                <th>{t("ออเดอร์สำเร็จ")}</th>
                <th>{t("ขั้น")}</th>
                <th>{t("ค่าแพลตฟอร์ม")}</th>
                <th>{t("สถานะ")}</th>
              </tr>
            </thead>
            <tbody>
              {data.fees.map((f) => (
                <tr key={f.id}>
                  <td>{f.shop_name}</td>
                  <td>{thMonth(f.month)}</td>
                  <td>{n(f.completed_orders)}</td>
                  <td>{f.tier === 0 ? t("เดือนแรก") : f.tier}</td>
                  <td>{n(f.fee)}฿</td>
                  <td className="row wrap" style={{ gap: 6 }}>
                    {f.status === "paid" && <span className="badge ok">{t("หักแล้ว")}</span>}
                    {f.status === "waived" && <span className="badge">{t("ยกเว้น")}</span>}
                    {f.status === "unpaid" && (
                      <span className="badge warn">
                        {t("Token ไม่พอ · ครบกำหนด")} {date(f.due_at)}
                      </span>
                    )}
                    {f.status === "overdue" && <span className="badge bad">{t("เลยกำหนด · ซ่อนจากค้นหา")}</span>}
                    {(f.status === "unpaid" || f.status === "overdue") && (
                      <button className="btn sm" onClick={() => confirm(t("ยกเว้นค่าแพลตฟอร์ม {0}?", { 0: f.shop_name })) && act(`/admin/fees/${f.id}/waive`)}>
                        {t("ยกเว้น")}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card stack">
        <h2>{t("แบนเนอร์รอตรวจ ({0})", { 0: data.pending_banners.length })}</h2>
        {data.pending_banners.length === 0 ? (
          <p className="small muted">{t("ยังไม่มีแบนเนอร์รอตรวจ")}</p>
        ) : (
          data.pending_banners.map((b) => (
            <PendingBannerRow
              key={b.id}
              banner={b}
              leaving={!!leaving[b.id]}
              onApprove={() => act(`/admin/banners/${b.id}/approve`, {}, t("แบนเนอร์ของ {0} ขึ้นหน้าแรกแล้ว", { 0: b.shop_name }), b.id)}
              onReject={(note) => act(`/admin/banners/${b.id}/reject`, { note }, t("ไม่ให้ผ่านแล้ว คืน {0} Token ให้ {1}", { 0: b.price, 1: b.shop_name }), b.id)}
            />
          ))
        )}
      </section>

      <div className="board">
        <section className="card stack">
          <h2>{t("ช่องแบนเนอร์")}</h2>
          <div className="v" style={{ fontSize: 26, fontWeight: 600 }}>
            {data.banner_slots.used} / {data.banner_slots.total} {t("ถูกจอง")}
          </div>
          {data.banners.map((b) => (
            <div key={b.id} className="stack" style={{ gap: 4 }}>
              <img
                src={b.image_url}
                alt={t("แบนเนอร์ {0}", { 0: b.shop_name })}
                style={{ width: "100%", aspectRatio: "3 / 1", objectFit: "cover", borderRadius: 10 }}
              />
              <div className="row between small">
                <span>
                  {b.shop_name} {t("· ถึง")} {date(b.ends_at)}
                </span>
                <button
                  className="btn sm danger"
                  onClick={() => {
                    if (!confirm(t("เอาแบนเนอร์ของ {0} ลง?", { 0: b.shop_name }))) return;
                    act(`/admin/banners/${b.id}/cancel`, { refund: confirm(t("คืน Token ตามวันที่เหลือให้ร้านด้วยไหม?")) });
                  }}
                >
                  {t("เอาลง")}
                </button>
              </div>
            </div>
          ))}
        </section>
        <section className="card stack">
          <h2>{t("ร้านที่เปิดโฆษณาค้นหา")}</h2>
          <div className="v" style={{ fontSize: 26, fontWeight: 600 }}>
            {t("{n} ร้าน", { n: data.search_ads_active })}
          </div>
        </section>
      </div>

      <SettingsForm settings={data.settings} onSaved={() => (setMsg(t("บันทึกการตั้งค่าแล้ว")), load())} onError={setError} />
      <AdjustForm onDone={(m) => (setMsg(m), load())} onError={setError} />
    </div>
  );
}

function SettingsForm({ settings, onSaved, onError }: { settings: Settings; onSaved: () => void; onError: (m: string) => void }) {
  const [f, setF] = useState(() => Object.fromEntries(Object.entries(settings).map(([k, v]) => [k, String(v)])) as Record<keyof Settings, string>);
  const field = (k: keyof Settings, label: string, type = "number") => (
    <label className="field">
      {label}
      <input
        className="input"
        type={type}
        inputMode={type === "number" ? "numeric" : undefined}
        value={f[k]}
        onChange={(e) => setF({ ...f, [k]: e.target.value })}
      />
    </label>
  );
  async function save() {
    try {
      await api("/admin/settings", { method: "PUT", json: f });
      onSaved();
    } catch (e: any) {
      onError(e.message);
    }
  }
  return (
    <section className="card stack">
      <h2>{t("บัญชีรับเงินและราคาโฆษณา")}</h2>
      {!settings.topup_promptpay_id && <div className="badge warn">{t("ยังไม่ได้ตั้งพร้อมเพย์รับเงิน — ร้านยังเติม Token ไม่ได้")}</div>}
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
        {field("topup_promptpay_id", t("พร้อมเพย์รับเงินเติม Token (เบอร์/เลขบัตร)"), "text")}
        {field("topup_promptpay_name", t("ชื่อบัญชีที่ร้านจะเห็น"), "text")}
        {field("cpc_price", t("ราคาต่อคลิก (token)"))}
        {field("banner_price", t("ราคาแบนเนอร์ 7 วัน (token)"))}
        {field("banner_slots", t("จำนวนช่องแบนเนอร์"))}
        {field("fee_grace_days", t("ผ่อนผันค่าแพลตฟอร์ม (วัน)"))}
      </div>
      <button className="btn primary" style={{ alignSelf: "flex-start" }} onClick={save}>
        {t("บันทึก")}
      </button>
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
    <section className="card stack">
      <h2>{t("ปรับ Token ด้วยมือ")}</h2>
      <span className="small muted">{t("เช่น ให้เครดิตฟรีร้านใหม่ หรือแก้รายการผิด (ใส่ลบเพื่อหัก) — บันทึกลงสมุดบัญชีร้านเสมอ")}</span>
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

type PendingBanner = { id: string; shop_name: string; image_url: string; price: number; created_at: number };

const REJECT_REASONS = ["ภาพไม่ชัดหรือตัวหนังสืออ่านยาก", "เนื้อหาไม่เหมาะสม", "ไม่เกี่ยวกับร้านหรืออาหาร"];

/** แบนเนอร์ 1 รายการที่รอตรวจ: ดูรูป แล้วให้ผ่าน หรือไม่ผ่านพร้อมเหตุผล (ร้านได้ Token คืนเต็ม) */
function PendingBannerRow({
  banner: b,
  leaving,
  onApprove,
  onReject,
}: {
  banner: PendingBanner;
  leaving: boolean;
  onApprove: () => void;
  onReject: (note: string) => void;
}) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [other, setOther] = useState("");
  const note = reason === "other" ? other.trim() : reason;
  return (
    <div className={`stack${leaving ? " an-out-right" : ""}`} style={{ gap: 6 }}>
      <img
        src={b.image_url}
        alt={t("แบนเนอร์ {0}", { 0: b.shop_name })}
        style={{ width: "100%", maxWidth: 600, aspectRatio: "3 / 1", objectFit: "cover", borderRadius: 10 }}
      />
      <div className="row between small" style={{ flexWrap: "wrap", gap: 8 }}>
        <span>
          {b.shop_name} {t("· ส่งเมื่อ")}{" "}
          {new Date(b.created_at * 1000).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
        </span>
        {!rejecting && (
          <span className="row" style={{ gap: 6 }}>
            <button className="btn sm" onClick={() => setRejecting(true)}>
              {t("ไม่ให้ผ่าน")}
            </button>
            <button className="btn sm primary" onClick={onApprove}>
              {t("ให้ผ่านและขึ้นหน้าแรก")}
            </button>
          </span>
        )}
      </div>
      {rejecting && (
        <div className="stack an-reveal" style={{ gap: 6 }}>
          <label className="small" htmlFor={`reject-${b.id}`}>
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
          <span className="small muted">{t("ร้านจะได้ {0} Token คืนเต็มจำนวน", { 0: b.price })}</span>
          <span className="row" style={{ gap: 6 }}>
            <button className="btn sm" onClick={() => (setRejecting(false), setReason(""), setOther(""))}>
              {t("กลับ")}
            </button>
            <button className="btn sm danger" disabled={!note} onClick={() => onReject(note)}>
              {t("ไม่ให้ผ่านและคืน Token")}
            </button>
          </span>
        </div>
      )}
    </div>
  );
}
