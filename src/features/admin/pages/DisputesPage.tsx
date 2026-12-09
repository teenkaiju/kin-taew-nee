import { useCallback, useEffect, useState } from "react";
import { api, baht, timeTH } from "@/lib/api.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";

type Dispute = {
  id: string;
  kind: "payment_not_received" | "refund_not_received";
  order_id: string;
  code: string;
  status: string;
  note: string | null;
  admin_note: string | null;
  created_at: number;
  shop_name: string;
  customer_name: string;
  customer_email: string;
  customer_completed: number;
  shop_reports: number;
  false_reports: number;
  has_slip: number;
  has_refund_slip: number | null;
  slip_shared: number;
  slip_check: { qr_read: boolean; uploaded_after_qr_expiry: boolean } | null;
};

type Overdue = { id: string; deadline_at: number; code: string; shop_name: string; shop_phone: string };

const KIND = { payment_not_received: "ร้านแจ้งไม่ได้รับเงิน", refund_not_received: "ลูกค้าแจ้งยังไม่ได้เงินคืน" };

export default function DisputesPage() {
  const [list, setList] = useState<Dispute[] | null>(null);
  const [overdue, setOverdue] = useState<Overdue[]>([]);
  const [show, setShow] = useState<"open" | "closed">("open");
  const [note, setNote] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [d, o] = await Promise.all([api<{ disputes: Dispute[] }>(`/admin/disputes?status=${show}`), api<{ refunds: Overdue[] }>("/admin/refunds/overdue")]);
      setList(d.disputes);
      setOverdue(o.refunds);
    } catch (e: any) {
      setError(e.message);
    }
  }, [show]);
  useEffect(() => {
    load();
  }, [load]);

  async function resolve(id: string, outcome: "ok" | "fake" | "unclear", ask: string) {
    if (!confirm(ask)) return;
    try {
      await api(`/admin/disputes/${id}/resolve`, { method: "POST", json: { outcome, note: note[id] ?? "" } });
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <div className="stack" style={{ gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>เรื่องร้องเรียนและธง</h1>
      <ErrorBox message={error} />
      {overdue.length > 0 && (
        <section className="card stack" style={{ borderColor: "#fca5a5" }}>
          <h2>ร้านคืนเงินเกินกำหนด 24 ชม.</h2>
          {overdue.map((r) => (
            <div key={r.id} className="row between wrap small">
              <span>
                #{r.code} · {r.shop_name}
              </span>
              {r.shop_phone && <a href={`tel:${r.shop_phone}`}>โทรหาร้าน {r.shop_phone}</a>}
            </div>
          ))}
        </section>
      )}
      <div className="chips">
        <button className={`chip${show === "open" ? " on" : ""}`} onClick={() => setShow("open")}>
          รอตัดสิน
        </button>
        <button className={`chip${show === "closed" ? " on" : ""}`} onClick={() => setShow("closed")}>
          ปิดแล้ว
        </button>
      </div>
      {!list && <Loading />}
      {list?.length === 0 && <div className="empty">ไม่มีเรื่อง{show === "open" ? "ที่รอตัดสิน" : "ที่ปิดแล้ว"}</div>}
      {list?.map((d) => (
        <section key={d.id} className="card stack" style={{ gap: 12 }}>
          <div className="row between wrap">
            <strong style={{ fontSize: 17 }}>
              #{d.code} · {d.shop_name}
            </strong>
            <span className="badge warn">{KIND[d.kind]}</span>
          </div>
          <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 20 }}>
            <div className="stack">
              <span className="small" style={{ fontWeight: 600 }}>
                {d.kind === "payment_not_received" ? "สลิปที่ลูกค้าแนบ" : "สลิปโอนคืนจากร้าน"}
              </span>
              {!(d.kind === "payment_not_received" ? d.has_slip : d.has_refund_slip) ? (
                <span className="small muted">ไม่มีรูป</span>
              ) : d.slip_shared && show === "open" ? (
                <img className="slip-img" src={`/api/admin/disputes/${d.id}/slip`} alt="สลิป" />
              ) : (
                <span className="small muted">
                  🔒 สลิปถูกเข้ารหัส · {d.kind === "payment_not_received" ? "รอลูกค้า" : "รอร้าน"}กดยินยอมให้ดู (ดูได้เฉพาะเรื่องที่เปิดอยู่)
                </span>
              )}
            </div>
            <div className="stack small" style={{ gap: 6 }}>
              {d.kind === "payment_not_received" && (
                <>
                  <span style={{ fontWeight: 600 }}>ผลตรวจอัตโนมัติ</span>
                  <span style={{ color: d.slip_check?.qr_read ? "var(--ok)" : "var(--warn)" }}>
                    {d.slip_check?.qr_read ? "✓ อ่าน QR บนสลิปได้ ไม่ซ้ำ" : "! อ่าน QR บนสลิปไม่ได้"}
                  </span>
                  {d.slip_check?.uploaded_after_qr_expiry && <span style={{ color: "var(--warn)" }}>! แนบหลัง QR หมดอายุ</span>}
                </>
              )}
              <span style={{ fontWeight: 600, paddingTop: 6 }}>ประวัติ</span>
              <span>
                ลูกค้า {d.customer_name} ({d.customer_email}) · สั่งสำเร็จ {d.customer_completed} ครั้ง
              </span>
              <span>
                ร้านเคยแจ้งไม่ได้รับเงิน {d.shop_reports} ครั้ง · แจ้งผิด {d.false_reports} ครั้ง
              </span>
              {d.note && <span>หมายเหตุ: {d.note}</span>}
              <span className="muted">แจ้งเมื่อ {timeTH(d.created_at)}</span>
              {d.admin_note && <span>แอดมิน: {d.admin_note}</span>}
            </div>
          </div>
          {d.status === "open" && (
            <>
              <label className="field">
                บันทึกของแอดมิน
                <input className="input" value={note[d.id] ?? ""} onChange={(e) => setNote({ ...note, [d.id]: e.target.value })} />
              </label>
              {d.kind === "payment_not_received" ? (
                <div className="row wrap">
                  <button
                    className="btn"
                    style={{ background: "var(--ok)", color: "#fff", borderColor: "var(--ok)" }}
                    onClick={() => resolve(d.id, "ok", "เงินเข้าจริง: ปลดธงลูกค้า และนับว่าร้านแจ้งผิด?")}
                  >
                    เงินเข้าจริง · ปลดธงลูกค้า
                  </button>
                  <button
                    className="btn"
                    style={{ background: "var(--bad)", color: "#fff", borderColor: "var(--bad)" }}
                    onClick={() => resolve(d.id, "fake", "ยืนยันสลิปปลอม: ระงับบัญชีลูกค้าทันที?")}
                  >
                    สลิปปลอม · ระงับบัญชี
                  </button>
                  <button className="btn" onClick={() => resolve(d.id, "unclear", "สรุปไม่ได้: ปิดเรื่องแต่คงโหมดร้านยืนยันเอง?")}>
                    สรุปไม่ได้
                  </button>
                </div>
              ) : (
                <div className="row wrap">
                  <button
                    className="btn"
                    style={{ background: "var(--ok)", color: "#fff", borderColor: "var(--ok)" }}
                    onClick={() => resolve(d.id, "ok", "ร้านโอนคืนจริง: ปิดเรื่องคืนเงิน?")}
                  >
                    ร้านโอนจริง · ปิดเรื่อง
                  </button>
                  <button className="btn danger" onClick={() => resolve(d.id, "fake", "ร้านยังไม่ได้โอน: ให้ร้านโอนใหม่ภายใน 24 ชม.?")}>
                    ร้านยังไม่ได้โอน · ให้โอนใหม่
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      ))}
    </div>
  );
}
