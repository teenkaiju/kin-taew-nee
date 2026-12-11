import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { usePolling } from "@/lib/polling.ts";
import { timeTH } from "@/lib/api.ts";

type Msg = { id: string; body: string; created_at: number; mine: boolean };

/** แชทชั่วคราวในออเดอร์ (ใช้ทั้งลูกค้าและร้าน) — อัปเดตทุก 4 วินาทีขณะเปิดอยู่ */
export function ChatPanel({ orderId, peerName, onSeen }: { orderId: string; peerName: string; onSeen?: () => void }) {
  const [msgs, setMsgs] = useState<Msg[] | null>(null);
  const [open, setOpen] = useState(true);
  const [note, setNote] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // ข้อความที่มีอยู่ตอนเปิดแชทไม่ต้องเด้ง เฉพาะข้อความใหม่ที่ขยายจากมุม 180ms
  const firstIds = useRef<Set<string> | null>(null);
  if (msgs && !firstIds.current) firstIds.current = new Set(msgs.map((m) => String(m.id)));

  const load = useCallback(async () => {
    try {
      const r = await api<{ messages: Msg[]; open: boolean; closes_note: string | null }>(`/orders/${orderId}/messages`);
      setMsgs((prev) => (prev && prev.length === r.messages.length ? prev : r.messages));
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

  return (
    <section className="chat" aria-label={t("แชทกับ {name}", { name: peerName })}>
      <div className="chat-list" ref={listRef} role="log" aria-live="polite">
        {msgs === null && <div className="small muted">{t("กำลังโหลด…")}</div>}
        {msgs?.length === 0 && <div className="small muted chat-empty">{t("ยังไม่มีข้อความ · แชทนี้ลบเองหลังออเดอร์จบ 24 ชม.")}</div>}
        {msgs?.map((m) => (
          <div key={m.id} className={`bubble ${m.mine ? "mine" : ""}${firstIds.current?.has(String(m.id)) ? "" : " an-in"}`}>
            <span>{m.body}</span>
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
