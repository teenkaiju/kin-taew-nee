import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";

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
  banner_slots: { used: number; total: number };
  search_ads_active: number;
};

const n = (v: number) => v.toLocaleString("th-TH");
const date = (s: number) => new Date(s * 1000).toLocaleDateString("th-TH", { day: "numeric", month: "short" });
const thMonth = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString("th-TH", { month: "short", year: "2-digit" });

function checkText(c: Check): [string, string] {
  if (!c) return ["ยังไม่ได้ตรวจ", ""];
  if (c.duplicate) return ["สลิปซ้ำ", "bad"];
  if (!c.qr_read) return ["อ่าน QR บนสลิปไม่ได้ · ดูรูปเอง", "warn"];
  if (!c.within_qr_time) return ["แนบช้า · ดูเวลาโอน", "warn"];
  return ["QR ถูกต้อง ไม่ซ้ำ · เช็กยอดในรูป", "ok"];
}

export default function BillingPage() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const load = useCallback(() => {
    api<Data>("/admin/billing")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  async function act(path: string, json?: unknown, done?: string) {
    setError(null);
    setMsg(null);
    try {
      await api(path, { method: "POST", json: json ?? {} });
      if (done) setMsg(done);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  if (!data) return error ? <ErrorBox message={error} /> : <Loading />;
  return (
    <div className="stack" style={{ gap: 20 }}>
      <h1 style={{ fontSize: 26 }}>Token และค่าแพลตฟอร์ม</h1>
      <ErrorBox message={error} />
      {msg && (
        <div className="badge ok" role="status">
          {msg}
        </div>
      )}

      <section className="card stack">
        <h2>สลิปเติม Token รอตรวจ · {data.topups.length}</h2>
        {data.topups.length === 0 ? (
          <span className="small muted">ไม่มีรายการรอตรวจ</span>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>ร้าน</th>
                <th>ยอด</th>
                <th>ตรวจอัตโนมัติ</th>
                <th>จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {data.topups.map((t) => {
                const [label, tone] = checkText(t.check);
                return (
                  <tr key={t.id}>
                    <td>{t.shop_name}</td>
                    <td style={{ fontWeight: 600 }}>{n(t.amount)}฿</td>
                    <td>
                      <span className={`badge ${tone}`}>{label}</span>
                    </td>
                    <td className="row wrap" style={{ gap: 6 }}>
                      <a className="btn sm" href={`/api/admin/topups/${t.id}/slip`} target="_blank" rel="noreferrer">
                        ดูสลิป
                      </a>
                      <button
                        className="btn sm primary"
                        onClick={() => act(`/admin/topups/${t.id}/approve`, {}, `เติม ${n(t.amount)} token ให้ ${t.shop_name} แล้ว`)}
                      >
                        เพิ่ม Token
                      </button>
                      <button
                        className="btn sm danger"
                        onClick={() => {
                          const note = prompt("เหตุผลที่ไม่ผ่าน (ร้านจะเห็น)", "ยอดหรือชื่อผู้รับไม่ตรง");
                          if (note !== null) act(`/admin/topups/${t.id}/reject`, { note });
                        }}
                      >
                        ไม่ผ่าน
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
          <h2>ค่าแพลตฟอร์ม {thMonth(data.month)} (หักวันที่ 1 อัตโนมัติ)</h2>
          <button className="btn sm" onClick={() => act("/admin/billing/run", {}, "ออกบิลและเก็บค่าแพลตฟอร์มแล้ว")}>
            ออกบิล / เก็บเงินตอนนี้
          </button>
        </div>
        <span className="small muted">ร้านใหม่: เดือนแรกคิด 100฿ · Token ไม่พอมีเวลา {data.settings.fee_grace_days} วัน แล้วซ่อนร้านจากหน้าแรก</span>
        {data.fees.length === 0 ? (
          <span className="small muted">ยังไม่มีบิล</span>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>ร้าน</th>
                <th>เดือน</th>
                <th>ออเดอร์สำเร็จ</th>
                <th>ขั้น</th>
                <th>ค่าแพลตฟอร์ม</th>
                <th>สถานะ</th>
              </tr>
            </thead>
            <tbody>
              {data.fees.map((f) => (
                <tr key={f.id}>
                  <td>{f.shop_name}</td>
                  <td>{thMonth(f.month)}</td>
                  <td>{n(f.completed_orders)}</td>
                  <td>{f.tier === 0 ? "เดือนแรก" : f.tier}</td>
                  <td>{n(f.fee)}฿</td>
                  <td className="row wrap" style={{ gap: 6 }}>
                    {f.status === "paid" && <span className="badge ok">หักแล้ว</span>}
                    {f.status === "waived" && <span className="badge">ยกเว้น</span>}
                    {f.status === "unpaid" && <span className="badge warn">Token ไม่พอ · ครบกำหนด {date(f.due_at)}</span>}
                    {f.status === "overdue" && <span className="badge bad">เลยกำหนด · ซ่อนจากค้นหา</span>}
                    {(f.status === "unpaid" || f.status === "overdue") && (
                      <button className="btn sm" onClick={() => confirm(`ยกเว้นค่าแพลตฟอร์ม ${f.shop_name}?`) && act(`/admin/fees/${f.id}/waive`)}>
                        ยกเว้น
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <div className="board">
        <section className="card stack">
          <h2>ช่องแบนเนอร์</h2>
          <div className="v" style={{ fontSize: 26, fontWeight: 600 }}>
            {data.banner_slots.used} / {data.banner_slots.total} ถูกจอง
          </div>
          {data.banners.map((b) => (
            <div key={b.id} className="stack" style={{ gap: 4 }}>
              <img src={b.image_url} alt={`แบนเนอร์ ${b.shop_name}`} style={{ width: "100%", aspectRatio: "3 / 1", objectFit: "cover", borderRadius: 10 }} />
              <div className="row between small">
                <span>
                  {b.shop_name} · ถึง {date(b.ends_at)}
                </span>
                <button
                  className="btn sm danger"
                  onClick={() => {
                    if (!confirm(`เอาแบนเนอร์ของ ${b.shop_name} ลง?`)) return;
                    act(`/admin/banners/${b.id}/cancel`, { refund: confirm("คืน Token ตามวันที่เหลือให้ร้านด้วยไหม?") });
                  }}
                >
                  เอาลง
                </button>
              </div>
            </div>
          ))}
        </section>
        <section className="card stack">
          <h2>ร้านที่เปิดโฆษณาค้นหา</h2>
          <div className="v" style={{ fontSize: 26, fontWeight: 600 }}>
            {data.search_ads_active} ร้าน
          </div>
        </section>
      </div>

      <SettingsForm settings={data.settings} onSaved={() => (setMsg("บันทึกการตั้งค่าแล้ว"), load())} onError={setError} />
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
      <h2>บัญชีรับเงินและราคาโฆษณา</h2>
      {!settings.topup_promptpay_id && <div className="badge warn">ยังไม่ได้ตั้งพร้อมเพย์รับเงิน — ร้านยังเติม Token ไม่ได้</div>}
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
        {field("topup_promptpay_id", "พร้อมเพย์รับเงินเติม Token (เบอร์/เลขบัตร)", "text")}
        {field("topup_promptpay_name", "ชื่อบัญชีที่ร้านจะเห็น", "text")}
        {field("cpc_price", "ราคาต่อคลิก (token)")}
        {field("banner_price", "ราคาแบนเนอร์ 7 วัน (token)")}
        {field("banner_slots", "จำนวนช่องแบนเนอร์")}
        {field("fee_grace_days", "ผ่อนผันค่าแพลตฟอร์ม (วัน)")}
      </div>
      <button className="btn primary" style={{ alignSelf: "flex-start" }} onClick={save}>
        บันทึก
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
      onDone("ปรับ Token แล้ว");
    } catch (e: any) {
      onError(e.message);
    }
  }
  return (
    <section className="card stack">
      <h2>ปรับ Token ด้วยมือ</h2>
      <span className="small muted">เช่น ให้เครดิตฟรีร้านใหม่ หรือแก้รายการผิด (ใส่ลบเพื่อหัก) — บันทึกลงสมุดบัญชีร้านเสมอ</span>
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
        <label className="field">
          ร้าน
          <select className="input" value={shopId} onChange={(e) => setShopId(e.target.value)}>
            <option value="">เลือกร้าน</option>
            {shops.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          จำนวน (+/−)
          <input className="input" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label className="field">
          เหตุผล
          <input className="input" value={note} maxLength={100} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>
      <button className="btn" style={{ alignSelf: "flex-start" }} disabled={!shopId || !amount || !note} onClick={save}>
        บันทึก
      </button>
    </section>
  );
}
