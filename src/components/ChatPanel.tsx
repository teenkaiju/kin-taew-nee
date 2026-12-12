import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { usePolling } from "@/lib/polling.ts";
import { STATUS_TH, timeTH } from "@/lib/api.ts";

type Msg = { id: string; body: string; created_at: number; mine: boolean; kind?: string; meta?: any };
type Extra = {
  id: string;
  items: { name: string; qty: number; price: number }[];
  note: string;
  amount: number;
  status: "pending" | "accepted" | "rejected" | "paid_review" | "paid" | "cancelled";
  has_slip: boolean;
};
type ChatResp = { me: "customer" | "shop"; messages: Msg[]; open: boolean; closes_note: string | null; extras?: Extra[] };

const EXTRA_STATUS: Record<Extra["status"], string> = {
  pending: "รอร้านตอบ",
  accepted: "ร้านรับแล้ว รอลูกค้าจ่ายเพิ่ม",
  rejected: "ร้านไม่รับ",
  paid_review: "ลูกค้าแนบสลิปแล้ว รอร้านเช็กเงินเข้า",
  paid: "จ่ายส่วนเพิ่มแล้ว",
  cancelled: "ยกเลิกแล้ว",
};
const baht = (satang: number) => `${(satang / 100).toLocaleString("th-TH")}฿`;

/** แชทชั่วคราวในออเดอร์ (ใช้ทั้งลูกค้าและร้าน) — อัปเดตทุก 4 วินาทีขณะเปิดอยู่ */
export function ChatPanel({ orderId, peerName, onSeen }: { orderId: string; peerName: string; onSeen?: () => void }) {
  const [msgs, setMsgs] = useState<Msg[] | null>(null);
  const [open, setOpen] = useState(true);
  const [note, setNote] = useState<string | null>(null);
  const [extras, setExtras] = useState<Extra[]>([]);
  const [me, setMe] = useState<"customer" | "shop">("customer");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // ข้อความที่มีอยู่ตอนเปิดแชทไม่ต้องเด้ง เฉพาะข้อความใหม่ที่ขยายจากมุม 180ms
  const firstIds = useRef<Set<string> | null>(null);
  if (msgs && !firstIds.current) firstIds.current = new Set(msgs.map((m) => String(m.id)));

  const load = useCallback(async () => {
    try {
      const r = await api<ChatResp>(`/orders/${orderId}/messages`);
      setMsgs((prev) => (prev && prev.length === r.messages.length ? prev : r.messages));
      setExtras(r.extras ?? []);
      setMe(r.me);
      setOpen(r.open);
      setNote(r.closes_note);
      onSeen?.();
    } catch (e: any) {
      setError(t(e.message));
    }
  }, [orderId, onSeen]);

  useEffect(() => {
    load();
  }, [load]);
  usePolling(load, 4000, open);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [msgs?.length]);

  async function send() {
    const body = text.trim();
    if (!body) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/orders/${orderId}/messages`, { method: "POST", json: { body } });
      setText("");
      await load();
    } catch (e: any) {
      setError(t(e.message));
    } finally {
      setBusy(false);
    }
  }

  async function act(path: string, json: unknown) {
    setBusy(true);
    setError(null);
    try {
      await api(`/orders/${orderId}/extras/${path}`, { method: "POST", json });
      await load();
    } catch (e: any) {
      setError(t(e.message));
    } finally {
      setBusy(false);
    }
  }

  function card(m: Msg) {
    const meta = m.meta ?? {};
    if (m.kind === "order")
      return (
        <div className="chat-card">
          <strong>{t("ออเดอร์ #{code}", { code: meta.code })}</strong>
          <span className="small">{(meta.items ?? []).map((i: any) => `${i.name} ×${i.qty}`).join(", ")}</span>
          <span className="small muted">
            {STATUS_TH[meta.status] ?? meta.status} · {baht(meta.total ?? 0)}
            {meta.pickup_code ? ` · ${t("รหัสรับ")} ${meta.pickup_code}` : ""}
          </span>
        </div>
      );
    if (m.kind === "pickup")
      return (
        <div className="chat-card">
          <strong>{t("จุดรับของ")}</strong>
          {meta.note && <span>{meta.note}</span>}
          {meta.lat != null && (
            <a className="small" href={`https://www.google.com/maps?q=${meta.lat},${meta.lng}`} target="_blank" rel="noreferrer">
              {t("เปิดแผนที่")}
            </a>
          )}
        </div>
      );
    if (m.kind === "extra") {
      const ex = extras.find((e) => e.id === meta.extra_id);
      if (!ex) return <span>{m.body}</span>;
      return (
        <div className="chat-card">
          <strong>{t("ขอเพิ่มเมนู")}</strong>
          <span className="small">{ex.items.map((i) => `${i.name} ×${i.qty}`).join(", ")}</span>
          {ex.note && <span className="small muted">{ex.note}</span>}
          <span className="small">
            {t("ส่วนเพิ่ม")} {baht(ex.amount)} · {t(EXTRA_STATUS[ex.status])}
          </span>
          {me === "shop" && ex.status === "pending" && (
            <div className="row">
              <button type="button" className="btn primary" disabled={busy} onClick={() => act(`${ex.id}/answer`, { accept: true })}>
                {t("รับคำขอ")}
              </button>
              <button type="button" className="btn" disabled={busy} onClick={() => act(`${ex.id}/answer`, { accept: false })}>
                {t("ไม่รับ")}
              </button>
            </div>
          )}
          {me === "shop" && ex.status === "paid_review" && (
            <div className="row">
              <a className="btn" href={`/api/orders/${orderId}/extras/${ex.id}/slip`} target="_blank" rel="noreferrer">
                {t("ดูสลิป")}
              </a>
              <button type="button" className="btn primary" disabled={busy} onClick={() => act(`${ex.id}/confirm`, { ok: true })}>
                {t("ได้รับเงินแล้ว")}
              </button>
              <button type="button" className="btn" disabled={busy} onClick={() => act(`${ex.id}/confirm`, { ok: false })}>
                {t("ไม่พบเงินเข้า")}
              </button>
            </div>
          )}
          {me === "customer" && ex.status === "accepted" && <span className="small muted">{t("สแกนจ่ายส่วนเพิ่มได้ในแอป iOS")}</span>}
        </div>
      );
    }
    return <span>{m.body}</span>;
  }

  return (
    <section className="chat" aria-label={t("แชทกับ {name}", { name: peerName })}>
      <div className="chat-list" ref={listRef} role="log" aria-live="polite">
        {msgs === null && <div className="small muted">{t("กำลังโหลด…")}</div>}
        {msgs?.length === 0 && <div className="small muted chat-empty">{t("ยังไม่มีข้อความ · แชทนี้ลบเองหลังออเดอร์จบ 24 ชม.")}</div>}
        {msgs?.map((m) => (
          <div key={m.id} className={`bubble ${m.mine ? "mine" : ""}${firstIds.current?.has(String(m.id)) ? "" : " an-in"}`}>
            {card(m)}
            <time className="small">{timeTH(m.created_at)}</time>
          </div>
        ))}
      </div>
      {note && <div className="small muted">{t(note)}</div>}
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {open && (
        <form
          className="chat-form"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <input
            className="input"
            value={text}
            maxLength={500}
            onChange={(e) => setText(e.target.value)}
            placeholder={t("พิมพ์ข้อความ…")}
            aria-label={t("ข้อความ")}
          />
          <button className="btn primary" disabled={busy || !text.trim()}>
            {t("ส่ง")}
          </button>
        </form>
      )}
    </section>
  );
}
