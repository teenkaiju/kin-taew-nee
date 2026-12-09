import { useCallback, useEffect, useRef, useState } from "react";
import { api, upload } from "@/lib/api.ts";
import { compressImage, uploadSlip } from "@/lib/image.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";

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
    cpc_price: number;
    search: { active: boolean; daily_budget: number; today_clicks: number; today_spent: number };
    banner: { price: number; days: number; slots: number; used: number; mine: { id: string; starts_at: number; ends_at: number } | null };
  };
};

const n = (v: number) => v.toLocaleString("th-TH");
const when = (sec: number) => {
  const d = new Date(sec * 1000);
  const today = new Date();
  const time = d.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === today.toDateString() ? `วันนี้ ${time}` : d.toLocaleDateString("th-TH", { day: "numeric", month: "short" });
};
const thMonth = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString("th-TH", { month: "short" });
const FEE_STATUS: Record<Fee["status"], [string, string]> = {
  paid: ["หักแล้ว", "ok"],
  unpaid: ["รอหัก (Token ไม่พอ)", "warn"],
  overdue: ["เลยกำหนด · ร้านถูกซ่อนจากหน้าแรก", "bad"],
  waived: ["ยกเว้น", ""],
};
const TOPUP_STATUS: Record<string, [string, string]> = {
  awaiting_slip: ["รอแนบสลิป", "brand"],
  pending: ["รอแอดมินตรวจ", "warn"],
  approved: ["เติมแล้ว", "ok"],
  rejected: ["ไม่ผ่าน", "bad"],
  cancelled: ["ยกเลิก", ""],
};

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
    <div className="stack" style={{ gap: 20 }}>
      <h1>Token และโฆษณา</h1>
      <ErrorBox message={error} />
      {data.fee_overdue && (
        <div className="card" style={{ borderColor: "var(--bad)", color: "var(--bad)" }} role="alert">
          ค้างค่าแพลตฟอร์มเกินกำหนด ร้านถูกซ่อนจากหน้าแรกชั่วคราว — เติม Token แล้วระบบจะหักและแสดงร้านให้อัตโนมัติ
        </div>
      )}
      <div className="board">
        <section className="card stack">
          <span className="small muted">Token คงเหลือ (1 token = 1 บาท)</span>
          <div style={{ fontSize: 34, fontWeight: 600 }}>{n(data.balance)}</div>
          <Topup data={data} onDone={load} />
          <span className="small muted">คืนเป็นเงินไม่ได้ · ไม่มีวันหมดอายุ</span>
        </section>

        <section className="card stack">
          <span className="small muted">ค่าแพลตฟอร์มเดือนนี้</span>
          <div style={{ fontSize: 22, fontWeight: 600 }}>{p.first_month ? `เดือนแรก · ${n(p.estimate.fee)}฿` : `ขั้น ${p.tier} · ${n(p.estimate.fee)}฿`}</div>
          <span className="small">
            ออเดอร์สำเร็จ {n(p.completed)}
            {p.next_at ? ` / ${n(p.next_at - 1)} ก่อนขึ้นขั้น ${p.tier + 1} (${n(p.next_fee!)}฿)` : " (ขั้นสูงสุด)"}
          </span>
          {!p.first_month && p.next_at && (
            <div style={{ height: 6, borderRadius: 3, background: "var(--line)" }} aria-hidden="true">
              <div style={{ height: 6, borderRadius: 3, background: "var(--brand)", width: `${Math.min(100, (p.completed / (p.next_at - 1)) * 100)}%` }} />
            </div>
          )}
          <span className="small muted">หักจาก Token วันที่ 1 ของเดือนถัดไป ถ้า Token ไม่พอมีเวลา 7 วัน</span>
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

      <h2>โฆษณา</h2>
      <div className="board">
        <SearchAd data={data} onDone={load} onError={setError} />
        <BannerAd data={data} onDone={load} onError={setError} />
      </div>

      <section className="card stack">
        <h2>ความเคลื่อนไหว Token</h2>
        {data.ledger.length === 0 ? (
          <span className="small muted">ยังไม่มีรายการ</span>
        ) : (
          <table className="tbl">
            <tbody>
              {data.ledger.map((l, i) => (
                <tr key={i}>
                  <td className="muted" style={{ width: 120 }}>
                    {when(l.created_at)}
                  </td>
                  <td>{l.note}</td>
                  <td style={{ textAlign: "right", fontWeight: 600, color: l.delta > 0 ? "var(--ok)" : undefined }}>
                    {l.delta > 0 ? "+" : "−"}
                    {n(Math.abs(l.delta))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

function Topup({ data, onDone }: { data: Data; onDone: () => void }) {
  const [amount, setAmount] = useState("300");
  const [open, setOpen] = useState<{ id: string; amount: number; expires_at: number } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const waiting = data.topup.recent.find((t) => t.status === "awaiting_slip" || t.status === "pending");

  if (!data.topup.available) return <span className="small muted">ยังเติม Token ไม่ได้ — รอแอดมินเปิดบัญชีรับเงิน</span>;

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
    setBusy("กำลังส่งสลิป…");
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
          โอน {n(open.amount)}฿ ไปที่ {data.topup.receiver_name || "บัญชีแพลตฟอร์ม"}
        </span>
        <img src={`/api/shop/tokens/topups/${open.id}/qr.svg`} alt={`QR พร้อมเพย์ ${open.amount} บาท`} width={200} height={200} style={{ alignSelf: "center" }} />
        <span className="small muted">QR ใช้ได้ 30 นาที · โอนแล้วแนบสลิป แอดมินตรวจแล้วเติมให้</span>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && send(e.target.files[0])} />
        <button className="btn primary" disabled={!!busy} onClick={() => fileRef.current?.click()}>
          {busy ?? "แนบสลิป"}
        </button>
        <button className="btn sm" onClick={() => api(`/shop/tokens/topups/${open.id}/cancel`, { method: "POST" }).then(() => setOpen(null))}>
          ยกเลิก
        </button>
        <ErrorBox message={error} />
      </div>
    );

  return (
    <div className="stack" style={{ gap: 8 }}>
      {waiting?.status === "pending" && <span className="badge warn">เติม {n(waiting.amount)} รอแอดมินตรวจสลิป</span>}
      <div className="row" style={{ gap: 6 }}>
        {[100, 300, 500, 1000].map((v) => (
          <button
            key={v}
            className={`btn sm${amount === String(v) ? " primary" : ""}`}
            aria-pressed={amount === String(v)}
            onClick={() => setAmount(String(v))}
          >
            {n(v)}
          </button>
        ))}
      </div>
      <div className="row" style={{ gap: 8 }}>
        <input
          className="input"
          type="number"
          inputMode="numeric"
          aria-label="จำนวน Token"
          min={data.topup.min}
          max={data.topup.max}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <button className="btn primary" style={{ whiteSpace: "nowrap" }} onClick={start}>
          เติม Token
        </button>
      </div>
      {data.topup.recent.some((t) => t.status === "rejected") && (
        <span className="small" style={{ color: "var(--bad)" }}>
          สลิปล่าสุดไม่ผ่าน: {data.topup.recent.find((t) => t.status === "rejected")?.admin_note}
        </span>
      )}
      <ErrorBox message={error} />
    </div>
  );
}

function SearchAd({ data, onDone, onError }: { data: Data; onDone: () => void; onError: (m: string) => void }) {
  const s = data.ads.search;
  const [budget, setBudget] = useState(String(s.daily_budget));
  async function save(active: boolean) {
    try {
      await api("/shop/ads/search", { method: "PUT", json: { active, daily_budget: Number(budget) } });
      onDone();
    } catch (e: any) {
      onError(e.message);
    }
  }
  return (
    <section className="card stack">
      <h3 style={{ margin: 0 }}>ขึ้นอันดับต้นในหน้าแรกและการค้นหา</h3>
      <span className="small muted">หักตามคลิกจริง · {data.ads.cpc_price} token ต่อคลิก (1 คนนับวันละครั้ง)</span>
      <label className="row" style={{ gap: 8 }}>
        งบต่อวันสูงสุด
        <input className="input sm" type="number" min={1} inputMode="numeric" value={budget} onChange={(e) => setBudget(e.target.value)} />
        token
      </label>
      <span className="small">
        วันนี้: {n(s.today_clicks)} คลิก · ใช้ไป {n(s.today_spent)} token
      </span>
      <button className={`btn ${s.active ? "" : "primary"}`} onClick={() => save(!s.active)}>
        {s.active ? "กำลังแสดง · กดเพื่อหยุด" : "เริ่มโฆษณา"}
      </button>
      {s.active && budget !== String(s.daily_budget) && (
        <button className="btn sm" onClick={() => save(true)}>
          บันทึกงบใหม่
        </button>
      )}
    </section>
  );
}

function BannerAd({ data, onDone, onError }: { data: Data; onDone: () => void; onError: (m: string) => void }) {
  const b = data.ads.banner;
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const free = b.slots - b.used;
  async function book(file: File) {
    if (!confirm(`จองแบนเนอร์ ${b.days} วัน ใช้ ${n(b.price)} token?`)) return;
    setBusy(true);
    try {
      await upload("/shop/ads/banner", await compressImage(file, 1200));
      onDone();
    } catch (e: any) {
      onError(e.message);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }
  return (
    <section className="card stack">
      <h3 style={{ margin: 0 }}>แบนเนอร์หน้าแรก</h3>
      <span className="small muted">
        เหมาจ่าย {b.days} วัน · {n(b.price)} token · ว่าง {free} จาก {b.slots} ช่อง
      </span>
      {b.mine ? (
        <span className="badge ok">แบนเนอร์ของร้านแสดงถึง {new Date(b.mine.ends_at * 1000).toLocaleDateString("th-TH", { day: "numeric", month: "short" })}</span>
      ) : (
        <>
          <span className="small muted">รูปแบนเนอร์แนะนำ 1200×400 (3:1)</span>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => e.target.files?.[0] && book(e.target.files[0])} />
          <button className="btn primary" disabled={busy || free <= 0 || data.balance < b.price} onClick={() => fileRef.current?.click()}>
            {busy ? "กำลังจอง…" : free <= 0 ? "ช่องเต็ม" : data.balance < b.price ? `Token ไม่พอ (ต้องใช้ ${n(b.price)})` : "เลือกรูปแล้วจองช่องแบนเนอร์"}
          </button>
        </>
      )}
    </section>
  );
}
